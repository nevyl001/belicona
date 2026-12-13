"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminNav } from "../AdminNav";

type Zone = {
  cp: string;
  entidad: string;
  municipio: string;
  fee_cents: number | null;
  status: string;
  updated_at: string;
  updated_by: string | null;
};

export default function CoveragePage() {
  const router = useRouter();
  const [zones, setZones] = useState<Zone[]>([]);
  const [q, setQ] = useState("");
  const [message, setMessage] = useState("");

  async function load(search = q) {
    const response = await fetch(`/api/admin/coverage?q=${encodeURIComponent(search)}`);
    if (response.status === 401) {
      router.replace("/admin");
      return;
    }
    const data = await response.json();
    setZones(data.zones || []);
  }

  useEffect(() => {
    void load("");
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const fee = String(form.get("fee") || "");
    const response = await fetch("/api/admin/coverage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cp: String(form.get("cp") || ""),
        entidad: String(form.get("entidad") || ""),
        municipio: String(form.get("municipio") || ""),
        fee: fee,
        feeCents: fee.trim() === "" ? null : Math.round(Number(fee) * 100),
        status: String(form.get("status") || "pendiente"),
      }),
    });
    const data = await response.json();
    setMessage(response.ok ? "Zona guardada." : data.error);
    await load();
  }

  return (
    <main className="wrap">
      <header className="top"><img src="/brand/logo-belicona.webp" alt="Belicona" /></header>
      <AdminNav />
      <h1>Cobertura</h1>
      <p className="muted">La lista comercial empieza vacía. Captura solo zonas aprobadas.</p>
      {message ? <p className="notice">{message}</p> : null}
      <form className="card" onSubmit={(event) => void save(event)}>
        <label className="field"><span>Código postal</span><input name="cp" maxLength={5} required /></label>
        <label className="field"><span>Entidad</span><input name="entidad" required /></label>
        <label className="field"><span>Alcaldía o municipio</span><input name="municipio" required /></label>
        <label className="field"><span>Tarifa en pesos (vacía = pendiente, 0 = envío gratis)</span><input name="fee" /></label>
        <label className="field">
          <span>Estado</span>
          <select name="status" defaultValue="pendiente">
            <option value="pendiente">Pendiente</option>
            <option value="activo">Activo</option>
            <option value="pausado">Pausado</option>
          </select>
        </label>
        <button className="btn" type="submit">Guardar zona</button>
      </form>
      <div className="row" style={{ margin: "16px 0" }}>
        <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Buscar CP o municipio" />
        <button className="btn secondary" onClick={() => void load()}>Buscar</button>
      </div>
      <table className="table">
        <thead><tr><th>CP</th><th>Zona</th><th>Tarifa</th><th>Estado</th><th>Último cambio</th></tr></thead>
        <tbody>
          {zones.map((zone) => (
            <tr key={zone.cp}>
              <td>{zone.cp}</td>
              <td>{zone.municipio}, {zone.entidad}</td>
              <td>{zone.fee_cents === null ? "Pendiente" : (zone.fee_cents / 100).toFixed(2)}</td>
              <td>{zone.status}</td>
              <td>{new Date(zone.updated_at).toLocaleString("es-MX")} · {zone.updated_by || ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
