"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CatalogArticle, CatalogPresentation } from "@/components/ProductDetailView";
import {
  CART_DRAWER_OPEN_EVENT,
  CART_UPDATED_EVENT,
  CartLine,
  addCartQuantity,
  countCartItems,
  readCart,
  setCartLineQuantity,
} from "@/lib/cart";
import { FREE_SHIPPING_THRESHOLD_CENTS } from "@/lib/coverageRules";
import { formatMxn } from "@/lib/money";
import {
  formatPresentationChip,
  resolveCommercialCopy,
  resolveProductMedia,
} from "@/lib/productMedia";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  articles: CatalogArticle[];
}

interface HydratedCartItem {
  line: CartLine;
  article: CatalogArticle;
  presentation: CatalogPresentation;
  title: string;
  thumbUrl: string;
  packLabel: string;
  lineTotalCents: number;
}

interface UpsellCandidate {
  article: CatalogArticle;
  presentation: CatalogPresentation;
  title: string;
  thumbUrl: string;
  packLabel: string;
  headline: string;
  unlocksFreeShipping: boolean;
}

export function CartDrawer({ open, onClose, articles }: DrawerProps) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [upsellAdded, setUpsellAdded] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const sync = () => setLines(readCart());
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(CART_UPDATED_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(CART_UPDATED_EVENT, sync);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => closeBtnRef.current?.focus(), 40);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      lastFocusedRef.current?.focus?.();
    };
  }, [open, onClose]);

  const presentationIndex = useMemo(() => {
    const map = new Map<
      string,
      { article: CatalogArticle; presentation: CatalogPresentation }
    >();
    for (const article of articles) {
      for (const presentation of article.presentations) {
        map.set(presentation.id, { article, presentation });
      }
    }
    return map;
  }, [articles]);

  const items: HydratedCartItem[] = useMemo(() => {
    return lines
      .map((line) => {
        const match = presentationIndex.get(line.presentationId);
        if (!match) return null;
        const { article, presentation } = match;
        const copy = resolveCommercialCopy(article.name, article.description);
        const media = resolveProductMedia(article.name, article.photoPath, article.photoUrl);
        const chip = formatPresentationChip(presentation.name, article.unitLabel);
        return {
          line,
          article,
          presentation,
          title: copy.title,
          thumbUrl: media.primaryUrl,
          packLabel: chip.shortLabel,
          lineTotalCents: presentation.priceCents * line.quantity,
        };
      })
      .filter((x): x is HydratedCartItem => Boolean(x));
  }, [lines, presentationIndex]);

  const totalCount = countCartItems(lines);
  const subtotalCents = useMemo(
    () => items.reduce((sum, item) => sum + item.lineTotalCents, 0),
    [items]
  );

  const remainingCents = Math.max(0, FREE_SHIPPING_THRESHOLD_CENTS - subtotalCents);
  const progressPct = Math.min(
    100,
    Math.round((subtotalCents / FREE_SHIPPING_THRESHOLD_CENTS) * 100)
  );
  const unlockedFreeShipping = subtotalCents > 0 && remainingCents === 0;
  const formattedMissing = formatMxn(remainingCents).replace(/\.00$/, "");

  const upsell: UpsellCandidate | null = useMemo(() => {
    if (subtotalCents <= 0 || remainingCents <= 0 || articles.length === 0) {
      return null;
    }

    const cartQtyByPres = new Map(lines.map((l) => [l.presentationId, l.quantity]));
    const inCartArticleIds = new Set(items.map((i) => i.article.id));

    const candidates: Array<{
      article: CatalogArticle;
      presentation: CatalogPresentation;
      unitCount: number | null;
    }> = [];

    for (const art of articles) {
      for (const pres of art.presentations) {
        const currentQty = cartQtyByPres.get(pres.id) ?? 0;
        if (!pres.soldOut && pres.available > currentQty) {
          candidates.push({
            article: art,
            presentation: pres,
            unitCount: formatPresentationChip(pres.name, art.unitLabel).unitCount,
          });
        }
      }
    }

    if (candidates.length === 0) return null;

    // Prefer a candidate that unlocks free shipping cleanly; prefer a fresh flavor if available
    const unlocks = candidates
      .filter((c) => c.presentation.priceCents >= remainingCents)
      .sort((a, b) => {
        const aDiff = Math.abs(a.presentation.priceCents - remainingCents);
        const bDiff = Math.abs(b.presentation.priceCents - remainingCents);
        const aNew = inCartArticleIds.has(a.article.id) ? 1 : 0;
        const bNew = inCartArticleIds.has(b.article.id) ? 1 : 0;
        if (aNew !== bNew) return aNew - bNew;
        return aDiff - bDiff;
      });

    const pick =
      unlocks[0] ||
      candidates.sort((a, b) => {
        const aNew = inCartArticleIds.has(a.article.id) ? 1 : 0;
        const bNew = inCartArticleIds.has(b.article.id) ? 1 : 0;
        if (aNew !== bNew) return aNew - bNew;
        return a.presentation.priceCents - b.presentation.priceCents;
      })[0];

    if (!pick) return null;

    const copy = resolveCommercialCopy(pick.article.name, pick.article.description);
    const media = resolveProductMedia(
      pick.article.name,
      pick.article.photoPath,
      pick.article.photoUrl
    );
    const chip = formatPresentationChip(pick.presentation.name, pick.article.unitLabel);
    const priceShort = formatMxn(pick.presentation.priceCents).replace(/\.00$/, "");
    const willUnlock = pick.presentation.priceCents >= remainingCents;

    const headline = willUnlock
      ? `Agrega ${chip.shortLabel} de ${copy.title.replace(/^Belicona\s+/i, "")} (${priceShort}) y obtén Envío GRATIS`
      : `Agrega ${chip.shortLabel} de ${copy.title.replace(/^Belicona\s+/i, "")} (${priceShort})`;

    return {
      article: pick.article,
      presentation: pick.presentation,
      title: copy.title,
      thumbUrl: media.primaryUrl,
      packLabel: chip.shortLabel,
      headline,
      unlocksFreeShipping: willUnlock,
    };
  }, [articles, items, lines, remainingCents, subtotalCents]);

  function handleUpsellAdd() {
    if (!upsell) return;
    addCartQuantity(upsell.presentation.id, 1, upsell.presentation.available);
    setUpsellAdded(true);
    window.setTimeout(() => setUpsellAdded(false), 1400);
  }

  if (!open) return null;

  return (
    <div
      className="cart-drawer-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        className="cart-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
      >
        <div className="cart-drawer-handle" aria-hidden="true" />

        <div className="cart-drawer-head">
          <div>
            <p className="eyebrow">Tu pedido Belicona</p>
            <h2 id="cart-drawer-title" className="cart-drawer-title tnum">
              Carrito {totalCount > 0 ? `(${totalCount})` : ""}
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="cart-drawer-close"
            aria-label="Cerrar carrito"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {/* Free Shipping CDMX Dynamic Progress */}
        <div
          className={`drawer-ship-box ${unlockedFreeShipping ? "is-qualified" : ""}`}
          aria-live="polite"
        >
          <div className="drawer-ship-copy tnum">
            {unlockedFreeShipping ? (
              <>
                ¡Felicidades! Tienes <strong>Envío GRATIS en CDMX</strong> desbloqueado.
              </>
            ) : subtotalCents > 0 ? (
              <>
                ¡Te faltan <strong>{formattedMissing} MXN</strong> para desbloquear tu{" "}
                <strong>Envío GRATIS en CDMX</strong>!
              </>
            ) : (
              <>
                Envío <strong>GRATIS en CDMX</strong> en pedidos desde <strong>$1,500 MXN</strong>
              </>
            )}
          </div>
          <div
            className="free-ship-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPct}
            aria-label="Progreso hacia envío gratis en CDMX"
          >
            <div
              className={`free-ship-fill ${unlockedFreeShipping ? "is-qualified" : ""}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="cart-drawer-scroll">
          {items.length === 0 ? (
            <div className="drawer-empty">
              <p style={{ margin: 0, fontWeight: 600 }}>Tu carrito está vacío</p>
              <p className="field-hint">
                Elige tu sabor favorito en paquetes de 6, 12 o 24 latas para comenzar.
              </p>
              <Link href="/" onClick={onClose} className="btn btn-secondary btn-sm">
                Ver sabores disponibles
              </Link>
            </div>
          ) : (
            <div className="drawer-items-list">
              {items.map((item) => (
                <div className="drawer-item" key={item.presentation.id}>
                  <img
                    src={item.thumbUrl}
                    alt={item.title}
                    className="drawer-item-thumb"
                  />
                  <div className="drawer-item-main">
                    <div className="drawer-item-top">
                      <div>
                        <div className="drawer-item-title">{item.title}</div>
                        <div className="drawer-item-meta tnum">
                          {item.packLabel} · {formatMxn(item.presentation.priceCents)} c/u
                        </div>
                      </div>
                      <button
                        type="button"
                        className="drawer-item-remove"
                        aria-label={`Quitar ${item.title}`}
                        onClick={() => setCartLineQuantity(item.presentation.id, 0, item.presentation.available)}
                      >
                        Quitar
                      </button>
                    </div>

                    <div className="drawer-item-controls">
                      <div className="drawer-stepper" role="group" aria-label={`Cantidad de ${item.title}`}>
                        <button
                          type="button"
                          className="drawer-stepper-btn"
                          aria-label={`Disminuir ${item.title}`}
                          onClick={() =>
                            setCartLineQuantity(
                              item.presentation.id,
                              item.line.quantity - 1,
                              item.presentation.available
                            )
                          }
                        >
                          −
                        </button>
                        <span className="drawer-stepper-val tnum">{item.line.quantity}</span>
                        <button
                          type="button"
                          className="drawer-stepper-btn"
                          aria-label={`Aumentar ${item.title}`}
                          disabled={item.line.quantity >= item.presentation.available}
                          onClick={() =>
                            setCartLineQuantity(
                              item.presentation.id,
                              item.line.quantity + 1,
                              item.presentation.available
                            )
                          }
                        >
                          +
                        </button>
                      </div>

                      <span className="drawer-item-total tnum">
                        {formatMxn(item.lineTotalCents)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {upsell && (
            <div className="drawer-upsell-card" aria-label="Recomendación rápida">
              <div className="drawer-upsell-eyebrow">
                {upsell.unlocksFreeShipping ? "Desbloquea envío gratis" : "Completa tu pedido"}
              </div>
              <div className="drawer-upsell-row">
                <img
                  src={upsell.thumbUrl}
                  alt={upsell.title}
                  className="drawer-upsell-thumb"
                />
                <div className="drawer-upsell-copy">
                  <div className="drawer-upsell-text">{upsell.headline}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary drawer-upsell-btn tnum"
                  onClick={handleUpsellAdd}
                >
                  {upsellAdded ? "✓" : "+ Agregar"}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="cart-drawer-foot">
          <div className="drawer-summary-rows">
            <div className="drawer-summary-row">
              <span>Subtotal</span>
              <span className="tnum drawer-summary-val">{formatMxn(subtotalCents)} MXN</span>
            </div>
            <div className="drawer-summary-row">
              <span>Envío estimado</span>
              <span className={`tnum ${unlockedFreeShipping ? "drawer-free-text" : ""}`}>
                {unlockedFreeShipping ? "Gratis en CDMX" : "Por confirmar con CP"}
              </span>
            </div>
          </div>

          {items.length > 0 ? (
            <Link
              href="/carrito"
              onClick={onClose}
              className="btn btn-primary btn-block drawer-checkout-cta"
            >
              Finalizar pedido · Pagar con Clip →
            </Link>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="btn btn-primary btn-block drawer-checkout-cta"
            >
              Explorar sabores
            </button>
          )}

          <p className="drawer-trust-line">
            Compra sin registro · Pago seguro con Clip · Venta +18
          </p>
        </div>
      </aside>
    </div>
  );
}

export { CART_DRAWER_OPEN_EVENT };
