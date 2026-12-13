import fs from "node:fs/promises";
import path from "node:path";
import { newToken } from "./crypto";
import { query } from "./db";

function useDatabaseStorage() {
  return process.env.STORAGE_BACKEND === "postgres" || Boolean(process.env.VERCEL);
}

const ALLOWED = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["application/pdf", "pdf"],
]);

export const PROOF_MAX_BYTES = 8 * 1024 * 1024;
export const PHOTO_MAX_BYTES = 6 * 1024 * 1024;

function rootDir(): string {
  return path.resolve(process.cwd(), process.env.STORAGE_DIR || "./storage");
}

export function detectMime(buffer: Buffer, declared: string): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "image/png";
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buffer.length >= 4 && buffer.toString("ascii", 0, 4) === "%PDF") return "application/pdf";
  if (ALLOWED.has(declared)) return null;
  return null;
}

export async function savePrivateFile(
  folder: "photos" | "proofs",
  buffer: Buffer,
  mime: string
): Promise<string> {
  const ext = ALLOWED.get(mime);
  if (!ext) throw new Error("Tipo de archivo no permitido");
  const relative = path.posix.join(folder, `${newToken(12)}.${ext}`);
  if (useDatabaseStorage()) {
    await query("INSERT INTO stored_files (path, mime, bytes) VALUES ($1, $2, $3)", [relative, mime, buffer]);
    return relative;
  }
  const absolute = path.join(rootDir(), relative);
  await fs.mkdir(path.dirname(absolute), { recursive: true });
  await fs.writeFile(absolute, buffer);
  return relative;
}

export async function readPrivateFile(relative: string): Promise<Buffer> {
  if (useDatabaseStorage()) {
    const row = await query<{ bytes: Buffer }>("SELECT bytes FROM stored_files WHERE path = $1", [relative]);
    if (!row.rows[0]) throw new Error("Archivo no encontrado");
    return Buffer.from(row.rows[0].bytes);
  }
  const absolute = path.resolve(rootDir(), relative);
  if (!absolute.startsWith(rootDir())) throw new Error("Ruta inválida");
  return fs.readFile(absolute);
}

export function mimeFromPath(relative: string): string {
  if (relative.endsWith(".png")) return "image/png";
  if (relative.endsWith(".webp")) return "image/webp";
  if (relative.endsWith(".pdf")) return "application/pdf";
  return "image/jpeg";
}
