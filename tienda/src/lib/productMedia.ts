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
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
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
  } else if (normName === "maracuya") {
    title = "Belicona Maracuyá";
  }

  let nextDesc = rawDesc;
  if (!rawDesc || normDesc.includes("preview")) {
    if (normName.includes("maracuy")) {
      nextDesc =
        "Destilado 100% de agave azul infusionado con pulpa natural de maracuyá. Cítrica, intensa y lista para tomar bien fría.";
    } else if (normName.includes("pepino") || normName.includes("limon")) {
      nextDesc =
        "Destilado 100% de agave azul con pepino fresco y un toque ácido de limón natural. Refrescante de principio a fin.";
    } else if (normName.includes("cantarito")) {
      nextDesc =
        "Destilado 100% de agave azul con mezcla cítrica tradicional de toronja, naranja y limón natural. Sírvela bien fría.";
    } else {
      nextDesc =
        "Bebida preparada con destilado 100% de agave azul y pulpa natural. 5.0% Alc. Vol., lista para disfrutar bien fría.";
    }
  }

  return { title, description: nextDesc };
}

export function resolveFlavorTheme(name: string): FlavorTheme {
  const norm = normalize(name);
  if (norm.includes("maracuy")) {
    return {
      id: "maracuya",
      label: "Maracuyá",
      accentHex: "#D4AF37",
      auraBg:
        "radial-gradient(circle at 50% 45%, rgba(212, 175, 55, 0.16) 0%, rgba(225, 29, 72, 0.08) 46%, rgba(8, 8, 10, 0) 76%)",
      auraEdge: "rgba(212, 175, 55, 0.28)",
      badgeBg: "rgba(212, 175, 55, 0.12)",
      badgeBorder: "rgba(212, 175, 55, 0.34)",
    };
  }
  if (norm.includes("pepino") || norm.includes("limon")) {
    return {
      id: "pepino-limon",
      label: "Pepino-Limón",
      accentHex: "#49c46c",
      auraBg:
        "radial-gradient(circle at 50% 45%, rgba(73, 196, 108, 0.18) 0%, rgba(212, 175, 55, 0.06) 46%, rgba(8, 8, 10, 0) 76%)",
      auraEdge: "rgba(73, 196, 108, 0.30)",
      badgeBg: "rgba(73, 196, 108, 0.12)",
      badgeBorder: "rgba(73, 196, 108, 0.32)",
    };
  }
  if (norm.includes("cantarito")) {
    return {
      id: "cantarito",
      label: "Cantarito",
      accentHex: "#f05a47",
      auraBg:
        "radial-gradient(circle at 50% 45%, rgba(240, 90, 71, 0.2) 0%, rgba(212, 175, 55, 0.08) 46%, rgba(8, 8, 10, 0) 76%)",
      auraEdge: "rgba(240, 90, 71, 0.32)",
      badgeBg: "rgba(240, 90, 71, 0.12)",
      badgeBorder: "rgba(240, 90, 71, 0.34)",
    };
  }
  if (norm.includes("pina") || norm.includes("coco")) {
    return {
      id: "pina-coco",
      label: "Piña-Coco",
      accentHex: "#EAB308",
      auraBg:
        "radial-gradient(circle at 50% 45%, rgba(234, 179, 8, 0.18) 0%, rgba(196, 146, 38, 0.08) 46%, rgba(8, 8, 10, 0) 76%)",
      auraEdge: "rgba(234, 179, 8, 0.30)",
      badgeBg: "rgba(234, 179, 8, 0.12)",
      badgeBorder: "rgba(234, 179, 8, 0.32)",
    };
  }
  if (norm.includes("mixt") || norm.includes("variedad")) {
    return {
      id: "mixto",
      label: "Edición Mixta",
      accentHex: "#E11D48",
      auraBg:
        "radial-gradient(circle at 50% 45%, rgba(225, 29, 72, 0.18) 0%, rgba(212, 175, 55, 0.08) 48%, rgba(8, 8, 10, 0) 76%)",
      auraEdge: "rgba(225, 29, 72, 0.32)",
      badgeBg: "rgba(225, 29, 72, 0.12)",
      badgeBorder: "rgba(225, 29, 72, 0.34)",
    };
  }
  return {
    id: "belicona",
    label: "Belicona",
    accentHex: "#D4AF37",
    auraBg:
      "radial-gradient(circle at 50% 45%, rgba(212, 175, 55, 0.14) 0%, rgba(8, 8, 10, 0) 75%)",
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
    missingIndividualNote:
      "Mostrando composición Sabores refrescantes; falta fotografía individual para este sabor.",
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
