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

  return (
    <article className="pcard">
      <Link href={detailHref} className="pcard-media-link" aria-label={`Ver ${copy.title}`}>
        <div
          className="pcard-aura"
          style={{ background: theme.auraBg }}
          aria-hidden="true"
        />
        <div className="pcard-pills">
          <span className="glass-pill">5.0% Alc. Vol.</span>
          <span className="glass-pill">355 ml</span>
        </div>
        <img
          src={media.primaryUrl}
          alt={copy.title}
          className="pcard-img"
        />
      </Link>

      <div className="pcard-body">
        <Link href={detailHref}>
          <h3 className="pcard-title">{copy.title}</h3>
        </Link>
        <p className="pcard-desc">{copy.description}</p>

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
                const primaryLabel =
                  metrics.chip.unitCount === 6
                    ? "Six"
                    : metrics.chip.unitCount
                      ? `${metrics.chip.unitCount} latas`
                      : metrics.chip.shortLabel;
                const subLabel = metrics.isOut
                  ? "Agotado"
                  : metrics.savingsPesos >= 1
                    ? `Ahorra $${metrics.savingsPesos}`
                    : metrics.chip.unitCount === 6
                      ? "6 latas"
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
                    <span className="pcard-pack-title">{primaryLabel}</span>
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
            <div className="pcard-price-block" aria-live="polite">
              <span className="pcard-price-main">
                {formatMxn(activePres.priceCents)} <span className="pcard-price-cur">MXN</span>
              </span>
              {activeMetrics.isOut ? (
                <span className="pcard-unit-tag is-out">Agotado</span>
              ) : activeMetrics.unitCents ? (
                <span className="pcard-unit-tag tnum">
                  ${Math.round(activeMetrics.unitCents / 100)}/{article.unitLabel}
                </span>
              ) : (
                <span className="pcard-unit-tag">{activeMetrics.chip.shortLabel}</span>
              )}
            </div>
          )}

          <div className="pcard-actions">
            <Link href={detailHref} className="btn btn-secondary btn-sm">
              Ver detalle
            </Link>
            {activePres && (
              <button
                type="button"
                className={`btn btn-primary btn-sm tnum ${justAdded ? "is-confirmed" : ""}`}
                disabled={!activeAvail}
                onClick={() => onQuickAdd(activePres)}
              >
                {!activeAvail
                  ? "Agotado"
                  : justAdded
                    ? "✓ Agregado"
                    : `+ Agregar (${formatMxn(activePres.priceCents).replace(/\.00$/, "")})`}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
