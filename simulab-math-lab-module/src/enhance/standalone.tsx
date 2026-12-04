// Точка входа для автономного бандла (внедряется прямо в готовый dist/index.html без пересборки Vite).
import { mountEnhancements } from "./index";

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountEnhancements);
else mountEnhancements();
