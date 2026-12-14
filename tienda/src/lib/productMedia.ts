export interface FlavorTheme {
  id: string;
  label: string;
  accentHex: string;
  auraBg: string;
  auraEdge: string;
  badgeBg: string;
  badgeBorder: string;
}

export interface ResolvedProductMedia {
  primaryUrl: string;
  secondaryEditorialUrl: string | null;
  isIndividualCanPhoto: boolean;
  missingIndividualNote: string | null;
}

export interface FormattedPresentation {
  shortLabel: string;
  detailLabel: string;
  isPack: boolean;
  unitCount: number | null;
}

export interface CommercialCopy {
  title: string;
  description: string;
  notes: string[];
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function slugForArticle(name: string, id?: string): string {
  const norm = normalize(name);
  if (norm.includes("maracuy")) return "maracuya";
  if (norm.includes("pepino")) return "pepino-limon";
  if (norm.includes("cantarito")) return "cantarito";
  if (norm.includes("pina") || norm.includes("coco")) return "pina-coco";
  if (norm.includes("mixt")) return "pack-mixto";
  const base = norm.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return base || id || "producto";
}

export function resolveCommercialCopy(name: string, description: string | null | undefined): CommercialCopy {
  const rawName = (name || "").trim();
  const rawDesc = (description || "").trim();
  const normName = normalize(rawName);
  const normDesc = normalize(rawDesc);

  let title = rawName;
  if (normName.includes("preview")) {
    const cleaned = rawName.replace(/\s*preview\b/gi, "").trim();
    title = cleaned.toLowerCase().startsWith("belicona")
      ? cleaned
      : `Belicona ${cleaned || "Maracuyá"}`;
  } else if (
    !normName.startsWith("belicona") &&
    (normName.includes("maracuy") ||
      normName.includes("pepino") ||
      normName.includes("cantarito") ||
      normName.includes("pina"))
  ) {
    title = `Belicona ${rawName}`;
  }

  let nextDesc = rawDesc;
  if (!rawDesc || normDesc.includes("preview")) {
    if (normName.includes("maracuy")) {
      nextDesc =
        "Destilado 100% de agave azul infusionado con pulpa natural de maracuyá. Cítrica, intensa y lista para tomar bien fría.";
    } else if (normName.includes("pepino") || normName.includes("limon")) {
      nextDesc =
        "Destilado 100% de agave azul con pepino fresco y limón natural. Refrescante, herbal y ligera desde el primer sorbo.";
    } else if (normName.includes("cantarito")) {
      nextDesc =
        "Inspirado en la tradición mexicana con pulpa de toronja, naranja y limón natural sobre destilado 100% de agave azul.";
    } else if (normName.includes("pina") || normName.includes("coco")) {
      nextDesc =
        "Edición limitada tropical con mezcla de piña madura y crema suave de coco balanceada con destilado 100% de agave azul.";
    } else {
      nextDesc =
        "Bebida preparada con destilado 100% de agave azul y pulpa natural. 5.0% Alc. Vol., lista para disfrutar bien fría.";
    }
  }

  let notes = ["Sírvela bien fría", "Fruta natural", "Envío a domicilio"];
  if (normName.includes("maracuy")) {
    notes = ["Maracuyá natural", "Cítrica intensa", "5.0% Alc. Vol."];
  } else if (normName.includes("pepino")) {
    notes = ["Pepino y limón", "Frescura ligera", "5.0% Alc. Vol."];
  } else if (normName.includes("cantarito")) {
    notes = ["Cítricos mexicanos", "Receta clásica", "5.0% Alc. Vol."];
  } else if (normName.includes("pina") || normName.includes("coco")) {
    notes = ["Edición limitada", "Piña y coco", "5.0% Alc. Vol."];
  }

  return { title, description: nextDesc, notes };
}

export function resolveFlavorTheme(name: string): FlavorTheme {
  const norm = normalize(name);
  if (norm.includes("maracuy")) {
    return {
      id: "maracuya",
      label: "Maracuyá",
      accentHex: "#D4AF37",
      auraBg:
        "radial-gradient(circle at 50% 45%, rgba(212, 175, 55, 0.22) 0%, rgba(225, 29, 72, 0.08) 46%, rgba(8, 8, 10, 0) 76%)",
      auraEdge: "rgba(212, 175, 55, 0.34)",
      badgeBg: "rgba(212, 175, 55, 0.14)",
      badgeBorder: "rgba(212, 175, 55, 0.36)",
    };
  }
  if (norm.includes("pepino") || norm.includes("limon")) {
    return {
      id: "pepino-limon",
      label: "Pepino-Limón",
      accentHex: "#34D399",
      auraBg:
        "radial-gradient(circle at 50% 45%, rgba(52, 211, 153, 0.22) 0%, rgba(16, 185, 129, 0.08) 46%, rgba(8, 8, 10, 0) 76%)",
      auraEdge: "rgba(52, 211, 153, 0.34)",
      badgeBg: "rgba(52, 211, 153, 0.14)",
      badgeBorder: "rgba(52, 211, 153, 0.36)",
    };
  }
  if (norm.includes("cantarito")) {
    return {
      id: "cantarito",
      label: "Cantarito",
      accentHex: "#F43F5E",
      auraBg:
        "radial-gradient(circle at 50% 45%, rgba(244, 63, 94, 0.24) 0%, rgba(212, 175, 55, 0.09) 46%, rgba(8, 8, 10, 0) 76%)",
      auraEdge: "rgba(244, 63, 94, 0.34)",
      badgeBg: "rgba(244, 63, 94, 0.14)",
      badgeBorder: "rgba(244, 63, 94, 0.36)",
    };
  }
  if (norm.includes("pina") || norm.includes("coco")) {
    return {
      id: "pina-coco",
      label: "Piña-Coco",
      accentHex: "#EAB308",
      auraBg:
        "radial-gradient(circle at 50% 45%, rgba(234, 179, 8, 0.2) 0%, rgba(52, 211, 153, 0.08) 46%, rgba(8, 8, 10, 0) 76%)",
      auraEdge: "rgba(234, 179, 8, 0.32)",
      badgeBg: "rgba(234, 179, 8, 0.14)",
      badgeBorder: "rgba(234, 179, 8, 0.34)",
    };
  }
  return {
    id: "belicona",
    label: "Belicona",
    accentHex: "#D4AF37",
    auraBg:
      "radial-gradient(circle at 50% 45%, rgba(212, 175, 55, 0.16) 0%, rgba(8, 8, 10, 0) 75%)",
    auraEdge: "rgba(212, 175, 55, 0.28)",
    badgeBg: "rgba(212, 175, 55, 0.12)",
    badgeBorder: "rgba(212, 175, 55, 0.30)",
  };
}

export function resolveProductMedia(
  articleName: string,
  photoPath: string | null | undefined,
  photoUrl?: string | null
): ResolvedProductMedia {
  const norm = normalize(articleName);
  const raw = (photoUrl || photoPath || "").trim();
  const hasCustomMedia =
    Boolean(raw) && !raw.endsWith("/sabores.webp") && raw !== "/productos/sabores.webp";

  if (hasCustomMedia) {
    const resolved = raw.startsWith("/") || raw.startsWith("http") ? raw : `/api/media/${raw}`;
    return {
      primaryUrl: resolved,
      secondaryEditorialUrl: "/productos/sabores.webp",
      isIndividualCanPhoto: true,
      missingIndividualNote: null,
    };
  }

  if (norm.includes("maracuy")) {
    return {
      primaryUrl: "/productos/m1.webp",
      secondaryEditorialUrl: "/productos/sabores.webp",
      isIndividualCanPhoto: true,
      missingIndividualNote: null,
    };
  }
  if (norm.includes("pepino")) {
    return {
      primaryUrl: "/productos/p2.webp",
      secondaryEditorialUrl: "/productos/sabores.webp",
      isIndividualCanPhoto: true,
      missingIndividualNote: null,
    };
  }
  if (norm.includes("cantarito")) {
    return {
      primaryUrl: "/productos/c1.webp",
      secondaryEditorialUrl: "/productos/sabores.webp",
      isIndividualCanPhoto: true,
      missingIndividualNote: null,
    };
  }
  if (norm.includes("pina") || norm.includes("coco")) {
    return {
      primaryUrl: "/productos/pina-coco.webp",
      secondaryEditorialUrl: "/productos/sabores.webp",
      isIndividualCanPhoto: true,
      missingIndividualNote: null,
    };
  }
  if (norm.includes("mixt")) {
    return {
      primaryUrl: "/productos/pack-6.png",
      secondaryEditorialUrl: "/productos/sabores.webp",
      isIndividualCanPhoto: true,
      missingIndividualNote: null,
    };
  }

  return {
    primaryUrl: raw || "/productos/sabores.webp",
    secondaryEditorialUrl: null,
    isIndividualCanPhoto: false,
    missingIndividualNote: null,
  };
}

export function adminPhotoSrc(photoPath: string | null | undefined): string {
  const p = (photoPath || "").trim();
  if (!p) return "/productos/m1.webp";
  if (p.startsWith("/")) return p;
  return `/api/media/${p}`;
}

export function formatPresentationChip(name: string, unitLabel = "lata"): FormattedPresentation {
  const norm = normalize(name);
  const cleanUnit = unitLabel?.trim() || "lata";

  if (norm.includes("mixt")) {
    const numMatch = norm.match(/\b(\d+)\b/);
    return {
      shortLabel: numMatch ? `Mixto ${numMatch[1]}` : name,
      detailLabel: "Paquete mixto",
      isPack: true,
      unitCount: numMatch ? Number(numMatch[1]) : null,
    };
  }

  if (/\bsix\b/.test(norm) || /\b6\b/.test(norm)) {
    return {
      shortLabel: "6 latas",
      detailLabel: "Paquete de 6 latas · 355 ml c/u",
      isPack: true,
      unitCount: 6,
    };
  }

  const numMatch = norm.match(/\b(12|24|48|4|8|18|36)\b/);
  if (numMatch) {
    const qty = Number(numMatch[1]);
    return {
      shortLabel: `${qty} latas`,
      detailLabel: `Paquete de ${qty} latas · 355 ml c/u`,
      isPack: true,
      unitCount: qty,
    };
  }

  if (norm.includes("pieza") || norm.includes("individual") || norm.includes("unit") || /\b1\b/.test(norm)) {
    return {
      shortLabel: `Por ${cleanUnit}`,
      detailLabel: `Artículo por ${cleanUnit} · 355 ml`,
      isPack: false,
      unitCount: 1,
    };
  }

  return {
    shortLabel: name,
    detailLabel: `Presentación · ${name}`,
    isPack: norm.includes("caja") || norm.includes("pack"),
    unitCount: null,
  };
}

export interface PackPriceInput {
  priceCents: number;
  name: string;
  soldOut?: boolean;
  available?: number;
}

export function computeBaseUnitCents(
  presentations: PackPriceInput[],
  unitLabel = "lata"
): number | null {
  const candidates = presentations
    .map((p) => {
      const chip = formatPresentationChip(p.name, unitLabel);
      return chip.unitCount && chip.unitCount > 0
        ? { count: chip.unitCount, unitPrice: p.priceCents / chip.unitCount }
        : null;
    })
    .filter((x): x is { count: number; unitPrice: number } => Boolean(x))
    .sort((a, b) => a.count - b.count);
  return candidates[0]?.unitPrice ?? null;
}

export function computePackMetrics(
  pres: PackPriceInput,
  baseUnitCents: number | null,
  unitLabel = "lata"
) {
  const chip = formatPresentationChip(pres.name, unitLabel);
  const isOut = Boolean(pres.soldOut || (pres.available ?? 0) <= 0);
  const unitCents =
    chip.unitCount && chip.unitCount > 1
      ? Math.round(pres.priceCents / chip.unitCount)
      : null;

  let savingsPesos = 0;
  if (
    !isOut &&
    baseUnitCents &&
    chip.unitCount &&
    chip.unitCount > 1 &&
    pres.priceCents < baseUnitCents * chip.unitCount
  ) {
    savingsPesos = Math.round((baseUnitCents * chip.unitCount - pres.priceCents) / 100);
  }

  return { chip, isOut, unitCents, savingsPesos };
}
