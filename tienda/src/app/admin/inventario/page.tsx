"use client";

import { useEffect, useState } from "react";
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

export default function InventoryPage() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState("");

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

  async function move(row: Row, kind: "entrada" | "merma" | "correccion") {
    const quantityRaw = window.prompt(kind === "correccion" ? "Nuevo conteo físico" : "Cantidad", "0");
    if (quantityRaw === null) return;
    const quantity = Number(quantityRaw);
    if (kind === "correccion") {
      const ok = window.confirm(`Cantidad anterior: ${row.physical}\nNueva: ${quantity}\nDiferencia: ${quantity - row.physical}`);
      if (!ok) return;
    }
    const reason = window.prompt("Motivo", kind) || kind;
    const response = await fetch("/api/admin/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ articleId: row.id, kind, quantity, reason, expectedVersion: row.version }),
    });
    const data = await response.json();
    if (response.status === 409 && data.current) {
      setMessage(`El saldo cambió. Físico actual: ${data.current.physical}. Disponible: ${data.current.available}.`);
    } else if (response.status === 409 && data.folios) {
      setMessage(`${data.error} Folios: ${(data.folios as string[]).join(", ") || "ninguno"}`);
    } else {
      setMessage(response.ok ? "Movimiento registrado." : data.error);
    }
    await load();
  }

  return (
    <main className="wrap">
      <header className="top"><img src="/brand/logo-belicona.webp" alt="Belicona" /></header>
      <AdminNav />
      <h1>Inventario · Aldana</h1>
      {message ? <p className="notice">{message}</p> : null}
      <table className="table">
        <thead>
          <tr>
            <th>Artículo</th>
            <th>Físico</th>
            <th>Reservado</th>
            <th>Pagado por preparar</th>
            <th>Disponible</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.name}</td>
              <td>{row.physical}</td>
              <td>{row.reserved}</td>
              <td>{row.paid_to_prepare}</td>
              <td>{row.available}</td>
              <td className="row">
                <button className="btn secondary" onClick={() => void move(row, "entrada")}>Entrada</button>
                <button className="btn secondary" onClick={() => void move(row, "merma")}>Merma</button>
                <button className="btn secondary" onClick={() => void move(row, "correccion")}>Corrección</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
