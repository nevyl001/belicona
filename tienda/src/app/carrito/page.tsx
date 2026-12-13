"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

type Line = {
  presentationId: string;
  quantity: number;
  name: string;
  presentationName: string;
  priceCents: number;
  photoUrl: string | null;
};

type Quote = {
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  coverage: { zone: string; feeCents: number; message: string };
  lines: Array<{ presentationId: string; unitPriceCents: number }>;
};

function money(cents: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(cents / 100);
}

function loadCart(): Line[] {
  try {
    return JSON.parse(localStorage.getItem("belicona_cart_v1") || "[]");
  } catch {
    return [];
  }
}

export default function CartPage() {
  const [lines, setLines] = useState<Line[]>([]);
  const [cp, setCp] = useState("");
  const [coverage, setCoverage] = useState<Record<string, unknown> | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [step, setStep] = useState<"cp" | "address">("cp");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ folio: string; accessToken: string | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const requestSeq = useRef(0);
  const [address, setAddress] = useState({
    name: "",
    email: "",
    phone: "",
    street: "",
    exterior: "",
    interior: "",
    colonia: "",
    municipio: "",
    entidad: "",
    references: "",
  });

  useEffect(() => {
    setLines(loadCart());
    const savedCp = localStorage.getItem("belicona_cp_v1");
    if (savedCp) setCp(savedCp);
  }, []);

  function persist(next: Line[]) {
    setLines(next);
    localStorage.setItem("belicona_cart_v1", JSON.stringify(next));
    setQuote(null);
    setCoverage(null);
    setStep("cp");
  }

  const subtotal = useMemo(() => lines.reduce((sum, line) => sum + line.priceCents * line.quantity, 0), [lines]);

  async function checkCp() {
    const seq = ++requestSeq.current;
    setError("");
    setQuote(null);
    setCoverage(null);
    localStorage.setItem("belicona_cp_v1", cp);
    const response = await fetch("/api/coverage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cp }),
    });
    const data = await response.json().catch(() => ({ kind: "error", message: "No pudimos consultar la cobertura. Intenta de nuevo." }));
    if (seq !== requestSeq.current) return;
    setCoverage(data);
    if (data.kind === "available") {
      const quoted = await fetch("/api/checkout/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cp,
          lines: lines.map((line) => ({ presentationId: line.presentationId, quantity: line.quantity })),
        }),
      });
      const quoteData = await quoted.json();
      if (seq !== requestSeq.current) return;
      if (!quoted.ok) {
        setError(quoteData.error || "No se pudo cotizar.");
        return;
      }
      setQuote(quoteData);
    }
  }

  async function buy(accepted?: { total: number; shipping: number }) {
    if (!quote) return;
    setBusy(true);
    setError("");
    const key = localStorage.getItem("belicona_checkout_key") || crypto.randomUUID();
    localStorage.setItem("belicona_checkout_key", key);
    const quotedPrices: Record<string, number> = {};
    for (const line of quote.lines) quotedPrices[line.presentationId] = line.unitPriceCents;
    const response = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: key,
        acceptedTotalCents: accepted?.total ?? quote.totalCents,
        acceptedShippingCents: accepted?.shipping ?? quote.shippingCents,
        quotedPrices,
        lines: lines.map((line) => ({ presentationId: line.presentationId, quantity: line.quantity })),
        address: { ...address, cp },
      }),
    });
    const data = await response.json();
    setBusy(false);
    if (response.status === 409 && data.details?.code === "price_changed" && data.details.quote) {
      setQuote((prev) => (prev ? { ...prev, ...data.details.quote } : data.details.quote));
      setError("El precio del producto o del envío cambió. Revisa el nuevo total y acéptalo para continuar.");
      return;
    }
    if (!response.ok) {
      setError(data.error || "No se pudo crear el pedido.");
      return;
    }
    localStorage.removeItem("belicona_cart_v1");
    localStorage.removeItem("belicona_checkout_key");
    setDone({ folio: data.folio, accessToken: data.accessToken });
  }

  if (done) {
    return (
      <main className="wrap">
        <header className="top">
          <img src="/brand/logo-belicona.webp" alt="Belicona" />
          <nav>
            <Link href="/">Catálogo</Link>
            <Link href="/seguir">Seguir mi pedido</Link>
          </nav>
        </header>
        <section className="hero stack">
          <h1>Pedido {done.folio}</h1>
          <p>Recibimos tu pedido. Te avisaremos por correo cuando puedas pagarlo.</p>
          <p>Guarda este número. Con él y tu correo podrás consultar tu pedido.</p>
          <button
            className="btn secondary"
            type="button"
            onClick={() => {
              const folio = done.folio;
              const fallback = () => {
                const area = document.createElement("textarea");
                area.value = folio;
                area.setAttribute("readonly", "");
                area.style.position = "fixed";
                area.style.left = "-9999px";
                document.body.appendChild(area);
                area.select();
                const ok = document.execCommand("copy");
                area.remove();
                setCopied(ok);
              };
              if (navigator.clipboard?.writeText) {
                void navigator.clipboard.writeText(folio).then(() => setCopied(true)).catch(fallback);
              } else {
                fallback();
              }
            }}
          >
            Copiar número de orden
          </button>
          {copied ? <p className="notice ok">Número de orden copiado.</p> : null}
          {done.accessToken ? (
            <p>
              <Link className="btn" href={`/pedido/${done.accessToken}`}>Ver mi pedido</Link>
            </p>
          ) : null}
          <p>
            <Link href="/seguir">Seguir mi pedido</Link>
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="wrap">
      <header className="top">
        <img src="/brand/logo-belicona.webp" alt="Belicona" />
        <nav>
          <Link href="/">Catálogo</Link>
          <Link href="/seguir">Seguir mi pedido</Link>
        </nav>
      </header>
      <section className="hero">
        <h1>Carrito</h1>
        {lines.length === 0 ? <p className="muted">Tu carrito está vacío.</p> : null}
        <div className="stack">
          {lines.map((line) => (
            <div className="line" key={line.presentationId}>
              {line.photoUrl ? <img src={line.photoUrl} alt="" /> : <div />}
              <div>
                <strong>{line.name}</strong>
                <div className="muted">{line.presentationName} · {money(line.priceCents)}</div>
                <div className="row">
                  <button className="btn secondary" onClick={() => persist(lines.map((item) => item.presentationId === line.presentationId ? { ...item, quantity: Math.max(1, item.quantity - 1) } : item))}>-</button>
                  <span>{line.quantity}</span>
                  <button className="btn secondary" onClick={() => persist(lines.map((item) => item.presentationId === line.presentationId ? { ...item, quantity: item.quantity + 1 } : item))}>+</button>
                  <button className="btn ghost" onClick={() => persist(lines.filter((item) => item.presentationId !== line.presentationId))}>Eliminar</button>
                </div>
              </div>
              <strong>{money(line.priceCents * line.quantity)}</strong>
            </div>
          ))}
        </div>
        <p>Subtotal {money(subtotal)}</p>
      </section>

      {lines.length > 0 && step === "cp" ? (
        <section className="card">
          <h2>¿Tenemos envío a tu domicilio?</h2>
          <label className="field">
            <span>Código postal</span>
            <input value={cp} onChange={(event) => { setCp(event.target.value); setCoverage(null); setQuote(null); }} inputMode="numeric" maxLength={5} />
          </label>
          <button className="btn" onClick={() => void checkCp()}>Consultar cobertura</button>
          {coverage?.kind === "invalid" ? <p className="error">{String(coverage.message)}</p> : null}
          {coverage?.kind === "error" ? <p className="error">{String(coverage.message)}</p> : null}
          {coverage?.kind === "unavailable" ? (
            <div className="notice">
              <p>Todavía no contamos con envío a este código postal</p>
              <div className="row">
                <button className="btn secondary" onClick={() => { setCp(""); setCoverage(null); }}>Probar otro código postal</button>
                <a className="btn secondary" href="https://www.belicona.mx/shop">Ver puntos de venta</a>
              </div>
            </div>
          ) : null}
          {coverage?.kind === "available" && quote ? (
            <div className="notice ok">
              <p>¡Sí contamos con envío en tu zona! Realiza tu compra.</p>
              <p>Zona: {quote.coverage.zone}</p>
              <p>Envío: {money(quote.shippingCents)}</p>
              <p>Subtotal: {money(quote.subtotalCents)}</p>
              <p>Total: {money(quote.totalCents)}</p>
              <button className="btn" onClick={() => setStep("address")}>Continuar con mi compra</button>
            </div>
          ) : null}
          {error ? <p className="error">{error}</p> : null}
        </section>
      ) : null}

      {step === "address" && quote ? (
        <section className="card" style={{ marginBottom: 40 }}>
          <h2>Datos de entrega</h2>
          {(
            [
              ["name", "Nombre de quien recibe"],
              ["email", "Correo"],
              ["phone", "Teléfono"],
              ["street", "Calle"],
              ["exterior", "Número exterior"],
              ["interior", "Número interior (opcional)"],
              ["colonia", "Colonia"],
              ["municipio", "Alcaldía o municipio"],
              ["entidad", "Entidad"],
              ["references", "Referencias (opcional)"],
            ] as const
          ).map(([key, label]) => (
            <label className="field" key={key}>
              <span>{label}</span>
              <input value={address[key]} onChange={(event) => setAddress((prev) => ({ ...prev, [key]: event.target.value }))} />
            </label>
          ))}
          <p className="muted">Código postal: {cp}</p>
          <p>Total: {money(quote.totalCents)}</p>
          {error ? <p className="error">{error}</p> : null}
          {error.includes("cambió") ? (
            <button className="btn" disabled={busy} onClick={() => void buy({ total: quote.totalCents, shipping: quote.shippingCents })}>
              Aceptar nuevo total y comprar
            </button>
          ) : (
            <button className="btn" disabled={busy} onClick={() => void buy()}>Comprar</button>
          )}
        </section>
      ) : null}
    </main>
  );
}
