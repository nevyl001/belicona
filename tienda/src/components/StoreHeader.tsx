"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CART_UPDATED_EVENT, CartLine, countCartItems, readCart } from "@/lib/cart";
import { formatMxn } from "@/lib/money";

export function StoreHeader({ cartPulseKey = 0 }: { cartPulseKey?: number }) {
  const pathname = usePathname();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [priceMap, setPriceMap] = useState<Record<string, number>>({});
  const [pulsing, setPulsing] = useState(false);
  const prevCountRef = useRef(0);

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
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(CART_UPDATED_EVENT, sync);

    fetch("/api/catalog", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data?.articles) return;
        const map: Record<string, number> = {};
        for (const art of data.articles) {
          for (const pres of art.presentations || []) {
            map[pres.id] = pres.priceCents;
          }
        }
        setPriceMap(map);
      })
      .catch(() => undefined);

    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(CART_UPDATED_EVENT, sync);
    };
  }, []);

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

  const isProductsActive = pathname === "/" || pathname?.startsWith("/producto");
  const isTrack = pathname?.startsWith("/seguir") || pathname?.startsWith("/pedido");
  const isCart = pathname?.startsWith("/carrito");

  return (
    <header className="store-header">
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
            className={`store-nav-link ${isProductsActive ? "is-active" : ""}`}
          >
            Productos
          </Link>

          <Link
            href="/seguir"
            className={`store-nav-link ${isTrack ? "is-active" : ""}`}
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

          <Link
            href="/carrito"
            className={`store-nav-cart ${isCart ? "is-active" : ""}`}
            aria-label={count > 0 ? `Carrito con ${count} artículos` : "Carrito vacío"}
          >
            <svg
              width="16"
              height="16"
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
            <span>Carrito</span>
            <span
              className={`cart-count-pill tnum ${count > 0 ? "has-items" : ""} ${pulsing ? "is-pulsing" : ""}`}
            >
              {count}
            </span>
            {count > 0 && subtotalCents > 0 && (
              <span className="cart-nav-subtotal tnum">{formatMxn(subtotalCents)}</span>
            )}
          </Link>
        </nav>
      </div>
    </header>
  );
}
