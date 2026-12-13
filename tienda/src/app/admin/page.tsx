"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PasswordField } from "./PasswordField";

type AuthMode = "login" | "activate" | "recover";

const VIEW_COPY: Record<
  AuthMode,
  { tab: string; title: string; subtitle: string; submitLabel: string }
> = {
  login: {
    tab: "Iniciar sesión",
    title: "Iniciar sesión",
    subtitle: "Ingresa con tu correo autorizado y contraseña para administrar catálogo, inventario y pedidos.",
    submitLabel: "Entrar al panel",
  },
  activate: {
    tab: "Activar mi acceso",
    title: "Activar mi acceso",
    subtitle: "Si fuiste dado de alta como administrador y aún no tienes contraseña, solicita tu enlace de activación.",
    submitLabel: "Solicitar enlace de activación",
  },
  recover: {
    tab: "Olvidé mi contraseña",
    title: "Olvidé mi contraseña",
    subtitle: "Te enviaremos un enlace temporal para definir una nueva contraseña de acceso.",
    submitLabel: "Enviar enlace de recuperación",
  },
};

export default function AdminLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(false);
  const [previewMailboxEnabled, setPreviewMailboxEnabled] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/session"),
      fetch("/api/preview/status").then((r) => (r.ok ? r.json() : { enabled: false })).catch(() => ({ enabled: false })),
    ]).then(([sessionRes, previewStatus]) => {
      setPreviewMailboxEnabled(Boolean(previewStatus?.enabled));
      if (sessionRes.ok) {
        router.replace("/admin/panel");
      } else {
        setReady(true);
      }
    });
  }, [router]);

  function switchMode(next: AuthMode) {
    setMode(next);
    setMessage("");
    setError("");
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setError("");
    setSubmitting(true);

    try {
      if (mode === "login") {
        const response = await fetch("/api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const data = await response.json();
        if (!response.ok) {
          setError(data.error || "No se pudo iniciar sesión.");
          setSubmitting(false);
          return;
        }
        router.push("/admin/panel");
        return;
      }

      const response = await fetch(
        mode === "activate" ? "/api/admin/activate" : "/api/admin/recover",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        }
      );
      const data = await response.json();
      if (typeof data.previewMailbox === "boolean") {
        setPreviewMailboxEnabled(data.previewMailbox);
      }
      if (!response.ok) {
        setError(data.error || "No se pudo procesar tu solicitud.");
      } else {
        setMessage(
          data.message || "Si el correo está autorizado, enviaremos las instrucciones."
        );
      }
    } catch {
      setError("Ocurrió un error temporal. Intenta nuevamente.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!ready) {
    return (
      <main className="store-shell">
        <div className="admin-auth-shell">
          <div className="card">
            <p className="muted" style={{ margin: 0 }}>Verificando sesión administrativa…</p>
          </div>
        </div>
      </main>
    );
  }

  const copy = VIEW_COPY[mode];

  return (
    <main className="store-shell">
      <div className="admin-auth-shell stage-enter">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <Link href="/" className="store-brand">
            <img src="/brand/logo-belicona.webp" alt="Belicona" className="store-brand-logo" />
            <span className="store-brand-badge">Admin</span>
          </Link>
          <Link href="/" className="btn btn-ghost btn-sm">
            Volver a tienda
          </Link>
        </div>

        <div className="auth-mode-tabs" role="tablist" aria-label="Tipo de acceso administrativo">
          {(["login", "activate", "recover"] as AuthMode[]).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={mode === item}
              className={`auth-mode-tab ${mode === item ? "is-active" : ""}`}
              onClick={() => switchMode(item)}
            >
              {VIEW_COPY[item].tab}
            </button>
          ))}
        </div>

        <section className="card" style={{ display: "grid", gap: 18 }}>
          <div>
            <p className="eyebrow">Acceso administrativo</p>
            <h1 style={{ margin: "6px 0 0", fontSize: "clamp(1.6rem, 3.6vw, 2.1rem)" }}>
              {copy.title}
            </h1>
            <p className="field-hint" style={{ marginTop: 6, lineHeight: 1.5 }}>
              {copy.subtitle}
            </p>
          </div>

          <form onSubmit={(event) => void onSubmit(event)} style={{ display: "grid", gap: 14 }}>
            <label className="field">
              <span className="field-label">Correo electrónico</span>
              <input
                className="input"
                type="email"
                autoComplete="email"
                required
                placeholder="admin@belicona.mx"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>

            {mode === "login" && (
              <PasswordField
                label="Contraseña"
                value={password}
                onChange={setPassword}
                required
                autoComplete="current-password"
              />
            )}

            {error && (
              <div className="status-banner err" role="alert">
                {error}
              </div>
            )}

            {message && (
              <div className="status-banner ok" role="status">
                <div style={{ display: "grid", gap: 10, width: "100%" }}>
                  <span>{message}</span>
                  {previewMailboxEnabled && mode !== "login" && (
                    <div>
                      <Link href="/preview/correo" className="btn btn-secondary btn-sm">
                        Abrir buzón de pruebas →
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            )}

            <button className="btn btn-primary btn-block" type="submit" disabled={submitting}>
              {submitting ? "Procesando…" : copy.submitLabel}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
