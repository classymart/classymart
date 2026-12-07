// Server-only: sends the shop owner a "new order" email through Resend's REST API.
// Import this only from server code (server actions / route handlers).
// It NEVER throws and is bounded by a short timeout, so it can't break or hang an order.
import type { OrderItemSnapshot } from "@/lib/orderPricing";

const RESEND_URL = "https://api.resend.com/emails";
const FROM = "Classy Mart Orders <orders@classymart2024.com>";
const TIMEOUT_MS = 3000;
const DEFAULT_SITE_URL = "https://classymart2024.com";

export interface OrderNotification {
  orderId: string;
  orderNumber: number | string;
  customer: { name: string; phone: string; address: string; email?: string | null };
  items: OrderItemSnapshot[];
  subtotal: number;
  shippingCost: number;
  totalAmount: number;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const oneLine = (v: unknown) => String(v ?? "").replace(/[\r\n]+/g, " ").trim();
const money = (n: number) => `৳${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const colorLabel = (c: OrderItemSnapshot["color"]) => (typeof c === "string" ? c : c?.name || "");

export async function sendOrderNotification(o: OrderNotification): Promise<void> {
  try {
    const apiKey = process.env.RESEND_API_KEY;
    const to = process.env.ORDER_NOTIFY_EMAIL;
    if (!apiKey || !to) {
      console.log("orderEmail: skipped (RESEND_API_KEY or ORDER_NOTIFY_EMAIL not set)");
      return;
    }

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, "");
    const adminUrl = `${siteUrl}/admin/orders/${encodeURIComponent(o.orderId)}`;
    const when = new Date().toLocaleString("en-GB", {
      timeZone: "Asia/Dhaka",
      dateStyle: "medium",
      timeStyle: "short",
    });

    const subject = `New order #${o.orderNumber} - ${oneLine(o.customer.name)} - ${money(o.totalAmount)}`;

    const rows = o.items.map((i) => ({
      name: i.name,
      size: i.size || "-",
      color: colorLabel(i.color) || "-",
      qty: i.quantity,
      unit: i.price,
      line: i.price * i.quantity,
    }));

    const td = "padding:6px 10px;border:1px solid #ddd;";
    const itemsHtml = rows
      .map(
        (r) =>
          `<tr><td style="${td}">${escapeHtml(r.name)}</td><td style="${td}">${escapeHtml(r.size)}</td>` +
          `<td style="${td}">${escapeHtml(r.color)}</td><td style="${td}text-align:right;">${r.qty}</td>` +
          `<td style="${td}text-align:right;">${money(r.unit)}</td><td style="${td}text-align:right;">${money(r.line)}</td></tr>`
      )
      .join("");

    const html =
      `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;">` +
      `<h2>New order #${escapeHtml(o.orderNumber)}</h2>` +
      `<p><b>Date:</b> ${escapeHtml(when)}<br>` +
      `<b>Customer:</b> ${escapeHtml(o.customer.name)}<br>` +
      `<b>Phone:</b> ${escapeHtml(o.customer.phone)}<br>` +
      (o.customer.email ? `<b>Email:</b> ${escapeHtml(o.customer.email)}<br>` : "") +
      `<b>Address:</b> ${escapeHtml(o.customer.address)}</p>` +
      `<table style="border-collapse:collapse;"><thead><tr>` +
      ["Item", "Size", "Color", "Qty", "Unit", "Total"]
        .map((h) => `<th style="${td}background:#f5f5f5;text-align:left;">${h}</th>`)
        .join("") +
      `</tr></thead><tbody>${itemsHtml}</tbody></table>` +
      `<p>Subtotal: ${money(o.subtotal)}<br>Shipping: ${money(o.shippingCost)}<br>` +
      `<b>Total: ${money(o.totalAmount)}</b></p>` +
      `<p><a href="${escapeHtml(adminUrl)}">Open order in admin</a></p></div>`;

    const text = [
      `New order #${o.orderNumber}`,
      `Date: ${when}`,
      `Customer: ${oneLine(o.customer.name)}`,
      `Phone: ${oneLine(o.customer.phone)}`,
      ...(o.customer.email ? [`Email: ${oneLine(o.customer.email)}`] : []),
      `Address: ${oneLine(o.customer.address)}`,
      "",
      "Items:",
      ...rows.map(
        (r) =>
          `- ${oneLine(r.name)} | size ${oneLine(r.size)} | color ${oneLine(r.color)} | qty ${r.qty} | ${money(r.unit)} each | ${money(r.line)}`
      ),
      "",
      `Subtotal: ${money(o.subtotal)}`,
      `Shipping: ${money(o.shippingCost)}`,
      `Total: ${money(o.totalAmount)}`,
      "",
      `Admin: ${adminUrl}`,
    ].join("\n");

    const res = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [to], subject, html, text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      console.error(`orderEmail: Resend responded ${res.status}: ${detail}`);
    }
  } catch (err) {
    const e = err as { name?: string; message?: string };
    console.error(`orderEmail: failed (${e?.name ?? "Error"}): ${e?.message ?? ""}`);
  }
}
