"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PasswordField } from "./PasswordField";

export default function AdminLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "activate" | "recover">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    fetch("/api/admin/session").then((res) => {
      if (res.ok) router.replace("/admin/panel");
      else setReady(true);
    });
  }, [router]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    if (mode === "login") {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error || "No se pudo iniciar sesión.");
        return;
      }
      router.push("/admin/panel");
      return;
    }
    const response = await fetch(mode === "activate" ? "/api/admin/activate" : "/api/admin/recover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await response.json();
    setMessage(data.message || "Si el correo está autorizado, enviaremos instrucciones.");
  }

  if (!ready) return <main className="wrap"><p>Cargando…</p></main>;

  return (
    <main className="wrap">
      <header className="top">
        <img src="/brand/logo-belicona.webp" alt="Belicona" />
        <Link href="/">Tienda</Link>
      </header>
      <section className="hero">
        <h1>Panel administrativo</h1>
        <form className="card" onSubmit={(event) => void onSubmit(event)} style={{ maxWidth: 460 }}>
          <label className="field">
            <span>Correo</span>
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          {mode === "login" ? (
            <PasswordField
              label="Contraseña"
              value={password}
              onChange={setPassword}
              required
              autoComplete="current-password"
            />
          ) : null}
          <button className="btn" type="submit">
            {mode === "login" ? "Iniciar sesión" : mode === "activate" ? "Activar mi acceso" : "Olvidé mi contraseña"}
          </button>
          <div className="row">
            <button className="btn ghost" type="button" onClick={() => setMode("activate")}>Activar mi acceso</button>
            <button className="btn ghost" type="button" onClick={() => setMode("recover")}>Olvidé mi contraseña</button>
            <button className="btn ghost" type="button" onClick={() => setMode("login")}>Iniciar sesión</button>
          </div>
          {message ? <p className="notice">{message}</p> : null}
          {message && mode !== "login" ? (
            <p className="muted">
              Si el correo está autorizado, el mensaje queda en el buzón de esta preview:{" "}
              <Link href="/preview/correo">/preview/correo</Link>
            </p>
          ) : null}
        </form>
      </section>
    </main>
  );
}
