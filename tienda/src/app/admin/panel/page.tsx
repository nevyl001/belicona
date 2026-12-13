"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminNav } from "../AdminNav";

export default function AdminPanelPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  useEffect(() => {
    fetch("/api/admin/session").then(async (res) => {
      if (!res.ok) router.replace("/admin");
      else setEmail((await res.json()).email);
    });
  }, [router]);
  return (
    <main className="wrap">
      <header className="top">
        <img src="/brand/logo-belicona.webp" alt="Belicona" />
        <span className="muted">{email}</span>
      </header>
      <AdminNav />
      <h1>Tienda oficial</h1>
      <p className="muted">Carga artículos, controla existencias en Aldana y despacha pedidos.</p>
    </main>
  );
}
