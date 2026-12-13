"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

function CreatePassword() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") || "";
  const [status, setStatus] = useState("revisando");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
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
    await fetch("/api/admin/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    setError("Si el correo está autorizado, enviaremos instrucciones.");
  }

  return (
    <main className="wrap">
      <header className="top"><img src="/brand/logo-belicona.webp" alt="Belicona" /></header>
      <section className="hero">
        <h1>Crear mi contraseña</h1>
        {status === "vencido" ? (
          <div className="card" style={{ maxWidth: 460 }}>
            <p>El enlace venció. Solicita uno nuevo.</p>
            <label className="field">
              <span>Correo</span>
              <input value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
            <button className="btn" onClick={() => void resend()}>Reenviar invitación</button>
            {error ? <p>{error}</p> : null}
          </div>
        ) : null}
        {status === "listo" ? (
          <form className="card" onSubmit={(event) => void save(event)} style={{ maxWidth: 460 }}>
            <label className="field">
              <span>Contraseña</span>
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <label className="field">
              <span>Confirmar contraseña</span>
              <input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
            </label>
            <button className="btn" type="submit">Guardar y entrar</button>
            {error ? <p className="error">{error}</p> : null}
          </form>
        ) : null}
        {status !== "listo" && status !== "vencido" && status !== "revisando" ? (
          <p className="error">El enlace no es válido. Solicita una invitación nueva desde el panel.</p>
        ) : null}
      </section>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<main className="wrap"><p>Cargando…</p></main>}>
      <CreatePassword />
    </Suspense>
  );
}
