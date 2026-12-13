"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminNav } from "../AdminNav";

export default function SettingsPage() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [value, setValue] = useState("");

  useEffect(() => {
    fetch("/api/admin/settings").then(async (response) => {
      if (response.status === 401) {
        router.replace("/admin");
        return;
      }
      const data = await response.json();
      setValue(data.paymentConfirmedMessage || "");
    });
  }, [router]);

  async function save(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentConfirmedMessage: value }),
    });
    setMessage(response.ok ? "Mensaje guardado." : "No se pudo guardar.");
  }

  return (
    <main className="wrap">
      <header className="top"><img src="/brand/logo-belicona.webp" alt="Belicona" /></header>
      <AdminNav />
      <h1>Ajustes</h1>
      <form className="card" onSubmit={(event) => void save(event)}>
        <label className="field">
          <span>Mensaje al confirmar el pago. Usa {"{folio}"} para el folio.</span>
          <textarea value={value} onChange={(event) => setValue(event.target.value)} />
        </label>
        <button className="btn" type="submit">Guardar</button>
        {message ? <p>{message}</p> : null}
      </form>
    </main>
  );
}
