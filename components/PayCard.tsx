"use client";
import { useCallback, useEffect, useState } from "react";
import { createPublicClient, erc20Abi, formatUnits, http } from "viem";
import { base } from "viem/chains";
import { useAuth } from "./Providers";
import type { Paid } from "./PayHype";

/** What the server asks the buyer to sign for a card order (lib/card.ts cardTerms). */
export type CardTerms = {
  chainId: number; token: `0x${string}`; to: `0x${string}`; units: string; nonce: `0x${string}`;
  domain: { name: string; version: string; chainId: number; verifyingContract: `0x${string}` };
};

const client = createPublicClient({ chain: base, transport: http() });
const TYPES = {
  EIP712Domain: [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }, { name: "verifyingContract", type: "address" }],
  TransferWithAuthorization: [
    { name: "from", type: "address" }, { name: "to", type: "address" }, { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" }, { name: "validBefore", type: "uint256" }, { name: "nonce", type: "bytes32" },
  ],
};

/**
 * Card checkout in two steps: buy USDC on Base with a card in Privy's onramp, then sign it over for this order.
 * Beeper submits the transfer and pays its gas, so the buyer never needs ETH.
 */
export default function PayCard({ orderId, terms, total, onPaid }: { orderId: string; terms: CardTerms; total: number; onPaid: (r: Paid) => void }) {
  const auth = useAuth();
  const me = auth.walletAddress;
  const need = BigInt(terms.units);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [busy, setBusy] = useState<"" | "buy" | "pay">("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    if (!me) return;
    const b = await client.readContract({ address: terms.token, abi: erc20Abi, functionName: "balanceOf", args: [me as `0x${string}`] }).catch(() => null);
    if (b !== null) setBalance(b);
  }, [me, terms.token]);
  useEffect(() => { load(); const t = setInterval(load, 6000); return () => clearInterval(t); }, [load]);

  const enough = balance !== null && balance >= need;
  // The order's last sub-cent digits only keep amounts apart; show it rounded up to the cent the buyer needs.
  const amount = Math.ceil(Number(formatUnits(need, 6)) * 100) / 100;
  // Buy a little over the order so onramp rounding never leaves it a cent short.
  const toBuy = Math.ceil((amount - Number(formatUnits(balance ?? BigInt(0), 6))) * 100 + 1) / 100;

  async function buy() {
    if (!me) return auth.connectWallet();
    setBusy("buy"); setNote("");
    try {
      await auth.buyUsdcWithCard(me, Math.max(toBuy, total));
      setNote("Card purchase submitted. USDC usually lands in a few minutes; this page updates by itself.");
      load();
    } catch (e) {
      const msg = (e as Error).message ?? "";
      setNote(/exit|cancel|close/i.test(msg) ? "Card purchase closed." : msg.slice(0, 160));
    } finally { setBusy(""); }
  }

  async function pay() {
    if (!me) return auth.connectWallet();
    setBusy("pay"); setNote("Sign the payment in your wallet. No gas needed.");
    try {
      const validBefore = Math.floor(Date.now() / 1000) + 3600;
      const signature = await auth.signTypedData(me, terms.chainId, {
        types: TYPES, primaryType: "TransferWithAuthorization", domain: terms.domain,
        message: { from: me, to: terms.to, value: terms.units, validAfter: "0", validBefore: String(validBefore), nonce: terms.nonce },
      });
      setNote("Paying…");
      const res = await fetch(`/api/orders/${orderId}/card`, {
        method: "POST", headers: { "content-type": "application/json", ...(await auth.authHeaders()) },
        body: JSON.stringify({ from: me, validBefore, signature }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.status === "paid") return onPaid(data);
      setNote(data.error ?? "Payment failed, try again.");
    } catch (e) {
      const msg = (e as { shortMessage?: string; message?: string }).shortMessage ?? (e as Error).message;
      setNote(/reject|denied/i.test(msg) ? "Cancelled." : msg.slice(0, 160));
    } finally { setBusy(""); }
  }

  return (
    <div className="mt-5 space-y-3">
      <div className={`rounded-md border p-4 ${enough ? "border-line opacity-60" : "border-ember"}`}>
        <p className="text-sm text-bone"><span className="font-mono text-mute">1.</span> Buy USDC with your card</p>
        <p className="mt-1 text-xs text-mute">Card, Apple Pay or Google Pay through Stripe or MoonPay, straight into your Beeper wallet. The provider may ask to verify your identity.</p>
        <button onClick={buy} disabled={Boolean(busy) || enough} className="btn btn-primary mt-3 w-full disabled:opacity-50">
          {busy === "buy" ? "Opening…" : !me ? "Connect wallet" : enough ? "Done" : `Buy ${toBuy > 0 ? `$${Math.max(toBuy, total).toFixed(2)}` : ""} USDC by card`}
        </button>
      </div>
      <div className={`rounded-md border p-4 ${enough ? "border-ember" : "border-line"}`}>
        <p className="text-sm text-bone"><span className="font-mono text-mute">2.</span> Pay {amount.toFixed(2)} USDC</p>
        <p className="mt-1 text-xs text-mute">
          {balance === null ? "Checking your USDC balance…" : `Your wallet holds ${Number(formatUnits(balance, 6)).toFixed(2)} USDC on Base.`} You only sign; Beeper pays the network fee.
        </p>
        <button onClick={pay} disabled={Boolean(busy) || !enough} className="btn btn-primary mt-3 w-full disabled:opacity-50">
          {busy === "pay" ? "Paying…" : `Pay ${amount.toFixed(2)} USDC`}
        </button>
      </div>
      {note && <p className="text-sm text-mute">{note}</p>}
      <p className="text-[11px] text-mute">Card purchases are available in the US (except New York) and the EU for now, through Privy&apos;s partners.</p>
    </div>
  );
}
