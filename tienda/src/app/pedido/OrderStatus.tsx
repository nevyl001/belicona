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
  createdAt?: string | null;
  deliveryZone?: string | null;
  lines: Array<{
    title?: string;
    presentation_name?: string;
    quantity: number;
    lineTotalCents?: number;
    line_total_cents?: number;
  }>;
  proofs: Array<{ id: string; filename?: string; mime?: string; createdAt?: string; created_at?: string }>;
  paidMessage: string | null;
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

  const isPaid = order.paymentStatus === "pagado";
  const isShipped = order.fulfillmentStatus === "enviado";
  const isCancelled = order.paymentStatus === "cancelado" || order.fulfillmentStatus === "cancelado";

  const formattedDate = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString("es-MX", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  const timelineSteps = [
    {
      title: "Orden registrada",
      desc: `Folio ${order.folio}`,
      state: isCancelled ? "muted" : "done",
    },
    {
      title: isPaid ? "Pago confirmado" : payMeta.label,
      desc:
        order.paymentStatus === "pendiente_enlace"
          ? "Estamos preparando tu enlace de pago con Clip."
          : order.paymentStatus === "pendiente_pago"
            ? "Enlace de Clip listo. Completa el pago y adjunta tu comprobante."
            : order.paymentStatus === "en_revision"
              ? "Comprobante recibido. Validando abono."
              : order.paymentStatus === "pagado"
                ? order.paidMessage || "Pago verificado correctamente."
                : order.paymentStatus === "requiere_revision"
                  ? "Necesitamos un comprobante legible para validar tu pago."
                  : "Pedido cancelado.",
      state: isCancelled ? "muted" : isPaid ? "done" : "active",
    },
    {
      title: isShipped ? "Empacado y despachado" : "Preparación de despacho",
      desc: isShipped
        ? "Tu pedido salió de nuestro centro de despacho."
        : isPaid
          ? "Preparando tu paquete para entrega en horario hábil."
          : "Se prepara en cuanto quede confirmado tu pago.",
      state: isCancelled ? "muted" : isShipped ? "done" : isPaid ? "active" : "pending",
    },
    {
      title: isShipped ? "En ruta / Entregado" : "Entrega",
      desc: isShipped
        ? order.carrier
          ? `Enviado con ${order.carrier}.`
          : "En camino a tu domicilio."
        : "Te compartiremos la guía en cuanto salga tu envío.",
      state: isCancelled ? "muted" : isShipped ? "done" : "pending",
    },
  ];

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
    <section className="card order-pass-card stage-enter" aria-label="Estado del pedido">
      {/* Digital Delivery Pass Header */}
      <div className="order-pass-head">
        <div style={{ minWidth: 0 }}>
          <div className="order-pass-meta-line">
            <span className="eyebrow">Pase de entrega · {order.customerName}</span>
            {formattedDate && <span className="order-pass-date">{formattedDate}</span>}
          </div>
          <div className="order-pass-folio tnum">{order.folio}</div>
          <div className="order-pass-badges">
            <span className={`badge ${payMeta.tone}`}>{payMeta.label}</span>
            <span className={`badge ${shipMeta.tone}`}>{shipMeta.label}</span>
          </div>
        </div>

        <div className="order-pass-right">
          <div className="order-pass-total tnum">{formatMxn(order.totalCents)}</div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyFolio}>
            {copiedFolio ? "✓ Folio copiado" : "Copiar número de orden"}
          </button>
        </div>
      </div>

      {/* Prominent Clip Payment Card when Pending Payment */}
      {canPay && order.clipUrl && (
        <div className="order-clip-highlight">
          <div className="order-clip-top">
            <div>
              <div className="eyebrow">Pago pendiente</div>
              <div style={{ fontWeight: 700, fontSize: "1.02rem", marginTop: 3 }}>
                Completa tu pago de {formatMxn(order.totalCents)} con Clip
              </div>
              <div className="field-hint">
                Enlace encriptado vía Clip. Se abrirá en una nueva pestaña.
              </div>
            </div>
            <a
              href={order.clipUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary order-clip-cta"
            >
              Pagar con Clip · {formatMxn(order.totalCents)} ↗
            </a>
          </div>

          <form onSubmit={handleUpload} className="order-proof-form">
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
              <button type="submit" className="btn btn-secondary btn-sm" disabled={uploading || !file}>
                {uploading ? `Enviando (${progress}%)…` : "Enviar comprobante"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Refined Vertical Timeline with Illuminated Nodes */}
      <div className="order-vtimeline" aria-label="Progreso del pedido">
        {timelineSteps.map((step, idx) => (
          <div key={step.title} className={`order-vnode is-${step.state}`}>
            <div className="order-vrail" aria-hidden="true">
              <span className="order-vdot" />
              {idx < timelineSteps.length - 1 && <span className="order-vline" />}
            </div>
            <div className="order-vcontent">
              <div className="order-vtitle">{step.title}</div>
              <div className="order-vdesc">{step.desc}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Carrier & 1-Tap Copy Tracking Guide */}
      {(order.fulfillmentStatus === "enviado" || order.carrier || order.trackingRef) && (
        <div className="card-subtle order-guide-box">
          <div style={{ minWidth: 0 }}>
            <div className="eyebrow">Mensajería y guía de rastreo</div>
            {order.carrier && (
              <div style={{ marginTop: 4, fontSize: "0.92rem" }}>
                Paquetería: <strong>{order.carrier}</strong>
              </div>
            )}
            {order.trackingRef && (
              <div className="tnum" style={{ marginTop: 2, fontSize: "0.92rem" }}>
                Guía: <strong className="order-guide-code">{order.trackingRef}</strong>
              </div>
            )}
          </div>
          {order.trackingRef && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyGuide}>
              {copiedGuide ? "✓ Guía copiada" : "Copiar guía"}
            </button>
          )}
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

      {/* Compact Products & Destination Summary */}
      <div className="card-subtle" style={{ display: "grid", gap: 8 }}>
        <div className="eyebrow">Resumen del pedido</div>
        {order.deliveryZone && (
          <div className="order-zone-line">
            <span className="muted">Destino:</span> <span>{order.deliveryZone}</span>
          </div>
        )}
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
          <span className="tnum">
            {order.shippingCents === 0 ? "Envío GRATIS" : formatMxn(order.shippingCents)}
          </span>
        </div>
        <div className="summary-total">
          <span>Total</span>
          <span className="tnum">{formatMxn(order.totalCents)}</span>
        </div>
      </div>
    </section>
  );
}
