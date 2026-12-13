"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminNav } from "../AdminNav";

export default function AdminPanelPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [stats, setStats] = useState<{
    ordersPending: number;
    ordersToReview: number;
    ordersToPrepare: number;
    articlesPublished: number;
    lowStockCount: number;
  } | null>(null);

  useEffect(() => {
    fetch("/api/admin/session").then(async (res) => {
      if (!res.ok) {
        router.replace("/admin");
        return;
      }
      const session = await res.json();
      setEmail(session.email || "");

      Promise.all([
        fetch("/api/admin/orders").then((r) => (r.ok ? r.json() : { orders: [] })),
        fetch("/api/admin/products").then((r) => (r.ok ? r.json() : { articles: [] })),
        fetch("/api/admin/inventory").then((r) => (r.ok ? r.json() : { rows: [] })),
      ])
        .then(([ordersData, productsData, invData]) => {
          const orders = (ordersData.orders || []) as Array<{
            payment_status: string;
            fulfillment_status: string;
          }>;
          const articles = (productsData.articles || []) as Array<{ status: string }>;
          const rows = (invData.rows || []) as Array<{ available: number }>;

          setStats({
            ordersPending: orders.filter((o) => o.payment_status === "pendiente_enlace").length,
            ordersToReview: orders.filter((o) => o.payment_status === "en_revision").length,
            ordersToPrepare: orders.filter((o) => o.fulfillment_status === "por_preparar").length,
            articlesPublished: articles.filter((a) => a.status === "published").length,
            lowStockCount: rows.filter((r) => Number(r.available) <= 10).length,
          });
        })
        .catch(() => undefined);
    });
  }, [router]);

  return (
    <main className="store-shell">
      <AdminNav email={email} />

      <div className="stage-enter" style={{ display: "grid", gap: 22 }}>
        <div>
          <p className="eyebrow">Operación Aldana, Azcapotzalco</p>
          <h1 style={{ margin: "6px 0 0", fontSize: "clamp(1.8rem, 3.8vw, 2.5rem)" }}>
            Panel de tienda oficial
          </h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            Administra catálogo, existencias reales, cobertura por código postal y despacho de pedidos.
          </p>
        </div>

        {stats && (
          <section className="admin-kpi-grid" aria-label="Resumen operativo">
            <Link href="/admin/pedidos" className="card-subtle">
              <div className="inv-metric-label">Por generar enlace Clip</div>
              <div className="inv-metric-val">{stats.ordersPending}</div>
            </Link>
            <Link href="/admin/pedidos" className="card-subtle">
              <div className="inv-metric-label">Comprobantes en revisión</div>
              <div className="inv-metric-val">{stats.ordersToReview}</div>
            </Link>
            <Link href="/admin/pedidos" className="card-subtle">
              <div className="inv-metric-label">Pagados por preparar</div>
              <div className="inv-metric-val">{stats.ordersToPrepare}</div>
            </Link>
            <Link href="/admin/productos" className="card-subtle">
              <div className="inv-metric-label">Artículos publicados</div>
              <div className="inv-metric-val">{stats.articlesPublished}</div>
            </Link>
          </section>
        )}

        <section className="catalog-grid" aria-label="Accesos rápidos">
          <Link href="/admin/pedidos" className="card" style={{ display: "grid", gap: 8 }}>
            <strong style={{ fontSize: "1.1rem" }}>Pedidos y pagos Clip →</strong>
            <span className="field-hint">
              Publica enlaces Clip, revisa comprobantes adjuntos y registra guías de envío.
            </span>
          </Link>
          <Link href="/admin/productos" className="card" style={{ display: "grid", gap: 8 }}>
            <strong style={{ fontSize: "1.1rem" }}>Productos y presentaciones →</strong>
            <span className="field-hint">
              Sube fotos de lata, activa paquetes de 6, 12, 24 o por pieza y ajusta precios.
            </span>
          </Link>
          <Link href="/admin/inventario" className="card" style={{ display: "grid", gap: 8 }}>
            <strong style={{ fontSize: "1.1rem" }}>Inventario Aldana →</strong>
            <span className="field-hint">
              Registra entradas, mermas o correcciones revisando físico, reservado, pagado y disponible.
            </span>
          </Link>
          <Link href="/admin/cobertura" className="card" style={{ display: "grid", gap: 8 }}>
            <strong style={{ fontSize: "1.1rem" }}>Zonas y cobertura CP →</strong>
            <span className="field-hint">
              Activa códigos postales autorizados y tarifas de envío sin perder ceros iniciales.
            </span>
          </Link>
        </section>
      </div>
    </main>
  );
}
