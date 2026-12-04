import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Braces, Check, Clock3, Copy, Download, FileCode2, LoaderCircle, Package,
  Play, RotateCcw, Save, Square, Terminal, Trash2,
} from "lucide-react";

type Example = { id: string; title: string; description: string; code: string };
type OutputLine = { id: number; kind: "stdout" | "stderr" | "result" | "system"; text: string };
type RuntimeStatus = "ready" | "loading" | "preparing" | "running" | "complete" | "error" | "stopped";
type PythonHistoryItem = { id: string; type: string; expression: string; result: string };
type RuntimeMessage =
  | { type: "status"; status: "loading" | "preparing" | "running" }
  | { type: "stdout" | "stderr" | "result"; text: string }
  | { type: "complete" }
  | { type: "failure"; error: string };
type CodeSuggestion = {
  label: string;
  detail: string;
  insertText: string;
  replaceStart: number;
  replaceEnd: number;
  cursorOffset?: number;
  selectionLength?: number;
};

const PYODIDE_VERSION = "314.0.8";
const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const PYTHON_DRAFT_KEY = "simulab-python-draft-v1";
const LOAD_TIMEOUT_MS = 90_000;
const EXECUTION_TIMEOUT_MS = 15_000;

const EXAMPLES: Example[] = [
  {
    id: "first-steps",
    title: "First steps",
    description: "Python basics, variables, and formatted output.",
    code: `from math import pi

radius = 3.0
area = pi * radius ** 2

print(f"Radius: {radius:.1f}")
print(f"Circle area: {area:.3f}")`,
  },
  {
    id: "kinematics",
    title: "Kinematics",
    description: "Position and velocity for constant acceleration.",
    code: `initial_velocity = 2.0  # m/s
acceleration = 1.5           # m/s^2
time = 4.0                   # s

position = initial_velocity * time + 0.5 * acceleration * time**2
velocity = initial_velocity + acceleration * time

print(f"Position: {position:.2f} m")
print(f"Velocity: {velocity:.2f} m/s")`,
  },
  {
    id: "quadratic",
    title: "Quadratic solver",
    description: "Find real roots and handle the discriminant.",
    code: `import math

a, b, c = 1.0, -5.0, 6.0
discriminant = b**2 - 4 * a * c

if a == 0:
    raise ValueError("The quadratic coefficient a must not be zero.")
elif discriminant < 0:
    print("There are no real roots.")
else:
    root_1 = (-b - math.sqrt(discriminant)) / (2 * a)
    root_2 = (-b + math.sqrt(discriminant)) / (2 * a)
    print(f"Roots: {root_1:g}, {root_2:g}")`,
  },
  {
    id: "numerical",
    title: "Numerical methods",
    description: "Approximate an integral with the midpoint rule.",
    code: `def midpoint_integral(function, lower, upper, intervals=1000):
    if intervals <= 0:
        raise ValueError("intervals must be a positive integer")
    width = (upper - lower) / intervals
    return width * sum(
        function(lower + (index + 0.5) * width)
        for index in range(intervals)
    )

approximation = midpoint_integral(lambda x: x**2, 0.0, 1.0)
exact_value = 1 / 3

print(f"Midpoint approximation: {approximation:.8f}")
print(f"Exact integral:         {exact_value:.8f}")
print(f"Absolute error:         {abs(approximation - exact_value):.2e}")`,
  },
];

const PYTHON_COMPLETIONS: Array<{
  name: string;
  signature: string;
  detail: string;
  insertText?: string;
  cursorOffset?: number;
  selectionLength?: number;
}> = [
  { name: "print", signature: "print('')", detail: "Печатает текст; курсор окажется между кавычками.", insertText: "print('')", cursorOffset: "print('".length },
  { name: "len", signature: "len(object)", detail: "Возвращает количество элементов." },
  { name: "range", signature: "range(start, stop, step)", detail: "Создаёт последовательность чисел для цикла." },
  { name: "sum", signature: "sum(iterable)", detail: "Складывает числа в последовательности." },
  { name: "min", signature: "min(iterable)", detail: "Находит наименьшее значение." },
  { name: "max", signature: "max(iterable)", detail: "Находит наибольшее значение." },
  { name: "round", signature: "round(number, digits)", detail: "Округляет число до нужного количества знаков." },
  { name: "abs", signature: "abs(number)", detail: "Возвращает модуль числа." },
  { name: "enumerate", signature: "enumerate(iterable)", detail: "Даёт индекс и значение при обходе элементов." },
  { name: "zip", signature: "zip(iterable, ...)", detail: "Объединяет элементы нескольких последовательностей." },
  { name: "sorted", signature: "sorted(iterable)", detail: "Возвращает новый отсортированный список." },
  { name: "input", signature: "input(prompt)", detail: "Запрашивает ввод текста у пользователя." },
  { name: "int", signature: "int(value)", detail: "Преобразует значение в целое число." },
  { name: "float", signature: "float(value)", detail: "Преобразует значение в число с дробной частью." },
  { name: "str", signature: "str(value)", detail: "Преобразует значение в текст." },
  { name: "if", signature: "if condition:", detail: "Введи условие и нажми Enter — добавятся двоеточие и отступ.", insertText: "if condition", cursorOffset: "if ".length, selectionLength: "condition".length },
  { name: "elif", signature: "elif condition:", detail: "Введи условие и нажми Enter — добавятся двоеточие и отступ.", insertText: "elif condition", cursorOffset: "elif ".length, selectionLength: "condition".length },
  { name: "else", signature: "else:", detail: "Нажми Enter после вставки — редактор добавит отступ.", insertText: "else:" },
  { name: "for", signature: "for item in items:", detail: "Введи цикл и нажми Enter — добавятся двоеточие и отступ.", insertText: "for item in items", cursorOffset: "for ".length, selectionLength: "item".length },
  { name: "while", signature: "while condition:", detail: "Введи условие и нажми Enter — добавятся двоеточие и отступ.", insertText: "while condition", cursorOffset: "while ".length, selectionLength: "condition".length },
  { name: "def", signature: "def function_name():", detail: "Шаблон функции с телом и отступом.", insertText: "def function_name():\n    pass", cursorOffset: "def ".length, selectionLength: "function_name".length },
];

function getCodeSuggestions(code: string, cursor: number): CodeSuggestion[] {
  const beforeCursor = code.slice(0, cursor);
  const lineStart = beforeCursor.lastIndexOf("\n") + 1;
  const currentLine = beforeCursor.slice(lineStart);
  if (currentLine.includes("#")) return [];

  const indentation = currentLine.match(/^\s*/)?.[0] ?? "";
  const lineContent = currentLine.slice(indentation.length);
  const definition = lineContent.match(/^def\s+([A-Za-z_]\w*)\s*$/);
  if (definition) {
    const name = definition[1];
    const normalizedName = name.toLowerCase();
    let args = "a, b";
    let body = "pass";
    let detail = "Локальный шаблон функции; замени pass своей логикой.";

    if (["plus", "add", "sum"].some((part) => normalizedName.includes(part))) {
      body = "return a + b";
      detail = "Готовая функция сложения двух чисел.";
    } else if (["subtract", "minus"].some((part) => normalizedName.includes(part))) {
      body = "return a - b";
      detail = "Готовая функция вычитания двух чисел.";
    } else if (["multiply", "product"].some((part) => normalizedName.includes(part))) {
      body = "return a * b";
      detail = "Готовая функция умножения двух чисел.";
    } else if (["divide", "quotient"].some((part) => normalizedName.includes(part))) {
      body = 'if b == 0:\n        raise ValueError("division by zero")\n    return a / b';
      detail = "Деление с проверкой деления на ноль.";
    } else if (normalizedName.includes("square")) {
      args = "x";
      body = "return x ** 2";
      detail = "Готовая функция возведения числа в квадрат.";
    } else if (normalizedName.includes("cube")) {
      args = "x";
      body = "return x ** 3";
      detail = "Готовая функция возведения числа в куб.";
    } else if (normalizedName.includes("area")) {
      args = "radius";
      body = "from math import pi\n    return pi * radius ** 2";
      detail = "Шаблон площади круга по радиусу.";
    }

    const replaceStart = lineStart + indentation.length + "def ".length;
    const bodyText = body.split("\n").map((line) => `${indentation}    ${line}`).join("\n");
    const insertText = `${name}(${args}):\n${bodyText}`;
    return [{
      label: `${name}(${args})`,
      detail,
      insertText,
      replaceStart,
      replaceEnd: cursor,
      cursorOffset: insertText.length,
    }];
  }

  const token = beforeCursor.match(/[A-Za-z_]\w*$/)?.[0];
  if (!token || lineContent.trimStart().startsWith("#")) return [];
  const replaceStart = cursor - token.length;
  const prefix = token.toLowerCase();
  const completions = PYTHON_COMPLETIONS
    .filter((completion) => completion.name.startsWith(prefix))
    .slice(0, 6)
    .map((completion) => ({
      label: completion.signature,
      detail: completion.detail,
      insertText: completion.insertText ?? `${completion.name}()`,
      replaceStart,
      replaceEnd: cursor,
      cursorOffset: completion.cursorOffset ?? completion.name.length + 1,
      selectionLength: completion.selectionLength,
    }));

  return completions;
}

const WORKER_SOURCE = `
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
    self.postMessage({
      type: "failure",
      error: error instanceof Error ? error.message : String(error)
    });
  }
};
`;

function readDraft() {
  try {
    return localStorage.getItem(PYTHON_DRAFT_KEY) ?? EXAMPLES[0].code;
  } catch {
    return EXAMPLES[0].code;
  }
}

function statusLabel(status: RuntimeStatus) {
  switch (status) {
    case "loading": return "Starting Python";
    case "preparing": return "Preparing packages";
    case "running": return "Running";
    case "complete": return "Complete";
    case "error": return "Execution error";
    case "stopped": return "Stopped";
    default: return "Ready";
  }
}

export default function PythonLab({ onRecord, restoreItem, onRestoreConsumed }: {
  onRecord: (type: string, expression: string, result: string) => void;
  restoreItem: PythonHistoryItem | null; onRestoreConsumed: () => void;
}) {
  const [code, setCode] = useState(readDraft);
  const [activeExample, setActiveExample] = useState<string | null>(null);
  const [output, setOutput] = useState<OutputLine[]>([]);
  const [status, setStatus] = useState<RuntimeStatus>("ready");
  const [storageWarning, setStorageWarning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [suggestions, setSuggestions] = useState<CodeSuggestion[]>([]);
  const [selectedSuggestion, setSelectedSuggestion] = useState(0);
  const workerRef = useRef<Worker | null>(null);
  const workerUrlRef = useRef<string | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const lineNumberRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(null);
  const outputCounter = useRef(0);

  const appendOutput = (kind: OutputLine["kind"], text: string) => {
    if (!text) return;
    const safeText = text.length > 12_000 ? `${text.slice(0, 12_000)}\n[output truncated]` : text;
    const id = ++outputCounter.current;
    setOutput((current) => [...current, { id, kind, text: safeText }].slice(-120));
  };

  const clearTimeoutGuard = () => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  };

  const releaseWorker = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    if (workerUrlRef.current) URL.revokeObjectURL(workerUrlRef.current);
    workerUrlRef.current = null;
    clearTimeoutGuard();
  };

  const startTimeoutGuard = (duration: number, message: string) => {
    clearTimeoutGuard();
    timeoutRef.current = window.setTimeout(() => {
      releaseWorker();
      setStatus("error");
      appendOutput("stderr", message);
    }, duration);
  };

  useEffect(() => {
    try {
      localStorage.setItem(PYTHON_DRAFT_KEY, code);
      setStorageWarning(false);
    } catch {
      setStorageWarning(true);
    }
  }, [code]);

  useLayoutEffect(() => {
    const selection = pendingSelectionRef.current;
    if (!selection || !editorRef.current) return;
    editorRef.current.setSelectionRange(selection.start, selection.end);
    pendingSelectionRef.current = null;
  }, [code]);

  useEffect(() => {
    if (!restoreItem || restoreItem.type !== "Python") return;
    setCode(restoreItem.expression);
    setActiveExample(null);
    outputCounter.current += 1;
    setOutput([{ id: outputCounter.current, kind: "stdout", text: restoreItem.result }]);
    setStatus("complete");
    onRestoreConsumed();
  }, [onRestoreConsumed, restoreItem]);

  useEffect(() => () => releaseWorker(), []);

  const createWorker = () => {
    const blob = new Blob([WORKER_SOURCE], { type: "text/javascript" });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url, { type: "module", name: "simulab-python-runtime" });
    workerUrlRef.current = url;
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<RuntimeMessage>) => {
      const message = event.data;
      if (message.type === "status") {
        setStatus(message.status);
        if (message.status === "running") {
          startTimeoutGuard(EXECUTION_TIMEOUT_MS, "Execution exceeded the 15 second time limit. The Python worker was stopped.");
          if (workerUrlRef.current) {
            URL.revokeObjectURL(workerUrlRef.current);
            workerUrlRef.current = null;
          }
        } else {
          startTimeoutGuard(LOAD_TIMEOUT_MS, "Python runtime or package loading timed out. Check your internet connection and try again.");
        }
      } else if (message.type === "stdout" || message.type === "stderr" || message.type === "result") {
        appendOutput(message.type, message.text);
      } else if (message.type === "complete") {
        clearTimeoutGuard();
        setStatus("complete");
      } else if (message.type === "failure") {
        clearTimeoutGuard();
        setStatus("error");
        appendOutput("stderr", message.error);
      }
    };

    worker.onerror = (event) => {
      clearTimeoutGuard();
      releaseWorker();
      setStatus("error");
      appendOutput("stderr", event.message || "The Python worker failed to start.");
    };

    return worker;
  };

  const runCode = () => {
    if (!code.trim()) {
      setStatus("error");
      setOutput([{ id: ++outputCounter.current, kind: "stderr", text: "Write some Python code before running it." }]);
      return;
    }
    if (status === "loading" || status === "preparing" || status === "running") return;

    setOutput([]);
    setStatus("loading");
    const worker = workerRef.current ?? createWorker();
    startTimeoutGuard(LOAD_TIMEOUT_MS, "Python runtime or package loading timed out. Check your internet connection and try again.");
    worker.postMessage({ code });
  };

  const stopCode = () => {
    releaseWorker();
    setStatus("stopped");
    appendOutput("system", "Execution stopped. Reset the Python session before running more code.");
  };

  const resetSession = () => {
    releaseWorker();
    setStatus("ready");
    appendOutput("system", "Python session reset. Variables and imported packages were cleared.");
  };

  const saveResult = () => {
    const result = output.map((line) => line.text).join("\n").slice(0, 2_000) || "Python execution completed without output.";
    onRecord("Python", code.slice(0, 2_000), result);
    appendOutput("system", "Code and output saved to local calculation history.");
  };

  const chooseExample = (example: Example) => {
    if (status === "loading" || status === "preparing" || status === "running") return;
    setCode(example.code);
    setActiveExample(example.id);
    setOutput([]);
    setStatus("ready");
    setSuggestions([]);
  };

  const applySuggestion = (suggestion: CodeSuggestion) => {
    const editor = editorRef.current;
    const nextCode = `${code.slice(0, suggestion.replaceStart)}${suggestion.insertText}${code.slice(suggestion.replaceEnd)}`;
    const cursor = suggestion.replaceStart + (suggestion.cursorOffset ?? suggestion.insertText.length);
    const selectionEnd = cursor + (suggestion.selectionLength ?? 0);
    pendingSelectionRef.current = { start: cursor, end: selectionEnd };
    setCode(nextCode);
    setActiveExample(null);
    setSuggestions([]);
    editor?.focus();
  };

  const handleEditorKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const editor = event.currentTarget;
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      runCode();
      return;
    }
    if (suggestions.length > 0) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const direction = event.key === "ArrowDown" ? 1 : -1;
        setSelectedSuggestion((current) => (current + direction + suggestions.length) % suggestions.length);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        applySuggestion(suggestions[selectedSuggestion]);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setSuggestions([]);
        return;
      }
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const lineStart = code.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
      const lineBeforeCursor = code.slice(lineStart, start);
      const indentation = lineBeforeCursor.match(/^[ \t]*/)?.[0] ?? "";
      const trimmedLine = lineBeforeCursor.trimEnd();
      const isBlockHeader = /^\s*(?:if|elif|else|for|while|def|class|try|except|finally|with|async\s+(?:def|for|with))\b/i.test(trimmedLine);
      const needsColon = isBlockHeader && !trimmedLine.endsWith(":");
      const insertion = `${needsColon ? ":" : ""}\n${indentation}${isBlockHeader ? "    " : ""}`;
      const next = `${code.slice(0, start)}${insertion}${code.slice(end)}`;
      const cursor = start + insertion.length;
      pendingSelectionRef.current = { start: cursor, end: cursor };
      setCode(next);
      setSuggestions([]);
      setActiveExample(null);
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const next = `${code.slice(0, start)}    ${code.slice(end)}`;
      pendingSelectionRef.current = { start: start + 4, end: start + 4 };
      setCode(next);
      setActiveExample(null);
    }
  };

  const exportPython = () => {
    const url = URL.createObjectURL(new Blob([code], { type: "text/x-python;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "simulab-experiment.py";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const copyPython = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      appendOutput("stderr", "Clipboard access is unavailable in this browser.");
    }
  };

  const active = status === "loading" || status === "preparing" || status === "running";

  return <div className="page-wrap python-lab">
    <motion.header className="python-hero panel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
      <div className="python-hero-copy">
        <span className="eyebrow-label">SIMULAB / CODE WORKSPACE</span>
        <h1>Python <span>Lab</span></h1>
        <p>Write, run, and explore Python experiments alongside your Math and Physics work.</p>
        <div className="python-runtime-note"><span className="python-runtime-dot" />Runs locally in a separate browser worker · Your code is not uploaded</div>
      </div>
      <div className={`python-runtime-card ${active ? "is-active" : ""}`}>
        <span className="python-runtime-card-icon"><Braces size={16} /></span>
        <span><b>Python 3</b><small>Pyodide {PYODIDE_VERSION}</small></span>
        <span className={`python-status status-${status}`}><i />{statusLabel(status)}</span>
      </div>
    </motion.header>

    <section className="python-examples" aria-labelledby="python-examples-title">
      <div className="python-section-heading"><div><span className="eyebrow-label">START WITH A WORKING EXAMPLE</span><h2 id="python-examples-title">Experiment templates</h2></div><span className="python-shortcut"><kbd>Ctrl</kbd><kbd>Enter</kbd> to run</span></div>
      <div className="python-example-grid" role="tablist" aria-label="Python example templates">
        {EXAMPLES.map((example, index) => <motion.button
          key={example.id}
          role="tab"
          aria-selected={activeExample === example.id}
          className={`python-example-card ${activeExample === example.id ? "is-selected" : ""}`}
          onClick={() => chooseExample(example)}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.99 }}
          transition={{ duration: 0.18 }}
        >
          <span className="python-example-index">0{index + 1}</span><b>{example.title}</b><small>{example.description}</small>
        </motion.button>)}
      </div>
    </section>

    <div className="python-workspace">
      <motion.section className="panel python-editor-panel" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08, duration: 0.38, ease: [0.22, 1, 0.36, 1] }}>
        <div className="python-panel-heading">
          <div className="python-editor-title"><span className="python-file-icon"><FileCode2 size={15} /></span><span><b>experiment.py</b><small>Python 3 · editor</small></span></div>
          <div className="python-editor-tools"><button className="python-icon-button" title={copied ? "Copied" : "Copy code"} aria-label={copied ? "Code copied" : "Copy code"} onClick={copyPython}>{copied ? <Check size={14} /> : <Copy size={14} />}</button><button className="python-icon-button" title="Download Python file" aria-label="Download Python file" onClick={exportPython}><Download size={14} /></button></div>
        </div>
        <div className="python-editor-frame">
          <div className="python-line-numbers" ref={lineNumberRef} aria-hidden="true">{Array.from({ length: Math.max(1, code.split("\n").length) }, (_, index) => <span key={index}>{index + 1}</span>)}</div>
          <textarea
            ref={editorRef}
            aria-label="Python code editor"
            className="python-code-input"
            value={code}
            aria-autocomplete="list"
            aria-controls="python-code-suggestions"
            aria-expanded={suggestions.length > 0}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(event) => {
              const nextCode = event.target.value;
              setCode(nextCode);
              setActiveExample(null);
              setSuggestions(getCodeSuggestions(nextCode, event.target.selectionStart));
              setSelectedSuggestion(0);
            }}
            onKeyDown={handleEditorKeyDown}
            onClick={(event) => {
              setSuggestions(getCodeSuggestions(event.currentTarget.value, event.currentTarget.selectionStart));
              setSelectedSuggestion(0);
            }}
            onScroll={(event) => { if (lineNumberRef.current) lineNumberRef.current.scrollTop = event.currentTarget.scrollTop; }}
          />
        </div>
        {suggestions.length > 0 && <div className="python-completion-list" id="python-code-suggestions" role="listbox" aria-label="Python code suggestions">
          <div className="python-completion-heading"><span>Локальные подсказки</span><small>↑↓ выбрать · Tab / Enter вставить · Esc закрыть</small></div>
          {suggestions.map((suggestion, index) => <button
            type="button"
            role="option"
            aria-selected={selectedSuggestion === index}
            tabIndex={-1}
            className={`python-completion-option ${selectedSuggestion === index ? "is-selected" : ""}`}
            key={`${suggestion.label}-${suggestion.replaceStart}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => applySuggestion(suggestion)}
          >
            <code>{suggestion.label}</code><span>{suggestion.detail}</span>
          </button>)}
        </div>}
        <div className="python-editor-footer"><span><span className={`python-status-dot status-dot-${status}`} />{statusLabel(status)}</span><span>{code.split("\n").length} lines · UTF-8</span></div>
        <p className="python-completion-note">Офлайн-подсказки: <code>print</code> вставляет <code>print('')</code>; после <code>if</code> или <code>for</code> нажми Enter для двоеточия и отступа.</p>
        {storageWarning && <p className="python-storage-warning">Local storage is unavailable; this draft will only remain in the current page.</p>}
        <div className="python-run-actions">
          <button className="button button-primary python-run-button" onClick={runCode} disabled={active}><Play size={14} fill="currentColor" />Run Python</button>
          {active ? <button className="button button-quiet" onClick={stopCode}><Square size={13} fill="currentColor" />Stop</button> : <button className="button button-quiet" onClick={resetSession}><RotateCcw size={13} />Reset session</button>}
          {status === "complete" && <button className="button button-quiet python-save-result" onClick={saveResult}><Save size={13} />Save result</button>}
          <span className="python-run-hint"><Package size={13} />Standard library + Pyodide packages</span>
        </div>
      </motion.section>

      <motion.section className="panel python-output-panel" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14, duration: 0.38, ease: [0.22, 1, 0.36, 1] }}>
        <div className="python-panel-heading">
          <div className="python-output-title"><span className="python-terminal-icon"><Terminal size={14} /></span><span><b>Console</b><small>Run output</small></span></div>
          <div className="python-output-tools">{active && <LoaderCircle size={14} className="python-spinner" aria-label="Python is working" />}<button className="python-icon-button" title="Clear output" aria-label="Clear output" onClick={() => setOutput([])}><Trash2 size={14} /></button></div>
        </div>
        <div className="python-console" aria-live="polite" aria-label="Python output">
          {!output.length && <div className="python-console-empty"><span><Terminal size={18} /></span><b>{active ? statusLabel(status) : "Your output appears here"}</b><small>{active ? "The first run downloads the Python runtime; later runs reuse it." : "Choose an example or write Python code, then run it."}</small></div>}
          <AnimatePresence initial={false}>{output.map((line) => <motion.pre key={line.id} className={`python-output-line output-${line.kind}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>{line.text}</motion.pre>)}</AnimatePresence>
          {active && <div className="python-console-progress"><span className="python-progress-bar" /><span>{statusLabel(status)}<i className="python-progress-dots">...</i></span></div>}
        </div>
        <div className="python-output-footer"><Clock3 size={12} /><span>{status === "complete" ? "Execution finished" : active ? "Worker remains responsive while Python runs" : "Execution is isolated from the interface thread"}</span></div>
      </motion.section>
    </div>

    <motion.aside className="python-runtime-disclosure" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2, duration: 0.4 }}>
      <Package size={14} /><p><b>Runtime note</b> The first run downloads Pyodide from the official CDN. Python and supported package code execute in your browser; an internet connection is required to initialize the runtime and fetch packages.</p>
    </motion.aside>
  </div>;
}
