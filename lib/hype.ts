// HYPE payments on Elysium, server side: the USD price used to quote an order, and finding the buyer's transfer.
// HYPE is Elysium's native coin, so a payment is a plain value transfer with no event log. With a tx hash it is
// one lookup; without one, the order's own cursor walks new blocks a slice at a time while the buyer waits.
import { createPublicClient, getAddress, http, isHash, type Hash } from "viem";
import { HYPE_DECIMALS, HYPE_QUOTE_DECIMALS, PAY_TO, elysium } from "./chain";

const client = createPublicClient({ chain: elysium, transport: http(process.env.ELYSIUM_RPC_URL || undefined, { batch: { batchSize: 50 }, retryCount: 3 }) });

export const latestBlock = () => client.getBlockNumber({ cacheTime: 0 });

let cached: { usd: number; at: number } | null = null;

/** HYPE's USD mid price from Hyperliquid, cached for 30 seconds. Throws when it cannot be read. */
export async function hypeUsd(): Promise<number> {
  if (cached && Date.now() - cached.at < 30_000) return cached.usd;
  const res = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "allMids" }), cache: "no-store",
  });
  const usd = Number((await res.json().catch(() => ({})))?.HYPE);
  if (!res.ok || !Number.isFinite(usd) || usd <= 0) throw new Error("HYPE price unavailable");
  cached = { usd, at: Date.now() };
  return usd;
}

const STEP = BigInt(10) ** BigInt(HYPE_DECIMALS - HYPE_QUOTE_DECIMALS); // smallest quoted unit, 0.000001 HYPE

/**
 * HYPE (in wei) to charge for `usd`, rounded up to 4 decimals, plus `suffix` (1..99) in the 5th and 6th decimal so
 * every open order asks for a different amount.
 */
export function quoteWei(usd: number, price: number, suffix: number): bigint {
  const tenThousandths = Math.ceil((usd / price) * 10_000);
  return BigInt(tenThousandths) * STEP * BigInt(100) + BigInt(suffix) * STEP;
}

export type Found = { txHash: Hash; from: string; blockNumber: bigint };

const matches = (tx: { to: string | null; value: bigint }, wei: bigint) => Boolean(tx.to) && getAddress(tx.to!) === PAY_TO && tx.value === wei;

/** Checks that `txHash` is a successful transfer of exactly `wei` HYPE to the treasury, made after `fromBlock`. */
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
 * Blocks read per call. Elysium makes about 9 a second and the page asks every 6 seconds: a dedicated RPC
 * (ELYSIUM_RPC_URL) keeps up at 150; the public one rate-limits, so it reads less and payments from a wallet on the
 * page (which hand over their tx hash) or a pasted hash confirm at once either way.
 */
const SLICE = BigInt(process.env.ELYSIUM_RPC_URL ? 150 : 40);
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
