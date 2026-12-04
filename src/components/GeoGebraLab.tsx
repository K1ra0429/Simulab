import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, Atom, Download, RotateCcw, RotateCw, Shapes } from "lucide-react";

type GeoGebraApi = {
  evalCommand: (command: string) => boolean | void;
  getXML: () => string;
  setXML: (xml: string) => void;
  getPNGBase64: (scale: number, transparent: boolean, dpi: number) => string;
  setPerspective: (perspective: string) => void;
  setMode: (mode: number) => void;
  undo: () => void;
  redo: () => void;
  newConstruction: () => void;
  registerUpdateListener: (listener: () => void) => void;
};

type GeoGebraAppletOptions = {
  appName: string;
  id: string;
  width: number;
  height: number;
  showMenuBar: boolean;
  showToolBar: boolean;
  showAlgebraInput: boolean;
  showToolBarHelp: boolean;
  showResetIcon: boolean;
  enableRightClick: boolean;
  enableShiftDragZoom: boolean;
  language: string;
  scaleContainerClass: string;
  allowUpscale: boolean;
  useBrowserForJS: boolean;
  borderColor: string;
  appletOnLoad: (api: GeoGebraApi) => void;
};

declare global {
  interface Window {
    GGBApplet?: new (options: GeoGebraAppletOptions, showResetIcon?: boolean) => {
      inject: (target: string | HTMLElement) => void;
    };
  }
}

const STORAGE_KEY = "mathlab-ggb-project-v1";
const GEOGEBRA_SOURCES = [
  "https://www.geogebra.org/apps/deployggb.js",
  "https://cdn.geogebra.org/apps/deployggb.js",
  "https://download.geogebra.org/package/web3d/deployggb.js",
];

const PERSPECTIVES = [
  { id: "graphing", label: "Графики", perspective: "AG" },
  { id: "geometry", label: "Геометрия", perspective: "G" },
  { id: "cas", label: "CAS", perspective: "C" },
  { id: "3d", label: "3D", perspective: "D" },
  { id: "stats", label: "Статистика", perspective: "T" },
  { id: "sheet", label: "Таблица", perspective: "S" },
];

const CONSTRUCTION_TOOLS = [
  { label: "Перемещение", mode: 0 },
  { label: "Точка", mode: 1 },
  { label: "Прямая", mode: 2 },
  { label: "Отрезок", mode: 15 },
  { label: "Луч", mode: 18 },
  { label: "Вектор", mode: 7 },
  { label: "Параллельная", mode: 3 },
  { label: "Перпендикуляр", mode: 4 },
  { label: "Середина", mode: 19 },
  { label: "Биссектриса", mode: 9 },
  { label: "Окружность", mode: 10 },
  { label: "Окр. по 3 точкам", mode: 11 },
  { label: "Многоугольник", mode: 16 },
  { label: "Пересечение", mode: 5 },
  { label: "Удалить", mode: 6 },
];

const COMMAND_SUGGESTIONS = [
  "f(x) = x^2 + 3x - 4", "A = (2, 3)", "Distance(A, B)", "Midpoint(A, B)",
  "Intersect(f, g)", "Derivative(f)", "Integral(f)", "Solve(x^2 - 4 = 0)",
  "Circle(A, B)", "Polygon(A, B, C)", "Plane(A, B, C)", "Sphere(A, 2)",
  "a = Slider(-5, 5, 0.1)", "Limit(sin(x)/x, x, 0)", "Factor(x^2 - 1)",
  "Expand((x+1)^3)", "Tangent(A, f)", "Extremum(f)", "Root(f)",
  "Curve(cos(t), sin(t), t, 0, 2pi)",
];

let runtimePromise: Promise<void> | null = null;

function loadGeoGebraRuntime(): Promise<void> {
  if (window.GGBApplet) return Promise.resolve();
  if (!runtimePromise) {
    runtimePromise = (async () => {
      const failures: string[] = [];
      for (const source of GEOGEBRA_SOURCES) {
        try {
          await new Promise<void>((resolve, reject) => {
            const script = document.createElement("script");
            script.src = source;
            script.async = true;
            const timeout = window.setTimeout(() => {
              script.remove();
              reject(new Error(`Истекло время ожидания ${source}`));
            }, 12000);
            script.onload = () => {
              window.clearTimeout(timeout);
              if (window.GGBApplet) resolve();
              else reject(new Error(`GeoGebra не инициализировалась: ${source}`));
            };
            script.onerror = () => {
              window.clearTimeout(timeout);
              script.remove();
              reject(new Error(`Не удалось загрузить ${source}`));
            };
            document.head.appendChild(script);
          });
          return;
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error));
        }
      }
      throw new Error(failures.join(" · "));
    })().catch((error: unknown) => {
      runtimePromise = null;
      throw error;
    });
  }
  return runtimePromise;
}

function downloadFile(filename: string, url: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  if (url.startsWith("blob:")) window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function GeoGebraLab() {
  const [editorOpen, setEditorOpen] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState("");
  const [activePerspective, setActivePerspective] = useState("graphing");
  const [activeTool, setActiveTool] = useState(0);
  const [command, setCommand] = useState("");
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const apiRef = useRef<GeoGebraApi | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<number | null>(null);

  const persistProject = (notify = false) => {
    if (!apiRef.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, apiRef.current.getXML());
      if (notify) setMessage("Проект сохранён в этом браузере.");
    } catch (error) {
      setMessage(`Не удалось сохранить проект: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  useEffect(() => {
    if (!editorOpen) return;
    let cancelled = false;
    setStatus("loading");
    setMessage("");
    loadGeoGebraRuntime()
      .then(() => {
        const stage = stageRef.current;
        if (cancelled || !stage || !window.GGBApplet) return;
        const host = stage.querySelector<HTMLElement>("#simulab-geogebra-host");
        if (!host) throw new Error("Не найден контейнер GeoGebra.");
        const applet = new window.GGBApplet({
          appName: "classic",
          id: "simulabGeoGebra",
          width: Math.max(600, stage.clientWidth),
          height: Math.max(400, stage.clientHeight),
          showMenuBar: false,
          showToolBar: false,
          showAlgebraInput: false,
          showToolBarHelp: false,
          showResetIcon: false,
          enableRightClick: true,
          enableShiftDragZoom: true,
          language: "ru",
          scaleContainerClass: "ggb-stage",
          allowUpscale: true,
          useBrowserForJS: true,
          borderColor: "transparent",
          appletOnLoad: (api) => {
            if (cancelled) return;
            apiRef.current = api;
            try {
              const saved = localStorage.getItem(STORAGE_KEY);
              if (saved) api.setXML(saved);
            } catch (error) {
              setMessage(`Не удалось восстановить сохранённый проект: ${error instanceof Error ? error.message : String(error)}`);
            }
            api.registerUpdateListener(() => {
              if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
              saveTimerRef.current = window.setTimeout(() => persistProject(), 1500);
            });
            setStatus("ready");
          },
        }, true);
        applet.inject(host);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setStatus("error");
        setMessage(error instanceof Error ? error.message : String(error));
      });
    return () => {
      cancelled = true;
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
      persistProject();
      apiRef.current = null;
    };
  }, [editorOpen]);

  const submitCommand = () => {
    const api = apiRef.current;
    const expression = command.trim();
    if (!expression || !api) return;
    try {
      const result = api.evalCommand(expression);
      if (result === false) {
        setMessage(`GeoGebra не распознала команду: ${expression}`);
        return;
      }
      setMessage("");
      setCommandHistory((current) => [expression, ...current.filter((item) => item !== expression)].slice(0, 50));
      setHistoryIndex(-1);
      setCommand("");
      persistProject();
    } catch (error) {
      setMessage(`Ошибка команды: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const handleCommandKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      submitCommand();
    } else if (event.key === "ArrowUp" && commandHistory.length) {
      event.preventDefault();
      const next = Math.min(historyIndex + 1, commandHistory.length - 1);
      setHistoryIndex(next);
      setCommand(commandHistory[next]);
    } else if (event.key === "ArrowDown" && historyIndex >= 0) {
      event.preventDefault();
      const next = historyIndex - 1;
      setHistoryIndex(next);
      setCommand(next >= 0 ? commandHistory[next] : "");
    }
  };

  const importProject = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !apiRef.current) return;
    file.text()
      .then((xml) => {
        apiRef.current?.setXML(xml);
        persistProject();
        setMessage(`Загружен файл ${file.name}.`);
      })
      .catch((error: unknown) => setMessage(`Не удалось открыть файл: ${error instanceof Error ? error.message : String(error)}`));
    event.target.value = "";
  };

  if (!editorOpen) {
    return (
      <section className="special-page">
        <header className="special-heading">
          <span className="eyebrow-label">SIMULAB / MATH LAB</span>
          <h1>Спец</h1>
          <p>Специальные инструменты Math Lab.</p>
        </header>
        <article className="special-tool-card">
          <span className="special-tool-icon"><Shapes size={18} /></span>
          <span className="special-tool-copy">
            <b>GeoGebra</b>
            <small>Интерактивная математическая среда</small>
          </span>
          <button className="button button-primary" type="button" onClick={() => setEditorOpen(true)}>Открыть</button>
        </article>
      </section>
    );
  }

  return (
    <section className="geogebra-app">
      <div className="geogebra-toolbar">
        <button className="ggb-button ggb-back" type="button" onClick={() => { persistProject(); setEditorOpen(false); }}>
          <ArrowLeft size={14} /> Спец
        </button>
        <div className="ggb-perspectives" aria-label="Режим GeoGebra">
          {PERSPECTIVES.map((item) => (
            <button key={item.id} className={`ggb-button ${activePerspective === item.id ? "is-active" : ""}`} type="button"
              onClick={() => { setActivePerspective(item.id); apiRef.current?.setPerspective(item.perspective); }}>
              {item.label}
            </button>
          ))}
        </div>
        <span className="ggb-toolbar-spacer" />
        <button className="ggb-button ggb-icon-button" type="button" title="Отменить" aria-label="Отменить" onClick={() => apiRef.current?.undo()}><RotateCcw size={15} /></button>
        <button className="ggb-button ggb-icon-button" type="button" title="Повторить" aria-label="Повторить" onClick={() => apiRef.current?.redo()}><RotateCw size={15} /></button>
        <button className="ggb-button" type="button" onClick={() => {
          if (apiRef.current && window.confirm("Очистить рабочую область?")) {
            apiRef.current.newConstruction();
            persistProject();
          }
        }}>Новый</button>
        <button className="ggb-button" type="button" onClick={() => persistProject(true)}>Сохранить</button>
        <button className="ggb-button" type="button" onClick={() => {
          const api = apiRef.current;
          if (api) downloadFile("geogebra.png", `data:image/png;base64,${api.getPNGBase64(2, true, 72)}`);
        }}>PNG</button>
        <button className="ggb-button" type="button" onClick={() => {
          const api = apiRef.current;
          if (api) downloadFile("project.ggb.xml", URL.createObjectURL(new Blob([api.getXML()], { type: "application/xml" })));
        }}><Download size={13} /> Экспорт</button>
        <label className="ggb-button ggb-import">Импорт<input type="file" accept=".xml" hidden onChange={importProject} /></label>
        <button className="ggb-button" type="button" onClick={() => window.print()}>Печать</button>
      </div>
      <div className="ggb-construction-tools">
        {CONSTRUCTION_TOOLS.map((tool) => (
          <button key={tool.mode} className={`ggb-button ${activeTool === tool.mode ? "is-active" : ""}`} type="button"
            title={tool.label} onClick={() => { setActiveTool(tool.mode); apiRef.current?.setMode(tool.mode); }}>
            {tool.label}
          </button>
        ))}
      </div>
      <div className="ggb-stage" ref={stageRef}>
        <div id="simulab-geogebra-host" />
        {status === "loading" && <div className="ggb-overlay"><span className="ggb-spinner" />Загрузка GeoGebra…</div>}
        {status === "error" && (
          <div className="ggb-overlay ggb-overlay-error">
            <b>Не удалось загрузить GeoGebra</b>
            <span>Проверьте доступ к geogebra.org и обновите страницу.</span>
            <small>{message}</small>
            <button className="button button-primary" type="button" onClick={() => {
              runtimePromise = null;
              setStatus("loading");
              setEditorOpen(false);
              window.setTimeout(() => setEditorOpen(true), 0);
            }}>Повторить</button>
          </div>
        )}
      </div>
      <form className="ggb-command-row" onSubmit={(event) => { event.preventDefault(); submitCommand(); }}>
        <input list="ggb-command-suggestions" value={command} onChange={(event) => setCommand(event.target.value)}
          onKeyDown={handleCommandKeyDown}
          placeholder="Команда: f(x) = x^2, A = (1,2), Circle(A, B), Solve(x^2-4=0)…"
          aria-label="Команда GeoGebra" disabled={status !== "ready"} />
        <datalist id="ggb-command-suggestions">
          {COMMAND_SUGGESTIONS.map((item) => <option value={item} key={item} />)}
        </datalist>
        <button className="ggb-button is-active" type="submit" disabled={status !== "ready"}><ArrowRight size={14} />Ввод</button>
        {message && status !== "error" && <span className="ggb-message" role="status">{message}</span>}
      </form>
      <p className="ggb-footnote"><Atom size={13} /> Построения сохраняются в этом браузере автоматически.</p>
    </section>
  );
}
