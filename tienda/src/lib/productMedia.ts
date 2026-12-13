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
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function resolveFlavorTheme(name: string): FlavorTheme {
  const norm = normalize(name);
  if (norm.includes("maracuy")) {
    return {
      id: "maracuya",
      label: "Maracuyá",
      accentHex: "#f3a726",
      auraBg: "radial-gradient(circle at 50% 44%, rgba(243, 167, 38, 0.28) 0%, rgba(224, 32, 32, 0.14) 44%, rgba(12, 12, 15, 0) 76%)",
      auraEdge: "rgba(243, 167, 38, 0.34)",
      badgeBg: "rgba(243, 167, 38, 0.14)",
      badgeBorder: "rgba(243, 167, 38, 0.36)",
    };
  }
  if (norm.includes("pepino") || norm.includes("limon")) {
    return {
      id: "pepino-limon",
      label: "Pepino-Limón",
      accentHex: "#49c46c",
      auraBg: "radial-gradient(circle at 50% 44%, rgba(73, 196, 108, 0.25) 0%, rgba(16, 84, 48, 0.15) 46%, rgba(12, 12, 15, 0) 76%)",
      auraEdge: "rgba(73, 196, 108, 0.34)",
      badgeBg: "rgba(73, 196, 108, 0.12)",
      badgeBorder: "rgba(73, 196, 108, 0.34)",
    };
  }
  if (norm.includes("cantarito")) {
    return {
      id: "cantarito",
      label: "Cantarito",
      accentHex: "#f05a47",
      auraBg: "radial-gradient(circle at 50% 44%, rgba(240, 90, 71, 0.28) 0%, rgba(224, 32, 32, 0.16) 46%, rgba(12, 12, 15, 0) 76%)",
      auraEdge: "rgba(240, 90, 71, 0.36)",
      badgeBg: "rgba(240, 90, 71, 0.14)",
      badgeBorder: "rgba(240, 90, 71, 0.36)",
    };
  }
  if (norm.includes("pina") || norm.includes("coco")) {
    return {
      id: "pina-coco",
      label: "Piña-Coco",
      accentHex: "#e8c455",
      auraBg: "radial-gradient(circle at 50% 44%, rgba(232, 196, 85, 0.24) 0%, rgba(196, 146, 38, 0.14) 46%, rgba(12, 12, 15, 0) 76%)",
      auraEdge: "rgba(232, 196, 85, 0.32)",
      badgeBg: "rgba(232, 196, 85, 0.12)",
      badgeBorder: "rgba(232, 196, 85, 0.34)",
    };
  }
  if (norm.includes("mixt") || norm.includes("variedad")) {
    return {
      id: "mixto",
      label: "Edición Mixta",
      accentHex: "#e02020",
      auraBg: "radial-gradient(circle at 50% 44%, rgba(224, 32, 32, 0.28) 0%, rgba(196, 196, 206, 0.12) 48%, rgba(12, 12, 15, 0) 76%)",
      auraEdge: "rgba(224, 32, 32, 0.36)",
      badgeBg: "rgba(224, 32, 32, 0.14)",
      badgeBorder: "rgba(224, 32, 32, 0.36)",
    };
  }
  return {
    id: "belicona",
    label: "Belicona",
    accentHex: "#e02020",
    auraBg: "radial-gradient(circle at 50% 44%, rgba(224, 32, 32, 0.24) 0%, rgba(12, 12, 15, 0) 75%)",
    auraEdge: "rgba(224, 32, 32, 0.32)",
    badgeBg: "rgba(224, 32, 32, 0.12)",
    badgeBorder: "rgba(224, 32, 32, 0.30)",
  };
}

export function resolveProductMedia(
  articleName: string,
  photoPath: string | null | undefined,
  photoUrl?: string | null
): ResolvedProductMedia {
  const norm = normalize(articleName);
  const raw = (photoUrl || photoPath || "").trim();
  const hasCustomMedia = Boolean(raw) && !raw.endsWith("/sabores.webp") && raw !== "/productos/sabores.webp";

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
    missingIndividualNote: "Mostrando composición Sabores refrescantes; falta fotografía individual para este sabor.",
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
    };
  }

  if (/\bsix\b/.test(norm) || /\b6\b/.test(norm)) {
    return {
      shortLabel: "6 latas",
      detailLabel: "Paquete de 6 latas · 355 ml c/u",
      isPack: true,
    };
  }

  const numMatch = norm.match(/\b(12|24|48|4|8|18|36)\b/);
  if (numMatch) {
    const qty = Number(numMatch[1]);
    return {
      shortLabel: `${qty} latas`,
      detailLabel: `Paquete de ${qty} latas · 355 ml c/u`,
      isPack: true,
    };
  }

  if (norm.includes("pieza") || norm.includes("individual") || norm.includes("unit") || /\b1\b/.test(norm)) {
    return {
      shortLabel: `Por ${cleanUnit}`,
      detailLabel: `Artículo por ${cleanUnit} · 355 ml`,
      isPack: false,
    };
  }

  return {
    shortLabel: name,
    detailLabel: `Presentación · ${name}`,
    isPack: norm.includes("caja") || norm.includes("pack"),
  };
}
