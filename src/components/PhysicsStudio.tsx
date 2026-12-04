import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Download, Focus, Pause, Play, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { cleanExpression, compileFunction, formatNumber, math } from "../mathTools";
import MathInput from "./MathInput";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

type Base = { id: string; color: string; visible: boolean };
type ParamObj = Base & { kind: "param"; name: string; value: number; min: number; max: number; step: number; anim: boolean };
type FnObj = Base & { kind: "fn"; expr: string };
type PathObj = Base & { kind: "path"; xExpr: string; yExpr: string; trail: boolean; vectors: boolean; ground: boolean; tether: boolean };
type PointObj = Base & { kind: "point"; name: string; x: number; y: number };
type VectorObj = Base & { kind: "vector"; name: string; ox: number; oy: number; vx: number; vy: number };
type Obj = ParamObj | FnObj | PathObj | PointObj | VectorObj;

type View = { cx: number; cy: number; scale: number };
type Tool = "move" | "point" | "vector";
type Notify = (message: string, type?: "success" | "error" | "info") => void;
type Evaluator = (x: number, scope: Record<string, number>) => number;
type Scope = Record<string, number>;

type Props = {
  onRecord: (type: string, expression: string, result: string) => void;
  onNotify: Notify;
};

type Preset = {
  id: string;
  title: string;
  subtitle: string;
  note: string;
  view: View;
  duration: number;
  autoplay: boolean;
  sum: boolean;
  build: () => Obj[];
};

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = "simulab-physics-studio-v1";
const PALETTE = ["#e8556d", "#4da3ff", "#43c59e", "#f2b134", "#a77bf3", "#ff8c5a"];
const POINT_NAMES = "ABCDEFGHJKLMNPQRSTUVWXYZ".split("");
const VECTOR_NAMES = ["u", "v", "w", "p", "q", "r", "s"];
const FN_CACHE = new Map<string, Evaluator | null>();

let uidCounter = 0;
const uid = () => `ps-${Date.now().toString(36)}-${(uidCounter++).toString(36)}`;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const roundTo = (value: number, digits = 4) => Number(value.toFixed(digits));

function getFn(expression: string): Evaluator | null {
  const cached = FN_CACHE.get(expression);
  if (cached !== undefined) return cached;
  let compiled: Evaluator | null = null;
  try { compiled = compileFunction(expression); } catch { compiled = null; }
  if (FN_CACHE.size > 400) FN_CACHE.clear();
  FN_CACHE.set(expression, compiled);
  return compiled;
}

function safeEval(fn: Evaluator, x: number, scope: Scope) {
  try { return fn(x, scope); } catch { return Number.NaN; }
}

const tickStep = (span: number) => {
  const rough = span / 9;
  const power = 10 ** Math.floor(Math.log10(rough));
  const scaled = rough / power;
  return (scaled < 1.5 ? 1 : scaled < 3.5 ? 2 : scaled < 7.5 ? 5 : 10) * power;
};

function paramsOf(objs: Obj[]): Scope {
  const map: Scope = {};
  for (const item of objs) if (item.kind === "param") map[item.name] = item.value;
  return map;
}

function freeSymbols(expression: string): string[] {
  try {
    const node = (math as any).parse(cleanExpression(expression));
    const names = new Set<string>();
    node.traverse((child: any, _path: string, parent: any) => {
      if (child.type !== "SymbolNode") return;
      if (parent && parent.type === "FunctionNode" && parent.fn === child) return;
      names.add(child.name);
    });
    return [...names].filter((name) => name !== "x" && name !== "t" && !(name in (math as any)));
  } catch { return []; }
}

function newParam(name: string, value: number): ParamObj {
  const span = Math.max(Math.abs(value) * 3, 3);
  const min = value === 0 ? -10 : value > 0 ? 0 : -span;
  const max = value === 0 ? 10 : value > 0 ? span : 0;
  const step = span >= 50 ? 0.5 : span >= 5 ? 0.1 : 0.01;
  return { id: uid(), kind: "param", color: "#8a93a1", visible: true, name, value, min, max, step, anim: false };
}

function missingParams(expressions: string[], known: Scope): ParamObj[] {
  const found = new Set<string>();
  for (const expression of expressions) for (const name of freeSymbols(expression)) if (!(name in known)) found.add(name);
  return [...found].map((name) => newParam(name, 1));
}

function splitTop(source: string): string[] | null {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of source) {
    if (char === "(") depth += 1;
    if (char === ")") { depth -= 1; if (depth < 0) return null; }
    if (char === "," && depth === 0) { parts.push(current.trim()); current = ""; } else current += char;
  }
  if (depth !== 0) return null;
  parts.push(current.trim());
  return parts;
}

function wrappedInParens(source: string) {
  if (!source.startsWith("(") || !source.endsWith(")")) return false;
  let depth = 0;
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === "(") depth += 1;
    if (source[index] === ")") { depth -= 1; if (depth === 0 && index < source.length - 1) return false; }
  }
  return depth === 0;
}

function evalNumber(expression: string, scope: Scope) {
  const fn = compileFunction(expression);
  const value = fn(0, scope);
  if (!Number.isFinite(value)) throw new Error(`"${expression}" is not a finite number.`);
  return value;
}

function nextName(objs: Obj[], kind: "point" | "vector") {
  const used = new Set(objs.filter((item) => item.kind === kind).map((item) => (item as PointObj | VectorObj).name));
  const pool = kind === "point" ? POINT_NAMES : VECTOR_NAMES;
  const free = pool.find((name) => !used.has(name));
  return free ?? `${kind === "point" ? "P" : "v"}${used.size + 1}`;
}

function colorFor(objs: Obj[]) {
  return PALETTE[objs.filter((item) => item.kind !== "param").length % PALETTE.length];
}

type ParseResult = { ok: true; objs: Obj[] } | { ok: false; error: string };

function parseInput(raw: string, objs: Obj[]): ParseResult {
  const text = raw.trim();
  const known = paramsOf(objs);
  const scope: Scope = { ...known, t: 0 };
  const color = colorFor(objs);
  const fail = (error: string): ParseResult => ({ ok: false, error });

  try {
    const paramMatch = text.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(-?\d+(?:[.,]\d+)?(?:e[+-]?\d+)?)$/i);
    if (paramMatch && paramMatch[1].toLowerCase() !== "y") {
      const name = paramMatch[1];
      const value = Number(paramMatch[2].replace(",", "."));
      if (name === "x" || name === "t" || name === "y" || name in (math as any)) return fail(`"${name}" is a reserved name. Pick another parameter name.`);
      const existing = objs.find((item): item is ParamObj => item.kind === "param" && item.name === name);
      if (existing) return { ok: true, objs: objs.map((item) => item.id === existing.id ? { ...existing, value, min: Math.min(existing.min, value), max: Math.max(existing.max, value) } : item) };
      return { ok: true, objs: [...objs, newParam(name, value)] };
    }

    const pointMatch = text.match(/^(?:([A-Za-z][A-Za-z0-9_]*)\s*=\s*)?(\(.*\))$/);
    if (pointMatch && wrappedInParens(pointMatch[2])) {
      const parts = splitTop(pointMatch[2].slice(1, -1));
      if (parts && parts.length === 2) {
        const x = evalNumber(parts[0], scope);
        const y = evalNumber(parts[1], scope);
        const point: PointObj = { id: uid(), kind: "point", color, visible: true, name: pointMatch[1] ?? nextName(objs, "point"), x, y };
        return { ok: true, objs: [...objs, point] };
      }
    }

    const pathMatch = text.match(/^path\s*\((.*)\)$/i);
    if (pathMatch) {
      const parts = splitTop(pathMatch[1]);
      if (!parts || parts.length !== 2) return fail("Use path(x(t), y(t)), for example path(cos(t), sin(t)).");
      compileFunction(parts[0]);
      compileFunction(parts[1]);
      const created = missingParams(parts, known);
      const path: PathObj = { id: uid(), kind: "path", color, visible: true, xExpr: parts[0], yExpr: parts[1], trail: true, vectors: false, ground: false, tether: false };
      return { ok: true, objs: [...objs, ...created, path] };
    }

    const vectorMatch = text.match(/^vec\s*\((.*)\)$/i);
    if (vectorMatch) {
      const parts = splitTop(vectorMatch[1]);
      if (!parts || (parts.length !== 2 && parts.length !== 4)) return fail("Use vec(vx, vy) or vec(x0, y0, vx, vy).");
      const numbers = parts.map((part) => evalNumber(part, scope));
      const vector: VectorObj = parts.length === 2
        ? { id: uid(), kind: "vector", color, visible: true, name: nextName(objs, "vector"), ox: 0, oy: 0, vx: numbers[0], vy: numbers[1] }
        : { id: uid(), kind: "vector", color, visible: true, name: nextName(objs, "vector"), ox: numbers[0], oy: numbers[1], vx: numbers[2], vy: numbers[3] };
      return { ok: true, objs: [...objs, vector] };
    }

    compileFunction(text);
    const created = missingParams([text], known);
    const fn: FnObj = { id: uid(), kind: "fn", color, visible: true, expr: text.replace(/^y\s*=\s*/i, "") };
    return { ok: true, objs: [...objs, ...created, fn] };
  } catch (error) {
    return fail(error instanceof Error ? error.message : "This input could not be parsed.");
  }
}

/* ------------------------------------------------------------------ */
/*  Presets                                                            */
/* ------------------------------------------------------------------ */

const mkParam = (name: string, value: number, min: number, max: number, step: number, anim = false): ParamObj => ({ id: uid(), kind: "param", color: "#8a93a1", visible: true, name, value, min, max, step, anim });
const mkFn = (expr: string, color: string): FnObj => ({ id: uid(), kind: "fn", color, visible: true, expr });
const mkPath = (xExpr: string, yExpr: string, color: string, options: Partial<Pick<PathObj, "trail" | "vectors" | "ground" | "tether">> = {}): PathObj => ({ id: uid(), kind: "path", color, visible: true, xExpr, yExpr, trail: true, vectors: false, ground: false, tether: false, ...options });
const mkPoint = (name: string, x: number, y: number, color: string): PointObj => ({ id: uid(), kind: "point", color, visible: true, name, x, y });
const mkVector = (name: string, ox: number, oy: number, vx: number, vy: number, color: string): VectorObj => ({ id: uid(), kind: "vector", color, visible: true, name, ox, oy, vx, vy });

const PRESETS: Preset[] = [
  {
    id: "projectile", title: "Projectile", subtitle: "Launch angle & gravity", autoplay: true, sum: false, duration: 8,
    note: "Ideal projectile without air drag: x = v₀cosα·t, y = v₀sinα·t − ½gt². Change v0, ang or g and watch range and apex update.",
    view: { cx: 20, cy: 7, scale: 14 },
    build: () => [
      mkParam("v0", 20, 0, 40, 0.5), mkParam("ang", 45, 0, 90, 1), mkParam("g", 9.81, 1, 25, 0.01),
      mkPath("v0*cos(ang*pi/180)*t", "v0*sin(ang*pi/180)*t - 0.5*g*t^2", PALETTE[0], { ground: true, vectors: true }),
    ],
  },
  {
    id: "spring", title: "Oscillator", subtitle: "Displacement & velocity", autoplay: true, sum: false, duration: 10,
    note: "Simple harmonic motion x(t) = A·cos(ωt + φ) with velocity v(t) = −Aω·sin(ωt + φ). The horizontal axis is time in seconds.",
    view: { cx: 5, cy: 0, scale: 55 },
    build: () => [
      mkParam("A", 3, 0, 4, 0.1), mkParam("w", 2, 0.2, 6, 0.1), mkParam("phi", 0, -3.14, 3.14, 0.01),
      mkFn("A*cos(w*x + phi)", PALETTE[1]), mkFn("-A*w*sin(w*x + phi)", PALETTE[3]),
      mkPath("t", "A*cos(w*t + phi)", PALETTE[0], { trail: false }),
    ],
  },
  {
    id: "wave", title: "Waves", subtitle: "Travelling & standing", autoplay: true, sum: false, duration: 6.28,
    note: "Two counter-propagating waves y = A·sin(kx ∓ ωt) and their superposition, which forms a standing wave with fixed nodes.",
    view: { cx: 0, cy: 0, scale: 60 },
    build: () => [
      mkParam("A", 1, 0, 2, 0.05), mkParam("k", 2, 0.5, 5, 0.05), mkParam("w", 3, 0, 8, 0.1),
      mkFn("A*sin(k*x - w*t)", PALETTE[1]), mkFn("A*sin(k*x + w*t)", PALETTE[2]), mkFn("A*sin(k*x - w*t) + A*sin(k*x + w*t)", PALETTE[0]),
    ],
  },
  {
    id: "pendulum", title: "Pendulum", subtitle: "Small-angle model", autoplay: true, sum: false, duration: 8,
    note: "Small-angle pendulum θ(t) = θ₀·cos(√(g/L)·t). Valid for roughly θ₀ < 0.3 rad; larger amplitudes drift from the true motion.",
    view: { cx: 0, cy: -2, scale: 80 },
    build: () => [
      mkParam("L", 3, 0.5, 5, 0.1), mkParam("th0", 0.35, 0.05, 1.2, 0.01), mkParam("g", 9.81, 1, 25, 0.01),
      mkPoint("O", 0, 0, "#a4adb8"),
      mkPath("L*sin(th0*cos(sqrt(g/L)*t))", "-L*cos(th0*cos(sqrt(g/L)*t))", PALETTE[0], { tether: true, trail: false, vectors: true }),
    ],
  },
  {
    id: "lissajous", title: "Lissajous", subtitle: "Two-axis oscillation", autoplay: true, sum: false, duration: 6.3,
    note: "Perpendicular oscillations x = 3sin(at + δ), y = 3sin(bt). Rational frequency ratios a : b give closed figures.",
    view: { cx: 0, cy: 0, scale: 70 },
    build: () => [
      mkParam("a", 3, 1, 8, 1), mkParam("b", 2, 1, 8, 1), mkParam("d", 1.57, 0, 3.14, 0.01),
      mkPath("3*sin(a*t + d)", "3*sin(b*t)", PALETTE[4]),
    ],
  },
  {
    id: "rc", title: "RC circuit", subtitle: "Charge & discharge", autoplay: true, sum: false, duration: 10,
    note: "Capacitor charging V(t) = V(1 − e^(−t/RC)) and discharging V(t) = V·e^(−t/RC). The time constant is τ = RC.",
    view: { cx: 5.5, cy: 2.5, scale: 60 },
    build: () => [
      mkParam("V", 5, 1, 10, 0.1), mkParam("R", 2, 0.2, 5, 0.1), mkParam("C", 1, 0.2, 3, 0.1),
      mkFn("V*(1 - exp(-x/(R*C)))", PALETTE[1]), mkFn("V*exp(-x/(R*C))", PALETTE[3]),
      mkPath("t", "V*(1 - exp(-t/(R*C)))", PALETTE[0], { trail: false }),
    ],
  },
  {
    id: "forces", title: "Vector sum", subtitle: "Net force", autoplay: false, sum: true, duration: 10,
    note: "Drag the tips of F₁ and F₂. The dashed vector Σ is the resultant, the component-wise sum of all visible vectors.",
    view: { cx: 2, cy: 2, scale: 60 },
    build: () => [
      mkVector("F₁", 0, 0, 3, 1, PALETTE[1]), mkVector("F₂", 0, 0, 1, 3, PALETTE[2]),
    ],
  },
];

/* ------------------------------------------------------------------ */
/*  Small UI pieces                                                    */
/* ------------------------------------------------------------------ */

function NumInput({ value, onChange, label }: { value: number; onChange: (next: number) => void; label: string }) {
  const [text, setText] = useState(String(roundTo(value)));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setText(String(roundTo(value))); }, [value, focused]);
  return <input className="pstudio-num" inputMode="decimal" aria-label={label} value={text}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    onChange={(event) => {
      setText(event.target.value);
      const parsed = Number(event.target.value.replace(",", "."));
      if (event.target.value.trim() !== "" && Number.isFinite(parsed)) onChange(parsed);
    }} />;
}

function arrow(context: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width = 2, dashed = false) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 1.5) return;
  context.save();
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = width;
  context.setLineDash(dashed ? [6, 5] : []);
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();
  context.setLineDash([]);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = Math.min(11, length * 0.5);
  context.beginPath();
  context.moveTo(x2, y2);
  context.lineTo(x2 - head * Math.cos(angle - 0.4), y2 - head * Math.sin(angle - 0.4));
  context.lineTo(x2 - head * Math.cos(angle + 0.4), y2 - head * Math.sin(angle + 0.4));
  context.closePath();
  context.fill();
  context.restore();
}

function pathEnd(path: PathObj, scope: Scope, duration: number) {
  if (!path.ground) return duration;
  const yFn = getFn(path.yExpr);
  if (!yFn) return duration;
  const steps = 400;
  let previous = 0;
  for (let index = 1; index <= steps; index += 1) {
    const time = (duration * index) / steps;
    const y = safeEval(yFn, 0, { ...scope, t: time });
    if (Number.isFinite(y) && y < 0) {
      let low = previous;
      let high = time;
      for (let iteration = 0; iteration < 24; iteration += 1) {
        const mid = (low + high) / 2;
        const value = safeEval(yFn, 0, { ...scope, t: mid });
        if (Number.isFinite(value) && value < 0) high = mid; else low = mid;
      }
      return low;
    }
    previous = time;
  }
  return duration;
}

function pathPoint(path: PathObj, scope: Scope, time: number) {
  const xFn = getFn(path.xExpr);
  const yFn = getFn(path.yExpr);
  if (!xFn || !yFn) return null;
  const local = { ...scope, t: time };
  const x = safeEval(xFn, 0, local);
  const y = safeEval(yFn, 0, local);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

function pathKinematics(path: PathObj, scope: Scope, time: number) {
  const h = 1e-3;
  const before = pathPoint(path, scope, time - h);
  const here = pathPoint(path, scope, time);
  const after = pathPoint(path, scope, time + h);
  if (!before || !here || !after) return null;
  const vx = (after.x - before.x) / (2 * h);
  const vy = (after.y - before.y) / (2 * h);
  const ax = (after.x - 2 * here.x + before.x) / (h * h);
  const ay = (after.y - 2 * here.y + before.y) / (h * h);
  return { x: here.x, y: here.y, vx, vy, ax, ay, speed: Math.hypot(vx, vy), accel: Math.hypot(ax, ay) };
}

type Stored = { objs: Obj[]; view: View; duration: number; showSum: boolean; presetId: string };

function loadStored(): Stored | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Stored;
    const kinds = ["param", "fn", "path", "point", "vector"];
    if (!Array.isArray(parsed.objs) || !parsed.objs.every((item) => item && kinds.includes(item.kind))) return null;
    if (!parsed.view || !Number.isFinite(parsed.view.scale)) return null;
    return parsed;
  } catch { return null; }
}

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

export default function PhysicsStudio({ onRecord, onNotify }: Props) {
  const stored = useMemo(loadStored, []);
  const [presetId, setPresetId] = useState(stored?.presetId ?? PRESETS[0].id);
  const [objs, setObjs] = useState<Obj[]>(() => stored?.objs ?? PRESETS[0].build());
  const [view, setView] = useState<View>(stored?.view ?? PRESETS[0].view);
  const [duration, setDuration] = useState(stored?.duration ?? PRESETS[0].duration);
  const [showSum, setShowSum] = useState(stored?.showSum ?? false);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(stored ? false : PRESETS[0].autoplay);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [tool, setTool] = useState<Tool>("move");
  const [snap, setSnap] = useState(false);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [pending, setPending] = useState<{ x: number; y: number } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [size, setSize] = useState({ w: 640, h: 440 });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const tRef = useRef<number>(0);
  const cycleRef = useRef(0);
  const dragRef = useRef<{ mode: "pan"; px: number; py: number; cx: number; cy: number } | { mode: "obj"; id: string; part: "point" | "tip" | "origin" } | null>(null);

  const hasAnim = objs.some((item) => item.kind === "param" && item.anim);
  const params = useMemo(() => paramsOf(objs), [objs]);
  const scope = useMemo<Scope>(() => ({ ...params, t }), [params, t]);
  const preset = PRESETS.find((item) => item.id === presetId);

  const toScreen = (x: number, y: number) => ({ px: size.w / 2 + (x - view.cx) * view.scale, py: size.h / 2 - (y - view.cy) * view.scale });
  const toWorld = (px: number, py: number) => ({ x: view.cx + (px - size.w / 2) / view.scale, y: view.cy - (py - size.h / 2) / view.scale });
  const gridStep = tickStep(size.w / view.scale);
  const snapValue = (value: number) => snap ? Math.round(value / gridStep) * gridStep : value;

  const updateObj = (id: string, patch: Partial<Obj>) => setObjs((current) => current.map((item) => item.id === id ? ({ ...item, ...patch } as Obj) : item));
  const removeObj = (id: string) => { setObjs((current) => current.filter((item) => item.id !== id)); setSelectedId((current) => current === id ? null : current); };

  /* ---- animation loop (time + animated parameters) ---- */
  useEffect(() => {
    if (!playing && !hasAnim) return;
    let frame = 0;
    let previous = 0;
    const step = (timestamp: number) => {
      if (!previous) previous = timestamp;
      const delta = Math.min((timestamp - previous) / 1000, 0.08);
      previous = timestamp;
      if (playing) {
        const cycle = Math.max(0.2, Math.min(duration, cycleRef.current || duration));
        let next = tRef.current + delta * speed;
        if (next >= cycle) {
          if (loop) next = next % cycle;
          else { next = cycle; setPlaying(false); }
        }
        tRef.current = next;
        setT(next);
      }
      if (hasAnim) {
        setObjs((current) => current.map((item, index) => {
          if (item.kind !== "param" || !item.anim) return item;
          const phase = (timestamp / 6000 + index * 0.173) % 1;
          const triangle = phase < 0.5 ? phase * 2 : 2 - phase * 2;
          const raw = item.min + (item.max - item.min) * triangle;
          return { ...item, value: roundTo(Math.round(raw / item.step) * item.step, 6) };
        }));
      }
      frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [playing, hasAnim, speed, duration, loop]);

  /* ---- canvas size ---- */
  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const measure = () => { const bounds = element.getBoundingClientRect(); if (bounds.width > 20 && bounds.height > 20) setSize({ w: bounds.width, h: bounds.height }); };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  /* ---- wheel zoom (non-passive) ---- */
  useEffect(() => {
    const element = canvasRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const bounds = element.getBoundingClientRect();
      const px = event.clientX - bounds.left;
      const py = event.clientY - bounds.top;
      setView((current) => {
        const next = clamp(current.scale * Math.exp(-event.deltaY * 0.0015), 3, 6000);
        const wx = current.cx + (px - bounds.width / 2) / current.scale;
        const wy = current.cy - (py - bounds.height / 2) / current.scale;
        return { scale: next, cx: wx - (px - bounds.width / 2) / next, cy: wy + (py - bounds.height / 2) / next };
      });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  /* ---- persistence ---- */
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ objs, view, duration, showSum, presetId } satisfies Stored)); } catch { /* storage unavailable */ }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [objs, view, duration, showSum, presetId]);

  /* ---- derived physics ---- */
  const firstPath = objs.find((item): item is PathObj => item.kind === "path" && item.visible);
  const pathInfo = useMemo(() => {
    if (!firstPath) return null;
    const end = pathEnd(firstPath, params, duration);
    let maxY = -Infinity;
    let maxYTime = 0;
    for (let index = 0; index <= 300; index += 1) {
      const time = (end * index) / 300;
      const point = pathPoint(firstPath, params, time);
      if (point && point.y > maxY) { maxY = point.y; maxYTime = time; }
    }
    const last = pathPoint(firstPath, params, end);
    return { end, maxY: Number.isFinite(maxY) ? maxY : Number.NaN, maxYTime, finalX: last?.x ?? Number.NaN };
  }, [firstPath, params, duration]);
  cycleRef.current = firstPath?.ground && pathInfo ? pathInfo.end + 0.8 : duration;
  const kinematics = firstPath && pathInfo ? pathKinematics(firstPath, params, Math.min(t, pathInfo.end)) : null;

  const visibleVectors = objs.filter((item): item is VectorObj => item.kind === "vector" && item.visible);
  const resultant = visibleVectors.length ? { vx: visibleVectors.reduce((sum, item) => sum + item.vx, 0), vy: visibleVectors.reduce((sum, item) => sum + item.vy, 0), ox: visibleVectors[0].ox, oy: visibleVectors[0].oy } : null;
  const selected = objs.find((item) => item.id === selectedId) ?? null;

  /* ---- drawing ---- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.w * ratio);
    canvas.height = Math.round(size.h * ratio);
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const styles = getComputedStyle(canvas);
    const pick = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
    const background = pick("--panel-soft", "#241d22");
    const gridColor = pick("--grid", "rgba(215,187,198,.08)");
    const textColor = pick("--muted", "#c4b8bf");
    const axisColor = pick("--dim", "#9e8d95");
    const { w, h } = size;
    const sx = (x: number) => w / 2 + (x - view.cx) * view.scale;
    const sy = (y: number) => h / 2 - (y - view.cy) * view.scale;

    context.fillStyle = background;
    context.fillRect(0, 0, w, h);

    // grid
    const step = tickStep(w / view.scale);
    context.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    context.lineWidth = 1;
    const x0 = Math.floor((view.cx - w / 2 / view.scale) / step) * step;
    const x1 = view.cx + w / 2 / view.scale;
    const y0 = Math.floor((view.cy - h / 2 / view.scale) / step) * step;
    const y1 = view.cy + h / 2 / view.scale;
    const axisY = clamp(sy(0), 14, h - 6);
    const axisX = clamp(sx(0), 6, w - 28);
    context.fillStyle = textColor;
    for (let gx = x0; gx <= x1 + step; gx += step) {
      const px = Math.round(sx(gx)) + 0.5;
      context.strokeStyle = gridColor;
      context.beginPath(); context.moveTo(px, 0); context.lineTo(px, h); context.stroke();
      if (Math.abs(gx) > step / 2) { context.textAlign = "center"; context.fillText(formatNumber(gx, 6), px, Math.min(h - 3, axisY + 13)); }
    }
    for (let gy = y0; gy <= y1 + step; gy += step) {
      const py = Math.round(sy(gy)) + 0.5;
      context.strokeStyle = gridColor;
      context.beginPath(); context.moveTo(0, py); context.lineTo(w, py); context.stroke();
      if (Math.abs(gy) > step / 2) { context.textAlign = "left"; context.fillText(formatNumber(gy, 6), axisX + 5, py - 3); }
    }
    context.strokeStyle = axisColor;
    context.lineWidth = 1.2;
    context.beginPath(); context.moveTo(0, Math.round(sy(0)) + 0.5); context.lineTo(w, Math.round(sy(0)) + 0.5); context.stroke();
    context.beginPath(); context.moveTo(Math.round(sx(0)) + 0.5, 0); context.lineTo(Math.round(sx(0)) + 0.5, h); context.stroke();

    // functions y = f(x, t)
    for (const item of objs) {
      if (item.kind !== "fn" || !item.visible) continue;
      const fn = getFn(item.expr);
      if (!fn) continue;
      context.strokeStyle = item.color;
      context.lineWidth = item.id === selectedId ? 3 : 2;
      context.beginPath();
      let pen = false;
      let previousY = 0;
      for (let px = 0; px <= w; px += 1.5) {
        const wx = view.cx + (px - w / 2) / view.scale;
        const value = safeEval(fn, wx, scope);
        if (!Number.isFinite(value) || Math.abs(value) > 1e7) { pen = false; continue; }
        const py = sy(value);
        if (pen && Math.abs(py - previousY) > h * 1.5) pen = false;
        if (!pen) { context.moveTo(px, py); pen = true; } else context.lineTo(px, py);
        previousY = py;
      }
      context.stroke();
    }

    // paths x(t), y(t) with moving body
    for (const item of objs) {
      if (item.kind !== "path" || !item.visible) continue;
      const end = pathEnd(item, params, duration);
      const samples = 360;
      context.lineWidth = item.id === selectedId ? 2.6 : 1.6;
      context.strokeStyle = item.color;
      context.globalAlpha = 0.35;
      context.setLineDash([5, 5]);
      context.beginPath();
      let started = false;
      for (let index = 0; index <= samples; index += 1) {
        const point = pathPoint(item, params, (end * index) / samples);
        if (!point) { started = false; continue; }
        if (!started) { context.moveTo(sx(point.x), sy(point.y)); started = true; } else context.lineTo(sx(point.x), sy(point.y));
      }
      context.stroke();
      context.setLineDash([]);
      context.globalAlpha = 1;
      const now = Math.min(t, end);
      if (item.trail) {
        context.lineWidth = 2.6;
        context.beginPath();
        started = false;
        const trailSteps = Math.max(2, Math.ceil((now / Math.max(end, 1e-9)) * samples));
        for (let index = 0; index <= trailSteps; index += 1) {
          const point = pathPoint(item, params, (now * index) / trailSteps);
          if (!point) { started = false; continue; }
          if (!started) { context.moveTo(sx(point.x), sy(point.y)); started = true; } else context.lineTo(sx(point.x), sy(point.y));
        }
        context.stroke();
      }
      const body = pathPoint(item, params, now);
      if (!body) continue;
      if (item.tether) {
        context.strokeStyle = axisColor;
        context.lineWidth = 1.4;
        context.beginPath(); context.moveTo(sx(0), sy(0)); context.lineTo(sx(body.x), sy(body.y)); context.stroke();
      }
      if (item.vectors) {
        const motion = pathKinematics(item, params, now);
        if (motion) {
          arrow(context, sx(body.x), sy(body.y), sx(body.x + motion.vx * 0.3), sy(body.y + motion.vy * 0.3), "#43c59e", 2);
          arrow(context, sx(body.x), sy(body.y), sx(body.x + motion.ax * 0.3), sy(body.y + motion.ay * 0.3), "#f2b134", 2);
          context.fillStyle = "#43c59e"; context.textAlign = "left";
          context.fillText("v", sx(body.x + motion.vx * 0.3) + 5, sy(body.y + motion.vy * 0.3) - 5);
          context.fillStyle = "#f2b134";
          context.fillText("a", sx(body.x + motion.ax * 0.3) + 5, sy(body.y + motion.ay * 0.3) - 5);
        }
      }
      context.fillStyle = item.color;
      context.strokeStyle = "#ffffff";
      context.lineWidth = 1.5;
      context.beginPath(); context.arc(sx(body.x), sy(body.y), 6, 0, Math.PI * 2); context.fill(); context.stroke();
    }

    // vectors
    for (const item of objs) {
      if (item.kind !== "vector" || !item.visible) continue;
      const tipX = sx(item.ox + item.vx);
      const tipY = sy(item.oy + item.vy);
      arrow(context, sx(item.ox), sy(item.oy), tipX, tipY, item.color, item.id === selectedId ? 3.4 : 2.4);
      context.fillStyle = item.color;
      context.beginPath(); context.arc(tipX, tipY, 4, 0, Math.PI * 2); context.fill();
      context.font = "bold 12px ui-sans-serif, system-ui, sans-serif";
      context.textAlign = "left";
      context.fillText(item.name, (sx(item.ox) + tipX) / 2 + 6, (sy(item.oy) + tipY) / 2 - 6);
      context.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    }
    if (showSum && resultant && visibleVectors.length > 1) {
      const tipX = sx(resultant.ox + resultant.vx);
      const tipY = sy(resultant.oy + resultant.vy);
      arrow(context, sx(resultant.ox), sy(resultant.oy), tipX, tipY, "#ffffff", 2.6, true);
      context.fillStyle = "#ffffff"; context.font = "bold 12px ui-sans-serif, system-ui, sans-serif"; context.textAlign = "left";
      context.fillText("Σ", tipX + 7, tipY - 6);
      context.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    }

    // points
    for (const item of objs) {
      if (item.kind !== "point" || !item.visible) continue;
      const px = sx(item.x);
      const py = sy(item.y);
      context.fillStyle = item.color;
      context.strokeStyle = item.id === selectedId ? "#ffffff" : background;
      context.lineWidth = 2;
      context.beginPath(); context.arc(px, py, 5.5, 0, Math.PI * 2); context.fill(); context.stroke();
      context.fillStyle = textColor; context.textAlign = "left";
      context.fillText(`${item.name} (${formatNumber(item.x, 2)}, ${formatNumber(item.y, 2)})`, px + 9, py - 8);
    }

    // pending vector preview + hover trace
    if (pending) {
      context.fillStyle = "#ffffff";
      context.beginPath(); context.arc(sx(pending.x), sy(pending.y), 4, 0, Math.PI * 2); context.fill();
      if (hover) arrow(context, sx(pending.x), sy(pending.y), sx(hover.x), sy(hover.y), "rgba(255,255,255,.7)", 1.8, true);
    }
    if (hover && tool === "move") {
      const px = sx(hover.x);
      context.strokeStyle = axisColor; context.globalAlpha = 0.45; context.lineWidth = 1; context.setLineDash([3, 4]);
      context.beginPath(); context.moveTo(px, 0); context.lineTo(px, h); context.stroke();
      context.setLineDash([]); context.globalAlpha = 1;
      for (const item of objs) {
        if (item.kind !== "fn" || !item.visible) continue;
        const fn = getFn(item.expr);
        if (!fn) continue;
        const value = safeEval(fn, hover.x, scope);
        if (!Number.isFinite(value)) continue;
        context.fillStyle = item.color;
        context.beginPath(); context.arc(px, sy(value), 4, 0, Math.PI * 2); context.fill();
      }
    }
    if (hover) {
      context.fillStyle = textColor; context.textAlign = "right";
      context.fillText(`x = ${formatNumber(hover.x, 3)}   y = ${formatNumber(hover.y, 3)}`, w - 10, h - 10);
    }
  }, [objs, view, t, size, hover, pending, selectedId, duration, showSum, tool, scope, params, resultant, visibleVectors.length]);

  /* ---- pointer interaction ---- */
  const localPoint = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { px: event.clientX - bounds.left, py: event.clientY - bounds.top };
  };

  const hitTest = (px: number, py: number): { id: string; part: "point" | "tip" | "origin" } | null => {
    const radius = 11;
    for (let index = objs.length - 1; index >= 0; index -= 1) {
      const item = objs[index];
      if (!item.visible) continue;
      if (item.kind === "vector") {
        const tip = toScreen(item.ox + item.vx, item.oy + item.vy);
        if (Math.hypot(tip.px - px, tip.py - py) < radius) return { id: item.id, part: "tip" };
        const origin = toScreen(item.ox, item.oy);
        if (Math.hypot(origin.px - px, origin.py - py) < radius) return { id: item.id, part: "origin" };
      }
      if (item.kind === "point") {
        const spot = toScreen(item.x, item.y);
        if (Math.hypot(spot.px - px, spot.py - py) < radius) return { id: item.id, part: "point" };
      }
    }
    return null;
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    wrapRef.current?.focus();
    const { px, py } = localPoint(event);
    const hit = hitTest(px, py);
    if (hit) { dragRef.current = { mode: "obj", id: hit.id, part: hit.part }; setSelectedId(hit.id); return; }
    const world = toWorld(px, py);
    const x = snapValue(world.x);
    const y = snapValue(world.y);
    if (tool === "point") {
      setObjs((current) => [...current, { id: uid(), kind: "point", color: colorFor(current), visible: true, name: nextName(current, "point"), x: roundTo(x), y: roundTo(y) }]);
      return;
    }
    if (tool === "vector") {
      if (!pending) { setPending({ x, y }); return; }
      setObjs((current) => [...current, { id: uid(), kind: "vector", color: colorFor(current), visible: true, name: nextName(current, "vector"), ox: roundTo(pending.x), oy: roundTo(pending.y), vx: roundTo(x - pending.x), vy: roundTo(y - pending.y) }]);
      setPending(null);
      return;
    }
    setSelectedId(null);
    dragRef.current = { mode: "pan", px, py, cx: view.cx, cy: view.cy };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const { px, py } = localPoint(event);
    const world = toWorld(px, py);
    setHover(world);
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.mode === "pan") {
      setView((current) => ({ ...current, cx: drag.cx - (px - drag.px) / current.scale, cy: drag.cy + (py - drag.py) / current.scale }));
      return;
    }
    const x = roundTo(snapValue(world.x));
    const y = roundTo(snapValue(world.y));
    setObjs((current) => current.map((item) => {
      if (item.id !== drag.id) return item;
      if (item.kind === "point") return { ...item, x, y };
      if (item.kind === "vector") {
        if (drag.part === "tip") return { ...item, vx: roundTo(x - item.ox), vy: roundTo(y - item.oy) };
        return { ...item, ox: x, oy: y };
      }
      return item;
    }));
  };

  const onPointerUp = () => { dragRef.current = null; };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA") return;
    if ((event.key === "Delete" || event.key === "Backspace") && selectedId) { event.preventDefault(); removeObj(selectedId); }
    if (event.key === "Escape") { setPending(null); setTool("move"); setSelectedId(null); }
    if (event.key === " ") { event.preventDefault(); setPlaying((value) => !value); }
  };

  /* ---- actions ---- */
  const applyPreset = (next: Preset) => {
    setPresetId(next.id);
    setObjs(next.build());
    setView(next.view);
    setDuration(next.duration);
    setShowSum(next.sum);
    tRef.current = 0;
    setT(0);
    setPlaying(next.autoplay);
    setSelectedId(null);
    setPending(null);
    setTool("move");
  };

  const addFromInput = () => {
    if (!input.trim()) return;
    const result = parseInput(input, objs);
    if (!result.ok) { onNotify(result.error, "error"); return; }
    setObjs(result.objs);
    setInput("");
  };

  const resetTime = () => { tRef.current = 0; setT(0); setPlaying(false); };
  const fitView = () => { if (preset) setView(preset.view); else setView({ cx: 0, cy: 0, scale: 50 }); };

  const exportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `physics-board-${presetId}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    onNotify("Board exported as PNG.");
  };

  const saveSnapshot = () => {
    const parts = objs.flatMap((item) => item.kind === "fn" ? [`y = ${item.expr}`] : item.kind === "path" ? [`(${item.xExpr}, ${item.yExpr})`] : item.kind === "param" ? [`${item.name} = ${formatNumber(item.value, 4)}`] : []);
    const summary = kinematics && pathInfo
      ? `t=${formatNumber(t, 3)} s; x=${formatNumber(kinematics.x, 4)}, y=${formatNumber(kinematics.y, 4)}; |v|=${formatNumber(kinematics.speed, 4)}; apex=${formatNumber(pathInfo.maxY, 4)}`
      : resultant ? `Σ = (${formatNumber(resultant.vx, 4)}, ${formatNumber(resultant.vy, 4)}); |Σ| = ${formatNumber(Math.hypot(resultant.vx, resultant.vy), 4)}` : `t = ${formatNumber(t, 3)} s`;
    onRecord("Physics board", `${preset?.title ?? "Board"}: ${parts.join("; ")}`.slice(0, 400), summary);
    onNotify("Board state saved to history.");
  };

  const finiteOr = (value: number, fallback = "—") => Number.isFinite(value) ? formatNumber(value, 4) : fallback;
  const hintForTool = tool === "move" ? "Drag points, vector tips and origins. Drag empty space to pan. Scroll to zoom." : tool === "point" ? "Click the canvas to place a point." : pending ? "Click again to set the vector tip. Esc cancels." : "Click to set the vector origin, then click for its tip.";

  return <div className="pstudio">
    <div className="pstudio-hero"><span className="pstudio-eyebrow">SIMULAB / PHYSICS BOARD</span><h2>Physics <em>Board</em></h2><p>Графики, ползунки, векторы и движущиеся тела — как в GeoGebra, но с физикой.</p></div>
    <div className="pstudio-presets" role="tablist" aria-label="Physics board presets">
      {PRESETS.map((item) => <button key={item.id} role="tab" aria-selected={presetId === item.id} className={presetId === item.id ? "selected" : ""} onClick={() => applyPreset(item)}><b>{item.title}</b><small>{item.subtitle}</small></button>)}
    </div>
    {preset && presetId === preset.id && <p className="pstudio-note">{preset.note}</p>}

    <div className="pstudio-layout">
      <aside className="panel pstudio-algebra">
        <div className="panel-heading"><div><span className="eyebrow-label">ALGEBRA VIEW</span><h3>Objects</h3></div></div>
        <form className="pstudio-input" onSubmit={(event) => { event.preventDefault(); addFromInput(); }}>
          <MathInput value={input} onChange={setInput} onEnter={() => addFromInput()} placeholder="a = 2  ·  sin(a*x - t)  ·  (1, 2)" ariaLabel="Add object" compact className="pstudio-add-input" />
          <button className="button button-primary" type="submit" title="Add object" aria-label="Add object"><Plus size={14} /></button>
        </form>
        <p className="pstudio-syntax"><code>a = 2</code> slider · <code>y = f(x, t)</code> graph · <code>(x, y)</code> point · <code>vec(vx, vy)</code> vector · <code>path(x(t), y(t))</code> moving body</p>

        <div className="pstudio-objects">
          {objs.map((item) => <div key={item.id} className={`pstudio-row ${selectedId === item.id ? "selected" : ""} ${item.kind}`} onClick={() => setSelectedId(item.id)}>
            {item.kind === "param" && <>
              <div className="pstudio-row-head"><span className="pstudio-name">{item.name}</span><NumInput label={`${item.name} value`} value={item.value} onChange={(value) => updateObj(item.id, { value, min: Math.min(item.min, value), max: Math.max(item.max, value) })} />
                <button className={`pstudio-icon ${item.anim ? "active" : ""}`} title={item.anim ? "Stop animating" : "Animate parameter"} aria-label="Animate parameter" onClick={(event) => { event.stopPropagation(); updateObj(item.id, { anim: !item.anim }); }}>{item.anim ? <Pause size={12} /> : <Play size={12} />}</button>
                <button className="pstudio-icon" title="Delete" aria-label="Delete" onClick={(event) => { event.stopPropagation(); removeObj(item.id); }}><Trash2 size={12} /></button></div>
              <input type="range" aria-label={`${item.name} slider`} min={item.min} max={item.max} step={item.step} value={item.value} onChange={(event) => updateObj(item.id, { value: Number(event.target.value), anim: false })} />
              <div className="pstudio-range"><NumInput label={`${item.name} minimum`} value={item.min} onChange={(value) => updateObj(item.id, { min: Math.min(value, item.max - item.step) })} /><span>to</span><NumInput label={`${item.name} maximum`} value={item.max} onChange={(value) => updateObj(item.id, { max: Math.max(value, item.min + item.step) })} /></div>
            </>}
            {item.kind === "fn" && <div className="pstudio-row-head">
              <button className="pstudio-dot" style={{ background: item.color, opacity: item.visible ? 1 : 0.3 }} aria-label="Toggle visibility" title="Toggle visibility" onClick={(event) => { event.stopPropagation(); updateObj(item.id, { visible: !item.visible }); }} />
              <span className="pstudio-name">y =</span>
              <MathInput className={`pstudio-math-wrap ${getFn(item.expr) ? "" : "invalid"}`} value={item.expr} ariaLabel="Function expression" onChange={(value) => updateObj(item.id, { expr: value })}
                onBlur={() => { const created = missingParams([item.expr], paramsOf(objs)); if (created.length) setObjs((current) => [...current, ...created]); }} compact />
              <button className="pstudio-icon" title="Delete" aria-label="Delete" onClick={(event) => { event.stopPropagation(); removeObj(item.id); }}><Trash2 size={12} /></button></div>}
            {item.kind === "path" && <>
              <div className="pstudio-row-head">
                <button className="pstudio-dot" style={{ background: item.color, opacity: item.visible ? 1 : 0.3 }} aria-label="Toggle visibility" title="Toggle visibility" onClick={(event) => { event.stopPropagation(); updateObj(item.id, { visible: !item.visible }); }} />
                <span className="pstudio-name">body</span>
                <button className="pstudio-icon" title="Delete" aria-label="Delete" onClick={(event) => { event.stopPropagation(); removeObj(item.id); }}><Trash2 size={12} /></button></div>
              <label className="pstudio-field">x(t)<MathInput className={`pstudio-math-wrap ${getFn(item.xExpr) ? "" : "invalid"}`} value={item.xExpr} ariaLabel="x of t" onChange={(value) => updateObj(item.id, { xExpr: value })} onBlur={() => { const created = missingParams([item.xExpr], paramsOf(objs)); if (created.length) setObjs((current) => [...current, ...created]); }} compact /></label>
              <label className="pstudio-field">y(t)<MathInput className={`pstudio-math-wrap ${getFn(item.yExpr) ? "" : "invalid"}`} value={item.yExpr} ariaLabel="y of t" onChange={(value) => updateObj(item.id, { yExpr: value })} onBlur={() => { const created = missingParams([item.yExpr], paramsOf(objs)); if (created.length) setObjs((current) => [...current, ...created]); }} compact /></label>
              <div className="pstudio-flags">
                <label><input type="checkbox" checked={item.trail} onChange={(event) => updateObj(item.id, { trail: event.target.checked })} />trail</label>
                <label><input type="checkbox" checked={item.vectors} onChange={(event) => updateObj(item.id, { vectors: event.target.checked })} />v / a</label>
                <label><input type="checkbox" checked={item.ground} onChange={(event) => updateObj(item.id, { ground: event.target.checked })} />stop at y=0</label>
                <label><input type="checkbox" checked={item.tether} onChange={(event) => updateObj(item.id, { tether: event.target.checked })} />rod to O</label>
              </div>
            </>}
            {item.kind === "point" && <div className="pstudio-row-head">
              <button className="pstudio-dot" style={{ background: item.color, opacity: item.visible ? 1 : 0.3 }} aria-label="Toggle visibility" title="Toggle visibility" onClick={(event) => { event.stopPropagation(); updateObj(item.id, { visible: !item.visible }); }} />
              <span className="pstudio-name">{item.name}</span><span className="pstudio-paren">(</span><NumInput label={`${item.name} x`} value={item.x} onChange={(value) => updateObj(item.id, { x: value })} /><span className="pstudio-paren">,</span><NumInput label={`${item.name} y`} value={item.y} onChange={(value) => updateObj(item.id, { y: value })} /><span className="pstudio-paren">)</span>
              <button className="pstudio-icon" title="Delete" aria-label="Delete" onClick={(event) => { event.stopPropagation(); removeObj(item.id); }}><Trash2 size={12} /></button></div>}
            {item.kind === "vector" && <>
              <div className="pstudio-row-head">
                <button className="pstudio-dot" style={{ background: item.color, opacity: item.visible ? 1 : 0.3 }} aria-label="Toggle visibility" title="Toggle visibility" onClick={(event) => { event.stopPropagation(); updateObj(item.id, { visible: !item.visible }); }} />
                <span className="pstudio-name">{item.name}</span><span className="pstudio-paren">⟨</span><NumInput label={`${item.name} x component`} value={item.vx} onChange={(value) => updateObj(item.id, { vx: value })} /><span className="pstudio-paren">,</span><NumInput label={`${item.name} y component`} value={item.vy} onChange={(value) => updateObj(item.id, { vy: value })} /><span className="pstudio-paren">⟩</span>
                <button className="pstudio-icon" title="Delete" aria-label="Delete" onClick={(event) => { event.stopPropagation(); removeObj(item.id); }}><Trash2 size={12} /></button></div>
              <small className="pstudio-sub">|{item.name}| = {formatNumber(Math.hypot(item.vx, item.vy), 4)} · angle {formatNumber((Math.atan2(item.vy, item.vx) * 180) / Math.PI, 2)}°</small>
            </>}
          </div>)}
          {!objs.length && <p className="pstudio-empty">The board is empty. Pick a preset or type an expression above.</p>}
        </div>
      </aside>

      <section className="pstudio-stage">
        <div className="pstudio-toolbar">
          <div className="pstudio-tools" role="radiogroup" aria-label="Tool">
            {([["move", "↖ Move"], ["point", "● Point"], ["vector", "→ Vector"]] as [Tool, string][]).map(([id, label]) => <button key={id} role="radio" aria-checked={tool === id} className={tool === id ? "selected" : ""} onClick={() => { setTool(id); setPending(null); }}>{label}</button>)}
          </div>
          <label className="pstudio-check"><input type="checkbox" checked={snap} onChange={(event) => setSnap(event.target.checked)} />Snap to grid</label>
          <label className="pstudio-check"><input type="checkbox" checked={showSum} onChange={(event) => setShowSum(event.target.checked)} />Resultant Σ</label>
          <span className="pstudio-spacer" />
          <button className="button button-quiet" onClick={fitView} title="Reset view"><Focus size={13} />View</button>
          <button className="button button-quiet" onClick={exportPng} title="Export PNG"><Download size={13} />PNG</button>
          <button className="button button-soft" onClick={saveSnapshot} title="Save state to history"><Save size={13} />Save</button>
        </div>

        <div className="pstudio-canvas-wrap panel" ref={wrapRef} tabIndex={0} onKeyDown={onKeyDown} aria-label="Interactive physics board">
          <canvas ref={canvasRef} className={`pstudio-canvas tool-${tool}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={() => { setHover(null); dragRef.current = null; }} />
        </div>
        <p className="pstudio-hint">{hintForTool} <kbd>Space</kbd> play/pause · <kbd>Del</kbd> delete selected</p>

        <div className="panel pstudio-timebar">
          <button className="button button-primary" onClick={() => { if (t >= duration - 1e-6) { tRef.current = 0; setT(0); } setPlaying((value) => !value); }}>{playing ? <Pause size={14} /> : <Play size={14} />}{playing ? "Pause" : "Play"}</button>
          <button className="button button-quiet" onClick={resetTime}><RotateCcw size={14} />Reset</button>
          <label className="pstudio-time">
            <span>t = <b>{formatNumber(t, 2)}</b> s</span>
            <input type="range" aria-label="Time" min={0} max={duration} step={0.01} value={Math.min(t, duration)} onChange={(event) => { const next = Number(event.target.value); tRef.current = next; setT(next); }} />
          </label>
          <label className="pstudio-small">Duration<NumInput label="Duration" value={duration} onChange={(value) => setDuration(clamp(value, 0.5, 120))} /></label>
          <label className="pstudio-small">Speed<select className="select-control" value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>{[0.25, 0.5, 1, 2, 4].map((item) => <option key={item} value={item}>{item}×</option>)}</select></label>
          <label className="pstudio-check"><input type="checkbox" checked={loop} onChange={(event) => setLoop(event.target.checked)} />Loop</label>
        </div>

        <div className="pstudio-readouts">
          {kinematics && pathInfo && <div className="panel pstudio-card">
            <span className="eyebrow-label">KINEMATICS / FIRST BODY</span>
            <div className="pstudio-grid">
              <div><span>x</span><b>{finiteOr(kinematics.x)}</b></div><div><span>y</span><b>{finiteOr(kinematics.y)}</b></div>
              <div><span>|v|</span><b>{finiteOr(kinematics.speed)}</b></div><div><span>|a|</span><b>{finiteOr(kinematics.accel)}</b></div>
              <div><span>vₓ</span><b>{finiteOr(kinematics.vx)}</b></div><div><span>v_y</span><b>{finiteOr(kinematics.vy)}</b></div>
              <div><span>Max y</span><b>{finiteOr(pathInfo.maxY)}</b></div><div><span>at t</span><b>{finiteOr(pathInfo.maxYTime)}</b></div>
              {firstPath?.ground && <><div><span>Flight time</span><b>{finiteOr(pathInfo.end)}</b></div><div><span>Range</span><b>{finiteOr(pathInfo.finalX)}</b></div></>}
            </div>
          </div>}
          {resultant && showSum && visibleVectors.length > 1 && <div className="panel pstudio-card">
            <span className="eyebrow-label">RESULTANT Σ</span>
            <div className="pstudio-grid">
              <div><span>Σₓ</span><b>{finiteOr(resultant.vx)}</b></div><div><span>Σ_y</span><b>{finiteOr(resultant.vy)}</b></div>
              <div><span>|Σ|</span><b>{finiteOr(Math.hypot(resultant.vx, resultant.vy))}</b></div><div><span>Angle</span><b>{finiteOr((Math.atan2(resultant.vy, resultant.vx) * 180) / Math.PI, "—")}°</b></div>
            </div>
          </div>}
          {selected && selected.kind === "fn" && hover && <div className="panel pstudio-card">
            <span className="eyebrow-label">SELECTED FUNCTION</span>
            <div className="pstudio-grid"><div><span>x</span><b>{finiteOr(hover.x)}</b></div><div><span>f(x)</span><b>{(() => { const fn = getFn(selected.expr); return fn ? finiteOr(safeEval(fn, hover.x, scope)) : "—"; })()}</b></div></div>
          </div>}
        </div>
      </section>
    </div>
  </div>;

}
