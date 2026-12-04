import { all, create } from "mathjs";

export const math = create(all, {});

export function cleanExpression(input: string) {
  return input
    .trim()
    .replace(/[∗−–]/g, (char) => (char === "∗" ? "*" : "-"))
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi")
    .replace(/∞/g, "Infinity")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/√/g, "sqrt")
    .replace(/^y\s*=\s*/i, "")
    .replace(/^f\s*\(\s*x\s*\)\s*=\s*/i, "");
}

function assertSafeExpression(expression: string) {
  if (!expression || expression.length > 180) throw new Error("Enter an expression under 180 characters.");
  if (/[;{}\[\]]/.test(expression)) throw new Error("This expression contains unsupported syntax.");
  const forbidden = /\b(import|evaluate|parse|compile|parser|createUnit|reviver|help|config|typed|expression)\b/i;
  if (forbidden.test(expression)) throw new Error("This function is not available in the expression editor.");
}

export function compileFunction(expression: string) {
  const clean = cleanExpression(expression);
  assertSafeExpression(clean);
  const node = math.parse(clean) as any;
  let unsafe = false;
  node.traverse((child: any) => {
    if (child.type === "AccessorNode" || child.type === "AssignmentNode" || child.type === "FunctionAssignmentNode") unsafe = true;
    if (child.type === "SymbolNode" && /^(import|evaluate|parse|compile|parser|createUnit|reviver|config)$/i.test(child.name)) unsafe = true;
  });
  if (unsafe) throw new Error("Assignments and property access are not supported.");
  const compiled = node.compile();
  return (x: number, scope: Record<string, number> = {}) => {
    const value = compiled.evaluate({ ...scope, x });
    const numeric = typeof value === "number" ? value : Number(value?.toNumber?.() ?? value);
    return Number.isFinite(numeric) ? numeric : Number.NaN;
  };
}

export function formatNumber(value: number, digits = 5) {
  if (!Number.isFinite(value)) return String(value);
  if (Math.abs(value) < 1e-10) return "0";
  if (Math.abs(value) >= 1e7 || Math.abs(value) < 1e-4) return value.toExponential(3);
  return Number(value.toFixed(digits)).toString();
}

export function polynomialFrom(input: string): number[] | null {
  let root: any;
  try {
    root = math.parse(cleanExpression(input));
  } catch {
    return null;
  }

  const add = (a: number[], b: number[], sign = 1) => {
    const output = Array(Math.max(a.length, b.length)).fill(0) as number[];
    for (let i = 0; i < output.length; i++) output[i] = (a[i] || 0) + sign * (b[i] || 0);
    return output;
  };
  const multiply = (a: number[], b: number[]) => {
    const output = Array(a.length + b.length - 1).fill(0) as number[];
    a.forEach((left, i) => b.forEach((right, j) => { output[i + j] += left * right; }));
    return output;
  };

  const visit = (node: any): number[] | null => {
    if (node.type === "ParenthesisNode") return visit(node.content);
    if (node.type === "ConstantNode") return typeof node.value === "number" ? [node.value] : null;
    if (node.type === "SymbolNode") {
      if (node.name === "x") return [0, 1];
      if (node.name === "pi" || node.name === "e") return [Number((math as any)[node.name])];
      return null;
    }
    if (node.type !== "OperatorNode") return null;
    const args = node.args as any[];
    if (args.length === 1) {
      const result = visit(args[0]);
      if (!result) return null;
      return node.op === "-" ? result.map((entry) => -entry) : result;
    }
    if (args.length !== 2) return null;
    const left = visit(args[0]);
    const right = visit(args[1]);
    if (!left || !right) return null;
    if (node.op === "+") return add(left, right);
    if (node.op === "-") return add(left, right, -1);
    if (node.op === "*") return multiply(left, right);
    if (node.op === "/" && right.length === 1 && right[0] !== 0) return left.map((entry) => entry / right[0]);
    if (node.op === "^") {
      if (right.length !== 1 || !Number.isInteger(right[0]) || right[0] < 0 || right[0] > 12) return null;
      return Array.from({ length: right[0] }).reduce<number[]>((result) => multiply(result, left), [1]);
    }
    return null;
  };

  const coefficients = visit(root);
  if (!coefficients || coefficients.some((coefficient) => !Number.isFinite(coefficient))) return null;
  while (coefficients.length > 1 && Math.abs(coefficients.at(-1) || 0) < 1e-12) coefficients.pop();
  return coefficients;
}

export function polynomialValue(coefficients: number[], x: number) {
  return [...coefficients].reverse().reduce((value, coefficient) => value * x + coefficient, 0);
}

export function realPolynomialRoots(coefficients: number[], min = -100, max = 100): number[] {
  const normalized = coefficients.slice();
  while (normalized.length > 1 && Math.abs(normalized.at(-1) || 0) < 1e-12) normalized.pop();
  const degree = normalized.length - 1;
  if (degree < 1) return [];
  if (degree === 1) {
    const root = -normalized[0] / normalized[1];
    return root >= min && root <= max ? [root] : [];
  }

  const derivative = normalized.slice(1).map((value, index) => value * (index + 1));
  const critical = realPolynomialRoots(derivative, min, max);
  const boundaries = [min, ...critical, max];
  const roots: number[] = [];
  const scale = Math.max(1, ...normalized.map(Math.abs));
  const tolerance = 1e-8 * scale;

  boundaries.forEach((point) => {
    if (Math.abs(polynomialValue(normalized, point)) <= tolerance) roots.push(point);
  });

  for (let i = 0; i < boundaries.length - 1; i++) {
    let left = boundaries[i];
    let right = boundaries[i + 1];
    let fLeft = polynomialValue(normalized, left);
    const fRight = polynomialValue(normalized, right);
    if (fLeft * fRight >= 0) continue;
    for (let iteration = 0; iteration < 70; iteration++) {
      const middle = (left + right) / 2;
      const fMiddle = polynomialValue(normalized, middle);
      if (fLeft * fMiddle <= 0) right = middle;
      else { left = middle; fLeft = fMiddle; }
    }
    roots.push((left + right) / 2);
  }

  return roots.filter((root, index) => roots.findIndex((candidate) => Math.abs(candidate - root) < 1e-5) === index).sort((a, b) => a - b);
}

export function numericRoots(fn: (x: number) => number, min = -20, max = 20, samples = 1800) {
  const roots: number[] = [];
  let prevX = min;
  let prevY = fn(prevX);
  for (let i = 1; i <= samples; i++) {
    const x = min + ((max - min) * i) / samples;
    const y = fn(x);
    if (Number.isFinite(prevY) && Math.abs(prevY) < 1e-7) roots.push(prevX);
    if (Number.isFinite(prevY) && Number.isFinite(y) && prevY * y < 0) {
      let left = prevX;
      let right = x;
      let fLeft = prevY;
      for (let step = 0; step < 48; step++) {
        const mid = (left + right) / 2;
        const fMid = fn(mid);
        if (!Number.isFinite(fMid)) break;
        if (fLeft * fMid <= 0) right = mid;
        else { left = mid; fLeft = fMid; }
      }
      roots.push((left + right) / 2);
    }
    prevX = x;
    prevY = y;
  }
  return roots.filter((root, index) => roots.findIndex((candidate) => Math.abs(candidate - root) < 1e-4) === index).sort((a, b) => a - b);
}

export function numericIntegral(fn: (x: number) => number, a: number, b: number, intervals = 1200) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error("Integration bounds must be finite numbers.");
  if (a === b) return 0;
  const direction = a < b ? 1 : -1;
  const low = Math.min(a, b);
  const high = Math.max(a, b);
  const count = intervals % 2 === 0 ? intervals : intervals + 1;
  const step = (high - low) / count;
  let sum = fn(low) + fn(high);
  for (let i = 1; i < count; i++) {
    const value = fn(low + i * step);
    if (!Number.isFinite(value)) throw new Error("The function is not finite across these integration bounds.");
    sum += (i % 2 === 0 ? 2 : 4) * value;
  }
  return (direction * sum * step) / 3;
}

export function expressionText(value: unknown) {
  if (typeof value === "number") return formatNumber(value, 8);
  if (value && typeof (value as any).toArray === "function") return JSON.stringify((value as any).toArray());
  if (Array.isArray(value)) return JSON.stringify(value);
  return String(value);
}