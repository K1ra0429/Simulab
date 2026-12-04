import { useEffect, useRef, useState } from "react";
import { loadMathLive } from "../lib/cdn";
import { latexToAscii, normalizeAsciiMath } from "../lib/latex";

export type MathFormats = { latex: string; ascii: string };

export type MathInputHandle = {
  focus: () => void;
  setValue: (value: string) => void;
  insert: (latex: string) => void;
  cmd: (command: string) => void;
  keyboard: () => void;
  getLatex: () => string;
  getAscii: () => string;
};

type MathInputProps = {
  value: string;
  onChange: (value: string, formats: MathFormats) => void;
  onEnter?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  format?: "latex" | "ascii";
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  className?: string;
  fieldClassName?: string;
  rows?: number;
  autoFocus?: boolean;
  compact?: boolean;
  apiRef?: React.MutableRefObject<MathInputHandle | null>;
};

type MathField = HTMLElement & {
  value: string;
  placeholder: string;
  className: string;
  setValue: (value: string, options?: { format?: string }) => void;
  getValue: (format?: string) => string;
  insert: (latex: string, options?: Record<string, unknown>) => void;
  executeCommand: (command: string) => void;
  focus: () => void;
  addEventListener: (type: string, listener: EventListener) => void;
  removeEventListener: (type: string, listener: EventListener) => void;
  remove: () => void;
};

const normalize = (value: string) => value.replace(/\s+/g, "").replace(/\\left|\\right/g, "");

export default function MathInput({
  value,
  onChange,
  onEnter,
  onFocus,
  onBlur,
  format = "ascii",
  placeholder,
  ariaLabel = "Математическое выражение",
  id,
  className = "",
  fieldClassName = "",
  rows = 2,
  autoFocus = false,
  compact = false,
  apiRef,
}: MathInputProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const fallbackInputRef = useRef<HTMLTextAreaElement>(null);
  const fieldRef = useRef<MathField | null>(null);
  const statusRef = useRef<"loading" | "ready" | "fallback">("loading");
  const [status, setStatus] = useState<"loading" | "ready" | "fallback">("loading");
  const [fallbackValue, setFallbackValue] = useState(value);
  const [toolsOpen, setToolsOpen] = useState(false);
  const fallbackRef = useRef(fallbackValue);
  const valueRef = useRef(value);
  const formatRef = useRef(format);
  const lastEmitted = useRef(value);
  const handlers = useRef({ onChange, onEnter, onFocus, onBlur });

  valueRef.current = value;
  fallbackRef.current = fallbackValue;
  formatRef.current = format;
  handlers.current = { onChange, onEnter, onFocus, onBlur };

  const emitFromField = (field: MathField) => {
    const latex = field.getValue("latex") || "";
    const ascii = normalizeAsciiMath(field.getValue("ascii-math") || "");
    const next = formatRef.current === "latex" ? latex : ascii;
    lastEmitted.current = next;
    handlers.current.onChange(next, { latex, ascii });
  };

  const insertFormula = (latex: string) => {
    const field = fieldRef.current;
    if (field) {
      field.focus();
      field.insert(latex, { format: "latex", focus: true, selectionMode: "placeholder" });
      emitFromField(field);
      return;
    }

    const textarea = fallbackInputRef.current;
    const start = textarea?.selectionStart ?? fallbackRef.current.length;
    const end = textarea?.selectionEnd ?? start;
    const insertion = latexToAscii(latex).replace(/\\placeholder(?:\{\})?/g, "□");
    setFallbackValue((current) => {
      const boundedStart = Math.min(start, current.length);
      const boundedEnd = Math.min(end, current.length);
      const next = `${current.slice(0, boundedStart)}${insertion}${current.slice(boundedEnd)}`;
      fallbackRef.current = next;
      lastEmitted.current = next;
      handlers.current.onChange(next, { latex: next, ascii: next });
      requestAnimationFrame(() => {
        textarea?.focus();
        textarea?.setSelectionRange(boundedStart + insertion.length, boundedStart + insertion.length);
      });
      return next;
    });
  };

  const toggleVirtualKeyboard = () => {
    const field = fieldRef.current;
    if (field) {
      field.focus();
      const keyboard = window.mathVirtualKeyboard;
      if (keyboard) keyboard.visible ? keyboard.hide() : keyboard.show();
      return;
    }
    fallbackInputRef.current?.focus();
  };

  useEffect(() => {
    let cancelled = false;
    loadMathLive()
      .then(() => {
        if (cancelled || !hostRef.current) return;
        const field = document.createElement("math-field") as unknown as MathField;
        field.className = ["math-input-field", compact ? "math-input-compact" : "", fieldClassName]
          .filter(Boolean)
          .join(" ");
        field.setAttribute("math-virtual-keyboard-policy", "manual");
        field.setAttribute("aria-label", ariaLabel);
        if (id) field.setAttribute("id", id);
        if (placeholder) {
          field.setAttribute("placeholder", placeholder);
          field.placeholder = placeholder;
        }
        const inputHandler = () => emitFromField(field);
        const keyHandler = (event: Event) => {
          const keyboardEvent = event as KeyboardEvent;
          if (keyboardEvent.key === "Enter" && !keyboardEvent.shiftKey) {
            keyboardEvent.preventDefault();
            handlers.current.onEnter?.();
          }
        };
        const focusHandler = () => handlers.current.onFocus?.();
        const blurHandler = () => handlers.current.onBlur?.();
        field.addEventListener("input", inputHandler);
        field.addEventListener("change", inputHandler);
        field.addEventListener("keydown", keyHandler);
        field.addEventListener("focus", focusHandler);
        field.addEventListener("blur", blurHandler);
        hostRef.current.appendChild(field);
        field.setValue(valueRef.current, { format: formatRef.current === "latex" ? "latex" : "ascii-math" });
        fieldRef.current = field;
        statusRef.current = "ready";
        setStatus("ready");
        if (apiRef) {
          apiRef.current = {
            focus: () => field.focus(),
            setValue: (next) => {
              field.setValue(next, { format: formatRef.current === "latex" ? "latex" : "ascii-math" });
              emitFromField(field);
              field.focus();
            },
            insert: (latex) => {
              field.focus();
              field.insert(latex, { format: "latex", focus: true, selectionMode: "placeholder" });
              emitFromField(field);
            },
            cmd: (command) => {
              field.focus();
              field.executeCommand(command);
              emitFromField(field);
            },
            keyboard: () => {
              const keyboard = window.mathVirtualKeyboard;
              if (keyboard) keyboard.visible ? keyboard.hide() : keyboard.show();
            },
            getLatex: () => field.getValue("latex") || "",
            getAscii: () => normalizeAsciiMath(field.getValue("ascii-math") || ""),
          };
        }
        if (autoFocus) field.focus();
      })
      .catch(() => {
        if (cancelled) return;
        statusRef.current = "fallback";
        setStatus("fallback");
        if (apiRef) {
          apiRef.current = {
            focus: () => {},
            setValue: (next) => {
              setFallbackValue(next);
              lastEmitted.current = next;
              handlers.current.onChange(next, { latex: next, ascii: next });
            },
            insert: (latex) => {
              setFallbackValue((current) => {
                const next = current + latexToAscii(latex).replace(/\\placeholder\{\}/g, "");
                lastEmitted.current = next;
                handlers.current.onChange(next, { latex: next, ascii: next });
                return next;
              });
            },
            cmd: (command) => {
              if (command === "deleteBackward") {
                setFallbackValue((current) => {
                  const next = current.slice(0, -1);
                  lastEmitted.current = next;
                  handlers.current.onChange(next, { latex: next, ascii: next });
                  return next;
                });
              }
            },
            keyboard: () => {},
            getLatex: () => fallbackRef.current,
            getAscii: () => fallbackRef.current,
          };
        }
      });
    return () => {
      cancelled = true;
      fieldRef.current?.remove();
      fieldRef.current = null;
      if (apiRef) apiRef.current = null;
    };
    // Редактор создаётся один раз; смена value обрабатывается отдельным эффектом.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (status !== "ready") {
      setFallbackValue(value);
      return;
    }
    const field = fieldRef.current;
    if (!field) return;
    if (normalize(value) === normalize(lastEmitted.current)) {
      lastEmitted.current = value;
      return;
    }
    const current = format === "latex" ? field.getValue("latex") : field.getValue("ascii-math");
    if (normalize(current) === normalize(value)) {
      lastEmitted.current = value;
      return;
    }
    field.setValue(value, { format: format === "latex" ? "latex" : "ascii-math" });
    lastEmitted.current = value;
  }, [value, format, status]);

  const handleFallbackChange = (next: string) => {
    setFallbackValue(next);
    lastEmitted.current = next;
    onChange(next, { latex: next, ascii: next });
  };

  return (
    <div className={`math-input ${compact ? "math-input-compact-wrap" : ""} ${className}`.trim()} data-status={status}>
      <div className="math-input-host" ref={hostRef} />
      {status !== "ready" && (
        <textarea
          ref={fallbackInputRef}
          id={id}
          className={`math-input-fallback ${compact ? "math-input-compact" : ""}`}
          value={fallbackValue}
          rows={rows}
          placeholder={placeholder || "Введите формулу, например x^2 - 5x + 6 = 0"}
          aria-label={ariaLabel}
          aria-busy={status === "loading"}
          autoFocus={autoFocus}
          spellCheck={false}
          onChange={(event) => handleFallbackChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onEnter?.();
            }
          }}
          onFocus={onFocus}
          onBlur={onBlur}
        />
      )}
      <div className="math-input-tools">
        <button
          type="button"
          className="math-input-tools-toggle"
          title="Панель формул"
          aria-label="Открыть панель формул"
          aria-expanded={toolsOpen}
          onClick={() => setToolsOpen((open) => !open)}
        >
          Σ
        </button>
        {toolsOpen && (
          <div className="math-input-tools-popover" role="toolbar" aria-label="Панель ввода формул">
            {[
              ["x²", "x^{2}", "Степень"],
              ["√", "\\sqrt{\\placeholder}", "Корень"],
              ["a/b", "\\frac{\\placeholder}{\\placeholder}", "Дробь"],
              ["π", "\\pi", "Число пи"],
              ["sin", "\\sin\\left(\\placeholder\\right)", "Синус"],
              ["cos", "\\cos\\left(\\placeholder\\right)", "Косинус"],
              ["ln", "\\ln\\left(\\placeholder\\right)", "Натуральный логарифм"],
              ["|x|", "\\left|\\placeholder\\right|", "Модуль"],
              ["≤", "\\le", "Меньше или равно"],
              ["≥", "\\ge", "Больше или равно"],
            ].map(([label, latex, title]) => (
              <button
                type="button"
                key={label}
                title={title}
                aria-label={title}
                onClick={() => { insertFormula(latex); setToolsOpen(false); }}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              className="math-input-keyboard"
              title="Виртуальная клавиатура"
              aria-label="Виртуальная клавиатура"
              onClick={toggleVirtualKeyboard}
            >
              ⌨
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
