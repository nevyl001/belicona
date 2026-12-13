"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PasswordField } from "../PasswordField";

function CreatePassword() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") || "";
  const [status, setStatus] = useState("revisando");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    fetch(`/api/admin/token?token=${encodeURIComponent(token)}&purpose=activate`)
      .then((res) => res.json())
      .then((data) => {
        if (data.ok) setStatus("listo");
        else setStatus(data.reason || "invalido");
      });
  }, [token]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/admin/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, purpose: "activate", password, confirm }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "No se pudo guardar.");
      if (data.reason === "vencido") setStatus("vencido");
      return;
    }
    router.push("/admin/panel");
  }

  async function resend() {
    setError("");
    await fetch("/api/admin/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    setNotice("Si el correo está autorizado, enviaremos instrucciones nuevas.");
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
            <p className="eyebrow">Activación de cuenta</p>
            <h1 style={{ margin: "6px 0 0", fontSize: "1.8rem" }}>Crear mi contraseña</h1>
          </div>

          {status === "revisando" && <p className="muted">Validando tu enlace…</p>}

          {status === "vencido" && (
            <div style={{ display: "grid", gap: 12 }}>
              <div className="status-banner warn">El enlace venció. Solicita una nueva invitación.</div>
              <label className="field">
                <span className="field-label">Correo electrónico</span>
                <input
                  className="input"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <button className="btn btn-primary" type="button" onClick={() => void resend()}>
                Reenviar invitación
              </button>
              {notice && <div className="status-banner ok">{notice}</div>}
            </div>
          )}

          {status === "listo" && (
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
          )}

          {status !== "listo" && status !== "vencido" && status !== "revisando" && (
            <div style={{ display: "grid", gap: 12 }}>
              <div className="status-banner err">
                El enlace no es válido o ya fue utilizado. Solicita uno nuevo desde el acceso administrativo.
              </div>
              <Link href="/admin" className="btn btn-secondary">
                Ir a acceso administrativo
              </Link>
            </div>
          )}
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
      <CreatePassword />
    </Suspense>
  );
}
