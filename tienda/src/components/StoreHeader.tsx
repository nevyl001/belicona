"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CART_UPDATED_EVENT, countCartItems, readCart } from "@/lib/cart";

const DIRECTORY_URL =
  process.env.NEXT_PUBLIC_DIRECTORY_URL || "https://www.belicona.mx/shop";

export function StoreHeader({ cartPulseKey = 0 }: { cartPulseKey?: number }) {
  const pathname = usePathname();
  const [count, setCount] = useState(0);
  const [pulsing, setPulsing] = useState(false);
  const prevCountRef = useRef(0);

  useEffect(() => {
    const sync = () => {
      const next = countCartItems(readCart());
      if (next > prevCountRef.current && prevCountRef.current >= 0) {
        setPulsing(true);
        window.setTimeout(() => setPulsing(false), 320);
      }
      prevCountRef.current = next;
      setCount(next);
    };
    sync();
    const onStorage = () => sync();
    const onCartEvent = () => sync();
    window.addEventListener("storage", onStorage);
    window.addEventListener(CART_UPDATED_EVENT, onCartEvent);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(CART_UPDATED_EVENT, onCartEvent);
    };
  }, []);

  useEffect(() => {
    if (!cartPulseKey) return;
    setPulsing(true);
    const id = window.setTimeout(() => setPulsing(false), 320);
    return () => window.clearTimeout(id);
  }, [cartPulseKey]);

  const isTrack = pathname?.startsWith("/seguir") || pathname?.startsWith("/pedido");
  const isCart = pathname?.startsWith("/carrito");

  return (
    <header className="store-header">
      <div className="store-header-inner">
        <Link href="/" className="store-brand" aria-label="Belicona Tienda Oficial — Ir al catálogo">
          <img
            src="/brand/logo-belicona.webp"
            alt="Belicona"
            className="store-brand-logo"
          />
          <span className="store-brand-badge">Tienda Oficial</span>
        </Link>

        <nav className="store-nav" aria-label="Navegación principal">
          <Link
            href="/seguir"
            className={`store-nav-link ${isTrack ? "is-active" : ""}`}
          >
            Seguir mi pedido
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
            <span className={`cart-count-pill ${count > 0 ? "has-items" : ""} ${pulsing ? "is-pulsing" : ""}`}>
              {count}
            </span>
          </Link>

          <a
            href={DIRECTORY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="store-nav-secondary"
          >
            Puntos de venta
            <span aria-hidden="true" className="ext-arrow">↗</span>
          </a>
        </nav>
      </div>
    </header>
  );
}
