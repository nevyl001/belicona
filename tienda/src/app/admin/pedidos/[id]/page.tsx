"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AdminNav } from "../../AdminNav";

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [url, setUrl] = useState("");
  const [reference, setReference] = useState("");
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const response = await fetch(`/api/admin/orders/${params.id}`);
    if (response.status === 401) {
      router.replace("/admin");
      return;
    }
    setData(await response.json());
  }

  useEffect(() => {
    void load();
  }, [params.id]);

  async function act(body: Record<string, unknown>) {
    const response = await fetch(`/api/admin/orders/${params.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    setMessage(response.ok ? "Acción registrada." : result.error);
    await load();
  }

  if (!data?.order) return <main className="wrap"><p>Cargando…</p></main>;
  const order = data.order as Record<string, string | number | boolean | null>;
  const packing = (data.packing || []) as Array<{ name: string; quantity: number; unit_label: string }>;
  const lines = (data.lines || []) as Array<{ quantity: number; presentation_name: string }>;
  const proofs = (data.proofs || []) as Array<{ id: string; mime: string }>;

  return (
    <main className="wrap">
      <header className="top"><img src="/brand/logo-belicona.webp" alt="Belicona" /></header>
      <AdminNav />
      <h1>{String(order.folio)}</h1>
      {message ? <p className="notice">{message}</p> : null}
      <p>Total a cobrar: {(Number(order.total_cents) / 100).toFixed(2)} MXN</p>
      <p className="muted">Cobro: {String(order.payment_status)} · Envío: {String(order.fulfillment_status)}</p>
      <section className="card">
        <h2>Qué empacar</h2>
        <ul>
          {lines.map((line, index) => <li key={index}>{line.quantity} × {line.presentation_name}</li>)}
        </ul>
        <ul>
          {packing.map((item) => <li key={item.name}>{item.quantity} {item.unit_label} de {item.name}</li>)}
        </ul>
        <p>{String(order.customer_name)} · {String(order.customer_phone)} · {String(order.customer_email)}</p>
        <p>
          {String(order.street)} {String(order.exterior_number)} {order.interior_number ? `Int. ${String(order.interior_number)}` : ""}, {String(order.colonia)}, {String(order.cp)}, {String(order.municipio)}, {String(order.entidad)}
        </p>
      </section>
      <section className="card" style={{ marginTop: 12 }}>
        <label className="field">
          <span>Enlace de pago de Clip</span>
          <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://..." />
        </label>
        <button className="btn" onClick={() => void act({ action: "clip", url })}>Publicar enlace</button>
      </section>
      <section className="card" style={{ marginTop: 12 }}>
        <h2>Comprobantes</h2>
        {proofs.map((proof) => (
          <p key={proof.id}><a href={`/api/admin/proofs/${proof.id}`} target="_blank" rel="noreferrer">Ver comprobante · {proof.mime}</a></p>
        ))}
        <label className="field">
          <span>Referencia de Clip</span>
          <input value={reference} onChange={(event) => setReference(event.target.value)} />
        </label>
        <button className="btn" onClick={() => void act({ action: "confirm", reference })}>Confirmar pago</button>
      </section>
      <section className="card" style={{ marginTop: 12 }}>
        <label className="field"><span>Empresa o repartidor</span><input value={carrier} onChange={(event) => setCarrier(event.target.value)} /></label>
        <label className="field"><span>Guía o referencia</span><input value={tracking} onChange={(event) => setTracking(event.target.value)} /></label>
        <button className="btn" onClick={() => void act({ action: "dispatch", carrier, tracking })}>Marcar como enviado</button>
      </section>
      <section className="card" style={{ marginTop: 12, marginBottom: 40 }}>
        <button className="btn secondary" onClick={() => void act({ action: "cancel" })}>Cancelar y liberar</button>
        <button className="btn secondary" onClick={() => void act({ action: "cancel", noChargeConfirmed: true, linkDisabled: true })}>
          Cancelar tras verificar que no hubo cobro
        </button>
        <button className="btn secondary" onClick={() => void act({ action: "cancel", uncertain: true })}>Marcar requiere revisión</button>
        <button className="btn secondary" onClick={() => void act({ action: "retry-email" })}>Reintentar avisos</button>
      </section>
    </main>
  );
}
