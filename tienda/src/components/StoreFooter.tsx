"use client";

import Link from "next/link";

export function StoreFooter() {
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
          <Link href="/">Productos</Link>
          <Link href="/seguir">Seguir pedido</Link>
          <Link href="/carrito">Carrito</Link>
        </nav>
      </div>
    </footer>
  );
}
