"use client";

import { FREE_SHIPPING_THRESHOLD_CENTS } from "@/lib/coverageRules";
import { formatMxn } from "@/lib/money";

export function FreeShippingBar({
  subtotalCents,
  isOutsideCdmx = false,
}: {
  subtotalCents: number;
  isOutsideCdmx?: boolean;
}) {
  const safeSubtotal = Math.max(0, subtotalCents);
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD_CENTS - safeSubtotal);
  const pct = Math.min(100, Math.round((safeSubtotal / FREE_SHIPPING_THRESHOLD_CENTS) * 100));
  const qualifies = remaining === 0;

  return (
    <div
      className={`free-ship-card ${qualifies && !isOutsideCdmx ? "is-qualified" : ""}`}
      aria-live="polite"
    >
      <div className="free-ship-row">
        <span className="free-ship-copy">
          {qualifies ? (
            isOutsideCdmx ? (
              <>
                Tu pedido supera <strong className="tnum">{formatMxn(FREE_SHIPPING_THRESHOLD_CENTS)}</strong>; el envío gratis aplica únicamente en <strong>CDMX</strong>.
              </>
            ) : (
              <>
                ¡Felicidades! Tu pedido califica para <strong>Envío GRATIS en CDMX</strong>
              </>
            )
          ) : (
            <>
              Agrega <strong className="tnum">{formatMxn(remaining)} MXN</strong> más y obtén{" "}
              <strong>Envío GRATIS en CDMX</strong>
            </>
          )}
        </span>
        <span className="free-ship-pct tnum">{pct}%</span>
      </div>

      <div
        className="free-ship-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Progreso hacia envío gratis en CDMX"
      >
        <div
          className={`free-ship-fill ${qualifies && !isOutsideCdmx ? "is-qualified" : ""}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
