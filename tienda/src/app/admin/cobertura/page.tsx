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

const emptyForm = {
  cp: "",
  entidad: "",
  municipio: "",
  status: "pendiente",
  feeMode: "",
  fee: "",
};

export default function CoveragePage() {
  const router = useRouter();
  const [zones, setZones] = useState<Zone[]>([]);
  const [q, setQ] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState(emptyForm);

  async function load(search = q) {
    const response = await fetch(`/api/admin/coverage?q=${encodeURIComponent(search)}`, { cache: "no-store" });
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

  function editZone(zone: Zone) {
    setMessage("");
    setError("");
    setForm({
      cp: String(zone.cp),
      entidad: zone.entidad,
      municipio: zone.municipio,
      status: zone.status === "activo" && zone.fee_cents === null ? "activo" : zone.status,
      feeMode: zone.fee_cents === null ? "" : zone.fee_cents === 0 ? "gratis" : "cobrar",
      fee: zone.fee_cents && zone.fee_cents > 0 ? (zone.fee_cents / 100).toFixed(2) : "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function validateForm(): string | null {
    if (!/^[0-9]{5}$/.test(form.cp.trim())) return "El código postal debe tener 5 dígitos.";
    if (!form.entidad.trim() || !form.municipio.trim()) return "Captura entidad y alcaldía o municipio.";
    if (form.status === "activo") {
      if (form.feeMode !== "cobrar" && form.feeMode !== "gratis") {
        return "Para activar la zona elige Cobrar envío o Envío gratis.";
      }
      if (form.feeMode === "cobrar") {
        if (form.fee.trim() === "") return "Indica el importe de envío. Un campo vacío no se guarda como cero.";
        const amount = Number(form.fee);
        if (!Number.isFinite(amount) || amount <= 0) {
          return "El importe de envío debe ser mayor a cero. Para envío gratis elige Envío gratis.";
        }
      }
    }
    if (form.status !== "activo" && form.feeMode === "cobrar" && form.fee.trim() === "") {
      return "Indica el importe de envío. Un campo vacío no se guarda como cero.";
    }
    return null;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    const invalid = validateForm();
    if (invalid) {
      setError(invalid);
      return;
    }

    const feeMode = form.status === "activo" || form.feeMode ? form.feeMode : "";
    const fee =
      feeMode === "gratis"
        ? "0"
        : feeMode === "cobrar"
          ? form.fee.trim()
          : form.fee.trim();

    const response = await fetch("/api/admin/coverage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({
        cp: form.cp.trim(),
        entidad: form.entidad.trim(),
        municipio: form.municipio.trim(),
        feeMode: feeMode || undefined,
        fee: feeMode === "gratis" ? "0" : fee,
        feeCents:
          feeMode === "gratis"
            ? 0
            : fee.trim() === ""
              ? null
              : Math.round(Number(fee) * 100),
        status: form.status,
      }),
    });
    const data = await response.json();
    if (response.ok) {
      setMessage("Zona guardada correctamente.");
      setForm(emptyForm);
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
              <input
                className="input tnum"
                name="cp"
                maxLength={5}
                required
                placeholder="02000"
                value={form.cp}
                onChange={(event) => setForm((prev) => ({ ...prev, cp: event.target.value.replace(/\D/g, "").slice(0, 5) }))}
              />
            </label>
            <label className="field">
              <span className="field-label">Estado *</span>
              <select
                className="select"
                name="status"
                value={form.status}
                onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
              >
                <option value="pendiente">Pendiente</option>
                <option value="activo">Activo</option>
                <option value="pausado">Pausado</option>
              </select>
            </label>
          </div>
          <div className="checkout-grid-2">
            <label className="field">
              <span className="field-label">Entidad *</span>
              <input
                className="input"
                name="entidad"
                required
                placeholder="Ciudad de México"
                value={form.entidad}
                onChange={(event) => setForm((prev) => ({ ...prev, entidad: event.target.value }))}
              />
            </label>
            <label className="field">
              <span className="field-label">Alcaldía o municipio *</span>
              <input
                className="input"
                name="municipio"
                required
                placeholder="Azcapotzalco"
                value={form.municipio}
                onChange={(event) => setForm((prev) => ({ ...prev, municipio: event.target.value }))}
              />
            </label>
          </div>
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="field-label">Tarifa de envío</legend>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="radio"
                name="feeMode"
                checked={form.feeMode === "cobrar"}
                onChange={() => setForm((prev) => ({ ...prev, feeMode: "cobrar" }))}
              />
              Cobrar envío
            </label>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="radio"
                name="feeMode"
                checked={form.feeMode === "gratis"}
                onChange={() => setForm((prev) => ({ ...prev, feeMode: "gratis", fee: "" }))}
              />
              Envío gratis
            </label>
            {form.status !== "activo" ? (
              <p className="field-hint">Sin tarifa, la zona se guarda como pendiente hasta definir el cobro.</p>
            ) : (
              <p className="field-hint">Para activar, elige Cobrar envío con un importe o Envío gratis.</p>
            )}
          </fieldset>
          {form.feeMode === "cobrar" ? (
            <label className="field">
              <span className="field-label">Importe en pesos MXN</span>
              <input
                className="input tnum"
                name="fee"
                inputMode="decimal"
                placeholder="85"
                value={form.fee}
                onChange={(event) => setForm((prev) => ({ ...prev, fee: event.target.value }))}
              />
            </label>
          ) : null}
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
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {zones.map((zone) => {
                  const missingFee = zone.status === "activo" && zone.fee_cents === null;
                  return (
                    <tr key={zone.cp}>
                      <td className="tnum"><strong>{String(zone.cp)}</strong></td>
                      <td>{zone.municipio}, {zone.entidad}</td>
                      <td className="tnum">
                        {missingFee
                          ? "Falta definir tarifa"
                          : zone.fee_cents === null
                            ? "Pendiente"
                            : zone.fee_cents === 0
                              ? "Envío gratis · $0.00"
                              : `$${(zone.fee_cents / 100).toFixed(2)}`}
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
                      <td>
                        <button className="btn btn-secondary btn-sm" type="button" onClick={() => editZone(zone)}>
                          {missingFee ? "Editar tarifa" : "Editar"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
