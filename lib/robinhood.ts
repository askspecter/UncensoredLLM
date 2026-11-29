// Robinhood Chain, kept only for supply-side jobs that live there: restocking from Orbio's credit book, and
// checking Proof of Bill roots anchored before Beeper moved to Elysium.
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
export const robinhoodTx = (hash: string) => `${robinhood.blockExplorers.default.url}/tx/${hash}`;

/**
 * The transaction that anchored a Proof of Bill root: on Elysium, or for days anchored before the move, on
 * Robinhood Chain. Returns it with the explorer link for the chain it was found on.
 */
export async function findAnchorTx(hash: `0x${string}`, elysiumClient: { getTransaction: (a: { hash: `0x${string}` }) => Promise<{ from: string; input: string; blockNumber: bigint | null }> }) {
  const onElysium = await elysiumClient.getTransaction({ hash }).catch(() => null);
  if (onElysium) return { tx: onElysium, chain: "Elysium", url: `https://elysium.kinetiq.xyz/tx/${hash}` };
  const onRobinhood = await robinhoodClient.getTransaction({ hash }).catch(() => null);
  if (onRobinhood) return { tx: onRobinhood, chain: "Robinhood Chain", url: robinhoodTx(hash) };
  return null;
}
