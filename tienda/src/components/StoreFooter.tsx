import Link from "next/link";

const DIRECTORY_URL =
  process.env.NEXT_PUBLIC_DIRECTORY_URL || "https://www.belicona.mx/shop";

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
        <div className="store-footer-links">
          <Link href="/">Catálogo</Link>
          <Link href="/seguir">Seguir mi pedido</Link>
          <a href={DIRECTORY_URL} target="_blank" rel="noopener noreferrer">
            Puntos de venta ↗
          </a>
        </div>
      </div>
    </footer>
  );
}
