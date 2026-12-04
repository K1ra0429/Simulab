export type Theme = "dark" | "light";
export type Accent = "rose" | "sky" | "mint" | "violet" | "amber";
export type Prefs = { theme: Theme; accent: Accent; calm: boolean };

export const PREFS_KEY = "simulab-ui-prefs-v1";
export const ACCENTS: { id: Accent; color: string; label: string }[] = [
  { id: "rose", color: "#ff263f", label: "Rose" },
  { id: "sky", color: "#7db4e6", label: "Sky" },
  { id: "mint", color: "#6fcfa6", label: "Mint" },
  { id: "violet", color: "#a99bf0", label: "Violet" },
  { id: "amber", color: "#e5b36a", label: "Amber" },
];

export function readPrefs(): Prefs {
  const fallback: Prefs = { theme: "dark", accent: "rose", calm: false };
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
    if (!raw || typeof raw !== "object") return fallback;
    return {
      theme: raw.theme === "light" ? "light" : "dark",
      accent: ACCENTS.some((a) => a.id === raw.accent) ? raw.accent : "rose",
      calm: raw.calm === true,
    };
  } catch { return fallback; }
}

export function savePrefs(prefs: Prefs) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* storage may be unavailable */ }
}

export function applyPrefs(prefs: Prefs) {
  const root = document.documentElement;
  root.dataset.theme = prefs.theme;
  root.dataset.accent = prefs.accent;
  root.classList.toggle("sl-calm", prefs.calm);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = prefs.theme === "light" ? "#f6f4f0" : "#080609";
}
