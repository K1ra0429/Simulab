import { createRoot } from "react-dom/client";
import Enhancer from "./Enhancer";
import { applyPrefs, readPrefs } from "./prefs";

/** Применяет тему/акцент сразу (без «вспышки») и монтирует надстройку отдельным React-корнем. */
export function mountEnhancements() {
  if (typeof document === "undefined" || document.getElementById("simulab-enhance-root")) return;
  applyPrefs(readPrefs());
  const host = document.createElement("div");
  host.id = "simulab-enhance-root";
  document.body.appendChild(host);
  createRoot(host).render(<Enhancer />);
}
