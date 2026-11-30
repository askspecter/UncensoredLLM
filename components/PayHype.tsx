"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "./Providers";
import { explorerTx, elysium } from "@/lib/chain";

/** A HYPE order: send exactly `amount` HYPE (`units` wei) to `to` on Elysium. */
export type HypePay = { to: `0x${string}`; units: string; amount: string; usdPerHype?: number };
export type Paid = { status: "paid"; txHash?: string; balance?: number; apiKey?: string | null };

function Copy({ text, label }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => { navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}
      className="shrink-0 rounded border border-line px-3 py-1 text-xs text-mute hover:text-bone">
      {done ? "Copied ✓" : label ?? "Copy"}
    </button>
  );
}

export default function PayHype({ orderId, pay, onPaid, headers }: {
  orderId: string; pay: HypePay; onPaid: (r: Paid) => void;
  /** Auth headers override, used by burner accounts. */
  headers?: () => Promise<Record<string, string>>;
}) {
  const auth = useAuth();
  const authHeaders = headers ?? auth.authHeaders;
  const [sending, setSending] = useState(false);
  const [txHash, setTxHash] = useState("");
  const [manualHash, setManualHash] = useState("");
  const [note, setNote] = useState("");
  const paidRef = useRef(false);

  const confirm = useCallback(async (hash?: string) => {
    if (paidRef.current) return;
    const res = await fetch(`/api/orders/${orderId}/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify(hash ? { txHash: hash } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (data.status === "paid") { paidRef.current = true; onPaid(data); }
    else if (data.error && hash) setNote(data.error);
  }, [orderId, authHeaders, onPaid]);

  // Watch the chain every few seconds, also catches payments sent from another wallet or an exchange.
  useEffect(() => {
    const t = setInterval(() => confirm(txHash || undefined), 6000);
    return () => clearInterval(t);
  }, [confirm, txHash]);

  async function payWithWallet() {
    if (!auth.walletAddress) return auth.connectWallet();
    setSending(true); setNote("");
    try {
      const hash = await auth.sendHype(pay.to, BigInt(pay.units));
      setTxHash(hash);
      setNote("Sent. Waiting for confirmation…");
      await confirm(hash);
    } catch (e) {
      const msg = (e as { shortMessage?: string; message?: string }).shortMessage ?? (e as Error).message;
      setNote(/reject|denied/i.test(msg) ? "Transaction cancelled." : msg.slice(0, 160));
    } finally { setSending(false); }
  }

  return (
    <div className="mt-5 space-y-4">
      <div className="rounded-md border border-line bg-ink p-4">
        <p className="text-xs text-mute">Send exactly</p>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="font-mono text-2xl text-bone">{pay.amount} <span className="text-base text-mute">HYPE</span></p>
          <Copy text={pay.amount} />
        </div>
        <p className="mt-1 text-[11px] text-mute">The last digits identify your order. Send this exact amount.{pay.usdPerHype ? ` Priced at $${pay.usdPerHype.toFixed(2)} per HYPE.` : ""}</p>
      </div>

      <div className="rounded-md border border-line bg-ink p-4">
        <p className="text-xs text-mute">To address · Elysium ({elysium.id})</p>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="break-all font-mono text-sm text-bone">{pay.to}</p>
          <Copy text={pay.to} />
        </div>
        <p className="mt-2 text-[11px] text-mute">Send native HYPE on Elysium (chain {elysium.id}), not on HyperEVM or Hyperliquid, and not a wrapped token.</p>
      </div>

      {auth.enabled && (
        <button onClick={payWithWallet} disabled={sending} className="btn btn-primary w-full disabled:opacity-50">
          {sending ? "Confirm in your wallet…" : auth.walletAddress ? `Pay ${pay.amount} HYPE with wallet` : "Connect wallet to pay"}
        </button>
      )}

      <div className="flex items-center gap-2 text-sm text-mute">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-warn" />
        {note || "Watching Elysium for your payment…"}
        {txHash && <a href={explorerTx(txHash)} target="_blank" rel="noreferrer" className="ml-auto text-xs text-ember-soft underline">view tx</a>}
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-mute hover:text-bone">Paid from another wallet or exchange?</summary>
        <form onSubmit={(e) => { e.preventDefault(); setTxHash(manualHash.trim()); confirm(manualHash.trim()); }} className="mt-2 flex gap-2">
          <input value={manualHash} onChange={(e) => setManualHash(e.target.value)} placeholder="0x… transaction hash"
            className="min-w-0 flex-1 rounded border border-line bg-ink px-4 py-2 font-mono text-xs outline-none focus:border-ember" />
          <button className="btn btn-ghost text-sm">Check</button>
        </form>
        <p className="mt-2 text-xs text-mute">Payments are detected automatically while this page is open. Keep a little extra HYPE for gas, and if your exchange takes a withdrawal fee out of the amount, add it so the exact amount arrives.</p>
      </details>
    </div>
  );
}
