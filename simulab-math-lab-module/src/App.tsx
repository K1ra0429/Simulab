import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import BrainExplorer from "./components/BrainExplorer";
import CodeStudio from "./components/CodeStudio";
import DataLab from "./components/DataLab";
import PhetLibrary from "./components/PhetLibrary";
import {
  Activity, ArrowDownUp, ArrowUpRight, Atom, Bell, BookMarked, BookOpen, Cpu, Dna,
  Bookmark, Calculator, Check, ChevronDown, ChevronRight, CircleHelp, Clock3, Copy,
  Database, Download, Ellipsis, Expand, Eye, EyeOff, FilePlus2, FileText, Filter, Focus, FunctionSquare,
  Grid2X2, Hash, History, Info, Layers3, LayoutDashboard, Library, LineChart,
  Menu, Minus, MoveRight, PanelLeftClose, PanelLeftOpen, Pause, Play,
  Pi, Plus, Radius, RotateCcw, Ruler, Save, Search, Settings, Shapes, Sigma,
  SlidersHorizontal, SquareFunction, Trash2, TrendingDown,
  TrendingUp, X, XCircle, Zap, type LucideIcon,
} from "lucide-react";
import GraphPlot, { type GraphFunction } from "./components/GraphPlot";
import {
  cleanExpression, compileFunction, formatNumber, math, numericIntegral,
  numericRoots, polynomialFrom, realPolynomialRoots,
} from "./mathTools";
import {
  formatPolynomial, integratePolynomialCoefficients, rationalText, safeEvaluate,
  solveEquation, solveLinearInequality, solveSystem, subtractCoefficients,
  type EquationResult,
} from "./mathSolver";
import {
  convertUnit, SCIENCE_FORMULAS, solveScienceFormula, UNIT_GROUPS,
  type ScienceDomain, type ScienceFormula,
} from "./scienceTools";

type AppView =
  | "Dashboard" | "Overview" | "Graph Studio" | "Equation Solver" | "Function Explorer" | "Calculus Lab"
  | "Matrix Calculator" | "Geometry Lab" | "Trigonometry Lab" | "Quick Tools" | "Concept Library"
  | "Formula Library" | "Recent Calculations" | "Projects" | "Math Overview"
  | "Physics Lab" | "Engineering Lab" | "Scientific Formula Lab" | "Unit Converter" | "Code Lab" | "Science Lab" | "Research Hub" | "Video Materials" | "SIMULAB Data";

type HistoryItem = { id: string; expression: string; result: string; type: string; timestamp: number };
type Project = {
  id: string; name: string; description: string; category: string; template: string; created: number;
  updated: number; functions: GraphFunction[]; notes: string; selectedTools?: string[]; calculations?: HistoryItem[];
};
type Metrics = { solved: number; explored: number; graphs: number; calculations: number; activeSeconds: number };
type Notice = { id: string; message: string; type: "success" | "error" | "info" };

const STORAGE = {
  history: "simulab-math-history-v1",
  projects: "simulab-math-projects-v1",
  bookmarks: "simulab-math-bookmarks-v1",
  metrics: "simulab-math-metrics-v1",
  graph: "simulab-math-graph-v1",
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* The current session remains usable when browser storage is unavailable. */ }
}

function makeId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const NAV_ITEMS: { label: string; icon: LucideIcon; view?: AppView; disabled?: boolean }[] = [
  { label: "Dashboard", icon: LayoutDashboard, view: "Dashboard" },
  { label: "Math Lab", icon: Pi, view: "Overview" },
  { label: "Physics Lab", icon: Atom, view: "Physics Lab" },
  { label: "Code Lab", icon: FunctionSquare, view: "Code Lab" },
  { label: "Engineering Lab", icon: Cpu, view: "Engineering Lab" },
  { label: "Science Lab", icon: Dna, view: "Science Lab" },
  { label: "Research Hub", icon: BookOpen, view: "Research Hub" },
  { label: "Video Materials", icon: Play, view: "Video Materials" },
  { label: "Calculator", icon: Calculator, view: "Quick Tools" },
  { label: "Graph Studio", icon: LineChart, view: "Graph Studio" },
  { label: "Reports", icon: FileText, view: "Math Overview" },
  { label: "Library", icon: Library, view: "Formula Library" },
];

const QUICK_TOOLS: { title: AppView; description: string; icon: LucideIcon; tint: string }[] = [
  { title: "Graph Studio", description: "Plot and compare functions", icon: LineChart, tint: "#d9515e" },
  { title: "Equation Solver", description: "Solve equations step by step", icon: FunctionSquare, tint: "#d79361" },
  { title: "Function Explorer", description: "Analyze function behavior", icon: Activity, tint: "#73a0b6" },
  { title: "Matrix Calculator", description: "Explore linear algebra", icon: Grid2X2, tint: "#9b82c0" },
  { title: "Calculus Lab", description: "Differentiate and integrate", icon: Sigma, tint: "#ce6975" },
  { title: "Trigonometry Lab", description: "Explore the unit circle", icon: Radius, tint: "#789b8b" },
];

const FORMULAS = [
  { id: "quadratic", subject: "Algebra", name: "Quadratic formula", expression: "x = (-b ± √(b² - 4ac)) / 2a", description: "Finds the roots of ax² + bx + c = 0.", variables: "a: quadratic coefficient; b: linear coefficient; c: constant term; a ≠ 0.", conditions: "Valid for real or complex coefficients with a non-zero.", example: "For x² - 5x + 6 = 0, the roots are x = 2 and x = 3." },
  { id: "pythagorean", subject: "Geometry", name: "Pythagorean theorem", expression: "a² + b² = c²", description: "Relates the legs and hypotenuse of a right triangle.", variables: "a, b: perpendicular legs; c: hypotenuse.", conditions: "The triangle must contain a right angle.", example: "For legs 3 and 4, the hypotenuse is 5." },
  { id: "circle-area", subject: "Geometry", name: "Circle area", expression: "A = πr²", description: "Area enclosed by a circle.", variables: "A: area; r: radius; π: circle constant.", conditions: "r is a non-negative radius.", example: "A circle of radius 2 has area 4π." },
  { id: "power-rule", subject: "Calculus", name: "Power rule", expression: "d/dx xⁿ = nxⁿ⁻¹", description: "Differentiates a power of the independent variable.", variables: "n: real exponent; x: independent variable.", conditions: "For integer powers, valid wherever the original function is differentiable.", example: "d/dx(x³) = 3x²." },
  { id: "fundamental", subject: "Calculus", name: "Fundamental theorem of calculus", expression: "∫ₐᵇ f(x) dx = F(b) - F(a)", description: "Connects definite integration with antiderivatives.", variables: "F′ = f; a, b: integration bounds.", conditions: "f is integrable on [a, b] and F is an antiderivative.", example: "∫₀¹ 2x dx = 1." },
  { id: "determinant", subject: "Linear Algebra", name: "2 × 2 determinant", expression: "det([[a,b],[c,d]]) = ad - bc", description: "Measures signed area scaling and matrix invertibility.", variables: "a, b, c, d: entries of a two-by-two matrix.", conditions: "The matrix is square.", example: "det([[1,2],[3,4]]) = -2." },
  { id: "probability", subject: "Probability", name: "Conditional probability", expression: "P(A|B) = P(A ∩ B) / P(B)", description: "Probability of A under the condition that B has occurred.", variables: "A, B: events; P(B) > 0.", conditions: "The conditioning event must have positive probability.", example: "If P(A ∩ B) = 0.2 and P(B) = 0.5, then P(A|B) = 0.4." },
  { id: "variance", subject: "Statistics", name: "Population variance", expression: "σ² = Σ(xᵢ - μ)² / N", description: "Measures the average squared distance from the population mean.", variables: "xᵢ: observation; μ: population mean; N: population size.", conditions: "Use all N observations in the population.", example: "For values 1, 2, 3 the population variance is 2/3." },
  { id: "euler", subject: "Number Theory", name: "Euler's identity", expression: "e^(iπ) + 1 = 0", description: "Links five fundamental mathematical constants.", variables: "e: Euler's number; i: imaginary unit; π: circle constant.", conditions: "The exponential is interpreted over the complex numbers.", example: "e^(iπ) = -1." },
  { id: "euler-graph", subject: "Discrete Mathematics", name: "Euler's formula for planar graphs", expression: "V - E + F = 2", description: "Relates vertices, edges, and faces of a connected planar graph.", variables: "V: vertices; E: edges; F: faces including the outer face.", conditions: "The graph is connected and planar.", example: "A cube has 8 - 12 + 6 = 2." },
  { id: "sine-rule", subject: "Trigonometry", name: "Pythagorean identity", expression: "sin²(x) + cos²(x) = 1", description: "The fundamental relation on the unit circle.", variables: "x: angle, in radians or degrees according to calculator mode.", conditions: "Valid for every real angle.", example: "At π/4 both squared terms equal 1/2." },
];

const CONCEPTS: Record<string, { title: string; definition: string; formula: string; example: string; note: string }[]> = {
  Algebra: [
    { title: "Polynomial functions", definition: "A polynomial is a finite sum of powers of a variable with constant coefficients. Its degree is the highest power with a non-zero coefficient.", formula: "p(x) = aₙxⁿ + … + a₁x + a₀", example: "x^3 - 4x", note: "Try the expression in Function Explorer or Equation Solver." },
    { title: "Quadratic equations", definition: "A degree-two equation can have two, one, or no real roots, determined by its discriminant.", formula: "D = b² - 4ac", example: "x^2 - 5x + 6", note: "The sign of D controls the number of real intersections with the x-axis." },
    { title: "Exponential growth", definition: "An exponential model changes by a constant multiplicative factor over equal increments of its input.", formula: "f(x) = a · bˣ", example: "2*e^(0.2*x)", note: "The natural exponential has derivative equal to itself." },
  ],
  Geometry: [
    { title: "Triangle geometry", definition: "A triangle is determined by three non-collinear points. Its area is half the magnitude of a cross product of two sides.", formula: "A = 1/2 |(B - A) × (C - A)|", example: "0.5*abs(4*3 - 0*1)", note: "Drag vertices in Geometry Lab to update lengths and area." },
    { title: "Circle geometry", definition: "A circle is the set of points at a fixed distance from its center.", formula: "C = 2πr,   A = πr²", example: "pi*2^2", note: "The radius is the single independent size parameter." },
    { title: "Coordinate geometry", definition: "Coordinates allow geometric relationships to be expressed with algebraic equations.", formula: "d = √((x₂-x₁)² + (y₂-y₁)²)", example: "sqrt((4-1)^2 + (5-1)^2)", note: "The distance formula is the Pythagorean theorem in coordinate form." },
  ],
  Trigonometry: [
    { title: "The unit circle", definition: "An angle θ on the unit circle reaches the point (cos θ, sin θ).", formula: "x = cos θ,   y = sin θ", example: "cos(pi/4) + sin(pi/4)", note: "Angles are measured counterclockwise from the positive x-axis." },
    { title: "Periodic functions", definition: "A function is periodic when its values repeat after a fixed positive interval.", formula: "f(x + T) = f(x)", example: "sin(x)", note: "Sine and cosine have period 2π radians." },
    { title: "Trigonometric identities", definition: "Identities express relationships that hold for every angle in their domain.", formula: "1 + tan² θ = sec² θ", example: "1 + tan(pi/6)^2", note: "Use the Trigonometry Lab to inspect sine, cosine, and tangent together." },
  ],
  Calculus: [
    { title: "The derivative", definition: "The derivative is the instantaneous rate of change, defined as a limit of difference quotients.", formula: "f′(x) = limₕ→₀ (f(x+h)-f(x))/h", example: "x^3 - 2*x", note: "The graph tangent visualizer estimates slope numerically at the cursor." },
    { title: "The definite integral", definition: "A definite integral accumulates signed area over an interval and is approximated by sums of thin slices.", formula: "∫ₐᵇ f(x) dx", example: "sin(x)", note: "Calculus Lab uses composite Simpson quadrature for numerical integrals." },
    { title: "Taylor series", definition: "A Taylor polynomial approximates a smooth function near a selected center using its derivatives.", formula: "f(x) ≈ Σ f⁽ⁿ⁾(a)(x-a)ⁿ/n!", example: "e^x", note: "Increase the order to study how local approximations improve." },
  ],
  "Linear Algebra": [
    { title: "Linear transformations", definition: "A matrix represents a linear map that preserves vector addition and scalar multiplication.", formula: "T(v) = Av", example: "[[2,1],[0,3]]", note: "The Matrix Calculator applies matrix products, inverses, and row reduction." },
    { title: "Determinants", definition: "The determinant is an oriented scale factor and is zero exactly when a square matrix is singular.", formula: "det([[a,b],[c,d]]) = ad - bc", example: "det([ [1, 2], [3, 4] ])", note: "An invertible transformation has a non-zero determinant." },
    { title: "Eigenvectors", definition: "An eigenvector changes only in scale under a linear transformation; the scale is its eigenvalue.", formula: "Av = λv", example: "[[2,0],[0,3]]", note: "Eigenvalue extraction is available for two-by-two real matrices." },
  ],
  Probability: [
    { title: "Sample spaces", definition: "A sample space contains all outcomes of a random experiment; events are subsets of it.", formula: "0 ≤ P(A) ≤ 1", example: "1/6", note: "Probabilities are normalized so the full sample space has probability one." },
    { title: "Conditional probability", definition: "Conditioning restricts the sample space to the event already known to have occurred.", formula: "P(A|B) = P(A ∩ B)/P(B)", example: "0.2/0.5", note: "The denominator must be non-zero." },
    { title: "Expected value", definition: "Expected value is the probability-weighted average of possible outcomes.", formula: "E[X] = Σ x · P(X=x)", example: "(1*0.5) + (3*0.5)", note: "It describes the long-run average, not necessarily a possible individual outcome." },
  ],
  Statistics: [
    { title: "Mean and spread", definition: "The mean summarizes central tendency while variance summarizes squared dispersion.", formula: "μ = Σxᵢ/N,   σ² = Σ(xᵢ-μ)²/N", example: "(1+2+3)/3", note: "Compare sample spread with the range of your measurements." },
    { title: "Correlation", definition: "Correlation measures standardized linear association between paired variables.", formula: "r = Cov(X,Y)/(σₓσᵧ)", example: "sqrt(4)/2", note: "Correlation alone does not establish a causal relationship." },
    { title: "Normal distribution", definition: "The Gaussian distribution is a continuous model characterized by mean μ and standard deviation σ.", formula: "f(x) = e^(-(x-μ)²/(2σ²))/(σ√(2π))", example: "exp(-1/2)/sqrt(2*pi)", note: "Its symmetric bell curve appears in many measurement models." },
  ],
  "Number Theory": [
    { title: "Prime numbers", definition: "A prime is an integer greater than one whose only positive divisors are one and itself.", formula: "n = ∏ pᵢᵃⁱ", example: "2^3*3^2", note: "Every positive integer greater than one has a unique prime factorization." },
    { title: "Greatest common divisor", definition: "The GCD is the largest positive integer that divides each of the given integers.", formula: "gcd(a,b) · lcm(a,b) = |ab|", example: "gcd(84,30)", note: "The Euclidean algorithm repeatedly replaces a pair by the smaller number and the remainder." },
    { title: "Modular arithmetic", definition: "Congruence modulo n groups integers according to their remainder after division by n.", formula: "a ≡ b (mod n) iff n | (a-b)", example: "29 mod 7", note: "It is useful for cycles, clocks, and divisibility." },
  ],
  "Discrete Mathematics": [
    { title: "Graph theory", definition: "A graph consists of vertices connected by edges and can encode networks and relationships.", formula: "Σ degree(v) = 2E", example: "2*6", note: "Each edge contributes one incidence to each endpoint." },
    { title: "Combinatorics", definition: "Combinatorics counts arrangements and selections under specified constraints.", formula: "C(n,k) = n!/(k!(n-k)!)", example: "10!/(3!*7!)", note: "The binomial coefficient counts unordered selections of k objects from n." },
    { title: "Logic and sets", definition: "Set operations and logical connectives formalize membership, inclusion, and implication.", formula: "A ∩ B ⊆ A ∪ B", example: "(2+2) == 4", note: "Use explicit predicates when translating statements into symbolic logic." },
  ],
};

const SUBJECTS = Object.keys(CONCEPTS);

function usePersistentState<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => readStorage(key, fallback));
  useEffect(() => { writeStorage(key, value); }, [key, value]);
  return [value, setValue] as const;
}

function copyText(value: string) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value);
  const input = document.createElement("textarea");
  input.value = value;
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.appendChild(input);
  input.select();
  document.execCommand("copy");
  input.remove();
  return Promise.resolve();
}

function SectionHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: React.ReactNode }) {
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

type HeroKind = "pi" | "atom" | "dna" | "chip" | "books";
const HERO_EFFECTS: Record<HeroKind, { src: string; title: string }> = {
  pi: { src: "/math-pi.html?embed=1", title: "Interactive red pi visualization" },
  atom: { src: "/physics-atom.html?embed=1", title: "Interactive red atom visualization" },
  dna: { src: "/science-dna.html?embed=1", title: "Interactive red DNA visualization" },
  chip: { src: "/engineering-chip.html?embed=1", title: "Interactive red processor visualization" },
  books: { src: "/research-books.html?embed=1", title: "Interactive red books visualization" },
};

function LabHero({ kind, eyebrow, title, accent, description, actions, footnote }: {
  kind: HeroKind; eyebrow: string; title: string; accent: string; description: string; actions?: React.ReactNode; footnote?: string;
}) {
  const effect = HERO_EFFECTS[kind];
  return <section className={`hero-panel math-lab-hero lab-hero lab-hero-${kind}`}>
    <div className="hero-copy">
      <div className="hero-kicker"><span className="hero-kicker-dot" />{eyebrow}</div>
      <h1>{title} <span>{accent}</span></h1>
      <p>{description}</p>
      {actions && <div className="hero-actions">{actions}</div>}
      {footnote && <div className="hero-shortcut"><span className="pulse-dot" />{footnote}</div>}
    </div>
    <div className="hero-art" aria-label={effect.title}><iframe key={kind} className="math-pi-frame" src={effect.src} title={effect.title} /></div>
  </section>;
}

const DOMAIN_HERO: Record<string, { kind: HeroKind; eyebrow: string; title: string; accent: string; footnote: string }> = {
  All: { kind: "dna", eyebrow: "SIMULAB / SCIENCE", title: "Science", accent: "Lab", footnote: "FORMULAS ACROSS EVERY SCIENTIFIC FIELD" },
  Physics: { kind: "atom", eyebrow: "SIMULAB / PHYSICS", title: "Physics", accent: "Lab", footnote: "FROM MOTION TO THE ATOM" },
  Mathematics: { kind: "pi", eyebrow: "SIMULAB / MATHEMATICS", title: "Math", accent: "Formulas", footnote: "IDENTITIES, METHODS AND SOLVERS" },
  Engineering: { kind: "chip", eyebrow: "SIMULAB / ENGINEERING", title: "Engineering", accent: "Lab", footnote: "DESIGN, CIRCUITS AND MATERIALS" },
};

function IconButton({ children, title, onClick, className = "", disabled = false }: { children: React.ReactNode; title: string; onClick?: () => void; className?: string; disabled?: boolean }) {
  return <button className={`icon-button ${className}`} title={title} aria-label={title} onClick={onClick} disabled={disabled}>{children}</button>;
}

function ToolCard({ tool, onClick, index }: { tool: (typeof QUICK_TOOLS)[number]; onClick: () => void; index: number }) {
  const Icon = tool.icon;
  return (
    <motion.button className="quick-tool" onClick={onClick} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.045, duration: 0.35 }} whileHover={{ y: -3 }}>
      <span className="quick-tool-icon" style={{ color: tool.tint }}><Icon size={17} strokeWidth={1.7} /></span>
      <span className="quick-tool-copy"><b>{tool.title}</b><small>{tool.description}</small></span>
      <ChevronRight className="quick-tool-arrow" size={15} />
    </motion.button>
  );
}

function GraphStudio({ functions, setFunctions, onNotify, onRecord }: {
  functions: GraphFunction[]; setFunctions: React.Dispatch<React.SetStateAction<GraphFunction[]>>;
  onNotify: (message: string, type?: Notice["type"]) => void;
  onRecord: (type: string, expression: string, result: string) => void;
}) {
  const [draft, setDraft] = useState("cos(x)");
  const [showDerivative, setShowDerivative] = useState(false);
  const [showRoots, setShowRoots] = useState(true);
  const [showTangent, setShowTangent] = useState(false);
  const visible = functions.filter((item) => item.visible);
  const fnList = useMemo(() => functions.map((item) => {
    try { return compileFunction(item.expression); } catch { return null; }
  }), [functions]);
  const roots = visible.flatMap((item) => {
    const index = functions.findIndex((candidate) => candidate.id === item.id);
    const fn = fnList[index];
    if (!fn) return [];
    return numericRoots(fn, -10, 10, 700).map((value) => ({ name: item.expression, value }));
  });
  const intersections: { left: string; right: string; x: number }[] = [];
  for (let i = 0; i < visible.length; i++) for (let j = i + 1; j < visible.length; j++) {
    const leftIndex = functions.findIndex((item) => item.id === visible[i].id);
    const rightIndex = functions.findIndex((item) => item.id === visible[j].id);
    const left = fnList[leftIndex];
    const right = fnList[rightIndex];
    if (!left || !right) continue;
    numericRoots((x) => left(x) - right(x), -10, 10, 520).slice(0, 3).forEach((x) => intersections.push({ left: visible[i].expression, right: visible[j].expression, x }));
  }
  const update = (id: string, patch: Partial<GraphFunction>) => setFunctions((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item));
  const addFunction = () => {
    if (!draft.trim()) return;
    try { compileFunction(draft); }
    catch (error) { onNotify(error instanceof Error ? error.message : "Invalid expression.", "error"); return; }
    const palette = ["#d94e5b", "#73a7c1", "#d4a165", "#9c83cb", "#7eae91"];
    setFunctions((current) => [...current, { id: makeId(), expression: cleanExpression(draft), visible: true, color: palette[current.length % palette.length] }]);
    setDraft("");
  };
  const saveGraph = () => {
    onRecord("Graph", functions.map((item) => item.expression).join(", "), `${visible.length} visible function${visible.length === 1 ? "" : "s"}`);
    onNotify("Graph added to recent calculations.");
  };

  return (
    <div className="page-wrap">
      <SectionHeading eyebrow="SIMULAB / MATHEMATICS" title="Graph Studio" description="Plot, compare, and inspect functions on an interactive coordinate plane." action={<button className="button button-primary" onClick={saveGraph}><Save size={15} />Save graph</button>} />
      <div className="graph-workspace">
        <aside className="panel expression-panel">
          <div className="panel-heading"><div><span className="eyebrow-label">PLOT DEFINITIONS</span><h3>Expressions <span className="count-mark">{functions.length}</span></h3></div><button className="quiet-button" onClick={() => setFunctions([])} disabled={!functions.length}>Clear all</button></div>
          <div className="function-list">
            {functions.map((item, index) => {
              let valid = true;
              try { compileFunction(item.expression); } catch { valid = false; }
              return <div className={`function-row ${!valid ? "invalid-row" : ""}`} key={item.id}>
                <button className="function-visibility" title={item.visible ? "Hide function" : "Show function"} onClick={() => update(item.id, { visible: !item.visible })} style={{ color: item.color }}>{item.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
                <span className="function-index">f{index + 1}</span>
                <input aria-label={`Function ${index + 1}`} value={item.expression} onChange={(event) => update(item.id, { expression: event.target.value })} onBlur={() => { try { compileFunction(item.expression); } catch (error) { onNotify(error instanceof Error ? error.message : "Invalid function.", "error"); } }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
                <label className="color-picker" title="Function color"><input type="color" value={item.color} onChange={(event) => update(item.id, { color: event.target.value })} aria-label="Function color" /></label>
                <IconButton title="Delete function" onClick={() => setFunctions((current) => current.filter((candidate) => candidate.id !== item.id))}><X size={14} /></IconButton>
              </div>;
            })}
            {!functions.length && <div className="empty-inline"><LineChart size={19} /><span>No expressions yet. Add one to start plotting.</span></div>}
          </div>
          <form className="add-expression" onSubmit={(event) => { event.preventDefault(); addFunction(); }}>
            <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="e.g. x^2 - 4*x" aria-label="New function expression" />
            <button className="button button-soft" type="submit"><Plus size={15} />Add</button>
          </form>
          <div className="expression-examples"><span>TRY</span>{["sin(x)", "x^2 - 4", "exp(-x^2)"].map((expression) => <button key={expression} onClick={() => setDraft(expression)}>{expression}</button>)}</div>
          <div className="graph-legend"><span className="eyebrow-label">FUNCTION KEY</span>{functions.map((item, index) => <div className="legend-row" key={item.id}><i style={{ background: item.color }} /><span>f{index + 1}(x)</span><code>{item.expression || "..."}</code></div>)}</div>
        </aside>

        <section className="panel graph-main-panel">
          <div className="panel-heading graph-panel-heading"><div><span className="eyebrow-label">LIVE PLOT</span><h3>Cartesian plane</h3></div><div className="live-status"><i />LIVE</div></div>
          <GraphPlot functions={functions} height={510} showDerivative={showDerivative} showRoots={showRoots} showTangent={showTangent} />
          <div className="plot-footnote"><span><span className="legend-dot" />Function</span><span><span className="legend-dot legend-dashed" />Derivative</span><span>Drag to pan · Scroll-free zoom controls</span></div>
        </section>

        <aside className="panel graph-inspector">
          <div className="panel-heading"><div><span className="eyebrow-label">ANALYSIS</span><h3>Graph settings</h3></div><SlidersHorizontal size={15} className="muted-icon" /></div>
          <div className="setting-group">
            <span className="setting-title">OVERLAYS</span>
            <label className="switch-row"><span><b>Roots</b><small>Intercepts with x-axis</small></span><input type="checkbox" checked={showRoots} onChange={(event) => setShowRoots(event.target.checked)} /><i /></label>
            <label className="switch-row"><span><b>Derivative</b><small>Numerical slope curve</small></span><input type="checkbox" checked={showDerivative} onChange={(event) => setShowDerivative(event.target.checked)} /><i /></label>
            <label className="switch-row"><span><b>Tangent line</b><small>At the cursor position</small></span><input type="checkbox" checked={showTangent} onChange={(event) => setShowTangent(event.target.checked)} /><i /></label>
          </div>
          <div className="inspector-separator" />
          <div className="setting-group"><div className="inspector-title-row"><span className="setting-title">REAL ROOTS</span><span>{roots.length}</span></div>
            {roots.length ? <div className="analysis-list">{roots.slice(0, 5).map((root, index) => <div key={`${root.name}-${root.value}-${index}`}><span className="analysis-point" /> <span>{root.name}</span><b>x = {formatNumber(root.value, 4)}</b></div>)}</div> : <p className="muted-copy">No real roots detected in [-10, 10].</p>}
          </div>
          <div className="inspector-separator" />
          <div className="setting-group"><div className="inspector-title-row"><span className="setting-title">INTERSECTIONS</span><span>{intersections.length}</span></div>
            {intersections.length ? <div className="analysis-list">{intersections.slice(0, 4).map((point, index) => <div key={`${point.left}-${point.right}-${index}`}><span className="analysis-point blue-point" /><span>{point.left} / {point.right}</span><b>x ≈ {formatNumber(point.x, 3)}</b></div>)}</div> : <p className="muted-copy">Add two functions to compare intersections.</p>}
          </div>
          <div className="graph-note"><Info size={14} /><span>Roots and intersections are numerically estimated over the visible real domain.</span></div>
        </aside>
      </div>
    </div>
  );
}

function EquationSolver({ history, onRecord, onCopy, restoreItem }: {
  history: HistoryItem[]; onRecord: (type: string, expression: string, result: string) => void;
  onCopy: (text: string) => void; restoreItem?: HistoryItem | null;
}) {
  const [expression, setExpression] = useState("x^2 - 5x + 6 = 0");
  const [type, setType] = useState("Auto detect");
  const [result, setResult] = useState<EquationResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (restoreItem && ["Equation", "System", "Inequality"].includes(restoreItem.type)) {
      setExpression(restoreItem.expression); setResult(null); setError("");
      if (restoreItem.type === "System") setType("Linear system");
      else if (restoreItem.type === "Inequality") setType("Inequality");
    }
  }, [restoreItem?.id]);
  const solve = (event?: FormEvent) => {
    event?.preventDefault();
    setBusy(true);
    setError("");
    window.setTimeout(() => {
      try {
        let solved: EquationResult;
        if (type === "Linear system") solved = solveSystem(expression);
        else if (type === "Inequality") {
          const inequality = solveLinearInequality(expression);
          solved = { steps: [{ title: "Normalize the inequality", expression: expression.replace(/[<>]=?/g, " relation "), detail: "Move all terms to one side and collect the linear coefficient." }, { title: "Find the boundary", expression: inequality, detail: "Reverse the inequality direction when dividing by a negative coefficient." }], solutions: [], result: inequality, verification: "The boundary follows from the corresponding linear equation; interval direction uses the coefficient sign.", method: "Linear inequality" };
        } else solved = solveEquation(expression);
        setResult(solved);
        const historyType = type === "Inequality" ? "Inequality" : type === "Linear system" ? "System" : "Equation";
        onRecord(historyType, expression, solved.result);
      } catch (caught) {
        setResult(null);
        setError(caught instanceof Error ? caught.message : "Unable to solve this expression.");
      } finally { setBusy(false); }
    }, 80);
  };
  const examples = type === "Linear system"
    ? ["x + y = 3\nx - y = 1", "2x + y = 7\nx + 3y = 11"]
    : type === "Inequality" ? ["2x + 3 < 9", "-3x + 2 >= 8"]
      : ["x^2 - 5x + 6 = 0", "2x + 7 = 15", "x^3 - 4x = 0"];

  return (
    <div className="page-wrap">
      <SectionHeading eyebrow="ALGEBRA / NUMERICAL METHODS" title="Equation Solver" description="Trace a valid solution from the original equation through each transformation." />
      <div className="solver-layout">
        <div className="solver-main">
          <form className="panel solver-input-panel" onSubmit={solve}>
            <div className="solver-toolbar"><label className="setting-title" htmlFor="equation-type">EQUATION TYPE</label><select id="equation-type" className="select-control" value={type} onChange={(event) => { setType(event.target.value); setResult(null); setError(""); }}><option>Auto detect</option><option>Linear</option><option>Quadratic</option><option>Polynomial</option><option>Linear system</option><option>Inequality</option><option>Exponential</option><option>Logarithmic</option><option>Trigonometric</option></select><span className="solver-hint">Use ^ for powers · one equation per line for systems</span></div>
            <textarea className="equation-input" value={expression} onChange={(event) => setExpression(event.target.value)} aria-label="Equation to solve" rows={type === "Linear system" ? 3 : 2} placeholder="Enter an equation, e.g. x^2 - 5x + 6 = 0" />
            <div className="solver-actions"><button className="button button-primary" type="submit" disabled={busy}><Sigma size={16} />{busy ? "Solving..." : "Solve equation"}</button><button className="button button-quiet" type="button" onClick={() => { setExpression(""); setResult(null); setError(""); }}>Clear</button><span className="powered-note">Symbolic algebra + bracketed numerical search</span></div>
          </form>
          <div className="example-row"><span>EXAMPLES</span>{examples.map((example) => <button key={example} onClick={() => { setExpression(example); setResult(null); }}>{example.replace(/\n/g, " · ")}</button>)}</div>
          {error && <div className="error-banner"><XCircle size={17} /><div><b>Unable to solve this input</b><span>{error}</span></div></div>}
          {result ? <div className="panel solution-panel">
            <div className="solution-header"><div><span className="eyebrow-label">WORKED SOLUTION / {result.method || "EXACT ALGEBRA"}</span><h2>Solution steps</h2></div><button className="button button-quiet" onClick={() => onCopy(result.result)}><Copy size={14} />Copy result</button></div>
            <div className="steps-list">{result.steps.map((step, index) => <div className="solution-step" key={`${step.title}-${index}`}><div className="step-number">{String(index + 1).padStart(2, "0")}</div><div className="step-body"><b>{step.title}</b><code>{step.expression}</code><p>{step.detail}</p></div></div>)}</div>
            <div className="final-result"><div><span className="eyebrow-label">FINAL RESULT</span><strong>{result.result}</strong></div><button className="copy-square" title="Copy final answer" onClick={() => onCopy(result.result)}><Copy size={15} /></button></div>
            <div className="verification"><Check size={14} /><div><b>Verification</b><pre>{result.verification}</pre></div></div>
          </div> : !error ? <div className="panel empty-solution"><div className="empty-math-icon"><FunctionSquare size={21} /></div><h3>Ready to solve</h3><p>Enter an equation to see the transformation steps, final roots, and a substitution check.</p><div className="empty-methods"><span>LINEAR</span><span>QUADRATIC</span><span>POLYNOMIAL</span><span>NUMERICAL</span></div></div> : null}
        </div>
        <aside className="solver-aside">
          <div className="panel aside-panel"><div className="panel-heading"><div><span className="eyebrow-label">METHODS</span><h3>Supported domains</h3></div><Info size={15} className="muted-icon" /></div>
            <div className="method-list"><div><span className="method-icon"><Sigma size={15} /></span><span><b>Polynomial</b><small>Exact linear & quadratic roots; numerical higher degree</small></span></div><div><span className="method-icon"><Grid2X2 size={15} /></span><span><b>Linear systems</b><small>Gaussian elimination, up to 3 variables</small></span></div><div><span className="method-icon"><Activity size={15} /></span><span><b>Non-polynomial</b><small>Bracketed real-root search on [-20, 20]</small></span></div><div><span className="method-icon"><ArrowDownUp size={15} /></span><span><b>Inequalities</b><small>Exact linear inequality intervals</small></span></div></div>
            <div className="precision-note"><Info size={14} /><p>Unsupported forms return a clear error. Numerical root searches are finite and may not find tangent roots.</p></div>
          </div>
          <div className="panel aside-panel"><div className="panel-heading"><div><span className="eyebrow-label">RECENT</span><h3>Recent solutions</h3></div><History size={15} className="muted-icon" /></div>
            {history.filter((item) => ["Equation", "System", "Inequality"].includes(item.type)).slice(0, 4).map((item) => <button className="recent-solution" key={item.id} onClick={() => { setExpression(item.expression); setResult(null); }}><code>{item.expression}</code><span>{item.result}</span></button>)}
            {!history.some((item) => ["Equation", "System", "Inequality"].includes(item.type)) && <p className="muted-copy">Solved equations will appear here.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}

function FunctionExplorer({ onRecord, onNotify, restoreItem }: { onRecord: (type: string, expression: string, result: string) => void; onNotify: (message: string, type?: Notice["type"]) => void; restoreItem?: HistoryItem | null }) {
  const [expression, setExpression] = useState("x^3 - 3x");
  const [submitted, setSubmitted] = useState("x^3 - 3x");
  const [view, setView] = useState("Function");
  const [analysisError, setAnalysisError] = useState("");
  useEffect(() => {
    if (restoreItem?.type === "Function") { setExpression(restoreItem.expression); setSubmitted(cleanExpression(restoreItem.expression)); }
  }, [restoreItem?.id]);
  const derived = useMemo(() => {
    try {
      const first = (math as any).derivative(submitted, "x").toString();
      const second = (math as any).derivative(first, "x").toString();
      return { first, second, firstFn: compileFunction(first), secondFn: compileFunction(second), fn: compileFunction(submitted), error: "" };
    } catch (error) {
      return { first: "", second: "", firstFn: null, secondFn: null, fn: null, error: error instanceof Error ? error.message : "Invalid function." };
    }
  }, [submitted]);
  const analysis = useMemo(() => {
    if (!derived.fn || !derived.firstFn || !derived.secondFn) return null;
    const polynomial = polynomialFrom(submitted);
    const firstPolynomial = polynomialFrom(derived.first);
    const secondPolynomial = polynomialFrom(derived.second);
    const roots = polynomial ? realPolynomialRoots(polynomial, -20, 20) : numericRoots(derived.fn, -10, 10, 1200);
    const critical = firstPolynomial ? realPolynomialRoots(firstPolynomial, -10, 10) : numericRoots(derived.firstFn, -10, 10, 1200);
    const inflections = secondPolynomial ? realPolynomialRoots(secondPolynomial, -10, 10) : numericRoots(derived.secondFn, -10, 10, 1200);
    const samples: { x: number; y: number; d: number }[] = [];
    for (let i = 0; i <= 600; i++) {
      const x = -10 + (20 * i) / 600;
      const y = derived.fn(x);
      const d = derived.firstFn(x);
      if (Number.isFinite(y) && Number.isFinite(d)) samples.push({ x, y, d });
    }
    const values = samples.map((point) => point.y);
    const intervalLabels = critical.filter((x) => x > -10 && x < 10);
    const bounds = [-10, ...intervalLabels, 10];
    const increasing: string[] = [];
    const decreasing: string[] = [];
    for (let i = 0; i < bounds.length - 1; i++) {
      const middle = (bounds[i] + bounds[i + 1]) / 2;
      (derived.firstFn(middle) >= 0 ? increasing : decreasing).push(`(${formatNumber(bounds[i], 2)}, ${formatNumber(bounds[i + 1], 2)})`);
    }
    const stationary = critical.map((x) => {
      const delta = 0.002;
      const left = derived.fn(x - delta);
      const center = derived.fn(x);
      const right = derived.fn(x + delta);
      return { x, y: center, kind: left <= center && right <= center ? "local maximum" : left >= center && right >= center ? "local minimum" : "stationary point" };
    });
    const symmetryError = samples.slice(20, -20).reduce((total, point) => total + Math.abs(point.y - derived.fn(-point.x)), 0) / Math.max(1, samples.length - 40);
    const oddError = samples.slice(20, -20).reduce((total, point) => total + Math.abs(point.y + derived.fn(-point.x)), 0) / Math.max(1, samples.length - 40);
    const symmetry = symmetryError < 1e-4 ? "Even (y-axis)" : oddError < 1e-4 ? "Odd (origin)" : "Neither detected";
    const compact = cleanExpression(submitted).replace(/\s/g, "");
    const period = compact === "sin(x)" || compact === "cos(x)" ? "2π" : /sin\(|cos\(|tan\(/.test(compact) ? "Periodic component; period not inferred" : "No period inferred";
    const validity = samples.length / 601;
    const continuity = validity > 0.995 ? "No break detected on sampled interval" : `${formatNumber((1 - validity) * 100, 2)}% of samples undefined`;
    return {
      roots, critical, inflections, samples, min: Math.min(...values), max: Math.max(...values),
      increasing, decreasing, stationary, symmetry, period, continuity,
    };
  }, [derived, submitted]);

  const apply = (event: FormEvent) => {
    event.preventDefault();
    try { compileFunction(expression); setSubmitted(cleanExpression(expression)); setAnalysisError(""); onRecord("Function", expression, `f'(x) = ${(math as any).derivative(cleanExpression(expression), "x").toString()}`); }
    catch (error) { setAnalysisError(error instanceof Error ? error.message : "Invalid function."); onNotify("The function could not be parsed.", "error"); }
  };

  const graphFunctions: GraphFunction[] = view === "Function"
    ? [{ id: "function", expression: submitted, color: "#de5360", visible: true }]
    : view === "First derivative"
      ? [{ id: "first", expression: derived.first, color: "#79a9c3", visible: true }]
      : [{ id: "second", expression: derived.second, color: "#d6a160", visible: true }];

  return (
    <div className="page-wrap">
      <SectionHeading eyebrow="ANALYSIS / FUNCTION BEHAVIOR" title="Function Explorer" description="Investigate domains, critical points, derivatives, and behavior across a sampled interval." />
      <form className="panel explorer-expression" onSubmit={apply}><div className="explorer-symbol">f(x)</div><input value={expression} onChange={(event) => setExpression(event.target.value)} aria-label="Function expression" placeholder="Enter a function of x" /><span className="domain-chip">REAL DOMAIN</span><button className="button button-primary" type="submit"><Activity size={15} />Analyze function</button></form>
      {analysisError && <div className="error-banner compact-error"><XCircle size={17} /><span>{analysisError}</span></div>}
      {derived.error ? <div className="panel empty-solution"><h3>Function cannot be analyzed</h3><p>{derived.error}</p></div> : <div className="explorer-layout">
        <div className="explorer-chart-column">
          <div className="panel explorer-chart-panel"><div className="panel-heading"><div><span className="eyebrow-label">VISUAL ANALYSIS</span><h3>{view}: <code>{view === "Function" ? `f(x) = ${submitted}` : view === "First derivative" ? `f'(x) = ${derived.first}` : `f''(x) = ${derived.second}`}</code></h3></div><div className="segmented-control">{["Function", "First derivative", "Second derivative"].map((item) => <button className={view === item ? "selected" : ""} onClick={() => setView(item)} key={item}>{item === "Function" ? "f(x)" : item === "First derivative" ? "f′(x)" : "f″(x)"}</button>)}</div></div><GraphPlot functions={graphFunctions} height={366} showRoots={view === "Function"} /></div>
          <div className="panel critical-panel"><div className="panel-heading"><div><span className="eyebrow-label">IMPORTANT POINTS</span><h3>Critical points & roots</h3></div><span className="muted-copy">Sample domain: -10 to 10</span></div><div className="critical-columns"><div><span className="small-label">ROOTS</span>{analysis?.roots.length ? analysis.roots.slice(0, 6).map((root, index) => <div className="critical-value" key={`root-${index}`}><span className="point-marker red-point" /><code>{formatNumber(root, 5)}</code><small>f(x) = 0</small></div>) : <p className="muted-copy">No roots detected.</p>}</div><div><span className="small-label">STATIONARY POINTS</span>{analysis?.stationary.length ? analysis.stationary.slice(0, 6).map((point, index) => <div className="critical-value" key={`critical-${index}`}><span className="point-marker blue-point" /><code>({formatNumber(point.x, 3)}, {formatNumber(point.y, 3)})</code><small>{point.kind}</small></div>) : <p className="muted-copy">No stationary points detected.</p>}</div><div><span className="small-label">INFLECTION X</span>{analysis?.inflections.length ? analysis.inflections.slice(0, 5).map((point, index) => <div className="critical-value" key={`inflection-${index}`}><span className="point-marker gold-point" /><code>{formatNumber(point, 5)}</code><small>f″(x) = 0</small></div>) : <p className="muted-copy">No inflections detected.</p>}</div></div></div>
        </div>
        <aside className="explorer-aside">
          <div className="panel properties-panel"><div className="panel-heading"><div><span className="eyebrow-label">FUNCTION PROPERTIES</span><h3>At a glance</h3></div><SquareFunction size={16} className="muted-icon" /></div>
            <div className="property-row"><span>Domain</span><b>Sampled over [-10, 10]</b></div><div className="property-row"><span>Range</span><b>[{formatNumber(analysis?.min ?? 0, 3)}, {formatNumber(analysis?.max ?? 0, 3)}] sampled</b></div><div className="property-row"><span>Continuity</span><b>{analysis?.continuity}</b></div><div className="property-row"><span>Symmetry</span><b>{analysis?.symmetry}</b></div><div className="property-row"><span>Periodicity</span><b>{analysis?.period}</b></div><div className="property-row"><span>Asymptotes</span><b>Not inferred analytically</b></div>
          </div>
          <div className="panel interval-panel"><div className="panel-heading"><div><span className="eyebrow-label">MONOTONICITY</span><h3>Increasing / decreasing</h3></div></div><div className="interval-group"><span><TrendingUp size={14} /> Increasing</span><p>{analysis?.increasing.join(", ") || "None detected"}</p></div><div className="interval-group down"><span><TrendingDown size={14} /> Decreasing</span><p>{analysis?.decreasing.join(", ") || "None detected"}</p></div><div className="precision-note"><Info size={14} /><p>Properties are estimated from numeric samples. Exact symbolic domain and asymptote proofs are not inferred.</p></div></div>
        </aside>
      </div>}
    </div>
  );
}

type CalculusOperation = "Derivative" | "Second derivative" | "Nth derivative" | "Partial derivative" | "Implicit differentiation" | "Indefinite integral" | "Integration by substitution" | "Integration by parts" | "Definite integral" | "Left-hand limit" | "Right-hand limit" | "Limit at infinity" | "Arithmetic series" | "Geometric series" | "Power series" | "Taylor series" | "Maclaurin series";

function CalculusLab({ onRecord, onNotify, restoreItem, history }: { onRecord: (type: string, expression: string, result: string) => void; onNotify: (message: string, type?: Notice["type"]) => void; restoreItem?: HistoryItem | null; history: HistoryItem[] }) {
  const [operation, setOperation] = useState<CalculusOperation>("Derivative");
  const [expression, setExpression] = useState("x^3 + 2x");
  const [auxExpression, setAuxExpression] = useState("3x + 1");
  const [variable, setVariable] = useState("x");
  const [order, setOrder] = useState(3);
  const [at, setAt] = useState("0");
  const [lower, setLower] = useState("0");
  const [upper, setUpper] = useState("2");
  const [output, setOutput] = useState<{ result: string; steps: string[]; method: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (restoreItem?.type !== "Calculus") return;
    const separator = restoreItem.expression.indexOf(":");
    if (separator < 0) return;
    const operationName = restoreItem.expression.slice(0, separator) as CalculusOperation;
    if (["Derivative", "Second derivative", "Nth derivative", "Partial derivative", "Implicit differentiation", "Indefinite integral", "Integration by substitution", "Integration by parts", "Definite integral", "Left-hand limit", "Right-hand limit", "Limit at infinity", "Arithmetic series", "Geometric series", "Power series", "Taylor series", "Maclaurin series"].includes(operationName)) setOperation(operationName);
    setExpression(restoreItem.expression.slice(separator + 1).trim());
  }, [restoreItem?.id]);

  const calculate = (event?: FormEvent) => {
    event?.preventDefault(); setBusy(true); setError("");
    window.setTimeout(() => {
      try {
        const source = cleanExpression(expression);
        const steps: string[] = [];
        let result = "";
        let method = "Symbolic";
        if (["Derivative", "Second derivative", "Nth derivative", "Partial derivative"].includes(operation)) {
          const orderCount = operation === "Second derivative" ? 2 : operation === "Nth derivative" ? Math.max(1, Math.min(8, order)) : 1;
          const variableName = operation === "Partial derivative" ? variable : "x";
          let current = source;
          for (let i = 1; i <= orderCount; i++) {
            current = (math as any).derivative(current, variableName).toString();
            steps.push(`Order ${i}: ${current}`);
          }
          result = operation === "Partial derivative" ? `∂f/∂${variableName} = ${current}` : `d${orderCount > 1 ? `^${orderCount}` : ""}f/dx${orderCount > 1 ? `^${orderCount}` : ""} = ${current}`;
        } else if (operation === "Implicit differentiation") {
          const parts = source.split("=");
          if (parts.length !== 2) throw new Error("Enter an implicit equation such as x^2 + y^2 = 25.");
          const difference = `${parts[0]} - (${parts[1]})`;
          const fx = (math as any).derivative(difference, "x").toString();
          const fy = (math as any).derivative(difference, "y").toString();
          result = `dy/dx = -(${fx}) / (${fy})`;
          steps.push(`F(x, y) = ${difference} = 0`); steps.push(`Fₓ = ${fx}`); steps.push(`Fᵧ = ${fy}`); steps.push("Differentiate F(x, y) = 0: Fₓ + Fᵧ · dy/dx = 0.");
        } else if (operation === "Indefinite integral") {
          const coefficients = polynomialFrom(source);
          if (!coefficients) throw new Error("Symbolic antiderivatives are supported for polynomials only. Use a definite integral for numerical quadrature.");
          const primitive = integratePolynomialCoefficients(coefficients);
          result = `∫ (${source}) dx = ${formatPolynomial(primitive)} + C`;
          steps.push(`Rewrite as powers: ${formatPolynomial(coefficients)}.`);
          steps.push("Apply the power rule term by term and add the constant of integration.");
          steps.push(`Differentiate the result: ${(math as any).derivative(formatPolynomial(primitive), "x").toString()} = ${formatPolynomial(coefficients)}.`);
        } else if (operation === "Integration by substitution") {
          const outer = cleanExpression(source).replace(/\bu\b/g, "x");
          const inner = cleanExpression(auxExpression);
          const coefficients = polynomialFrom(outer);
          compileFunction(inner);
          if (!coefficients) throw new Error("Substitution mode supports polynomial outer functions f(u). Enter f(u) above and u = g(x) below; the integrand is f(g(x))g'(x).");
          const primitive = formatPolynomial(integratePolynomialCoefficients(coefficients));
          result = `∫ f(g(x))g'(x) dx = ${primitive.replace(/\bx\b/g, `(${inner})`)} + C`;
          steps.push(`Set u = ${inner}. Then du = g'(x) dx.`);
          steps.push(`Integrate f(u) = ${outer} with respect to u: F(u) = ${primitive} + C.`);
          steps.push("Substitute u = g(x) into the antiderivative F(u).");
        } else if (operation === "Integration by parts") {
          const uCoefficients = polynomialFrom(source);
          const vPrimeCoefficients = polynomialFrom(auxExpression);
          if (!uCoefficients || !vPrimeCoefficients) throw new Error("Integration by parts currently supports polynomial u(x) and v'(x). Enter u(x) above and v'(x) below.");
          const vCoefficients = integratePolynomialCoefficients(vPrimeCoefficients);
          const duCoefficients = uCoefficients.slice(1).map((coefficient, index) => coefficient * (index + 1));
          const vduCoefficients = polynomialFrom(`(${formatPolynomial(vCoefficients)}) * (${formatPolynomial(duCoefficients.length ? duCoefficients : [0])})`);
          const uvCoefficients = polynomialFrom(`(${formatPolynomial(uCoefficients)}) * (${formatPolynomial(vCoefficients)})`);
          if (!vduCoefficients || !uvCoefficients) throw new Error("This polynomial product could not be expanded safely.");
          const finalCoefficients = subtractCoefficients(uvCoefficients, integratePolynomialCoefficients(vduCoefficients));
          result = `∫ (${formatPolynomial(uCoefficients)})(${auxExpression}) dx = ${formatPolynomial(finalCoefficients)} + C`;
          steps.push(`Choose u = ${formatPolynomial(uCoefficients)}, so du/dx = ${formatPolynomial(duCoefficients.length ? duCoefficients : [0])}.`);
          steps.push(`Integrate v' = ${formatPolynomial(vPrimeCoefficients)} to get v = ${formatPolynomial(vCoefficients)}.`);
          steps.push("Apply ∫ u v' dx = uv - ∫ v u' dx, then integrate the remaining polynomial.");
        } else if (operation === "Definite integral") {
          const fn = compileFunction(source);
          const a = safeEvaluate(lower); const b = safeEvaluate(upper);
          const value = numericIntegral(fn, a, b, 1600);
          result = `∫[${formatNumber(a)}, ${formatNumber(b)}] ${source} dx ≈ ${formatNumber(value, 9)}`;
          steps.push(`Interval: [${formatNumber(a)}, ${formatNumber(b)}].`);
          steps.push("Composite Simpson's rule with 1,600 even subintervals.");
          steps.push("Estimate uses function samples across the entire interval; singularities will be reported as errors.");
          method = "Numerical / Simpson's rule";
        } else if (["Taylor series", "Maclaurin series", "Power series"].includes(operation)) {
          const center = operation === "Maclaurin series" ? 0 : safeEvaluate(at);
          const degree = Math.max(1, Math.min(8, order));
          let current = source;
          const terms: string[] = [];
          for (let index = 0; index <= degree; index++) {
            if (index > 0) current = (math as any).derivative(current, "x").toString();
            const value = safeEvaluate(current, { x: center });
            const coefficient = value / Number((math as any).factorial(index));
            terms.push(`${formatNumber(coefficient, 8)}${index === 0 ? "" : `·(x - ${formatNumber(center)})^${index}`}`);
            steps.push(`f${index ? `^(${index})` : ""}(${formatNumber(center)}) / ${index}! = ${formatNumber(coefficient, 8)}`);
          }
          result = `${operation === "Maclaurin series" ? "M" : "T"}${degree}(x) = ${terms.join(" + ").replace(/\+ -/g, "- ")}`;
        } else if (operation === "Arithmetic series" || operation === "Geometric series") {
          const firstTerm = safeEvaluate(source);
          const stepOrRatio = safeEvaluate(at);
          const count = Math.max(1, Math.min(10000, Math.floor(order)));
          if (!Number.isFinite(firstTerm) || !Number.isFinite(stepOrRatio)) throw new Error("Enter finite first-term and difference/ratio values.");
          if (operation === "Arithmetic series") {
            const sum = count * (2 * firstTerm + (count - 1) * stepOrRatio) / 2;
            result = `Σ(k=0 to ${count - 1}) (${formatNumber(firstTerm)} + k·${formatNumber(stepOrRatio)}) = ${formatNumber(sum, 10)}`;
            steps.push(`First term a₀ = ${formatNumber(firstTerm)}, common difference d = ${formatNumber(stepOrRatio)}, terms n = ${count}.`);
            steps.push("Sₙ = n(2a₀ + (n - 1)d) / 2.");
            steps.push(`Sₙ = ${count} · (2·${formatNumber(firstTerm)} + (${count} - 1)·${formatNumber(stepOrRatio)}) / 2 = ${formatNumber(sum, 10)}.`);
          } else {
            const sum = Math.abs(stepOrRatio - 1) < 1e-12 ? firstTerm * count : firstTerm * (1 - stepOrRatio ** count) / (1 - stepOrRatio);
            result = `Σ(k=0 to ${count - 1}) ${formatNumber(firstTerm)}·${formatNumber(stepOrRatio)}^k = ${formatNumber(sum, 10)}`;
            steps.push(`First term a₀ = ${formatNumber(firstTerm)}, common ratio r = ${formatNumber(stepOrRatio)}, terms n = ${count}.`);
            steps.push(Math.abs(stepOrRatio - 1) < 1e-12 ? "For r = 1, every term equals a₀, so Sₙ = n·a₀." : "Sₙ = a₀(1 - rⁿ) / (1 - r), for r ≠ 1.");
            steps.push(`Finite sum = ${formatNumber(sum, 10)}.`);
          }
        } else {
          const fn = compileFunction(source);
          const point = safeEvaluate(at);
          const direction = operation === "Left-hand limit" ? -1 : operation === "Right-hand limit" ? 1 : 0;
          if (operation === "Limit at infinity") {
            const sign = point < 0 ? -1 : 1;
            const samples = [1e2, 1e3, 1e4, 1e5].map((distance) => fn(sign * distance)).filter(Number.isFinite);
            if (samples.length < 2) throw new Error("The expression could not be evaluated at large finite values.");
            const differences = samples.slice(1).map((value, index) => Math.abs(value - samples[index]));
            const last = samples.at(-1)!;
            const scale = Math.max(1, Math.abs(last));
            const shrinking = differences.length >= 2 && differences.at(-1)! < differences.at(-2)! * 0.45;
            const converged = differences.at(-1)! < 1e-4 * scale || (shrinking && differences.at(-1)! < 1e-3 * scale);
            const diverging = samples.length >= 3 && Math.abs(samples.at(-1)!) > Math.abs(samples.at(-2)!) * 2.5 && Math.abs(samples.at(-2)!) > Math.abs(samples.at(-3)!) * 2.5 && Math.abs(last) > 1e8;
            if (diverging) result = `Sampled values grow without bound; limit appears to be ${last > 0 ? "+∞" : "-∞"}.`;
            else if (converged) result = `lim x → ${sign > 0 ? "∞" : "-∞"} ${source} ≈ ${formatNumber(last, 8)}`;
            else throw new Error("The finite samples do not converge. The limit cannot be estimated reliably by this method.");
            steps.push(`Evaluate at ${samples.map((_, index) => formatNumber(sign * 10 ** (index + 2), 0)).join(", ")}.`);
            steps.push(`Recent samples: ${samples.map((value) => formatNumber(value, 6)).join(", ")}.`);
            steps.push("A finite sample is an estimate; convergence is not a symbolic proof.");
            method = "Finite-sample limit estimate";
          } else {
            const samples = Array.from({ length: 11 }, (_, index) => {
              const h = 10 ** (-(index + 1));
              return fn(point + direction * h);
            });
            const tail = samples.slice(-4).filter(Number.isFinite);
            if (tail.length < 3) throw new Error("The function is not defined close enough to this limit point.");
            const converged = Math.max(...tail) - Math.min(...tail) < Math.max(1, Math.abs(tail.at(-1)!)) * 1e-4;
            if (!converged && Math.abs(tail.at(-1)!) > 1e8) result = `Limit appears unbounded (${tail.at(-1)! > 0 ? "+∞" : "-∞"})`;
            else if (!converged) throw new Error("The numeric samples did not converge. Check for an oscillatory or discontinuous limit.");
            else result = `lim x → ${formatNumber(point)} ${direction < 0 ? "-" : direction > 0 ? "+" : ""} ${source} ≈ ${formatNumber(tail.at(-1)!, 8)}`;
            steps.push(`Approach x = ${formatNumber(point)} from the ${direction < 0 ? "left" : "right"}.`);
            steps.push(`Evaluate at offsets h = 10⁻² through 10⁻¹¹.`);
            steps.push(`Last samples: ${tail.map((value) => formatNumber(value, 7)).join(", ")}.`);
            method = "One-sided numeric limit estimate";
          }
        }
        setOutput({ result, steps, method });
        onRecord("Calculus", `${operation}: ${expression}`, result);
      } catch (caught) { setOutput(null); setError(caught instanceof Error ? caught.message : "Unable to calculate this operation."); }
      finally { setBusy(false); }
    }, 80);
  };

  const groups: { label: string; operations: CalculusOperation[] }[] = [
    { label: "DERIVATIVES", operations: ["Derivative", "Second derivative", "Nth derivative", "Implicit differentiation", "Partial derivative"] },
    { label: "INTEGRALS", operations: ["Indefinite integral", "Definite integral", "Integration by substitution", "Integration by parts"] },
    { label: "LIMITS", operations: ["Left-hand limit", "Right-hand limit", "Limit at infinity"] },
    { label: "SERIES", operations: ["Arithmetic series", "Geometric series", "Power series", "Taylor series", "Maclaurin series"] },
  ];

  return (
    <div className="page-wrap">
      <SectionHeading eyebrow="CALCULUS / SYMBOLIC + NUMERICAL" title="Calculus Lab" description="Differentiate symbolically, integrate numerically, and inspect local limits and series." />
      <div className="calculus-layout">
        <aside className="panel calculus-nav">{groups.map((group) => <div className="calculus-nav-group" key={group.label}><span className="setting-title">{group.label}</span>{group.operations.map((item) => <button key={item} className={operation === item ? "active" : ""} onClick={() => { setOperation(item); setOutput(null); setError(""); }}><span className="calculus-nav-mark">{item.toLowerCase().includes("derivative") || item === "Derivative" ? "d" : item.toLowerCase().includes("integr") ? "∫" : item.toLowerCase().includes("limit") ? "lim" : item.toLowerCase().includes("series") ? "Σ" : "∂"}</span>{item}</button>)}</div>)}<div className="calculus-note"><Info size={14} /><span>Polynomial antiderivatives and substitution / parts on polynomials are symbolic. General definite integrals use Simpson quadrature.</span></div></aside>
        <div className="calculus-work-area">
          <form className="panel calculus-input-panel" onSubmit={calculate}>
            <div className="panel-heading"><div><span className="eyebrow-label">{operation.toUpperCase()}</span><h3>{operation}</h3></div><span className="math-tag">MATH ENGINE</span></div>
            <label className="field-label" htmlFor="calculus-expression">{operation === "Integration by substitution" ? "OUTER FUNCTION f(u)" : operation === "Integration by parts" ? "FACTOR u(x)" : operation === "Arithmetic series" || operation === "Geometric series" ? "FIRST TERM a₀" : "MATHEMATICAL EXPRESSION"}</label>
            <div className="math-input-wrap"><span>{operation.toLowerCase().includes("integr") ? "∫" : operation.toLowerCase().includes("limit") ? "lim" : operation.toLowerCase().includes("series") ? "Σ" : "d"}</span><input id="calculus-expression" value={expression} onChange={(event) => setExpression(event.target.value)} placeholder={operation === "Integration by substitution" ? "e.g. u^2 + 1" : operation === "Integration by parts" ? "e.g. x" : operation === "Arithmetic series" || operation === "Geometric series" ? "e.g. 2" : "e.g. sin(x) + x^2"} /></div>
            {(operation === "Integration by substitution" || operation === "Integration by parts") && <label className="field-label secondary-field">{operation === "Integration by substitution" ? "INNER SUBSTITUTION u = g(x)" : "DERIVATIVE FACTOR v′(x)"}<div className="math-input-wrap"><span>{operation === "Integration by substitution" ? "u" : "v′"}</span><input value={auxExpression} onChange={(event) => setAuxExpression(event.target.value)} placeholder={operation === "Integration by substitution" ? "e.g. 3x + 1" : "e.g. 2x"} /></div></label>}
            {(["Nth derivative", "Taylor series", "Power series", "Maclaurin series", "Arithmetic series", "Geometric series"] as CalculusOperation[]).includes(operation) && <div className="inline-fields"><label>{operation === "Arithmetic series" || operation === "Geometric series" ? "Number of terms" : "Order"}<input type="number" min="1" max={operation.includes("series") && !["Taylor series", "Power series", "Maclaurin series"].includes(operation) ? 10000 : 8} value={order} onChange={(event) => setOrder(Number(event.target.value))} /></label>{(operation === "Taylor series" || operation === "Power series") && <label>Center a<input value={at} onChange={(event) => setAt(event.target.value)} /></label>}{operation === "Arithmetic series" && <label>Common difference d<input value={at} onChange={(event) => setAt(event.target.value)} /></label>}{operation === "Geometric series" && <label>Common ratio r<input value={at} onChange={(event) => setAt(event.target.value)} /></label>}</div>}
            {operation === "Partial derivative" && <label className="field-label secondary-field">VARIABLE<input className="text-input" value={variable} onChange={(event) => setVariable(event.target.value)} placeholder="x or y" /></label>}
            {operation === "Definite integral" && <div className="inline-fields bounds-fields"><label>Lower bound<input value={lower} onChange={(event) => setLower(event.target.value)} /></label><span>to</span><label>Upper bound<input value={upper} onChange={(event) => setUpper(event.target.value)} /></label></div>}
            {(operation === "Left-hand limit" || operation === "Right-hand limit" || operation === "Limit at infinity") && <label className="field-label secondary-field">{operation === "Limit at infinity" ? "DIRECTION (+1 OR -1)" : "APPROACH POINT"}<input className="text-input narrow-input" value={at} onChange={(event) => setAt(event.target.value)} placeholder="0" /></label>}
            <div className="calculus-submit"><button className="button button-primary" type="submit" disabled={busy}><Sigma size={16} />{busy ? "Calculating..." : "Calculate"}</button><span>Steps are generated from supported symbolic rules or numeric methods.</span></div>
          </form>
          {error && <div className="error-banner compact-error"><XCircle size={17} /><span>{error}</span></div>}
          <div className={`panel calculus-result-panel ${output ? "has-result" : ""}`}>
            {output ? <><div className="solution-header"><div><span className="eyebrow-label">RESULT / {output.method.toUpperCase()}</span><h2>Calculation complete</h2></div><button className="button button-quiet" onClick={() => { copyText(output.result); onNotify("Result copied to clipboard."); }}><Copy size={14} />Copy</button></div><div className="calculus-answer">{output.result}</div><div className="calculus-steps">{output.steps.map((step, index) => <div key={index}><span>{String(index + 1).padStart(2, "0")}</span><p>{step}</p></div>)}</div></> : <div className="calculus-empty"><div className="empty-math-icon"><Sigma size={22} /></div><h3>Awaiting calculation</h3><p>Choose an operation, enter a valid expression, then calculate to inspect the result and method.</p></div>}
          </div>
          <div className="calculus-history-strip"><span className="eyebrow-label">RECENT CALCULUS</span>{history.filter((item) => item.type === "Calculus").slice(0, 3).map((item) => <button key={item.id} onClick={() => { const separator = item.expression.indexOf(":"); if (separator >= 0) { const name = item.expression.slice(0, separator) as CalculusOperation; if (["Derivative", "Second derivative", "Nth derivative", "Partial derivative", "Implicit differentiation", "Indefinite integral", "Integration by substitution", "Integration by parts", "Definite integral", "Left-hand limit", "Right-hand limit", "Limit at infinity", "Arithmetic series", "Geometric series", "Power series", "Taylor series", "Maclaurin series"].includes(name)) setOperation(name); setExpression(item.expression.slice(separator + 1).trim()); } }}><code>{item.expression}</code><span>{item.result}</span></button>)}{!history.some((item) => item.type === "Calculus") && <span>Saved calculations will appear here.</span>}</div>
        </div>
      </div>
    </div>
  );
}

type MatrixGrid = string[][];

function numericGrid(grid: MatrixGrid) {
  if (!grid.length || !grid[0]?.length) throw new Error("Create a matrix with at least one row and one column.");
  const width = grid[0].length;
  if (grid.some((row) => row.length !== width)) throw new Error("Matrix rows must have the same number of columns.");
  return grid.map((row) => row.map((cell) => {
    const value = safeEvaluate(cell);
    if (!Number.isFinite(value)) throw new Error("Every matrix cell must contain a finite numeric expression.");
    return value;
  }));
}

function matrixString(value: any) {
  const array = value && typeof value.toArray === "function" ? value.toArray() : value;
  if (Array.isArray(array)) return JSON.stringify(array, (_key, entry) => typeof entry === "number" ? Number(formatNumber(entry, 8)) : entry, 2);
  return typeof array === "number" ? formatNumber(array, 8) : String(array);
}

function reducedRowEchelon(input: number[][]) {
  const matrix = input.map((row) => row.slice());
  const steps: string[] = [];
  let pivotRow = 0;
  let rank = 0;
  for (let column = 0; column < (matrix[0]?.length || 0) && pivotRow < matrix.length; column++) {
    let best = pivotRow;
    for (let row = pivotRow + 1; row < matrix.length; row++) if (Math.abs(matrix[row][column]) > Math.abs(matrix[best][column])) best = row;
    if (Math.abs(matrix[best][column]) < 1e-10) continue;
    if (best !== pivotRow) { [matrix[pivotRow], matrix[best]] = [matrix[best], matrix[pivotRow]]; steps.push(`R${pivotRow + 1} ↔ R${best + 1}`); }
    const divisor = matrix[pivotRow][column];
    matrix[pivotRow] = matrix[pivotRow].map((value) => value / divisor);
    steps.push(`R${pivotRow + 1} ← R${pivotRow + 1} / ${formatNumber(divisor, 5)}`);
    for (let row = 0; row < matrix.length; row++) {
      if (row === pivotRow) continue;
      const factor = matrix[row][column];
      if (Math.abs(factor) < 1e-10) continue;
      matrix[row] = matrix[row].map((value, index) => value - factor * matrix[pivotRow][index]);
      steps.push(`R${row + 1} ← R${row + 1} - (${formatNumber(factor, 5)})R${pivotRow + 1}`);
    }
    pivotRow++;
    rank++;
  }
  return { matrix, rank, steps };
}

function MatrixEditor({ title, grid, setGrid, muted = false }: { title: string; grid: MatrixGrid; setGrid: React.Dispatch<React.SetStateAction<MatrixGrid>>; muted?: boolean }) {
  const addRow = () => setGrid((current) => current.length >= 8 ? current : [...current, Array(current[0]?.length || 2).fill("0")]);
  const removeRow = () => setGrid((current) => current.length <= 1 ? current : current.slice(0, -1));
  const addColumn = () => setGrid((current) => (current[0]?.length || 0) >= 8 ? current : current.map((row) => [...row, "0"]));
  const removeColumn = () => setGrid((current) => (current[0]?.length || 0) <= 1 ? current : current.map((row) => row.slice(0, -1)));
  return <div className={`matrix-editor ${muted ? "matrix-editor-muted" : ""}`}>
    <div className="matrix-editor-head"><div><span className="eyebrow-label">{title}</span><span className="matrix-dimensions">{grid.length} × {grid[0]?.length || 0}</span></div><div className="dimension-actions"><button title="Add row" onClick={addRow}><Plus size={13} /><span>row</span></button><button title="Remove row" onClick={removeRow}><Minus size={13} /><span>row</span></button><button title="Add column" onClick={addColumn}><Plus size={13} /><span>col</span></button><button title="Remove column" onClick={removeColumn}><Minus size={13} /><span>col</span></button></div></div>
    <div className="matrix-grid-wrap"><div className="matrix-bracket"><div className="matrix-grid" style={{ gridTemplateColumns: `repeat(${grid[0]?.length || 1}, minmax(42px, 1fr))` }}>
      {grid.map((row, rowIndex) => row.map((value, columnIndex) => <input aria-label={`${title} row ${rowIndex + 1}, column ${columnIndex + 1}`} key={`${rowIndex}-${columnIndex}`} value={value} onChange={(event) => setGrid((current) => current.map((currentRow, ri) => ri === rowIndex ? currentRow.map((cell, ci) => ci === columnIndex ? event.target.value : cell) : currentRow))} />))}
    </div></div></div>
  </div>;
}

function MatrixCalculator({ onRecord, onNotify }: { onRecord: (type: string, expression: string, result: string) => void; onNotify: (message: string, type?: Notice["type"]) => void }) {
  const [matrixA, setMatrixA] = useState<MatrixGrid>([["1", "2"], ["3", "4"]]);
  const [matrixB, setMatrixB] = useState<MatrixGrid>([["2", "0"], ["1", "2"]]);
  const [operation, setOperation] = useState("Determinant");
  const [scalar, setScalar] = useState("2");
  const [result, setResult] = useState("");
  const [steps, setSteps] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [importText, setImportText] = useState("");
  const operations = ["Addition", "Subtraction", "Multiplication", "Scalar multiplication", "Transpose", "Determinant", "Inverse", "Rank", "Trace", "Eigenvalues", "Eigenvectors", "Gaussian elimination"];

  const calculate = () => {
    setError(""); setResult(""); setSteps([]);
    try {
      const A = numericGrid(matrixA);
      const B = numericGrid(matrixB);
      let value: any;
      const rowSteps: string[] = [];
      if (operation === "Addition") value = (math as any).add(A, B);
      else if (operation === "Subtraction") value = (math as any).subtract(A, B);
      else if (operation === "Multiplication") value = (math as any).multiply(A, B);
      else if (operation === "Scalar multiplication") {
        const factor = safeEvaluate(scalar);
        if (!Number.isFinite(factor)) throw new Error("Enter a finite scalar value.");
        value = (math as any).multiply(A, factor);
        rowSteps.push(`Multiply every entry of A by ${formatNumber(factor)}.`);
      } else if (operation === "Transpose") value = (math as any).transpose(A);
      else if (operation === "Determinant") value = (math as any).det(A);
      else if (operation === "Inverse") { value = (math as any).inv(A); rowSteps.push("Compute the inverse using pivoted matrix factorization."); }
      else if (operation === "Rank") {
        const reduced = reducedRowEchelon(A); value = reduced.rank; rowSteps.push(...reduced.steps, `There are ${reduced.rank} pivot row${reduced.rank === 1 ? "" : "s"}.`);
      } else if (operation === "Trace") value = (math as any).trace(A);
      else if (operation === "Gaussian elimination") {
        const reduced = reducedRowEchelon(A); value = reduced.matrix; rowSteps.push(...reduced.steps.slice(0, 8), `Reduced row-echelon form has rank ${reduced.rank}.`);
      } else if (operation === "Eigenvalues" || operation === "Eigenvectors") {
        if (A.length !== 2 || A[0].length !== 2) throw new Error("Eigenvalue calculation is currently supported for 2 × 2 matrices only.");
        const trace = A[0][0] + A[1][1];
        const determinant = A[0][0] * A[1][1] - A[0][1] * A[1][0];
        const discriminant = trace * trace - 4 * determinant;
        if (discriminant < -1e-10) throw new Error("This eigenvalue view reports real eigenvalues only; the selected matrix has a complex pair.");
        const eigenvalues = [(-trace + Math.sqrt(Math.max(0, discriminant))) / 2, (-trace - Math.sqrt(Math.max(0, discriminant))) / 2].sort((a: number, b: number) => a - b);
        value = operation === "Eigenvalues" ? eigenvalues : eigenvalues.map((eigenvalue: number) => {
          const a = A[0][0] - eigenvalue; const b = A[0][1]; const c = A[1][0]; const d = A[1][1] - eigenvalue;
          let vector = Math.abs(a) + Math.abs(b) > 1e-10 ? [-b, a] : Math.abs(c) + Math.abs(d) > 1e-10 ? [-d, c] : [1, 0];
          const norm = Math.hypot(vector[0], vector[1]) || 1;
          vector = vector.map((entry) => entry / norm);
          return { eigenvalue: formatNumber(eigenvalue, 8), eigenvector: vector.map((entry) => Number(formatNumber(entry, 8))) };
        });
        rowSteps.push(`Characteristic polynomial: λ² - (${formatNumber(trace)})λ + (${formatNumber(determinant)}) = 0.`);
        rowSteps.push(`Solve the quadratic equation using its real discriminant ${formatNumber(discriminant)}.`);
        if (operation === "Eigenvectors") rowSteps.push("For each λ, solve (A - λI)v = 0 and normalize the real null-space vector.");
      }
      const formatted = matrixString(value);
      setResult(formatted); setSteps(rowSteps);
      onRecord("Matrix", `${operation} · A ${JSON.stringify(A)}${["Addition", "Subtraction", "Multiplication"].includes(operation) ? ` · B ${JSON.stringify(B)}` : ""}`, formatted);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Matrix operation failed."); }
  };

  const importA = () => {
    try {
      const parsed = (math as any).evaluate(importText);
      const array = parsed && typeof parsed.toArray === "function" ? parsed.toArray() : parsed;
      if (!Array.isArray(array) || !Array.isArray(array[0])) throw new Error("Use a rectangular matrix, for example [[1, 2], [3, 4]].");
      setMatrixA(array.map((row: unknown[]) => row.map((value) => String(value)))); setImportText(""); setError(""); onNotify("Matrix values imported.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not import this matrix."); }
  };

  return (
    <div className="page-wrap">
      <SectionHeading eyebrow="LINEAR ALGEBRA / MATRIX WORKSPACE" title="Matrix Calculator" description="Edit matrix dimensions and entries, then calculate exact library-backed operations." />
      <div className="matrix-topbar panel"><div className="matrix-operation-select"><span className="setting-title">OPERATION</span><select className="select-control" value={operation} onChange={(event) => { setOperation(event.target.value); setResult(""); setError(""); }}><optgroup label="Arithmetic">{operations.slice(0, 4).map((item) => <option key={item}>{item}</option>)}</optgroup><optgroup label="Analysis">{operations.slice(4).map((item) => <option key={item}>{item}</option>)}</optgroup></select></div>{operation === "Scalar multiplication" && <label className="scalar-control"><span>SCALAR</span><input value={scalar} onChange={(event) => setScalar(event.target.value)} /></label>}<span className="matrix-op-equation">{operation === "Addition" ? "A + B" : operation === "Subtraction" ? "A - B" : operation === "Multiplication" ? "A · B" : operation === "Scalar multiplication" ? "k · A" : operation === "Transpose" ? "Aᵀ" : operation === "Determinant" ? "det(A)" : operation === "Inverse" ? "A⁻¹" : operation === "Eigenvalues" ? "λ(A)" : operation}</span><button className="button button-primary" onClick={calculate}><Sigma size={15} />Calculate</button></div>
      <div className="matrix-layout">
        <div className="matrix-editors"><div className="panel matrix-panel"><MatrixEditor title="MATRIX A" grid={matrixA} setGrid={setMatrixA} /><div className="matrix-import"><input value={importText} onChange={(event) => setImportText(event.target.value)} placeholder="Import array e.g. [[1, 2], [3, 4]]" aria-label="Import matrix values" /><button className="button button-soft" onClick={importA}>Import</button></div></div><div className="matrix-relation"><span>{["Addition", "Subtraction", "Multiplication"].includes(operation) ? operation === "Multiplication" ? "A × B" : operation === "Addition" ? "A + B" : "A - B" : "INPUT MATRIX"}</span><ArrowDownUp size={15} /></div><div className="panel matrix-panel"><MatrixEditor title="MATRIX B" grid={matrixB} setGrid={setMatrixB} muted /></div><div className="matrix-editor-note"><Info size={14} /><span>Cell values accept numeric expressions. Matrix dimensions are limited to 8 × 8.</span></div></div>
        <div className="matrix-result-column"><div className={`panel matrix-result-panel ${result ? "has-result" : ""}`}><div className="panel-heading"><div><span className="eyebrow-label">OUTPUT</span><h3>Result matrix</h3></div>{result && <IconButton title="Copy result" onClick={() => { copyText(result); onNotify("Matrix result copied."); }}><Copy size={14} /></IconButton>}</div>{error && <div className="error-banner compact-error"><XCircle size={16} /><span>{error}</span></div>}{result ? <><pre className="matrix-output">{result}</pre><button className="button button-quiet matrix-export" onClick={() => { const blob = new Blob([result], { type: "application/json" }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = "simulab-matrix.json"; link.click(); URL.revokeObjectURL(url); }}><Download size={14} />Export JSON</button></> : <div className="matrix-result-empty"><span className="matrix-empty-grid"><i /><i /><i /><i /></span><b>Result appears here</b><p>Select an operation, then calculate to inspect the output.</p></div>}</div>{steps.length > 0 && <div className="panel row-steps-panel"><div className="panel-heading"><div><span className="eyebrow-label">ROW OPERATIONS</span><h3>Intermediate steps</h3></div></div>{steps.map((step, index) => <div className="row-operation" key={index}><span>{String(index + 1).padStart(2, "0")}</span><code>{step}</code></div>)}</div>}<div className="matrix-operator-reference"><span className="eyebrow-label">AVAILABLE OPERATIONS</span><div><span>+</span> add <span>×</span> multiply <span>det</span> determinant <span>rank</span> rank <span>λ</span> eigenvalues</div></div></div>
      </div>
    </div>
  );
}

type Point = { x: number; y: number };

function polygonArea(points: Point[]) {
  return Math.abs(points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0)) / 2;
}

function polygonPerimeter(points: Point[]) {
  return points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + Math.hypot(next.x - point.x, next.y - point.y);
  }, 0);
}

function GeometryLab() {
  const [shape, setShape] = useState("Triangle");
  const [points, setPoints] = useState<Point[]>([{ x: 95, y: 220 }, { x: 215, y: 70 }, { x: 345, y: 220 }, { x: 300, y: 120 }, { x: 190, y: 115 }]);
  const [radius, setRadius] = useState(82);
  const [cubeSide, setCubeSide] = useState(4);
  const [dragged, setDragged] = useState<number | null>(null);
  const boardRef = useRef<SVGSVGElement>(null);
  const pointCount = shape === "Triangle" || shape === "Angle" ? 3 : shape === "Quadrilateral" ? 4 : shape === "Polygon" ? 5 : shape === "Point / line" ? 2 : shape === "Segment" ? 2 : 0;
  const activePoints = points.slice(0, pointCount);
  const distances = activePoints.map((point, index) => {
    const next = activePoints[(index + 1) % activePoints.length];
    return Math.hypot(next.x - point.x, next.y - point.y);
  });
  const area = pointCount >= 3 && shape !== "Angle" ? polygonArea(activePoints) : 0;
  const perimeter = pointCount >= 3 && shape !== "Angle" ? polygonPerimeter(activePoints) : distances[0] || 0;
  const angle = pointCount >= 3 ? (() => {
    const [a, b, c] = activePoints;
    const v1 = { x: a.x - b.x, y: a.y - b.y }; const v2 = { x: c.x - b.x, y: c.y - b.y };
    const denominator = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
    return denominator ? Math.acos(Math.min(1, Math.max(-1, (v1.x * v2.x + v1.y * v2.y) / denominator))) * 180 / Math.PI : 0;
  })() : 0;
  const movePoint = (event: React.PointerEvent<SVGSVGElement>) => {
    if (dragged === null || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 440;
    const y = ((event.clientY - rect.top) / rect.height) * 300;
    setPoints((current) => current.map((point, index) => index === dragged ? { x: Math.max(20, Math.min(420, x)), y: Math.max(18, Math.min(282, y)) } : point));
  };
  const labels = ["A", "B", "C", "D", "E"];

  return (
    <div className="page-wrap">
      <SectionHeading eyebrow="EUCLIDEAN / COORDINATE GEOMETRY" title="Geometry Lab" description="Construct a figure and drag its defining points to observe dimensions change in real time." />
      <div className="geometry-layout">
        <div className="geometry-main">
          <div className="panel geometry-board-panel"><div className="panel-heading"><div><span className="eyebrow-label">CONSTRUCTION BOARD</span><h3>{shape} <span className="live-status"><i />DRAGGABLE</span></h3></div><select className="select-control" value={shape} onChange={(event) => { setShape(event.target.value); setDragged(null); }} aria-label="Geometric construction type">{["Point / line", "Segment", "Angle", "Triangle", "Quadrilateral", "Circle", "Polygon", "3D cube"].map((item) => <option key={item}>{item}</option>)}</select></div>
            <svg ref={boardRef} className="geometry-board" viewBox="0 0 440 300" role="img" aria-label={`${shape} construction diagram`} onPointerMove={movePoint} onPointerUp={() => setDragged(null)} onPointerCancel={() => setDragged(null)}>
              <defs><pattern id="geo-grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M 22 0 L 0 0 0 22" fill="none" stroke="rgba(255,255,255,.045)" strokeWidth=".7" /></pattern><radialGradient id="geo-point"><stop offset="0" stopColor="#f17b83" /><stop offset="1" stopColor="#c83d49" /></radialGradient></defs>
              <rect width="440" height="300" fill="url(#geo-grid)" />
              {shape === "Circle" ? <><circle cx="220" cy="150" r={radius} fill="rgba(200,61,73,.09)" stroke="rgba(206,79,91,.85)" strokeWidth="1.7" /><line x1="220" y1="150" x2={220 + radius} y2="150" stroke="#f19aa1" strokeWidth="1.5" /><text x={220 + radius / 2} y="140" className="geometry-svg-label">r = {radius}</text><circle cx="220" cy="150" r="4" fill="#e34b57" /></>
                : shape === "3D cube" ? <g transform="translate(118 54)"><path d="M0 68 90 20 184 68 94 118Z M0 68V170l94 52V118 M184 68V170l-90 52 M94 118v104" fill="rgba(200,61,73,.08)" stroke="#d45460" strokeWidth="1.5" /><path d="m0 170 90-50 94 50-90 52Z" fill="none" stroke="rgba(218,119,127,.5)" strokeDasharray="4 4" /><text x="78" y="255" className="geometry-svg-label">side = {cubeSide}</text></g>
                  : <>
                    {shape === "Point / line" && <><line x1={activePoints[0]?.x} y1={activePoints[0]?.y} x2={activePoints[1]?.x} y2={activePoints[1]?.y} stroke="#b7c0ce" strokeWidth="1.4" strokeDasharray="6 5" /><line x1={activePoints[0]?.x} y1={activePoints[0]?.y} x2={activePoints[0] ? activePoints[0].x + (activePoints[1].x - activePoints[0].x) * 2.3 : 0} y2={activePoints[0]?.y + (activePoints[1]?.y - activePoints[0]?.y) * 2.3} stroke="rgba(221,84,96,.38)" strokeWidth="1" />{activePoints[0] && <circle cx={activePoints[0].x} cy={activePoints[0].y} r="36" fill="none" stroke="rgba(200,61,73,.3)" strokeDasharray="3 5" />}</>}
                    {shape === "Segment" && <line x1={activePoints[0]?.x} y1={activePoints[0]?.y} x2={activePoints[1]?.x} y2={activePoints[1]?.y} stroke="#d75a66" strokeWidth="2" />}
                    {shape === "Angle" && <><polyline points={activePoints.map((point) => `${point.x},${point.y}`).join(" ")} fill="none" stroke="#d75a66" strokeWidth="2" /><circle cx={activePoints[1]?.x} cy={activePoints[1]?.y} r="26" fill="none" stroke="rgba(218,126,134,.75)" strokeWidth="1" strokeDasharray="3 4" /><text x={(activePoints[1]?.x || 0) + 30} y={(activePoints[1]?.y || 0) + 4} className="geometry-svg-label">{formatNumber(angle, 1)}°</text></>}
                    {pointCount >= 3 && shape !== "Angle" && <><polygon points={activePoints.map((point) => `${point.x},${point.y}`).join(" ")} fill="rgba(200,61,73,.12)" stroke="#d75a66" strokeWidth="1.8" />{activePoints.map((point, index) => <text key={`coord-${index}`} x={(activePoints[(index + 1) % activePoints.length].x + point.x) / 2} y={(activePoints[(index + 1) % activePoints.length].y + point.y) / 2 - 7} className="geometry-svg-label">{formatNumber(distances[index], 1)}</text>)}</>}
                    {activePoints.map((point, index) => <g key={index} className="geometry-drag-point" onPointerDown={(event) => { event.stopPropagation(); setDragged(index); event.currentTarget.setPointerCapture(event.pointerId); }}><circle cx={point.x} cy={point.y} r="14" fill="transparent" /><circle cx={point.x} cy={point.y} r="5.7" fill="url(#geo-point)" stroke="#f6c3c7" strokeWidth="1.1" /><text x={point.x + 10} y={point.y - 10} className="geometry-point-name">{labels[index]}</text></g>)}
                  </>}
              <text x="423" y="286" className="geometry-axis-label">x</text><text x="12" y="18" className="geometry-axis-label">y</text>
            </svg>
            <div className="geometry-board-footer"><span><i className="point-marker red-point" />Drag a red point to edit coordinates</span><span>Cartesian plane · arbitrary units</span></div>
          </div>
          <div className="panel geometry-measurements"><div className="panel-heading"><div><span className="eyebrow-label">LIVE MEASUREMENTS</span><h3>Figure properties</h3></div><Activity size={15} className="muted-icon" /></div><div className="measurement-grid">{shape === "Circle" ? <><div><small>RADIUS</small><b>{radius} <i>u</i></b></div><div><small>DIAMETER</small><b>{radius * 2} <i>u</i></b></div><div><small>AREA</small><b>{formatNumber(Math.PI * radius * radius, 3)} <i>u²</i></b></div><div><small>CIRCUMFERENCE</small><b>{formatNumber(2 * Math.PI * radius, 3)} <i>u</i></b></div></> : shape === "3D cube" ? <><div><small>EDGE</small><b>{cubeSide} <i>u</i></b></div><div><small>VOLUME</small><b>{formatNumber(cubeSide ** 3, 3)} <i>u³</i></b></div><div><small>SURFACE AREA</small><b>{6 * cubeSide ** 2} <i>u²</i></b></div><div><small>DIAGONAL</small><b>{formatNumber(cubeSide * Math.sqrt(3), 3)} <i>u</i></b></div></> : <><div><small>{shape === "Angle" ? "ANGLE A-B-C" : "ANGLE AT B"}</small><b>{formatNumber(angle, 2)} <i>°</i></b></div><div><small>{shape === "Segment" || shape === "Point / line" ? "DISTANCE AB" : "AREA"}</small><b>{shape === "Segment" || shape === "Point / line" ? formatNumber(perimeter, 3) : formatNumber(area, 3)} <i>{shape === "Segment" || shape === "Point / line" ? "u" : "u²"}</i></b></div><div><small>PERIMETER</small><b>{formatNumber(perimeter, 3)} <i>u</i></b></div><div><small>POINT COUNT</small><b>{pointCount}</b></div></>}</div></div>
        </div>
        <aside className="geometry-aside"><div className="panel geometry-controls"><div className="panel-heading"><div><span className="eyebrow-label">CONSTRUCTION</span><h3>Dimensions</h3></div><Ruler size={16} className="muted-icon" /></div>{shape === "Circle" ? <label className="range-control"><span><b>Radius</b><strong>{radius} u</strong></span><input type="range" min="22" max="120" value={radius} onChange={(event) => setRadius(Number(event.target.value))} /><small>Change the radius to resize the circle.</small></label> : shape === "3D cube" ? <label className="range-control"><span><b>Cube edge</b><strong>{cubeSide} u</strong></span><input type="range" min="1" max="10" value={cubeSide} onChange={(event) => setCubeSide(Number(event.target.value))} /><small>Wireframe volume and surface area update together.</small></label> : <div className="point-coordinate-list">{activePoints.map((point, index) => <div key={index}><span className="point-letter">{labels[index]}</span><span>Point {labels[index]}</span><code>({formatNumber(point.x, 1)}, {formatNumber(point.y, 1)})</code></div>)}<p>Drag the point markers directly in the construction board.</p></div>}</div><div className="panel geometry-reference"><div className="panel-heading"><div><span className="eyebrow-label">TOOLS</span><h3>Geometry primitives</h3></div><Shapes size={15} className="muted-icon" /></div><div className="geometry-tool-list"><div><span>01</span><b>Points & lines</b><small>Coordinates and direction</small></div><div><span>02</span><b>Angles & segments</b><small>Lengths and degree measure</small></div><div><span>03</span><b>Polygons & circles</b><small>Area and perimeter</small></div><div><span>04</span><b>3D objects</b><small>Volume and surface area</small></div></div></div></aside>
      </div>
    </div>
  );
}

function TrigonometryLab({ onRecord }: { onRecord: (type: string, expression: string, result: string) => void }) {
  const [angleValue, setAngleValue] = useState(45);
  const [unit, setUnit] = useState("Degrees");
  const angleRadians = unit === "Degrees" ? angleValue * Math.PI / 180 : angleValue;
  const sin = Math.sin(angleRadians);
  const cos = Math.cos(angleRadians);
  const tan = Math.abs(cos) < 1e-8 ? Number.NaN : sin / cos;
  const displayAngle = unit === "Degrees" ? `${formatNumber(angleValue, 2)}°` : `${formatNumber(angleValue, 3)} rad`;
  const center = 150; const radius = 102;
  const px = center + radius * cos; const py = center - radius * sin;
  const normalizedRadians = ((angleRadians % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const normalizedDegrees = normalizedRadians * 180 / Math.PI;
  const arcX = center + 36 * Math.cos(normalizedRadians); const arcY = center - 36 * Math.sin(normalizedRadians);
  const largeArc = normalizedDegrees > 180 ? 1 : 0;
  const plotFunctions: GraphFunction[] = [
    { id: "sin", expression: "sin(x)", color: "#d9515e", visible: true },
    { id: "cos", expression: "cos(x)", color: "#76a9c3", visible: true },
  ];
  const rangeMax = unit === "Degrees" ? 360 : 2 * Math.PI;
  return (
    <div className="page-wrap">
      <SectionHeading eyebrow="UNIT CIRCLE / IDENTITIES" title="Trigonometry Lab" description="Change the angle and see its unit-circle coordinates, tangent, and sine/cosine traces update." />
      <div className="trig-layout">
        <div className="panel unit-circle-panel"><div className="panel-heading"><div><span className="eyebrow-label">INTERACTIVE UNIT CIRCLE</span><h3>Angle construction</h3></div><div className="unit-switch"><button className={unit === "Degrees" ? "selected" : ""} onClick={() => { setUnit("Degrees"); setAngleValue((value) => value * 180 / Math.PI); }}>DEG</button><button className={unit === "Radians" ? "selected" : ""} onClick={() => { setUnit("Radians"); setAngleValue((value) => value * Math.PI / 180); }}>RAD</button></div></div>
          <div className="unit-circle-wrap"><svg viewBox="0 0 300 300" className="unit-circle-svg" aria-label={`Unit circle at ${displayAngle}`}><defs><pattern id="trig-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,.04)" strokeWidth=".65" /></pattern><radialGradient id="trig-fill"><stop stopColor="#d54a56" stopOpacity=".15" /><stop offset="1" stopColor="#d54a56" stopOpacity="0" /></radialGradient></defs><rect width="300" height="300" fill="url(#trig-grid)" /><circle cx={center} cy={center} r={radius} fill="none" stroke="rgba(216,223,234,.4)" strokeWidth="1.15" /><line x1="28" y1={center} x2="272" y2={center} stroke="rgba(219,225,235,.4)" strokeWidth="1" /><line x1={center} y1="27" x2={center} y2="273" stroke="rgba(219,225,235,.4)" strokeWidth="1" /><path d={`M ${center} ${center} L ${px} ${py} L ${px} ${center} Z`} fill="url(#trig-fill)" stroke="none" /><line x1={center} y1={center} x2={px} y2={py} stroke="#d94c59" strokeWidth="2.1" /><line x1={px} y1={py} x2={px} y2={center} stroke="#82abc0" strokeDasharray="4 4" strokeWidth="1.3" /><line x1={center} y1={center} x2={px} y2={center} stroke="#82abc0" strokeDasharray="4 4" strokeWidth="1.3" /><path d={`M ${center + 36} ${center} A 36 36 0 ${largeArc} 0 ${arcX} ${arcY}`} fill="none" stroke="#d9a269" strokeWidth="1.6" /><line x1={px - 22 * sin} y1={py - 22 * cos} x2={px + 22 * sin} y2={py + 22 * cos} stroke="rgba(221,154,104,.82)" strokeWidth="1.2" strokeDasharray="3 3" /><circle cx={px} cy={py} r="5.2" fill="#ee7781" stroke="#fff0f1" strokeWidth="1.2" /><circle cx={center} cy={center} r="3" fill="#e8ebf0" /><text x={center + radius + 6} y={center + 4} className="trig-axis-label">1</text><text x={center + 4} y={center - radius - 8} className="trig-axis-label">1</text><text x={px + 9} y={py - 8} className="trig-point-label">({formatNumber(cos, 2)}, {formatNumber(sin, 2)})</text><text x={center + 18} y={center - 20} className="trig-angle-label">{displayAngle}</text></svg></div>
          <div className="angle-slider"><div><span className="eyebrow-label">ANGLE</span><b>{displayAngle}</b></div><input aria-label="Angle" type="range" min={unit === "Degrees" ? -360 : -2 * Math.PI} max={rangeMax} step={unit === "Degrees" ? 1 : 0.01} value={angleValue} onChange={(event) => setAngleValue(Number(event.target.value))} /><input className="angle-number" type="number" step="any" value={Number.isInteger(angleValue) ? angleValue : Number(angleValue.toFixed(3))} onChange={(event) => setAngleValue(Number(event.target.value))} /></div>
          <div className="trig-value-row"><div><span>sin θ</span><b>{formatNumber(sin, 7)}</b></div><div><span>cos θ</span><b>{formatNumber(cos, 7)}</b></div><div><span>tan θ</span><b>{Number.isFinite(tan) ? formatNumber(tan, 7) : "undefined"}</b></div><div><span>radians</span><b>{formatNumber(angleRadians, 6)}</b></div></div>
        </div>
        <div className="trig-right-column"><div className="panel trig-graph-panel"><div className="panel-heading"><div><span className="eyebrow-label">FUNCTION TRACES</span><h3>Sine & cosine</h3></div><div className="trig-legend"><span><i className="red-line" />sin(x)</span><span><i />cos(x)</span></div></div><GraphPlot functions={plotFunctions} height={287} markerX={angleRadians} /></div><div className="panel trig-identities"><div className="panel-heading"><div><span className="eyebrow-label">IDENTITY CHECK</span><h3>Pythagorean relation</h3></div><Check size={15} className="success-icon" /></div><div className="identity-result"><span>sin²θ + cos²θ</span><b>{formatNumber(sin * sin + cos * cos, 10)}</b><small>Numerically evaluated at {displayAngle}</small></div><button className="button button-quiet identity-use" onClick={() => onRecord("Trigonometry", `sin²(${displayAngle}) + cos²(${displayAngle})`, formatNumber(sin * sin + cos * cos, 10))}><Save size={13} />Save calculation</button></div></div>
      </div>
      <div className="trig-conversions"><div><span className="eyebrow-label">ANGLE CONVERSIONS</span><p>{formatNumber(angleRadians, 6)} rad = {formatNumber(angleRadians * 180 / Math.PI, 4)}°</p></div><div><span className="eyebrow-label">INVERSE FUNCTIONS</span><p>asin(sin θ) = {formatNumber(Math.asin(sin), 5)} rad</p></div><div><span className="eyebrow-label">DOMAIN NOTE</span><p>Tangent is undefined when cos θ = 0.</p></div></div>
    </div>
  );
}

const QUICK_TOOL_NAMES = ["Factorization", "Simplification", "Expansion", "Fractions", "Powers & roots", "Logarithms", "Absolute values", "Inequalities", "Systems of equations", "Prime factorization", "GCD & LCM", "Number converter"];

function QuickTools({ onRecord, onNotify, restoreItem }: { onRecord: (type: string, expression: string, result: string) => void; onNotify: (message: string, type?: Notice["type"]) => void; restoreItem?: HistoryItem | null }) {
  const [tool, setTool] = useState("Factorization");
  const [input, setInput] = useState("x^2 - 5x + 6");
  const [second, setSecond] = useState("84");
  const [vectorInput, setVectorInput] = useState("[5, 11]");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!restoreItem || !["Quick tool", "Calculator"].includes(restoreItem.type)) return;
    if (restoreItem.type === "Calculator") { setTool("Powers & roots"); setInput(restoreItem.expression); return; }
    const separator = restoreItem.expression.indexOf(":");
    if (separator < 0) return;
    const name = restoreItem.expression.slice(0, separator);
    if (QUICK_TOOL_NAMES.includes(name)) setTool(name);
    setInput(restoreItem.expression.slice(separator + 1).trim());
  }, [restoreItem?.id]);

  const chooseTool = (next: string) => {
    setTool(next); setOutput(""); setError("");
    const examples: Record<string, string> = {
      Factorization: "x^2 - 5x + 6", Simplification: "(2x + 4) / 2", Expansion: "(x + 2)^2",
      Fractions: "1/3 + 1/6", "Powers & roots": "sqrt(144) + 2^3", Logarithms: "log(100, 10)",
      "Absolute values": "abs(-7 + 2)", Inequalities: "2x + 3 < 9", "Systems of equations": "[[1, 2], [3, 4]]",
      "Prime factorization": "360", "GCD & LCM": "84", "Number converter": "255",
    };
    setInput(examples[next] || "");
  };
  const calculate = (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setOutput("");
    window.setTimeout(() => {
      try {
        let result = "";
        if (tool === "Simplification") result = (math as any).simplify(cleanExpression(input)).toString();
        else if (tool === "Expansion") {
          const coefficients = polynomialFrom(input);
          if (!coefficients) throw new Error("Expansion currently supports polynomial expressions in x.");
          result = formatPolynomial(coefficients);
        } else if (tool === "Factorization") {
          const coefficients = polynomialFrom(input);
          if (!coefficients || coefficients.length > 3) throw new Error("Factorization currently supports polynomials up to degree two.");
          const roots = realPolynomialRoots(coefficients, -1e5, 1e5);
          if (!roots.length) result = "No real linear factors; the polynomial is constant or has no real roots.";
          else {
            const lead = coefficients.at(-1) || 1;
            const repeatedQuadraticRoot = coefficients.length === 3 && Math.abs(coefficients[1] ** 2 - 4 * coefficients[2] * coefficients[0]) < 1e-10;
            const factors = roots.map((root) => `(x ${root < 0 ? "+" : "-"} ${formatNumber(Math.abs(root), 6)})`).join("") + (repeatedQuadraticRoot ? "^2" : "");
            result = `${Math.abs(lead - 1) < 1e-10 ? "" : `${formatNumber(lead)} · `}${factors}`;
          }
        } else if (tool === "Fractions") {
          const value = safeEvaluate(input);
          if (!Number.isFinite(value)) throw new Error("Enter a finite arithmetic expression.");
          result = `${rationalText(value)}  =  ${formatNumber(value, 9)}`;
        } else if (tool === "Powers & roots" || tool === "Logarithms" || tool === "Absolute values") {
          const value = safeEvaluate(input);
          if (!Number.isFinite(value)) throw new Error("This expression did not produce a finite real number.");
          result = formatNumber(value, 10);
        } else if (tool === "Inequalities") result = solveLinearInequality(input);
        else if (tool === "Systems of equations") {
          const A = JSON.parse(input) as number[][];
          const b = JSON.parse(vectorInput) as number[];
          result = matrixString((math as any).lusolve(A, b));
        } else if (tool === "Prime factorization") {
          const number = Number(safeEvaluate(input));
          if (!Number.isSafeInteger(number) || number < 2) throw new Error("Enter an integer greater than one (up to the safe integer limit).");
          let remaining = number; const factors: string[] = [];
          for (let divisor = 2; divisor * divisor <= remaining; divisor += divisor === 2 ? 1 : 2) {
            let exponent = 0;
            while (remaining % divisor === 0) { remaining /= divisor; exponent++; }
            if (exponent) factors.push(exponent > 1 ? `${divisor}^${exponent}` : `${divisor}`);
          }
          if (remaining > 1) factors.push(`${remaining}`);
          result = `${number} = ${factors.join(" × ")}`;
        } else if (tool === "GCD & LCM") {
          const a = Math.abs(Math.trunc(Number(safeEvaluate(input)))); const b = Math.abs(Math.trunc(Number(safeEvaluate(second))));
          if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || !a || !b) throw new Error("Enter two non-zero safe integers.");
          let m = a; let n = b; while (n) [m, n] = [n, m % n];
          result = `gcd(${a}, ${b}) = ${m}\nlcm(${a}, ${b}) = ${Math.abs(a * b) / m}`;
        } else if (tool === "Number converter") {
          const value = safeEvaluate(input);
          if (!Number.isFinite(value)) throw new Error("Enter a finite numeric value.");
          const integer = Number.isInteger(value);
          result = `Decimal   ${formatNumber(value, 12)}\n${integer ? `Binary     ${value < 0 ? "-" : ""}${Math.abs(value).toString(2)}\nHex         ${value < 0 ? "-" : ""}${Math.abs(value).toString(16).toUpperCase()}\nOctal       ${value < 0 ? "-" : ""}${Math.abs(value).toString(8)}` : `Fraction   ${rationalText(value)}`}`;
        }
        setOutput(result); onRecord("Quick tool", `${tool}: ${input}`, result);
      } catch (caught) { setError(caught instanceof Error ? caught.message : "This operation is not supported."); }
      finally { setBusy(false); }
    }, 60);
  };
  const requiresSecond = tool === "GCD & LCM";
  const requiresSystemFields = tool === "Systems of equations";
  const placeholder = tool === "Systems of equations" ? "Coefficient matrix A" : tool === "GCD & LCM" ? "First integer" : "Enter a mathematical expression";
  const activeIcon = tool === "Factorization" ? Expand : tool === "Fractions" ? Sigma : tool === "Prime factorization" ? Hash : tool === "Number converter" ? ArrowDownUp : tool === "GCD & LCM" ? Hash : tool === "Systems of equations" ? Grid2X2 : SquareFunction;
  const ActiveIcon = activeIcon;

  return (
    <div className="page-wrap">
      <SectionHeading eyebrow="UTILITY / EXPRESSION WORKBENCH" title="Quick Tools" description="Focused operators for algebra, arithmetic, number theory, and linear systems." />
      <div className="quick-tools-layout"><aside className="panel quick-tool-nav"><span className="setting-title">OPERATIONS</span>{QUICK_TOOL_NAMES.map((item, index) => { const iconMap: LucideIcon[] = [Expand, SquareFunction, Layers3, Sigma, Zap, FunctionSquare, Radius, ArrowDownUp, Grid2X2, Hash, Hash, ArrowDownUp]; const Icon = iconMap[index]; return <button key={item} className={tool === item ? "active" : ""} onClick={() => chooseTool(item)}><Icon size={15} />{item}<ChevronRight size={13} /></button>; })}<div className="quick-tool-nav-note"><Info size={14} /><span>Each operation uses validated real inputs and returns an explicit unsupported error.</span></div></aside>
        <div className="quick-tool-main"><form className="panel quick-workbench" onSubmit={calculate}><div className="panel-heading"><div className="quick-active-tool"><span className="quick-active-icon"><ActiveIcon size={19} /></span><div><span className="eyebrow-label">MATHEMATICAL OPERATOR</span><h3>{tool}</h3></div></div><span className="math-tag">REAL INPUT</span></div><label className="field-label" htmlFor="quick-input">{requiresSystemFields ? "COEFFICIENT MATRIX" : "INPUT"}</label><div className="math-input-wrap"><span>{tool === "Inequalities" ? "≤" : tool === "Prime factorization" ? "n" : "∑"}</span><input id="quick-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder={placeholder} /></div>{requiresSecond && <label className="field-label secondary-field">SECOND INTEGER<input className="text-input" value={second} onChange={(event) => setSecond(event.target.value)} /></label>}{requiresSystemFields && <label className="field-label secondary-field">RIGHT-HAND VECTOR b<input className="text-input" value={vectorInput} onChange={(event) => setVectorInput(event.target.value)} placeholder="[5, 11]" /></label>}<div className="quick-workbench-footer"><span>{tool === "Factorization" ? "Exact polynomial parsing, real roots through degree 2." : tool === "Expansion" ? "Polynomial expansion up to degree 12." : tool === "Systems of equations" ? "Solve A · x = b with pivoted LU decomposition." : "Validated expressions are evaluated with mathjs."}</span><button className="button button-primary" disabled={busy}><Sigma size={16} />{busy ? "Working..." : "Calculate"}</button></div></form>
          {error && <div className="error-banner compact-error"><XCircle size={17} /><span>{error}</span></div>}
          <div className={`panel quick-tool-output ${output ? "has-result" : ""}`}><div className="panel-heading"><div><span className="eyebrow-label">RESULT</span><h3>Computed output</h3></div>{output && <button className="button button-quiet" onClick={() => { copyText(output); onNotify("Result copied."); }}><Copy size={14} />Copy</button>}</div>{output ? <pre>{output}</pre> : <div className="quick-output-empty"><div className="empty-math-icon"><Sigma size={20} /></div><b>Nothing calculated yet</b><p>Enter an expression above. Results are stored in your recent calculations.</p></div>}</div>
          <div className="panel quick-reference"><div className="quick-reference-title"><span className="eyebrow-label">EXAMPLE INPUTS</span><span>Click to load</span></div><div className="quick-examples">{(tool === "Factorization" ? ["x^2 - 5x + 6", "x^2 - 9", "2x + 8"] : tool === "Fractions" ? ["1/3 + 1/6", "5/8 - 1/4", "sqrt(2)/2"] : tool === "Prime factorization" ? ["360", "1024", "1001"] : tool === "Inequalities" ? ["2x + 3 < 9", "-3x + 2 >= 8"] : ["sqrt(144) + 2^3", "log(100, 10)"]).map((example) => <button key={example} onClick={() => setInput(example)}>{example}</button>)}</div></div>
        </div>
      </div>
    </div>
  );
}

function ConceptLibrary({ onOpenTool }: { onOpenTool: (view: AppView) => void }) {
  const [subject, setSubject] = useState("Algebra");
  const concepts = CONCEPTS[subject];
  const [conceptIndex, setConceptIndex] = useState(0);
  const [testValue, setTestValue] = useState("2");
  const [testResult, setTestResult] = useState("");
  const concept = concepts[Math.min(conceptIndex, concepts.length - 1)];
  const changeSubject = (next: string) => { setSubject(next); setConceptIndex(0); setTestResult(""); };
  const runExample = () => {
    try {
      const value = safeEvaluate(concept.example, { x: safeEvaluate(testValue) });
      setTestResult(formatNumber(value, 8));
    } catch (error) { setTestResult(error instanceof Error ? `Unsupported sample: ${error.message}` : "Sample cannot be evaluated."); }
  };
  const recommended = subject === "Geometry" ? "Geometry Lab" : subject === "Trigonometry" ? "Trigonometry Lab" : subject === "Linear Algebra" ? "Matrix Calculator" : subject === "Calculus" ? "Calculus Lab" : "Equation Solver";

  return (
    <div className="page-wrap">
      <SectionHeading eyebrow="REFERENCE / INTERACTIVE CONCEPTS" title="Mathematical Concepts" description="Explore definitions, structural formulas, and small experiments grouped by subject." action={<span className="math-tag">{SUBJECTS.length} SUBJECTS</span>} />
      <div className="concept-layout"><aside className="panel concept-subjects"><span className="setting-title">SUBJECTS</span>{SUBJECTS.map((item, index) => <button key={item} className={subject === item ? "active" : ""} onClick={() => changeSubject(item)}><span className="subject-index">{String(index + 1).padStart(2, "0")}</span>{item}<ChevronRight size={13} /></button>)}<div className="concept-subject-count">{concepts.length} concepts in {subject}</div></aside>
        <main className="concept-content"><div className="concept-topic-tabs">{concepts.map((item, index) => <button key={item.title} className={conceptIndex === index ? "active" : ""} onClick={() => { setConceptIndex(index); setTestResult(""); }}>{item.title}</button>)}</div>
          <article className="panel concept-article"><div className="concept-article-top"><div><span className="eyebrow-label">{subject.toUpperCase()} / CONCEPT {String(conceptIndex + 1).padStart(2, "0")}</span><h2>{concept.title}</h2></div><BookOpen size={18} className="muted-icon" /></div><p className="concept-definition">{concept.definition}</p><div className="concept-equation"><span className="eyebrow-label">CORE RELATION</span><strong>{concept.formula}</strong></div><div className="concept-note"><Info size={14} /><span>{concept.note}</span></div>
            <div className="interactive-example"><div className="interactive-example-heading"><div><span className="eyebrow-label">INTERACTIVE EXAMPLE</span><h3>Evaluate a related expression</h3></div><span className="example-type">EXPRESSION ENGINE</span></div><div className="example-formula"><code>{concept.example}</code><label>at x =<input value={testValue} onChange={(event) => setTestValue(event.target.value)} /></label><button className="button button-soft" onClick={runExample}><Zap size={14} />Evaluate</button></div>{testResult && <div className="example-result"><span>Computed output</span><b>{testResult}</b></div>}</div>
            <div className="concept-bottom"><div><span className="eyebrow-label">CONNECTED SUBJECT</span><p>{subject} / {concept.title}</p></div><button className="button button-quiet" onClick={() => onOpenTool(recommended as AppView)}>Open related tool <MoveRight size={14} /></button></div>
          </article><div className="concept-related"><span className="eyebrow-label">CONTINUE EXPLORING</span>{concepts.filter((_, index) => index !== conceptIndex).map((item, index) => <button key={item.title} onClick={() => { setConceptIndex(concepts.indexOf(item)); setTestResult(""); }}><span>{String(index + 1).padStart(2, "0")}</span><b>{item.title}</b><ChevronRight size={14} /></button>)}</div>
        </main>
      </div>
    </div>
  );
}

function FormulaLibrary({ bookmarks, setBookmarks, onNotify, onRecord, onOpenFormulaLab, onOpenMathLab }: {
  bookmarks: string[];
  setBookmarks: React.Dispatch<React.SetStateAction<string[]>>;
  onNotify: (message: string, type?: Notice["type"]) => void;
  onRecord: (type: string, expression: string, result: string) => void;
  onOpenFormulaLab: () => void;
  onOpenMathLab: () => void;
}) {
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState("All domains");
  const [selectedScienceId, setSelectedScienceId] = useState<string | null>(null);
  const mathItems = FORMULAS.map((formula) => ({
    id: formula.id,
    bookmarkId: formula.id,
    domain: "Mathematics",
    subject: formula.subject,
    name: formula.name,
    expression: formula.expression,
    description: formula.description,
    variables: formula.variables,
    conditions: formula.conditions,
    example: formula.example,
    scienceFormula: null as ScienceFormula | null,
  }));
  const scienceItems = SCIENCE_FORMULAS.map((formula) => ({
    id: `science:${formula.id}`,
    bookmarkId: `science:${formula.id}`,
    domain: formula.domain,
    subject: formula.category,
    name: formula.name,
    expression: formula.display,
    description: formula.description,
    variables: formula.variables.map((item) => `${item.symbol} — ${item.label} (${item.unit})`).join("; "),
    conditions: formula.conditions,
    example: Object.entries(formula.example).map(([key, value]) => `${key} = ${value}`).join(", "),
    scienceFormula: formula,
  }));
  const allItems = [...mathItems, ...scienceItems];
  const filtered = allItems.filter((formula) =>
    (domain === "All domains" || formula.domain === domain) &&
    `${formula.name} ${formula.domain} ${formula.subject} ${formula.expression} ${formula.description} ${formula.variables} ${formula.conditions}`.toLowerCase().includes(query.toLowerCase()),
  );
  const toggleBookmark = (id: string) => setBookmarks((current) => current.includes(id) ? current.filter((saved) => saved !== id) : [...current, id]);
  const exportLibrary = () => {
    const payload = allItems.map((item) => ({
      id: item.id.replace(/^science:/, ""),
      category: `${item.domain.toLowerCase()}/${item.subject.toLowerCase()}`,
      title: item.name,
      latex: item.expression,
      variables: item.scienceFormula
        ? item.scienceFormula.variables.map((entry) => ({ symbol: entry.symbol, name: entry.label, unit: entry.unit }))
        : item.variables.split(";").map((entry) => {
            const [symbol, ...description] = entry.split(":");
            return { symbol: symbol.trim(), name: description.join(":").trim(), unit: "" };
          }).filter((entry) => entry.symbol),
      description: item.description,
      conditions: item.conditions,
      example: item.example,
      tags: [item.domain.toLowerCase(), item.subject.toLowerCase()],
    }));
    const blob = new Blob([JSON.stringify({ format: "lab-studio-formula-library-v1", exportedAt: new Date().toISOString(), formulas: payload }, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = "lab-studio-formula-library.json"; link.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${payload.length} formulas as JSON.`);
  };
  return (
    <div className="page-wrap">
      <SectionHeading eyebrow="REFERENCE / UNIFIED FORMULA LIBRARY" title="Formula Library" description="Единый каталог математических, физических и инженерных формул. Ищите по названию, обозначению, разделу или переменной." action={<><button className="button button-soft" onClick={onOpenFormulaLab}><Calculator size={14} />Все научные калькуляторы</button><button className="button button-quiet" onClick={exportLibrary}><Download size={13} />Экспорт JSON</button><span className="math-tag"><Bookmark size={12} />{bookmarks.length} SAVED</span></>} />
      <div className="panel formula-filters">
        <div className="formula-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по формулам, переменным и категориям…" /><kbd>/</kbd></div>
        <div className="filter-select-wrap"><Filter size={14} /><select className="select-control" value={domain} onChange={(event) => setDomain(event.target.value)}><option>All domains</option><option>Mathematics</option><option>Physics</option><option>Engineering</option><option>Science</option></select></div>
        <span className="formula-count">{filtered.length} formulas</span>
      </div>
      <div className="formula-grid">{filtered.map((formula, index) => <motion.article className="panel formula-entry" key={formula.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index, 10) * 0.015 }}>
        <div className="formula-entry-top"><span className="formula-subject">{formula.domain} · {formula.subject}</span><button className={`bookmark-button ${bookmarks.includes(formula.bookmarkId) ? "bookmarked" : ""}`} title={bookmarks.includes(formula.bookmarkId) ? "Remove bookmark" : "Save formula"} onClick={() => { toggleBookmark(formula.bookmarkId); onNotify(bookmarks.includes(formula.bookmarkId) ? "Formula removed from saved library." : "Formula saved to your library."); }}><Bookmark size={15} fill={bookmarks.includes(formula.bookmarkId) ? "currentColor" : "none"} /></button></div>
        <h3>{formula.name}</h3><div className="formula-expression">{formula.expression}</div><p>{formula.description}</p>
        <div className="formula-details"><div><span>VARIABLES</span><p>{formula.variables}</p></div><div><span>CONDITIONS</span><p>{formula.conditions}</p></div><div><span>EXAMPLE</span><p>{formula.example || "See the calculator for an example input."}</p></div></div>
        <div className="formula-entry-footer"><button className="quiet-button" onClick={() => { copyText(`${formula.name}: ${formula.expression}`); onNotify("Formula copied."); }}><Copy size={13} />Copy formula</button>{formula.scienceFormula ? <button className="quiet-button" onClick={() => setSelectedScienceId((current) => current === formula.scienceFormula!.id ? null : formula.scienceFormula!.id)}><Calculator size={13} />{selectedScienceId === formula.scienceFormula.id ? "Close calculator" : "Open calculator"}</button> : <button className="quiet-button" onClick={onOpenMathLab}><Calculator size={13} />Open Math Lab</button>}</div>
        {formula.scienceFormula && selectedScienceId === formula.scienceFormula.id && <div className="formula-inline-calculator"><FormulaCalculator formula={formula.scienceFormula} onCalculate={(expression, result) => onRecord("Scientific formula", expression, result)} /></div>}
      </motion.article>)}{!filtered.length && <div className="panel empty-library"><Search size={20} /><b>No formulas match</b><span>Try another search term or domain.</span></div>}</div>
      <div className="formula-library-footer-note"><Info size={13} />Научные формулы используют SI-единицы в расчётах. Условия применимости и ограничения показаны в каждой карточке.</div>
    </div>
  );
}

function FormulaCalculator({ formula, onCalculate }: { formula: ScienceFormula; onCalculate: (expression: string, result: string) => void }) {
  const [unknown, setUnknown] = useState(formula.variables[0].symbol);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(formula.example).map(([key, value]) => [key, String(value)])));
  const [units, setUnits] = useState<Record<string, string>>({});
  const [solution, setSolution] = useState<ReturnType<typeof solveScienceFormula> | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setUnknown(formula.variables[0].symbol);
    setValues(Object.fromEntries(Object.entries(formula.example).map(([key, value]) => [key, String(value)])));
    setUnits({});
    setSolution(null);
    setError("");
  }, [formula.id]);

  const calculate = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      const supplied = Object.fromEntries(formula.variables.filter((item) => item.symbol !== unknown).map((item) => {
        const value = Number(values[item.symbol]);
        if (values[item.symbol]?.trim() === "" || !Number.isFinite(value)) throw new Error(`Enter a finite value for ${item.symbol}.`);
        const group = item.unit === "%" ? undefined : UNIT_GROUPS.find((unitGroup) => unitGroup.units.some((unit) => unit.symbol === item.unit));
        const baseUnit = group?.units.find((unit) => unit.symbol === item.unit);
        const selectedUnit = group?.units.find((unit) => unit.symbol === units[item.symbol]) || baseUnit;
        return [item.symbol, group && baseUnit && selectedUnit ? convertUnit(value, selectedUnit, baseUnit) : value];
      }));
      const result = solveScienceFormula(formula, unknown, supplied);
      setSolution(result);
      const answers = result.roots.map((root) => `${unknown} = ${formatNumber(root, 10)}`).join("; ");
      onCalculate(`${formula.id}|${formula.display}|${unknown}`, answers);
    } catch (caught) {
      setSolution(null);
      setError(caught instanceof Error ? caught.message : "The formula could not be calculated.");
    }
  };

  const unknownVariable = formula.variables.find((item) => item.symbol === unknown)!;
  return <form className="science-calculator" onSubmit={calculate}>
    <div className="science-calc-top"><label className="field-label">SOLVE FOR<select className="select-control" value={unknown} onChange={(event) => { setUnknown(event.target.value); setSolution(null); setError(""); }}>{formula.variables.map((item) => <option key={item.symbol} value={item.symbol}>{item.symbol} · {item.label}</option>)}</select></label><span className="science-calc-equation">{formula.display}</span></div>
    <div className="science-variable-grid">{formula.variables.filter((item) => item.symbol !== unknown).map((item) => {
      const group = item.unit === "%" ? undefined : UNIT_GROUPS.find((unitGroup) => unitGroup.units.some((unit) => unit.symbol === item.unit));
      const baseUnit = group?.units.find((unit) => unit.symbol === item.unit);
      return <label className="field-label" key={item.symbol}>{item.symbol} · {item.label}<div className="science-input-unit-row"><input className="text-input" type="number" step="any" value={values[item.symbol] ?? ""} onChange={(event) => setValues((current) => ({ ...current, [item.symbol]: event.target.value }))} placeholder={item.unit} />{group && baseUnit && <select className="select-control" aria-label={`${item.symbol} unit`} value={units[item.symbol] || baseUnit.symbol} onChange={(event) => setUnits((current) => ({ ...current, [item.symbol]: event.target.value }))}>{group.units.map((unit) => <option key={unit.symbol} value={unit.symbol}>{unit.symbol}</option>)}</select>}</div></label>;
    })}</div>
    <div className="science-calc-footer"><p>{formula.conditions}</p><button className="button button-primary" type="submit"><Calculator size={14} />Calculate {unknown}</button></div>
    {error && <div className="error-banner compact-error"><XCircle size={16} /><span>{error}</span></div>}
    {solution && <div className="science-solution" aria-live="polite"><div className="science-solution-answer"><span>{unknownVariable.label} · {unknownVariable.unit}</span><strong>{solution.roots.map((root, index) => <i key={`${root}-${index}`}>{solution.roots.length > 1 ? `${unknown}${index + 1} = ` : `${unknown} = `}{formatNumber(root, 10)}</i>)}</strong><small>{solution.method}</small></div><ol>{solution.steps.map((step, index) => <li key={index}>{step}</li>)}</ol></div>}
  </form>;
}

function UnitConverter() {
  const [category, setCategory] = useState(UNIT_GROUPS[0].category);
  const [amount, setAmount] = useState("1");
  const group = UNIT_GROUPS.find((item) => item.category === category)!;
  const [fromSymbol, setFromSymbol] = useState(group.units[0].symbol);
  const [toSymbol, setToSymbol] = useState(group.units[1].symbol);
  const from = group.units.find((item) => item.symbol === fromSymbol) || group.units[0];
  const to = group.units.find((item) => item.symbol === toSymbol) || group.units[1] || group.units[0];
  const converted = amount.trim() === "" ? Number.NaN : convertUnit(Number(amount), from, to);

  useEffect(() => {
    setFromSymbol(group.units[0].symbol);
    setToSymbol((group.units[1] || group.units[0]).symbol);
  }, [category]);

  return <div className="page-wrap">
    <SectionHeading eyebrow="TOOLS / DIMENSION-AWARE CONVERSION" title="Unit Converter" description="Convert within a physical dimension. Incompatible dimensions are kept separate to prevent invalid conversions." />
    <div className="science-converter-layout">
      <section className="panel science-converter">
        <div className="panel-heading"><div><span className="eyebrow-label">UNIT CONVERTER</span><h3>Choose a dimension</h3></div><ArrowDownUp size={16} className="muted-icon" /></div>
        <label className="field-label">DIMENSION<select className="select-control" value={category} onChange={(event) => setCategory(event.target.value)}>{UNIT_GROUPS.map((item) => <option key={item.category}>{item.category}</option>)}</select></label>
        <div className="science-convert-fields"><label className="field-label">FROM<input className="text-input science-convert-value" type="number" step="any" value={amount} onChange={(event) => setAmount(event.target.value)} /><select className="select-control" value={from.symbol} onChange={(event) => setFromSymbol(event.target.value)}>{group.units.map((unit) => <option key={unit.symbol} value={unit.symbol}>{unit.name} ({unit.symbol})</option>)}</select></label><button className="science-swap" title="Swap units" onClick={() => { setFromSymbol(to.symbol); setToSymbol(from.symbol); }}><ArrowDownUp size={16} /></button><label className="field-label">TO<select className="select-control" value={to.symbol} onChange={(event) => setToSymbol(event.target.value)}>{group.units.map((unit) => <option key={unit.symbol} value={unit.symbol}>{unit.name} ({unit.symbol})</option>)}</select></label></div>
        <div className="science-convert-result"><span>{amount || "0"} {from.symbol} equals</span><strong>{Number.isFinite(converted) ? formatNumber(converted, 10) : "—"} <small>{to.symbol}</small></strong>{Number.isFinite(converted) && <small className="science-scientific-notation">Scientific notation: {converted.toExponential(6)}</small>}</div>
      </section>
      <aside className="panel science-unit-reference"><span className="eyebrow-label">AVAILABLE DIMENSIONS</span><div>{UNIT_GROUPS.map((item) => <button key={item.category} className={category === item.category ? "selected" : ""} onClick={() => setCategory(item.category)}><span>{item.category}</span><small>{item.units.map((unit) => unit.symbol).join(" · ")}</small></button>)}</div><p>Temperature conversions use absolute offsets. Every other conversion uses a shared SI base unit.</p></aside>
    </div>
  </div>;
}

function MotionSimulation({ onRecord }: { onRecord: (type: string, expression: string, result: string) => void }) {
  const [initialVelocity, setInitialVelocity] = useState(2);
  const [acceleration, setAcceleration] = useState(1);
  const [duration, setDuration] = useState(8);
  const [time, setTime] = useState(0);
  const [running, setRunning] = useState(false);
  const timeRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let previousTimestamp = 0;
    const advance = (timestamp: number) => {
      if (!previousTimestamp) previousTimestamp = timestamp;
      const next = Math.min(duration, timeRef.current + Math.min((timestamp - previousTimestamp) / 1000, 0.08));
      previousTimestamp = timestamp;
      timeRef.current = next;
      setTime(next);
      if (next >= duration) {
        setRunning(false);
        return;
      }
      frame = window.requestAnimationFrame(advance);
    };
    frame = window.requestAnimationFrame(advance);
    return () => window.cancelAnimationFrame(frame);
  }, [duration, running]);

  const positionAt = (t: number) => initialVelocity * t + 0.5 * acceleration * t * t;
  const bounds = [positionAt(0), positionAt(duration)];
  const turningTime = acceleration === 0 ? -1 : -initialVelocity / acceleration;
  if (turningTime > 0 && turningTime < duration) bounds.push(positionAt(turningTime));
  const minPosition = Math.min(...bounds);
  const maxPosition = Math.max(...bounds);
  const position = positionAt(time);
  const velocity = initialVelocity + acceleration * time;
  const markerPosition = maxPosition === minPosition ? 50 : ((position - minPosition) / (maxPosition - minPosition)) * 100;
  const reset = () => { setRunning(false); timeRef.current = 0; setTime(0); };
  const save = () => onRecord("Physics simulation", `x(t) = v0*t + 0.5*a*t^2; v0=${initialVelocity}, a=${acceleration}, t=${duration}`, `x=${formatNumber(positionAt(duration), 8)} m; v=${formatNumber(initialVelocity + acceleration * duration, 8)} m/s`);

  return <section className="panel motion-simulation">
    <div className="panel-heading"><div><span className="eyebrow-label">KINEMATICS / CONSTANT ACCELERATION</span><h3>Motion simulation</h3></div><span className="live-status"><i />{running ? "RUNNING" : time >= duration ? "COMPLETE" : "PAUSED"}</span></div>
    <p className="motion-intro">Animate a point mass using x(t) = v₀t + ½at². Values update from the same equation at each animation frame.</p>
    <div className="motion-track" aria-label={`Object position ${formatNumber(position)} metres`}><div className="motion-track-axis" /><motion.div className="motion-marker" animate={{ left: `${markerPosition}%` }} transition={{ duration: 0.035, ease: "linear" }}><span /></motion.div><div className="motion-track-labels"><span>{formatNumber(minPosition, 2)} m</span><span>{formatNumber(maxPosition, 2)} m</span></div></div>
    <div className="motion-readouts"><div><span>TIME</span><b>{formatNumber(time, 2)} <i>s</i></b></div><div><span>POSITION x(t)</span><b>{formatNumber(position, 4)} <i>m</i></b></div><div><span>VELOCITY v(t)</span><b>{formatNumber(velocity, 4)} <i>m/s</i></b></div><div><span>ACCELERATION</span><b>{formatNumber(acceleration, 3)} <i>m/s²</i></b></div></div>
    <div className="motion-parameters"><label className="range-control"><span><b>Initial velocity v₀</b><strong>{formatNumber(initialVelocity, 2)} m/s</strong></span><input aria-label="Initial velocity" type="range" min="-10" max="10" step="0.1" value={initialVelocity} onChange={(event) => { setInitialVelocity(Number(event.target.value)); reset(); }} /></label><label className="range-control"><span><b>Acceleration a</b><strong>{formatNumber(acceleration, 2)} m/s²</strong></span><input aria-label="Acceleration" type="range" min="-5" max="5" step="0.1" value={acceleration} onChange={(event) => { setAcceleration(Number(event.target.value)); reset(); }} /></label><label className="range-control"><span><b>Simulation duration</b><strong>{duration.toFixed(0)} s</strong></span><input aria-label="Simulation duration" type="range" min="2" max="15" step="1" value={duration} onChange={(event) => { setDuration(Number(event.target.value)); reset(); }} /></label></div>
    <div className="motion-actions"><div><button className="button button-primary" onClick={() => { if (time >= duration) { timeRef.current = 0; setTime(0); } setRunning((value) => !value); }}>{running ? <Pause size={14} /> : <Play size={14} />}{running ? "Pause" : "Run simulation"}</button><button className="button button-quiet" onClick={reset}><RotateCcw size={14} />Reset</button></div><button className="button button-soft" onClick={save}><Save size={14} />Save result</button></div>
  </section>;
}

function ScientificFormulaLab({ initialDomain, bookmarks, setBookmarks, history, onRecord, onNotify, onOpenUnitConverter }: {
  initialDomain: ScienceDomain | "All"; bookmarks: string[]; setBookmarks: React.Dispatch<React.SetStateAction<string[]>>;
  history: HistoryItem[]; onRecord: (type: string, expression: string, result: string) => void;
  onNotify: (message: string, type?: Notice["type"]) => void; onOpenUnitConverter: () => void;
}) {
  const [domain, setDomain] = useState<ScienceDomain | "All">(initialDomain);
  const [category, setCategory] = useState("All categories");
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [physicsMode, setPhysicsMode] = useState<"formulas" | "motion" | "phet">("formulas");

  useEffect(() => {
    setDomain(initialDomain);
    setCategory("All categories");
    setSelectedId(null);
    setPhysicsMode("formulas");
  }, [initialDomain]);

  const categories = [...new Set(SCIENCE_FORMULAS.filter((formula) => domain === "All" || formula.domain === domain).map((formula) => formula.category))].sort();
  const filtered = SCIENCE_FORMULAS.filter((formula) => {
    const text = `${formula.name} ${formula.display} ${formula.equation} ${formula.category} ${formula.description} ${formula.conditions} ${formula.variables.map((item) => `${item.symbol} ${item.label} ${item.unit}`).join(" ")}`.toLowerCase();
    return (domain === "All" || formula.domain === domain)
      && (category === "All categories" || formula.category === category)
      && (!favoritesOnly || bookmarks.includes(`science:${formula.id}`))
      && text.includes(query.trim().toLowerCase());
  });
  const recent = history.filter((item) => item.type === "Scientific formula").slice(0, 5);
  const toggleBookmark = (id: string) => setBookmarks((current) => current.includes(`science:${id}`) ? current.filter((saved) => saved !== `science:${id}`) : [...current, `science:${id}`]);

  return <div className="page-wrap">
    {(() => { const hero = DOMAIN_HERO[domain] ?? DOMAIN_HERO.All; return <LabHero kind={hero.kind} eyebrow={hero.eyebrow} title={hero.title} accent={hero.accent} description="Search formulas by name, expression, variable, or unit. Choose any unknown, solve it, and verify the result by substitution." footnote={hero.footnote} actions={<button className="button button-primary" onClick={() => onNotify(`${SCIENCE_FORMULAS.length} executable formulas are available in this catalog.`,"info")}><Library size={14} />{SCIENCE_FORMULAS.length} formulas</button>} />; })()}
    <div className="science-domain-tabs" role="tablist" aria-label="Formula domain">{(["All", "Physics", "Mathematics", "Engineering", "Science"] as const).map((item) => <button key={item} role="tab" aria-selected={domain === item} className={domain === item ? "selected" : ""} onClick={() => { setDomain(item); setCategory("All categories"); setSelectedId(null); setPhysicsMode("formulas"); }}>{item}<span>{item === "All" ? SCIENCE_FORMULAS.length : SCIENCE_FORMULAS.filter((formula) => formula.domain === item).length}</span></button>)}</div>
    {domain === "Physics" && <div className="science-mode-tabs"><button className={physicsMode === "formulas" ? "selected" : ""} onClick={() => setPhysicsMode("formulas")}><Library size={13} />Formula catalog</button><button className={physicsMode === "motion" ? "selected" : ""} onClick={() => setPhysicsMode("motion")}><Activity size={13} />Motion simulation</button><button className={physicsMode === "phet" ? "selected" : ""} onClick={() => setPhysicsMode("phet")}><Atom size={13} />PhET Library</button></div>}
    {domain === "Physics" && physicsMode === "phet" ? <PhetLibrary /> : domain === "Physics" && physicsMode === "motion" ? <MotionSimulation onRecord={onRecord} /> : <>
    <div className="panel science-filters"><label className="formula-search"><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, formula, variable, or unit..." /><kbd>/</kbd></label><label className="science-category-filter"><Filter size={14} /><select className="select-control" value={category} onChange={(event) => setCategory(event.target.value)}><option>All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label><button className={`button ${favoritesOnly ? "button-primary" : "button-quiet"}`} onClick={() => setFavoritesOnly((value) => !value)}><Bookmark size={13} fill={favoritesOnly ? "currentColor" : "none"} />Favorites</button><span className="formula-count">{filtered.length} shown</span></div>
    <div className="science-lab-layout"><div className={`science-formula-grid ${selectedId ? "has-expanded" : ""}`}>{filtered.map((formula, index) => <motion.article className={`panel science-formula-card ${selectedId === formula.id ? "is-selected" : ""}`} key={formula.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index, 8) * 0.025 }} layout>
      <div className="science-card-meta"><span>{formula.domain} · {formula.category}</span><button className={`bookmark-button ${bookmarks.includes(`science:${formula.id}`) ? "bookmarked" : ""}`} title={bookmarks.includes(`science:${formula.id}`) ? "Remove favorite" : "Add favorite"} aria-label={bookmarks.includes(`science:${formula.id}`) ? "Remove favorite" : "Add favorite"} onClick={() => toggleBookmark(formula.id)}><Bookmark size={15} fill={bookmarks.includes(`science:${formula.id}`) ? "currentColor" : "none"} /></button></div>
      <h3>{formula.name}</h3><div className="science-equation">{formula.display}</div><p>{formula.description}</p><div className="science-card-variables"><span>VARIABLES / SI UNITS</span><div>{formula.variables.map((item) => <code key={item.symbol}>{item.symbol}<small>{item.unit}</small></code>)}</div></div>
      <button className="button button-soft science-open-calculator" onClick={() => setSelectedId((current) => current === formula.id ? null : formula.id)}><Calculator size={14} />{selectedId === formula.id ? "Close calculator" : "Calculate any variable"}<ChevronDown size={13} className={selectedId === formula.id ? "is-rotated" : ""} /></button>
      <AnimatePresence initial={false}>{selectedId === formula.id && <motion.div className="science-calculator-wrap" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.34 }}><FormulaCalculator formula={formula} onCalculate={(expression, result) => onRecord("Scientific formula", expression, result)} /></motion.div>}</AnimatePresence>
    </motion.article>)}{!filtered.length && <div className="panel empty-library"><Search size={20} /><b>No formulas match</b><span>Change the search, category, or favorites filter.</span></div>}</div>
    <aside className="science-side-column"><section className="panel science-reference"><span className="eyebrow-label">MODEL NOTES</span><h3>Use formulas responsibly</h3><p>Each entry includes its variables, units, and applicability conditions. The engine solves real roots and substitutes each result back into the equation.</p><p>Polynomial rearrangements are solved algebraically. Other supported expressions use a bounded numerical search; its interval and limitations are shown with the result.</p><button className="button button-quiet" onClick={onOpenUnitConverter}><ArrowDownUp size={13} />Open unit converter</button></section>
      <section className="panel science-recent"><div className="panel-heading"><div><span className="eyebrow-label">LOCAL HISTORY</span><h3>Recent formula calculations</h3></div><History size={15} className="muted-icon" /></div>{recent.map((item) => { const formulaId = item.expression.split("|")[0]; const formula = SCIENCE_FORMULAS.find((candidate) => candidate.id === formulaId); return <button key={item.id} onClick={() => { if (!formula) return; setSelectedId(formula.id); setDomain(formula.domain); setCategory("All categories"); }}><b>{formula?.name || "Formula calculation"}</b><code>{item.result}</code></button>; })}{!recent.length && <p className="muted-copy">Your saved formula results will appear here.</p>}</section></aside></div>
  </>}
  </div>;
}

function RecentCalculations({ history, setHistory, onOpen, onNotify, onAskClear }: { history: HistoryItem[]; setHistory: React.Dispatch<React.SetStateAction<HistoryItem[]>>; onOpen: (item: HistoryItem) => void; onNotify: (message: string, type?: Notice["type"]) => void; onAskClear: () => void }) {
  const [filter, setFilter] = useState("All types");
  const filters = ["All types", "Equation", "Graph", "Function", "Calculus", "Matrix", "Quick tool", "Trigonometry", "Scientific formula", "Python"];
  const shown = history.filter((item) => filter === "All types" || item.type === filter);
  const date = (time: number) => new Intl.DateTimeFormat("en", { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(time));
  return <div className="page-wrap"><SectionHeading eyebrow="WORKSPACE / PERSISTENT HISTORY" title="Recent Calculations" description="Reopen, copy, or remove calculations stored on this device." action={<button className="button button-quiet" onClick={onAskClear} disabled={!history.length}><Trash2 size={14} />Clear history</button>} />
    <div className="panel recent-toolbar"><div className="recent-type-filters">{filters.map((item) => <button key={item} className={filter === item ? "active" : ""} onClick={() => setFilter(item)}>{item}</button>)}</div><span>{shown.length} saved</span></div>
    <div className="panel history-table-panel"><div className="history-table-head"><span>EXPRESSION / RESULT</span><span>TYPE</span><span>DATE & TIME</span><span>ACTIONS</span></div>{shown.map((item) => <div className="history-table-row" key={item.id}><button className="history-expression" onClick={() => onOpen(item)}><code>{item.expression}</code><span>{item.result}</span></button><span className="history-type-tag">{item.type}</span><span className="history-date">{date(item.timestamp)}</span><div className="history-row-actions"><IconButton title="Reopen calculation" onClick={() => onOpen(item)}><MoveRight size={14} /></IconButton><IconButton title="Copy result" onClick={() => { copyText(item.result); onNotify("Result copied."); }}><Copy size={14} /></IconButton><IconButton title="Delete calculation" onClick={() => setHistory((current) => current.filter((entry) => entry.id !== item.id))}><Trash2 size={14} /></IconButton></div></div>)}{!shown.length && <div className="history-empty"><div className="empty-math-icon"><History size={20} /></div><b>{history.length ? "No results in this category" : "No calculations yet"}</b><p>Saved solutions, graphs, and calculations will appear here.</p></div>}</div>
  </div>;
}

function VideoMaterials() {
  const sourceUrl = "https://irc.proacademy.uz/ru/video-materials/21";
  const [reloadKey, setReloadKey] = useState(0);

  return <div className="page-wrap video-materials-page">
    <SectionHeading eyebrow="SIMULAB / LEARNING" title="Video Materials" description="Protected external learning resource. The embedded page cannot access this workspace." action={
      <a className="button button-soft" href={sourceUrl} target="_blank" rel="noopener noreferrer"><ArrowUpRight size={14} />Открыть на новом сайте</a>
    } />
    <section className="panel video-materials-viewer" aria-label="ProAcademy video materials">
      <header className="video-materials-header">
        <div><span className="eyebrow-label">EXTERNAL RESOURCE</span><h2>ProAcademy · Материал 21</h2></div>
        <button className="button button-quiet" type="button" onClick={() => setReloadKey((key) => key + 1)}><RotateCcw size={14} />Reload</button>
      </header>
      <iframe
        key={reloadKey}
        className="video-materials-frame"
        src={sourceUrl}
        title="ProAcademy video materials"
        sandbox="allow-scripts allow-forms allow-presentation"
        referrerPolicy="strict-origin-when-cross-origin"
        loading="eager"
        allow="autoplay; fullscreen"
      />
    </section>
  </div>;
}

function ResearchHub({ projects, history, onOpenView, onCreateProject, onOpenProject, onOpenHistory, onNotify }: {
  projects: Project[]; history: HistoryItem[]; onOpenView: (view: AppView) => void;
  onCreateProject: () => void; onOpenProject: (id: string) => void; onOpenHistory: (item: HistoryItem) => void;
  onNotify: (message: string, type?: Notice["type"]) => void;
}) {
  const recentProjects = [...projects].sort((left, right) => right.updated - left.updated).slice(0, 4);
  const recentHistory = history.slice(0, 5);
  const stats = [
    { label: "RESEARCH PROJECTS", value: projects.length, icon: Layers3 },
    { label: "SAVED EXPERIMENTS", value: history.length, icon: History },
    { label: "PYTHON RUNS", value: history.filter((item) => item.type === "Python").length, icon: FunctionSquare },
  ];
  const exportResearchData = () => {
    try {
      const data = JSON.stringify({ format: "simulab-research-v1", exportedAt: new Date().toISOString(), projects, experiments: history }, null, 2);
      const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "simulab-research.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotify("Research data exported as JSON.");
    } catch (error) {
      onNotify(`Could not export research data: ${error instanceof Error ? error.message : String(error)}`, "error");
    }
  };

  return <div className="page-wrap research-hub-page">
    <LabHero kind="books" eyebrow="SIMULAB / RESEARCH" title="Research" accent="Hub" description="Continue investigations, revisit saved experiments, and organize notes in your local workspace." footnote="YOUR PRIVATE RESEARCH ARCHIVE" actions={<><button className="button button-hero-quiet" onClick={exportResearchData}><Download size={14} />Export JSON</button><button className="button button-hero-quiet" onClick={() => onOpenView("Projects")}><Layers3 size={14} />Browse projects</button><button className="button button-primary" onClick={onCreateProject}><Plus size={14} />New project</button></>} />
    <div className="research-hub-stats">{stats.map(({ label, value, icon: Icon }, index) => <motion.div key={label} className="panel research-hub-stat" initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.045, duration: 0.38 }}><div><span>{label}</span><Icon size={15} /></div><strong>{value.toLocaleString()}</strong></motion.div>)}</div>
    <div className="research-hub-columns">
      <section className="panel research-hub-panel">
        <div className="panel-heading"><div><span className="eyebrow-label">ACTIVE WORKSPACES</span><h3>Recent projects</h3></div><button className="panel-link" onClick={() => onOpenView("Projects")}>All projects <MoveRight size={13} /></button></div>
        <div className="research-hub-list">
          {recentProjects.map((project, index) => <motion.button key={project.id} className="research-project-row" onClick={() => onOpenProject(project.id)} initial={{ opacity: 0, x: -5 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.035 }}>
            <span className="research-project-mark"><Pi size={15} /></span><span className="research-project-copy"><b>{project.name}</b><small>{project.category} · {project.calculations?.length || 0} saved results</small><span>{project.notes?.trim() || project.description || "Add research notes to this project."}</span></span><MoveRight size={14} />
          </motion.button>)}
          {!recentProjects.length && <div className="research-hub-empty"><span className="empty-math-icon"><Layers3 size={18} /></span><b>No research projects yet</b><span>Create a workspace to keep notes and calculations together.</span><button className="button button-soft" onClick={onCreateProject}><Plus size={13} />Create project</button></div>}
        </div>
      </section>
      <section className="panel research-hub-panel">
        <div className="panel-heading"><div><span className="eyebrow-label">LOCAL EXPERIMENT HISTORY</span><h3>Recent activity</h3></div><button className="panel-link" onClick={() => onOpenView("Recent Calculations")}>Archive <MoveRight size={13} /></button></div>
        <div className="research-activity-list">
          {recentHistory.map((item) => <button key={item.id} className="research-activity-row" onClick={() => onOpenHistory(item)}><span className="research-activity-mark"><History size={13} /></span><span><b>{item.type}</b><small>{item.expression.replace(/\s+/g, " ").slice(0, 88)}</small></span><code>{item.result.replace(/\s+/g, " ").slice(0, 34)}</code></button>)}
          {!recentHistory.length && <div className="research-hub-empty"><span className="empty-math-icon"><History size={18} /></span><b>No experiments recorded</b><span>Saved calculations and Code Lab runs will appear here.</span><button className="button button-soft" onClick={() => onOpenView("Science Lab")}><Atom size={13} />Explore Science Lab</button></div>}
        </div>
      </section>
    </div>
    <section className="research-shortcuts"><span className="eyebrow-label">CONTINUE EXPLORING</span><div><button onClick={() => onOpenView("Science Lab")}><Atom size={14} /><span><b>Science Lab</b><small>Search and solve scientific formulas</small></span><MoveRight size={13} /></button><button onClick={() => onOpenView("Code Lab")}><FunctionSquare size={14} /><span><b>Code Lab</b><small>HTML, CSS, JavaScript, and Python</small></span><MoveRight size={13} /></button><button onClick={() => onOpenView("Recent Calculations")}><History size={14} /><span><b>Experiment archive</b><small>Review and reopen calculations</small></span><MoveRight size={13} /></button></div></section>
  </div>;
}

function ProjectsPage({ projects, activeId, onOpen, onCreate, onDuplicate, onDelete, onUpdate, onNotify }: {
  projects: Project[]; activeId: string | null; onOpen: (id: string) => void; onCreate: () => void;
  onDuplicate: (id: string) => void; onDelete: (id: string) => void; onUpdate: (id: string, patch: Partial<Project>) => void;
  onNotify: (message: string, type?: Notice["type"]) => void;
}) {
  const [search, setSearch] = useState("");
  const filtered = projects.filter((project) => `${project.name} ${project.category} ${project.template}`.toLowerCase().includes(search.toLowerCase()));
  const active = projects.find((project) => project.id === activeId);
  return <div className="page-wrap"><SectionHeading eyebrow="WORKSPACE / PROJECTS" title="Math Projects" description="Create independent investigations with saved graph state, notes, and reusable mathematical tools." action={<button className="button button-primary" onClick={onCreate}><Plus size={15} />New project</button>} />
    <div className="project-toolbar panel"><div className="formula-search"><Search size={14} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a project..." /></div><div className="project-count"><span>{projects.length}</span> projects saved locally</div></div>
    {filtered.length ? <div className="project-list">{filtered.map((project, index) => <motion.article className={`panel project-row ${activeId === project.id ? "project-selected" : ""}`} key={project.id} initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.035 }}><div className="project-symbol"><Pi size={20} /></div><div className="project-summary"><span className="eyebrow-label">{project.category} / {project.template}</span><h3>{project.name}</h3><p>{project.description || "No description added."}</p><div className="project-meta"><span><Clock3 size={12} />Updated {new Intl.DateTimeFormat("en", { month: "short", day: "2-digit" }).format(project.updated)}</span><span><LineChart size={12} />{project.functions.length} graph functions</span><span><Sigma size={12} />{project.calculations?.length || 0} saved results</span></div></div><div className="project-actions"><button className="button button-soft" onClick={() => { onOpen(project.id); onNotify(`Opened ${project.name}.`); }}><MoveRight size={14} />Open</button><IconButton title="Duplicate project" onClick={() => onDuplicate(project.id)}><Copy size={14} /></IconButton><IconButton title="Delete project" onClick={() => onDelete(project.id)}><Trash2 size={14} /></IconButton></div></motion.article>)}</div> : <div className="panel project-empty"><div className="empty-math-icon"><FilePlus2 size={20} /></div><h3>{projects.length ? "No matching projects" : "Your workspace is ready"}</h3><p>{projects.length ? "Try a different project name or category." : "Create a project to preserve graphs, mathematical notes, and workspace settings."}</p>{!projects.length && <button className="button button-primary" onClick={onCreate}><Plus size={15} />Create first project</button>}</div>}
    {active && <div className="panel project-notes"><div className="panel-heading"><div><span className="eyebrow-label">ACTIVE WORKSPACE / AUTOSAVED</span><h3>Research notes <span className="count-mark">{active.name}</span></h3></div><Save size={15} className="success-icon" /></div><textarea value={active.notes} onChange={(event) => onUpdate(active.id, { notes: event.target.value })} placeholder="Capture assumptions, definitions, and results for this project..." /><div><span>Autosaved locally as you type.</span><button className="button button-quiet" onClick={() => onUpdate(active.id, { updated: Date.now() })}><Check size={13} />Save note</button></div>{active.calculations?.length ? <div className="project-calculation-list"><span className="eyebrow-label">SAVED CALCULATIONS</span>{active.calculations.slice(0, 4).map((item) => <div key={item.id}><code>{item.expression}</code><b>{item.result}</b></div>)}</div> : <div className="project-calculation-empty"><span className="eyebrow-label">SAVED CALCULATIONS</span><span>New results are attached to the active project automatically.</span></div>}</div>}
  </div>;
}

function MathOverview({ metrics, history, projects, bookmarks, activeSeconds }: { metrics: Metrics; history: HistoryItem[]; projects: Project[]; bookmarks: string[]; activeSeconds: number }) {
  const minutes = Math.floor(activeSeconds / 60);
  const stats = [
    { label: "PROBLEMS SOLVED", value: metrics.solved, icon: FunctionSquare, detail: "equation / system / inequality" },
    { label: "FUNCTIONS EXPLORED", value: metrics.explored, icon: Activity, detail: "function analyses" },
    { label: "GRAPHS CREATED", value: metrics.graphs, icon: LineChart, detail: "saved graph snapshots" },
    { label: "CALCULATIONS", value: metrics.calculations, icon: Sigma, detail: "mathematical operations" },
  ];
  const byType = ["Equation", "Function", "Graph", "Calculus", "Matrix"].map((type) => ({ type, count: history.filter((item) => item.type === type).length }));
  const peak = Math.max(1, ...byType.map((item) => item.count));
  return <div className="page-wrap"><SectionHeading eyebrow="SIMULAB / USAGE & ACTIVITY" title="Math Overview" description="A compact view of your mathematical work across this browser workspace." action={<span className="math-tag"><Activity size={13} />SESSION ACTIVE</span>} />
    <div className="overview-stat-grid">{stats.map((item) => { const Icon = item.icon; return <div className="panel overview-stat" key={item.label}><div className="overview-stat-top"><span>{item.label}</span><Icon size={16} /></div><strong>{item.value.toLocaleString()}</strong><small>{item.detail}</small><div className="stat-accent" style={{ width: `${Math.min(100, 25 + item.value * 7)}%` }} /></div>; })}</div>
    <div className="analytics-layout"><div className="panel activity-chart"><div className="panel-heading"><div><span className="eyebrow-label">WORK DISTRIBUTION</span><h3>Recent mathematical activity</h3></div><span className="formula-count">LOCAL HISTORY</span></div><div className="activity-bars">{byType.map((item, index) => <div className="activity-bar-row" key={item.type}><span>{item.type}</span><div><i style={{ width: `${Math.max(5, item.count / peak * 100)}%`, background: ["#d94e5b", "#79a9c3", "#d2a166", "#a48bc9", "#83a98e"][index] }} /></div><b>{item.count}</b></div>)}</div><div className="activity-chart-footer"><span>Saved formulas <b>{bookmarks.length}</b></span><span>Projects <b>{projects.length}</b></span><span>Session <b>{minutes ? `${minutes} min` : "< 1 min"}</b></span></div></div>
      <div className="analytics-side"><div className="panel time-spent"><div className="panel-heading"><div><span className="eyebrow-label">TIME IN MATH LAB</span><h3>Workspace time</h3></div><Clock3 size={16} className="muted-icon" /></div><div className="time-value">{minutes}<small>min</small></div><p>Time accrued in this browser session. Activity is stored locally and is not sent to a server.</p></div><div className="panel saved-projects-summary"><div className="panel-heading"><div><span className="eyebrow-label">PROJECT WORKSPACES</span><h3>Saved projects</h3></div><Layers3 size={15} className="muted-icon" /></div>{projects.slice(0, 3).map((project) => <div className="tiny-project-row" key={project.id}><span><Pi size={14} /></span><b>{project.name}</b><small>{project.category}</small></div>)}{!projects.length && <p className="muted-copy">Create a project to start a saved investigation.</p>}</div></div>
    </div>
  </div>;
}

function MiniCalculator({ onRecord, onNotify }: { onRecord: (type: string, expression: string, result: string) => void; onNotify: (message: string, type?: Notice["type"]) => void }) {
  const [display, setDisplay] = useState("0");
  const [expression, setExpression] = useState("");
  const [justEvaluated, setJustEvaluated] = useState(false);
  const press = (key: string) => {
    if (key === "AC") { setDisplay("0"); setExpression(""); setJustEvaluated(false); return; }
    if (key === "⌫") { setDisplay((value) => value.length > 1 ? value.slice(0, -1) : "0"); return; }
    if (key === "=") {
      try {
        const result = safeEvaluate(display);
        if (!Number.isFinite(result)) throw new Error("The result is not a finite real number.");
        setExpression(display); setDisplay(formatNumber(result, 10)); setJustEvaluated(true);
        onRecord("Calculator", display, formatNumber(result, 10));
      } catch (error) { onNotify(error instanceof Error ? error.message : "Invalid expression.", "error"); }
      return;
    }
    const next = key === "×" ? "*" : key === "÷" ? "/" : key;
    setDisplay((value) => justEvaluated && /[0-9.]/.test(next) ? next : value === "0" && /[0-9.]/.test(next) ? next : value + next);
    setJustEvaluated(false);
  };
  const buttons = ["AC", "⌫", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "-", "1", "2", "3", "+", "±", "0", ".", "="];
  const onKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (/^[0-9.]$/.test(event.key)) press(event.key);
    else if (["+", "-", "*", "/", "(", ")"].includes(event.key)) press(event.key === "*" ? "×" : event.key === "/" ? "÷" : event.key);
    else if (event.key === "Enter") press("=");
    else if (event.key === "Backspace") press("⌫");
  };
  return <div className="panel mini-calculator" onKeyDown={onKey} tabIndex={0}><div className="panel-heading"><div><span className="eyebrow-label">SCALAR WORKBENCH</span><h3>Calculator</h3></div><Calculator size={16} className="muted-icon" /></div><div className="calc-display"><span>{expression || "REAL EXPRESSION"}</span><strong>{display}</strong></div><div className="calc-keypad">{buttons.map((key, index) => <button key={`${key}-${index}`} className={`${key === "=" ? "calc-equals" : ["÷", "×", "-", "+", "%"].includes(key) ? "calc-operator" : ["AC", "⌫"].includes(key) ? "calc-soft-key" : ""}`} onClick={() => key === "±" ? setDisplay((value) => value.startsWith("-") ? value.slice(1) : `-${value}`) : press(key)}>{key}</button>)}</div><div className="calculator-footnote"><span>Uses the Math Lab expression engine</span><span><kbd>Enter</kbd> calculate</span></div></div>;
}

function DashboardMenu({ onOpenView }: { onOpenView: (view: AppView) => void }) {
  const modules: { name: string; description: string; icon: LucideIcon; view: AppView }[] = [
    { name: "Calculator", description: "Быстрые и точные вычисления", icon: Calculator, view: "Quick Tools" },
    { name: "Math Lab", description: "Алгебра, функции и графики", icon: Pi, view: "Overview" },
    { name: "Physics Lab", description: "Физические модели и симуляции", icon: Atom, view: "Physics Lab" },
    { name: "Code Lab", description: "HTML, CSS, JavaScript, and Python", icon: FunctionSquare, view: "Code Lab" },
    { name: "Graph Studio", description: "Построение и анализ графиков", icon: LineChart, view: "Graph Studio" },
    { name: "Projects", description: "Сохранённые исследования и заметки", icon: Layers3, view: "Projects" },
    { name: "SIMULAB Data", description: "Импортируй и исследуй данные", icon: Database, view: "SIMULAB Data" },
    { name: "Engineering Lab", description: "Электроника, схемы и робототехника", icon: Ruler, view: "Engineering Lab" },
    { name: "Science Lab", description: "Научные формулы и расчёты", icon: Activity, view: "Science Lab" },
    { name: "Research Hub", description: "Проекты, заметки и эксперименты", icon: Focus, view: "Research Hub" },
  ];
  const scrollToModules = () => document.getElementById("home-labs")?.scrollIntoView({ behavior: "smooth", block: "start" });
  return <div className="dashboard-page home-dashboard-page">
    <section className="hero-panel home-hero-panel">
      <div className="hero-copy">
        <div className="hero-kicker"><span className="hero-kicker-dot" />SIMULAB</div>
        <h1>Научная <span>платформа</span></h1>
        <p>Исследуй, рассчитывай и открывай новые возможности в мире науки.</p>
        <div className="hero-actions">
          <button className="button button-primary" onClick={() => onOpenView("Overview")}><Play size={14} fill="currentColor" />Начать работу</button>
          <button className="home-hero-arrow" onClick={scrollToModules} aria-label="Перейти к лабораториям" title="К лабораториям"><MoveRight size={17} /></button>
        </div>
      </div>
      <div className="hero-art home-hero-art" aria-label="Интерактивная 3D-модель мозга">
        <BrainExplorer />
      </div>
    </section>
    <section className="workspace-section home-labs-section" id="home-labs">
      <div className="section-topline workspace-titleline home-labs-heading"><div><span className="eyebrow-label">SIMULAB / WORKSPACES</span><h2><i />Лаборатории</h2></div><button className="text-button" onClick={scrollToModules}>Все лаборатории <MoveRight size={14} /></button></div>
      <div className="home-labs-grid">{modules.map((module) => {
        const Icon = module.icon;
        return <button
          key={module.name}
          className={`home-lab-card ${module.name === "SIMULAB Data" ? "home-lab-card-wide" : ""}`}
          onClick={() => onOpenView(module.view)}
          onPointerMove={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            event.currentTarget.style.setProperty("--mx", `${event.clientX - bounds.left}px`);
            event.currentTarget.style.setProperty("--my", `${event.clientY - bounds.top}px`);
          }}
          aria-label={`${module.name}: ${module.description}`}
        >
          <span className="home-lab-icon"><Icon size={23} strokeWidth={1.7} /></span>
          <span className="home-lab-copy"><b>{module.name}</b><small>{module.description}</small></span>
          <span className="home-lab-arrow"><MoveRight size={15} /></span>
        </button>;
      })}</div>
    </section>
    <div className="home-assistant-strip"><span className="home-assistant-icon"><Atom size={18} /></span><p><b>SIMULAB</b> — твой помощник в мире науки и технологий</p><span className="home-assistant-lines" aria-hidden="true"><i /><i /><i /><i /><i /></span></div>
  </div>;
}

function Overview({ functions, history, projects, onOpenView, onRecord, onNotify }: {
  functions: GraphFunction[]; history: HistoryItem[];
  projects: Project[]; onOpenView: (view: AppView) => void; onRecord: (type: string, expression: string, result: string) => void;
  onNotify: (message: string, type?: Notice["type"]) => void;
}) {
  const recent = history.slice(0, 3);
  return <div className="dashboard-page">
    <section className="hero-panel math-lab-hero">
      <div className="hero-copy"><div className="hero-kicker"><span className="hero-kicker-dot" />SIMULAB <span>/</span> MATHEMATICS</div><h1>Math <span>Lab</span></h1><p>Explore the world of mathematics with powerful tools and interactive features.</p><div className="hero-actions"><button className="button button-primary" onClick={() => onOpenView("Equation Solver")}>Start solving <MoveRight size={15} /></button><button className="button button-hero-quiet" onClick={() => onOpenView("Graph Studio")}><LineChart size={15} />Explore tools</button></div><div className="hero-shortcut"><span className="pulse-dot" />YOUR PRIVATE MATHEMATICAL WORKSPACE</div></div>
      <div className="hero-art" aria-label="Interactive mathematical pi visualization"><iframe className="math-pi-frame" src="/math-pi.html?embed=1" title="Interactive red pi visualization" /></div>
    </section>
    <section className="tool-launch-section"><div className="section-topline"><div><span className="eyebrow-label">WORKBENCH / SHORTCUTS</span><h2>Quick access</h2></div><button className="text-button" onClick={() => onOpenView("Quick Tools")}>All math tools <MoveRight size={14} /></button></div><div className="quick-tool-grid">{QUICK_TOOLS.map((tool, index) => <ToolCard key={tool.title} tool={tool} index={index} onClick={() => onOpenView(tool.title)} />)}</div></section>
    <section className="workspace-section"><div className="section-topline workspace-titleline"><div><span className="eyebrow-label">ACTIVE WORKSPACE</span><h2>Mathematical workbench</h2></div><button className="text-button" onClick={() => onOpenView("Graph Studio")}>Open Graph Studio <MoveRight size={14} /></button></div>
      <div className="dashboard-workbench-grid"><div className="panel dashboard-graph-panel"><div className="panel-heading"><div><span className="eyebrow-label">GRAPH STUDIO</span><h3>Interactive function plot</h3></div><button className="panel-link" onClick={() => onOpenView("Graph Studio")}>Open <ArrowUpRight size={13} /></button></div><GraphPlot functions={functions} height={244} showRoots /></div><MiniCalculator onRecord={onRecord} onNotify={onNotify} /><div className="panel dashboard-quick-panel"><div className="panel-heading"><div><span className="eyebrow-label">QUICK TOOLS</span><h3>Jump to a calculation</h3></div><Ellipsis size={15} className="muted-icon" /></div><div className="quick-action-list">{[{ name: "Equation Solver", subtitle: "Linear, quadratic & systems", icon: FunctionSquare }, { name: "Derivative Calculator", subtitle: "Symbolic differentiation", icon: Activity }, { name: "Integral Calculator", subtitle: "Definite & indefinite", icon: Sigma }, { name: "Matrix Calculator", subtitle: "Operations & elimination", icon: Grid2X2 }].map((item) => { const Icon = item.icon; const view = item.name === "Derivative Calculator" || item.name === "Integral Calculator" ? "Calculus Lab" : item.name as AppView; return <button key={item.name} onClick={() => onOpenView(view)}><span><Icon size={15} /></span><span><b>{item.name}</b><small>{item.subtitle}</small></span><ChevronRight size={14} /></button>; })}</div></div></div>
    </section>
    <section className="dashboard-lower-grid"><div className="panel overview-recent"><div className="panel-heading"><div><span className="eyebrow-label">LOCAL HISTORY</span><h3>Recent calculations</h3></div><button className="panel-link" onClick={() => onOpenView("Recent Calculations")}>View all <MoveRight size={13} /></button></div>{recent.map((item) => <div className="overview-recent-row" key={item.id}><span className="history-type-mark"><Sigma size={13} /></span><span><b>{item.expression}</b><small>{item.result}</small></span><small>{new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit" }).format(new Date(item.timestamp))}</small></div>)}{!recent.length && <p className="muted-copy dashboard-empty-note">Your solved problems and calculations appear here.</p>}</div><div className="panel overview-projects"><div className="panel-heading"><div><span className="eyebrow-label">PROJECT WORKSPACES</span><h3>Continue research</h3></div><button className="panel-link" onClick={() => onOpenView("Projects")}>All projects <MoveRight size={13} /></button></div>{projects.slice(0, 2).map((project) => <div className="project-mini-row" key={project.id}><span><Pi size={16} /></span><div><b>{project.name}</b><small>{project.template} · {project.category}</small></div><ChevronRight size={13} /></div>)}{!projects.length && <p className="muted-copy dashboard-empty-note">Create a project to organize a mathematical investigation.</p>}</div></section>
  </div>;
}

function CreateProjectModal({ onClose, onCreate }: { onClose: () => void; onCreate: (project: Omit<Project, "id" | "created" | "updated" | "functions" | "notes">) => void }) {
  const [name, setName] = useState("Function investigation");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Algebra");
  const [template, setTemplate] = useState("Function Analysis");
  const [selectedTools, setSelectedTools] = useState<string[]>(["Graph Studio", "Function Explorer"]);
  const templates: { name: string; description: string; category: string; tools: string[] }[] = [
    { name: "Function Analysis", description: "Plot and compare function behavior.", category: "Functions", tools: ["Graph Studio", "Function Explorer"] },
    { name: "Algebra Research", description: "Solve polynomial equations and preserve derivations.", category: "Algebra", tools: ["Equation Solver", "Quick Tools"] },
    { name: "Geometry Investigation", description: "Construct a figure and examine its measurements.", category: "Geometry", tools: ["Geometry Lab", "Formula Library"] },
    { name: "Calculus Project", description: "Explore derivatives, integrals, limits, and series.", category: "Calculus", tools: ["Calculus Lab", "Graph Studio"] },
    { name: "Matrix Research", description: "Save matrix calculations and linear algebra notes.", category: "Linear Algebra", tools: ["Matrix Calculator", "Quick Tools"] },
    { name: "Custom Workspace", description: "A flexible project with no preset assumptions.", category: "Custom", tools: [] },
  ];
  const chooseTemplate = (next: string) => { const item = templates.find((candidate) => candidate.name === next); if (!item) return; setTemplate(next); setCategory(item.category); setSelectedTools(item.tools); };
  const submit = (event: FormEvent) => { event.preventDefault(); if (!name.trim()) return; onCreate({ name: name.trim(), description: description.trim(), category, template, selectedTools }); };
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><motion.div className="modal-card create-project-modal" initial={{ opacity: 0, y: 12, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }} role="dialog" aria-modal="true" aria-labelledby="create-project-title"><div className="modal-heading"><div className="modal-icon"><FilePlus2 size={19} /></div><div><span className="eyebrow-label">SIMULAB / WORKSPACE</span><h2 id="create-project-title">Create project</h2></div><IconButton title="Close" onClick={onClose}><X size={17} /></IconButton></div><p className="modal-intro">Start a private mathematical investigation. Graph state and notes are stored in this browser.</p><form onSubmit={submit}><label className="field-label">PROJECT NAME<input className="text-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={54} required /></label><label className="field-label">DESCRIPTION<textarea className="text-input" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={180} rows={2} placeholder="What question are you exploring?" /></label><div className="modal-fields-row"><label className="field-label">CATEGORY<select className="select-control" value={category} onChange={(event) => setCategory(event.target.value)}>{["Algebra", "Functions", "Geometry", "Calculus", "Linear Algebra", "Trigonometry", "Custom"].map((item) => <option key={item}>{item}</option>)}</select></label><label className="field-label">TEMPLATE<select className="select-control" value={template} onChange={(event) => chooseTemplate(event.target.value)}>{templates.map((item) => <option key={item.name}>{item.name}</option>)}</select></label></div><div className="template-preview"><span className="eyebrow-label">TEMPLATE INTENT</span><p>{templates.find((item) => item.name === template)?.description}</p></div><fieldset className="tool-checkboxes"><legend>SELECTED TOOLS</legend><div>{["Graph Studio", "Equation Solver", "Function Explorer", "Calculus Lab", "Matrix Calculator", "Geometry Lab"].map((item) => <label key={item}><input type="checkbox" checked={selectedTools.includes(item)} onChange={(event) => setSelectedTools((current) => event.target.checked ? [...current, item] : current.filter((tool) => tool !== item))} /><span>{item}</span></label>)}</div></fieldset><div className="modal-actions"><button className="button button-quiet" type="button" onClick={onClose}>Cancel</button><button className="button button-primary" type="submit"><Plus size={15} />Create project</button></div></form></motion.div></div>;
}

function App() {
  const [activeView, setActiveView] = useState<AppView>("Dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => readStorage("simulab-math-sidebar-v2", false));
  const [mathToolsExpanded, setMathToolsExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [history, setHistory] = usePersistentState<HistoryItem[]>(STORAGE.history, []);
  const [projects, setProjects] = usePersistentState<Project[]>(STORAGE.projects, []);
  const [bookmarks, setBookmarks] = usePersistentState<string[]>(STORAGE.bookmarks, []);
  const [metrics, setMetrics] = usePersistentState<Metrics>(STORAGE.metrics, { solved: 0, explored: 0, graphs: 0, calculations: 0, activeSeconds: 0 });
  const [functions, setFunctions] = usePersistentState<GraphFunction[]>(STORAGE.graph, [
    { id: "base-sin", expression: "sin(x)", color: "#d94e5b", visible: true },
    { id: "base-parabola", expression: "0.12*x^2 - 1.8", color: "#78a8c1", visible: false },
  ]);
  const [activeProjectId, setActiveProjectId] = usePersistentState<string | null>("simulab-math-active-project-v1", null);
  const [restoreItem, setRestoreItem] = useState<HistoryItem | null>(null);
  const [globalQuery, setGlobalQuery] = useState("");
  const [dropdown, setDropdown] = useState<"workspace" | "notifications" | "profile" | null>(null);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [showClearHistory, setShowClearHistory] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  const sessionTick = useRef(Date.now());
  const activeProject = projects.find((project) => project.id === activeProjectId) || null;

  const notify = (message: string, type: Notice["type"] = "success") => {
    const notice = { id: makeId(), message, type };
    setNotices((current) => [...current.slice(-2), notice]);
    window.setTimeout(() => setNotices((current) => current.filter((item) => item.id !== notice.id)), 3400);
  };
  const record = (type: string, expression: string, result: string) => {
    const item: HistoryItem = { id: makeId(), expression, result, type, timestamp: Date.now() };
    setHistory((current) => [item, ...current].slice(0, 100));
    if (activeProjectId) setProjects((current) => current.map((project) => project.id === activeProjectId ? { ...project, calculations: [item, ...(project.calculations || [])].slice(0, 40), updated: Date.now() } : project));
    setMetrics((current) => ({
      ...current,
      calculations: current.calculations + 1,
      solved: current.solved + (["Equation", "System", "Inequality"].includes(type) ? 1 : 0),
      explored: current.explored + (type === "Function" ? 1 : 0),
      graphs: current.graphs + (type === "Graph" ? 1 : 0),
    }));
  };
  const copy = (value: string) => { copyText(value).then(() => notify("Copied to clipboard.")).catch(() => notify("Clipboard access is unavailable in this browser.", "error")); };
  const navigate = (view: AppView) => { if (["Function Explorer", "Calculus Lab", "Matrix Calculator", "Geometry Lab", "Trigonometry Lab", "Concept Library", "Formula Library", "Unit Converter", "Projects"].includes(view)) setMathToolsExpanded(true); setActiveView(view); setDropdown(null); setGlobalQuery(""); setMobileOpen(false); };

  useEffect(() => {
    writeStorage("simulab-math-sidebar-v2", sidebarCollapsed);
  }, [sidebarCollapsed]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      const elapsed = Math.floor((now - sessionTick.current) / 1000);
      if (elapsed > 0) { setMetrics((current) => ({ ...current, activeSeconds: current.activeSeconds + elapsed })); sessionTick.current = now; }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [setMetrics]);

  useEffect(() => {
    if (!activeProjectId) return;
    setProjects((current) => current.map((project) => project.id === activeProjectId
      ? { ...project, functions, updated: Date.now() }
      : project));
  }, [functions, activeProjectId, setProjects]);

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); searchRef.current?.focus(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); saveWorkspace(); }
      if (event.key === "Escape") { setDropdown(null); setGlobalQuery(""); setMobileOpen(false); setShowProjectModal(false); setShowHelp(false); setPendingDelete(null); setShowClearHistory(false); }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  });

  const openProjectModal = () => { setDropdown(null); setShowProjectModal(true); };
  const createProject = (details: Omit<Project, "id" | "created" | "updated" | "functions" | "notes">) => {
    const now = Date.now();
    const project: Project = { ...details, id: makeId(), created: now, updated: now, functions: functions.map((item) => ({ ...item })), notes: "", calculations: [] };
    setProjects((current) => [project, ...current]); setActiveProjectId(project.id); setShowProjectModal(false); notify(`${project.name} created and autosaved.`);
  };
  const saveWorkspace = () => {
    if (!activeProjectId) { setShowProjectModal(true); return; }
    setProjects((current) => current.map((project) => project.id === activeProjectId ? { ...project, functions: functions.map((item) => ({ ...item })), updated: Date.now() } : project));
    notify("Project saved locally.");
  };
  const duplicateProject = (id: string) => {
    const source = projects.find((project) => project.id === id);
    if (!source) return;
    const now = Date.now();
    const copyProject = { ...source, id: makeId(), name: `${source.name} copy`, created: now, updated: now, functions: source.functions.map((item) => ({ ...item })), notes: source.notes, calculations: [...(source.calculations || [])], selectedTools: [...(source.selectedTools || [])] };
    setProjects((current) => [copyProject, ...current]); notify("Project duplicated.");
  };
  const openProject = (id: string) => {
    const project = projects.find((item) => item.id === id);
    if (!project) return;
    setActiveProjectId(project.id); setFunctions(project.functions?.length ? project.functions.map((item) => ({ ...item })) : []); navigate("Graph Studio");
  };
  const deleteProject = () => {
    if (!pendingDelete) return;
    setProjects((current) => current.filter((project) => project.id !== pendingDelete));
    if (pendingDelete === activeProjectId) setActiveProjectId(null);
    setPendingDelete(null); notify("Project deleted.");
  };
  const openHistoryItem = (item: HistoryItem) => {
    setRestoreItem({ ...item });
    if (item.type === "Graph") {
      let restored: GraphFunction[] | null = null;
      try { const parsed = JSON.parse(item.expression); if (Array.isArray(parsed)) restored = parsed; } catch { /* Older graph history uses a comma-separated expression label. */ }
      if (restored) setFunctions(restored);
      else {
        const parts: string[] = []; let depth = 0; let current = "";
        for (const character of item.expression) { if (character === "(") depth++; if (character === ")") depth--; if (character === "," && depth === 0) { parts.push(current.trim()); current = ""; } else current += character; }
        if (current.trim()) parts.push(current.trim());
        setFunctions(parts.map((expression, index) => ({ id: makeId(), expression, color: ["#d94e5b", "#78a8c1", "#d5a266", "#a48bc9"][index % 4], visible: true })));
      }
      navigate("Graph Studio"); return;
    }
    if (["Equation", "System", "Inequality"].includes(item.type)) navigate("Equation Solver");
    else if (item.type === "Function") navigate("Function Explorer");
    else if (item.type === "Calculus") navigate("Calculus Lab");
    else if (["Quick tool", "Calculator"].includes(item.type)) navigate("Quick Tools");
    else if (item.type === "Matrix") navigate("Matrix Calculator");
    else if (item.type === "Trigonometry") navigate("Trigonometry Lab");
    else if (item.type === "Python") navigate("Code Lab");
    else if (item.type === "Scientific formula") {
      const formula = SCIENCE_FORMULAS.find((candidate) => candidate.id === item.expression.split("|")[0]);
      navigate(formula?.domain === "Physics" ? "Physics Lab" : formula?.domain === "Engineering" ? "Engineering Lab" : "Scientific Formula Lab");
    }
    else navigate("Recent Calculations");
  };

  const openResearchProject = (id: string) => {
    if (!projects.some((project) => project.id === id)) return;
    setActiveProjectId(id);
    navigate("Projects");
  };

  const allViews: AppView[] = ["Dashboard", "Overview", "Graph Studio", "Equation Solver", "Function Explorer", "Calculus Lab", "Matrix Calculator", "Geometry Lab", "Trigonometry Lab", "Quick Tools", "Concept Library", "Formula Library", "Recent Calculations", "Projects", "Math Overview", "Physics Lab", "Engineering Lab", "Scientific Formula Lab", "Unit Converter", "Code Lab", "Science Lab", "Research Hub", "Video Materials", "SIMULAB Data"];
  const searchResults = globalQuery.trim() ? [
    ...allViews.map((view) => ({ label: view === "Overview" ? "Math Lab" : view === "Code Lab" ? "Code Lab" : view, detail: view === "Code Lab" ? "HTML, CSS, JavaScript, and Python" : view === "Science Lab" ? "Scientific formulas across disciplines" : view === "Research Hub" ? "Organize projects, notes, and experiments" : view === "SIMULAB Data" ? "Explore Earth and analyze local datasets" : "Math Lab workspace", kind: "tool" as const, view })).filter((item) => item.label.toLowerCase().includes(globalQuery.toLowerCase())),
    ...FORMULAS.filter((formula) => `${formula.name} ${formula.subject} ${formula.expression}`.toLowerCase().includes(globalQuery.toLowerCase())).slice(0, 4).map((formula) => ({ label: formula.name, detail: `${formula.subject} formula`, kind: "formula" as const, view: "Formula Library" as AppView })),
    ...SCIENCE_FORMULAS.filter((formula) => `${formula.name} ${formula.domain} ${formula.display} ${formula.variables.map((item) => item.symbol).join(" ")}`.toLowerCase().includes(globalQuery.toLowerCase())).slice(0, 4).map((formula) => ({ label: formula.name, detail: `${formula.domain} · ${formula.category}`, kind: "formula" as const, view: formula.domain === "Physics" ? "Physics Lab" as AppView : formula.domain === "Engineering" ? "Engineering Lab" as AppView : "Scientific Formula Lab" as AppView })),
    ...history.filter((item) => `${item.expression} ${item.result} ${item.type}`.toLowerCase().includes(globalQuery.toLowerCase())).slice(0, 4).map((item) => ({ label: item.expression, detail: `${item.type} · ${item.result}`, kind: "history" as const, item })),
    ...projects.filter((project) => `${project.name} ${project.description} ${project.category}`.toLowerCase().includes(globalQuery.toLowerCase())).slice(0, 3).map((project) => ({ label: project.name, detail: `${project.category} project`, kind: "project" as const, project })),
  ].slice(0, 8) : [];

  const renderView = () => {
    switch (activeView) {
      case "Dashboard": return <DashboardMenu onOpenView={navigate} />;
      case "Overview": return <Overview functions={functions} history={history} projects={projects} onOpenView={navigate} onRecord={record} onNotify={notify} />;
      case "Graph Studio": return <GraphStudio functions={functions} setFunctions={setFunctions} onNotify={notify} onRecord={record} />;
      case "Equation Solver": return <EquationSolver history={history} onRecord={record} onCopy={copy} restoreItem={restoreItem} />;
      case "Function Explorer": return <FunctionExplorer onRecord={record} onNotify={notify} restoreItem={restoreItem} />;
      case "Calculus Lab": return <CalculusLab onRecord={record} onNotify={notify} restoreItem={restoreItem} history={history} />;
      case "Matrix Calculator": return <MatrixCalculator onRecord={record} onNotify={notify} />;
      case "Geometry Lab": return <GeometryLab />;
      case "Trigonometry Lab": return <TrigonometryLab onRecord={record} />;
      case "Quick Tools": return <QuickTools onRecord={record} onNotify={notify} restoreItem={restoreItem} />;
      case "Concept Library": return <ConceptLibrary onOpenTool={navigate} />;
      case "Formula Library": return <FormulaLibrary bookmarks={bookmarks} setBookmarks={setBookmarks} onNotify={notify} onRecord={record} onOpenFormulaLab={() => navigate("Scientific Formula Lab")} onOpenMathLab={() => navigate("Equation Solver")} />;
      case "Physics Lab": return <ScientificFormulaLab initialDomain="Physics" bookmarks={bookmarks} setBookmarks={setBookmarks} history={history} onRecord={record} onNotify={notify} onOpenUnitConverter={() => navigate("Unit Converter")} />;
      case "Engineering Lab": return <ScientificFormulaLab initialDomain="Engineering" bookmarks={bookmarks} setBookmarks={setBookmarks} history={history} onRecord={record} onNotify={notify} onOpenUnitConverter={() => navigate("Unit Converter")} />;
      case "Science Lab": return <ScientificFormulaLab initialDomain="All" bookmarks={bookmarks} setBookmarks={setBookmarks} history={history} onRecord={record} onNotify={notify} onOpenUnitConverter={() => navigate("Unit Converter")} />;
      case "Code Lab": return <CodeStudio onRecord={record} />;
      case "Scientific Formula Lab": return <ScientificFormulaLab initialDomain="All" bookmarks={bookmarks} setBookmarks={setBookmarks} history={history} onRecord={record} onNotify={notify} onOpenUnitConverter={() => navigate("Unit Converter")} />;
      case "Research Hub": return <ResearchHub projects={projects} history={history} onOpenView={navigate} onCreateProject={openProjectModal} onOpenProject={openResearchProject} onOpenHistory={openHistoryItem} onNotify={notify} />;
      case "Video Materials": return <VideoMaterials />;
      case "SIMULAB Data": return <DataLab />;
      case "Unit Converter": return <UnitConverter />;
      case "Recent Calculations": return <RecentCalculations history={history} setHistory={setHistory} onOpen={openHistoryItem} onNotify={notify} onAskClear={() => setShowClearHistory(true)} />;
      case "Projects": return <ProjectsPage projects={projects} activeId={activeProjectId} onOpen={openProject} onCreate={openProjectModal} onDuplicate={duplicateProject} onDelete={setPendingDelete} onUpdate={(id, patch) => setProjects((current) => current.map((project) => project.id === id ? { ...project, ...patch, updated: Date.now() } : project))} onNotify={notify} />;
      case "Math Overview": return <MathOverview metrics={metrics} history={history} projects={projects} bookmarks={bookmarks} activeSeconds={metrics.activeSeconds + Math.max(0, Math.floor((Date.now() - sessionTick.current) / 1000))} />;
    }
  };

  const searchSelect = (result: (typeof searchResults)[number]) => {
    if (result.kind === "history") openHistoryItem(result.item);
    else if (result.kind === "project") openProject(result.project.id);
    else navigate(result.view);
    setGlobalQuery("");
  };
  const visibleHistory = history.slice(0, 3);

  return <MotionConfig reducedMotion="user" transition={{ duration: 0.38, ease: "easeInOut" }}><div className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""} ${mobileOpen ? "mobile-nav-open" : ""}`}>
    <div className={`mobile-sidebar-scrim ${mobileOpen ? "is-visible" : ""}`} onClick={() => setMobileOpen(false)} />
    <aside className="sidebar">
      <div className="brand-row"><button className="brand-mark" onClick={() => navigate("Dashboard")} aria-label="SIMULAB main dashboard"><Pi size={30} strokeWidth={2.2} aria-hidden="true" /></button><span className="brand-wordmark">SIMULAB</span><button className="sidebar-toggle" title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setSidebarCollapsed((value) => !value)}>{sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}</button></div>
      <div className="sidebar-scroll"><div className="nav-section-caption">YOUR SPACE</div><nav className="primary-nav" aria-label="SIMULAB navigation">{NAV_ITEMS.map((item, index) => {
        const Icon = item.icon;
        const active = item.view === activeView || (item.label === "Math Lab" && activeView === "Overview");
        return <Fragment key={item.label}>{index === 8 && <div className="nav-divider"><span>MORE TOOLS</span></div>}<button className={`nav-item ${active ? "active" : ""} ${item.disabled ? "nav-disabled" : ""}`} aria-label={item.label} title={item.disabled ? `${item.label} is outside this Math Lab workspace` : item.label} onClick={() => item.view ? navigate(item.view) : notify(`${item.label} is outside this Math Lab-only workspace.`, "info")}><Icon size={16} strokeWidth={1.75} /><span>{item.label}</span></button></Fragment>;
      })}</nav>
      <div className="sidebar-divider" /><button className={`nav-item secondary-nav-item library-expand ${mathToolsExpanded ? "expanded" : ""}`} aria-label="Toggle math library" title="Toggle math library" aria-expanded={mathToolsExpanded} aria-controls="math-library-items" onClick={() => setMathToolsExpanded((expanded) => !expanded)}><BookOpen size={15} /><span>Math library</span><ChevronDown size={13} /></button>
      {mathToolsExpanded && <div className="math-library-items" id="math-library-items">{[{ label: "Function Explorer", icon: Activity, view: "Function Explorer" as AppView }, { label: "Calculus Lab", icon: Sigma, view: "Calculus Lab" as AppView }, { label: "Matrix Calculator", icon: Grid2X2, view: "Matrix Calculator" as AppView }, { label: "Geometry Lab", icon: Shapes, view: "Geometry Lab" as AppView }, { label: "Trigonometry Lab", icon: Radius, view: "Trigonometry Lab" as AppView }, { label: "Concepts", icon: BookOpen, view: "Concept Library" as AppView }, { label: "Formulas", icon: BookMarked, view: "Formula Library" as AppView }, { label: "Unit Converter", icon: ArrowDownUp, view: "Unit Converter" as AppView }, { label: "Projects", icon: Layers3, view: "Projects" as AppView }].map((item) => { const Icon = item.icon; return <button key={item.label} className={`nav-item secondary-nav-item ${activeView === item.view ? "active" : ""}`} title={item.label} aria-label={item.label} onClick={() => navigate(item.view)}><Icon size={15} /><span>{item.label}</span></button>; })}</div>}</div>
      <div className="sidebar-bottom"><div className="nav-section-caption sidebar-settings-caption">SETTINGS</div><div className="sidebar-utility-row"><button className="utility-button" title="Settings & keyboard shortcuts" onClick={() => setShowHelp(true)}><Settings size={15} /><span>Settings</span></button><button className="utility-button" title="Help Center" onClick={() => setShowHelp(true)}><CircleHelp size={15} /><span>Help Center</span></button><button className="utility-button notification-utility" title="Notifications" onClick={() => setDropdown(dropdown === "notifications" ? null : "notifications")}><Bell size={15} /><span>Notifications</span>{history.length > 0 && <i />}</button></div></div>
    </aside>

    <div className="workspace-shell">
      <header className="topbar"><button className="mobile-menu-button" title="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={18} /></button><div className="topbar-search-wrap"><div className="global-search"><Search size={15} /><input ref={searchRef} value={globalQuery} onChange={(event) => setGlobalQuery(event.target.value)} placeholder="Search labs, formulas, tools..." onKeyDown={(event) => { if (event.key === "Escape") setGlobalQuery(""); if (event.key === "Enter" && searchResults.length) searchSelect(searchResults[0]); }} /><kbd>⌘ K</kbd>{globalQuery && <button className="search-clear" onClick={() => setGlobalQuery("")}><X size={13} /></button>}</div>{globalQuery && <div className="global-search-results">{searchResults.length ? searchResults.map((item, index) => <button key={`${item.kind}-${item.label}-${index}`} onClick={() => searchSelect(item)}><span className="search-result-icon">{item.kind === "history" ? <History size={14} /> : item.kind === "project" ? <Layers3 size={14} /> : item.kind === "formula" ? <BookMarked size={14} /> : <FunctionSquare size={14} />}</span><span><b>{item.label}</b><small>{item.detail}</small></span><ArrowUpRight size={13} /></button>) : <div className="search-no-results"><Search size={15} />No math tools or saved content found.</div>}<div className="search-footer">WORKSPACE SEARCH <span>TOOLS · FORMULAS · HISTORY</span></div></div>}</div>
        <div className="topbar-spacer" />
        <div className="topbar-control-wrap"><button className={`workspace-selector ${dropdown === "workspace" ? "selected" : ""}`} onClick={() => setDropdown(dropdown === "workspace" ? null : "workspace")}><span className="workspace-led" /><span>{activeProject?.name || "My Workspace"}</span><ChevronDown size={13} /></button>{dropdown === "workspace" && <div className="top-dropdown workspace-menu"><div className="dropdown-eyebrow">CURRENT WORKSPACE</div>{projects.length ? projects.slice(0, 5).map((project) => <button key={project.id} className={activeProjectId === project.id ? "active" : ""} onClick={() => openProject(project.id)}><Pi size={15} /><span><b>{project.name}</b><small>{project.category}</small></span>{activeProjectId === project.id && <Check size={13} />}</button>) : <div className="dropdown-empty">No saved projects yet.</div>}<button className="dropdown-create" onClick={openProjectModal}><Plus size={14} />Create project</button></div>}</div>
        <button className="button button-primary top-create" onClick={openProjectModal}><Plus size={15} /><span>Create</span></button><button className="button button-save" onClick={saveWorkspace}><Save size={14} /><span>Save</span></button><button className={`topbar-notification ${dropdown === "notifications" ? "selected" : ""}`} title="Notifications" onClick={() => setDropdown(dropdown === "notifications" ? null : "notifications")}><Bell size={15} />{history.length > 0 && <i />}</button><div className="topbar-control-wrap profile-top-wrap"><button className="topbar-avatar" onClick={() => setDropdown(dropdown === "profile" ? null : "profile")} aria-label="Open user menu">S</button>{dropdown === "profile" && <div className="top-dropdown profile-menu"><div className="profile-menu-head"><span className="profile-avatar">S</span><span><b>Samir</b><small>Personal workspace</small></span></div><button onClick={() => { setShowHelp(true); setDropdown(null); }}><Settings size={14} />Settings & shortcuts</button><button onClick={() => { setShowHelp(true); setDropdown(null); }}><CircleHelp size={14} />Help Center</button></div>}</div>
        {dropdown === "notifications" && <div className="top-dropdown notifications-menu"><div className="dropdown-eyebrow">RECENT ACTIVITY</div>{visibleHistory.length ? visibleHistory.map((item) => <button key={item.id} onClick={() => openHistoryItem(item)}><span className="notification-dot" /><span><b>{item.type}</b><small>{item.expression}</small></span></button>) : <div className="dropdown-empty">No new notifications.</div>}</div>}
      </header>
      <main className="content-area"><AnimatePresence mode="wait" initial={false}><motion.div key={activeView} initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -2 }} transition={{ duration: 0.42, ease: "easeInOut" }}>{renderView()}</motion.div></AnimatePresence></main>
    </div>

    <div className="notice-stack"><AnimatePresence>{notices.map((notice) => <motion.div key={notice.id} className={`toast toast-${notice.type}`} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 14 }}><span>{notice.type === "success" ? <Check size={15} /> : notice.type === "error" ? <XCircle size={15} /> : <Info size={15} />}</span>{notice.message}<button aria-label="Dismiss notification" onClick={() => setNotices((current) => current.filter((item) => item.id !== notice.id))}><X size={13} /></button></motion.div>)}</AnimatePresence></div>

    <AnimatePresence>{showProjectModal && <CreateProjectModal onClose={() => setShowProjectModal(false)} onCreate={createProject} />}</AnimatePresence>
    <AnimatePresence>{pendingDelete && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingDelete(null); }}><motion.div className="modal-card confirm-modal" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true"><div className="modal-icon warning-icon"><Trash2 size={18} /></div><span className="eyebrow-label">CONFIRM PROJECT DELETION</span><h2>Delete this workspace?</h2><p>{projects.find((project) => project.id === pendingDelete)?.name || "This project"} and its notes will be removed from this device. This cannot be undone.</p><div className="modal-actions"><button className="button button-quiet" onClick={() => setPendingDelete(null)}>Cancel</button><button className="button button-danger" onClick={deleteProject}><Trash2 size={14} />Delete project</button></div></motion.div></div>}</AnimatePresence>
    <AnimatePresence>{showClearHistory && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowClearHistory(false); }}><motion.div className="modal-card confirm-modal" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true"><div className="modal-icon warning-icon"><History size={18} /></div><span className="eyebrow-label">LOCAL CALCULATION HISTORY</span><h2>Clear all calculations?</h2><p>All saved expressions and results in this browser will be removed. This action cannot be undone.</p><div className="modal-actions"><button className="button button-quiet" onClick={() => setShowClearHistory(false)}>Cancel</button><button className="button button-danger" onClick={() => { setHistory([]); setShowClearHistory(false); notify("Calculation history cleared."); }}><Trash2 size={14} />Clear history</button></div></motion.div></div>}</AnimatePresence>
    <AnimatePresence>{showHelp && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowHelp(false); }}><motion.div className="modal-card help-modal" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true"><div className="modal-heading"><div className="modal-icon"><CircleHelp size={18} /></div><div><span className="eyebrow-label">SIMULAB / MATH LAB</span><h2>Workspace help</h2></div><IconButton title="Close" onClick={() => setShowHelp(false)}><X size={17} /></IconButton></div><p className="modal-intro">A focused reference for navigating this local mathematical workspace.</p><div className="shortcut-list"><div><span>GLOBAL SEARCH</span><kbd>Ctrl / ⌘ + K</kbd></div><div><span>SAVE CURRENT PROJECT</span><kbd>Ctrl / ⌘ + S</kbd></div><div><span>DISMISS MENUS</span><kbd>Esc</kbd></div><div><span>PAN A GRAPH</span><kbd>Click + drag</kbd></div></div><div className="help-note"><Info size={15} /><p>Math.js evaluates parsed expressions in your browser. Projects, bookmarks, and calculation history are stored in local storage and stay on this device.</p></div><button className="button button-soft help-close" onClick={() => setShowHelp(false)}>Return to workspace</button></motion.div></div>}</AnimatePresence>
  </div></MotionConfig>;
}

export default App;