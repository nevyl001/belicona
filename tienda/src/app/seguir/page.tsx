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
        <header className="track-header">
          <div className="track-eyebrow-row">
            <span className="track-mini-emblem" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                <line x1="12" y1="22.08" x2="12" y2="12" />
              </svg>
            </span>
            <p className="eyebrow">Consulta como invitado</p>
          </div>
          <h1 className="track-title">Seguir mi pedido</h1>
          <p className="muted track-subtitle">
            Consulta el avance de tu orden, retoma tu pago con Clip o revisa tu guía.
          </p>
        </header>

        <form className="card track-concierge-card" onSubmit={onSubmit}>
          <label className="field">
            <span className="field-label">Correo con el que compraste</span>
            <input
              className="input"
              type="email"
              inputMode="email"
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
              className="input track-folio-input"
              type="text"
              required
              autoCapitalize="characters"
              spellCheck={false}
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

          <button type="submit" className="btn btn-primary btn-block track-submit-btn" disabled={loading}>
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

        <nav className="track-micro-timeline" aria-label="Cómo funciona tu pedido">
          <span className="track-micro-step">
            <strong className="tnum">1.</strong> Confirmamos
          </span>
          <span className="track-micro-line" aria-hidden="true" />
          <span className="track-micro-step">
            <strong className="tnum">2.</strong> Pagas con Clip
          </span>
          <span className="track-micro-line" aria-hidden="true" />
          <span className="track-micro-step">
            <strong className="tnum">3.</strong> Recibes
          </span>
        </nav>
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
