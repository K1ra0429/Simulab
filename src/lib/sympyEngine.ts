// SymPy-движок в Web Worker: Pyodide + sympy_solver.py из приложения Math Lab.
// Рабочий поток создаётся из Blob, поэтому сборка vite-plugin-singlefile остаётся одним файлом.
import solverSource from "../mathlab/sympy_solver.py?raw";

const PYODIDE_SOURCES = [
  "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/",
  "https://fastly.jsdelivr.net/pyodide/v0.26.4/full/",
  "https://cdn.jsdelivr.net/pyodide/v0.25.1/full/",
];

export type EngineStatus = "idle" | "loading" | "ready" | "fallback";

export type SolutionStep = { title: string; latex?: string; note?: string };

export type SympySolution = {
  kind?: string;
  type?: string;
  method?: string;
  steps?: SolutionStep[];
  answer?: string;
  text?: string;
  relational?: string;
  checks?: string[];
  warnings?: string[];
  error?: string;
};

type Pending = {
  resolve: (solution: SympySolution) => void;
  reject: (error: Error) => void;
  timer: number;
};

function buildWorkerSource() {
  // Внутри воркера только простой JS: importScripts + Pyodide API.
  return [
    `var SOLVER_SOURCE = ${JSON.stringify(solverSource)};`,
    `var SOURCES = ${JSON.stringify(PYODIDE_SOURCES)};`,
    `var runtime = null;`,
    `var bootPromise = null;`,
    `function sendStatus(status, detail) { self.postMessage({ type: "status", status: status, detail: detail || "" }); }`,
    `async function boot() {`,
    `  var errors = [];`,
    `  for (var i = 0; i < SOURCES.length; i++) {`,
    `    var base = SOURCES[i];`,
    `    try {`,
    `      sendStatus("loading", base);`,
    `      if (typeof self.loadPyodide !== "function") importScripts(base + "pyodide.js");`,
    `      var py = await self.loadPyodide({ indexURL: base });`,
    `      await py.loadPackage("sympy");`,
    `      py.runPython(SOLVER_SOURCE);`,
    `      runtime = { py: py, solve: py.globals.get("solve_latex") };`,
    `      sendStatus("ready", "");`,
    `      return;`,
    `    } catch (error) {`,
    `      errors.push(String((error && error.message) || error));`,
    `      try { delete self.loadPyodide; } catch (ignore) {}`,
    `      runtime = null;`,
    `    }`,
    `  }`,
    `  throw new Error(errors.join(" | "));`,
    `}`,
    `function ensure() {`,
    `  if (!bootPromise) bootPromise = boot().catch(function (error) { bootPromise = null; throw error; });`,
    `  return bootPromise;`,
    `}`,
    `self.onmessage = async function (event) {`,
    `  var message = event.data || {};`,
    `  if (message.type === "init") { ensure().catch(function (error) { sendStatus("fallback", String((error && error.message) || error)); }); return; }`,
    `  if (message.type === "solve") {`,
    `    try {`,
    `      await ensure();`,
    `      var raw = runtime.solve(message.latex, message.mode || "auto");`,
    `      self.postMessage({ type: "result", id: message.id, data: JSON.parse(raw) });`,
    `    } catch (error) {`,
    `      self.postMessage({ type: "error", id: message.id, message: String((error && error.message) || error) });`,
    `    }`,
    `  }`,
    `};`,
  ].join("\n");
}

class SympyEngine {
  private worker: Worker | null = null;
  private workerUrl = "";
  private status: EngineStatus = "idle";
  private detail = "";
  private listeners = new Set<(status: EngineStatus, detail: string) => void>();
  private pending = new Map<number, Pending>();
  private startPromise: Promise<void> | null = null;
  private startResolve: (() => void) | null = null;
  private startReject: ((error: Error) => void) | null = null;
  private bootTimer = 0;
  private nextId = 0;

  getStatus() {
    return { status: this.status, detail: this.detail };
  }

  subscribe(listener: (status: EngineStatus, detail: string) => void) {
    this.listeners.add(listener);
    listener(this.status, this.detail);
    return () => this.listeners.delete(listener);
  }

  private emit() {
    this.listeners.forEach((listener) => listener(this.status, this.detail));
  }

  private disposeWorker() {
    if (this.bootTimer) window.clearTimeout(this.bootTimer);
    this.bootTimer = 0;
    this.worker?.terminate();
    this.worker = null;
    if (this.workerUrl) URL.revokeObjectURL(this.workerUrl);
    this.workerUrl = "";
  }

  private fail(error: Error) {
    this.detail = error.message || String(error);
    this.status = "fallback";
    this.emit();
    const rejectStart = this.startReject;
    this.startResolve = null;
    this.startReject = null;
    this.startPromise = null;
    this.pending.forEach((item) => {
      window.clearTimeout(item.timer);
      item.reject(error);
    });
    this.pending.clear();
    this.disposeWorker();
    rejectStart?.(error);
  }

  start(): Promise<void> {
    if (this.status === "ready") return Promise.resolve();
    if (this.status === "fallback") return Promise.reject(new Error(this.detail));
    if (this.startPromise) return this.startPromise;

    this.status = "loading";
    this.detail = "";
    this.emit();

    const blob = new Blob([buildWorkerSource()], { type: "text/javascript" });
    this.workerUrl = URL.createObjectURL(blob);
    this.worker = new Worker(this.workerUrl);

    this.startPromise = new Promise<void>((resolve, reject) => {
      this.startResolve = resolve;
      this.startReject = reject;
      this.bootTimer = window.setTimeout(
        () => this.fail(new Error("Pyodide не ответил за 180 секунд")),
        180000,
      );
    });

    this.worker.onmessage = (event: MessageEvent) => {
      const message = event.data || {};
      if (message.type === "status") {
        if (message.status === "loading") {
          this.status = "loading";
          this.detail = message.detail || "";
          this.emit();
        } else if (message.status === "ready") {
          if (this.bootTimer) window.clearTimeout(this.bootTimer);
          this.bootTimer = 0;
          this.status = "ready";
          this.detail = "";
          this.emit();
          const resolve = this.startResolve;
          this.startResolve = null;
          this.startReject = null;
          this.startPromise = null;
          resolve?.();
        } else if (message.status === "fallback") {
          this.fail(new Error(message.detail || "SymPy недоступен"));
        }
        return;
      }
      if (message.type === "result" || message.type === "error") {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        window.clearTimeout(pending.timer);
        if (message.type === "result") pending.resolve(message.data as SympySolution);
        else pending.reject(new Error(message.message || "Ошибка SymPy"));
      }
    };

    this.worker.onerror = (event) => this.fail(new Error(event.message || "Ошибка Web Worker"));
    this.worker.postMessage({ type: "init" });
    return this.startPromise;
  }

  async solve(latex: string, mode = "auto"): Promise<SympySolution> {
    await this.start();
    if (!this.worker) throw new Error("SymPy недоступен");
    return new Promise<SympySolution>((resolve, reject) => {
      const id = ++this.nextId;
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("Решение заняло слишком много времени"));
      }, 90000);
      this.pending.set(id, { resolve, reject, timer });
      this.worker?.postMessage({ type: "solve", id, latex, mode });
    });
  }

  retry() {
    this.disposeWorker();
    this.status = "idle";
    this.detail = "";
    this.startResolve = null;
    this.startReject = null;
    this.startPromise = null;
    this.emit();
    this.start().catch(() => {});
  }
}

export const sympyEngine = new SympyEngine();
