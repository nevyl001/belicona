"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { FreeShippingBar } from "@/components/FreeShippingBar";
import { IntroSplash } from "@/components/IntroSplash";
import { CatalogArticle } from "@/components/ProductDetailView";
import { StoreFooter } from "@/components/StoreFooter";
import { StoreHeader } from "@/components/StoreHeader";
import {
  CART_UPDATED_EVENT,
  CartLine,
  addCartQuantity,
  readCart,
} from "@/lib/cart";
import { formatMxn } from "@/lib/money";
import {
  formatPresentationChip,
  resolveCommercialCopy,
  resolveFlavorTheme,
  resolveProductMedia,
  slugForArticle,
} from "@/lib/productMedia";

export default function HomePage() {
  const [articles, setArticles] = useState<CatalogArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const [cartPulseKey, setCartPulseKey] = useState(0);
  const [addedByPres, setAddedByPres] = useState<Record<string, boolean>>({});
  const timersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const syncCart = () => setCartLines(readCart());
    syncCart();
    window.addEventListener("storage", syncCart);
    window.addEventListener(CART_UPDATED_EVENT, syncCart);

    fetch("/api/catalog", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Catalog error");
        return res.json();
      })
      .then((data) => {
        setArticles(Array.isArray(data.articles) ? data.articles : []);
        setLoading(false);
      })
      .catch(() => {
        setLoadError("No pudimos cargar los productos en este momento. Intenta recargar.");
        setLoading(false);
      });

    return () => {
      window.removeEventListener("storage", syncCart);
      window.removeEventListener(CART_UPDATED_EVENT, syncCart);
      Object.values(timersRef.current).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const cartPriceMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const art of articles) {
      for (const pres of art.presentations) {
        map[pres.id] = pres.priceCents;
      }
    }
    return map;
  }, [articles]);

  const totalCartCents = useMemo(
    () =>
      cartLines.reduce(
        (sum, line) => sum + (cartPriceMap[line.presentationId] ?? 0) * line.quantity,
        0
      ),
    [cartLines, cartPriceMap]
  );

  function handleQuickAddSix(presentation: CatalogArticle["presentations"][number]) {
    if (presentation.soldOut || presentation.available <= 0) return;
    const { lines } = addCartQuantity(presentation.id, 1, presentation.available);
    setCartLines(lines);
    setCartPulseKey((k) => k + 1);
    setAddedByPres((prev) => ({ ...prev, [presentation.id]: true }));
    if (timersRef.current[presentation.id]) {
      window.clearTimeout(timersRef.current[presentation.id]);
    }
    timersRef.current[presentation.id] = window.setTimeout(() => {
      setAddedByPres((prev) => ({ ...prev, [presentation.id]: false }));
    }, 1800);
  }

  return (
    <>
      <IntroSplash />
      <StoreHeader cartPulseKey={cartPulseKey} />

      <main className="store-shell">
        {/* Hero Editorial de Marca (Compacto y de Alto Impacto) */}
        <section className="brand-hero stage-enter" aria-label="Belicona Destilado 100% Agave Azul">
          <div className="brand-hero-copy">
            <p className="eyebrow">Edición Craft · 355 ml · 5.0% Alc. Vol.</p>
            <h1 className="brand-hero-title">
              DESTILADO 100% AGAVE AZUL · PULPA NATURAL
            </h1>
            <p className="brand-hero-sub">
              Elige tu sabor favorito en presentaciones de 6, 12 o 24 latas listas para enfriar y disfrutar.
            </p>
            <span className="brand-hero-ship-badge">
              Envío GRATIS en CDMX en pedidos desde $1,500 MXN
            </span>
          </div>

          <div className="brand-hero-media">
            <img
              src="/productos/campana-fiesta.webp"
              alt="Sabores oficiales de Belicona en lata de 355 ml"
              className="brand-hero-img"
            />
          </div>
        </section>

        {totalCartCents > 0 && (
          <div style={{ marginBottom: 24 }}>
            <FreeShippingBar subtotalCents={totalCartCents} />
          </div>
        )}

        {/* Grid Principal de Todos los Sabores */}
        <section aria-labelledby="products-heading">
          <div className="storefront-grid-head">
            <div>
              <p className="eyebrow">Compra directa</p>
              <h2 id="products-heading" style={{ margin: "6px 0 0", fontSize: "clamp(1.65rem, 3vw, 2.2rem)" }}>
                Nuestros sabores
              </h2>
            </div>
            {!loading && articles.length > 0 && (
              <span className="field-hint tnum">
                {articles.length} {articles.length === 1 ? "producto disponible" : "sabores disponibles"}
              </span>
            )}
          </div>

          {loading ? (
            <div className="card" aria-busy="true">
              <p className="muted" style={{ margin: 0 }}>Cargando productos de Belicona…</p>
            </div>
          ) : loadError ? (
            <div className="status-banner err" role="alert">
              {loadError}
            </div>
          ) : articles.length === 0 ? (
            <div className="card">
              <p className="muted" style={{ margin: 0 }}>
                No hay sabores publicados en este momento.
              </p>
            </div>
          ) : (
            <div className="storefront-grid">
              {articles.map((article) => {
                const slug = slugForArticle(article.name, article.id);
                const detailHref = `/producto/${slug}`;
                const copy = resolveCommercialCopy(article.name, article.description);
                const theme = resolveFlavorTheme(article.name);
                const media = resolveProductMedia(
                  article.name,
                  article.photoPath,
                  article.photoUrl
                );

                // Six / base presentation for quick add
                const sixPres =
                  article.presentations.find((p) => {
                    const chip = formatPresentationChip(p.name, article.unitLabel);
                    return chip.unitCount === 6;
                  }) ||
                  article.presentations.find((p) => !p.soldOut && p.available > 0) ||
                  article.presentations[0];

                const minPrice = article.presentations.length
                  ? Math.min(...article.presentations.map((p) => p.priceCents))
                  : 0;
                const sixChip = sixPres
                  ? formatPresentationChip(sixPres.name, article.unitLabel)
                  : null;
                const sixAvail = Boolean(sixPres && !sixPres.soldOut && sixPres.available > 0);
                const justAdded = Boolean(sixPres && addedByPres[sixPres.id]);

                return (
                  <article className="pcard" key={article.id}>
                    <Link href={detailHref} className="pcard-media-link" aria-label={`Ver ${copy.title}`}>
                      <div
                        className="pcard-aura"
                        style={{ background: theme.auraBg }}
                        aria-hidden="true"
                      />
                      <div className="pcard-pills">
                        <span className="glass-pill">5.0% Alc. Vol.</span>
                        <span className="glass-pill">355 ml</span>
                      </div>
                      <img
                        src={media.primaryUrl}
                        alt={copy.title}
                        className={`pcard-img ${media.primaryUrl.includes("pina-coco") ? "is-zoom-can" : ""}`}
                      />
                    </Link>

                    <div className="pcard-body">
                      <Link href={detailHref}>
                        <h3 className="pcard-title">{copy.title}</h3>
                      </Link>
                      <p className="pcard-desc">{copy.description}</p>

                      <div className="pcard-price-block">
                        <span className="pcard-price-main">
                          Desde {formatMxn(minPrice)} MXN
                        </span>
                        <span className="field-hint">6, 12 o 24 latas</span>
                      </div>

                      <div className="pcard-actions">
                        <Link href={detailHref} className="btn btn-secondary btn-sm">
                          Ver producto
                        </Link>
                        {sixPres && (
                          <button
                            type="button"
                            className={`btn btn-primary btn-sm tnum ${justAdded ? "is-confirmed" : ""}`}
                            disabled={!sixAvail}
                            onClick={() => handleQuickAddSix(sixPres)}
                          >
                            {!sixAvail
                              ? "Agotado"
                              : justAdded
                                ? "✓ Agregado"
                                : `+ Agregar ${sixChip?.unitCount === 6 ? "Six" : sixChip?.shortLabel || ""} (${formatMxn(sixPres.priceCents).replace(/\.00$/, "")})`}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <StoreFooter />
    </>
  );
}
