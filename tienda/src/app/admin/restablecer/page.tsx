"use client";

import { FormEvent, Suspense, useState } from "react";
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
    <main className="wrap">
      <header className="top"><img src="/brand/logo-belicona.webp" alt="Belicona" /></header>
      <section className="hero">
        <h1>Restablecer contraseña</h1>
        <form className="card" onSubmit={(event) => void save(event)} style={{ maxWidth: 460 }}>
          <PasswordField label="Contraseña nueva" value={password} onChange={setPassword} autoComplete="new-password" />
          <PasswordField label="Confirmar contraseña" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          <button className="btn" type="submit">Guardar y entrar</button>
          {error ? <p className="error">{error}</p> : null}
        </form>
      </section>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<main className="wrap"><p>Cargando…</p></main>}>
      <ResetPassword />
    </Suspense>
  );
}
