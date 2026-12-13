import { publicCatalog, publicPhotoUrl } from "@/lib/catalog";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const catalog = await publicCatalog();
  return json({
    articles: catalog.map((article) => ({
      ...article,
      photoUrl: publicPhotoUrl(article.photoPath),
    })),
  });
}
