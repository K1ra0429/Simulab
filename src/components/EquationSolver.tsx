import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, Copy, History, Info, Sigma, X, XCircle } from "lucide-react";
import Katex from "./Katex";
import MathInput, { type MathInputHandle } from "./MathInput";
import { EQUATION_GROUPS, EQUATION_PALETTE, EQUATION_TYPES, type EquationType } from "../mathlab/equationData";
import { sympyEngine, type EngineStatus, type SympySolution } from "../lib/sympyEngine";
import { solveWithMathjs } from "../lib/equationFallback";
import { asciiToLatex } from "../lib/latex";

type HistoryEntry = { id: string; type: string; expression: string; result: string };

type EquationSolverProps = {
  history: HistoryEntry[];
  onRecord: (type: string, expression: string, result: string) => void;
  onCopy: (text: string) => void;
  restoreItem?: HistoryEntry | null;
};

function SectionHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <div className="section-eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="section-action">{action}</div>}
    </div>
  );
}

export default function EquationSolver({ history, onRecord, onCopy, restoreItem }: EquationSolverProps) {
  const [latex, setLatex] = useState("x^{2}-5x+6=0");
  const [activeType, setActiveType] = useState<EquationType | null>(null);
  const [pickerOpen, setPickerOpen] = useState(true);
  const [solution, setSolution] = useState<SympySolution | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [engine, setEngine] = useState<{ status: EngineStatus; detail: string }>(() => sympyEngine.getStatus());
  const editorRef = useRef<MathInputHandle | null>(null);
  const asciiRef = useRef("");

  useEffect(() => {
    const unsubscribe = sympyEngine.subscribe((status, detail) => setEngine({ status, detail }));
    sympyEngine.start().catch(() => {});
    return () => { unsubscribe(); };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPickerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!restoreItem || !["Equation", "System", "Inequality"].includes(restoreItem.type)) return;
    const restored = asciiToLatex(restoreItem.expression);
    setPickerOpen(false);
    setLatex(restored);
    setSolution(null);
    setError("");
    window.setTimeout(() => editorRef.current?.setValue(restored), 60);
  }, [restoreItem?.id]);

  const applyType = (type: EquationType) => {
    setActiveType(type);
    setPickerOpen(false);
    setSolution(null);
    setError("");
    const next = type.latex || "";
    setLatex(next);
    window.setTimeout(() => editorRef.current?.focus(), 80);
  };

  const solve = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!latex.trim()) {
      setError("Введите уравнение или выберите тип уравнения.");
      return;
    }
    if (latex.includes("\\placeholder")) {
      setError("Заполните все пустые ячейки (□) в уравнении.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      let answer: SympySolution;
      try {
        answer = await sympyEngine.solve(latex, activeType?.mode || "auto");
      } catch {
        const ascii = asciiRef.current || editorRef.current?.getAscii() || latex;
        answer = solveWithMathjs(ascii);
      }
      if (answer.error) {
        setSolution(null);
        setError(answer.error);
        return;
      }
      setSolution(answer);
      onRecord(answer.kind || "Equation", latex, answer.text || "");
    } catch (caught) {
      setSolution(null);
      setError(caught instanceof Error ? caught.message : "Не удалось решить уравнение.");
    } finally {
      setBusy(false);
    }
  };

  const recent = history.filter((item) => ["Equation", "System", "Inequality"].includes(item.type)).slice(0, 4);
  const engineLabel = engine.status === "ready"
    ? "SymPy: готов"
    : engine.status === "loading"
      ? "SymPy: загрузка (до 1–2 мин при первом запуске)…"
      : "SymPy недоступен";

  return (
    <div className="page-wrap">
      <SectionHeading
        eyebrow="ALGEBRA / SYMBOLIC SOLVER"
        title="Equation Solver"
        description="Уравнения, системы и неравенства: ввод в математической записи, автоматический выбор метода и пошаговое решение."
        action={
          <button className="button button-quiet" onClick={() => setPickerOpen(true)} type="button">
            <Sigma size={14} />
            {activeType ? `Тип: ${activeType.title}` : "Выбрать тип уравнения"}
          </button>
        }
      />

      {pickerOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPickerOpen(false); }}>
          <div className="modal-card eq-picker-card" role="dialog" aria-modal="true" aria-label="Выбор типа уравнения">
            <div className="modal-heading">
              <div>
                <span className="eyebrow-label">EQUATION SOLVER</span>
                <h2>Выберите тип уравнения</h2>
              </div>
              <button className="icon-button" title="Закрыть (свободный ввод)" onClick={() => setPickerOpen(false)} aria-label="Закрыть">
                <X size={17} />
              </button>
            </div>
            <p className="modal-intro">
              Выберите вид — в поле ввода появится пример, который можно изменить. Нужного нет? Выберите «Свой ввод»: решатель сам определит тип.
            </p>
            {EQUATION_GROUPS.map((group) => (
              <div className="eq-pick-group" key={group}>
                <span className="setting-title">{group.toUpperCase()}</span>
                <div className="eq-pick-grid">
                  {EQUATION_TYPES.filter((type) => type.group === group).map((type) => (
                    <button className="eq-pick" key={type.id} onClick={() => applyType(type)} type="button">
                      <b>{type.title}</b>
                      <small>{type.hint}</small>
                      {type.latex && <span className="eq-pick-tex"><Katex latex={type.latex} /></span>}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="solver-layout">
        <div className="solver-main">
          <form className="panel solver-input-panel" onSubmit={solve}>
            <div className="solver-toolbar">
              <span className="setting-title">
                {activeType ? activeType.title.toUpperCase() : "УРАВНЕНИЕ / СИСТЕМА / НЕРАВЕНСТВО"}
              </span>
              <span className={`eq-engine eq-engine-${engine.status}`}>{engineLabel}</span>
            </div>
            {engine.status === "fallback" && (
              <div className="eq-warn">
                <Info size={13} />
                <span>
                  Не удалось загрузить математическое ядро: {engine.detail || "нет доступа к cdn.jsdelivr.net"}.{" "}
                  <button type="button" className="eq-retry" onClick={() => sympyEngine.retry()}>Повторить</button>
                </span>
              </div>
            )}
            <MathInput
              value={latex}
              onChange={(value, formats) => {
                setLatex(value);
                asciiRef.current = formats.ascii;
                setSolution(null);
                setError("");
              }}
              onEnter={() => void solve()}
              format="latex"
              ariaLabel="Уравнение для решения"
              placeholder="Введите уравнение, например x^2 - 5x + 6 = 0"
              className="equation-input-wrap"
              fieldClassName="equation-math-field"
              apiRef={editorRef}
              rows={3}
            />
            <div className="eq-palette">
              {EQUATION_PALETTE.map((group) => (
                <div className="eq-palette-group" key={group.name}>
                  <span>{group.name}</span>
                  <div>
                    {group.items.map(([label, template, title]) => (
                      <button key={label + title} type="button" title={title} onClick={() => editorRef.current?.insert(template)}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div className="eq-palette-group">
                <span>Правка</span>
                <div>
                  <button type="button" title="Стереть символ" onClick={() => editorRef.current?.cmd("deleteBackward")}>⌫</button>
                  <button type="button" title="Влево" onClick={() => editorRef.current?.cmd("moveToPreviousChar")}>←</button>
                  <button type="button" title="Вправо" onClick={() => editorRef.current?.cmd("moveToNextChar")}>→</button>
                  <button type="button" className="eq-kbd" title="Виртуальная клавиатура" onClick={() => editorRef.current?.keyboard()}>⌨ Клавиатура</button>
                </div>
              </div>
            </div>
            <div className="solver-actions">
              <button className="button button-primary" type="submit" disabled={busy}>
                <Sigma size={16} />
                {busy ? "Решаю..." : "Решить"}
              </button>
              <button
                className="button button-quiet"
                type="button"
                onClick={() => {
                  setLatex("");
                  setSolution(null);
                  setError("");
                  editorRef.current?.setValue("");
                }}
              >
                Очистить
              </button>
              <button className="button button-quiet" type="button" onClick={() => setPickerOpen(true)}>Тип уравнения</button>
              <span className="powered-note">Тип определяется автоматически</span>
            </div>
          </form>

          {error && (
            <div className="error-banner">
              <XCircle size={17} />
              <div><b>Не удалось решить</b><span>{error}</span></div>
            </div>
          )}

          {solution ? (
            <div className="panel solution-panel">
              <div className="solution-header">
                <div>
                  <span className="eyebrow-label">{(solution.type || "").toUpperCase()} / {(solution.method || "").toUpperCase()}</span>
                  <h2>Решение</h2>
                </div>
                <button className="button button-quiet" type="button" onClick={() => onCopy(solution.text || "")}>
                  <Copy size={14} />Копировать ответ
                </button>
              </div>
              {(solution.warnings || []).map((item, index) => (
                <div className="eq-warn" key={`${item}-${index}`}><Info size={13} /><span>{item}</span></div>
              ))}
              <div className="steps-list">
                {(solution.steps || []).map((step, index) => (
                  <div className="solution-step" key={`${step.title}-${index}`}>
                    <div className="step-number">{String(index + 1).padStart(2, "0")}</div>
                    <div className="step-body">
                      <b>{step.title}</b>
                      {step.latex && <div className="step-tex"><Katex latex={step.latex} display /></div>}
                      {step.note && <p>{step.note}</p>}
                    </div>
                  </div>
                ))}
              </div>
              <div className="final-result">
                <div>
                  <span className="eyebrow-label">ОТВЕТ</span>
                  {solution.answer ? <div className="final-tex"><Katex latex={solution.answer} display /></div> : <strong>{solution.text}</strong>}
                  {solution.relational && <div className="step-tex"><Katex latex={solution.relational} display /></div>}
                </div>
                <button className="copy-square" title="Копировать ответ" type="button" onClick={() => onCopy(solution.text || "")}>
                  <Copy size={15} />
                </button>
              </div>
              {(solution.checks || []).length > 0 && (
                <div className="verification">
                  <Check size={14} />
                  <div>
                    <b>Проверка</b>
                    {(solution.checks || []).map((check, index) => (
                      <div className="step-tex" key={`${check}-${index}`}>
                        {check.includes("\\") ? <Katex latex={check} /> : <pre>{check}</pre>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : !error ? (
            <div className="panel empty-solution">
              <div className="empty-math-icon"><Sigma size={21} /></div>
              <h3>Готов решать</h3>
              <p>Введите уравнение, систему или неравенство — дроби, корни и степени вводятся кнопками под полем ввода.</p>
            </div>
          ) : null}
        </div>

        <aside className="solver-aside">
          <div className="panel aside-panel">
            <div className="panel-heading">
              <div><span className="eyebrow-label">RECENT</span><h3>История решений</h3></div>
              <History size={15} className="muted-icon" />
            </div>
            {recent.map((item) => (
              <button
                className="recent-solution"
                key={item.id}
                onClick={() => {
                  const next = asciiToLatex(item.expression);
                  setLatex(next);
                  setSolution(null);
                  setError("");
                  editorRef.current?.setValue(next);
                }}
              >
                <Katex latex={item.expression.includes("\\") ? item.expression : asciiToLatex(item.expression)} />
                <span>{item.result}</span>
              </button>
            ))}
            {!recent.length && <p className="muted-copy">Решённые уравнения появятся здесь.</p>}
          </div>
          <div className="panel aside-panel">
            <div className="panel-heading">
              <div><span className="eyebrow-label">PRECISION</span><h3>Точность</h3></div>
              <Info size={15} className="muted-icon" />
            </div>
            <div className="precision-note">
              <Info size={14} />
              <p>Точное решение — через SymPy. Если оно невозможно или нет сети, предлагается численное решение на [-100; 100]. Шаги выводятся только там, где их можно получить достоверно.</p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
