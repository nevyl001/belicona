"use client";

import { FormEvent, useState } from "react";

type Message = {
  id: string;
  recipient: string;
  subject: string;
  body: string;
  created_at: string;
};

export default function PreviewMailboxPage() {
  const [token, setToken] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState("");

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
  }

  return (
    <main className="wrap">
      <header className="top">
        <img src="/brand/logo-belicona.webp" alt="Belicona" />
      </header>
      <section className="hero">
        <h1>Buzón de pruebas</h1>
        <p className="muted">Aquí llegan las invitaciones y los avisos de pedido de esta preview.</p>
        <form className="card" onSubmit={(event) => void load(event)}>
          <label className="field">
            <span>Clave del buzón</span>
            <input value={token} onChange={(event) => setToken(event.target.value)} />
          </label>
          <button className="btn" type="submit">Abrir buzón</button>
          <button className="btn secondary" type="button" onClick={() => void load()}>Actualizar</button>
          {error ? <p className="error">{error}</p> : null}
        </form>
        <div className="stack" style={{ marginTop: 16 }}>
          {messages.map((message) => (
            <article className="card" key={message.id}>
              <strong>{message.subject}</strong>
              <span className="badge">{message.recipient} · {new Date(message.created_at).toLocaleString("es-MX")}</span>
              <pre style={{ whiteSpace: "pre-wrap", font: "inherit" }}>{message.body}</pre>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
