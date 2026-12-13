"use client";

import { FormEvent, useState } from "react";
import { copyToClipboard } from "@/lib/cart";
import { formatMxn } from "@/lib/money";

export interface PublicOrderData {
  folio: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  totalCents: number;
  subtotalCents: number;
  shippingCents: number;
  clipUrl: string | null;
  carrier: string | null;
  trackingRef: string | null;
  customerName: string;
  lines: Array<{
    title?: string;
    presentation_name?: string;
    quantity: number;
    lineTotalCents?: number;
    line_total_cents?: number;
  }>;
  proofs: Array<{ id: string; filename?: string; mime?: string; createdAt?: string; created_at?: string }>;
  paidMessage: string;
}

function paymentStatusMeta(status: string): { label: string; tone: "ok" | "warn" | "err" | "accent" } {
  switch (status) {
    case "pagado":
      return { label: "Pago confirmado", tone: "ok" };
    case "en_revision":
      return { label: "En revisión", tone: "warn" };
    case "pendiente_pago":
      return { label: "Pendiente de pago", tone: "accent" };
    case "pendiente_enlace":
      return { label: "Enlace en preparación", tone: "warn" };
    case "requiere_revision":
      return { label: "Requiere revisión", tone: "err" };
    case "cancelado":
      return { label: "Cancelado", tone: "err" };
    default:
      return { label: status, tone: "warn" };
  }
}

function fulfillmentStatusMeta(status: string): { label: string; tone: "ok" | "warn" | "err" | "accent" } {
  switch (status) {
    case "enviado":
      return { label: "Pedido enviado", tone: "ok" };
    case "por_preparar":
      return { label: "Por preparar", tone: "accent" };
    case "sin_enviar":
      return { label: "En espera de pago", tone: "warn" };
    case "cancelado":
      return { label: "Cancelado", tone: "err" };
    default:
      return { label: status, tone: "warn" };
  }
}

function uploadProofWithProgress(
  url: string,
  formData: FormData,
  onProgress: (pct: number) => void
): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress(100);
          resolve({ ok: true });
        } else {
          resolve({ ok: false, error: parsed.error || "No se pudo subir el comprobante." });
        }
      } catch {
        resolve({ ok: false, error: "Respuesta inválida al subir comprobante." });
      }
    };
    xhr.onerror = () => resolve({ ok: false, error: "Error de red al subir comprobante." });
    xhr.send(formData);
  });
}

export function OrderStatus({
  order,
  uploadUrl,
  extraFormData,
  onReload,
}: {
  order: PublicOrderData;
  uploadUrl: string;
  extraFormData?: Record<string, string>;
  onReload: () => Promise<void> | void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadMsg, setUploadMsg] = useState("");
  const [uploadErr, setUploadErr] = useState("");
  const [copiedFolio, setCopiedFolio] = useState(false);
  const [copiedGuide, setCopiedGuide] = useState(false);

  const payMeta = paymentStatusMeta(order.paymentStatus);
  const shipMeta = fulfillmentStatusMeta(order.fulfillmentStatus);
  const canPay =
    Boolean(order.clipUrl) &&
    order.paymentStatus !== "pagado" &&
    order.paymentStatus !== "cancelado";

  async function handleCopyFolio() {
    const ok = await copyToClipboard(order.folio);
    if (ok) {
      setCopiedFolio(true);
      window.setTimeout(() => setCopiedFolio(false), 2000);
    }
  }

  async function handleCopyGuide() {
    if (!order.trackingRef) return;
    const ok = await copyToClipboard(order.trackingRef);
    if (ok) {
      setCopiedGuide(true);
      window.setTimeout(() => setCopiedGuide(false), 2000);
    }
  }

  async function handleUpload(event: FormEvent) {
    event.preventDefault();
    if (!file) {
      setUploadErr("Selecciona una imagen o PDF antes de enviar.");
      return;
    }
    setUploadErr("");
    setUploadMsg("");
    setUploading(true);
    setProgress(10);

    const form = new FormData();
    form.set("file", file);
    if (extraFormData) {
      for (const [key, val] of Object.entries(extraFormData)) {
        form.set(key, val);
      }
    }

    const res = await uploadProofWithProgress(uploadUrl, form, setProgress);
    setUploading(false);

    if (!res.ok) {
      setProgress(0);
      setUploadErr(res.error || "No pudimos recibir el comprobante.");
      return;
    }

    setFile(null);
    setUploadMsg("Comprobante recibido. Tu pago pasó a revisión.");
    await onReload();
  }

  return (
    <section className="card stage-enter" style={{ display: "grid", gap: 18 }} aria-label="Estado del pedido">
      <div className="receipt-folio-box">
        <div>
          <div className="eyebrow">Pedido para {order.customerName}</div>
          <div className="receipt-folio">{order.folio}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyFolio}>
            {copiedFolio ? "✓ Folio copiado" : "Copiar número de orden"}
          </button>
          <span className="tnum" style={{ fontWeight: 800, fontSize: "1.2rem" }}>
            {formatMxn(order.totalCents)}
          </span>
        </div>
      </div>

      {/* Separated Payment and Shipping cards */}
      <div className="order-status-grid">
        <div className="card-subtle" style={{ display: "grid", gap: 8 }}>
          <div className="eyebrow">Estado de pago</div>
          <div>
            <span className={`badge ${payMeta.tone}`}>{payMeta.label}</span>
          </div>
          <p className="field-hint" style={{ margin: 0 }}>
            {order.paymentStatus === "pendiente_enlace" &&
              "Nuestro equipo está generando tu enlace de pago Clip."}
            {order.paymentStatus === "pendiente_pago" &&
              "Enlace Clip disponible. Completa el pago y adjunta tu comprobante."}
            {order.paymentStatus === "en_revision" &&
              "Ya recibimos tu comprobante. Estamos validando el abono."}
            {order.paymentStatus === "pagado" &&
              "Pago verificado correctamente."}
            {order.paymentStatus === "requiere_revision" &&
              "Necesitamos un comprobante legible para validar tu pago."}
            {order.paymentStatus === "cancelado" &&
              "Este pedido fue cancelado."}
          </p>
        </div>

        <div className="card-subtle" style={{ display: "grid", gap: 8 }}>
          <div className="eyebrow">Estado de envío</div>
          <div>
            <span className={`badge ${shipMeta.tone}`}>{shipMeta.label}</span>
          </div>
          <p className="field-hint" style={{ margin: 0 }}>
            {order.fulfillmentStatus === "enviado"
              ? "Tu paquete ya salió de Aldana, Azcapotzalco."
              : order.fulfillmentStatus === "por_preparar"
                ? "Pago confirmado. Preparando despacho desde Aldana, Azcapotzalco en horario hábil."
                : order.fulfillmentStatus === "cancelado"
                  ? "No se realizará envío."
                  : "El despacho inicia una vez confirmado tu pago."}
          </p>
        </div>
      </div>

      {/* Contextual next action */}
      {order.paymentStatus === "pendiente_enlace" && (
        <div className="status-banner warn" role="status">
          <div>
            <strong>Preparando tu enlace de pago</strong>
            <div style={{ marginTop: 4 }}>
              En breve estará listo tu enlace de Clip para este pedido ({formatMxn(order.totalCents)}). Te avisaremos al correo registrado y podrás pagarlo desde aquí.
            </div>
          </div>
        </div>
      )}

      {order.paymentStatus === "en_revision" && (
        <div className="status-banner warn" role="status">
          <div>
            <strong>Comprobante en revisión</strong>
            <div style={{ marginTop: 4 }}>
              Confirmamos la recepción de tu archivo. Aún no aparece como Pago confirmado porque nuestro equipo lo está validando.
            </div>
          </div>
        </div>
      )}

      {order.paymentStatus === "pagado" && (
        <div className="status-banner ok" role="status">
          <div>
            <strong>Pago confirmado</strong>
            <div style={{ marginTop: 4 }}>
              {order.paidMessage || "Confirmamos tu pago y preparamos tu pedido para envío."}
            </div>
          </div>
        </div>
      )}

      {canPay && order.clipUrl && (
        <div className="card-subtle" style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div>
              <div className="eyebrow">Acción de pago</div>
              <div style={{ fontWeight: 700, fontSize: "1.05rem", marginTop: 4 }}>
                Pagar {formatMxn(order.totalCents)} con Clip
              </div>
              <div className="field-hint">Se abrirá la pasarela oficial de Clip en una nueva pestaña.</div>
            </div>
            <a
              href={order.clipUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
            >
              Pagar con Clip · {formatMxn(order.totalCents)} ↗
            </a>
          </div>

          <form onSubmit={handleUpload} style={{ display: "grid", gap: 10, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
            <label className="field">
              <span className="field-label">Adjunta tu comprobante (JPG, PNG, WebP o PDF · máx. 10 MB)</span>
              <input
                className="input"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => {
                  setFile(e.target.files?.[0] || null);
                  setUploadErr("");
                  setUploadMsg("");
                }}
              />
            </label>

            {uploading && (
              <div style={{ display: "grid", gap: 6 }} aria-live="polite">
                <div className="field-hint">Subiendo comprobante… {progress}%</div>
                <div className="upload-progress-track">
                  <div className="upload-progress-fill" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}

            {uploadErr && (
              <div className="status-banner err" role="alert">
                {uploadErr}
              </div>
            )}

            {uploadMsg && (
              <div className="status-banner ok" role="status">
                {uploadMsg}
              </div>
            )}

            <div>
              <button type="submit" className="btn btn-secondary" disabled={uploading || !file}>
                {uploading ? `Enviando (${progress}%)…` : "Enviar comprobante"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Shipping / Tracking details when dispatched or carrier exists */}
      {(order.fulfillmentStatus === "enviado" || order.carrier || order.trackingRef) && (
        <div className="card-subtle" style={{ display: "grid", gap: 10 }}>
          <div className="eyebrow">Datos de mensajería y guía</div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div>
              {order.carrier && (
                <div>
                  Mensajería: <strong>{order.carrier}</strong>
                </div>
              )}
              {order.trackingRef && (
                <div className="tnum" style={{ marginTop: 2 }}>
                  Guía: <strong>{order.trackingRef}</strong>
                </div>
              )}
            </div>
            {order.trackingRef && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyGuide}>
                {copiedGuide ? "✓ Guía copiada" : "Copiar guía"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Proofs history */}
      {order.proofs.length > 0 && (
        <div style={{ display: "grid", gap: 6 }}>
          <div className="eyebrow">Comprobantes recibidos ({order.proofs.length})</div>
          {order.proofs.map((proof, idx) => {
            const stamp = proof.created_at || proof.createdAt;
            const kind = proof.mime ? proof.mime.replace(/^image\//, "").replace("application/", "").toUpperCase() : "ARCHIVO";
            return (
              <div key={proof.id} className="field-hint">
                • {proof.filename || `Comprobante #${idx + 1} (${kind})`}
                {stamp ? ` · ${new Date(stamp).toLocaleString("es-MX")}` : ""}
              </div>
            );
          })}
        </div>
      )}

      {/* Items breakdown */}
      <div className="card-subtle" style={{ display: "grid", gap: 8 }}>
        <div className="eyebrow">Artículos del pedido</div>
        {order.lines.map((line, i) => {
          const title = line.presentation_name || line.title || "Producto Belicona";
          const lineTotal = Number(line.line_total_cents ?? line.lineTotalCents ?? 0);
          return (
            <div key={`${title}-${i}`} className="summary-row">
              <span>
                {line.quantity} × {title}
              </span>
              <span className="tnum">{formatMxn(lineTotal)}</span>
            </div>
          );
        })}
        <div className="summary-row">
          <span>Subtotal</span>
          <span className="tnum">{formatMxn(order.subtotalCents)}</span>
        </div>
        <div className="summary-row">
          <span>Envío</span>
          <span className="tnum">{formatMxn(order.shippingCents)}</span>
        </div>
        <div className="summary-total">
          <span>Total</span>
          <span className="tnum">{formatMxn(order.totalCents)}</span>
        </div>
      </div>
    </section>
  );
}
