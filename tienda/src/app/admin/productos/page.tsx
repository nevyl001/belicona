"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminNav } from "../AdminNav";

type Article = { id: string; name: string; description: string; status: string; unit_kind: string; photo_path: string | null };
type Presentation = { id: string; article_id: string | null; sku: string; name: string; price_cents: number; status: string };

export default function ProductsPage() {
  const router = useRouter();
  const [articles, setArticles] = useState<Article[]>([]);
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [message, setMessage] = useState("");
  const [packArticle, setPackArticle] = useState("");

  async function load() {
    const response = await fetch("/api/admin/products");
    if (response.status === 401) {
      router.replace("/admin");
      return;
    }
    const data = await response.json();
    setArticles(data.articles || []);
    setPresentations(data.presentations || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function createArticle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/admin/products", { method: "POST", body: form });
    const data = await response.json();
    setMessage(response.ok ? "Artículo creado en borrador." : data.error);
    event.currentTarget.reset();
    await load();
  }

  async function setStatus(id: string, status: string) {
    await fetch(`/api/admin/products/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await load();
  }

  async function uploadPhoto(id: string, file: File) {
    const form = new FormData();
    form.set("photo", file);
    await fetch(`/api/admin/products/${id}`, { method: "PATCH", body: form });
    await load();
  }

  async function createPack(size: number) {
    const article = articles.find((item) => item.id === packArticle);
    if (!article) return;
    const price = window.prompt(`Precio en pesos del paquete de ${size}`, "0");
    if (price === null) return;
    const response = await fetch("/api/admin/presentations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        articleId: article.id,
        sku: `${article.name.slice(0, 8).toUpperCase().replace(/\s+/g, "")}-${size}-${Date.now().toString().slice(-4)}`,
        name: `${article.name} · ${size} ${article.unit_kind === "pieza" ? "piezas" : "latas"}`,
        priceCents: Math.round(Number(price) * 100),
        components: [{ articleId: article.id, quantity: size }],
      }),
    });
    const data = await response.json();
    setMessage(response.ok ? "Presentación creada en borrador. Actívala para publicarla." : data.error);
    await load();
  }

  async function createPiece() {
    const article = articles.find((item) => item.id === packArticle);
    if (!article) return;
    const price = window.prompt("Precio en pesos por pieza", "0");
    if (price === null) return;
    const response = await fetch("/api/admin/presentations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        articleId: article.id,
        sku: `${article.name.slice(0, 8).toUpperCase().replace(/\s+/g, "")}-PZA-${Date.now().toString().slice(-4)}`,
        name: `${article.name} · pieza`,
        priceCents: Math.round(Number(price) * 100),
        components: [{ articleId: article.id, quantity: 1 }],
      }),
    });
    const data = await response.json();
    setMessage(response.ok ? "Presentación por pieza creada." : data.error);
    await load();
  }

  async function createMixed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const components = String(form.get("components") || "")
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [articleId, quantity] = part.split(":");
        return { articleId, quantity: Number(quantity) };
      });
    const response = await fetch("/api/admin/presentations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        articleId: packArticle || null,
        sku: String(form.get("sku") || ""),
        name: String(form.get("name") || ""),
        priceCents: Math.round(Number(form.get("price") || 0) * 100),
        components,
      }),
    });
    const data = await response.json();
    setMessage(response.ok ? "Paquete mixto creado." : data.error);
    await load();
  }

  async function updatePresentation(id: string, patch: Record<string, unknown>) {
    await fetch("/api/admin/presentations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    await load();
  }

  return (
    <main className="wrap">
      <header className="top"><img src="/brand/logo-belicona.webp" alt="Belicona" /></header>
      <AdminNav />
      <h1>Productos</h1>
      {message ? <p className="notice">{message}</p> : null}
      <form className="card" onSubmit={(event) => void createArticle(event)}>
        <h2>Nuevo artículo</h2>
        <label className="field"><span>Nombre</span><input name="name" required /></label>
        <label className="field"><span>Descripción</span><textarea name="description" /></label>
        <label className="field">
          <span>Unidad de inventario</span>
          <select name="unitKind" defaultValue="lata">
            <option value="lata">Lata de un sabor</option>
            <option value="pieza">Pieza</option>
          </select>
        </label>
        <label className="field"><span>Foto principal</span><input name="photo" type="file" accept="image/jpeg,image/png,image/webp" /></label>
        <button className="btn" type="submit">Crear borrador</button>
      </form>

      <section className="stack" style={{ marginTop: 20 }}>
        {articles.map((article) => (
          <article className="card" key={article.id}>
            <strong>{article.name}</strong>
            <span className="badge">{article.status} · {article.unit_kind}</span>
            <p className="muted">{article.description}</p>
            <div className="row">
              <button className="btn secondary" onClick={() => void setStatus(article.id, "published")}>Publicar</button>
              <button className="btn secondary" onClick={() => void setStatus(article.id, "paused")}>Pausar</button>
              <button className="btn secondary" onClick={() => void setStatus(article.id, "archived")}>Archivar</button>
              <label className="btn secondary">
                Foto
                <input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadPhoto(article.id, file);
                }} />
              </label>
            </div>
          </article>
        ))}
      </section>

      <section className="card" style={{ marginTop: 20 }}>
        <h2>Presentaciones</h2>
        <label className="field">
          <span>Artículo</span>
          <select value={packArticle} onChange={(event) => setPackArticle(event.target.value)}>
            <option value="">Selecciona</option>
            {articles.map((article) => <option key={article.id} value={article.id}>{article.name}</option>)}
          </select>
        </label>
        <div className="row">
          <button className="btn secondary" onClick={() => void createPack(6)}>Paquete de 6</button>
          <button className="btn secondary" onClick={() => void createPack(12)}>Paquete de 12</button>
          <button className="btn secondary" onClick={() => void createPack(24)}>Paquete de 24</button>
          <button className="btn secondary" onClick={() => void createPiece()}>Venta por pieza</button>
        </div>
        <form onSubmit={(event) => void createMixed(event)} style={{ marginTop: 12 }}>
          <p className="muted">Paquete mixto: artículoId:cantidad separados por coma.</p>
          <label className="field"><span>SKU</span><input name="sku" required /></label>
          <label className="field"><span>Nombre</span><input name="name" required /></label>
          <label className="field"><span>Precio en pesos</span><input name="price" required /></label>
          <label className="field"><span>Composición</span><input name="components" placeholder="uuid:2, uuid:4" required /></label>
          <button className="btn" type="submit">Crear mixto</button>
        </form>
        <table className="table">
          <thead><tr><th>SKU</th><th>Nombre</th><th>Precio</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {presentations.map((item) => (
              <tr key={item.id}>
                <td>{item.sku}</td>
                <td>{item.name}</td>
                <td>{(item.price_cents / 100).toFixed(2)}</td>
                <td>{item.status}</td>
                <td className="row">
                  <button className="btn secondary" onClick={() => void updatePresentation(item.id, { status: "active" })}>Activar</button>
                  <button className="btn secondary" onClick={() => void updatePresentation(item.id, { status: "paused" })}>Pausar</button>
                  <button className="btn secondary" onClick={() => {
                    const price = window.prompt("Nuevo precio en pesos", String(item.price_cents / 100));
                    if (price !== null) void updatePresentation(item.id, { priceCents: Math.round(Number(price) * 100) });
                  }}>Precio</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
