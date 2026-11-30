import { NextResponse } from "next/server";
import { isHex } from "viem";
import { requireUser } from "@/lib/auth";
import { sql, fromMicros } from "@/lib/db";
import { settleOrder } from "@/lib/market";
import { createApiKey } from "@/lib/keys";
import { settleCardPayment } from "@/lib/card";

export const maxDuration = 120;

/** Pays a card order with the buyer's signed USDC authorization on Base; Beeper submits it and pays the gas. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const { from, signature } = body ?? {};
  const validBefore = Number(body?.validBefore);
  if (typeof from !== "string" || typeof signature !== "string" || !isHex(signature) || !Number.isFinite(validBefore)) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const [o] = await sql<{ status: string; pay_units: string | null; tx_hash: string | null }[]>`
    SELECT status, pay_units, tx_hash FROM orders WHERE id = ${id} AND user_id = ${auth.userId} AND payment_method = 'card'`;
  if (!o || !o.pay_units) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (o.status === "paid") return NextResponse.json({ status: "paid", txHash: o.tx_hash });
  // An expired order can still be paid; settleOrder re-takes or covers its fills.
  if (o.status !== "pending" && o.status !== "expired") return NextResponse.json({ error: "This order can no longer be paid" }, { status: 409 });

  const r = await settleCardPayment({ orderId: id, units: BigInt(o.pay_units), from, validBefore, signature });
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });

  await sql`UPDATE orders SET tx_hash = ${r.txHash}, payer = ${from.toLowerCase()} WHERE id = ${id} AND tx_hash IS NULL`;
  await settleOrder(id, r.txHash);

  const [{ count }] = await sql<{ count: string }[]>`SELECT count(*) FROM api_keys WHERE user_id = ${auth.userId} AND revoked_at IS NULL`;
  const firstKey = Number(count) === 0 ? await createApiKey(auth.userId, "Default") : null;
  const [{ balance_micros }] = await sql<{ balance_micros: string }[]>`SELECT balance_micros FROM users WHERE id = ${auth.userId}`;
  return NextResponse.json({
    status: "paid", txHash: r.txHash, explorer: `https://basescan.org/tx/${r.txHash}`,
    balance: fromMicros(balance_micros), apiKey: firstKey?.key ?? null,
  });
}
