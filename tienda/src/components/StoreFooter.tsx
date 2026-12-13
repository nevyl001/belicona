"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MouseEvent } from "react";
import { OPEN_PRODUCTS_EVENT } from "./StoreHeader";

export function StoreFooter() {
  const pathname = usePathname();
  const isHome = pathname === "/";

  function handleProductsClick(event: MouseEvent<HTMLAnchorElement>) {
    if (isHome) {
      event.preventDefault();
      window.dispatchEvent(new CustomEvent(OPEN_PRODUCTS_EVENT));
    }
  }

  return (
    <footer className="store-footer">
      <div className="store-footer-inner">
        <div className="store-footer-legal">
          <span className="age-pill">+18</span>
          <p>
            Evita el exceso. Consumo responsable de alcohol. Venta exclusiva a mayores de 18 años en zonas con cobertura autorizada.
          </p>
        </div>
        <nav className="store-footer-links" aria-label="Enlaces del pie de página">
          <Link href="/?productos=1" onClick={handleProductsClick}>
            Productos
          </Link>
          <Link href="/seguir">Seguir pedido</Link>
          <Link href="/carrito">Carrito</Link>
        </nav>
      </div>
    </footer>
  );
}
