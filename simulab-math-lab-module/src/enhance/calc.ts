// Безопасный мини-калькулятор для палитры команд (без eval).
type Tok = { t: "num"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

const FUNCS: Record<string, (x: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log10, log2: Math.log2,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, deg: (x) => (x * 180) / Math.PI, rad: (x) => (x * Math.PI) / 180,
};
const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, phi: (1 + Math.sqrt(5)) / 2 };

function tokenize(src: string): Tok[] | null {
  const out: Tok[] = [];
  const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/π/g, "pi").replace(/,/g, ".").replace(/\*\*/g, "^");
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === " ") { i++; continue; }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      if (s[j] === "e" && /[0-9+-]/.test(s[j + 1] || "") && /[0-9]/.test(s[j + 2] || s[j + 1] || "")) {
        j++; if (s[j] === "+" || s[j] === "-") j++;
        while (j < s.length && /[0-9]/.test(s[j])) j++;
      }
      const v = Number(s.slice(i, j));
      if (!Number.isFinite(v)) return null;
      out.push({ t: "num", v }); i = j; continue;
    }
    if (/[a-zA-Z]/.test(c)) {
      let j = i;
      while (j < s.length && /[a-zA-Z0-9]/.test(s[j])) j++;
      out.push({ t: "id", v: s.slice(i, j).toLowerCase() }); i = j; continue;
    }
    if ("+-*/^%()!".includes(c)) { out.push({ t: "op", v: c }); i++; continue; }
    return null;
  }
  return out;
}

function factorial(n: number) {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let r = 1; for (let k = 2; k <= n; k++) r *= k; return r;
}

/** Возвращает число либо null, если строка — не математическое выражение. */
export function evaluate(src: string): number | null {
  const toks = tokenize(src.trim());
  if (!toks || !toks.length) return null;
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => { const t = toks[p]; return !!t && t.t === "op" && t.v === v; };
  let failed = false;
  const fail = () => { failed = true; return NaN; };

  const primary = (): number => {
    const t = peek();
    if (!t) return fail();
    if (t.t === "num") { p++; return t.v; }
    if (t.t === "id") {
      p++;
      if (t.v in CONSTS) return CONSTS[t.v];
      const fn = FUNCS[t.v];
      if (!fn || !isOp("(")) return fail();
      p++; const x = expr();
      if (!isOp(")")) return fail();
      p++; return fn(x);
    }
    if (t.v === "(") {
      p++; const x = expr();
      if (!isOp(")")) return fail();
      p++; return x;
    }
    return fail();
  };
  const postfix = (): number => {
    let x = primary();
    while (isOp("!")) { p++; x = factorial(x); }
    return x;
  };
  const power = (): number => {
    const base = postfix();
    if (isOp("^")) { p++; return Math.pow(base, unary()); }
    return base;
  };
  const unary = (): number => {
    if (isOp("-")) { p++; return -unary(); }
    if (isOp("+")) { p++; return unary(); }
    return power();
  };
  const term = (): number => {
    let x = unary();
    for (;;) {
      if (isOp("*")) { p++; x *= unary(); }
      else if (isOp("/")) { p++; x /= unary(); }
      else if (isOp("%")) { p++; x %= unary(); }
      else if (peek() && (peek().t === "num" || peek().t === "id" || isOp("("))) { x *= unary(); } // неявное умножение: 2pi, 3(4+1)
      else return x;
    }
  };
  function expr(): number {
    let x = term();
    for (;;) {
      if (isOp("+")) { p++; x += term(); }
      else if (isOp("-")) { p++; x -= term(); }
      else return x;
    }
  }
  const result = expr();
  if (failed || p !== toks.length || !Number.isFinite(result)) return null;
  return result;
}

export function formatResult(value: number): string {
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
  const text = Number(value.toPrecision(12)).toString();
  return text.includes("e") || text.length > 16 ? value.toExponential(8).replace(/\.?0+e/, "e") : text;
}

/** Чистое число без операций — не показываем как «вычисление». */
export function looksLikeMath(src: string): boolean {
  const s = src.trim();
  if (!s) return false;
  if (/^-?[0-9]*[.,]?[0-9]+$/.test(s)) return false;
  return /[0-9)]/.test(s) || /\b(pi|e|tau|phi)\b/i.test(s);
}
