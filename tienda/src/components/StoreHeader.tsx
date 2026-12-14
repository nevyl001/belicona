"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CART_DRAWER_OPEN_EVENT, CartDrawer } from "@/components/CartDrawer";
import type { CatalogArticle } from "@/components/ProductDetailView";
import { CART_UPDATED_EVENT, CartLine, countCartItems, readCart } from "@/lib/cart";
import { FREE_SHIPPING_THRESHOLD_CENTS } from "@/lib/coverageRules";
import { formatMxn } from "@/lib/money";

export function StoreHeader({ cartPulseKey = 0 }: { cartPulseKey?: number }) {
  const pathname = usePathname();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [articles, setArticles] = useState<CatalogArticle[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const prevCountRef = useRef(0);

  const isProductsActive = pathname === "/" || pathname?.startsWith("/producto");
  const isTrack = pathname?.startsWith("/seguir") || pathname?.startsWith("/pedido");
  const isCart = pathname?.startsWith("/carrito");

  useEffect(() => {
    const sync = () => {
      const current = readCart();
      const next = countCartItems(current);
      if (next > prevCountRef.current && prevCountRef.current >= 0) {
        setPulsing(true);
        window.setTimeout(() => setPulsing(false), 260);
      }
      prevCountRef.current = next;
      setLines(current);
    };
    const handleOpenDrawer = () => {
      if (!window.location.pathname.startsWith("/carrito")) {
        setDrawerOpen(true);
      }
    };

    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(CART_UPDATED_EVENT, sync);
    window.addEventListener(CART_DRAWER_OPEN_EVENT, handleOpenDrawer);

    fetch("/api/catalog", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!Array.isArray(data?.articles)) return;
        setArticles(data.articles);
      })
      .catch(() => undefined);

    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(CART_UPDATED_EVENT, sync);
      window.removeEventListener(CART_DRAWER_OPEN_EVENT, handleOpenDrawer);
    };
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  const priceMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const art of articles) {
      for (const pres of art.presentations || []) {
        map[pres.id] = pres.priceCents;
      }
    }
    return map;
  }, [articles]);

  useEffect(() => {
    if (!cartPulseKey) return;
    setPulsing(true);
    const id = window.setTimeout(() => setPulsing(false), 260);
    return () => window.clearTimeout(id);
  }, [cartPulseKey]);

  const count = countCartItems(lines);
  const subtotalCents = useMemo(
    () =>
      lines.reduce(
        (sum, line) => sum + (priceMap[line.presentationId] ?? 0) * line.quantity,
        0
      ),
    [lines, priceMap]
  );

  const remainingCents = Math.max(0, FREE_SHIPPING_THRESHOLD_CENTS - subtotalCents);
  const freeShipPct = Math.min(
    100,
    Math.round((subtotalCents / FREE_SHIPPING_THRESHOLD_CENTS) * 100)
  );
  const hasCalculatedCart = count > 0 && subtotalCents > 0;
  const qualifiesFreeShip = hasCalculatedCart && remainingCents === 0;
  const formattedMissing = formatMxn(remainingCents).replace(/\.00$/, "");

  return (
    <>
      <header className="store-header">
        <div
          className={`announcement-bar ${qualifiesFreeShip ? "is-qualified" : ""}`}
          aria-live="polite"
        >
          <p className="announcement-text tnum">
            {qualifiesFreeShip ? (
              <>
                <span className="announcement-dot is-ok" aria-hidden="true" />
                ¡Envío <strong>GRATIS</strong> en CDMX desbloqueado!
              </>
            ) : hasCalculatedCart ? (
              <>
                Faltan <strong>{formattedMissing} MXN</strong> para envío <strong>GRATIS</strong> en CDMX
              </>
            ) : (
              <>
                Envío <strong>GRATIS</strong> en CDMX desde <strong>$1,500 MXN</strong>
              </>
            )}
          </p>
          {hasCalculatedCart && (
            <div className="announcement-progress" aria-hidden="true">
              <div
                className={`announcement-progress-fill ${qualifiesFreeShip ? "is-qualified" : ""}`}
                style={{ width: `${freeShipPct}%` }}
              />
            </div>
          )}
        </div>

        <div className="store-header-inner">
          <Link href="/" className="store-brand" aria-label="Belicona Tienda Oficial — Inicio">
            <img
              src="/brand/logo-belicona.webp"
              alt="Belicona"
              className="store-brand-logo"
            />
            <span className="store-brand-divider" aria-hidden="true" />
            <span className="store-brand-official">Tienda Oficial</span>
          </Link>

          <nav className="store-nav" aria-label="Navegación principal">
            <Link
              href="/"
              className={`store-nav-link store-nav-products ${isProductsActive ? "is-active" : ""}`}
            >
              Productos
            </Link>

            <Link
              href="/seguir"
              className={`store-nav-link store-nav-track ${isTrack ? "is-active" : ""}`}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span>Seguir pedido</span>
            </Link>

            {isCart ? (
              <Link
                href="/carrito"
                className="store-nav-cart is-active"
                aria-label={count > 0 ? `Carrito con ${count} artículos` : "Carrito vacío"}
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="9" cy="21" r="1" />
                  <circle cx="20" cy="21" r="1" />
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                </svg>
                <span className="cart-nav-label">Carrito</span>
                <span
                  className={`cart-count-pill tnum ${count > 0 ? "has-items" : ""} ${pulsing ? "is-pulsing" : ""}`}
                >
                  {count}
                </span>
                {count > 0 && subtotalCents > 0 && (
                  <span className="cart-nav-subtotal tnum">{formatMxn(subtotalCents)}</span>
                )}
              </Link>
            ) : (
              <button
                type="button"
                className={`store-nav-cart ${drawerOpen ? "is-active" : ""}`}
                aria-expanded={drawerOpen}
                aria-label={count > 0 ? `Abrir carrito con ${count} artículos` : "Abrir carrito"}
                onClick={() => setDrawerOpen(true)}
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="9" cy="21" r="1" />
                  <circle cx="20" cy="21" r="1" />
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                </svg>
                <span className="cart-nav-label">Carrito</span>
                <span
                  className={`cart-count-pill tnum ${count > 0 ? "has-items" : ""} ${pulsing ? "is-pulsing" : ""}`}
                >
                  {count}
                </span>
                {count > 0 && subtotalCents > 0 && (
                  <span className="cart-nav-subtotal tnum">{formatMxn(subtotalCents)}</span>
                )}
              </button>
            )}
          </nav>
        </div>
      </header>

      <CartDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        articles={articles}
      />
    </>
  );
}
