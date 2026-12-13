"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminNav } from "../AdminNav";

export default function SettingsPage() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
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
    setMessage("");
    setError("");
    const response = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentConfirmedMessage: value }),
    });
    if (response.ok) {
      setMessage("Mensaje guardado correctamente.");
    } else {
      setError("No se pudo guardar el mensaje.");
    }
  }

  return (
    <main className="store-shell">
      <AdminNav />

      <div className="stage-enter" style={{ display: "grid", gap: 18, maxWidth: 680 }}>
        <div>
          <p className="eyebrow">Configuración</p>
          <h1 style={{ margin: "6px 0 0", fontSize: "clamp(1.8rem, 3.8vw, 2.4rem)" }}>
            Ajustes de la tienda
          </h1>
        </div>

        <form className="card" onSubmit={(event) => void save(event)} style={{ display: "grid", gap: 14 }}>
          <label className="field">
            <span className="field-label">
              Mensaje mostrado al confirmar pago (usa <code>{"{folio}"}</code> para insertar el número de orden)
            </span>
            <textarea
              className="textarea"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
          {message && <div className="status-banner ok" role="status">{message}</div>}
          {error && <div className="status-banner err" role="alert">{error}</div>}
          <div>
            <button className="btn btn-primary" type="submit">Guardar cambios</button>
          </div>
        </form>
      </div>
    </main>
  );
}
