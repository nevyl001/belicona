"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { FreeShippingBar } from "@/components/FreeShippingBar";
import {
  CART_UPDATED_EVENT,
  CartLine,
  addCartQuantity,
  countCartItems,
  openCartDrawer,
  readCart,
} from "@/lib/cart";
import { formatMxn } from "@/lib/money";
import {
  computeBaseUnitCents,
  computePackMetrics,
  formatPresentationChip,
  resolveCommercialCopy,
  resolveFlavorTheme,
  resolveProductMedia,
  slugForArticle,
} from "@/lib/productMedia";

export interface CatalogPresentation {
  id: string;
  sku: string;
  name: string;
  priceCents: number;
  available: number;
  soldOut: boolean;
}

export interface CatalogArticle {
  id: string;
  name: string;
  description: string;
  photoPath: string | null;
  unitLabel: string;
  photoUrl: string | null;
  presentations: CatalogPresentation[];
}

export function ProductDetailView({
  article,
  allArticles,
  onCartUpdated,
}: {
  article: CatalogArticle;
  allArticles: CatalogArticle[];
  onCartUpdated?: () => void;
}) {
  const [selectedPresId, setSelectedPresId] = useState<string>("");
  const [qtyByPres, setQtyByPres] = useState<Record<string, number>>({});
  const [justAddedPresId, setJustAddedPresId] = useState<string>("");
  const [cartNotice, setCartNotice] = useState<string>("");
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const confirmTimerRef = useRef<number | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    const firstAvail =
      article.presentations.find((p) => !p.soldOut && p.available > 0) ||
      article.presentations[0];
    setSelectedPresId(firstAvail?.id || "");
    setCartNotice("");
    setJustAddedPresId("");
  }, [article]);

  useEffect(() => {
    const syncCart = () => setCartLines(readCart());
    syncCart();
    window.addEventListener("storage", syncCart);
    window.addEventListener(CART_UPDATED_EVENT, syncCart);
    return () => {
      window.removeEventListener("storage", syncCart);
      window.removeEventListener(CART_UPDATED_EVENT, syncCart);
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const orderedPresentations = useMemo(
    () =>
      [...article.presentations].sort((a, b) => {
        const ca = formatPresentationChip(a.name, article.unitLabel).unitCount ?? 999;
        const cb = formatPresentationChip(b.name, article.unitLabel).unitCount ?? 999;
        return ca - cb;
      }),
    [article.presentations, article.unitLabel]
  );

  const activePresentation = useMemo(
    () =>
      orderedPresentations.find((p) => p.id === selectedPresId) ||
      orderedPresentations[0] ||
      null,
    [orderedPresentations, selectedPresId]
  );

  const copy = useMemo(
    () => resolveCommercialCopy(article.name, article.description),
    [article.name, article.description]
  );

  const theme = useMemo(() => resolveFlavorTheme(article.name), [article.name]);
  const media = useMemo(
    () => resolveProductMedia(article.name, article.photoPath, article.photoUrl),
    [article.name, article.photoPath, article.photoUrl]
  );

  const baseUnitCents = useMemo(
    () => computeBaseUnitCents(article.presentations, article.unitLabel),
    [article.presentations, article.unitLabel]
  );

  const cartPriceMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const art of allArticles) {
      for (const pres of art.presentations) {
        map[pres.id] = pres.priceCents;
      }
    }
    return map;
  }, [allArticles]);

  const totalCartCount = countCartItems(cartLines);
  const totalCartCents = useMemo(
    () =>
      cartLines.reduce(
        (sum, line) => sum + (cartPriceMap[line.presentationId] ?? 0) * line.quantity,
        0
      ),
    [cartLines, cartPriceMap]
  );

  function getQty(pres: CatalogPresentation): number {
    if (pres.soldOut || pres.available <= 0) return 0;
    const stored = qtyByPres[pres.id] ?? 1;
    return Math.max(1, Math.min(pres.available, stored));
  }

  function changeQty(pres: CatalogPresentation, delta: number) {
    if (pres.soldOut || pres.available <= 0) return;
    const next = Math.max(1, Math.min(pres.available, getQty(pres) + delta));
    setQtyByPres((prev) => ({ ...prev, [pres.id]: next }));
  }

  function handleAddToCart() {
    if (!activePresentation || activePresentation.soldOut || activePresentation.available <= 0) {
      return;
    }
    const desired = getQty(activePresentation);
    const { lines, added, capped } = addCartQuantity(
      activePresentation.id,
      desired,
      activePresentation.available
    );
    setCartLines(lines);
    onCartUpdated?.();

    if (added <= 0) {
      setCartNotice(
        `Ya tienes el máximo disponible (${activePresentation.available}) de esta presentación en tu carrito.`
      );
      setJustAddedPresId(activePresentation.id);
      return;
    }

    setJustAddedPresId(activePresentation.id);
    if (capped) {
      setCartNotice(
        `Ajustamos la cantidad al límite disponible (${activePresentation.available}).`
      );
    } else {
      setCartNotice("");
    }
    openCartDrawer();

    if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    confirmTimerRef.current = window.setTimeout(() => {
      setJustAddedPresId((curr) => (curr === activePresentation.id ? "" : curr));
    }, 2200);
  }

  const presMeta = activePresentation
    ? formatPresentationChip(activePresentation.name, article.unitLabel || "lata")
    : null;
  const isAvailable = Boolean(
    activePresentation && !activePresentation.soldOut && activePresentation.available > 0
  );
  const currentQty = activePresentation ? getQty(activePresentation) : 0;
  const lineSubtotalCents = activePresentation ? activePresentation.priceCents * Math.max(1, currentQty) : 0;
  const isConfirmed = Boolean(activePresentation && justAddedPresId === activePresentation.id);

  const activeMetrics = activePresentation
    ? computePackMetrics(activePresentation, baseUnitCents, article.unitLabel)
    : null;
  const stickyUnitText =
    activeMetrics?.unitCents && isAvailable
      ? ` · $${Math.round(activeMetrics.unitCents / 100)}/${article.unitLabel}`
      : "";
  const isLimitedEdition = /edicion\s+limitada|pina/i.test(
    article.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  );

  const otherArticles = useMemo(
    () => allArticles.filter((a) => a.id !== article.id),
    [allArticles, article.id]
  );

  return (
    <>
      <div className="stage-enter pdp-root">
      <div className="breadcrumb-bar">
        <Link href="/" className="breadcrumb-back">
          ← Volver a todos los productos
        </Link>
      </div>

      <section className="catalog-editorial" aria-label={copy.title}>
        {/* LEFT: Editorial Stage with flavor-matched ambient gradient */}
        <div
          className="product-stage"
          style={{
            background: `radial-gradient(circle at 50% 42%, ${theme.auraEdge.replace(/[\d.]+\)$/, "0.18)")} 0%, rgba(18, 18, 22, 0.94) 72%, #09090b 100%)`,
          }}
        >
          <div
            className="product-stage-aura"
            style={{ background: theme.auraBg }}
            aria-hidden="true"
          />

          {isLimitedEdition && (
            <div className="stage-glass-top">
              <span className="pill-limited-gold">Edición Limitada</span>
            </div>
          )}

          <img
            key={media.primaryUrl}
            src={media.primaryUrl}
            alt={copy.title}
            className="product-stage-img"
          />
        </div>

        {/* RIGHT: Buy Panel */}
        <div className="product-buy-col">
          <div>
            <p className="eyebrow">Destilado 100% Agave Azul · Pulpa Natural</p>
            <h1 className="product-title">{copy.title}</h1>
            <p className="product-desc">{copy.description}</p>
          </div>

          <div className="specs-bar" aria-label="Especificaciones del producto">
            <span className="specs-bar-item">5.0% Alc. Vol.</span>
            <span className="specs-bar-sep" aria-hidden="true" />
            <span className="specs-bar-item">355 ml</span>
            <span className="specs-bar-sep" aria-hidden="true" />
            <span className="specs-bar-item">100% Agave Azul</span>
          </div>

          <p className="attribute-line" aria-label="Notas de sabor">
            {copy.notes.join(" · ")}
          </p>

          {orderedPresentations.length > 0 && activePresentation && presMeta ? (
            <>
              <div style={{ display: "grid", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                  <span className="field-label" id="pres-group-label">
                    Elige presentación
                  </span>
                  <span className="field-hint">{presMeta.detailLabel}</span>
                </div>

                <div
                  className="pres-cards-grid"
                  role="radiogroup"
                  aria-labelledby="pres-group-label"
                >
                  {orderedPresentations.map((pres) => {
                    const { chip, isOut, unitCents, savingsPesos } = computePackMetrics(
                      pres,
                      baseUnitCents,
                      article.unitLabel
                    );
                    const isSelected = pres.id === activePresentation.id;
                    const isBestValue = !isOut && chip.unitCount === 24;

                    return (
                      <button
                        key={pres.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={`pres-card ${isSelected ? "is-selected" : ""} ${isBestValue ? "is-best-value" : ""} ${isOut ? "is-soldout" : ""}`}
                        onClick={() => {
                          setSelectedPresId(pres.id);
                          setCartNotice("");
                        }}
                      >
                        <div className="pres-card-left">
                          <div className="pres-card-top">
                            <span className="pres-card-title">{chip.shortLabel}</span>
                            {savingsPesos >= 1 && (
                              <span className="pres-save-badge tnum">Ahorra ${savingsPesos}</span>
                            )}
                          </div>
                          {isBestValue && unitCents && (
                            <span className="pres-best-tag tnum">
                              Mejor precio · ${Math.round(unitCents / 100)}/{article.unitLabel}
                            </span>
                          )}
                        </div>

                        <div className="pres-card-right">
                          <div className="pres-card-price">
                            {isOut ? "Agotado" : formatMxn(pres.priceCents)}
                          </div>
                          {unitCents && !isOut && (
                            <div className="pres-card-unit">
                              ${Math.round(unitCents / 100)}/{article.unitLabel}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="price-urgency-row" aria-live="polite">
                <div>
                  <div className="price-figure">
                    {formatMxn(activePresentation.priceCents)}
                    <span className="price-currency">MXN</span>
                  </div>
                  <div className="price-unit-note">
                    {activePresentation.name} ·{" "}
                    {presMeta.isPack ? "Paquete sellado" : `Por ${article.unitLabel}`}
                  </div>
                </div>

                {!isAvailable ? (
                  <span className="stock-pill is-out">Presentación agotada</span>
                ) : activePresentation.available <= 3 ? (
                  <span className="stock-pill is-low tnum">
                    <span className="pulse-dot" aria-hidden="true" />
                    Últimas {activePresentation.available} disponibles
                  </span>
                ) : (
                  <span className="stock-pill is-ok tnum">
                    {activePresentation.available} disponibles
                  </span>
                )}
              </div>

              <div className="purchase-actions">
                <div className="qty-cta-row">
                  <div className="stepper" role="group" aria-label="Cantidad">
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label="Disminuir cantidad"
                      disabled={!isAvailable || currentQty <= 1}
                      onClick={() => changeQty(activePresentation, -1)}
                    >
                      −
                    </button>
                    <span className="stepper-val" aria-live="polite">
                      {isAvailable ? currentQty : 0}
                    </span>
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label="Aumentar cantidad"
                      disabled={!isAvailable || currentQty >= activePresentation.available}
                      onClick={() => changeQty(activePresentation, 1)}
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    className={`btn btn-primary cta-buy tnum ${isConfirmed ? "is-confirmed" : ""}`}
                    disabled={!isAvailable}
                    onClick={handleAddToCart}
                  >
                    {!isAvailable
                      ? "Agotado temporalmente"
                      : isConfirmed
                        ? "✓ Agregado al carrito"
                        : `Agregar al carrito · ${formatMxn(lineSubtotalCents)}`}
                  </button>
                </div>

                <FreeShippingBar subtotalCents={totalCartCents} />

                {cartNotice && (
                  <div className="status-banner warn" role="status">
                    {cartNotice}
                  </div>
                )}

                {totalCartCount > 0 && (
                  <div className="post-add-bar" role="status">
                    <span className="tnum">
                      {totalCartCount === 1
                        ? "1 artículo en tu carrito"
                        : `${totalCartCount} artículos en tu carrito`}
                      {totalCartCents > 0 ? ` · ${formatMxn(totalCartCents)}` : ""}
                    </span>
                    <Link href="/carrito" className="btn btn-secondary btn-sm">
                      Finalizar pedido →
                    </Link>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="status-banner warn">
              Este sabor no tiene presentaciones activas por ahora.
            </div>
          )}

          <div className="trust-strip" aria-label="Garantías de compra">
            <span className="trust-item">Compra sin registro</span>
            <span className="trust-item">Pago seguro con Clip</span>
            <span className="trust-item">Venta exclusiva +18</span>
          </div>
        </div>
      </section>

      {otherArticles.length > 0 && (
        <section className="multi-catalog-section" aria-label="Otros sabores de Belicona">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: "1.45rem" }}>Otros sabores de Belicona</h2>
            <Link href="/" className="field-hint">
              Ver todos →
            </Link>
          </div>

          <div className="other-flavors-grid">
            {otherArticles.map((other) => {
              const otherMedia = resolveProductMedia(other.name, other.photoPath, other.photoUrl);
              const otherCopy = resolveCommercialCopy(other.name, other.description);
              const otherSlug = slugForArticle(other.name, other.id);
              const minPrice = other.presentations.length
                ? Math.min(...other.presentations.map((p) => p.priceCents))
                : 0;

              return (
                <Link
                  key={other.id}
                  href={`/producto/${otherSlug}`}
                  className="catalog-mini-card"
                >
                  <div className="catalog-mini-media">
                    <img src={otherMedia.primaryUrl} alt={otherCopy.title} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "1.02rem" }}>{otherCopy.title}</div>
                    <div className="field-hint tnum" style={{ marginTop: 4 }}>
                      {other.presentations.length > 0
                        ? `Desde ${formatMxn(minPrice)}`
                        : "Consultar disponibilidad"}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
      </div>

      {activePresentation && presMeta && (
        <div className="sticky-pdp-bar" role="region" aria-label="Resumen rápido de compra">
          <div className="sticky-pdp-summary">
            <div className="sticky-pdp-total tnum">
              {formatMxn(lineSubtotalCents)} <span className="sticky-pdp-cur">MXN</span>
            </div>
            <div className="sticky-pdp-sub tnum">
              {currentQty > 1 ? `${currentQty} × ` : ""}
              {presMeta.shortLabel}
              {stickyUnitText}
            </div>
          </div>
          <button
            type="button"
            className={`btn btn-primary sticky-pdp-cta tnum ${isConfirmed ? "is-confirmed" : ""}`}
            disabled={!isAvailable}
            onClick={handleAddToCart}
          >
            {!isAvailable
              ? "Agotado"
              : isConfirmed
                ? "✓ Agregado"
                : "Agregar al carrito"}
          </button>
        </div>
      )}
    </>
  );
}
