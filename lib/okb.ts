// OKB payments on X Layer, server side: the USD price used to quote an order, and finding the buyer's transfer.
// OKB is X Layer's native coin, so a payment is a plain value transfer with no event log. With a tx hash it is
// one lookup; without one, the order's own cursor walks new blocks a slice at a time while the buyer waits.
import { createPublicClient, getAddress, http, isHash, type Hash } from "viem";
import { OKB_DECIMALS, OKB_QUOTE_DECIMALS, PAY_TO, xlayer } from "./chain";

const client = createPublicClient({ chain: xlayer, transport: http(process.env.XLAYER_RPC_URL || undefined, { batch: { batchSize: 50 }, retryCount: 3 }) });

export const latestBlock = () => client.getBlockNumber({ cacheTime: 0 });

let cached: { usd: number; at: number } | null = null;

/** OKB's USD price (last OKB-USDT trade on OKX), cached for 30 seconds. Throws when it cannot be read. */
export async function okbUsd(): Promise<number> {
  if (cached && Date.now() - cached.at < 30_000) return cached.usd;
  const res = await fetch("https://www.okx.com/api/v5/market/ticker?instId=OKB-USDT", { cache: "no-store" });
  const usd = Number((await res.json().catch(() => ({})))?.data?.[0]?.last);
  if (!res.ok || !Number.isFinite(usd) || usd <= 0) throw new Error("OKB price unavailable");
  cached = { usd, at: Date.now() };
  return usd;
}

const STEP = BigInt(10) ** BigInt(OKB_DECIMALS - OKB_QUOTE_DECIMALS); // smallest quoted unit, 0.000001 OKB

/**
 * OKB (in wei) to charge for `usd`, rounded up to 4 decimals, plus `suffix` (1..99) in the 5th and 6th decimal so
 * every open order asks for a different amount.
 */
export function quoteWei(usd: number, price: number, suffix: number): bigint {
  const tenThousandths = Math.ceil((usd / price) * 10_000);
  return BigInt(tenThousandths) * STEP * BigInt(100) + BigInt(suffix) * STEP;
}

export type Found = { txHash: Hash; from: string; blockNumber: bigint };

const matches = (tx: { to: string | null; value: bigint }, wei: bigint) => Boolean(tx.to) && getAddress(tx.to!) === PAY_TO && tx.value === wei;

/** Checks that `txHash` is a successful transfer of exactly `wei` OKB to the treasury, made after `fromBlock`. */
export async function verifyTx(txHash: string, wei: bigint, fromBlock: bigint): Promise<Found | null> {
  if (!isHash(txHash)) return null;
  const [tx, receipt] = await Promise.all([
    client.getTransaction({ hash: txHash }).catch(() => null),
    client.getTransactionReceipt({ hash: txHash }).catch(() => null),
  ]);
  if (!tx || !receipt || receipt.status !== "success" || receipt.blockNumber < fromBlock || !matches(tx, wei)) return null;
  return { txHash, from: tx.from, blockNumber: receipt.blockNumber };
}

/**
 * Blocks read per call. X Layer makes about one a second and the page asks every 6 seconds, so 40 keeps up on the
 * public RPC; a dedicated one (XLAYER_RPC_URL) reads 100 to catch up faster. Payments from a wallet on the page
 * (which hand over their tx hash) or a pasted hash confirm at once either way.
 */
const SLICE = BigInt(process.env.XLAYER_RPC_URL ? 100 : 40);
const GROUP = 10;

/**
 * Looks for the order's transfer in the next slice of blocks after `cursor`. Returns it, or how far it read; if the
 * RPC refuses partway, the blocks read so far still count, so the next call carries on from there.
 */
export async function scanFor(wei: bigint, cursor: bigint): Promise<{ found: Found | null; next: bigint }> {
  const head = await latestBlock();
  const to = cursor + SLICE < head ? cursor + SLICE : head;
  let next = cursor;
  while (next < to) {
    const n = Math.min(GROUP, Number(to - next));
    const blocks = await Promise.all(
      Array.from({ length: n }, (_, i) => client.getBlock({ blockNumber: next + BigInt(i + 1), includeTransactions: true })),
    ).catch(() => null);
    if (!blocks) break;
    for (const b of blocks) {
      const tx = b.transactions.find((t) => typeof t !== "string" && matches(t, wei));
      if (tx && typeof tx !== "string") {
        const receipt = await client.getTransactionReceipt({ hash: tx.hash }).catch(() => null);
        if (receipt?.status === "success") return { found: { txHash: tx.hash, from: tx.from, blockNumber: b.number! }, next: b.number! };
      }
    }
    next += BigInt(n);
  }
  return { found: null, next };
}
