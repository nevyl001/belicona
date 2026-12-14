"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { CatalogArticle } from "@/components/ProductDetailView";
import { formatMxn } from "@/lib/money";
import {
  computeBaseUnitCents,
  computePackMetrics,
  formatPresentationChip,
  resolveCommercialCopy,
  resolveFlavorTheme,
  resolveProductMedia,
  slugForArticle,
} from "@/lib/productMedia";

interface StoreProductCardProps {
  article: CatalogArticle;
  addedByPres: Record<string, boolean>;
  onQuickAdd: (presentation: CatalogArticle["presentations"][number]) => void;
}

export function StoreProductCard({
  article,
  addedByPres,
  onQuickAdd,
}: StoreProductCardProps) {
  const slug = slugForArticle(article.name, article.id);
  const detailHref = `/producto/${slug}`;
  const copy = useMemo(
    () => resolveCommercialCopy(article.name, article.description),
    [article.name, article.description]
  );
  const theme = useMemo(() => resolveFlavorTheme(article.name), [article.name]);
  const media = useMemo(
    () => resolveProductMedia(article.name, article.photoPath, article.photoUrl),
    [article.name, article.photoPath, article.photoUrl]
  );

  const orderedPresentations = useMemo(() => {
    return [...article.presentations].sort((a, b) => {
      const ca = formatPresentationChip(a.name, article.unitLabel).unitCount ?? 999;
      const cb = formatPresentationChip(b.name, article.unitLabel).unitCount ?? 999;
      return ca - cb;
    });
  }, [article.presentations, article.unitLabel]);

  const defaultPres = useMemo(() => {
    return (
      orderedPresentations.find((p) => {
        const chip = formatPresentationChip(p.name, article.unitLabel);
        return chip.unitCount === 6 && !p.soldOut && p.available > 0;
      }) ||
      orderedPresentations.find((p) => !p.soldOut && p.available > 0) ||
      orderedPresentations[0] ||
      null
    );
  }, [orderedPresentations, article.unitLabel]);

  const [selectedPresId, setSelectedPresId] = useState<string>(defaultPres?.id ?? "");

  const activePres = useMemo(
    () =>
      orderedPresentations.find((p) => p.id === selectedPresId) ||
      defaultPres,
    [orderedPresentations, selectedPresId, defaultPres]
  );

  const baseUnitCents = useMemo(
    () => computeBaseUnitCents(orderedPresentations, article.unitLabel),
    [orderedPresentations, article.unitLabel]
  );

  const activeMetrics = activePres
    ? computePackMetrics(activePres, baseUnitCents, article.unitLabel)
    : null;
  const activeAvail = Boolean(activePres && !activePres.soldOut && activePres.available > 0);
  const justAdded = Boolean(activePres && addedByPres[activePres.id]);

  const isLimited = /edicion\s+limitada|pina/i.test(
    article.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  );

  return (
    <article className="pcard">
      <div className="pcard-main">
        <Link href={detailHref} className="pcard-media-link" aria-label={`Ver ${copy.title}`}>
          <div
            className="pcard-aura"
            style={{ background: theme.auraBg }}
            aria-hidden="true"
          />
          {isLimited && (
            <div className="pcard-pills">
              <span className="pill-limited-gold">Edición Limitada</span>
            </div>
          )}
          <img
            src={media.primaryUrl}
            alt={copy.title}
            className="pcard-img"
          />
        </Link>

        <div className="pcard-info">
          {isLimited && (
            <span className="pcard-limited-inline">Edición Limitada</span>
          )}
          <Link href={detailHref} className="pcard-title-link">
            <h3 className="pcard-title">{copy.title}</h3>
            <span className="pcard-ficha-cue" aria-hidden="true">
              Ver ficha →
            </span>
          </Link>
          <p className="pcard-desc">{copy.description}</p>
        </div>
      </div>

      <div className="pcard-body">
        <div className="pcard-bottom-stack">
          {orderedPresentations.length > 0 && activePres && (
            <div
              className="pcard-pack-grid"
              role="radiogroup"
              aria-label={`Presentaciones de ${copy.title}`}
              style={{
                gridTemplateColumns:
                  orderedPresentations.length === 2
                    ? "repeat(2, minmax(0, 1fr))"
                    : orderedPresentations.length === 1
                      ? "1fr"
                      : undefined,
              }}
            >
              {orderedPresentations.map((pres) => {
                const metrics = computePackMetrics(pres, baseUnitCents, article.unitLabel);
                const isSelected = pres.id === activePres.id;
                const priceShort = formatMxn(pres.priceCents).replace(/\.00$/, "");
                const primaryLabel = metrics.chip.unitCount
                  ? `${metrics.chip.unitCount} latas · ${priceShort}`
                  : `${metrics.chip.shortLabel} · ${priceShort}`;
                const subLabel = metrics.isOut
                  ? "Agotado"
                  : metrics.savingsPesos >= 1
                    ? `Ahorra $${metrics.savingsPesos}`
                    : metrics.unitCents
                      ? `$${Math.round(metrics.unitCents / 100)}/${article.unitLabel}`
                      : "";

                return (
                  <button
                    key={pres.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`pcard-pack-chip ${isSelected ? "is-selected" : ""} ${metrics.isOut ? "is-soldout" : ""}`}
                    onClick={() => setSelectedPresId(pres.id)}
                  >
                    <span className="pcard-pack-title tnum">{primaryLabel}</span>
                    {subLabel && (
                      <span
                        className={`pcard-pack-sub tnum ${metrics.savingsPesos >= 1 && !metrics.isOut ? "is-save" : ""}`}
                      >
                        {subLabel}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {activePres && activeMetrics && (
            <div className="pcard-actions">
              <button
                type="button"
                className={`btn btn-primary btn-block tnum pcard-single-cta ${justAdded ? "is-confirmed" : ""}`}
                disabled={!activeAvail}
                onClick={() => onQuickAdd(activePres)}
              >
                {!activeAvail
                  ? "Agotado"
                  : justAdded
                    ? "✓ Agregado al carrito"
                    : `+ Agregar · ${formatMxn(activePres.priceCents).replace(/\.00$/, "")}`}
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
