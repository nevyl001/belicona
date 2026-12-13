"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { OrderStatus, type PublicOrder } from "../OrderStatus";

export default function OrderPage() {
  const params = useParams<{ token: string }>();
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [error, setError] = useState("");

  async function load() {
    const response = await fetch(`/api/orders/${params.token}`);
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "No encontramos este pedido.");
      return;
    }
    setOrder(data);
  }

  useEffect(() => {
    void load();
  }, [params.token]);

  async function upload(file: File) {
    const form = new FormData();
    form.set("file", file);
    const response = await fetch(`/api/orders/${params.token}/proof`, { method: "POST", body: form });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "No se pudo subir el comprobante.");
      return;
    }
    await load();
  }

  if (error && !order) {
    return (
      <main className="wrap">
        <header className="top">
          <img src="/brand/logo-belicona.webp" alt="Belicona" />
          <nav>
            <Link href="/">Catálogo</Link>
            <Link href="/seguir">Seguir mi pedido</Link>
          </nav>
        </header>
        <p className="error">{error}</p>
      </main>
    );
  }
  if (!order) return <main className="wrap"><p>Cargando pedido…</p></main>;

  return (
    <main className="wrap">
      <header className="top">
        <img src="/brand/logo-belicona.webp" alt="Belicona" />
        <nav>
          <Link href="/">Catálogo</Link>
          <Link href="/seguir">Seguir mi pedido</Link>
        </nav>
      </header>
      <OrderStatus order={order} onUpload={upload} error={error} />
    </main>
  );
}
