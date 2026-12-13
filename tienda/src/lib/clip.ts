const ALLOWED_HOSTS = ["clip.mx", "www.clip.mx", "pay.clip.mx", "pago.clip.mx", "checkout.clip.mx"];

export function validateClipUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { ok: false, error: "El enlace de Clip debe ser una URL válida." };
  }
  if (parsed.protocol !== "https:") return { ok: false, error: "El enlace de Clip debe usar HTTPS." };
  const host = parsed.hostname.toLowerCase();
  const allowed = ALLOWED_HOSTS.includes(host) || host.endsWith(".clip.mx");
  if (!allowed) return { ok: false, error: "El dominio del enlace no está permitido." };
  return { ok: true, url: parsed.toString() };
}
