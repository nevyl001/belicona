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
    <main className="store-shell">
      <div className="track-wrap stage-enter">
        <div className="track-header">
          <p className="eyebrow">Consulta como invitado</p>
          <h1 style={{ margin: 0, fontSize: "clamp(1.9rem, 4.2vw, 2.7rem)" }}>
            Seguir mi pedido
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            Ingresa el correo con el que compraste y tu número de orden para pagar con Clip, adjuntar comprobante o revisar tu envío.
          </p>
        </div>

        <form className="card track-form-card" onSubmit={onSubmit} style={{ display: "grid", gap: 14 }}>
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
              className="input"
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
            {loading ? "Consultando pedido…" : "Consultar pedido"}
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
