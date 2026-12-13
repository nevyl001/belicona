import { mimeFromPath, readPrivateFile } from "@/lib/storage";

export async function GET(_request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const relative = path.map(decodeURIComponent).join("/");
  if (!relative.startsWith("photos/")) return new Response("No encontrado", { status: 404 });
  try {
    const buffer = await readPrivateFile(relative);
    return new Response(buffer, {
      headers: { "Content-Type": mimeFromPath(relative), "Cache-Control": "public, max-age=3600" },
    });
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
}
