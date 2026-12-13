"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { StoreFooter } from "@/components/StoreFooter";
import { StoreHeader } from "@/components/StoreHeader";
import { OrderStatus, PublicOrderData } from "@/app/pedido/OrderStatus";

function SeguirContent() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [folio, setFolio] = useState("");
  const [order, setOrder] = useState<PublicOrderData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function lookupOrder(targetEmail: string, targetFolio: string) {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: targetEmail.trim(),
          folio: targetFolio.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrder(null);
        setError(data.error || "No encontramos un pedido con esos datos.");
      } else {
        setOrder(data);
      }
    } catch {
      setError("No pudimos consultar tu pedido en este momento.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const qFolio = searchParams?.get("folio") || "";
    const qEmail = searchParams?.get("email") || "";
    if (qFolio) setFolio(qFolio);
    if (qEmail) setEmail(qEmail);
    if (qFolio && qEmail) {
      lookupOrder(qEmail, qFolio);
    }
  }, [searchParams]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    lookupOrder(email, folio);
  }

  return (
    <main className="store-shell track-halo-shell">
      <div className="track-wrap stage-enter">
        <div className="track-header">
          <div className="track-icon-badge" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
              <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
              <line x1="12" y1="22.08" x2="12" y2="12" />
            </svg>
          </div>
          <p className="eyebrow">Consulta como invitado</p>
          <h1 style={{ margin: 0, fontSize: "clamp(2rem, 4.2vw, 2.75rem)" }}>
            Seguir mi pedido
          </h1>
          <p className="muted" style={{ margin: 0, maxWidth: "44ch" }}>
            Ingresa tu correo y número de orden para consultar el avance, pagar con Clip o revisar tu guía de envío.
          </p>
        </div>

        <form className="card track-form-card" onSubmit={onSubmit} style={{ display: "grid", gap: 15 }}>
          <label className="field">
            <span className="field-label">Correo con el que compraste</span>
            <input
              className="input"
              type="email"
              required
              autoComplete="email"
              placeholder="tu@correo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field-label">Número de orden (folio)</span>
            <input
              className="input tnum"
              type="text"
              required
              placeholder="Ej. BEL-261213-XXXX"
              value={folio}
              onChange={(e) => setFolio(e.target.value.toUpperCase())}
            />
          </label>

          {error && (
            <div className="status-banner err" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? "Consultando orden…" : "Consultar estado de orden"}
          </button>
        </form>

        {order && (
          <OrderStatus
            order={order}
            uploadUrl="/api/orders/lookup/proof"
            extraFormData={{ email: email.trim(), folio: folio.trim() }}
            onReload={() => lookupOrder(email, folio)}
          />
        )}

        <section className="track-steps-guide" aria-label="Cómo funciona tu pedido">
          <div className="track-step-mini">
            <span className="track-step-num">Paso 1</span>
            <span className="track-step-title">Confirmamos envío</span>
          </div>
          <div className="track-step-mini">
            <span className="track-step-num">Paso 2</span>
            <span className="track-step-title">Pagas con tu enlace Clip</span>
          </div>
          <div className="track-step-mini">
            <span className="track-step-num">Paso 3</span>
            <span className="track-step-title">Recibes tu pedido</span>
          </div>
        </section>
      </div>
    </main>
  );
}

export default function SeguirPage() {
  return (
    <>
      <StoreHeader />
      <Suspense
        fallback={
          <main className="store-shell">
            <div className="track-wrap">
              <div className="card">
                <p className="muted" style={{ margin: 0 }}>Cargando consulta de pedido…</p>
              </div>
            </div>
          </main>
        }
      >
        <SeguirContent />
      </Suspense>
      <StoreFooter />
    </>
  );
}
