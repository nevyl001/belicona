"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const LINKS = [
  { href: "/admin/panel", label: "Inicio" },
  { href: "/admin/productos", label: "Productos" },
  { href: "/admin/inventario", label: "Inventario" },
  { href: "/admin/cobertura", label: "Cobertura" },
  { href: "/admin/pedidos", label: "Pedidos" },
  { href: "/admin/ajustes", label: "Ajustes" },
];

export function AdminNav({ email }: { email?: string }) {
  const router = useRouter();
  const pathname = usePathname();

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin");
  }

  return (
    <header className="admin-nav">
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <Link href="/admin/panel" className="store-brand" aria-label="Panel Belicona">
          <img
            src="/brand/logo-belicona.webp"
            alt="Belicona"
            className="store-brand-logo"
          />
          <span className="store-brand-badge">Admin</span>
        </Link>
        {email && <span className="field-hint">{email}</span>}
      </div>

      <nav className="admin-nav-links" aria-label="Navegación administrativa">
        {LINKS.map((item) => {
          const active = pathname === item.href || (item.href !== "/admin/panel" && pathname?.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`admin-nav-link ${active ? "is-active" : ""}`}
            >
              {item.label}
            </Link>
          );
        })}
        <Link href="/" className="admin-nav-link">
          Ver tienda ↗
        </Link>
        <button className="btn btn-secondary btn-sm" type="button" onClick={() => void logout()}>
          Cerrar sesión
        </button>
      </nav>
    </header>
  );
}
