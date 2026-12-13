"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { OrderStatus, type PublicOrder } from "../pedido/OrderStatus";

export default function TrackOrderPage() {
  const [email, setEmail] = useState("");
  const [folio, setFolio] = useState("");
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function lookup(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    const response = await fetch("/api/orders/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, folio }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setOrder(null);
      setError(data.error || "No encontramos un pedido con esos datos. Revisa tu correo y número de orden.");
      return;
    }
    setOrder(data);
  }

  async function upload(file: File) {
    const form = new FormData();
    form.set("email", email);
    form.set("folio", folio);
    form.set("file", file);
    const response = await fetch("/api/orders/lookup/proof", { method: "POST", body: form });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data.error || "No se pudo subir el comprobante.");
      return;
    }
    await lookup();
  }

  return (
    <main className="wrap">
      <header className="top">
        <img src="/brand/logo-belicona.webp" alt="Belicona" />
        <nav>
          <Link href="/">Catálogo</Link>
          <Link href="/carrito">Carrito</Link>
          <Link href="/seguir">Seguir mi pedido</Link>
        </nav>
      </header>
      <section className="hero">
        <h1>Seguir mi pedido</h1>
        <form className="card" onSubmit={(event) => void lookup(event)} style={{ maxWidth: 460 }}>
          <label className="field">
            <span>Correo con el que compraste</span>
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label className="field">
            <span>Número de orden</span>
            <input value={folio} onChange={(event) => setFolio(event.target.value)} required autoCapitalize="characters" />
          </label>
          <button className="btn" type="submit" disabled={busy}>Consultar pedido</button>
          {error && !order ? <p className="error">{error}</p> : null}
        </form>
      </section>
      {order ? <OrderStatus order={order} onUpload={upload} error={error} /> : null}
    </main>
  );
}
