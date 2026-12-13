"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { formatMxn } from "@/lib/money";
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
  const [error, setError] = useState("");

  async function load() {
    const response = await fetch(`/api/admin/orders/${params.id}`);
    if (response.status === 401) {
      router.replace("/admin");
      return;
    }
    const payload = await response.json();
    setData(payload);
    if (payload?.order?.clip_url && !url) {
      setUrl(String(payload.order.clip_url));
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function act(body: Record<string, unknown>) {
    setMessage("");
    setError("");
    const response = await fetch(`/api/admin/orders/${params.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (response.ok) {
      setMessage("Acción registrada correctamente.");
    } else {
      setError(result.error || "No se pudo ejecutar la acción.");
    }
    await load();
  }

  if (!data?.order) {
    return (
      <main className="store-shell">
        <AdminNav />
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>Cargando detalle del pedido…</p>
        </div>
      </main>
    );
  }

  const order = data.order as Record<string, string | number | boolean | null>;
  const packing = (data.packing || []) as Array<{ name: string; quantity: number; unit_label: string }>;
  const lines = (data.lines || []) as Array<{ quantity: number; presentation_name: string }>;
  const proofs = (data.proofs || []) as Array<{ id: string; mime: string }>;

  return (
    <main className="store-shell">
      <AdminNav />

      <div className="stage-enter" style={{ display: "grid", gap: 18 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <Link href="/admin/pedidos" className="field-hint">
              ← Volver a pedidos
            </Link>
            <h1 style={{ margin: "6px 0 0", fontSize: "clamp(1.7rem, 3.6vw, 2.3rem)" }}>
              {String(order.folio)}
            </h1>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <span className="badge">Pago: {String(order.payment_status)}</span>
            <span className="badge">Envío: {String(order.fulfillment_status)}</span>
            <span className="badge accent tnum">{formatMxn(Number(order.total_cents || 0))} MXN</span>
          </div>
        </div>

        {message && <div className="status-banner ok" role="status">{message}</div>}
        {error && <div className="status-banner err" role="alert">{error}</div>}

        <div className="order-status-grid">
          <section className="card" style={{ display: "grid", gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Qué empacar</h2>
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>
              {lines.map((line, index) => (
                <li key={index}>{line.quantity} × {line.presentation_name}</li>
              ))}
            </ul>
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10 }}>
              <div className="eyebrow">Desglose físico</div>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {packing.map((item) => (
                  <li key={item.name}>{item.quantity} {item.unit_label} de {item.name}</li>
                ))}
              </ul>
            </div>
          </section>

          <section className="card" style={{ display: "grid", gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Destinatario y dirección</h2>
            <div>
              <strong>{String(order.customer_name)}</strong>
            </div>
            <div className="field-hint">
              {String(order.customer_phone)} · {String(order.customer_email)}
            </div>
            <p style={{ margin: 0, lineHeight: 1.5 }}>
              {String(order.street)} {String(order.exterior_number)}{" "}
              {order.interior_number ? `Int. ${String(order.interior_number)}` : ""},{" "}
              {String(order.colonia)}, CP {String(order.cp)}, {String(order.municipio)},{" "}
              {String(order.entidad)}
            </p>
          </section>
        </div>

        <div className="order-status-grid">
          <section className="card" style={{ display: "grid", gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: "1.15rem" }}>1. Enlace de pago Clip</h2>
            <label className="field">
              <span className="field-label">URL del enlace Clip</span>
              <input
                className="input"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://pago.clip.mx/..."
              />
            </label>
            <button className="btn btn-primary" type="button" onClick={() => void act({ action: "clip", url })}>
              Publicar enlace
            </button>
          </section>

          <section className="card" style={{ display: "grid", gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: "1.15rem" }}>2. Comprobantes y confirmación</h2>
            {proofs.length === 0 ? (
              <p className="field-hint" style={{ margin: 0 }}>Aún no hay comprobantes adjuntos.</p>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {proofs.map((proof) => (
                  <a
                    key={proof.id}
                    href={`/api/admin/proofs/${proof.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    Ver comprobante ({proof.mime}) ↗
                  </a>
                ))}
              </div>
            )}
            <label className="field">
              <span className="field-label">Referencia de pago Clip</span>
              <input
                className="input"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="Ej. CLIP-99812"
              />
            </label>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => void act({ action: "confirm", reference })}
            >
              Confirmar pago
            </button>
          </section>
        </div>

        <section className="card" style={{ display: "grid", gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: "1.15rem" }}>3. Despacho y mensajería</h2>
          <div className="checkout-grid-2">
            <label className="field">
              <span className="field-label">Empresa o repartidor *</span>
              <input
                className="input"
                value={carrier}
                onChange={(event) => setCarrier(event.target.value)}
                placeholder="Ej. Estafeta / Repartidor local"
              />
            </label>
            <label className="field">
              <span className="field-label">Guía o referencia *</span>
              <input
                className="input"
                value={tracking}
                onChange={(event) => setTracking(event.target.value)}
                placeholder="Ej. GUIA-001"
              />
            </label>
          </div>
          <div>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => void act({ action: "dispatch", carrier, tracking })}
            >
              Marcar como enviado
            </button>
          </div>
        </section>

        <section className="card" style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <button
            className="btn btn-secondary btn-sm"
            type="button"
            onClick={() => void act({ action: "cancel" })}
          >
            Cancelar y liberar inventario
          </button>
          <button
            className="btn btn-secondary btn-sm"
            type="button"
            onClick={() =>
              void act({ action: "cancel", noChargeConfirmed: true, linkDisabled: true })
            }
          >
            Cancelar tras verificar que no hubo cobro
          </button>
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={() => void act({ action: "cancel", uncertain: true })}
          >
            Marcar requiere revisión
          </button>
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={() => void act({ action: "retry-email" })}
          >
            Reintentar avisos por correo
          </button>
        </section>
      </div>
    </main>
  );
}
