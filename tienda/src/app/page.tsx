"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FreeShippingBar } from "@/components/FreeShippingBar";
import { StoreFooter } from "@/components/StoreFooter";
import { OPEN_PRODUCTS_EVENT, StoreHeader } from "@/components/StoreHeader";
import {
  CART_UPDATED_EVENT,
  CartLine,
  addCartQuantity,
  countCartItems,
  readCart,
} from "@/lib/cart";
import { formatMxn } from "@/lib/money";
import {
  formatPresentationChip,
  resolveCommercialCopy,
  resolveFlavorTheme,
  resolveProductMedia,
} from "@/lib/productMedia";

interface Presentation {
  id: string;
  sku: string;
  name: string;
  priceCents: number;
  available: number;
  soldOut: boolean;
}

interface Article {
  id: string;
  name: string;
  description: string;
  photoPath: string | null;
  unitLabel: string;
  photoUrl: string | null;
  presentations: Presentation[];
}

function CatalogContent() {
  const searchParams = useSearchParams();
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeArticleId, setActiveArticleId] = useState<string>("");
  const [selectedByArticle, setSelectedByArticle] = useState<Record<string, string>>({});
  const [qtyByPres, setQtyByPres] = useState<Record<string, number>>({});
  const [isProductsOpen, setIsProductsOpen] = useState(false);

  const [justAddedPresId, setJustAddedPresId] = useState<string>("");
  const [cartNotice, setCartNotice] = useState<string>("");
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const [cartPulseKey, setCartPulseKey] = useState<number>(0);
  const confirmTimerRef = useRef<number | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const syncCart = () => setCartLines(readCart());
    syncCart();
    window.addEventListener("storage", syncCart);
    window.addEventListener(CART_UPDATED_EVENT, syncCart);

    const onOpenProducts = () => {
      lastTriggerRef.current = document.activeElement as HTMLElement | null;
      setIsProductsOpen(true);
    };
    window.addEventListener(OPEN_PRODUCTS_EVENT, onOpenProducts);

    fetch("/api/catalog", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Catalog error");
        return res.json();
      })
      .then((data) => {
        const list: Article[] = Array.isArray(data.articles) ? data.articles : [];
        setArticles(list);
        if (list.length > 0) {
          setActiveArticleId(list[0].id);
        }
        const initialSel: Record<string, string> = {};
        for (const article of list) {
          const firstAvail =
            article.presentations.find((p) => !p.soldOut && p.available > 0) ||
            article.presentations[0];
          if (firstAvail) initialSel[article.id] = firstAvail.id;
        }
        setSelectedByArticle(initialSel);
        setLoading(false);
      })
      .catch(() => {
        setLoadError("No pudimos cargar los productos en este momento. Intenta recargar.");
        setLoading(false);
      });

    return () => {
      window.removeEventListener("storage", syncCart);
      window.removeEventListener(CART_UPDATED_EVENT, syncCart);
      window.removeEventListener(OPEN_PRODUCTS_EVENT, onOpenProducts);
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (searchParams?.get("productos") === "1") {
      setIsProductsOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!isProductsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsProductsOpen(false);
        lastTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isProductsOpen]);

  function openProductsDrawer(trigger?: HTMLElement | null) {
    lastTriggerRef.current = trigger || (document.activeElement as HTMLElement | null);
    setIsProductsOpen(true);
  }

  function closeProductsDrawer() {
    setIsProductsOpen(false);
    lastTriggerRef.current?.focus();
  }

  const activeArticle = useMemo(() => {
    return articles.find((a) => a.id === activeArticleId) || articles[0] || null;
  }, [articles, activeArticleId]);

  const activePresentation = useMemo(() => {
    if (!activeArticle) return null;
    const chosenId = selectedByArticle[activeArticle.id];
    return (
      activeArticle.presentations.find((p) => p.id === chosenId) ||
      activeArticle.presentations[0] ||
      null
    );
  }, [activeArticle, selectedByArticle]);

  const commercialCopy = useMemo(() => {
    if (!activeArticle) return { title: "", description: "" };
    return resolveCommercialCopy(activeArticle.name, activeArticle.description);
  }, [activeArticle]);

  const flavorTheme = useMemo(
    () => resolveFlavorTheme(activeArticle?.name || "Belicona"),
    [activeArticle?.name]
  );

  const media = useMemo(() => {
    if (!activeArticle) {
      return resolveProductMedia("Maracuyá", "/productos/m1.webp", "/productos/m1.webp");
    }
    return resolveProductMedia(activeArticle.name, activeArticle.photoPath, activeArticle.photoUrl);
  }, [activeArticle]);

  function getBaseUnitCentsForArticle(article: Article): number | null {
    const candidates = article.presentations
      .map((p) => {
        const chip = formatPresentationChip(p.name, article.unitLabel);
        return chip.unitCount && chip.unitCount > 0
          ? { count: chip.unitCount, unitPrice: p.priceCents / chip.unitCount }
          : null;
      })
      .filter((x): x is { count: number; unitPrice: number } => Boolean(x))
      .sort((a, b) => a.count - b.count);
    return candidates[0]?.unitPrice ?? null;
  }

  const baseUnitCents = useMemo(
    () => (activeArticle ? getBaseUnitCentsForArticle(activeArticle) : null),
    [activeArticle]
  );

  const cartPriceMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const art of articles) {
      for (const pres of art.presentations) {
        map[pres.id] = pres.priceCents;
      }
    }
    return map;
  }, [articles]);

  const totalCartCount = countCartItems(cartLines);
  const totalCartCents = useMemo(
    () =>
      cartLines.reduce(
        (sum, line) => sum + (cartPriceMap[line.presentationId] ?? 0) * line.quantity,
        0
      ),
    [cartLines, cartPriceMap]
  );

  function handleSelectArticle(articleId: string) {
    setActiveArticleId(articleId);
    setCartNotice("");
  }

  function handleSelectPresentation(articleId: string, presentationId: string) {
    setSelectedByArticle((prev) => ({ ...prev, [articleId]: presentationId }));
    setCartNotice("");
    if (justAddedPresId && justAddedPresId !== presentationId) {
      setJustAddedPresId("");
    }
  }

  function getQty(presentation: Presentation): number {
    if (presentation.soldOut || presentation.available <= 0) return 0;
    const stored = qtyByPres[presentation.id] ?? 1;
    return Math.max(1, Math.min(presentation.available, stored));
  }

  function changeQty(presentation: Presentation, delta: number) {
    if (presentation.soldOut || presentation.available <= 0) return;
    const next = Math.max(1, Math.min(presentation.available, getQty(presentation) + delta));
    setQtyByPres((prev) => ({ ...prev, [presentation.id]: next }));
  }

  function addPresentationToCart(presentation: Presentation, desiredQty: number) {
    if (presentation.soldOut || presentation.available <= 0) return;
    const { lines, added, capped } = addCartQuantity(
      presentation.id,
      desiredQty,
      presentation.available
    );
    setCartLines(lines);
    setCartPulseKey((prev) => prev + 1);

    if (added <= 0) {
      setCartNotice(
        `Ya tienes el máximo disponible (${presentation.available}) de esta presentación en tu carrito.`
      );
      setJustAddedPresId(presentation.id);
      return;
    }

    setJustAddedPresId(presentation.id);
    if (capped) {
      setCartNotice(
        `Ajustamos la cantidad al límite disponible (${presentation.available}).`
      );
    } else {
      setCartNotice("");
    }

    if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    confirmTimerRef.current = window.setTimeout(() => {
      setJustAddedPresId((curr) => (curr === presentation.id ? "" : curr));
    }, 2200);
  }

  const presMeta = activePresentation
    ? formatPresentationChip(activePresentation.name, activeArticle?.unitLabel || "lata")
    : null;

  const isConfirmedForActive = Boolean(
    activePresentation && justAddedPresId === activePresentation.id
  );

  const isAvailable = Boolean(
    activePresentation && !activePresentation.soldOut && activePresentation.available > 0
  );

  return (
    <>
      <StoreHeader cartPulseKey={cartPulseKey} />

      <main className="store-shell">
        {loading ? (
          <div className="catalog-editorial" aria-busy="true">
            <div className="product-stage" style={{ display: "grid", placeItems: "center" }}>
              <p className="muted">Cargando Belicona…</p>
            </div>
            <div className="product-buy-col">
              <p className="muted">Preparando presentaciones y disponibilidad…</p>
            </div>
          </div>
        ) : loadError ? (
          <div className="status-banner err" role="alert">
            {loadError}
          </div>
        ) : !activeArticle ? (
          <div className="card">
            <h1>Productos en preparación</h1>
            <p className="muted">
              Aún no hay productos publicados en este momento. Vuelve pronto para comprar en línea.
            </p>
          </div>
        ) : (
          <>
            {articles.length > 1 && (
              <div className="flavor-switcher" role="tablist" aria-label="Sabores disponibles">
                {articles.map((article) => {
                  const theme = resolveFlavorTheme(article.name);
                  const copy = resolveCommercialCopy(article.name, article.description);
                  const selected = article.id === activeArticle.id;
                  return (
                    <button
                      key={article.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      className={`flavor-pill ${selected ? "is-active" : ""}`}
                      onClick={() => handleSelectArticle(article.id)}
                    >
                      <span
                        className="flavor-dot"
                        style={{ backgroundColor: theme.accentHex }}
                        aria-hidden="true"
                      />
                      <span>{copy.title}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <section className="catalog-editorial stage-enter" aria-label="Producto protagonista">
              {/* LEFT: Full-bleed Editorial Stage with floating dark glass pills */}
              <div className="product-stage">
                <div
                  className="product-stage-aura"
                  style={{ background: flavorTheme.auraBg }}
                  aria-hidden="true"
                />

                <div className="stage-glass-top">
                  <div className="stage-glass-pills" aria-label="Especificaciones de la bebida">
                    <span className="glass-pill">5.0% Alc. Vol.</span>
                    <span className="glass-pill">355 ml</span>
                    <span className="glass-pill">100% Agave Azul</span>
                  </div>

                  <button
                    type="button"
                    className="stage-view-toggle"
                    onClick={(e) => openProductsDrawer(e.currentTarget)}
                    aria-haspopup="dialog"
                    aria-expanded={isProductsOpen}
                  >
                    Explorar sabores
                  </button>
                </div>

                <img
                  key={media.primaryUrl}
                  src={media.primaryUrl}
                  alt={commercialCopy.title}
                  className="product-stage-img"
                />
              </div>

              {/* RIGHT: Clean Open Buy Panel */}
              <div className="product-buy-col">
                <div>
                  <p className="eyebrow">Destilado de agave · Pulpa natural</p>
                  <h1 className="product-title">{commercialCopy.title}</h1>
                  <p className="product-desc">{commercialCopy.description}</p>
                </div>

                <div className="attribute-strip" aria-label="Notas de consumo">
                  <span className="attribute-pill">Sírvela bien fría</span>
                  <span className="attribute-pill">Fruta natural</span>
                  <span className="attribute-pill">Envío a domicilio</span>
                </div>

                {activeArticle.presentations.length > 0 && activePresentation && presMeta ? (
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
                        {activeArticle.presentations.map((pres) => {
                          const chip = formatPresentationChip(pres.name, activeArticle.unitLabel);
                          const isSelected = pres.id === activePresentation.id;
                          const isOut = pres.soldOut || pres.available <= 0;
                          const unitCents =
                            chip.unitCount && chip.unitCount > 1
                              ? Math.round(pres.priceCents / chip.unitCount)
                              : null;

                          let savingsPesos = 0;
                          if (
                            !isOut &&
                            baseUnitCents &&
                            chip.unitCount &&
                            chip.unitCount > 1 &&
                            pres.priceCents < baseUnitCents * chip.unitCount
                          ) {
                            savingsPesos = Math.round(
                              (baseUnitCents * chip.unitCount - pres.priceCents) / 100
                            );
                          }

                          return (
                            <button
                              key={pres.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              className={`pres-card ${isSelected ? "is-selected" : ""} ${isOut ? "is-soldout" : ""}`}
                              onClick={() => handleSelectPresentation(activeArticle.id, pres.id)}
                            >
                              <div className="pres-card-top">
                                <span className="pres-card-title">{chip.shortLabel}</span>
                                {savingsPesos >= 1 && (
                                  <span className="pres-save-badge tnum">
                                    Ahorra ${savingsPesos}
                                  </span>
                                )}
                              </div>

                              <div>
                                <div className="pres-card-price">
                                  {isOut ? "Agotado" : formatMxn(pres.priceCents)}
                                </div>
                                {unitCents && !isOut && (
                                  <div className="pres-card-unit">
                                    ${Math.round(unitCents / 100)}/{activeArticle.unitLabel}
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
                          {presMeta.isPack ? "Paquete sellado" : `Por ${activeArticle.unitLabel}`}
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
                            disabled={!isAvailable || getQty(activePresentation) <= 1}
                            onClick={() => changeQty(activePresentation, -1)}
                          >
                            −
                          </button>
                          <span className="stepper-val" aria-live="polite">
                            {isAvailable ? getQty(activePresentation) : 0}
                          </span>
                          <button
                            type="button"
                            className="stepper-btn"
                            aria-label="Aumentar cantidad"
                            disabled={
                              !isAvailable ||
                              getQty(activePresentation) >= activePresentation.available
                            }
                            onClick={() => changeQty(activePresentation, 1)}
                          >
                            +
                          </button>
                        </div>

                        <button
                          type="button"
                          className={`btn btn-primary cta-buy ${isConfirmedForActive ? "is-confirmed" : ""}`}
                          disabled={!isAvailable}
                          onClick={() =>
                            addPresentationToCart(activePresentation, getQty(activePresentation))
                          }
                        >
                          {!isAvailable
                            ? "Agotado temporalmente"
                            : isConfirmedForActive
                              ? "✓ Agregado al carrito"
                              : "Agregar al carrito"}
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
                  <span className="trust-item">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    Compra sin registro
                  </span>
                  <span className="trust-item">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    Pago seguro con Clip
                  </span>
                  <span className="trust-item">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    </svg>
                    Venta exclusiva +18
                  </span>
                </div>
              </div>
            </section>

            {media.missingIndividualNote && (
              <p className="field-hint" style={{ marginTop: 14 }}>
                {media.missingIndividualNote}
              </p>
            )}

            {articles.length > 1 && (
              <section className="multi-catalog-section" aria-label="Todos los sabores disponibles">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <h2 style={{ margin: 0, fontSize: "1.4rem" }}>Productos</h2>
                  <span className="field-hint">{articles.length} disponibles</span>
                </div>
                <div className="catalog-grid">
                  {articles.map((article) => {
                    const artMedia = resolveProductMedia(
                      article.name,
                      article.photoPath,
                      article.photoUrl
                    );
                    const artCopy = resolveCommercialCopy(article.name, article.description);
                    const minPrice = article.presentations.length
                      ? Math.min(...article.presentations.map((p) => p.priceCents))
                      : 0;
                    const anyStock = article.presentations.some((p) => !p.soldOut && p.available > 0);
                    const isSelected = article.id === activeArticle.id;
                    return (
                      <button
                        key={article.id}
                        type="button"
                        className={`catalog-mini-card ${isSelected ? "is-selected" : ""}`}
                        onClick={() => handleSelectArticle(article.id)}
                      >
                        <div className="catalog-mini-media">
                          <img src={artMedia.primaryUrl} alt={artCopy.title} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>{artCopy.title}</div>
                          <div className="field-hint tnum" style={{ marginTop: 4 }}>
                            {article.presentations.length > 0
                              ? `Desde ${formatMxn(minPrice)} · ${anyStock ? "Disponible" : "Agotado"}`
                              : "Sin presentaciones"}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* Products Drawer / Modal opened from "Explorar sabores" or navbar/footer "Productos" */}
      {isProductsOpen && (
        <div
          className="products-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="products-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeProductsDrawer();
          }}
        >
          <div className="products-modal">
            <div className="products-modal-head">
              <div>
                <p className="eyebrow">Belicona · 5.0% Alc. Vol.</p>
                <h2 id="products-modal-title" style={{ margin: "4px 0 0", fontSize: "1.75rem" }}>
                  Productos
                </h2>
                <p className="field-hint" style={{ marginTop: 4 }}>
                  Selecciona un sabor o agrega tu paquete directo al carrito.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Cerrar Productos"
                onClick={closeProductsDrawer}
              >
                ✕ Cerrar
              </button>
            </div>

            {articles.map((article) => {
              const artMedia = resolveProductMedia(
                article.name,
                article.photoPath,
                article.photoUrl
              );
              const artCopy = resolveCommercialCopy(article.name, article.description);
              const artBaseUnit = getBaseUnitCentsForArticle(article);

              return (
                <article className="products-modal-item" key={article.id}>
                  <div className="products-modal-item-top">
                    <img
                      src={artMedia.primaryUrl}
                      alt={artCopy.title}
                      className="products-modal-thumb"
                    />
                    <div style={{ display: "grid", gap: 4 }}>
                      <strong style={{ fontSize: "1.15rem" }}>{artCopy.title}</strong>
                      <p className="field-hint" style={{ margin: 0, lineHeight: 1.45 }}>
                        {artCopy.description}
                      </p>
                    </div>
                  </div>

                  <div className="products-modal-pres-list">
                    {article.presentations.map((pres) => {
                      const chip = formatPresentationChip(pres.name, article.unitLabel);
                      const isOut = pres.soldOut || pres.available <= 0;
                      const unitCents =
                        chip.unitCount && chip.unitCount > 1
                          ? Math.round(pres.priceCents / chip.unitCount)
                          : null;
                      let savingsPesos = 0;
                      if (
                        !isOut &&
                        artBaseUnit &&
                        chip.unitCount &&
                        chip.unitCount > 1 &&
                        pres.priceCents < artBaseUnit * chip.unitCount
                      ) {
                        savingsPesos = Math.round(
                          (artBaseUnit * chip.unitCount - pres.priceCents) / 100
                        );
                      }

                      return (
                        <div className="products-modal-pres-row" key={pres.id}>
                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <strong>{chip.shortLabel}</strong>
                              {savingsPesos >= 1 && (
                                <span className="pres-save-badge tnum">Ahorra ${savingsPesos}</span>
                              )}
                            </div>
                            <div className="field-hint tnum">
                              {isOut ? (
                                "Agotado"
                              ) : (
                                <>
                                  {formatMxn(pres.priceCents)}
                                  {unitCents ? ` ($${Math.round(unitCents / 100)}/${article.unitLabel})` : ""}
                                  {` · ${pres.available} disp.`}
                                </>
                              )}
                            </div>
                          </div>

                          <div style={{ display: "flex", gap: 8 }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                handleSelectArticle(article.id);
                                handleSelectPresentation(article.id, pres.id);
                                closeProductsDrawer();
                              }}
                            >
                              Ver
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={isOut}
                              onClick={() => {
                                handleSelectArticle(article.id);
                                handleSelectPresentation(article.id, pres.id);
                                addPresentationToCart(pres, 1);
                              }}
                            >
                              {isOut
                                ? "Agotado"
                                : justAddedPresId === pres.id
                                  ? "✓ Agregado"
                                  : "+ Agregar"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}

            <div className="products-editorial-card">
              <img
                src="/productos/sabores.webp"
                alt="Familia de sabores Belicona: Maracuyá, Pepino-Limón y Cantarito"
                className="products-editorial-img"
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span className="field-hint">
                  Destilado 100% de agave azul y pulpa natural · 355 ml · 5.0% Alc. Vol.
                </span>
                {totalCartCount > 0 && (
                  <Link href="/carrito" className="btn btn-secondary btn-sm">
                    Ir al carrito ({totalCartCount}) →
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <StoreFooter />
    </>
  );
}

export default function CatalogPage() {
  return (
    <Suspense
      fallback={
        <>
          <StoreHeader />
          <main className="store-shell">
            <div className="card">
              <p className="muted" style={{ margin: 0 }}>Cargando productos…</p>
            </div>
          </main>
          <StoreFooter />
        </>
      }
    >
      <CatalogContent />
    </Suspense>
  );
}
