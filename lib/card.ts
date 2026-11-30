// Card payments without a card merchant account. The buyer buys USDC on Base with a card in Privy's onramp
// (Stripe or MoonPay take the card and do the KYC), then signs an EIP-3009 transferWithAuthorization for the
// order. Beeper's server wallet submits it and pays the gas, so the buyer needs no ETH, and the USDC goes
// straight from the buyer's wallet to the treasury. The authorization's nonce is derived from the order id, so
// it can pay for that order only, once.
import { createPublicClient, createWalletClient, getAddress, http, keccak256, parseAbi, parseSignature, toHex, verifyTypedData, type Hex } from "viem";
import { base } from "viem/chains";
import { PAY_TO } from "./chain";
import { serverAccount } from "./server-wallet";

/** Circle's native USDC on Base (6 decimals). */
export const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;
const DOMAIN = { name: "USD Coin", version: "2", chainId: base.id, verifyingContract: BASE_USDC } as const;
export const TRANSFER_TYPES = {
  TransferWithAuthorization: [
    { name: "from", type: "address" }, { name: "to", type: "address" }, { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" }, { name: "validBefore", type: "uint256" }, { name: "nonce", type: "bytes32" },
  ],
} as const;
const USDC_ABI = parseAbi([
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s)",
  "function balanceOf(address) view returns (uint256)",
  "function authorizationState(address authorizer, bytes32 nonce) view returns (bool)",
]);

const transport = http(process.env.BASE_RPC_URL || undefined);
const client = createPublicClient({ chain: base, transport });
const wallet = serverAccount ? createWalletClient({ account: serverAccount, chain: base, transport }) : null;

/** Card checkout needs the server wallet, which pays the gas on Base. */
export const cardEnabled = Boolean(wallet);

export const orderNonce = (orderId: string): Hex => keccak256(toHex(`beeper-order:${orderId}`));

/** What the buyer signs for an order: shown to the page, and rebuilt on the server to check the signature. */
export function cardTerms(orderId: string, units: bigint) {
  return {
    chainId: base.id, token: BASE_USDC, to: PAY_TO, units: units.toString(),
    nonce: orderNonce(orderId), domain: DOMAIN,
  };
}

export const usdcOnBase = (address: string) => client.readContract({ address: BASE_USDC, abi: USDC_ABI, functionName: "balanceOf", args: [getAddress(address)] });

/**
 * Checks the buyer's signed authorization for `units` and submits it. Resolves to the transfer's tx hash, or an
 * error safe to show the buyer.
 */
export async function settleCardPayment(o: { orderId: string; units: bigint; from: string; validBefore: number; signature: Hex }): Promise<{ txHash: Hex } | { error: string }> {
  if (!wallet) return { error: "Card checkout is not configured" };
  const from = getAddress(o.from);
  const message = { from, to: PAY_TO, value: o.units, validAfter: BigInt(0), validBefore: BigInt(o.validBefore), nonce: orderNonce(o.orderId) };
  if (o.validBefore < Math.floor(Date.now() / 1000) + 30) return { error: "This signature has expired. Sign again." };
  const ok = await verifyTypedData({ address: from, domain: DOMAIN, types: TRANSFER_TYPES, primaryType: "TransferWithAuthorization", message, signature: o.signature }).catch(() => false);
  if (!ok) return { error: "The signature does not match this order." };
  const [balance, used] = await Promise.all([
    usdcOnBase(from),
    client.readContract({ address: BASE_USDC, abi: USDC_ABI, functionName: "authorizationState", args: [from, message.nonce] }),
  ]);
  if (used) return { error: "This order was already paid." };
  if (balance < o.units) return { error: "Your wallet does not hold enough USDC on Base yet. Finish the card purchase first." };
  const { v, r, s } = parseSignature(o.signature);
  const args = [from, message.to, message.value, message.validAfter, message.validBefore, message.nonce, Number(v ?? BigInt(27)), r, s] as const;
  try {
    await client.simulateContract({ account: wallet.account!, address: BASE_USDC, abi: USDC_ABI, functionName: "transferWithAuthorization", args });
    const txHash = await wallet.writeContract({ address: BASE_USDC, abi: USDC_ABI, functionName: "transferWithAuthorization", args });
    const receipt = await client.waitForTransactionReceipt({ hash: txHash, timeout: 90_000 });
    if (receipt.status !== "success") return { error: "The payment failed on chain. Nothing was charged." };
    return { txHash };
  } catch (e) {
    console.error("[card] transferWithAuthorization failed", (e as Error).message.slice(0, 300));
    return { error: "Could not submit the payment right now. Try again in a minute." };
  }
}
