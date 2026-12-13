"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

function money(cents: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(cents / 100);
}

export default function OrderPage() {
  const params = useParams<{ token: string }>();
  const [order, setOrder] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);

  async function load() {
    const response = await fetch(`/api/orders/${params.token}`);
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "No encontramos este pedido.");
      return;
    }
    setOrder(data);
  }

  useEffect(() => {
    void load();
  }, [params.token]);

  async function upload() {
    if (!file) return;
    const form = new FormData();
    form.set("file", file);
    const response = await fetch(`/api/orders/${params.token}/proof`, { method: "POST", body: form });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "No se pudo subir el comprobante.");
      return;
    }
    await load();
  }

  if (error && !order) {
    return <main className="wrap"><p className="error">{error}</p></main>;
  }
  if (!order) return <main className="wrap"><p>Cargando pedido…</p></main>;

  const status = String(order.paymentStatus);
  const lines = (order.lines || []) as Array<{ presentation_name: string; quantity: number; line_total_cents: number }>;

  return (
    <main className="wrap">
      <header className="top">
        <img src="/brand/logo-belicona.webp" alt="Belicona" />
      </header>
      <section className="hero stack">
        <h1>Pedido {String(order.folio)}</h1>
        {status === "pendiente_enlace" ? (
          <p>Recibimos tu pedido. Te avisaremos por correo cuando puedas pagarlo.</p>
        ) : null}
        {order.paidMessage ? <p className="notice ok">{String(order.paidMessage)}</p> : null}
        <p>Total: {money(Number(order.totalCents))}</p>
        <p className="muted">Cobro: {status} · Envío: {String(order.fulfillmentStatus)}</p>
        <ul>
          {lines.map((line, index) => (
            <li key={index}>{line.quantity} × {line.presentation_name} · {money(line.line_total_cents)}</li>
          ))}
        </ul>
        {order.clipUrl && status !== "pagado" && status !== "cancelado" ? (
          <a className="btn" href={String(order.clipUrl)} target="_blank" rel="noreferrer">
            Pagar con Clip · {money(Number(order.totalCents))}
          </a>
        ) : null}
        {order.clipUrl && status !== "pagado" && status !== "cancelado" ? (
          <div className="card">
            <h2>Subir comprobante de pago</h2>
            <p className="muted">JPG, PNG o PDF. Máximo 8 MB.</p>
            <input type="file" accept="image/jpeg,image/png,application/pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} />
            <button className="btn" onClick={() => void upload()}>Subir comprobante de pago</button>
          </div>
        ) : null}
        {status === "en_revision" ? <p>Tu comprobante está en revisión.</p> : null}
        {order.fulfillmentStatus === "enviado" ? (
          <p>Enviado con {String(order.carrier || "mensajería")} {order.trackingRef ? `· ${String(order.trackingRef)}` : ""}</p>
        ) : null}
        {error ? <p className="error">{error}</p> : null}
      </section>
    </main>
  );
}
