import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import {
  Braces, Bug, Check, ChevronDown, Copy, Download, FileCode2,
  FolderOpen, Info, Play, RefreshCw, Save, Search, Terminal, Trash2,
  WandSparkles, XCircle,
} from "lucide-react";

type CodeLanguage = {
  id: string;
  label: string;
  monaco: string;
  extension: string;
  starter: string;
};
type SavedSnippet = {
  id: string;
  name: string;
  language: string;
  code: string;
  html: string;
  css: string;
  javascript: string;
  updatedAt: number;
};
type PythonWorkerMessage =
  | { type: "status"; status: "loading" | "preparing" | "running" }
  | { type: "stdout" | "stderr" | "result"; text: string }
  | { type: "complete" }
  | { type: "failure"; error: string };
type MonacoEditor = {
  getValue: () => string;
  setValue: (value: string) => void;
  updateOptions: (options: Record<string, unknown>) => void;
  getAction: (id: string) => { run: () => Promise<void> } | null;
  getModel: () => unknown;
  onDidChangeModelContent: (callback: () => void) => { dispose: () => void };
  dispose: () => void;
  focus: () => void;
};
type MonacoApi = {
  editor: {
    create: (element: HTMLElement, options: Record<string, unknown>) => MonacoEditor;
    setModelLanguage: (model: unknown, language: string) => void;
  };
};

declare global {
  interface Window {
    require?: {
      config: (options: Record<string, unknown>) => void;
      (modules: string[], callback: (monaco: MonacoApi) => void): void;
    };
    MonacoEnvironment?: { getWorkerUrl?: () => string };
  }
}

const LANGUAGES: CodeLanguage[] = [
  { id: "html", label: "HTML", monaco: "html", extension: "html", starter: "<!doctype html>\n<html lang=\"ru\">\n<head>\n  <meta charset=\"UTF-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n  <title>Моя страница</title>\n</head>\n<body>\n  <main>\n    <h1>Привет, Lab Studio!</h1>\n    <p>Это моя первая страница.</p>\n  </main>\n</body>\n</html>" },
  { id: "css", label: "CSS", monaco: "css", extension: "css", starter: "body {\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  background: #101827;\n  color: #f8fafc;\n  font-family: system-ui, sans-serif;\n}\n\nmain {\n  padding: 2rem;\n  border: 1px solid #334155;\n  border-radius: 1rem;\n}" },
  { id: "javascript", label: "JavaScript", monaco: "javascript", extension: "js", starter: "const values = [4, 8, 15, 16, 23, 42];\nconst total = values.reduce((sum, value) => sum + value, 0);\n\nconsole.log('Values:', values);\nconsole.log('Total:', total);" },
  { id: "python", label: "Python", monaco: "python", extension: "py", starter: "from math import sqrt\n\nvalues = [4, 9, 16, 25]\nroots = [sqrt(value) for value in values]\n\nprint('Values:', values)\nprint('Square roots:', roots)" },
];

const STORAGE_KEY = "lab-studio-code-snippets-v1";
const WEB_LANGUAGES = new Set(["html", "css", "javascript"]);
const PYODIDE_VERSION = "314.0.8";
const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const PYTHON_LOAD_TIMEOUT_MS = 90_000;
const PYTHON_EXECUTION_TIMEOUT_MS = 15_000;
const PYTHON_WORKER_SOURCE = `
const baseUrl = ${JSON.stringify(PYODIDE_URL)};
let runtimePromise;
let runtime;

self.onmessage = async (event) => {
  const { code } = event.data;
  try {
    if (!runtimePromise) {
      self.postMessage({ type: "status", status: "loading" });
      runtimePromise = import(baseUrl + "pyodide.mjs").then(({ loadPyodide }) =>
        loadPyodide({ indexURL: baseUrl })
      );
    }

    runtime = await runtimePromise;
    runtime.setStdout({ batched: (text) => self.postMessage({ type: "stdout", text }) });
    runtime.setStderr({ batched: (text) => self.postMessage({ type: "stderr", text }) });
    self.postMessage({ type: "status", status: "preparing" });
    await runtime.loadPackagesFromImports(code);
    self.postMessage({ type: "status", status: "running" });

    const result = await runtime.runPythonAsync(code);
    if (result !== undefined && result !== null) {
      self.postMessage({ type: "result", text: String(result) });
      if (typeof result.destroy === "function") result.destroy();
    }
    self.postMessage({ type: "complete" });
  } catch (error) {
    if (!runtime) runtimePromise = undefined;
    self.postMessage({
      type: "failure",
      error: error instanceof Error ? error.message : String(error)
    });
  }
};
`;
const WEB_STARTERS = {
  html: LANGUAGES.find((item) => item.id === "html")!.starter,
  css: LANGUAGES.find((item) => item.id === "css")!.starter,
  javascript: "console.log('Preview is ready.');\nconst button = document.querySelector('button');\nbutton?.addEventListener('click', () => {\n  console.log('Button clicked!');\n});",
};

function readSnippets(): SavedSnippet[] {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value ? JSON.parse(value) as SavedSnippet[] : [];
  } catch { return []; }
}

function safeFilename(name: string) {
  return name.trim().replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "lab-studio";
}

function composePreview(html: string, css: string, javascript: string) {
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'">`;
  const style = `<style>${css.replace(/<\/style/gi, "<\\/style")}</style>`;
  const safeScript = javascript.replace(/<\/script/gi, "<\\/script");
  const bridge = `<script>\n(function(){\nconst send=(kind,args)=>parent.postMessage({__labStudio:true,kind,text:(args||[]).map(value=>{try{return typeof value==='string'?value:JSON.stringify(value)}catch{return String(value)}}).join(' ' )},'*');\nconst oldLog=console.log.bind(console); console.log=(...args)=>{oldLog(...args);send('stdout',args)};\nconst oldError=console.error.bind(console); console.error=(...args)=>{oldError(...args);send('stderr',args)};\nwindow.addEventListener('error',event=>send('stderr',[event.message+' at '+event.lineno+':'+event.colno]));\n})();\n</script>`;
  const script = `${bridge}<script>\n${safeScript}\nparent.postMessage({__labStudio:true,kind:'complete',text:''},'*');\n</script>`;
  const source = html.trim() || "<main><h1>Lab Studio preview</h1></main>";
  if (/<html[\s>]/i.test(source)) {
    let result = source;
    if (/<head[\s>]/i.test(result)) result = result.replace(/<head([^>]*)>/i, `<head$1>${policy}${style}`);
    else result = result.replace(/<html([^>]*)>/i, `<html$1><head>${policy}${style}</head>`);
    if (/<\/body>/i.test(result)) result = result.replace(/<\/body>/i, `${script}</body>`);
    else result += script;
    return result;
  }
  return `<!doctype html><html lang="ru"><head><meta charset="UTF-8">${policy}${style}</head><body>${source}${script}</body></html>`;
}

function localCodeReview(code: string, language: CodeLanguage, mode: "explain" | "bugs") {
  const lines = code.split("\n");
  if (mode === "explain") {
    const features: string[] = [];
    const patterns: Array<[RegExp, string]> = [
      [/\b(function|def|fn)\b|=>|\bfunc\b/, "Есть объявление функции или функциональный блок."],
      [/\b(if|else|switch|case)\b/, "Есть ветвление: поведение зависит от условия."],
      [/\b(for|while|foreach|map\(|filter\(|reduce\()/, "Есть цикл или операция обхода коллекции."],
      [/\b(class|struct|interface|type)\b/, "Есть объявление типа или объектной структуры."],
      [/\b(import|include|require|using)\b/, "Подключаются внешние модули или библиотеки."],
      [/\b(return|yield)\b/, "Есть возврат или передача результата из блока."],
      [/\b(print|console\.log|echo|printf|writeln)\b/, "Программа выводит данные."],
    ];
    for (const [pattern, description] of patterns) if (pattern.test(code)) features.push(description);
    const nonEmpty = lines.filter((line) => line.trim()).length;
    return `Статический обзор для ${language.label}\n\nСтрок с содержимым: ${nonEmpty}. Всего строк: ${lines.length}.\n${features.length ? features.map((item) => `• ${item}`).join("\n") : "Специфические конструкции не распознаны."}\n\nЭто локальное структурное объяснение по шаблонам, а не ИИ-анализ и не полная интерпретация программы.`;
  }
  const findings: string[] = [];
  if (/\beval\s*\(/.test(code)) findings.push("Используется eval(): выполнение динамического текста усложняет проверку безопасности.");
  if (/\bwhile\s*\(\s*true\s*\)|\bwhile\s*\(\s*1\s*\)/.test(code)) findings.push("Найден потенциально бесконечный цикл. Проверьте условие выхода.");
  if (/\b(?:TODO|FIXME|XXX)\b/.test(code)) findings.push("Остались маркеры TODO/FIXME — возможно, часть логики не завершена.");
  if (/\b(?:password|secret|api[_-]?key)\s*[:=]\s*["'][^"']+/i.test(code)) findings.push("Похоже, секрет или ключ записан прямо в исходник. Перенесите его в переменную окружения.");
  if (/\b(?:==|!=)\s*null\b/.test(code) && language.id === "javascript") findings.push("В JavaScript сравнение с null через == может принимать и undefined. Используйте строгое сравнение или проверку nullish.");
  if (/\b(?:SELECT\s+.+\s+FROM|INSERT\s+INTO)\b/i.test(code) && /\$\{|\+\s*[a-zA-Z_$][\w$]*|\.format\s*\(/.test(code)) findings.push("Проверьте, не собирается ли SQL конкатенацией пользовательского ввода. Используйте параметризованные запросы.");
  if (/console\.log|print\s*\(|printf\s*\(/.test(code)) findings.push("Есть отладочный вывод. Удалите лишние сообщения перед финальной сборкой, если они не нужны.");
  if (!findings.length) findings.push("Эвристические проверки не обнаружили известных шаблонных проблем. Это не доказывает отсутствие ошибок.");
  return `Локальная проверка для ${language.label}\n\n${findings.map((item, index) => `${index + 1}. ${item}`).join("\n\n")}\n\nПроверка основана на простых текстовых правилах; для полного анализа нужен компилятор, тесты и ревью кода.`;
}

function MonacoSurface({ value, language, onChange, editorRef }: {
  value: string; language: string; onChange: (nextValue: string) => void; editorRef: MutableRefObject<MonacoEditor | null>;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const onChangeRef = useRef(onChange);
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null);
  const [monacoReady, setMonacoReady] = useState(false);
  const [monacoFailed, setMonacoFailed] = useState(false);

  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  useEffect(() => {
    let disposed = false;
    let subscription: { dispose: () => void } | null = null;
    const create = (monaco: MonacoApi) => {
      if (disposed || !hostRef.current || editorRef.current) return;
      const instance = monaco.editor.create(hostRef.current, {
        value,
        language,
        theme: "vs-dark",
        automaticLayout: true,
        minimap: { enabled: true, scale: 0.85 },
        fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
        fontSize: 13,
        lineHeight: 21,
        tabSize: 4,
        insertSpaces: true,
        wordWrap: "on",
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        cursorBlinking: "smooth",
        bracketPairColorization: { enabled: true },
        suggestOnTriggerCharacters: true,
        quickSuggestions: true,
        padding: { top: 14, bottom: 14 },
      });
      editorRef.current = instance;
      subscription = instance.onDidChangeModelContent(() => onChangeRef.current(instance.getValue()));
      setMonacoReady(true);
    };
    if (window.require) {
      window.require.config({ paths: { vs: "https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs" } });
      window.require(["vs/editor/editor.main"], create);
    } else {
      setMonacoFailed(true);
    }
    return () => {
      disposed = true;
      subscription?.dispose();
      editorRef.current?.dispose();
      editorRef.current = null;
    };
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const current = editor.getValue();
    if (current !== value) editor.setValue(value);
  }, [value, editorRef]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !window.require) return;
    window.require(["vs/editor/editor.main"], (monaco) => {
      if (editor.getModel()) monaco.editor.setModelLanguage(editor.getModel(), language);
    });
  }, [language, editorRef]);

  return <div className="code-editor-host">
    <div ref={hostRef} className={`monaco-host ${monacoFailed ? "is-hidden" : ""}`} />
    {!monacoReady && !monacoFailed && <div className="code-editor-loading"><Braces size={17} /><span>Подключение Monaco Editor…</span></div>}
    {monacoFailed && <textarea ref={fallbackRef} className="code-editor-fallback" value={value} onChange={(event) => onChange(event.target.value)} spellCheck={false} aria-label="Редактор исходного кода" />}
  </div>;
}

export default function CodeStudio({ onRecord }: { onRecord: (type: string, expression: string, result: string) => void }) {
  const [languageId, setLanguageId] = useState("html");
  const language = LANGUAGES.find((item) => item.id === languageId) || LANGUAGES[0];
  const [html, setHtml] = useState(WEB_STARTERS.html);
  const [css, setCss] = useState(WEB_STARTERS.css);
  const [javascript, setJavascript] = useState(WEB_STARTERS.javascript);
  const [pythonCode, setPythonCode] = useState(LANGUAGES.find((item) => item.id === "python")!.starter);
  const [webTab, setWebTab] = useState<"html" | "css" | "javascript">("html");
  const [status, setStatus] = useState<"ready" | "running" | "success" | "error">("ready");
  const [saved, setSaved] = useState<SavedSnippet[]>(readSnippets);
  const [snippetName, setSnippetName] = useState("Мой проект");
  const [selectedSnippet, setSelectedSnippet] = useState("");
  const [review, setReview] = useState("");
  const [activePanel, setActivePanel] = useState<"output" | "review">("output");
  const [previewVersion, setPreviewVersion] = useState(0);
  const [previewLogs, setPreviewLogs] = useState<string[]>([]);
  const editorRef = useRef<MonacoEditor | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const pythonWorkerRef = useRef<Worker | null>(null);
  const pythonWorkerUrlRef = useRef<string | null>(null);
  const pythonTimeoutRef = useRef<number | null>(null);
  const pythonRunCodeRef = useRef("");
  const onRecordRef = useRef(onRecord);
  const isWeb = WEB_LANGUAGES.has(languageId);
  const currentCode = languageId === "html" ? html : languageId === "css" ? css : languageId === "javascript" ? javascript : pythonCode;

  const snippetsSorted = useMemo(() => [...saved].sort((a, b) => b.updatedAt - a.updatedAt), [saved]);

  const setCurrentCode = useCallback((nextValue: string) => {
    if (languageId === "html") setHtml(nextValue);
    else if (languageId === "css") setCss(nextValue);
    else if (languageId === "javascript") setJavascript(nextValue);
    else setPythonCode(nextValue);
  }, [languageId]);

  useEffect(() => { onRecordRef.current = onRecord; }, [onRecord]);

  useEffect(() => () => {
    if (pythonTimeoutRef.current !== null) window.clearTimeout(pythonTimeoutRef.current);
    pythonWorkerRef.current?.terminate();
    if (pythonWorkerUrlRef.current) URL.revokeObjectURL(pythonWorkerUrlRef.current);
  }, []);

  const releasePythonWorker = () => {
    pythonWorkerRef.current?.terminate();
    pythonWorkerRef.current = null;
    if (pythonWorkerUrlRef.current) URL.revokeObjectURL(pythonWorkerUrlRef.current);
    pythonWorkerUrlRef.current = null;
    if (pythonTimeoutRef.current !== null) window.clearTimeout(pythonTimeoutRef.current);
    pythonTimeoutRef.current = null;
  };

  const startPythonTimeout = (duration: number, message: string) => {
    if (pythonTimeoutRef.current !== null) window.clearTimeout(pythonTimeoutRef.current);
    pythonTimeoutRef.current = window.setTimeout(() => {
      releasePythonWorker();
      setStatus("error");
      setPreviewLogs((current) => [...current, `ERROR  ${message}`]);
    }, duration);
  };

  const createPythonWorker = () => {
    const url = URL.createObjectURL(new Blob([PYTHON_WORKER_SOURCE], { type: "text/javascript" }));
    try {
      const worker = new Worker(url, { type: "module", name: "lab-studio-python" });
      pythonWorkerUrlRef.current = url;
      pythonWorkerRef.current = worker;
      worker.onmessage = (event: MessageEvent<PythonWorkerMessage>) => {
        const message = event.data;
        if (message.type === "status") {
          setStatus("running");
          startPythonTimeout(
            message.status === "running" ? PYTHON_EXECUTION_TIMEOUT_MS : PYTHON_LOAD_TIMEOUT_MS,
            message.status === "running" ? "Выполнение Python превысило лимит 15 секунд." : "Загрузка Python runtime или пакетов превысила лимит 90 секунд.",
          );
        } else if (message.type === "stdout" || message.type === "stderr" || message.type === "result") {
          const label = message.type === "stderr" ? "ERROR" : message.type === "result" ? "RESULT" : "LOG";
          setPreviewLogs((current) => [...current.slice(-79), `${label}  ${message.text}`]);
        } else if (message.type === "complete") {
          if (pythonTimeoutRef.current !== null) window.clearTimeout(pythonTimeoutRef.current);
          pythonTimeoutRef.current = null;
          setStatus("success");
          onRecordRef.current("Code Lab", `Python: ${pythonRunCodeRef.current.slice(0, 120)}`, "Выполнено в Pyodide.");
        } else if (message.type === "failure") {
          if (pythonTimeoutRef.current !== null) window.clearTimeout(pythonTimeoutRef.current);
          pythonTimeoutRef.current = null;
          setStatus("error");
          setPreviewLogs((current) => [...current.slice(-79), `ERROR  ${message.error}`]);
          onRecordRef.current("Code Lab", `Python: ${pythonRunCodeRef.current.slice(0, 120)}`, message.error);
        }
      };
      worker.onerror = (event) => {
        releasePythonWorker();
        setStatus("error");
        setPreviewLogs((current) => [...current.slice(-79), `ERROR  ${event.message || "Не удалось запустить Python worker."}`]);
      };
      return worker;
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  };

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  }, [saved]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPreviewVersion((value) => value + 1);
      setPreviewLogs([]);
      setStatus("ready");
    }, 500);
    return () => window.clearTimeout(timer);
  }, [html, css, javascript]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as { __labStudio?: boolean; kind?: string; text?: string };
      if (!data?.__labStudio || typeof data.text !== "string") return;
      if (data.kind === "complete") {
        setStatus("success");
        return;
      }
      if (data.kind === "stderr") setStatus("error");
      setPreviewLogs((current) => [...current.slice(-79), `${data.kind === "stderr" ? "ERROR" : "LOG"}  ${data.text}`]);
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const changeLanguage = (nextId: string) => {
    const next = LANGUAGES.find((item) => item.id === nextId);
    if (!next) return;
    setLanguageId(nextId);
    setStatus("ready"); setReview(""); setPreviewLogs([]);
    if (WEB_LANGUAGES.has(nextId)) setWebTab(nextId as "html" | "css" | "javascript");
  };

  const runCode = useCallback(() => {
    if (languageId === "python") {
      setStatus("running");
      setPreviewLogs([]);
      setReview("");
      setActivePanel("output");
      pythonRunCodeRef.current = currentCode;
      try {
        const worker = pythonWorkerRef.current || createPythonWorker();
        startPythonTimeout(PYTHON_LOAD_TIMEOUT_MS, "Загрузка Python runtime или пакетов превысила лимит 90 секунд.");
        worker.postMessage({ code: currentCode });
      } catch (error) {
        releasePythonWorker();
        setStatus("error");
        setPreviewLogs([`ERROR  ${error instanceof Error ? error.message : "Не удалось запустить Python worker."}`]);
      }
      return;
    }
    setStatus("running");
    setPreviewLogs([]);
    setReview("");
    setActivePanel("output");
    setPreviewVersion((value) => value + 1);
    onRecord("Code Lab", `${language.label}: ${currentCode.slice(0, 120)}`, "Локальный preview обновлён.");
  }, [currentCode, language.label, languageId, onRecord]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        runCode();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [runCode]);

  const saveSnippet = () => {
    const item: SavedSnippet = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      name: snippetName.trim() || `Сниппет ${saved.length + 1}`,
      language: languageId, code: languageId === "python" ? pythonCode : "", html, css, javascript, updatedAt: Date.now(),
    };
    setSaved((current) => [item, ...current.filter((entry) => entry.name !== item.name)].slice(0, 100));
    setSelectedSnippet(item.id);
  };

  const loadSnippet = () => {
    const item = saved.find((entry) => entry.id === selectedSnippet);
    if (!item) return;
    if (!WEB_LANGUAGES.has(item.language) && item.language !== "python") {
      setReview(`Невозможно открыть сниппет: язык «${item.language}» больше не поддерживается без runner. Сниппет остался сохранён.`);
      setActivePanel("review");
      return;
    }
    setLanguageId(item.language);
    if (WEB_LANGUAGES.has(item.language)) setWebTab(item.language as "html" | "css" | "javascript");
    else setPythonCode(item.code);
    setHtml(item.html); setCss(item.css); setJavascript(item.javascript);
    setStatus("ready"); setPreviewLogs([]); setReview("");
  };

  const downloadCode = () => {
    const blob = new Blob([currentCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${safeFilename(snippetName)}.${language.extension}`; anchor.click();
    URL.revokeObjectURL(url);
  };

  const formatCode = async () => {
    const action = editorRef.current?.getAction("editor.action.formatDocument");
    if (action) await action.run();
    else setReview("Форматирование доступно после загрузки Monaco Editor.");
  };

  const copyCode = async () => {
    try { await navigator.clipboard.writeText(currentCode); setReview("Код скопирован в буфер обмена."); setActivePanel("review"); }
    catch { setReview("Не удалось получить доступ к буферу обмена в этом браузере."); setActivePanel("review"); }
  };

  const runReview = (mode: "explain" | "bugs") => {
    setReview(localCodeReview(currentCode, language, mode));
    setActivePanel("review");
  };

  const insertStarter = () => {
    setCurrentCode(language.starter);
    setStatus("ready"); setPreviewLogs([]);
  };

  const previewDocument = useMemo(() => composePreview(html, css, javascript), [html, css, javascript, previewVersion]);

  return <div className="page-wrap code-studio-page">
    <section className="hero-panel math-lab-hero lab-hero lab-hero-code">
      <div className="hero-copy">
        <div className="hero-kicker"><span className="hero-kicker-dot" />SIMULAB / DEVELOPMENT</div>
        <h1>Code <span>Lab</span></h1>
        <p>HTML, CSS и JavaScript с live preview; Python запускается локально через Pyodide.</p>
        <div className="hero-shortcut"><span className="pulse-dot" />LOCAL SANDBOX / BROWSER WORKSPACE</div>
      </div>
      <div className="hero-art" aria-label="Interactive red code laptop visualization"><iframe className="math-pi-frame" src="/code-laptop.html?embed=1" title="Interactive red code laptop visualization" /></div>
      <div className="code-hero-topbar">
        <span className="code-hero-workspace">My Workspace</span>
        <button className="code-hero-run" onClick={() => void runCode()} disabled={status === "running"} aria-label="Run code"><Play size={11} />{status === "running" ? "Running…" : "Run"}</button>
      </div>
      <div className="code-hero-bottombar">
        <span className="code-hero-chip"><i />{language.label}</span>
        <label className="code-hero-chip code-hero-more"><span>More</span><ChevronDown size={11} /><select value={languageId} onChange={(event) => changeLanguage(event.target.value)} aria-label="Choose language">{LANGUAGES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      </div>
    </section>

    <div className="code-toolbar panel">
      <label className="code-language-select"><span>ЯЗЫК</span><select value={languageId} onChange={(event) => changeLanguage(event.target.value)}>{LANGUAGES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select><ChevronDown size={13} /></label>
      <div className="code-toolbar-actions">
        <button className="button button-quiet" onClick={insertStarter}><FileCode2 size={14} />Шаблон</button>
        <button className="button button-quiet" onClick={() => void formatCode()}><WandSparkles size={14} />Форматировать</button>
        <button className="button button-quiet" onClick={copyCode}><Copy size={14} />Копировать</button>
        <button className="button button-quiet" onClick={downloadCode}><Download size={14} />Скачать</button>
        <button className="button button-primary code-run-button" onClick={() => void runCode()} disabled={status === "running"}><Play size={14} />{status === "running" ? "Выполняется…" : isWeb ? "Запустить preview" : "Запустить Python"}<kbd>Ctrl ↵</kbd></button>
      </div>
    </div>

    <div className="code-workspace-grid">
      <section className="panel code-editor-panel">
        <div className="code-panel-top"><div className="code-file-tab"><FileCode2 size={14} /><span>{languageId === "python" ? "main.py" : `${languageId}.${language.extension}`}</span><i /></div><div className="code-editor-tools"><span>MONACO EDITOR</span><button title="Reset code" onClick={insertStarter}><RefreshCw size={13} /></button></div></div>
        {isWeb && <div className="code-web-tabs">{(["html", "css", "javascript"] as const).map((tab) => <button key={tab} className={webTab === tab ? "active" : ""} onClick={() => changeLanguage(tab)}><span>{tab.toUpperCase()}</span>{tab === "html" ? "index.html" : tab === "css" ? "styles.css" : "app.js"}</button>)}</div>}
        <MonacoSurface key={isWeb ? webTab : "python"} value={currentCode} language={language.monaco} onChange={setCurrentCode} editorRef={editorRef} />
        <div className="code-statusbar"><span><i className={status === "error" ? "error" : status === "success" ? "success" : ""} />{status === "running" ? "Выполняется" : status === "success" ? "Завершено" : status === "error" ? "Есть ошибка / проверьте вывод" : "Готово"}</span><span>{language.label} · UTF-8 · LF</span></div>
      </section>

      <section className="panel code-output-panel">
        <div className="code-output-head"><div><span className="eyebrow-label">{isWeb ? "LOCAL PREVIEW / INSPECTOR" : "PYTHON / INSPECTOR"}</span><h3>{isWeb ? "Live preview" : "Python console"}</h3></div><div className="code-output-status">{status === "running" ? <><span className="pulse-dot" />RUNNING</> : status === "success" ? <><Check size={13} />SUCCESS</> : status === "error" ? <><XCircle size={13} />ERROR</> : "READY"}</div></div>
        <div className="code-output-tabs"><button className={activePanel === "output" ? "active" : ""} onClick={() => setActivePanel("output")}><Terminal size={13} />{isWeb ? "Preview" : "Console"}</button><button className={activePanel === "review" ? "active" : ""} onClick={() => setActivePanel("review")}><Search size={13} />Анализ</button></div>
        {activePanel === "review" ? <pre className="code-review-output">{review || "Выберите «Объяснить» или «Найти возможные проблемы» внизу редактора."}</pre> : isWeb ? <>
          <div className="code-preview-toolbar"><span><i /> preview.local</span><button onClick={() => { setPreviewLogs([]); setStatus("running"); setPreviewVersion((value) => value + 1); }}><RefreshCw size={13} /> Перезагрузить</button></div>
          <iframe ref={iframeRef} key={previewVersion} className="code-preview-frame" title="HTML CSS JavaScript sandbox preview" sandbox="allow-scripts" srcDoc={previewDocument} />
          <div className="code-preview-console"><div className="code-preview-console-title"><Terminal size={13} /> Console</div>{previewLogs.length ? previewLogs.map((line, index) => <div key={`${index}-${line}`} className={line.startsWith("ERROR") ? "is-error" : ""}>{line}</div>) : <p>Сообщения console.log появятся здесь.</p>}</div>
        </> : <div className="code-preview-console"><div className="code-preview-console-title"><Terminal size={13} /> Python · Pyodide {PYODIDE_VERSION}</div>{previewLogs.length ? previewLogs.map((line, index) => <div key={`${index}-${line}`} className={line.startsWith("ERROR") ? "is-error" : ""}>{line}</div>) : <p>Вывод Python появится здесь.</p>}</div>}
      </section>
    </div>

    <div className="code-bottom-grid">
      <section className="panel code-snippets-panel"><div className="code-bottom-heading"><div><span className="eyebrow-label">LOCAL WORKSPACE</span><h3>Сниппеты</h3></div><Save size={15} /></div><div className="code-save-row"><input value={snippetName} onChange={(event) => setSnippetName(event.target.value)} aria-label="Snippet name" placeholder="Название проекта" /><button className="button button-soft" onClick={saveSnippet}><Save size={13} />Сохранить</button></div><div className="code-load-row"><select value={selectedSnippet} onChange={(event) => setSelectedSnippet(event.target.value)}><option value="">Выбрать сохранённый сниппет…</option>{snippetsSorted.map((item) => <option key={item.id} value={item.id}>{item.name} · {LANGUAGES.find((entry) => entry.id === item.language)?.label || item.language}</option>)}</select><button className="button button-quiet" onClick={loadSnippet} disabled={!selectedSnippet}><FolderOpen size={13} />Открыть</button><button className="icon-only-button" title="Удалить сниппет" onClick={() => { setSaved((current) => current.filter((item) => item.id !== selectedSnippet)); setSelectedSnippet(""); }} disabled={!selectedSnippet}><Trash2 size={13} /></button></div><small className="code-local-note">Сохранения находятся в localStorage этого браузера и не синхронизируются между устройствами.</small></section>
      <section className="panel code-assistant-panel"><div className="code-bottom-heading"><div><span className="eyebrow-label">CODE INSPECTION</span><h3>Проверка кода</h3></div><Bug size={15} /></div><p>Локальные эвристики помогают заметить распространённые шаблоны и объясняют структуру кода. Это не заменяет компилятор, тесты или полноценный ИИ-ревью.</p><div className="code-assistant-actions"><button className="button button-soft" onClick={() => runReview("explain")}><WandSparkles size={13} />Объяснить код</button><button className="button button-quiet" onClick={() => runReview("bugs")}><Bug size={13} />Найти возможные проблемы</button></div></section>
      <section className="panel code-runtimes-panel"><div className="code-bottom-heading"><div><span className="eyebrow-label">LANGUAGE SUPPORT</span><h3>Работает локально</h3></div><Braces size={15} /></div><p>Все четыре языка доступны в браузере без backend.</p><div className="code-runtime-pills">{LANGUAGES.map((item) => <span key={item.id}>{item.label}</span>)}</div><small>JavaScript запускается в sandbox iframe. Python работает через Pyodide в Web Worker; при первом запуске runtime загружается с CDN.</small></section>
    </div>
    <p className="code-security-footnote"><Info size={13} />JavaScript выполняется в sandbox iframe без сети и доступа к родительской странице. Python выполняется локально в Web Worker; для загрузки Pyodide и пакетов требуется интернет.</p>
  </div>;
}
