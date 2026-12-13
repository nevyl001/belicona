import pg from "pg";
import { loadEnv } from "./load-env.mjs";

loadEnv();

function arg(name) {
  const idx = process.argv.indexOf(name);
  if (idx >= 0) return process.argv[idx + 1];
  const prefixed = process.argv.find((item) => item.startsWith(`${name}=`));
  return prefixed ? prefixed.slice(name.length + 1) : "";
}

const email = (arg("--email") || process.env.OWNER_EMAIL || "").trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Uso: npm run authorize-owner -- --email yk@tudominio.com");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query(
  `INSERT INTO admin_permissions (email, role, status)
   VALUES ($1, 'owner', 'authorized')
   ON CONFLICT (email) DO UPDATE
   SET role = 'owner',
       status = CASE
         WHEN admin_permissions.status = 'active' THEN 'active'
         WHEN admin_permissions.status = 'revoked' THEN 'authorized'
         ELSE admin_permissions.status
       END,
       updated_at = now()`,
  [email]
);
const row = await client.query("SELECT email, role, status FROM admin_permissions WHERE email = $1", [email]);
await client.end();
console.log("Propietario autorizado:", row.rows[0]);
