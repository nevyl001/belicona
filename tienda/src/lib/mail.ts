import nodemailer from "nodemailer";
import { query } from "./db";

export function isPreviewMailboxConfigured(): boolean {
  return (
    (process.env.PREVIEW_MAILBOX === "1" || Boolean(process.env.VERCEL)) &&
    Boolean(process.env.PREVIEW_MAILBOX_TOKEN?.trim())
  );
}

function transport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "127.0.0.1",
    port: Number(process.env.SMTP_PORT || 1025),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" }
      : undefined,
  });
}

function sender(): string {
  return process.env.RESEND_FROM || process.env.MAIL_FROM || "Belicona Tienda <tienda@localhost>";
}

async function sendWithResend(to: string, subject: string, text: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: sender(),
      to: [to],
      subject,
      text,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Resend no pudo enviar el correo (${response.status}): ${detail.slice(0, 240)}`);
  }
  return true;
}

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  if (process.env.PREVIEW_MAILBOX === "1" || process.env.VERCEL) {
    await query(
      "INSERT INTO preview_mailbox (recipient, subject, body) VALUES ($1, $2, $3)",
      [to, subject, text]
    );
  }
  if (await sendWithResend(to, subject, text)) return;
  if (process.env.SMTP_HOST && process.env.SMTP_HOST !== "127.0.0.1") {
    await transport().sendMail({
      from: sender(),
      to,
      subject,
      text,
    });
    return;
  }
  if (process.env.PREVIEW_MAILBOX === "1" || process.env.VERCEL) return;
  await transport().sendMail({
    from: sender(),
    to,
    subject,
    text,
  });
}

export async function queueOrderEmail(
  orderId: string,
  kind: string,
  recipient: string,
  subject: string,
  body: string
): Promise<void> {
  const inserted = await query<{ id: string }>(
    `INSERT INTO email_outbox (order_id, kind, recipient, subject, body)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [orderId, kind, recipient, subject, body]
  );
  await deliverOutbox(inserted.rows[0].id);
}

export async function deliverOutbox(id: string): Promise<boolean> {
  const row = await query<{
    id: string;
    recipient: string;
    subject: string;
    body: string;
    status: string;
  }>("SELECT id, recipient, subject, body, status FROM email_outbox WHERE id = $1", [id]);
  const item = row.rows[0];
  if (!item) return false;
  if (item.status === "sent") return true;
  try {
    await sendMail(item.recipient, item.subject, item.body);
    await query(
      "UPDATE email_outbox SET status = 'sent', attempts = attempts + 1, sent_at = now(), last_error = NULL WHERE id = $1",
      [id]
    );
    return true;
  } catch (error) {
    await query(
      "UPDATE email_outbox SET status = 'failed', attempts = attempts + 1, last_error = $2 WHERE id = $1",
      [id, error instanceof Error ? error.message : "error"]
    );
    return false;
  }
}

export async function retryOrderEmails(orderId: string, kind?: string): Promise<number> {
  const rows = await query<{ id: string }>(
    `SELECT id FROM email_outbox
     WHERE order_id = $1 AND status <> 'sent' AND ($2::text IS NULL OR kind = $2)
     ORDER BY created_at`,
    [orderId, kind ?? null]
  );
  let sent = 0;
  for (const row of rows.rows) {
    if (await deliverOutbox(row.id)) sent += 1;
  }
  return sent;
}

export function storeUrl(): string {
  const configured = process.env.NEXT_PUBLIC_STORE_URL?.replace(/\/$/, "");
  if (configured && !configured.includes("localhost")) return configured;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL && process.env.VERCEL_ENV === "production") {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return (configured || "http://localhost:3010").replace(/\/$/, "");
}
