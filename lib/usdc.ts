// Server-side verification of USDC payments on Elysium.
import { createPublicClient, decodeEventLog, getAddress, http, isAddress, isHash, parseAbiItem, type Hash } from "viem";
import { PAY_TO, USDC, elysium } from "./chain";

const client = createPublicClient({ chain: elysium, transport: http(process.env.ELYSIUM_RPC_URL || undefined) });
const TRANSFER = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");

export const usdcEnabled = Boolean(PAY_TO && isAddress(PAY_TO));
const treasury = () => getAddress(PAY_TO!);

export const latestBlock = () => client.getBlockNumber();

export type Found = { txHash: Hash; from: string; blockNumber: bigint };

/** Checks that `txHash` is a successful USDC transfer of exactly `units` to the treasury. */
export async function verifyTx(txHash: string, units: bigint): Promise<Found | null> {
  if (!isHash(txHash)) return null;
  const receipt = await client.getTransactionReceipt({ hash: txHash }).catch(() => null);
  if (!receipt || receipt.status !== "success") return null;
  for (const log of receipt.logs) {
    if (getAddress(log.address) !== getAddress(USDC)) continue;
    try {
      const ev = decodeEventLog({ abi: [TRANSFER], data: log.data, topics: log.topics });
      if (getAddress(ev.args.to) === treasury() && ev.args.value === units) return { txHash, from: ev.args.from, blockNumber: receipt.blockNumber };
    } catch { /* not a Transfer */ }
  }
  return null;
}

/** Finds a USDC transfer of exactly `units` to the treasury since `fromBlock`. */
export async function findTransfer(units: bigint, fromBlock: bigint): Promise<Found | null> {
  const logs = await client.getLogs({ address: USDC, event: TRANSFER, args: { to: treasury() }, fromBlock, toBlock: "latest" });
  const hit = logs.find((l) => l.args.value === units && !l.removed);
  return hit ? { txHash: hit.transactionHash, from: hit.args.from!, blockNumber: hit.blockNumber } : null;
}
