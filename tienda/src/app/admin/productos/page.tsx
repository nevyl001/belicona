"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { adminPhotoSrc } from "@/lib/productMedia";
import { AdminNav } from "../AdminNav";

type Article = {
  id: string;
  name: string;
  description: string;
  status: string;
  unit_kind: string;
  photo_path: string | null;
};

type Presentation = {
  id: string;
  article_id: string | null;
  sku: string;
  name: string;
  price_cents: number;
  status: string;
};

function statusBadgeTone(status: string): string {
  if (status === "published" || status === "active") return "ok";
  if (status === "paused") return "warn";
  if (status === "archived") return "err";
  return "";
}

export default function ProductsPage() {
  const router = useRouter();
  const [articles, setArticles] = useState<Article[]>([]);
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [uploadingId, setUploadingId] = useState("");

  // Inline quick presentation creator (replaces window.prompt for mobile ergonomics)
  const [packArticle, setPackArticle] = useState("");
  const [packKind, setPackKind] = useState<"6" | "12" | "24" | "pieza" | null>(null);
  const [packPrice, setPackPrice] = useState("");

  // Inline price editor per presentation row
  const [editingPriceId, setEditingPriceId] = useState("");
  const [editingPriceVal, setEditingPriceVal] = useState("");

  async function load() {
    const response = await fetch("/api/admin/products");
    if (response.status === 401) {
      router.replace("/admin");
      return;
    }
    const data = await response.json();
    const arts: Article[] = data.articles || [];
    setArticles(arts);
    setPresentations(data.presentations || []);
    if (!packArticle && arts.length > 0) {
      setPackArticle(arts[0].id);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createArticle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const response = await fetch("/api/admin/products", { method: "POST", body: form });
    const data = await response.json();
    if (response.ok) {
      setMessage("Artículo creado en borrador.");
      formEl.reset();
    } else {
      setError(data.error || "No se pudo crear el artículo.");
    }
    await load();
  }

  async function setStatus(id: string, status: string) {
    setMessage("");
    setError("");
    const response = await fetch(`/api/admin/products/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) {
      const data = await response.json();
      setError(data.error || "No se pudo actualizar el estado.");
    } else {
      setMessage("Estado del artículo actualizado.");
    }
    await load();
  }

  async function uploadPhoto(id: string, file: File) {
    setMessage("");
    setError("");
    setUploadingId(id);
    const form = new FormData();
    form.set("photo", file);
    const response = await fetch(`/api/admin/products/${id}`, { method: "PATCH", body: form });
    setUploadingId("");
    if (response.ok) {
      setMessage("Fotografía actualizada correctamente.");
    } else {
      const data = await response.json().catch(() => ({}));
      setError(data.error || "No se pudo subir la fotografía.");
    }
    await load();
  }

  async function submitQuickPresentation(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setError("");
    const article = articles.find((item) => item.id === packArticle);
    if (!article || !packKind) return;

    const priceNum = Number(packPrice);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setError("Ingresa un precio válido en pesos.");
      return;
    }

    const isPiece = packKind === "pieza";
    const size = isPiece ? 1 : Number(packKind);
    const skuSuffix = isPiece ? "PZA" : String(size);
    const name = isPiece
      ? `${article.name} · pieza`
      : `${article.name} · ${size} ${article.unit_kind === "pieza" ? "piezas" : "latas"}`;

    const response = await fetch("/api/admin/presentations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        articleId: article.id,
        sku: `${article.name.slice(0, 8).toUpperCase().replace(/\s+/g, "")}-${skuSuffix}-${Date.now().toString().slice(-4)}`,
        name,
        priceCents: Math.round(priceNum * 100),
        components: [{ articleId: article.id, quantity: size }],
      }),
    });
    const data = await response.json();
    if (response.ok) {
      setMessage(
        isPiece
          ? "Presentación por pieza creada en borrador. Actívala en la tabla para publicarla."
          : "Presentación creada en borrador. Actívala en la tabla para publicarla."
      );
      setPackKind(null);
      setPackPrice("");
    } else {
      setError(data.error || "No se pudo crear la presentación.");
    }
    await load();
  }

  async function createMixed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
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
    if (response.ok) {
      setMessage("Paquete mixto creado en borrador.");
      formEl.reset();
    } else {
      setError(data.error || "No se pudo crear el paquete mixto.");
    }
    await load();
  }

  async function updatePresentation(id: string, patch: Record<string, unknown>) {
    setMessage("");
    setError("");
    const response = await fetch("/api/admin/presentations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setError(data.error || "No se pudo actualizar la presentación.");
    } else {
      setMessage("Presentación actualizada.");
    }
    await load();
  }

  return (
    <main className="store-shell">
      <AdminNav />

      <div className="stage-enter" style={{ display: "grid", gap: 22 }}>
        <div>
          <p className="eyebrow">Catálogo</p>
          <h1 style={{ margin: "6px 0 0", fontSize: "clamp(1.8rem, 3.8vw, 2.4rem)" }}>
            Productos y presentaciones
          </h1>
        </div>

        {message && <div className="status-banner ok" role="status">{message}</div>}
        {error && <div className="status-banner err" role="alert">{error}</div>}

        {/* Articles list with thumbnail + mobile-friendly photo upload */}
        <section style={{ display: "grid", gap: 14 }} aria-label="Artículos registrados">
          <h2 style={{ margin: 0, fontSize: "1.25rem" }}>Artículos ({articles.length})</h2>
          {articles.map((article) => (
            <article
              className="card"
              key={article.id}
              style={{ display: "grid", gap: 14 }}
            >
              <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
                <img
                  src={adminPhotoSrc(article.photo_path)}
                  alt={article.name}
                  className="admin-thumb"
                />
                <div style={{ minWidth: 0, flex: 1, display: "grid", gap: 6 }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                    <strong style={{ fontSize: "1.08rem" }}>{article.name}</strong>
                    <span className={`badge ${statusBadgeTone(article.status)}`}>
                      {article.status}
                    </span>
                    <span className="badge">{article.unit_kind}</span>
                  </div>
                  {article.description && (
                    <p className="field-hint" style={{ margin: 0, lineHeight: 1.45 }}>
                      {article.description}
                    </p>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void setStatus(article.id, "published")}
                >
                  Publicar
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void setStatus(article.id, "paused")}
                >
                  Pausar
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void setStatus(article.id, "archived")}
                >
                  Archivar
                </button>
                <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
                  {uploadingId === article.id ? "Subiendo foto…" : "Subir / cambiar foto"}
                  <input
                    hidden
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void uploadPhoto(article.id, file);
                    }}
                  />
                </label>
              </div>
            </article>
          ))}
        </section>

        {/* Presentations manager */}
        <section className="card" style={{ display: "grid", gap: 16 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.25rem" }}>Presentaciones y precios</h2>
            <p className="field-hint" style={{ marginTop: 4 }}>
              Crea paquetes de 6, 12, 24 latas o venta por pieza para un artículo, o edita precios publicados.
            </p>
          </div>

          <label className="field">
            <span className="field-label">Artículo base</span>
            <select
              className="select"
              value={packArticle}
              onChange={(event) => setPackArticle(event.target.value)}
            >
              <option value="">Selecciona un artículo</option>
              {articles.map((article) => (
                <option key={article.id} value={article.id}>
                  {article.name}
                </option>
              ))}
            </select>
          </label>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {(["6", "12", "24", "pieza"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                className={`btn btn-sm ${packKind === kind ? "btn-primary" : "btn-secondary"}`}
                disabled={!packArticle}
                onClick={() => {
                  setPackKind(kind);
                  setPackPrice("");
                }}
              >
                {kind === "pieza" ? "+ Venta por pieza" : `+ Paquete de ${kind}`}
              </button>
            ))}
          </div>

          {packKind && (
            <form
              onSubmit={(e) => void submitQuickPresentation(e)}
              className="card-subtle"
              style={{ display: "grid", gap: 12 }}
            >
              <div style={{ fontWeight: 700 }}>
                {packKind === "pieza"
                  ? "Nueva presentación por pieza"
                  : `Nuevo paquete de ${packKind} unidades`}
              </div>
              <label className="field">
                <span className="field-label">Precio en pesos MXN *</span>
                <input
                  className="input tnum"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={packPrice}
                  onChange={(e) => setPackPrice(e.target.value)}
                  placeholder="Ej. 180.00"
                />
              </label>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button type="submit" className="btn btn-primary btn-sm">
                  Guardar presentación
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPackKind(null)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Presentación</th>
                  <th>Precio</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {presentations.map((item) => (
                  <tr key={item.id}>
                    <td className="tnum">{item.sku}</td>
                    <td>{item.name}</td>
                    <td className="tnum">
                      {editingPriceId === item.id ? (
                        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                          <input
                            className="input tnum"
                            style={{ width: 110, minHeight: 38, padding: "6px 10px" }}
                            type="number"
                            step="0.01"
                            min="0"
                            value={editingPriceVal}
                            onChange={(e) => setEditingPriceVal(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              const next = Number(editingPriceVal);
                              if (Number.isFinite(next) && next >= 0) {
                                void updatePresentation(item.id, {
                                  priceCents: Math.round(next * 100),
                                });
                              }
                              setEditingPriceId("");
                            }}
                          >
                            Guardar
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setEditingPriceId("")}
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        `$${(item.price_cents / 100).toFixed(2)}`
                      )}
                    </td>
                    <td>
                      <span className={`badge ${statusBadgeTone(item.status)}`}>{item.status}</span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void updatePresentation(item.id, { status: "active" })}
                        >
                          Activar
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void updatePresentation(item.id, { status: "paused" })}
                        >
                          Pausar
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setEditingPriceId(item.id);
                            setEditingPriceVal(String(item.price_cents / 100));
                          }}
                        >
                          Editar precio
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Create new article */}
        <form className="card" onSubmit={(event) => void createArticle(event)} style={{ display: "grid", gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Nuevo artículo</h2>
          <div className="checkout-grid-2">
            <label className="field">
              <span className="field-label">Nombre *</span>
              <input className="input" name="name" required placeholder="Ej. Pepino-Limón" />
            </label>
            <label className="field">
              <span className="field-label">Unidad de inventario</span>
              <select className="select" name="unitKind" defaultValue="lata">
                <option value="lata">Lata de un sabor</option>
                <option value="pieza">Pieza</option>
              </select>
            </label>
          </div>
          <label className="field">
            <span className="field-label">Descripción</span>
            <textarea className="textarea" name="description" placeholder="Descripción breve para el catálogo" />
          </label>
          <label className="field">
            <span className="field-label">Foto principal (opcional)</span>
            <input className="input" name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
          </label>
          <div>
            <button className="btn btn-primary" type="submit">Crear borrador</button>
          </div>
        </form>

        {/* Create mixed pack */}
        <form className="card" onSubmit={(event) => void createMixed(event)} style={{ display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Paquete mixto personalizado</h2>
          <p className="field-hint" style={{ margin: 0 }}>
            Composición en formato <code>artículoId:cantidad</code> separados por coma.
          </p>
          <div className="checkout-grid-2">
            <label className="field">
              <span className="field-label">SKU *</span>
              <input className="input" name="sku" required placeholder="MIXTO-6" />
            </label>
            <label className="field">
              <span className="field-label">Nombre *</span>
              <input className="input" name="name" required placeholder="Six mixto Belicona" />
            </label>
          </div>
          <div className="checkout-grid-2">
            <label className="field">
              <span className="field-label">Precio en pesos *</span>
              <input className="input tnum" name="price" type="number" step="0.01" required />
            </label>
            <label className="field">
              <span className="field-label">Composición *</span>
              <input className="input" name="components" placeholder="uuid:2, uuid:4" required />
            </label>
          </div>
          <div>
            <button className="btn btn-secondary" type="submit">Crear paquete mixto</button>
          </div>
        </form>
      </div>
    </main>
  );
}
