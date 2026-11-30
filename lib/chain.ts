// Elysium (Kinetiq's Hyperliquid L2, chain id 99901). Buyers pay in HYPE, its native coin. Shared by client and server.
// Addresses from https://elysium.kinetiq.xyz/docs/contract-addresses
import { defineChain, getAddress } from "viem";

export const elysium = defineChain({
  id: 99901,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.elysium.kinetiq.xyz"] } },
  blockExplorers: { default: { name: "Elysium Explorer", url: "https://elysium.kinetiq.xyz" } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
});

// Canonical USDC on Elysium, bridged from HyperEVM (6 decimals). Look-alike tokens exist: always match this address.
export const USDC = "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65" as const;
export const USDC_DECIMALS = 6;

/** Admin wallet for admin-only pages (payouts, supply restocking). */
export const ADMIN_WALLET = getAddress(process.env.NEXT_PUBLIC_ADMIN_WALLET || process.env.NEXT_PUBLIC_HOOK_ADMIN || "0x4D08af32D60a90Eb5DE76438700F0D9A73D260d4");

/** Treasury wallet that receives HYPE payments. NEXT_PUBLIC_HYPE_PAYMENT_ADDRESS overrides it. */
export const PAY_TO = getAddress(process.env.NEXT_PUBLIC_HYPE_PAYMENT_ADDRESS || "0x25FD1b01228CBEfe8C17EEC3e07F5ae467088587");
export const HYPE_DECIMALS = 18;
/** Quotes are rounded to this many HYPE decimals; the last two of them make each open order's amount unique. */
export const HYPE_QUOTE_DECIMALS = 6;

export const explorerTx = (hash: string) => `${elysium.blockExplorers.default.url}/tx/${hash}`;
export const explorerAddress = (a: string) => `${elysium.blockExplorers.default.url}/address/${a}`;

/** wei -> "0.137452" (HYPE, trailing zeros kept to HYPE_QUOTE_DECIMALS) */
export function formatHype(wei: string | bigint) {
  const s = BigInt(wei).toString().padStart(HYPE_DECIMALS + 1, "0");
  return `${s.slice(0, -HYPE_DECIMALS)}.${s.slice(-HYPE_DECIMALS, -HYPE_DECIMALS + HYPE_QUOTE_DECIMALS)}`;
}

/** 52501234 -> "52.501234" (USDC, used for seller and affiliate payouts) */
export function formatUsdc(units: string | bigint) {
  const s = BigInt(units).toString().padStart(USDC_DECIMALS + 1, "0");
  return `${s.slice(0, -USDC_DECIMALS)}.${s.slice(-USDC_DECIMALS)}`;
}
