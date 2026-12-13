"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatMxn } from "@/lib/money";
import { AdminNav } from "../AdminNav";

type Order = {
  id: string;
  folio: string;
  payment_status: string;
  fulfillment_status: string;
  total_cents: number;
  customer_name: string;
  review_required: boolean;
};

const FILTERS = [
  ["", "Todos"],
  ["pendientes_enlace", "Pendientes de enlace"],
  ["pendientes_pago", "Pendientes de pago"],
  ["comprobantes", "Comprobantes por revisar"],
  ["por_preparar", "Pagados por preparar"],
  ["enviados", "Enviados"],
  ["cancelados", "Cancelados"],
  ["revision", "Requiere revisión"],
];

function nextAdminAction(order: Order): { label: string; tone: string } {
  if (order.review_required || order.payment_status === "requiere_revision") {
    return { label: "Revisar incidencia", tone: "err" };
  }
  if (order.payment_status === "pendiente_enlace") {
    return { label: "Publicar enlace Clip", tone: "accent" };
  }
  if (order.payment_status === "en_revision") {
    return { label: "Validar comprobante", tone: "warn" };
  }
  if (order.payment_status === "pendiente_pago") {
    return { label: "Esperando pago / comprobante", tone: "warn" };
  }
  if (order.fulfillment_status === "por_preparar") {
    return { label: "Preparar y despachar", tone: "ok" };
  }
  if (order.fulfillment_status === "enviado") {
    return { label: "Enviado", tone: "ok" };
  }
  return { label: "Ver detalle", tone: "" };
}

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [folio, setFolio] = useState("");
  const [filter, setFilter] = useState("");

  async function load(nextFilter = filter, nextFolio = folio) {
    const response = await fetch(
      `/api/admin/orders?filter=${encodeURIComponent(nextFilter)}&folio=${encodeURIComponent(nextFolio)}`
    );
    if (response.status === 401) {
      router.replace("/admin");
      return;
    }
    const data = await response.json();
    setOrders(data.orders || []);
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="store-shell">
      <AdminNav />

      <div className="stage-enter" style={{ display: "grid", gap: 18 }}>
        <div>
          <p className="eyebrow">Operación</p>
          <h1 style={{ margin: "6px 0 0", fontSize: "clamp(1.8rem, 3.8vw, 2.4rem)" }}>
            Pedidos
          </h1>
        </div>

        <form
          className="cp-form-row"
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
        >
          <input
            className="input"
            value={folio}
            onChange={(event) => setFolio(event.target.value)}
            placeholder="Buscar por folio (ej. BEL-...)"
          />
          <button className="btn btn-secondary" type="submit">Buscar</button>
        </form>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`btn btn-sm ${filter === value ? "btn-primary" : "btn-secondary"}`}
              onClick={() => {
                setFilter(value);
                void load(value, folio);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Folio</th>
                <th>Pago</th>
                <th>Envío</th>
                <th>Total</th>
                <th>Cliente</th>
                <th>Siguiente acción</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted">
                    No hay pedidos en este filtro.
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const action = nextAdminAction(order);
                  return (
                    <tr key={order.id}>
                      <td>
                        <Link
                          href={`/admin/pedidos/${order.id}`}
                          style={{ fontWeight: 700, textDecoration: "underline", textUnderlineOffset: 4 }}
                        >
                          {order.folio}
                        </Link>
                      </td>
                      <td>
                        <span className="badge">
                          {order.payment_status}
                          {order.review_required ? " · revisión" : ""}
                        </span>
                      </td>
                      <td>
                        <span className="badge">{order.fulfillment_status}</span>
                      </td>
                      <td className="tnum"><strong>{formatMxn(order.total_cents)}</strong></td>
                      <td>{order.customer_name}</td>
                      <td>
                        <Link href={`/admin/pedidos/${order.id}`} className={`badge ${action.tone}`}>
                          {action.label} →
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
