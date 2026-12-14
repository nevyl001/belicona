"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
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
import { calculateShippingCents } from "@/lib/coverageRules";
import { formatMxn } from "@/lib/money";
import {
  formatPresentationChip,
  resolveCommercialCopy,
  resolveProductMedia,
} from "@/lib/productMedia";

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
  baseShippingCents?: number;
  shippingCents: number;
  freeShippingApplied?: boolean;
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
  freeShippingApplied: boolean;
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
  const [itemsExpanded, setItemsExpanded] = useState(false);
  const [cpAutofilled, setCpAutofilled] = useState(false);
  const cpSeqRef = useRef(0);

  async function refreshQuote(currentCart: CartLine[], cleanCp: string): Promise<QuoteData | null> {
    if (!/^\d{5}$/.test(cleanCp) || currentCart.length === 0) {
      setQuote(null);
      return null;
    }
    const res = await fetch("/api/checkout/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
    const reqId = ++cpSeqRef.current;
    setCp(clean);
    try {
      window.localStorage.setItem(CP_STORAGE_KEY, clean);
    } catch {
      // ignore
    }

    if (!/^\d{5}$/.test(clean)) {
      setCpAutofilled(false);
      setCoverage({
        kind: "invalid",
        message: "Ingresa un código postal válido de 5 dígitos.",
      });
      setQuote(null);
      return;
    }

    setCoverage({ kind: "checking", message: "Consultando cobertura de envío…" });
    try {
      const res = await fetch("/api/coverage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cp: clean }),
      });
      const data = await res.json();
      if (reqId !== cpSeqRef.current) return;
      if (!res.ok || data.kind === "error") {
        setCpAutofilled(false);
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
        if (data.municipio || data.entidad) setCpAutofilled(true);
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
        if (data.municipio || data.entidad) setCpAutofilled(true);
        setAddress((prev) => ({
          ...prev,
          municipio: data.municipio || prev.municipio,
          entidad: data.entidad || prev.entidad,
        }));
        setQuote(null);
      } else if (data.kind === "invalid") {
        setCpAutofilled(false);
        setCoverage({
          kind: "invalid",
          message: data.message || "El código postal debe tener 5 dígitos.",
        });
        setQuote(null);
      } else {
        setCpAutofilled(false);
        setCoverage({
          kind: "unavailable",
          message: data.message || "Todavía no contamos con envío a este código postal.",
        });
        setQuote(null);
      }
    } catch {
      if (reqId !== cpSeqRef.current) return;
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

  const fallbackShipping = useMemo(() => {
    if (coverage.kind !== "available" || typeof coverage.feeCents !== "number" || !coverage.cp) {
      return null;
    }
    return calculateShippingCents({
      subtotalCents: localSubtotalCents,
      baseFeeCents: coverage.feeCents,
      cp: coverage.cp,
      entidad: coverage.entidad,
    });
  }, [coverage, localSubtotalCents]);

  const baseShippingCents =
    quote?.baseShippingCents ??
    (coverage.kind === "available" && typeof coverage.feeCents === "number"
      ? coverage.feeCents
      : null);

  const shippingCents = quote
    ? quote.shippingCents
    : fallbackShipping
      ? fallbackShipping.shippingCents
      : null;

  const freeShippingApplied = quote
    ? Boolean(quote.freeShippingApplied)
    : Boolean(fallbackShipping?.freeShippingApplied);

  const totalCents = quote
    ? quote.totalCents
    : shippingCents !== null
      ? localSubtotalCents + shippingCents
      : localSubtotalCents;

  const totalItemsCount = useMemo(
    () => cart.reduce((sum, line) => sum + line.quantity, 0),
    [cart]
  );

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

    if (coverage.kind !== "available" || !coverage.cp) {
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
        freeShippingApplied: Boolean(currentQuote.freeShippingApplied),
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
                <span className="tnum">
                  {receipt.freeShippingApplied ? "Envío GRATIS" : formatMxn(receipt.shippingCents)}
                </span>
              </div>
              <div className="summary-total">
                <span>Total a pagar</span>
                <span className="tnum">{formatMxn(receipt.totalCents)}</span>
              </div>
            </div>

            <div className="status-banner info-warm">
              <div>
                <strong>Siguiente paso:</strong> Validamos cobertura y te enviamos tu enlace de pago seguro con Clip en cuanto quede listo. Despacho en horario hábil tras confirmar tu pago.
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
                Ver productos
              </Link>
            </div>
          </section>
        </main>
        <StoreFooter />
      </>
    );
  }

  const cpValidated = coverage.kind === "available";

  return (
    <>
      <StoreHeader cartPulseKey={cartPulseKey} />
      <main className="store-shell">
        <div className="checkout-head-block">
          <p className="eyebrow">Compra como invitado</p>
          <h1 className="checkout-page-title">
            Tu carrito y entrega
          </h1>
          <p className="muted checkout-page-sub">
            Revisa tu orden, valida tu código postal y confirma tu entrega en minutos.
          </p>
        </div>

        {/* Single-Line Progress Stepper */}
        {cart.length > 0 && (
          <nav className="checkout-stepper" aria-label="Pasos de compra">
            <span className="step-chip is-done">
              <span className="step-dot" aria-hidden="true" />
              1. Pedido
            </span>
            <span className="step-line" aria-hidden="true" />
            <span className={`step-chip ${cpValidated ? "is-done" : "is-active"}`}>
              <span className="step-dot" aria-hidden="true" />
              2. Cobertura
            </span>
            <span className="step-line" aria-hidden="true" />
            <span className={`step-chip ${cpValidated ? "is-active" : ""}`}>
              <span className="step-dot" aria-hidden="true" />
              3. Entrega
            </span>
          </nav>
        )}

        {!catalogReady ? (
          <div className="card">
            <p className="muted" style={{ margin: 0 }}>Cargando tu carrito…</p>
          </div>
        ) : cart.length === 0 ? (
          <div className="card" style={{ maxWidth: 540, display: "grid", gap: 14 }}>
            <h2 style={{ margin: 0 }}>Tu carrito está vacío</h2>
            <p className="muted" style={{ margin: 0 }}>
              Elige tu presentación de Belicona para validar envío en tu zona y completar tu orden.
            </p>
            <div>
              <Link href="/" className="btn btn-primary">
                Ver productos
              </Link>
            </div>
          </div>
        ) : (
          <div className="cart-layout">
            <div className="cart-main-col">
              {/* STEP 1: COMPACT COLLAPSIBLE ITEMS */}
              <section className="card checkout-step-card" aria-labelledby="cart-items-heading">
                <div className="checkout-step-head">
                  <h2 id="cart-items-heading" className="checkout-step-title">
                    1. Productos seleccionados
                  </h2>
                  <Link href="/" className="checkout-add-more-link">
                    + Seguir eligiendo
                  </Link>
                </div>

                <button
                  type="button"
                  className="checkout-items-summary-trigger tnum"
                  aria-expanded={itemsExpanded}
                  aria-controls="checkout-items-list"
                  onClick={() => setItemsExpanded((prev) => !prev)}
                >
                  <span>
                    Tu pedido ({totalItemsCount}) ·{" "}
                    <strong>{formatMxn(subtotalCents)} MXN</strong>
                  </span>
                  <span className="checkout-toggle-pill">
                    {itemsExpanded ? "Ocultar" : "Editar / Ver"}
                  </span>
                </button>

                <div
                  id="checkout-items-list"
                  className={`checkout-items-wrap ${itemsExpanded ? "is-expanded" : ""}`}
                >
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
                    const copy = resolveCommercialCopy(info.articleName, "");
                    const chip = formatPresentationChip(info.name, info.unitLabel);

                    return (
                      <div key={line.presentationId} className="cart-item-card">
                        <img
                          src={media.primaryUrl}
                          alt={copy.title}
                          className="cart-item-thumb"
                        />

                        <div className="cart-item-info">
                          <div className="cart-item-name">{copy.title}</div>
                          <div className="cart-item-meta tnum">
                            {chip.shortLabel} · {formatMxn(info.priceCents).replace(/\.00$/, "")} c/u
                          </div>
                        </div>

                        <div className="cart-item-controls-row">
                          <div className="stepper cart-compact-stepper">
                            <button
                              type="button"
                              className="stepper-btn"
                              aria-label={`Disminuir ${info.name}`}
                              onClick={() => updateLineQty(line.presentationId, -1)}
                            >
                              −
                            </button>
                            <span className="stepper-val">{line.quantity}</span>
                            <button
                              type="button"
                              className="stepper-btn"
                              aria-label={`Aumentar ${info.name}`}
                              disabled={line.quantity >= info.available}
                              onClick={() => updateLineQty(line.presentationId, 1)}
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            className="cart-trash-btn"
                            aria-label={`Quitar ${info.name}`}
                            title={`Quitar ${info.name}`}
                            onClick={() => removeLine(line.presentationId)}
                          >
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.9"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                              <path d="M10 11v6" />
                              <path d="M14 11v6" />
                              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                            </svg>
                            <span className="sr-only">Quitar</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* STEP 2: CP COVERAGE */}
              <section className="card checkout-step-card" aria-labelledby="cp-heading">
                <div style={{ display: "grid", gap: 12 }}>
                  <div>
                    <h2 id="cp-heading" className="checkout-step-title">
                      2. Cobertura por código postal
                    </h2>
                    <p className="field-hint" style={{ marginTop: 4 }}>
                      Ingresa tu código postal a 5 dígitos para calcular el envío
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      verifyCp(cp, cart);
                    }}
                    style={{ display: "grid", gap: 7 }}
                  >
                    <label htmlFor="cp-input" className="field-label">
                      Código postal
                    </label>
                    <div className="cp-unified-bar">
                      <input
                        id="cp-input"
                        className="cp-bar-input tnum"
                        type="text"
                        inputMode="numeric"
                        autoComplete="postal-code"
                        maxLength={5}
                        placeholder="Ej. 02000"
                        value={cp}
                        onChange={(e) => {
                          const next = e.target.value.replace(/\D/g, "").slice(0, 5);
                          setCp(next);
                          if (next.length === 5 && next !== cp) {
                            verifyCp(next, cart);
                          }
                        }}
                      />
                      <button
                        type="submit"
                        className="btn btn-cp-secondary cp-bar-btn"
                        disabled={coverage.kind === "checking"}
                      >
                        {coverage.kind === "checking" ? "Validando…" : "Validar cobertura"}
                      </button>
                    </div>
                  </form>

                  {coverage.kind === "available" && (
                    <div className="status-banner ok cp-confirm-banner" role="status">
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        style={{ flexShrink: 0, marginTop: 2 }}
                        aria-hidden="true"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ display: "block", fontSize: "0.86rem" }}>
                          {coverage.message}
                        </strong>
                        <div className="tnum" style={{ marginTop: 2, fontSize: "0.82rem", opacity: 0.94 }}>
                          CP {coverage.cp} · {coverage.zone || `${coverage.municipio}, ${coverage.entidad}`} —{" "}
                          <strong>
                            {freeShippingApplied
                              ? "Envío GRATIS ($0.00)"
                              : `Envío ${formatMxn(shippingCents ?? coverage.feeCents ?? 0)}`}
                          </strong>
                        </div>
                      </div>
                    </div>
                  )}

                  {coverage.kind === "pending_fee" && (
                    <div className="status-banner info-warm" role="status">
                      <div>
                        <strong>{coverage.message}</strong>
                        <div style={{ marginTop: 4, fontSize: "0.84rem", opacity: 0.9 }}>
                          CP {coverage.cp}
                          {coverage.zone ? ` · ${coverage.zone}` : ""}. En breve actualizaremos la tarifa para esta zona.
                        </div>
                      </div>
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

              {/* STEP 3: MOBILE-FIRST DELIVERY FORM */}
              <section className="card checkout-step-card" aria-labelledby="address-heading">
                <div style={{ display: "grid", gap: 12 }}>
                  <div>
                    <h2 id="address-heading" className="checkout-step-title">
                      3. Datos de contacto y entrega
                    </h2>
                    <p className="field-hint" style={{ marginTop: 4 }}>
                      {cpValidated
                        ? `Entrega en CP ${coverage.cp}. Tus artículos se conservan si editas cualquier campo.`
                        : "Tus productos se conservan. Valida primero tu código postal para habilitar el envío."}
                    </p>
                  </div>

                  <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="checkout-form-stack">
                    <label className="field">
                      <span className="field-label">Nombre completo *</span>
                      <input
                        className="input"
                        required
                        autoComplete="name"
                        disabled={!cpValidated}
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
                        disabled={!cpValidated}
                        value={address.email}
                        onChange={(e) => setAddress({ ...address, email: e.target.value })}
                        placeholder="tu@correo.com"
                      />
                    </label>

                    <label className="field">
                      <span className="field-label">Teléfono (10 dígitos) *</span>
                      <input
                        className="input tnum"
                        type="tel"
                        inputMode="numeric"
                        required
                        autoComplete="tel"
                        disabled={!cpValidated}
                        value={address.phone}
                        onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                        placeholder="55 0000 0000"
                      />
                    </label>

                    <label className="field">
                      <span className="field-label">Calle *</span>
                      <input
                        className="input"
                        required
                        autoComplete="street-address"
                        disabled={!cpValidated}
                        value={address.street}
                        onChange={(e) => setAddress({ ...address, street: e.target.value })}
                        placeholder="Calle o avenida"
                      />
                    </label>

                    <div className="checkout-pair-2">
                      <label className="field">
                        <span className="field-label">Número exterior *</span>
                        <input
                          className="input"
                          required
                          disabled={!cpValidated}
                          value={address.exterior}
                          onChange={(e) => setAddress({ ...address, exterior: e.target.value })}
                          placeholder="Ej. 142"
                        />
                      </label>

                      <label className="field">
                        <span className="field-label">Interior / Depto (opcional)</span>
                        <input
                          className="input"
                          disabled={!cpValidated}
                          value={address.interior}
                          onChange={(e) => setAddress({ ...address, interior: e.target.value })}
                          placeholder="Depto o piso"
                        />
                      </label>
                    </div>

                    <label className="field">
                      <span className="field-label">Colonia *</span>
                      <input
                        className="input"
                        required
                        disabled={!cpValidated}
                        value={address.colonia}
                        onChange={(e) => setAddress({ ...address, colonia: e.target.value })}
                        placeholder="Colonia"
                      />
                    </label>

                    <div className="checkout-pair-2">
                      <label className="field">
                        <span className="field-label">Alcaldía o municipio *</span>
                        <input
                          className={`input ${cpAutofilled ? "is-autofilled" : ""}`}
                          required
                          disabled={!cpValidated}
                          value={address.municipio}
                          onChange={(e) => {
                            setCpAutofilled(false);
                            setAddress({ ...address, municipio: e.target.value });
                          }}
                          placeholder="Alcaldía o municipio"
                        />
                      </label>

                      <label className="field">
                        <span className="field-label">Entidad *</span>
                        <input
                          className={`input ${cpAutofilled ? "is-autofilled" : ""}`}
                          required
                          disabled={!cpValidated}
                          value={address.entidad}
                          onChange={(e) => {
                            setCpAutofilled(false);
                            setAddress({ ...address, entidad: e.target.value });
                          }}
                          placeholder="Ciudad de México"
                        />
                      </label>
                    </div>

                    <label className="field">
                      <span className="field-label">Referencias de entrega (opcional)</span>
                      <input
                        className="input input-compact"
                        disabled={!cpValidated}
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
                  </form>
                </div>
              </section>
            </div>

            {/* RIGHT COLUMN: HIGH-TRUST STICKY SUMMARY + CLIP CTA */}
            <aside className="cart-summary-col" aria-label="Resumen de compra">
              <div className="card checkout-summary-card">
                <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Resumen</h2>

                <div className="summary-row">
                  <span className="tnum">Subtotal ({totalItemsCount})</span>
                  <span className="tnum">{formatMxn(subtotalCents)}</span>
                </div>

                <div className="summary-row">
                  <span>Envío {coverage.cp ? `(CP ${coverage.cp})` : ""}</span>
                  <span className="tnum">
                    {shippingCents !== null ? (
                      freeShippingApplied ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                          {baseShippingCents && baseShippingCents > 0 ? (
                            <s className="muted">{formatMxn(baseShippingCents)}</s>
                          ) : null}
                          <span className="badge ok">Envío GRATIS</span>
                        </span>
                      ) : (
                        formatMxn(shippingCents)
                      )
                    ) : (
                      "Por confirmar"
                    )}
                  </span>
                </div>

                <div className="summary-total checkout-summary-total">
                  <span>Total</span>
                  <span className="tnum">
                    {shippingCents !== null ? formatMxn(totalCents) : "Por confirmar"}
                  </span>
                </div>

                <button
                  type="submit"
                  form="checkout-form"
                  className="btn btn-primary btn-block checkout-submit-cta"
                  disabled={!cpValidated || submitting}
                >
                  {submitting
                    ? "Confirmando tu orden…"
                    : cpValidated
                      ? `Confirmar pedido · ${formatMxn(totalCents)}`
                      : coverage.kind === "pending_fee"
                        ? "Pendiente de tarifa de envío"
                        : "Completa tu CP para continuar"}
                </button>

                <p className="checkout-security-seal">
                  🔒 Enlace de pago encriptado vía Clip · Sin crear cuenta · +18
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
