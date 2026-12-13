"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

type Message = {
  id: string;
  recipient: string;
  subject: string;
  body: string;
  created_at: string;
};

interface ExtractedAction {
  href: string;
  label: string;
}

function extractActions(body: string): ExtractedAction[] {
  const matches = body.match(/https?:\/\/[^\s"'<>]+/g) || [];
  const actions: ExtractedAction[] = [];
  const seen = new Set<string>();

  for (const raw of matches) {
    const clean = raw.replace(/[.,;)]+$/, "");
    if (seen.has(clean)) continue;
    seen.add(clean);

    if (clean.includes("/admin/crear-contrasena")) {
      actions.push({ href: clean, label: "Crear mi contraseña" });
    } else if (clean.includes("/admin/restablecer")) {
      actions.push({ href: clean, label: "Restablecer contraseña" });
    } else if (clean.includes("/pedido/")) {
      actions.push({ href: clean, label: "Abrir estado del pedido" });
    } else {
      actions.push({ href: clean, label: "Abrir enlace" });
    }
  }
  return actions;
}

export default function PreviewMailboxPage() {
  const [token, setToken] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  async function load(event?: FormEvent) {
    event?.preventDefault();
    const response = await fetch(`/api/preview/mailbox?token=${encodeURIComponent(token)}`);
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "No se pudo abrir el buzón.");
      return;
    }
    setError("");
    setMessages(data.messages || []);
    setLoaded(true);
  }

  return (
    <main className="store-shell">
      <div className="track-wrap stage-enter">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <Link href="/" className="store-brand">
            <img src="/brand/logo-belicona.webp" alt="Belicona" className="store-brand-logo" />
            <span className="store-brand-badge">Preview</span>
          </Link>
          <Link href="/admin" className="btn btn-ghost btn-sm">
            Ir a Admin
          </Link>
        </div>

        <div className="track-header">
          <p className="eyebrow">Entorno de pruebas</p>
          <h1 style={{ margin: 0, fontSize: "clamp(1.75rem, 3.8vw, 2.3rem)" }}>
            Buzón de pruebas
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            Aquí aparecen las invitaciones administrativas y los avisos de pedido de esta preview.
          </p>
        </div>

        <form className="card track-form-card" onSubmit={(event) => void load(event)} style={{ display: "grid", gap: 12 }}>
          <label className="field">
            <span className="field-label">Clave del buzón de pruebas</span>
            <input
              className="input"
              type="password"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="Ingresa el token configurado"
            />
          </label>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button className="btn btn-primary" type="submit">Abrir buzón</button>
            <button className="btn btn-secondary" type="button" onClick={() => void load()}>
              Actualizar mensajes
            </button>
          </div>
          {error && <div className="status-banner err" role="alert">{error}</div>}
        </form>

        {loaded && messages.length === 0 && (
          <div className="card">
            <p className="muted" style={{ margin: 0 }}>No hay correos en el buzón todavía.</p>
          </div>
        )}

        <div style={{ display: "grid", gap: 14 }}>
          {messages.map((message) => {
            const actions = extractActions(message.body);
            return (
              <article className="card" key={message.id} style={{ display: "grid", gap: 12 }}>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <strong style={{ fontSize: "1.05rem" }}>{message.subject}</strong>
                  <span className="badge">
                    {message.recipient} · {new Date(message.created_at).toLocaleString("es-MX")}
                  </span>
                </div>

                {actions.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                    {actions.map((action) => (
                      <a key={action.href} href={action.href} className="btn btn-primary btn-sm">
                        {action.label} →
                      </a>
                    ))}
                  </div>
                )}

                <pre
                  style={{
                    margin: 0,
                    padding: 12,
                    borderRadius: 10,
                    border: "1px solid var(--border)",
                    background: "#09090c",
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                    fontSize: "0.86rem",
                    color: "var(--text-soft)",
                  }}
                >
                  {message.body}
                </pre>
              </article>
            );
          })}
        </div>
      </div>
    </main>
  );
}
