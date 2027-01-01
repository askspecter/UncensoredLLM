// Chains Beeper used before X Layer. Robinhood Chain still hosts Orbio's credit book (restocking); it and Elysium
// also hold the Proof of Bill roots anchored before the move, which receipts from those days are checked against.
import { createPublicClient, defineChain, http } from "viem";

export const robinhood = defineChain({
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.mainnet.chain.robinhood.com"] } },
  blockExplorers: { default: { name: "Blockscout", url: "https://robinhoodchain.blockscout.com" } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
});
/** Paxos Global Dollar on Robinhood Chain (6 decimals): what Orbio's book is paid in. */
export const USDG = "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168" as const;
export const robinhoodClient = createPublicClient({ chain: robinhood, transport: http(process.env.ROBINHOOD_RPC_URL || undefined) });
export const elysium = defineChain({
  id: 99901,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.elysium.kinetiq.xyz"] } },
  blockExplorers: { default: { name: "Elysium Explorer", url: "https://elysium.kinetiq.xyz" } },
});
const elysiumClient = createPublicClient({ chain: elysium, transport: http() });
export const robinhoodTx = (hash: string) => `${robinhood.blockExplorers.default.url}/tx/${hash}`;

type TxReader = { getTransaction: (a: { hash: `0x${string}` }) => Promise<{ from: string; input: string; blockNumber: bigint | null }> };

/**
 * The transaction that anchored a Proof of Bill root: on X Layer, or for days anchored before the move, on Elysium
 * or Robinhood Chain. Returns it with the explorer link for the chain it was found on.
 */
export async function findAnchorTx(hash: `0x${string}`, xlayerClient: TxReader, xlayerTx: (h: string) => string) {
  const onXlayer = await xlayerClient.getTransaction({ hash }).catch(() => null);
  if (onXlayer) return { tx: onXlayer, chain: "X Layer", url: xlayerTx(hash) };
  const onElysium = await elysiumClient.getTransaction({ hash }).catch(() => null);
  if (onElysium) return { tx: onElysium, chain: "Elysium", url: `${elysium.blockExplorers.default.url}/tx/${hash}` };
  const onRobinhood = await robinhoodClient.getTransaction({ hash }).catch(() => null);
  if (onRobinhood) return { tx: onRobinhood, chain: "Robinhood Chain", url: robinhoodTx(hash) };
  return null;
}
