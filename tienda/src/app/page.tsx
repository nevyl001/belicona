"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FreeShippingBar } from "@/components/FreeShippingBar";
import { IntroSplash } from "@/components/IntroSplash";
import { CatalogArticle } from "@/components/ProductDetailView";
import { StoreFooter } from "@/components/StoreFooter";
import { StoreHeader } from "@/components/StoreHeader";
import { StoreProductCard } from "@/components/StoreProductCard";
import {
  CART_UPDATED_EVENT,
  CartLine,
  addCartQuantity,
  openCartDrawer,
  readCart,
} from "@/lib/cart";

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
    const { lines, added } = addCartQuantity(presentation.id, 1, presentation.available);
    setCartLines(lines);
    setCartPulseKey((k) => k + 1);
    setAddedByPres((prev) => ({ ...prev, [presentation.id]: true }));
    if (added > 0) {
      openCartDrawer();
    }
    if (timersRef.current[presentation.id]) {
      window.clearTimeout(timersRef.current[presentation.id]);
    }
    timersRef.current[presentation.id] = window.setTimeout(() => {
      setAddedByPres((prev) => ({ ...prev, [presentation.id]: false }));
    }, 1800);
  }

  function scrollToProducts(e: React.MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    const target = document.getElementById("productos-section");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <>
      <IntroSplash />
      <StoreHeader cartPulseKey={cartPulseKey} />

      <main className="store-shell">
        {/* Hero Editorial Mobile-First Above the Fold */}
        <section className="brand-hero stage-enter" aria-label="Belicona · La bebida del Abelito">
          <div className="brand-hero-copy">
            <p className="eyebrow">Destilado 100% Agave Azul · Pulpa Natural</p>
            <h1 className="brand-hero-title">
              LA BEBIDA DEL ABELITO AHORA EN SU TIENDA OFICIAL
            </h1>
            <p className="brand-hero-sub">
              Elige tu sabor favorito en presentaciones de 6, 12 o 24 latas listas para disfrutar.
            </p>
            <a
              href="#productos-section"
              onClick={scrollToProducts}
              className="btn btn-primary hero-cta-btn"
            >
              Explorar sabores ↓
            </a>
          </div>

          <div className="brand-hero-media">
            <img
              src="/productos/campana-fiesta.webp"
              alt="Sabores oficiales de Belicona en lata"
              className="brand-hero-img"
            />
          </div>
        </section>

        {totalCartCents > 0 && (
          <div style={{ marginBottom: 20 }}>
            <FreeShippingBar subtotalCents={totalCartCents} />
          </div>
        )}

        {/* Grid Principal de Todos los Sabores */}
        <section id="productos-section" className="products-anchor-section" aria-labelledby="products-heading">
          <div className="storefront-grid-head">
            <div>
              <p className="eyebrow">Compra directa</p>
              <h2 id="products-heading" style={{ margin: "6px 0 0", fontSize: "clamp(1.65rem, 3vw, 2.2rem)" }}>
                Nuestros sabores
              </h2>
            </div>

            <div className="specs-bar" aria-label="Especificaciones del producto">
              <span className="specs-bar-item">5.0% Alc. Vol.</span>
              <span className="specs-bar-sep" aria-hidden="true" />
              <span className="specs-bar-item">355 ml</span>
              <span className="specs-bar-sep" aria-hidden="true" />
              <span className="specs-bar-item">100% Agave Azul</span>
            </div>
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
              {articles.map((article) => (
                <StoreProductCard
                  key={article.id}
                  article={article}
                  addedByPres={addedByPres}
                  onQuickAdd={handleQuickAddSix}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      <StoreFooter />
    </>
  );
}
