import { cookies } from "next/headers";
import { query } from "./db";
import { hashPassword, hashToken, newToken, verifyPassword } from "./crypto";
import { sendMail, storeUrl } from "./mail";

const COOKIE = "belicona_admin";
const GENERIC = "Si el correo está autorizado, enviaremos instrucciones.";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function rateLimit(key: string, max = 5, windowMs = 15 * 60 * 1000): Promise<boolean> {
  const now = Date.now();
  const existing = await query<{ count: number; window_started_at: Date }>(
    "SELECT count, window_started_at FROM rate_limits WHERE key = $1",
    [key]
  );
  const row = existing.rows[0];
  if (!row || now - new Date(row.window_started_at).getTime() > windowMs) {
    await query(
      `INSERT INTO rate_limits (key, count, window_started_at) VALUES ($1, 1, now())
       ON CONFLICT (key) DO UPDATE SET count = 1, window_started_at = now()`,
      [key]
    );
    return true;
  }
  if (row.count >= max) return false;
  await query("UPDATE rate_limits SET count = count + 1 WHERE key = $1", [key]);
  return true;
}

async function issueToken(email: string, purpose: "activate" | "recover"): Promise<string> {
  const token = newToken();
  await query(
    `INSERT INTO admin_tokens (email, purpose, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + interval '24 hours')`,
    [email, purpose, hashToken(token)]
  );
  return token;
}

export async function requestActivation(emailRaw: string): Promise<string> {
  const email = normalizeEmail(emailRaw);
  if (!(await rateLimit(`activate:${email}`))) return GENERIC;
  const perm = await query<{ status: string }>("SELECT status FROM admin_permissions WHERE email = $1", [email]);
  const status = perm.rows[0]?.status;
  if (status === "authorized" || status === "invited") {
    const token = await issueToken(email, "activate");
    await query("UPDATE admin_permissions SET status = 'invited', updated_at = now() WHERE email = $1 AND status <> 'active'", [email]);
    await sendMail(
      email,
      "Activa tu acceso a la Tienda Belicona",
      `Hola.\n\nPara crear tu contraseña abre este enlace desde cualquier dispositivo:\n${storeUrl()}/admin/crear-contrasena?token=${token}\n\nEl enlace vence en 24 horas. Si no solicitaste este acceso, ignora el mensaje.\n\nBelicona`
    );
  }
  return GENERIC;
}

export async function requestRecovery(emailRaw: string): Promise<string> {
  const email = normalizeEmail(emailRaw);
  if (!(await rateLimit(`recover:${email}`))) return GENERIC;
  const perm = await query<{ status: string }>("SELECT status FROM admin_permissions WHERE email = $1", [email]);
  if (perm.rows[0]?.status === "active") {
    const token = await issueToken(email, "recover");
    await sendMail(
      email,
      "Recupera tu acceso a la Tienda Belicona",
      `Hola.\n\nPara elegir una contraseña nueva abre este enlace:\n${storeUrl()}/admin/restablecer?token=${token}\n\nEl enlace vence en 24 horas.\n\nBelicona`
    );
  }
  return GENERIC;
}

export async function inspectToken(token: string, purpose: "activate" | "recover") {
  const row = await query<{ email: string; expires_at: Date; used_at: Date | null }>(
    "SELECT email, expires_at, used_at FROM admin_tokens WHERE token_hash = $1 AND purpose = $2",
    [hashToken(token), purpose]
  );
  const item = row.rows[0];
  if (!item) return { ok: false as const, reason: "invalido" };
  if (item.used_at) return { ok: false as const, reason: "usado" };
  if (new Date(item.expires_at).getTime() < Date.now()) return { ok: false as const, reason: "vencido", email: item.email };
  return { ok: true as const, email: item.email };
}

async function createSession(userId: string): Promise<string> {
  const token = newToken();
  await query(
    "INSERT INTO admin_sessions (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '14 days')",
    [userId, hashToken(token)]
  );
  return token;
}

export async function setPasswordWithToken(
  token: string,
  purpose: "activate" | "recover",
  password: string,
  confirm: string
): Promise<{ ok: true; session: string } | { ok: false; error: string; reason?: string }> {
  if (password.length < 8) return { ok: false, error: "La contraseña debe tener al menos 8 caracteres." };
  if (password !== confirm) return { ok: false, error: "Las contraseñas no coinciden." };
  const inspected = await inspectToken(token, purpose);
  if (!inspected.ok) {
    return {
      ok: false,
      error: inspected.reason === "vencido" ? "El enlace venció. Solicita uno nuevo." : "El enlace no es válido.",
      reason: inspected.reason,
    };
  }
  const perm = await query<{ status: string }>("SELECT status FROM admin_permissions WHERE email = $1", [inspected.email]);
  const status = perm.rows[0]?.status;
  if (!status || status === "revoked" || status === "authorized") {
    return { ok: false, error: "Esta cuenta no tiene permiso administrativo activo." };
  }
  if (purpose === "activate" && status === "active") {
    return { ok: false, error: "Esta cuenta ya fue activada. Inicia sesión." };
  }
  if (purpose === "recover" && status !== "active") {
    return { ok: false, error: "Esta cuenta no tiene permiso administrativo activo." };
  }

  // Supabase Auth se usa cuando AUTH_PROVIDER=supabase y existen credenciales.
  if (process.env.AUTH_PROVIDER === "supabase" && process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { createClient } = await import("@supabase/supabase-js");
    const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const existing = await query<{ supabase_user_id: string | null }>(
      "SELECT supabase_user_id FROM admin_users WHERE email = $1",
      [inspected.email]
    );
    let supabaseId = existing.rows[0]?.supabase_user_id || null;
    if (!supabaseId) {
      const created = await admin.auth.admin.createUser({
        email: inspected.email,
        password,
        email_confirm: true,
      });
      if (created.error || !created.data.user) {
        return { ok: false, error: "No se pudo crear la contraseña." };
      }
      supabaseId = created.data.user.id;
    } else {
      const updated = await admin.auth.admin.updateUserById(supabaseId, { password });
      if (updated.error) return { ok: false, error: "No se pudo actualizar la contraseña." };
    }
    await query(
      `INSERT INTO admin_users (email, password_hash, supabase_user_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, supabase_user_id = EXCLUDED.supabase_user_id`,
      [inspected.email, hashPassword(password), supabaseId]
    );
  } else {
    await query(
      `INSERT INTO admin_users (email, password_hash)
       VALUES ($1, $2)
       ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
      [inspected.email, hashPassword(password)]
    );
  }

  const user = await query<{ id: string }>("SELECT id FROM admin_users WHERE email = $1", [inspected.email]);
  await query("UPDATE admin_tokens SET used_at = now() WHERE token_hash = $1", [hashToken(token)]);
  await query(
    "UPDATE admin_permissions SET status = 'active', user_id = $2, updated_at = now() WHERE email = $1",
    [inspected.email, user.rows[0].id]
  );
  const session = await createSession(user.rows[0].id);
  return { ok: true, session };
}

export async function login(emailRaw: string, password: string): Promise<{ ok: true; session: string } | { ok: false; error: string }> {
  const email = normalizeEmail(emailRaw);
  if (!(await rateLimit(`login:${email}`, 8))) {
    return { ok: false, error: "Demasiados intentos. Espera unos minutos." };
  }
  const perm = await query<{ status: string }>("SELECT status FROM admin_permissions WHERE email = $1", [email]);
  if (perm.rows[0]?.status !== "active") {
    return { ok: false, error: "Correo o contraseña incorrectos." };
  }
  const user = await query<{ id: string; password_hash: string | null; supabase_user_id: string | null }>(
    "SELECT id, password_hash, supabase_user_id FROM admin_users WHERE email = $1",
    [email]
  );
  const row = user.rows[0];
  if (!row) return { ok: false, error: "Correo o contraseña incorrectos." };

  if (process.env.AUTH_PROVIDER === "supabase" && process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
    const { createClient } = await import("@supabase/supabase-js");
    const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const signed = await client.auth.signInWithPassword({ email, password });
    if (signed.error) return { ok: false, error: "Correo o contraseña incorrectos." };
  } else if (!verifyPassword(password, row.password_hash)) {
    return { ok: false, error: "Correo o contraseña incorrectos." };
  }

  return { ok: true, session: await createSession(row.id) };
}

export async function logout(token: string | undefined) {
  if (!token) return;
  await query("DELETE FROM admin_sessions WHERE token_hash = $1", [hashToken(token)]);
}

export type AdminIdentity = { id: string; email: string; role: string };

export async function currentAdmin(token?: string | null): Promise<AdminIdentity | null> {
  const value = token ?? (await cookies()).get(COOKIE)?.value;
  if (!value) return null;
  const row = await query<{ id: string; email: string; role: string; status: string }>(
    `SELECT u.id, u.email, p.role, p.status
     FROM admin_sessions s
     JOIN admin_users u ON u.id = s.user_id
     JOIN admin_permissions p ON p.email = u.email
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(value)]
  );
  const admin = row.rows[0];
  if (!admin || admin.status !== "active") return null;
  return { id: admin.id, email: admin.email, role: admin.role };
}

export function sessionCookie(token: string) {
  return {
    name: COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NEXT_PUBLIC_APP_ENV === "production",
    maxAge: 60 * 60 * 24 * 14,
  };
}

export const SESSION_COOKIE = COOKIE;
export const GENERIC_AUTH_MESSAGE = GENERIC;
