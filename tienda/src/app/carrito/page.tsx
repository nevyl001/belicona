"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { StoreFooter } from "@/components/StoreFooter";
import { StoreHeader } from "@/components/StoreHeader";
import {
  CHECKOUT_IDEMPOTENCY_KEY,
  CP_STORAGE_KEY,
  CartLine,
  clearCart,
  copyToClipboard,
  readCart,
  writeCart,
} from "@/lib/cart";
import { formatMxn } from "@/lib/money";
import { formatPresentationChip, resolveProductMedia } from "@/lib/productMedia";

interface PresentationCatalog {
  id: string;
  name: string;
  priceCents: number;
  available: number;
  soldOut: boolean;
  articleId: string;
  articleName: string;
  unitLabel: string;
  photoUrl: string | null;
  photoPath: string | null;
}

interface CoverageState {
  kind: "idle" | "checking" | "available" | "pending_fee" | "unavailable" | "invalid" | "error";
  message: string;
  cp?: string;
  zone?: string;
  feeCents?: number;
  entidad?: string;
  municipio?: string;
}

interface QuoteData {
  lines: Array<{
    presentationId: string;
    quantity: number;
    unitPriceCents: number;
    lineTotalCents: number;
    title: string;
  }>;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  coverage: {
    cp: string;
    entidad: string;
    municipio: string;
    feeCents: number;
  };
}

interface ReceiptData {
  folio: string;
  accessToken: string;
  totalCents: number;
  subtotalCents: number;
  shippingCents: number;
  email: string;
  lines: QuoteData["lines"];
}

export default function CarritoPage() {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [catalogMap, setCatalogMap] = useState<Record<string, PresentationCatalog>>({});
  const [catalogReady, setCatalogReady] = useState(false);

  const [cp, setCp] = useState("");
  const [coverage, setCoverage] = useState<CoverageState>({ kind: "idle", message: "" });
  const [quote, setQuote] = useState<QuoteData | null>(null);

  const [address, setAddress] = useState({
    name: "",
    email: "",
    phone: "",
    street: "",
    exterior: "",
    interior: "",
    colonia: "",
    municipio: "",
    entidad: "",
    references: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [copiedFolio, setCopiedFolio] = useState(false);
  const [cartPulseKey, setCartPulseKey] = useState(0);

  async function refreshQuote(currentCart: CartLine[], cleanCp: string): Promise<QuoteData | null> {
    if (!/^\d{5}$/.test(cleanCp) || currentCart.length === 0) {
      setQuote(null);
      return null;
    }
    const res = await fetch("/api/checkout/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ cp: cleanCp, lines: currentCart }),
    });
    if (!res.ok) {
      setQuote(null);
      return null;
    }
    const q: QuoteData = await res.json();
    setQuote(q);
    return q;
  }

  async function verifyCp(rawCp: string, cartSnapshot: CartLine[]) {
    const clean = rawCp.replace(/\D/g, "").slice(0, 5);
    setCp(clean);
    try {
      window.localStorage.setItem(CP_STORAGE_KEY, clean);
    } catch {
      // ignore
    }

    if (!/^\d{5}$/.test(clean)) {
      setCoverage({
        kind: "invalid",
        message: "Ingresa un código postal válido de 5 dígitos (conserva ceros iniciales, ej. 02000).",
      });
      setQuote(null);
      return;
    }

    setCoverage({ kind: "checking", message: "Consultando cobertura de envío…" });
    try {
      const res = await fetch("/api/coverage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ cp: clean }),
      });
      const data = await res.json();
      if (!res.ok || data.kind === "error") {
        setCoverage({
          kind: "error",
          message:
            data.message ||
            "No pudimos verificar la cobertura en este momento. Intenta nuevamente.",
        });
        setQuote(null);
        return;
      }

      if (data.kind === "available") {
        setCoverage({
          kind: "available",
          message: "¡Sí contamos con envío en tu zona! Realiza tu compra.",
          cp: clean,
          zone: data.zone,
          feeCents: data.feeCents,
          entidad: data.entidad,
          municipio: data.municipio,
        });
        setAddress((prev) => ({
          ...prev,
          municipio: data.municipio || prev.municipio,
          entidad: data.entidad || prev.entidad,
        }));
        await refreshQuote(cartSnapshot, clean);
      } else if (data.kind === "pending_fee") {
        setCoverage({
          kind: "pending_fee",
          message: data.message || "Estamos por confirmar el costo de envío para tu zona",
          cp: clean,
          zone: data.zone,
          entidad: data.entidad,
          municipio: data.municipio,
        });
        setQuote(null);
      } else if (data.kind === "invalid") {
        setCoverage({
          kind: "invalid",
          message: data.message || "El código postal debe tener 5 dígitos.",
        });
        setQuote(null);
      } else {
        setCoverage({
          kind: "unavailable",
          message:
            data.message ||
            "Esta zona aún está pendiente o fuera de cobertura autorizada.",
        });
        setQuote(null);
      }
    } catch {
      setCoverage({
        kind: "error",
        message: "Ocurrió un error temporal al validar tu código postal. Vuelve a intentarlo.",
      });
      setQuote(null);
    }
  }

  useEffect(() => {
    const initialCart = readCart();
    setCart(initialCart);
    let savedCp = "";
    try {
      savedCp = (window.localStorage.getItem(CP_STORAGE_KEY) || "").replace(/\D/g, "").slice(0, 5);
    } catch {
      savedCp = "";
    }
    if (savedCp) setCp(savedCp);

    fetch("/api/catalog", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        const map: Record<string, PresentationCatalog> = {};
        for (const art of data.articles || []) {
          for (const pres of art.presentations || []) {
            map[pres.id] = {
              id: pres.id,
              name: pres.name,
              priceCents: pres.priceCents,
              available: pres.available,
              soldOut: pres.soldOut,
              articleId: art.id,
              articleName: art.name,
              unitLabel: art.unitLabel || "lata",
              photoUrl: art.photoUrl || null,
              photoPath: art.photoPath || null,
            };
          }
        }
        setCatalogMap(map);
        setCatalogReady(true);
        if (/^\d{5}$/.test(savedCp) && initialCart.length > 0) {
          verifyCp(savedCp, initialCart);
        }
      })
      .catch(() => setCatalogReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateLineQty(presentationId: string, delta: number) {
    const item = catalogMap[presentationId];
    const maxAvail = item ? Math.max(0, item.available) : 99;
    const nextCart = cart
      .map((line) => {
        if (line.presentationId !== presentationId) return line;
        const nextQty = Math.min(maxAvail, line.quantity + delta);
        return nextQty > 0 ? { ...line, quantity: nextQty } : null;
      })
      .filter((x): x is CartLine => Boolean(x));

    setCart(nextCart);
    writeCart(nextCart);
    setCartPulseKey((k) => k + 1);
    setSubmitError("");
    if (coverage.kind === "available" && coverage.cp) {
      refreshQuote(nextCart, coverage.cp);
    }
  }

  function removeLine(presentationId: string) {
    const nextCart = cart.filter((l) => l.presentationId !== presentationId);
    setCart(nextCart);
    writeCart(nextCart);
    setCartPulseKey((k) => k + 1);
    setSubmitError("");
    if (coverage.kind === "available" && coverage.cp) {
      refreshQuote(nextCart, coverage.cp);
    }
  }

  const localSubtotalCents = useMemo(() => {
    return cart.reduce((sum, line) => {
      const p = catalogMap[line.presentationId];
      return sum + (p ? p.priceCents * line.quantity : 0);
    }, 0);
  }, [cart, catalogMap]);

  const subtotalCents = quote ? quote.subtotalCents : localSubtotalCents;
  const shippingCents =
    quote
      ? quote.shippingCents
      : coverage.kind === "available" && typeof coverage.feeCents === "number"
        ? coverage.feeCents
        : null;
  const totalConfirmed = coverage.kind === "available" && (quote !== null || shippingCents !== null);
  const totalCents =
    quote
      ? quote.totalCents
      : shippingCents !== null
        ? localSubtotalCents + shippingCents
        : localSubtotalCents;

  function ensureIdempotencyKey(): string {
    try {
      const existing = window.sessionStorage.getItem(CHECKOUT_IDEMPOTENCY_KEY);
      if (existing) return existing;
      const fresh =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      window.sessionStorage.setItem(CHECKOUT_IDEMPOTENCY_KEY, fresh);
      return fresh;
    } catch {
      return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }
  }

  async function handleCheckoutSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError("");

    if (cart.length === 0) {
      setSubmitError("Agrega al menos un producto al carrito antes de confirmar.");
      return;
    }

    if (coverage.kind === "pending_fee") {
      setSubmitError("Estamos por confirmar el costo de envío para tu zona");
      return;
    }

    if (coverage.kind !== "available" || !coverage.cp || !totalConfirmed) {
      setSubmitError("Valida tu código postal antes de confirmar tu pedido.");
      return;
    }

    setSubmitting(true);
    try {
      const currentQuote = quote || (await refreshQuote(cart, coverage.cp));
      if (!currentQuote) {
        setSubmitError(
          "No pudimos cotizar el pedido con la disponibilidad actual. Revisa las cantidades de tu carrito."
        );
        setSubmitting(false);
        return;
      }

      const quotedPrices: Record<string, number> = {};
      for (const line of currentQuote.lines) {
        quotedPrices[line.presentationId] = line.unitPriceCents;
      }

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: ensureIdempotencyKey(),
          acceptedTotalCents: currentQuote.totalCents,
          acceptedShippingCents: currentQuote.shippingCents,
          quotedPrices,
          lines: cart,
          address: {
            ...address,
            cp: coverage.cp,
            municipio: address.municipio || coverage.municipio || "",
            entidad: address.entidad || coverage.entidad || "",
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const code = data?.details?.code;
        if (code === "price_changed" || code === "coverage_changed") {
          if (data.details.quote) setQuote(data.details.quote);
          setSubmitError(
            `${data.error} Revisa el nuevo total en el resumen y vuelve a confirmar si estás de acuerdo.`
          );
        } else if (code === "insufficient") {
          setSubmitError(
            data.error || "La disponibilidad cambió. Ajusta la cantidad en tu carrito e intenta de nuevo."
          );
          const refreshed = await fetch("/api/catalog", { cache: "no-store" }).then((r) => r.json());
          const map: Record<string, PresentationCatalog> = {};
          for (const art of refreshed.articles || []) {
            for (const pres of art.presentations || []) {
              map[pres.id] = {
                id: pres.id,
                name: pres.name,
                priceCents: pres.priceCents,
                available: pres.available,
                soldOut: pres.soldOut,
                articleId: art.id,
                articleName: art.name,
                unitLabel: art.unitLabel || "lata",
                photoUrl: art.photoUrl || null,
                photoPath: art.photoPath || null,
              };
            }
          }
          setCatalogMap(map);
        } else {
          setSubmitError(data.error || "No se pudo confirmar tu pedido. Revisa tus datos.");
        }
        setSubmitting(false);
        return;
      }

      try {
        window.sessionStorage.removeItem(CHECKOUT_IDEMPOTENCY_KEY);
      } catch {
        // ignore
      }
      clearCart();
      setCart([]);
      setCartPulseKey((k) => k + 1);
      setReceipt({
        folio: data.folio,
        accessToken: data.accessToken,
        totalCents: currentQuote.totalCents,
        subtotalCents: currentQuote.subtotalCents,
        shippingCents: currentQuote.shippingCents,
        email: address.email,
        lines: currentQuote.lines,
      });
    } catch {
      setSubmitError("Ocurrió un error de conexión al confirmar tu pedido. Intenta nuevamente.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyFolio() {
    if (!receipt) return;
    const ok = await copyToClipboard(receipt.folio);
    if (ok) {
      setCopiedFolio(true);
      window.setTimeout(() => setCopiedFolio(false), 2200);
    }
  }

  if (receipt) {
    return (
      <>
        <StoreHeader cartPulseKey={cartPulseKey} />
        <main className="store-shell">
          <section className="card receipt-card stage-enter" aria-label="Recibo de pedido">
            <div style={{ display: "grid", gap: 8 }}>
              <span className="badge ok" style={{ width: "fit-content" }}>
                ✓ Pedido registrado como invitado
              </span>
              <h1 style={{ margin: 0, fontSize: "clamp(1.75rem, 4vw, 2.4rem)" }}>
                Recibimos tu pedido
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Guarda tu número de orden y tu correo ({receipt.email}). Con ambos podrás pagar con Clip, adjuntar tu comprobante y consultar tu envío sin crear cuenta.
              </p>
            </div>

            <div className="receipt-folio-box">
              <div>
                <div className="eyebrow">Número de orden</div>
                <div className="receipt-folio">{receipt.folio}</div>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleCopyFolio}
              >
                {copiedFolio ? "✓ Número copiado" : "Copiar número de orden"}
              </button>
            </div>

            <div className="card-subtle" style={{ display: "grid", gap: 10 }}>
              <div className="eyebrow">Detalle del pedido</div>
              {receipt.lines.map((line) => (
                <div key={line.presentationId} className="summary-row">
                  <span>
                    {line.quantity} × {line.title}
                  </span>
                  <span className="tnum">{formatMxn(line.lineTotalCents)}</span>
                </div>
              ))}
              <div className="summary-row">
                <span>Subtotal</span>
                <span className="tnum">{formatMxn(receipt.subtotalCents)}</span>
              </div>
              <div className="summary-row">
                <span>Envío</span>
                <span className="tnum">{formatMxn(receipt.shippingCents)}</span>
              </div>
              <div className="summary-total">
                <span>Total a pagar</span>
                <span className="tnum">{formatMxn(receipt.totalCents)}</span>
              </div>
            </div>

            <div className="status-banner">
              <div>
                <strong>Siguiente paso:</strong> En cuanto generemos tu enlace de Clip, aparecerá en tu pantalla de seguimiento y te avisaremos por correo. Despacho en horario hábil tras confirmar tu pago.
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link href={`/pedido/${receipt.accessToken}`} className="btn btn-primary">
                Ir a pago y seguimiento
              </Link>
              <Link
                href={`/seguir?folio=${encodeURIComponent(receipt.folio)}&email=${encodeURIComponent(receipt.email)}`}
                className="btn btn-secondary"
              >
                Consultar con correo y folio
              </Link>
              <Link href="/" className="btn btn-ghost">
                Volver al catálogo
              </Link>
            </div>
          </section>
        </main>
        <StoreFooter />
      </>
    );
  }

  return (
    <>
      <StoreHeader cartPulseKey={cartPulseKey} />
      <main className="store-shell">
        <div style={{ display: "grid", gap: 6, marginBottom: 22 }}>
          <p className="eyebrow">Compra como invitado</p>
          <h1 style={{ margin: 0, fontSize: "clamp(1.85rem, 3.8vw, 2.5rem)" }}>
            Tu carrito y cobertura
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            Ajusta tus productos, valida tu código postal y confirma tu domicilio sin salir de la página.
          </p>
        </div>

        {!catalogReady ? (
          <div className="card">
            <p className="muted" style={{ margin: 0 }}>Cargando tu carrito…</p>
          </div>
        ) : cart.length === 0 ? (
          <div className="card" style={{ maxWidth: 560, display: "grid", gap: 14 }}>
            <h2 style={{ margin: 0 }}>Tu carrito está vacío</h2>
            <p className="muted" style={{ margin: 0 }}>
              Elige una presentación en el catálogo oficial para consultar envío y completar tu pedido.
            </p>
            <div>
              <Link href="/" className="btn btn-primary">
                Ir al catálogo
              </Link>
            </div>
          </div>
        ) : (
          <div className="cart-layout">
            <div className="cart-main-col">
              {/* STEP 1: ITEMS */}
              <section className="card" aria-labelledby="cart-items-heading">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
                  <h2 id="cart-items-heading" style={{ margin: 0, fontSize: "1.25rem" }}>
                    1. Productos seleccionados
                  </h2>
                  <Link href="/" className="btn btn-ghost btn-sm">
                    + Seguir eligiendo
                  </Link>
                </div>

                <div style={{ display: "grid", gap: 12 }}>
                  {cart.map((line) => {
                    const info = catalogMap[line.presentationId];
                    if (!info) {
                      return (
                        <div key={line.presentationId} className="cart-item-card">
                          <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                            <span className="muted">Presentación ya no disponible</span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => removeLine(line.presentationId)}
                            >
                              Quitar
                            </button>
                          </div>
                        </div>
                      );
                    }
                    const media = resolveProductMedia(
                      info.articleName,
                      info.photoPath,
                      info.photoUrl
                    );
                    const chip = formatPresentationChip(info.name, info.unitLabel);

                    return (
                      <div key={line.presentationId} className="cart-item-card">
                        <img
                          src={media.primaryUrl}
                          alt={info.articleName}
                          className="cart-item-thumb"
                        />

                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: "1.02rem" }}>
                            {info.articleName}
                          </div>
                          <div className="field-hint">
                            {info.name} · {chip.detailLabel}
                          </div>
                          <div className="tnum" style={{ marginTop: 4, fontWeight: 600 }}>
                            {formatMxn(info.priceCents)} c/u
                            <span className="muted" style={{ fontWeight: 400 }}>
                              {" "}· {info.available} disp.
                            </span>
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", gridColumn: "auto" }}>
                          <div className="stepper" style={{ height: 40 }}>
                            <button
                              type="button"
                              className="stepper-btn"
                              style={{ width: 36 }}
                              aria-label={`Disminuir ${info.name}`}
                              onClick={() => updateLineQty(line.presentationId, -1)}
                            >
                              −
                            </button>
                            <span className="stepper-val">{line.quantity}</span>
                            <button
                              type="button"
                              className="stepper-btn"
                              style={{ width: 36 }}
                              aria-label={`Aumentar ${info.name}`}
                              disabled={line.quantity >= info.available}
                              onClick={() => updateLineQty(line.presentationId, 1)}
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            aria-label={`Quitar ${info.name}`}
                            onClick={() => removeLine(line.presentationId)}
                          >
                            Quitar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* STEP 2: CP COVERAGE */}
              <section className="card" aria-labelledby="cp-heading">
                <div style={{ display: "grid", gap: 12 }}>
                  <div>
                    <h2 id="cp-heading" style={{ margin: 0, fontSize: "1.25rem" }}>
                      2. Cobertura por código postal
                    </h2>
                    <p className="field-hint" style={{ marginTop: 4 }}>
                      Verifica si llegamos a tu zona antes de escribir tu domicilio completo. Conservamos los ceros iniciales (ejemplo: 02000).
                    </p>
                  </div>

                  <form
                    className="cp-form-row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      verifyCp(cp, cart);
                    }}
                  >
                    <label className="field">
                      <span className="field-label">Código postal (5 dígitos)</span>
                      <input
                        className="input tnum"
                        type="text"
                        inputMode="numeric"
                        autoComplete="postal-code"
                        maxLength={5}
                        placeholder="02000"
                        value={cp}
                        onChange={(e) => setCp(e.target.value.replace(/\D/g, "").slice(0, 5))}
                      />
                    </label>

                    <button
                      type="submit"
                      className="btn btn-secondary"
                      disabled={coverage.kind === "checking"}
                    >
                      {coverage.kind === "checking" ? "Validando…" : "Validar cobertura"}
                    </button>
                  </form>

                  {coverage.kind === "available" && (
                    <div className="status-banner ok" role="status">
                      <div>
                        <strong>{coverage.message}</strong>
                        <div style={{ marginTop: 4, fontSize: "0.86rem" }}>
                          CP {coverage.cp} · {coverage.zone || `${coverage.municipio}, ${coverage.entidad}`} · Tarifa de envío:{" "}
                          <strong className="tnum">{typeof coverage.feeCents === "number" ? formatMxn(coverage.feeCents) : "Por confirmar"}</strong>
                        </div>
                      </div>
                    </div>
                  )}

                  {coverage.kind === "pending_fee" && (
                    <div className="status-banner warn" role="status">
                      {coverage.message}
                    </div>
                  )}

                  {coverage.kind === "unavailable" && (
                    <div className="status-banner warn" role="status">
                      {coverage.message}
                    </div>
                  )}

                  {(coverage.kind === "invalid" || coverage.kind === "error") && (
                    <div className="status-banner err" role="alert">
                      {coverage.message}
                    </div>
                  )}
                </div>
              </section>

              {/* STEP 3: GUEST DELIVERY DETAILS */}
              <section className="card" aria-labelledby="address-heading">
                <div style={{ display: "grid", gap: 14 }}>
                  <div>
                    <h2 id="address-heading" style={{ margin: 0, fontSize: "1.25rem" }}>
                      3. Datos de contacto y entrega
                    </h2>
                    <p className="field-hint" style={{ marginTop: 4 }}>
                      {coverage.kind === "available"
                        ? `Entrega en CP ${coverage.cp}. Tu carrito se conserva si corriges cualquier campo.`
                        : coverage.kind === "pending_fee"
                          ? "Tus productos se conservan. El pago queda bloqueado hasta confirmar el costo de envío."
                          : "Valida primero tu código postal en el paso anterior para habilitar la entrega."}
                    </p>
                  </div>

                  <form id="checkout-form" onSubmit={handleCheckoutSubmit} style={{ display: "grid", gap: 14 }}>
                    <div className="checkout-grid-2">
                      <label className="field">
                        <span className="field-label">Nombre completo *</span>
                        <input
                          className="input"
                          required
                          autoComplete="name"
                          disabled={coverage.kind !== "available"}
                          value={address.name}
                          onChange={(e) => setAddress({ ...address, name: e.target.value })}
                          placeholder="Tu nombre"
                        />
                      </label>

                      <label className="field">
                        <span className="field-label">Correo electrónico *</span>
                        <input
                          className="input"
                          type="email"
                          required
                          autoComplete="email"
                          disabled={coverage.kind !== "available"}
                          value={address.email}
                          onChange={(e) => setAddress({ ...address, email: e.target.value })}
                          placeholder="tu@correo.com"
                        />
                      </label>
                    </div>

                    <div className="checkout-grid-2">
                      <label className="field">
                        <span className="field-label">Teléfono (10 dígitos) *</span>
                        <input
                          className="input tnum"
                          type="tel"
                          inputMode="tel"
                          required
                          autoComplete="tel"
                          disabled={coverage.kind !== "available"}
                          value={address.phone}
                          onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                          placeholder="55 0000 0000"
                        />
                      </label>

                      <label className="field">
                        <span className="field-label">Colonia *</span>
                        <input
                          className="input"
                          required
                          disabled={coverage.kind !== "available"}
                          value={address.colonia}
                          onChange={(e) => setAddress({ ...address, colonia: e.target.value })}
                          placeholder="Colonia"
                        />
                      </label>
                    </div>

                    <label className="field">
                      <span className="field-label">Calle *</span>
                      <input
                        className="input"
                        required
                        autoComplete="street-address"
                        disabled={coverage.kind !== "available"}
                        value={address.street}
                        onChange={(e) => setAddress({ ...address, street: e.target.value })}
                        placeholder="Calle o avenida"
                      />
                    </label>

                    <div className="checkout-grid-2">
                      <label className="field">
                        <span className="field-label">Número exterior *</span>
                        <input
                          className="input"
                          required
                          disabled={coverage.kind !== "available"}
                          value={address.exterior}
                          onChange={(e) => setAddress({ ...address, exterior: e.target.value })}
                          placeholder="Ej. 142"
                        />
                      </label>

                      <label className="field">
                        <span className="field-label">Interior / Depto (opcional)</span>
                        <input
                          className="input"
                          disabled={coverage.kind !== "available"}
                          value={address.interior}
                          onChange={(e) => setAddress({ ...address, interior: e.target.value })}
                          placeholder="Depto o piso"
                        />
                      </label>
                    </div>

                    <div className="checkout-grid-2">
                      <label className="field">
                        <span className="field-label">Alcaldía o municipio *</span>
                        <input
                          className="input"
                          required
                          disabled={coverage.kind !== "available"}
                          value={address.municipio}
                          onChange={(e) => setAddress({ ...address, municipio: e.target.value })}
                          placeholder="Alcaldía o municipio"
                        />
                      </label>

                      <label className="field">
                        <span className="field-label">Entidad *</span>
                        <input
                          className="input"
                          required
                          disabled={coverage.kind !== "available"}
                          value={address.entidad}
                          onChange={(e) => setAddress({ ...address, entidad: e.target.value })}
                          placeholder="Ciudad de México"
                        />
                      </label>
                    </div>

                    <label className="field">
                      <span className="field-label">Referencias de entrega (opcional)</span>
                      <input
                        className="input"
                        disabled={coverage.kind !== "available"}
                        value={address.references}
                        onChange={(e) => setAddress({ ...address, references: e.target.value })}
                        placeholder="Color de fachada, portón o entre calles"
                      />
                    </label>

                    {submitError && (
                      <div className="status-banner err" role="alert">
                        {submitError}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="btn btn-primary btn-block"
                  disabled={coverage.kind !== "available" || !totalConfirmed || submitting}
                >
                  {submitting
                    ? "Reservando inventario y generando folio…"
                    : coverage.kind === "pending_fee"
                      ? "Pago bloqueado hasta confirmar el envío"
                      : coverage.kind === "available" && totalConfirmed
                        ? `Confirmar pedido · ${formatMxn(totalCents)}`
                        : "Valida tu código postal para confirmar"}
                    </button>
                  </form>
                </div>
              </section>
            </div>

            {/* RIGHT COLUMN: STICKY SUMMARY */}
            <aside className="cart-summary-col" aria-label="Resumen de compra">
              <div className="card" style={{ display: "grid", gap: 14 }}>
                <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Resumen</h2>

                <div className="summary-row">
                  <span>Productos ({cart.reduce((s, l) => s + l.quantity, 0)})</span>
                  <span className="tnum">{formatMxn(subtotalCents)}</span>
                </div>

                <div className="summary-row">
                  <span>Envío {coverage.cp ? `(CP ${coverage.cp})` : ""}</span>
                  <span className="tnum">
                    {coverage.kind === "pending_fee"
                      ? "Por confirmar"
                      : shippingCents !== null
                        ? formatMxn(shippingCents)
                        : "Por confirmar con CP"}
                  </span>
                </div>

                <div className="summary-total">
                  <span>Total</span>
                  <span className="tnum">{totalConfirmed ? formatMxn(totalCents) : "Por confirmar"}</span>
                </div>

                <button
                  type="submit"
                  form="checkout-form"
                  className="btn btn-primary btn-block"
                  disabled={coverage.kind !== "available" || !totalConfirmed || submitting}
                >
                  {submitting
                    ? "Confirmando…"
                    : coverage.kind === "pending_fee"
                      ? "Pago bloqueado hasta confirmar el envío"
                      : coverage.kind === "available" && totalConfirmed
                        ? `Confirmar pedido · ${formatMxn(totalCents)}`
                        : "Confirma tras validar CP"}
                </button>

                <p className="field-hint" style={{ margin: 0 }}>
                  Al confirmar verificamos precio, cobertura y disponibilidad en servidor y reservamos tu orden. El pago se realiza después mediante enlace Clip.
                </p>
              </div>
            </aside>
          </div>
        )}
      </main>
      <StoreFooter />
    </>
  );
}
