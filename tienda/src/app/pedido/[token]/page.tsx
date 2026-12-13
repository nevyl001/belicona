"use client";

import { use, useCallback, useEffect, useState } from "react";
import { StoreFooter } from "@/components/StoreFooter";
import { StoreHeader } from "@/components/StoreHeader";
import { OrderStatus, PublicOrderData } from "@/app/pedido/OrderStatus";

export default function PedidoTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [order, setOrder] = useState<PublicOrderData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadOrder = useCallback(async () => {
    setError("");
    try {
      const res = await fetch(`/api/orders/${token}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No pudimos cargar el detalle de este pedido.");
        setOrder(null);
      } else {
        setOrder(data);
      }
    } catch {
      setError("Error temporal al consultar tu pedido.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  return (
    <>
      <StoreHeader />
      <main className="store-shell">
        <div className="track-wrap stage-enter">
          {loading ? (
            <div className="card">
              <p className="muted" style={{ margin: 0 }}>Cargando estado de tu pedido…</p>
            </div>
          ) : error ? (
            <div className="status-banner err" role="alert">
              {error}
            </div>
          ) : order ? (
            <OrderStatus
              order={order}
              uploadUrl={`/api/orders/${token}/proof`}
              onReload={loadOrder}
            />
          ) : null}
        </div>
      </main>
      <StoreFooter />
    </>
  );
}
