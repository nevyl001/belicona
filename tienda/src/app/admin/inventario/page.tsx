"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminNav } from "../AdminNav";

type Row = {
  id: string;
  name: string;
  warehouse: string;
  physical: number;
  reserved: number;
  paid_to_prepare: number;
  available: number;
  version: number;
};

type MovementKind = "entrada" | "merma" | "correccion";

export default function InventoryPage() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Mobile-friendly inline movement panel instead of window.prompt / window.confirm
  const [activeRow, setActiveRow] = useState<Row | null>(null);
  const [kind, setKind] = useState<MovementKind>("entrada");
  const [qtyInput, setQtyInput] = useState("0");
  const [reasonInput, setReasonInput] = useState("entrada");
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    const response = await fetch("/api/admin/inventory");
    if (response.status === 401) {
      router.replace("/admin");
      return;
    }
    const data = await response.json();
    setRows(data.rows || []);
  }

  useEffect(() => {
    void load();
  }, []);

  function openMovement(row: Row, nextKind: MovementKind) {
    setMessage("");
    setError("");
    setActiveRow(row);
    setKind(nextKind);
    setQtyInput(nextKind === "correccion" ? String(row.physical) : "");
    setReasonInput(nextKind);
  }

  async function submitMovement(event: FormEvent) {
    event.preventDefault();
    if (!activeRow) return;
    const quantity = Number(qtyInput);
    if (!Number.isFinite(quantity) || quantity < 0) {
      setError("Ingresa una cantidad numérica válida.");
      return;
    }

    setSubmitting(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          articleId: activeRow.id,
          kind,
          quantity,
          reason: reasonInput.trim() || kind,
          expectedVersion: activeRow.version,
        }),
      });
      const data = await response.json();
      if (response.status === 409 && data.current) {
        setError(
          `El saldo cambió mientras editabas. Físico actual: ${data.current.physical}. Disponible: ${data.current.available}.`
        );
      } else if (response.status === 409 && data.folios) {
        setError(
          `${data.error} Folios: ${(data.folios as string[]).join(", ") || "ninguno"}`
        );
      } else if (!response.ok) {
        setError(data.error || "No se pudo registrar el movimiento.");
      } else {
        setMessage(`Movimiento (${kind}) registrado en ${activeRow.name}.`);
        setActiveRow(null);
      }
      await load();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="store-shell">
      <AdminNav />

      <div className="stage-enter" style={{ display: "grid", gap: 20 }}>
        <div>
          <p className="eyebrow">Almacén origen</p>
          <h1 style={{ margin: "6px 0 0", fontSize: "clamp(1.8rem, 3.8vw, 2.4rem)" }}>
            Inventario · Aldana
          </h1>
          <p className="field-hint" style={{ marginTop: 4 }}>
            Visualiza existencias físicas, comprometidas en reservas, pagadas por preparar y disponibles para venta.
          </p>
        </div>

        {message && <div className="status-banner ok" role="status">{message}</div>}
        {error && <div className="status-banner err" role="alert">{error}</div>}

        <div style={{ display: "grid", gap: 14 }}>
          {rows.map((row) => {
            const isEditing = activeRow?.id === row.id;
            const parsedQty = Number(qtyInput || 0);
            const delta = parsedQty - row.physical;

            return (
              <article key={row.id} className="card" style={{ display: "grid", gap: 14 }}>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <div>
                    <strong style={{ fontSize: "1.12rem" }}>{row.name}</strong>
                    <div className="field-hint">{row.warehouse || "Aldana, Azcapotzalco"}</div>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openMovement(row, "entrada")}
                    >
                      + Entrada
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openMovement(row, "merma")}
                    >
                      − Merma
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => openMovement(row, "correccion")}
                    >
                      Corrección física
                    </button>
                  </div>
                </div>

                <div className="inv-metrics">
                  <div className="inv-metric">
                    <span className="inv-metric-label">Físico</span>
                    <span className="inv-metric-val">{row.physical}</span>
                  </div>
                  <div className="inv-metric">
                    <span className="inv-metric-label">Reservado</span>
                    <span className="inv-metric-val">{row.reserved}</span>
                  </div>
                  <div className="inv-metric">
                    <span className="inv-metric-label">Pagado por preparar</span>
                    <span className="inv-metric-val">{row.paid_to_prepare}</span>
                  </div>
                  <div className="inv-metric" style={{ borderColor: row.available > 0 ? "var(--ok-border)" : "var(--danger-border)" }}>
                    <span className="inv-metric-label">Disponible</span>
                    <span className="inv-metric-val">{row.available}</span>
                  </div>
                </div>

                {isEditing && (
                  <form
                    onSubmit={(e) => void submitMovement(e)}
                    className="card-subtle"
                    style={{ display: "grid", gap: 12 }}
                  >
                    <div style={{ fontWeight: 700 }}>
                      {kind === "entrada" && "Registrar entrada de mercancía"}
                      {kind === "merma" && "Registrar merma"}
                      {kind === "correccion" && "Corrección de conteo físico"}
                    </div>

                    {kind === "correccion" && (
                      <div className="status-banner warn">
                        Físico anterior: <strong>{row.physical}</strong> · Nuevo:{" "}
                        <strong>{Number.isFinite(parsedQty) ? parsedQty : row.physical}</strong> ·
                        Diferencia: <strong>{delta >= 0 ? `+${delta}` : delta}</strong>
                      </div>
                    )}

                    <div className="checkout-grid-2">
                      <label className="field">
                        <span className="field-label">
                          {kind === "correccion" ? "Nuevo conteo físico *" : "Cantidad *"}
                        </span>
                        <input
                          className="input tnum"
                          type="number"
                          min="0"
                          required
                          value={qtyInput}
                          onChange={(e) => setQtyInput(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        <span className="field-label">Motivo *</span>
                        <input
                          className="input"
                          required
                          value={reasonInput}
                          onChange={(e) => setReasonInput(e.target.value)}
                        />
                      </label>
                    </div>

                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                        {submitting ? "Guardando…" : "Confirmar movimiento"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setActiveRow(null)}
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </main>
  );
}
