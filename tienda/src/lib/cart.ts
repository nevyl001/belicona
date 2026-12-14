"use client";

export const CART_STORAGE_KEY = "belicona_cart_v1";
export const CP_STORAGE_KEY = "belicona_cp_v1";
export const CHECKOUT_IDEMPOTENCY_KEY = "belicona_checkout_key";
export const CART_UPDATED_EVENT = "belicona:cart-updated";
export const CART_DRAWER_OPEN_EVENT = "belicona:cart-drawer-open";

export function openCartDrawer(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CART_DRAWER_OPEN_EVENT));
}

export interface CartLine {
  presentationId: string;
  quantity: number;
}

export function readCart(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CartLine =>
          Boolean(item) &&
          typeof item.presentationId === "string" &&
          Number.isFinite(Number(item.quantity)) &&
          Number(item.quantity) > 0
      )
      .map((item) => ({
        presentationId: item.presentationId,
        quantity: Math.floor(Number(item.quantity)),
      }));
  } catch {
    return [];
  }
}

export function writeCart(lines: CartLine[]): void {
  if (typeof window === "undefined") return;
  try {
    const normalized = lines
      .filter((line) => line.quantity > 0)
      .map((line) => ({ presentationId: line.presentationId, quantity: Math.floor(line.quantity) }));
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent(CART_UPDATED_EVENT, { detail: normalized }));
  } catch {
    // ignore storage quota failures
  }
}

export function clearCart(): void {
  writeCart([]);
}

export function countCartItems(lines: CartLine[]): number {
  return lines.reduce((sum, item) => sum + item.quantity, 0);
}

export function addCartQuantity(
  presentationId: string,
  addQty: number,
  maxAvailable: number
): { lines: CartLine[]; added: number; capped: boolean } {
  const current = readCart();
  const existing = current.find((item) => item.presentationId === presentationId);
  const existingQty = existing?.quantity ?? 0;
  const safeMax = Math.max(0, maxAvailable);
  const nextQty = Math.min(safeMax, existingQty + Math.max(1, addQty));
  const added = Math.max(0, nextQty - existingQty);
  const capped = existingQty + addQty > safeMax;

  const updated = existing
    ? current.map((item) =>
        item.presentationId === presentationId ? { ...item, quantity: nextQty } : item
      )
    : nextQty > 0
      ? [...current, { presentationId, quantity: nextQty }]
      : current;

  writeCart(updated);
  return { lines: updated, added, capped };
}

export function setCartLineQuantity(
  presentationId: string,
  nextQty: number,
  maxAvailable: number
): CartLine[] {
  const current = readCart();
  const safeQty = Math.min(Math.max(0, Math.floor(nextQty)), Math.max(0, maxAvailable));
  const updated =
    safeQty <= 0
      ? current.filter((item) => item.presentationId !== presentationId)
      : current.some((item) => item.presentationId === presentationId)
        ? current.map((item) =>
            item.presentationId === presentationId ? { ...item, quantity: safeQty } : item
          )
        : [...current, { presentationId, quantity: safeQty }];
  writeCart(updated);
  return updated;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to textarea fallback
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
