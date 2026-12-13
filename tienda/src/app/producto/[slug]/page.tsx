"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { CatalogArticle, ProductDetailView } from "@/components/ProductDetailView";
import { StoreFooter } from "@/components/StoreFooter";
import { StoreHeader } from "@/components/StoreHeader";
import { slugForArticle } from "@/lib/productMedia";

export default function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [articles, setArticles] = useState<CatalogArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cartPulseKey, setCartPulseKey] = useState(0);

  useEffect(() => {
    window.scrollTo(0, 0);
    fetch("/api/catalog", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Catalog error");
        return res.json();
      })
      .then((data) => {
        setArticles(Array.isArray(data.articles) ? data.articles : []);
        setLoading(false);
      })
      .catch(() => {
        setError("No pudimos cargar el producto en este momento.");
        setLoading(false);
      });
  }, [slug]);

  const matched =
    articles.find(
      (a) => slugForArticle(a.name, a.id) === slug || a.id === slug
    ) || null;

  return (
    <>
      <StoreHeader cartPulseKey={cartPulseKey} />
      <main className="store-shell">
        {loading ? (
          <div className="card" aria-busy="true">
            <p className="muted" style={{ margin: 0 }}>Cargando producto…</p>
          </div>
        ) : error ? (
          <div className="status-banner err" role="alert">
            {error}
          </div>
        ) : !matched ? (
          <div className="card" style={{ maxWidth: 540, display: "grid", gap: 14 }}>
            <h1 style={{ margin: 0 }}>Producto no encontrado</h1>
            <p className="muted" style={{ margin: 0 }}>
              Este sabor no está disponible en este momento. Explora los sabores activos en la tienda.
            </p>
            <div>
              <Link href="/" className="btn btn-primary">
                ← Volver a todos los productos
              </Link>
            </div>
          </div>
        ) : (
          <ProductDetailView
            article={matched}
            allArticles={articles}
            onCartUpdated={() => setCartPulseKey((k) => k + 1)}
          />
        )}
      </main>
      <StoreFooter />
    </>
  );
}
