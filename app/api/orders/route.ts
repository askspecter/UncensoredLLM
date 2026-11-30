import { randomInt } from "crypto";
import { NextResponse } from "next/server";
import { MAX_PURCHASE, MIN_PURCHASE } from "@/lib/data";
import { requireUser } from "@/lib/auth";
import { sql, toMicros, fromMicros } from "@/lib/db";
import { ORDER_TTL_MINUTES, expireStale, failOrder, reserve, settleOrder } from "@/lib/market";
import { createApiKey, newId } from "@/lib/keys";
import { PAY_TO, elysium, formatHype } from "@/lib/chain";
import { hypeUsd, latestBlock, quoteWei } from "@/lib/hype";
import { cardEnabled, cardTerms } from "@/lib/card";

// PAYMENTS_MODE=test settles orders instantly without payment, local testing only.
const TEST_PAYMENTS = process.env.PAYMENTS_MODE === "test";
const cents = (n: number) => Math.round(n * 100);
const MAX_OPEN_ORDERS = 3;

export async function POST(req: Request) {
  const auth = await requireUser(req);
  if (auth.error) return auth.error;
  const { userId } = auth;

  const body = await req.json().catch(() => null);
  const credit = Number(body?.credit);
  // HYPE on Elysium, or card: the buyer buys USDC on Base by card in Privy's onramp and signs it over (lib/card.ts).
  const method = body?.payment === "card" ? "card" as const : "hype" as const;
  if (!Number.isFinite(credit) || credit < MIN_PURCHASE || credit > MAX_PURCHASE) {
    return NextResponse.json({ error: `Amount must be between $${MIN_PURCHASE} and $${MAX_PURCHASE}` }, { status: 400 });
  }
  if (!TEST_PAYMENTS && method === "card" && !cardEnabled) return NextResponse.json({ error: "Card payments are not configured yet" }, { status: 503 });
  let price = 0;
  if (!TEST_PAYMENTS && method === "hype") {
    try { price = await hypeUsd(); } catch { return NextResponse.json({ error: "Could not read the HYPE price. Try again in a moment." }, { status: 503 }); }
  }

  // Room for the new order: the user's oldest unpaid ones step aside instead of blocking checkout.
  await expireStale({ id: userId, keep: MAX_OPEN_ORDERS - 1 });

  // Create the order and reserve its order-book fills atomically, so the quoted price holds until it expires.
  const id = newId("ord");
  const q = await sql.begin(async (tx) => {
    await tx`
      INSERT INTO orders (id, user_id, credit_micros, subtotal_cents, fee_cents, total_cents, payment_method, expires_at)
      VALUES (${id}, ${userId}, ${toMicros(credit)}, 0, 0, 0, ${method}, now() + make_interval(mins => ${ORDER_TTL_MINUTES}))`;
    const q = await reserve(tx, id, userId, credit);
    await tx`UPDATE orders SET subtotal_cents = ${cents(q.subtotal)}, fee_cents = ${cents(q.fee)}, total_cents = ${cents(q.total)} WHERE id = ${id}`;
    return q;
  });

  if (TEST_PAYMENTS) return settleForTest(id, userId, credit, q.total);

  if (method === "card") {
    // USDC (6 decimals) with a sub-cent suffix, so card orders never share an amount with another open order.
    for (let attempt = 0; attempt < 5; attempt++) {
      const units = BigInt(cents(q.total)) * BigInt(10_000) + BigInt(randomInt(1, 10_000));
      try {
        await sql`UPDATE orders SET pay_units = ${units.toString()}, pay_to = ${PAY_TO} WHERE id = ${id}`;
        return NextResponse.json({ id, method, status: "pending", credit, total: q.total, quote: q, card: cardTerms(id, units) }, { status: 201 });
      } catch (e) {
        if ((e as { code?: string }).code !== "23505") throw e;
      }
    }
    await failOrder(id);
    return NextResponse.json({ error: "Busy, please try again" }, { status: 503 });
  }

  // HYPE: the USD total at the current price, plus a unique suffix in the last two quoted decimals so each open
  // order asks for a different amount and a transfer maps to exactly one order.
  const startBlock = (await latestBlock()) - BigInt(20);
  for (let attempt = 0; attempt < 6; attempt++) {
    const wei = quoteWei(q.total, price, randomInt(1, 100));
    try {
      await sql`UPDATE orders SET pay_units = ${wei.toString()}, pay_to = ${PAY_TO}, start_block = ${startBlock.toString()}, pay_usd_per_hype = ${price} WHERE id = ${id}`;
      return NextResponse.json({
        id, method, status: "pending", credit, total: q.total, quote: q,
        pay: { to: PAY_TO, chainId: elysium.id, units: wei.toString(), amount: formatHype(wei), usdPerHype: price },
      }, { status: 201 });
    } catch (e) {
      if ((e as { code?: string }).code !== "23505") throw e; // unique amount collision → retry
    }
  }
  await failOrder(id);
  return NextResponse.json({ error: "Busy, please try again" }, { status: 503 });
}

async function settleForTest(id: string, userId: string, credit: number, total: number) {
  await settleOrder(id, "test");
  const [{ count }] = await sql<{ count: string }[]>`SELECT count(*) FROM api_keys WHERE user_id = ${userId} AND revoked_at IS NULL`;
  const firstKey = Number(count) === 0 ? await createApiKey(userId, "Default") : null;
  const [{ balance_micros }] = await sql<{ balance_micros: string }[]>`SELECT balance_micros FROM users WHERE id = ${userId}`;
  return NextResponse.json({ id, status: "paid", credit, total, balance: fromMicros(balance_micros), apiKey: firstKey?.key ?? null }, { status: 201 });
}
