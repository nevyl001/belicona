"use client";

import { useState } from "react";

export type PublicOrder = {
  folio: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  totalCents: number;
  clipUrl?: string | null;
  carrier?: string | null;
  trackingRef?: string | null;
  paidMessage?: string | null;
  lines?: Array<{ presentation_name: string; quantity: number; line_total_cents: number }>;
};

function money(cents: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(cents / 100);
}

const PAYMENT_LABEL: Record<string, string> = {
  pendiente_enlace: "Pendiente de enlace",
  pendiente_pago: "Pendiente de pago",
  en_revision: "En revisión",
  pagado: "Pagado",
  cancelado: "Cancelado",
  requiere_revision: "Requiere revisión",
};

const SHIPPING_LABEL: Record<string, string> = {
  sin_enviar: "Sin enviar",
  por_preparar: "Por preparar",
  enviado: "Enviado",
  cancelado: "Cancelado",
};

export function OrderStatus({
  order,
  onUpload,
  error,
}: {
  order: PublicOrder;
  onUpload: (file: File) => Promise<void>;
  error?: string;
}) {
  const [file, setFile] = useState<File | null>(null);
  const status = String(order.paymentStatus);
  const lines = order.lines || [];
  const canPay = Boolean(order.clipUrl) && status !== "pagado" && status !== "cancelado";

  return (
    <section className="hero stack">
      <h1>Pedido {order.folio}</h1>
      {status === "pendiente_enlace" ? (
        <p>Recibimos tu pedido. Te avisaremos por correo cuando puedas pagarlo.</p>
      ) : null}
      {order.paidMessage ? <p className="notice ok">{order.paidMessage}</p> : null}
      <p>Total: {money(Number(order.totalCents))}</p>
      <p className="muted">
        Cobro: {PAYMENT_LABEL[status] || status} · Envío: {SHIPPING_LABEL[order.fulfillmentStatus] || order.fulfillmentStatus}
      </p>
      <ul>
        {lines.map((line, index) => (
          <li key={index}>
            {line.quantity} × {line.presentation_name} · {money(line.line_total_cents)}
          </li>
        ))}
      </ul>
      {canPay ? (
        <a className="btn" href={String(order.clipUrl)} target="_blank" rel="noreferrer">
          Pagar con Clip · {money(Number(order.totalCents))}
        </a>
      ) : null}
      {canPay ? (
        <div className="card">
          <h2>Subir comprobante de pago</h2>
          <p className="muted">JPG, PNG o PDF. Máximo 8 MB.</p>
          <input
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            onChange={(event) => setFile(event.target.files?.[0] || null)}
          />
          <button className="btn" onClick={() => file && void onUpload(file)}>
            Subir comprobante de pago
          </button>
        </div>
      ) : null}
      {status === "en_revision" ? <p>Tu comprobante está en revisión.</p> : null}
      {order.fulfillmentStatus === "enviado" ? (
        <p>
          Guía de entrega: {String(order.carrier || "mensajería")}
          {order.trackingRef ? ` · ${String(order.trackingRef)}` : ""}
        </p>
      ) : null}
      {error ? <p className="error">{error}</p> : null}
    </section>
  );
}
