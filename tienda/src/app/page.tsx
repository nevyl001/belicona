"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Presentation = {
  id: string;
  name: string;
  priceCents: number;
  available: number;
  soldOut: boolean;
};

type Article = {
  id: string;
  name: string;
  description: string;
  photoUrl: string | null;
  presentations: Presentation[];
};

function money(cents: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(cents / 100);
}

export default function CatalogPage() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/catalog")
      .then((res) => res.json())
      .then((data) => {
        setArticles(data.articles || []);
        const initial: Record<string, string> = {};
        for (const article of data.articles || []) {
          if (article.presentations[0]) initial[article.id] = article.presentations[0].id;
        }
        setSelected(initial);
      })
      .catch(() => setMessage("No pudimos cargar el catálogo."));
  }, []);

  function add(article: Article) {
    const presentation = article.presentations.find((item) => item.id === selected[article.id]);
    if (!presentation || presentation.soldOut) return;
    const cart = JSON.parse(localStorage.getItem("belicona_cart_v1") || "[]") as Array<{
      presentationId: string;
      quantity: number;
      name: string;
      presentationName: string;
      priceCents: number;
      photoUrl: string | null;
    }>;
    const existing = cart.find((line) => line.presentationId === presentation.id);
    if (existing) existing.quantity += 1;
    else {
      cart.push({
        presentationId: presentation.id,
        quantity: 1,
        name: article.name,
        presentationName: presentation.name,
        priceCents: presentation.priceCents,
        photoUrl: article.photoUrl,
      });
    }
    localStorage.setItem("belicona_cart_v1", JSON.stringify(cart));
    setMessage(`${article.name} se agregó al carrito.`);
  }

  return (
    <main className="wrap">
      <header className="top">
        <img src="/brand/logo-belicona.webp" alt="Belicona" />
        <nav>
          <Link href="/carrito">Carrito</Link>
          <Link href="/seguir">Seguir mi pedido</Link>
          <a href={process.env.NEXT_PUBLIC_DIRECTORY_URL || "https://www.belicona.mx/shop"}>Puntos de venta</a>
        </nav>
      </header>
      <section className="hero">
        <p className="badge">Tienda oficial · Envío desde Aldana, Azcapotzalco</p>
        <h1>Belicona</h1>
        <p className="muted">Elige presentación, revisa disponibilidad y compra como invitado.</p>
        {message ? <p className="notice">{message}</p> : null}
      </section>
      <section className="grid">
        {articles.length === 0 ? <p className="muted">Todavía no hay artículos publicados.</p> : null}
        {articles.map((article) => {
          const presentation = article.presentations.find((item) => item.id === selected[article.id]) || article.presentations[0];
          return (
            <article className="card" key={article.id}>
              {article.photoUrl ? <img src={article.photoUrl} alt={article.name} /> : <div className="photo" />}
              <h2>{article.name}</h2>
              <p className="muted">{article.description}</p>
              <label className="field">
                <span>Presentación</span>
                <select
                  value={presentation?.id || ""}
                  onChange={(event) => setSelected((prev) => ({ ...prev, [article.id]: event.target.value }))}
                >
                  {article.presentations.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {money(item.priceCents)} {item.soldOut ? "· Agotada" : `· ${item.available} disponibles`}
                    </option>
                  ))}
                </select>
              </label>
              {presentation ? (
                <>
                  <div className="price">{money(presentation.priceCents)}</div>
                  <p className="badge">
                    {presentation.soldOut ? "Agotada" : `${presentation.available} disponibles para comprar`}
                  </p>
                  <button className="btn" disabled={presentation.soldOut} onClick={() => add(article)}>
                    {presentation.soldOut ? "Agotada" : "Agregar al carrito"}
                  </button>
                </>
              ) : null}
            </article>
          );
        })}
      </section>
      <footer className="footer">Evita el exceso. Consumo responsable de alcohol. +18.</footer>
    </main>
  );
}
