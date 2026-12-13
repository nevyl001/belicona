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
  const [error, setError] = useState("");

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    const form = new FormData(event.currentTarget);
    const fee = String(form.get("fee") || "");
    const response = await fetch("/api/admin/coverage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cp: String(form.get("cp") || ""),
        entidad: String(form.get("entidad") || ""),
        municipio: String(form.get("municipio") || ""),
        fee,
        feeCents: fee.trim() === "" ? null : Math.round(Number(fee) * 100),
        status: String(form.get("status") || "pendiente"),
      }),
    });
    const data = await response.json();
    if (response.ok) {
      setMessage("Zona guardada correctamente.");
    } else {
      setError(data.error || "No se pudo guardar la zona.");
    }
    await load();
  }

  return (
    <main className="store-shell">
      <AdminNav />

      <div className="stage-enter" style={{ display: "grid", gap: 22 }}>
        <div>
          <p className="eyebrow">Envíos</p>
          <h1 style={{ margin: "6px 0 0", fontSize: "clamp(1.8rem, 3.8vw, 2.4rem)" }}>
            Cobertura por código postal
          </h1>
          <p className="field-hint" style={{ marginTop: 4 }}>
            La lista comercial comienza vacía. Captura únicamente códigos postales autorizados con ceros iniciales intactos.
          </p>
        </div>

        {message && <div className="status-banner ok" role="status">{message}</div>}
        {error && <div className="status-banner err" role="alert">{error}</div>}

        <form className="card" onSubmit={(event) => void save(event)} style={{ display: "grid", gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Agregar o actualizar zona</h2>
          <div className="checkout-grid-2">
            <label className="field">
              <span className="field-label">Código postal (5 dígitos) *</span>
              <input className="input tnum" name="cp" maxLength={5} required placeholder="02000" />
            </label>
            <label className="field">
              <span className="field-label">Estado *</span>
              <select className="select" name="status" defaultValue="activo">
                <option value="pendiente">Pendiente</option>
                <option value="activo">Activo</option>
                <option value="pausado">Pausado</option>
              </select>
            </label>
          </div>
          <div className="checkout-grid-2">
            <label className="field">
              <span className="field-label">Entidad *</span>
              <input className="input" name="entidad" required placeholder="Ciudad de México" />
            </label>
            <label className="field">
              <span className="field-label">Alcaldía o municipio *</span>
              <input className="input" name="municipio" required placeholder="Azcapotzalco" />
            </label>
          </div>
          <label className="field">
            <span className="field-label">Tarifa en pesos MXN (vacía = pendiente, 0 = envío gratis)</span>
            <input className="input tnum" name="fee" placeholder="85" />
          </label>
          <div>
            <button className="btn btn-primary" type="submit">Guardar zona</button>
          </div>
        </form>

        <div style={{ display: "grid", gap: 12 }}>
          <form
            className="cp-form-row"
            onSubmit={(e) => {
              e.preventDefault();
              void load();
            }}
          >
            <input
              className="input"
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Buscar por CP o municipio"
            />
            <button className="btn btn-secondary" type="submit">Buscar</button>
          </form>

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>CP</th>
                  <th>Zona</th>
                  <th>Tarifa</th>
                  <th>Estado</th>
                  <th>Último cambio</th>
                </tr>
              </thead>
              <tbody>
                {zones.map((zone) => (
                  <tr key={zone.cp}>
                    <td className="tnum"><strong>{zone.cp}</strong></td>
                    <td>{zone.municipio}, {zone.entidad}</td>
                    <td className="tnum">
                      {zone.fee_cents === null ? "Pendiente" : `$${(zone.fee_cents / 100).toFixed(2)}`}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          zone.status === "activo"
                            ? "ok"
                            : zone.status === "pendiente"
                              ? "warn"
                              : "err"
                        }`}
                      >
                        {zone.status}
                      </span>
                    </td>
                    <td className="field-hint">
                      {new Date(zone.updated_at).toLocaleString("es-MX")}
                      {zone.updated_by ? ` · ${zone.updated_by}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
