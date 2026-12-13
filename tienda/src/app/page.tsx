"use client";

import Link from "next/link";
import { CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { StoreFooter } from "@/components/StoreFooter";
import { StoreHeader } from "@/components/StoreHeader";
import { addCartQuantity, countCartItems, readCart } from "@/lib/cart";
import { formatMxn } from "@/lib/money";
import {
  formatPresentationChip,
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

export default function CatalogPage() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeArticleId, setActiveArticleId] = useState<string>("");
  const [selectedByArticle, setSelectedByArticle] = useState<Record<string, string>>({});
  const [qtyByPres, setQtyByPres] = useState<Record<string, number>>({});
  const [showEditorialPack, setShowEditorialPack] = useState(false);

  const [justAddedPresId, setJustAddedPresId] = useState<string>("");
  const [cartNotice, setCartNotice] = useState<string>("");
  const [totalCartCount, setTotalCartCount] = useState<number>(0);
  const [cartPulseKey, setCartPulseKey] = useState<number>(0);
  const confirmTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setTotalCartCount(countCartItems(readCart()));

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
        setLoadError("No pudimos cargar el catálogo en este momento. Intenta recargar.");
        setLoading(false);
      });

    return () => {
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    };
  }, []);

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

  const activePresIndex = useMemo(() => {
    if (!activeArticle || !activePresentation) return 0;
    const idx = activeArticle.presentations.findIndex((p) => p.id === activePresentation.id);
    return Math.max(0, idx);
  }, [activeArticle, activePresentation]);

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

  const displayedPhotoUrl =
    showEditorialPack && media.secondaryEditorialUrl
      ? media.secondaryEditorialUrl
      : media.primaryUrl;

  function handleSelectArticle(articleId: string) {
    if (articleId === activeArticleId) return;
    setActiveArticleId(articleId);
    setShowEditorialPack(false);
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
    const totalCount = countCartItems(lines);
    setTotalCartCount(totalCount);
    setCartPulseKey((prev) => prev + 1);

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

    if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    confirmTimerRef.current = window.setTimeout(() => {
      setJustAddedPresId((curr) => (curr === activePresentation.id ? "" : curr));
    }, 2400);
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
        <div className="catalog-topbar">
          <p className="eyebrow">Belicona · Tienda Oficial</p>
          <span className="catalog-origin">
            <span className="catalog-origin-dot" aria-hidden="true" />
            Envío desde Aldana, Azcapotzalco · Cobertura por código postal
          </span>
        </div>

        {loading ? (
          <div className="catalog-editorial" aria-busy="true">
            <div className="product-stage" style={{ minHeight: 420 }}>
              <div className="product-stage-frame">
                <p className="muted">Cargando catálogo oficial…</p>
              </div>
            </div>
            <div className="product-buy-panel" style={{ minHeight: 360 }}>
              <p className="muted">Preparando presentaciones y disponibilidad…</p>
            </div>
          </div>
        ) : loadError ? (
          <div className="status-banner err" role="alert">
            {loadError}
          </div>
        ) : !activeArticle ? (
          <div className="card">
            <h1>Catálogo en preparación</h1>
            <p className="muted">
              Aún no hay productos publicados en este momento. Vuelve pronto o consulta nuestros puntos de venta.
            </p>
          </div>
        ) : (
          <>
            {articles.length > 1 && (
              <div className="flavor-switcher" role="tablist" aria-label="Sabores disponibles">
                {articles.map((article) => {
                  const theme = resolveFlavorTheme(article.name);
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
                      <span>{article.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <section className="catalog-editorial stage-enter" aria-label="Producto destacado">
              <div
                className="product-stage"
                style={{ borderColor: flavorTheme.auraEdge }}
              >
                <div
                  className="product-stage-aura"
                  style={{ background: flavorTheme.auraBg }}
                  aria-hidden="true"
                />

                <div className="product-stage-header">
                  <span
                    className="product-stage-tag"
                    style={{
                      background: flavorTheme.badgeBg,
                      borderColor: flavorTheme.badgeBorder,
                      color: "#f5f2eb",
                    }}
                  >
                    {flavorTheme.label} · 5.0% Alc. Vol.
                  </span>

                  {media.secondaryEditorialUrl && (
                    <button
                      type="button"
                      className="stage-view-toggle"
                      onClick={() => setShowEditorialPack((v) => !v)}
                      aria-pressed={showEditorialPack}
                    >
                      {showEditorialPack ? "Ver lata individual" : "Ver familia de sabores"}
                    </button>
                  )}
                </div>

                <div className="product-stage-frame">
                  <img
                    key={displayedPhotoUrl}
                    src={displayedPhotoUrl}
                    alt={`${activeArticle.name} — Belicona`}
                    className="product-stage-img"
                  />
                </div>

                {media.missingIndividualNote && (
                  <div className="product-stage-footer">
                    <span className="field-hint">{media.missingIndividualNote}</span>
                  </div>
                )}
              </div>

              <div className="product-buy-panel">
                <div>
                  <p className="eyebrow">Edición oficial · 355 ml</p>
                  <h1 className="product-title">{activeArticle.name}</h1>
                  {activeArticle.description && (
                    <p className="product-desc">{activeArticle.description}</p>
                  )}
                </div>

                {activeArticle.presentations.length > 0 && activePresentation && presMeta ? (
                  <>
                    <div className="pres-section">
                      <div className="pres-section-head">
                        <span className="field-label" id="pres-group-label">
                          Elige presentación
                        </span>
                        <span className="field-hint">{presMeta.detailLabel}</span>
                      </div>

                      <div
                        className="pres-segmented"
                        role="radiogroup"
                        aria-labelledby="pres-group-label"
                        style={
                          {
                            "--pres-count": activeArticle.presentations.length,
                            "--pres-index": activePresIndex,
                          } as CSSProperties
                        }
                      >
                        <div className="pres-slider" aria-hidden="true" />
                        {activeArticle.presentations.map((pres) => {
                          const chip = formatPresentationChip(pres.name, activeArticle.unitLabel);
                          const isSelected = pres.id === activePresentation.id;
                          const isOut = pres.soldOut || pres.available <= 0;
                          return (
                            <button
                              key={pres.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              className={`pres-chip ${isSelected ? "is-selected" : ""} ${isOut ? "is-soldout" : ""}`}
                              onClick={() => handleSelectPresentation(activeArticle.id, pres.id)}
                            >
                              <span className="pres-chip-main">{chip.shortLabel}</span>
                              <span className="pres-chip-sub">
                                {isOut ? "Agotado" : formatMxn(pres.priceCents)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pres-meta-bar" aria-live="polite">
                      <div className="price-block">
                        <span className="price-figure">{formatMxn(activePresentation.priceCents)}</span>
                        <span className="price-unit-note">
                          {activePresentation.name} ·{" "}
                          {presMeta.isPack ? "Paquete sellado" : `Por ${activeArticle.unitLabel}`}
                        </span>
                      </div>

                      {!isAvailable ? (
                        <span className="stock-pill is-out">Presentación agotada</span>
                      ) : activePresentation.available <= 3 ? (
                        <span className="stock-pill is-low tnum">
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
                          onClick={handleAddToCart}
                        >
                          {!isAvailable
                            ? "Agotado temporalmente"
                            : isConfirmedForActive
                              ? "✓ Agregado al carrito"
                              : "Agregar al carrito"}
                        </button>
                      </div>

                      {cartNotice && (
                        <div className="status-banner warn" role="status">
                          {cartNotice}
                        </div>
                      )}

                      {(totalCartCount > 0 || isConfirmedForActive) && (
                        <div className="post-add-bar" role="status">
                          <span>
                            {totalCartCount === 1
                              ? "1 artículo listo en tu carrito"
                              : `${totalCartCount} artículos listos en tu carrito`}
                          </span>
                          <Link href="/carrito" className="btn btn-secondary btn-sm">
                            Ver carrito →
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

                <p className="field-hint">
                  Compra como invitado sin crear cuenta. Verificas cobertura con tu código postal antes de ingresar tu domicilio.
                </p>
              </div>
            </section>

            {articles.length > 1 && (
              <section className="multi-catalog-section" aria-label="Todos los sabores del catálogo">
                <div className="pres-section-head">
                  <h2 style={{ margin: 0, fontSize: "1.35rem" }}>Explora todos los sabores</h2>
                  <span className="field-hint">{articles.length} productos publicados</span>
                </div>
                <div className="catalog-grid">
                  {articles.map((article) => {
                    const artMedia = resolveProductMedia(
                      article.name,
                      article.photoPath,
                      article.photoUrl
                    );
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
                          <img src={artMedia.primaryUrl} alt={article.name} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>{article.name}</div>
                          <div className="field-hint" style={{ marginTop: 4 }}>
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

      <StoreFooter />
    </>
  );
}
