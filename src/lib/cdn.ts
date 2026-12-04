// Загрузка внешних математических библиотек с резервными зеркалами.
// Приложение уже использует CDN для Monaco, поэтому этот подход сохранён.
// Если сеть недоступна, редакторы автоматически переходят в текстовый режим.

const KATEX_CSS = [
  "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css",
  "https://unpkg.com/katex@0.16.11/dist/katex.min.css",
];

// ESM-сборки не конфликтуют с глобальным AMD-загрузчиком Monaco.
const KATEX_JS = [
  "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.mjs",
  "https://unpkg.com/katex@0.16.11/dist/katex.mjs",
];

const MATHLIVE_SOURCES = [
  "https://cdn.jsdelivr.net/npm/mathlive@0.98/dist/mathlive.min.mjs",
  "https://unpkg.com/mathlive@0.98/dist/mathlive.min.mjs",
];

const katexListeners = new Set<() => void>();

function loadStylesheet(urls: string[]) {
  for (const url of urls) {
    const exists = Array.from(document.querySelectorAll("link[rel=stylesheet]")).some(
      (link) => link.getAttribute("href") === url,
    );
    if (!exists) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = url;
      document.head.appendChild(link);
    }
  }
}

function importModule(url: string, timeoutMs: number): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`таймаут: ${url}`));
    }, timeoutMs);
    // Динамическая переменная URL не даёт Vite включить CDN-модуль в single-file бандл.
    import(/* @vite-ignore */ url).then(
      (module) => {
        window.clearTimeout(timer);
        resolve(module);
      },
      (error) => {
        window.clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

async function loadFirstModule(
  urls: string[],
  isReady: () => boolean,
  apply: (module: any, url: string) => void,
  timeoutMs: number,
) {
  const errors: string[] = [];
  for (const url of urls) {
    if (isReady()) return;
    try {
      const module = await importModule(url, timeoutMs);
      apply(module, url);
      if (isReady()) return;
      await waitFor(isReady, 4000);
      if (isReady()) return;
      errors.push(`библиотека не инициализировалась после ${url}`);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  throw new Error(errors.join(" | "));
}

function waitFor(check: () => boolean, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (check()) return resolve();
    const started = Date.now();
    const step = () => {
      if (check()) return resolve();
      if (Date.now() - started >= timeoutMs) return reject(new Error("ожидание истекло"));
      window.setTimeout(step, 80);
    };
    step();
  });
}

let katexPromise: Promise<void> | null = null;

export function loadKatex(): Promise<void> {
  if (window.katex) return Promise.resolve();
  if (!katexPromise) {
    katexPromise = (async () => {
      loadStylesheet(KATEX_CSS);
      await loadFirstModule(
        KATEX_JS,
        () => !!window.katex,
        (module) => {
          const katex = (module?.default ?? module?.katex) as KatexStatic | undefined;
          if (katex) window.katex = katex;
        },
        12000,
      );
      katexListeners.forEach((listener) => listener());
    })().catch((error) => {
      katexPromise = null;
      throw error;
    });
  }
  return katexPromise;
}

export function subscribeKatex(listener: () => void) {
  katexListeners.add(listener);
  return () => katexListeners.delete(listener);
}

let mathlivePromise: Promise<void> | null = null;

export function loadMathLive(): Promise<void> {
  if (window.customElements?.get("math-field")) return Promise.resolve();
  if (!mathlivePromise) {
    mathlivePromise = (async () => {
      await loadFirstModule(
        MATHLIVE_SOURCES,
        () => !!window.customElements?.get("math-field"),
        (module, url) => {
          if (module?.MathfieldElement) {
            window.MathfieldElement = module.MathfieldElement as MathfieldElementType;
          }
          const mathfield = window.MathfieldElement;
          if (mathfield) {
            // Шрифты и звуки берём с того же CDN, что и сам модуль,
            // чтобы не тащить ассеты в single-file сборку.
            mathfield.fontsDirectory = new URL("../fonts/", url).href;
            mathfield.soundsDirectory = null;
          }
        },
        18000,
      );
      await Promise.race([
        window.customElements.whenDefined("math-field"),
        new Promise<void>((_resolve, reject) =>
          window.setTimeout(() => reject(new Error("math-field не определён")), 6000),
        ),
      ]);
    })().catch((error) => {
      mathlivePromise = null;
      throw error;
    });
  }
  return mathlivePromise;
}
