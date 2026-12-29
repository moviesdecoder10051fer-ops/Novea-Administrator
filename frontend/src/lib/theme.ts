import palettesData from "@/components/ui/palettes.json";

export interface ThemePalette {
  id: string;
  name: string;
  genre: string;
  colors: string[];
}

export const PALETTES: ThemePalette[] = palettesData as ThemePalette[];
export const PALETTE_MAP = new Map<string, ThemePalette>(PALETTES.map((p) => [p.id, p]));

export const DEFAULT_PALETTE_ID = "vmch-classic";
export const PALETTE_STORAGE_KEY = "vmch-palette";

export const CATEGORY_LABELS: Record<string, string> = {
  All: "All Themes",
  Hero: "Superhero",
  Midnight: "Midnight",
  Professional: "Professional",
  Clinical: "Medical & Clinical",
  Nature: "Nature",
  Ocean: "Ocean",
  Cyber: "Cyber & Neon",
  Cinema: "Cinema",
  Soft: "Soft & Pastel",
  Heritage: "Heritage",
};

export const THEME_CATEGORIES: string[] = ["All", ...Array.from(new Set(PALETTES.map((p) => p.genre)))];

export function resolveValidPaletteId(id?: string | null): string {
  if (id && PALETTE_MAP.has(id)) return id;
  return DEFAULT_PALETTE_ID;
}

export function getCurrentPaletteId(): string {
  if (typeof document === "undefined") return DEFAULT_PALETTE_ID;
  return resolveValidPaletteId(document.documentElement.dataset.vmch);
}

export function applyPalette(id: string): string {
  const validId = resolveValidPaletteId(id);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.vmch = validId;
  }
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(PALETTE_STORAGE_KEY, validId);
    }
  } catch {
    // Graceful fallback when localStorage is unavailable
  }
  return validId;
}

export function subscribePalette(update: () => void): () => void {
  if (typeof document === "undefined") return () => {};
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-vmch"],
  });
  return () => observer.disconnect();
}
