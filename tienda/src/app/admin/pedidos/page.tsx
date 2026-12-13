"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [folio, setFolio] = useState("");
  const [filter, setFilter] = useState("");

  async function load(nextFilter = filter, nextFolio = folio) {
    const response = await fetch(`/api/admin/orders?filter=${encodeURIComponent(nextFilter)}&folio=${encodeURIComponent(nextFolio)}`);
    if (response.status === 401) {
      router.replace("/admin");
      return;
    }
    const data = await response.json();
    setOrders(data.orders || []);
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <main className="wrap">
      <header className="top"><img src="/brand/logo-belicona.webp" alt="Belicona" /></header>
      <AdminNav />
      <h1>Pedidos</h1>
      <div className="row">
        <input value={folio} onChange={(event) => setFolio(event.target.value)} placeholder="Buscar folio" />
        <button className="btn secondary" onClick={() => void load()}>Buscar</button>
      </div>
      <div className="row" style={{ margin: "12px 0" }}>
        {FILTERS.map(([value, label]) => (
          <button key={value} className="btn secondary" onClick={() => { setFilter(value); void load(value); }}>{label}</button>
        ))}
      </div>
      <table className="table">
        <thead><tr><th>Folio</th><th>Cobro</th><th>Envío</th><th>Total</th><th>Recibe</th></tr></thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td><Link href={`/admin/pedidos/${order.id}`}>{order.folio}</Link></td>
              <td>{order.payment_status}{order.review_required ? " · revisión" : ""}</td>
              <td>{order.fulfillment_status}</td>
              <td>{(order.total_cents / 100).toFixed(2)}</td>
              <td>{order.customer_name}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
