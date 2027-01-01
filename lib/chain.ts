// X Layer (OKX's Ethereum L2, chain id 196). Buyers pay in OKB, its native coin. Shared by client and server.
// Network details from https://web3.okx.com/xlayer/docs/developer/build-on-xlayer/network-information
import { defineChain, getAddress } from "viem";

export const xlayer = defineChain({
  id: 196,
  name: "X Layer",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.xlayer.tech", "https://xlayerrpc.okx.com"] } },
  blockExplorers: { default: { name: "OKX Explorer", url: "https://www.okx.com/web3/explorer/xlayer" } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
});

// USDC on X Layer (6 decimals), used for seller and affiliate payouts. Look-alike tokens exist: always match this address.
export const USDC = "0x74b7F16337b8972027F6196A17a631aC6dE26d22" as const;
export const USDC_DECIMALS = 6;

/** Admin wallet for admin-only pages (payouts, supply restocking). */
export const ADMIN_WALLET = getAddress(process.env.NEXT_PUBLIC_ADMIN_WALLET || "0x4D08af32D60a90Eb5DE76438700F0D9A73D260d4");

/** Treasury wallet that receives OKB payments. NEXT_PUBLIC_OKB_PAYMENT_ADDRESS overrides it. */
export const PAY_TO = getAddress(process.env.NEXT_PUBLIC_OKB_PAYMENT_ADDRESS || "0x25FD1b01228CBEfe8C17EEC3e07F5ae467088587");
export const OKB_DECIMALS = 18;
/** Quotes are rounded to this many OKB decimals; the last two of them make each open order's amount unique. */
export const OKB_QUOTE_DECIMALS = 6;

export const explorerTx = (hash: string) => `${xlayer.blockExplorers.default.url}/tx/${hash}`;
export const explorerAddress = (a: string) => `${xlayer.blockExplorers.default.url}/address/${a}`;

/** wei -> "0.137452" (OKB, trailing zeros kept to OKB_QUOTE_DECIMALS) */
export function formatOkb(wei: string | bigint) {
  const s = BigInt(wei).toString().padStart(OKB_DECIMALS + 1, "0");
  return `${s.slice(0, -OKB_DECIMALS)}.${s.slice(-OKB_DECIMALS, -OKB_DECIMALS + OKB_QUOTE_DECIMALS)}`;
}

/** 52501234 -> "52.501234" (USDC, used for seller and affiliate payouts) */
export function formatUsdc(units: string | bigint) {
  const s = BigInt(units).toString().padStart(USDC_DECIMALS + 1, "0");
  return `${s.slice(0, -USDC_DECIMALS)}.${s.slice(-USDC_DECIMALS)}`;
}
