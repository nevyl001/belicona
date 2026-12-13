import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import pg from "pg";

const BASE = process.env.STORE_URL || "http://127.0.0.1:3010";
const OWNER = `owner-${Date.now()}@belicona.test`;
const PASSWORD = "Belicona123!";

const jpeg = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64"
);

function cookieFrom(response: Response): string {
  const raw = response.headers.getSetCookie?.() || [];
  return raw.map((item) => item.split(";")[0]).join("; ");
}

async function api(path: string, init: RequestInit = {}, cookie = "") {
  const headers = new Headers(init.headers);
  if (cookie) headers.set("cookie", cookie);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(`${BASE}${path}`, { ...init, headers });
  const text = await response.text();
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* text */
  }
  return { response, data: data as Record<string, unknown>, cookie: cookieFrom(response) };
}

async function latestMail(to: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const list = await fetch("http://127.0.0.1:8025/api/v1/messages").then((res) => res.json()) as {
      messages: Array<{ ID: string; To: Array<{ Address: string }>; Created: string }>;
    };
    const matches = (list.messages || []).filter((item) => item.To?.some((addr) => addr.Address.toLowerCase() === to.toLowerCase()));
    const match = matches.sort((a, b) => String(b.Created).localeCompare(String(a.Created)))[0];
    if (match) {
      const full = await fetch(`http://127.0.0.1:8025/api/v1/message/${match.ID}`).then((res) => res.json()) as { Text: string };
      return full.Text || "";
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No llegó correo para ${to}`);
}

function tokenFrom(text: string): string {
  const match = text.match(/token=([A-Za-z0-9_-]+)/);
  if (!match) throw new Error(`Sin token en correo: ${text}`);
  return match[1];
}

function linkFrom(text: string): string {
  const match = text.match(/\/pedido\/([A-Za-z0-9_-]+)/);
  if (!match) throw new Error(`Sin enlace de pedido: ${text}`);
  return match[1];
}

const db = new pg.Pool({ connectionString: "postgres://postgres:belicona_dev@127.0.0.1:54329/belicona_tienda" });

test("recorrido de la tienda oficial", async (t) => {
  await db.query("DELETE FROM rate_limits");

  await t.test("A. acceso administrativo", async () => {
    execFileSync("node", ["scripts/authorize-owner.mjs", "--email", OWNER], { cwd: process.cwd() });
    execFileSync("node", ["scripts/authorize-owner.mjs", "--email", OWNER], { cwd: process.cwd() });
    const count = await db.query("SELECT count(*)::int AS n FROM admin_permissions WHERE email = $1", [OWNER]);
    assert.equal(count.rows[0].n, 1);

    const activation = await api("/api/admin/activate", { method: "POST", body: JSON.stringify({ email: OWNER }) });
    assert.equal(activation.response.status, 200);
    assert.match(String(activation.data.message), /Si el correo está autorizado/);

    const unknown = await api("/api/admin/activate", { method: "POST", body: JSON.stringify({ email: "nadie@belicona.test" }) });
    assert.equal(unknown.data.message, activation.data.message);

    const mail = await latestMail(OWNER);
    const token = tokenFrom(mail);
    const created = await api("/api/admin/password", {
      method: "POST",
      body: JSON.stringify({ token, purpose: "activate", password: PASSWORD, confirm: PASSWORD }),
    });
    assert.equal(created.response.status, 200, JSON.stringify(created.data));
    const session = created.cookie;
    const me = await api("/api/admin/session", {}, session);
    assert.equal(me.response.status, 200);

    const blocked = await api("/api/admin/products");
    assert.equal(blocked.response.status, 401);

    await api("/api/admin/logout", { method: "POST" }, session);
    const afterLogout = await api("/api/admin/session", {}, session);
    assert.equal(afterLogout.response.status, 401);

    await db.query("DELETE FROM rate_limits");
    const recover = await api("/api/admin/recover", { method: "POST", body: JSON.stringify({ email: OWNER }) });
    assert.equal(recover.response.status, 200);
    const recoverMail = await latestMail(OWNER);
    const recoverToken = tokenFrom(recoverMail);
    const reset = await api("/api/admin/password", {
      method: "POST",
      body: JSON.stringify({ token: recoverToken, purpose: "recover", password: "Belicona456!", confirm: "Belicona456!" }),
    });
    assert.equal(reset.response.status, 200, JSON.stringify(reset.data));

    const login = await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ email: OWNER, password: "Belicona456!" }),
    });
    assert.equal(login.response.status, 200);
    (globalThis as { adminCookie?: string }).adminCookie = login.cookie;
  });

  const cookie = () => (globalThis as { adminCookie?: string }).adminCookie || "";

  let articleId = "";
  let sixId = "";
  let twelveId = "";
  let twentyFourId = "";

  await t.test("B. artículo, inventario y presentaciones", async () => {
    const form = new FormData();
    form.set("name", "Maracuyá");
    form.set("description", "Lata de maracuyá");
    form.set("unitKind", "lata");
    form.set("photo", new Blob([jpeg], { type: "image/jpeg" }), "lata.jpg");
    const created = await api("/api/admin/products", { method: "POST", body: form }, cookie());
    assert.equal(created.response.status, 200, JSON.stringify(created.data));
    articleId = (created.data.article as { id: string }).id;

    const inventory = await api("/api/admin/inventory", {}, cookie());
    const row = (inventory.data.rows as Array<{ id: string; version: number }>).find((item) => item.id === articleId);
    assert.ok(row);
    const entry = await api("/api/admin/inventory", {
      method: "POST",
      body: JSON.stringify({ articleId, kind: "entrada", quantity: 30, reason: "Carga inicial", expectedVersion: row!.version }),
    }, cookie());
    assert.equal(entry.response.status, 200, JSON.stringify(entry.data));

    async function pack(size: number, price: number) {
      const createdPack = await api("/api/admin/presentations", {
        method: "POST",
        body: JSON.stringify({
          articleId,
          sku: `MAR-${size}-${Date.now()}`,
          name: `Six ${size}`,
          priceCents: price,
          components: [{ articleId, quantity: size }],
        }),
      }, cookie());
      assert.equal(createdPack.response.status, 200, JSON.stringify(createdPack.data));
      const id = (createdPack.data.presentation as { id: string }).id;
      const activated = await api("/api/admin/presentations", {
        method: "PATCH",
        body: JSON.stringify({ id, status: "active" }),
      }, cookie());
      assert.equal(activated.response.status, 200);
      return id;
    }
    sixId = await pack(6, 18000);
    twelveId = await pack(12, 34000);
    twentyFourId = await pack(24, 64000);
    // rename display: six pack name is fine
    await api("/api/admin/presentations", { method: "PATCH", body: JSON.stringify({ id: sixId, name: "Six de maracuyá" }) }, cookie());

    const published = await api(`/api/admin/products/${articleId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "published" }),
    }, cookie());
    assert.equal(published.response.status, 200);

    const catalog = await api("/api/catalog");
    const article = (catalog.data.articles as Array<{ id: string; presentations: Array<{ id: string; available: number }> }>).find((item) => item.id === articleId);
    assert.ok(article);
    const six = article!.presentations.find((item) => item.id === sixId);
    assert.equal(six?.available, 5);
  });

  await t.test("F. cobertura por código postal", async () => {
    const zones = [
      { cp: "02000", entidad: "Ciudad de México", municipio: "Azcapotzalco", feeCents: 5000, status: "activo" },
      { cp: "53000", entidad: "Estado de México", municipio: "Naucalpan", feeCents: 7000, status: "activo" },
      { cp: "53001", entidad: "Estado de México", municipio: "Naucalpan", feeCents: 7000, status: "pausado" },
      { cp: "50000", entidad: "Estado de México", municipio: "Toluca", feeCents: 9000, status: "activo" },
      { cp: "02010", entidad: "Ciudad de México", municipio: "Azcapotzalco", feeCents: 0, status: "activo" },
      { cp: "02020", entidad: "Ciudad de México", municipio: "Azcapotzalco", feeCents: null, status: "pendiente" },
    ];
    for (const zone of zones) {
      const saved = await api("/api/admin/coverage", { method: "POST", body: JSON.stringify(zone) }, cookie());
      if (zone.municipio === "Toluca") {
        assert.equal(saved.response.status, 400);
      } else {
        assert.equal(saved.response.status, 200, JSON.stringify(saved.data));
      }
    }
    const leading = await api("/api/coverage", { method: "POST", body: JSON.stringify({ cp: "02000" }) });
    assert.equal(leading.data.kind, "available");
    const edomex = await api("/api/coverage", { method: "POST", body: JSON.stringify({ cp: "53000" }) });
    assert.equal(edomex.data.kind, "available");
    const other = await api("/api/coverage", { method: "POST", body: JSON.stringify({ cp: "53001" }) });
    assert.equal(other.data.kind, "unavailable");
    const toluca = await api("/api/coverage", { method: "POST", body: JSON.stringify({ cp: "50000" }) });
    assert.equal(toluca.data.kind, "unavailable");
    const free = await api("/api/coverage", { method: "POST", body: JSON.stringify({ cp: "02010" }) });
    assert.equal(free.data.kind, "available");
    assert.equal(free.data.feeCents, 0);
    const pending = await api("/api/coverage", { method: "POST", body: JSON.stringify({ cp: "02020" }) });
    assert.equal(pending.data.kind, "unavailable");
    const activeWithoutFee = await api("/api/admin/coverage", {
      method: "POST",
      body: JSON.stringify({ cp: "02020", entidad: "CDMX", municipio: "Azcapotzalco", feeCents: null, fee: "", status: "activo" }),
    }, cookie());
    assert.equal(activeWithoutFee.response.status, 400);
    const invalid = await api("/api/coverage", { method: "POST", body: JSON.stringify({ cp: "20" }) });
    assert.equal(invalid.data.kind, "invalid");
  });

  const address = {
    name: "Ana Pérez",
    email: "ana@example.com",
    phone: "5511111111",
    street: "Aldana",
    exterior: "10",
    colonia: "Centro",
    cp: "02000",
    municipio: "Azcapotzalco",
    entidad: "Ciudad de México",
  };

  await t.test("E y G. ciclo de inventario y compra", async () => {
    const quote = await api("/api/checkout/quote", {
      method: "POST",
      body: JSON.stringify({ cp: "02000", lines: [{ presentationId: twentyFourId, quantity: 1 }] }),
    });
    assert.equal(quote.response.status, 200, JSON.stringify(quote.data));

    await api("/api/admin/coverage", {
      method: "POST",
      body: JSON.stringify({ cp: "02000", entidad: "Ciudad de México", municipio: "Azcapotzalco", feeCents: 6500, status: "activo" }),
    }, cookie());
    const changed = await api("/api/checkout", {
      method: "POST",
      body: JSON.stringify({
        idempotencyKey: `price-${Date.now()}`,
        acceptedTotalCents: quote.data.totalCents,
        acceptedShippingCents: quote.data.shippingCents,
        lines: [{ presentationId: twentyFourId, quantity: 1 }],
        address,
      }),
    });
    assert.equal(changed.response.status, 409);
    assert.equal((changed.data.details as { code?: string })?.code, "price_changed");

    await api("/api/admin/coverage", {
      method: "POST",
      body: JSON.stringify({ cp: "02000", entidad: "Ciudad de México", municipio: "Azcapotzalco", feeCents: 5000, status: "activo" }),
    }, cookie());

    const fresh = await api("/api/checkout/quote", {
      method: "POST",
      body: JSON.stringify({ cp: "02000", lines: [{ presentationId: twentyFourId, quantity: 1 }] }),
    });
    const key = `order-${Date.now()}`;
    const payload = {
      idempotencyKey: key,
      acceptedTotalCents: fresh.data.totalCents,
      acceptedShippingCents: fresh.data.shippingCents,
      lines: [{ presentationId: twentyFourId, quantity: 1 }],
      address,
    };
    const order = await api("/api/checkout", { method: "POST", body: JSON.stringify(payload) });
    assert.equal(order.response.status, 200, JSON.stringify(order.data));
    const replay = await api("/api/checkout", { method: "POST", body: JSON.stringify(payload) });
    assert.equal(replay.response.status, 200);
    assert.equal(replay.data.folio, order.data.folio);
    const conflict = await api("/api/checkout", {
      method: "POST",
      body: JSON.stringify({ ...payload, acceptedTotalCents: Number(payload.acceptedTotalCents) + 1 }),
    });
    assert.equal(conflict.response.status, 409);

    const stock = await db.query(
      "SELECT physical, reserved, paid_to_prepare, physical - reserved - paid_to_prepare AS available FROM inventory WHERE article_id = $1",
      [articleId]
    );
    assert.deepEqual(
      [stock.rows[0].physical, stock.rows[0].reserved, stock.rows[0].paid_to_prepare, Number(stock.rows[0].available)],
      [30, 24, 0, 6]
    );

    const access = String(order.data.accessToken);
    const mail = await latestMail(address.email);
    assert.equal(linkFrom(mail), access);
    const tracking = await api(`/api/orders/${access}`);
    assert.equal(tracking.data.paymentStatus, "pendiente_enlace");
    assert.match(String((await api(`/api/orders/${access}`)).data.folio), /^BEL-/);

    const folioOnly = await api(`/api/orders/${order.data.folio}`);
    assert.equal(folioOnly.response.status, 404);

    const orders = await api("/api/admin/orders?filter=pendientes_enlace", {}, cookie());
    const adminOrder = (orders.data.orders as Array<{ id: string; folio: string }>).find((item) => item.folio === order.data.folio);
    assert.ok(adminOrder);

    const badClip = await api(`/api/admin/orders/${adminOrder!.id}`, {
      method: "POST",
      body: JSON.stringify({ action: "clip", url: "http://example.com/pay" }),
    }, cookie());
    assert.equal(badClip.response.status, 400);

    const clip = await api(`/api/admin/orders/${adminOrder!.id}`, {
      method: "POST",
      body: JSON.stringify({ action: "clip", url: "https://pay.clip.mx/prueba-manual" }),
    }, cookie());
    assert.equal(clip.response.status, 200, JSON.stringify(clip.data));

    const payable = await api(`/api/orders/${access}`);
    assert.equal(payable.data.clipUrl, "https://pay.clip.mx/prueba-manual");
    assert.equal(payable.data.paymentStatus, "pendiente_pago");

    const proof = new FormData();
    proof.set("file", new Blob([jpeg], { type: "image/jpeg" }), "pago.jpg");
    const uploaded = await api(`/api/orders/${access}/proof`, { method: "POST", body: proof });
    assert.equal(uploaded.response.status, 200, JSON.stringify(uploaded.data));
    const reviewing = await api(`/api/orders/${access}`);
    assert.equal(reviewing.data.paymentStatus, "en_revision");

    const detail = await api(`/api/admin/orders/${adminOrder!.id}`, {}, cookie());
    const proofId = (detail.data.proofs as Array<{ id: string }>)[0].id;
    const stolen = await api(`/api/admin/proofs/${proofId}`);
    assert.equal(stolen.response.status, 401);

    const confirmed = await api(`/api/admin/orders/${adminOrder!.id}`, {
      method: "POST",
      body: JSON.stringify({ action: "confirm", reference: `CLIP-${Date.now()}` }),
    }, cookie());
    assert.equal(confirmed.response.status, 200, JSON.stringify(confirmed.data));
    const again = await api(`/api/admin/orders/${adminOrder!.id}`, {
      method: "POST",
      body: JSON.stringify({ action: "confirm", reference: `CLIP-${Date.now()}` }),
    }, cookie());
    assert.equal(again.response.status, 200);

    const paid = await db.query(
      "SELECT physical, reserved, paid_to_prepare, physical - reserved - paid_to_prepare AS available FROM inventory WHERE article_id = $1",
      [articleId]
    );
    assert.deepEqual(
      [paid.rows[0].physical, paid.rows[0].reserved, paid.rows[0].paid_to_prepare, Number(paid.rows[0].available)],
      [30, 0, 24, 6]
    );

    const shipped = await api(`/api/admin/orders/${adminOrder!.id}`, {
      method: "POST",
      body: JSON.stringify({ action: "dispatch", carrier: "Mensajería local", tracking: "LOC-1" }),
    }, cookie());
    assert.equal(shipped.response.status, 200, JSON.stringify(shipped.data));
    const shippedAgain = await api(`/api/admin/orders/${adminOrder!.id}`, {
      method: "POST",
      body: JSON.stringify({ action: "dispatch", carrier: "Mensajería local", tracking: "LOC-1" }),
    }, cookie());
    assert.equal(shippedAgain.response.status, 200);

    const done = await db.query(
      "SELECT physical, reserved, paid_to_prepare, physical - reserved - paid_to_prepare AS available FROM inventory WHERE article_id = $1",
      [articleId]
    );
    assert.deepEqual(
      [done.rows[0].physical, done.rows[0].reserved, done.rows[0].paid_to_prepare, Number(done.rows[0].available)],
      [6, 0, 0, 6]
    );
    (globalThis as { lastAccess?: string }).lastAccess = access;
  });

  await t.test("C y D. concurrencia y paquete mixto", async () => {
    const inventory = await api("/api/admin/inventory", {}, cookie());
    const row = (inventory.data.rows as Array<{ id: string; version: number; physical: number }>).find((item) => item.id === articleId)!;
    const corrected = await api("/api/admin/inventory", {
      method: "POST",
      body: JSON.stringify({ articleId, kind: "correccion", quantity: 24, reason: "Preparar prueba de concurrencia", expectedVersion: row.version }),
    }, cookie());
    assert.equal(corrected.response.status, 200, JSON.stringify(corrected.data));

    const quote = await api("/api/checkout/quote", {
      method: "POST",
      body: JSON.stringify({ cp: "02000", lines: [{ presentationId: twentyFourId, quantity: 1 }] }),
    });
    const make = (key: string, email: string) =>
      api("/api/checkout", {
        method: "POST",
        body: JSON.stringify({
          idempotencyKey: key,
          acceptedTotalCents: quote.data.totalCents,
          acceptedShippingCents: quote.data.shippingCents,
          lines: [{ presentationId: twentyFourId, quantity: 1 }],
          address: { ...address, email },
        }),
      });
    const [one, two] = await Promise.all([
      make(`race-a-${Date.now()}`, "uno@example.com"),
      make(`race-b-${Date.now()}`, "dos@example.com"),
    ]);
    const statuses = [one.response.status, two.response.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    const winner = one.response.status === 200 ? one : two;
    const list = await api("/api/admin/orders", {}, cookie());
    const winnerOrder = (list.data.orders as Array<{ id: string; folio: string }>).find((item) => item.folio === winner.data.folio)!;
    const cancelled = await api(`/api/admin/orders/${winnerOrder.id}`, {
      method: "POST",
      body: JSON.stringify({ action: "cancel" }),
    }, cookie());
    assert.equal(cancelled.response.status, 200, JSON.stringify(cancelled.data));

    const otherForm = new FormData();
    otherForm.set("name", "Pepino Limón");
    otherForm.set("description", "Lata de pepino");
    otherForm.set("unitKind", "lata");
    const other = await api("/api/admin/products", { method: "POST", body: otherForm }, cookie());
    const otherId = (other.data.article as { id: string }).id;
    const inv = await api("/api/admin/inventory", {}, cookie());
    const otherRow = (inv.data.rows as Array<{ id: string; version: number }>).find((item) => item.id === otherId)!;
    await api("/api/admin/inventory", {
      method: "POST",
      body: JSON.stringify({ articleId: otherId, kind: "entrada", quantity: 2, reason: "Pocas latas", expectedVersion: otherRow.version }),
    }, cookie());
    const mara = (await api("/api/admin/inventory", {}, cookie())).data.rows as Array<{ id: string; version: number }>;
    const maraRow = mara.find((item) => item.id === articleId)!;
    await api("/api/admin/inventory", {
      method: "POST",
      body: JSON.stringify({ articleId, kind: "correccion", quantity: 24, reason: "Base mixta", expectedVersion: maraRow.version }),
    }, cookie());

    const mixed = await api("/api/admin/presentations", {
      method: "POST",
      body: JSON.stringify({
        articleId,
        sku: `MIX-${Date.now()}`,
        name: "Mixto",
        priceCents: 20000,
        components: [
          { articleId, quantity: 2 },
          { articleId: otherId, quantity: 4 },
        ],
      }),
    }, cookie());
    const mixedId = (mixed.data.presentation as { id: string }).id;
    await api("/api/admin/presentations", { method: "PATCH", body: JSON.stringify({ id: mixedId, status: "active" }) }, cookie());
    await api(`/api/admin/products/${otherId}`, { method: "PATCH", body: JSON.stringify({ status: "published" }) }, cookie());

    const before = await db.query("SELECT article_id, physical, reserved FROM inventory WHERE article_id = ANY($1::uuid[]) ORDER BY article_id", [[articleId, otherId]]);
    const mixedQuote = await api("/api/checkout/quote", {
      method: "POST",
      body: JSON.stringify({ cp: "02000", lines: [{ presentationId: mixedId, quantity: 1 }] }),
    });
    const failed = await api("/api/checkout", {
      method: "POST",
      body: JSON.stringify({
        idempotencyKey: `mix-${Date.now()}`,
        acceptedTotalCents: mixedQuote.data.totalCents,
        acceptedShippingCents: mixedQuote.data.shippingCents,
        lines: [{ presentationId: mixedId, quantity: 1 }],
        address: { ...address, email: "mix@example.com" },
      }),
    });
    assert.equal(failed.response.status, 409, JSON.stringify(failed.data));
    const after = await db.query("SELECT article_id, physical, reserved FROM inventory WHERE article_id = ANY($1::uuid[]) ORDER BY article_id", [[articleId, otherId]]);
    assert.deepEqual(after.rows, before.rows);

    const comboQuote = await api("/api/checkout/quote", {
      method: "POST",
      body: JSON.stringify({
        cp: "02000",
        lines: [
          { presentationId: sixId, quantity: 2 },
          { presentationId: twelveId, quantity: 1 },
        ],
      }),
    });
    assert.equal(comboQuote.response.status, 200, JSON.stringify(comboQuote.data));
    const combo = await api("/api/checkout", {
      method: "POST",
      body: JSON.stringify({
        idempotencyKey: `combo-${Date.now()}`,
        acceptedTotalCents: comboQuote.data.totalCents,
        acceptedShippingCents: comboQuote.data.shippingCents,
        lines: [
          { presentationId: sixId, quantity: 2 },
          { presentationId: twelveId, quantity: 1 },
        ],
        address: { ...address, email: "combo@example.com" },
      }),
    });
    assert.equal(combo.response.status, 200, JSON.stringify(combo.data));
    const consumed = await db.query("SELECT reserved FROM inventory WHERE article_id = $1", [articleId]);
    assert.equal(consumed.rows[0].reserved, 24);
  });

  await t.test("H. saldo concurrente y aislamiento", async () => {
    const inventory = await api("/api/admin/inventory", {}, cookie());
    const row = (inventory.data.rows as Array<{ id: string; version: number }>).find((item) => item.id === articleId)!;
    const first = await api("/api/admin/inventory", {
      method: "POST",
      body: JSON.stringify({ articleId, kind: "entrada", quantity: 1, reason: "Admin uno", expectedVersion: row.version }),
    }, cookie());
    assert.equal(first.response.status, 200, JSON.stringify(first.data));
    const second = await api("/api/admin/inventory", {
      method: "POST",
      body: JSON.stringify({ articleId, kind: "entrada", quantity: 1, reason: "Admin dos", expectedVersion: row.version }),
    }, cookie());
    assert.equal(second.response.status, 409);
    assert.ok(second.data.current);

    const access = (globalThis as { lastAccess?: string }).lastAccess;
    if (access) {
      const other = await api("/api/orders/token-falso");
      assert.equal(other.response.status, 404);
    }
  });

  await db.end();
});
