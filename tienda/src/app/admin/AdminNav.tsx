"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

export function AdminNav() {
  const router = useRouter();
  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin");
  }
  return (
    <nav className="admin-nav">
      <Link href="/admin/panel">Inicio</Link>
      <Link href="/admin/productos">Productos</Link>
      <Link href="/admin/inventario">Inventario</Link>
      <Link href="/admin/cobertura">Cobertura</Link>
      <Link href="/admin/pedidos">Pedidos</Link>
      <Link href="/admin/ajustes">Ajustes</Link>
      <button className="btn secondary" type="button" onClick={() => void logout()}>Cerrar sesión</button>
    </nav>
  );
}
