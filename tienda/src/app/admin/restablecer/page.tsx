"use client";

import { FormEvent, Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PasswordField } from "../PasswordField";

function ResetPassword() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/admin/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, purpose: "recover", password, confirm }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "No se pudo guardar.");
      return;
    }
    router.push("/admin/panel");
  }

  return (
    <main className="store-shell">
      <div className="admin-auth-shell stage-enter">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Link href="/admin" className="store-brand">
            <img src="/brand/logo-belicona.webp" alt="Belicona" className="store-brand-logo" />
            <span className="store-brand-badge">Admin</span>
          </Link>
        </div>

        <section className="card" style={{ display: "grid", gap: 16 }}>
          <div>
            <p className="eyebrow">Recuperación de acceso</p>
            <h1 style={{ margin: "6px 0 0", fontSize: "1.8rem" }}>Restablecer contraseña</h1>
          </div>

          <form onSubmit={(event) => void save(event)} style={{ display: "grid", gap: 14 }}>
            <PasswordField
              label="Contraseña nueva"
              value={password}
              onChange={setPassword}
              required
              autoComplete="new-password"
            />
            <PasswordField
              label="Confirmar contraseña"
              value={confirm}
              onChange={setConfirm}
              required
              autoComplete="new-password"
            />
            {error && <div className="status-banner err">{error}</div>}
            <button className="btn btn-primary btn-block" type="submit">
              Guardar contraseña y entrar
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <main className="store-shell">
          <div className="admin-auth-shell">
            <div className="card"><p className="muted">Cargando…</p></div>
          </div>
        </main>
      }
    >
      <ResetPassword />
    </Suspense>
  );
}
