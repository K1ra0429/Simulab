// Упрощённый решатель на mathjs. Используется только если Pyodide/SymPy недоступен.
import { all, create } from "mathjs";
import type { SympySolution } from "./sympyEngine";
import { latexToAscii } from "./latex";

const math = create(all, {});

const warning = "Движок SymPy недоступен (нужен интернет): использован упрощённый решатель на mathjs.";

function fmt(value: number, digits = 8) {
  if (!Number.isFinite(value)) return String(value);
  const rounded = Number(value.toFixed(digits));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

function term(sign: number, symbol: string, coefficient: number) {
  return `${sign < 0 ? "-" : "+"}${fmt(Math.abs(coefficient))}${symbol}`;
}

function compile(expr: string) {
  const compiled = (math as any).compile(expr);
  return (x: number, scope?: Record<string, number>) => Number(compiled.evaluate({ x, ...(scope || {}) }));
}

function coefficients(expr: string): number[] | null {
  try {
    const result = (math as any).rationalize(expr, {}, true);
    const variables = result?.variables || [];
    if (variables.length !== 1 || variables[0] !== "x" || !result.coefficients) return null;
    const list = result.coefficients.map(Number);
    if (list.some((item: number) => !Number.isFinite(item))) return null;
    return list;
  } catch {
    return null;
  }
}

function numericRoots(fn: (x: number) => number, from = -100, to = 100, count = 4000) {
  const roots: number[] = [];
  const add = (value: number) => {
    if (!Number.isFinite(value)) return;
    if (roots.some((root) => Math.abs(root - value) < 1e-5)) return;
    roots.push(value);
  };
  let previousX = from;
  let previous = fn(from);
  if (Math.abs(previous) < 1e-10) add(from);
  for (let index = 1; index <= count; index++) {
    const x = from + ((to - from) * index) / count;
    const value = fn(x);
    if (!Number.isFinite(value)) {
      previousX = x;
      previous = value;
      continue;
    }
    if (Math.abs(value) < 1e-9) add(x);
    if (Number.isFinite(previous) && previous * value < 0) {
      let left = previousX;
      let right = x;
      let leftValue = previous;
      for (let step = 0; step < 70; step++) {
        const middle = (left + right) / 2;
        const middleValue = fn(middle);
        if (!Number.isFinite(middleValue)) break;
        if (leftValue * middleValue <= 0) right = middle;
        else {
          left = middle;
          leftValue = middleValue;
        }
      }
      add((left + right) / 2);
    }
    previousX = x;
    previous = value;
  }
  return roots.sort((a, b) => a - b).slice(0, 20);
}

function polynomialText(list: number[]) {
  const parts: string[] = [];
  for (let power = list.length - 1; power >= 0; power--) {
    const value = list[power];
    if (Math.abs(value) < 1e-12) continue;
    const symbol = power === 0 ? "" : power === 1 ? "x" : `x^{${power}}`;
    const prefix = parts.length === 0 ? (value < 0 ? "-" : "") : value < 0 ? "-" : "+";
    const magnitude = Math.abs(value);
    parts.push(`${prefix}${power > 0 && Math.abs(magnitude - 1) < 1e-12 ? "" : fmt(magnitude)}${symbol}`);
  }
  return parts.join(" ") || "0";
}

function solveLinearSystem(lines: string[]): SympySolution {
  const parsed = lines.map((line) => {
    const pieces = line.split("=");
    if (pieces.length !== 2) throw new Error("Каждое уравнение системы должно содержать один знак =.");
    return `${pieces[0]} - (${pieces[1]})`;
  });
  const unknownNames = ["x", "y", "z"].slice(0, parsed.length);
  const rows: number[][] = [];
  const right: number[] = [];
  parsed.forEach((expression) => {
    const fn = compile(expression);
    const base = fn(0);
    const zero: Record<string, number> = { x: 0, y: 0, z: 0 };
    const row = unknownNames.map((name) => fn(0, { ...zero, [name]: 1 }));
    const checkScope = unknownNames.reduce<Record<string, number>>(
      (scope, name, index) => ({ ...scope, [name]: index + 1 }),
      zero,
    );
    const predicted = base + row.reduce((sum, value, index) => sum + value * (index + 1), 0);
    if (Math.abs(fn(0, checkScope) - predicted) > 1e-6) {
      throw new Error("Резервный решатель поддерживает только линейные системы.");
    }
    rows.push(row);
    right.push(-base);
  });
  const raw = (math as any).lusolve(rows, right);
  const array = Array.isArray(raw) ? raw : raw.toArray();
  const solution = array.map((item: any) => Number(Array.isArray(item) ? item[0] : item));
  const text = unknownNames.map((name, index) => `${name} = ${fmt(solution[index])}`).join(", ");
  const checks = parsed.map((expression, index) => {
    const scope = unknownNames.reduce<Record<string, number>>(
      (current, name, position) => ({ ...current, [name]: solution[position] }),
      {},
    );
    const compiled = (math as any).compile(expression);
    return `(${index + 1}) невязка = ${fmt(Number(compiled.evaluate(scope)))}`;
  });
  return {
    kind: "System",
    type: "Система линейных уравнений",
    method: "mathjs (без SymPy)",
    steps: [
      { title: "Исходная система", latex: `\\begin{cases}${parsed.join("\\\\")}=0\\end{cases}`, note: "Уравнения приведены к виду f(x, y, z) = 0." },
      { title: "Матрица коэффициентов", latex: `\\[${JSON.stringify(rows)}\\]`, note: "Столбцы соответствуют переменным x, y, z." },
      { title: "Решение", latex: `\\begin{cases}${unknownNames.map((name, index) => `${name}=${fmt(solution[index])}`).join("\\\\")}\\end{cases}`, note: "Линейная система решена методом LU-разложения." },
    ],
    answer: `\\begin{cases}${unknownNames.map((name, index) => `${name}=${fmt(solution[index])}`).join("\\\\")}\\end{cases}`,
    text,
    checks,
    warnings: [warning],
  };
}

function solveInequality(source: string): SympySolution {
  const match = source.match(/<=|>=|<|>/);
  if (!match || match.index === undefined) throw new Error("Введите неравенство, например 2x + 3 < 9.");
  const left = source.slice(0, match.index).trim();
  const right = source.slice(match.index + match[0].length).trim();
  const sign = match[0];
  const list = coefficients(`${left} - (${right})`);
  if (!list || list.length > 2) throw new Error("Резервный решатель поддерживает только линейные неравенства.");
  const constant = list[0] || 0;
  const slope = list[1] || 0;
  if (!slope) throw new Error("Неравенство не имеет единственной границы.");
  const boundary = -constant / slope;
  const strict = !sign.includes("=");
  const inclusive = !strict;
  const pointsRight = slope > 0 ? sign.startsWith(">") : sign.startsWith("<");
  const latex = pointsRight
    ? `x\\in\\left${inclusive ? "[" : "("}${fmt(boundary)};\\infty${inclusive ? "]" : ")"}`
    : `x\\in\\left(-\\infty;${fmt(boundary)}${inclusive ? "]" : ")"}`;
  const text = pointsRight
    ? `x ${sign} ${fmt(boundary)}   |   (${fmt(boundary)}, ∞)`
    : `x ${sign} ${fmt(boundary)}   |   (-∞, ${fmt(boundary)})`;
  return {
    kind: "Inequality",
    type: "Линейное неравенство",
    method: "mathjs (без SymPy)",
    steps: [
      { title: "Приводим к нулю", latex: `(${left})-(${right})\\;${sign}\\;0`, note: "Все члены перенесены в левую часть." },
      { title: "Находим границу", latex: `${fmt(slope)}x${term(1, "", constant)}=0`, note: "Граница интервала — корень соответствующего уравнения." },
      { title: "Выбираем направление", latex, note: slope < 0 ? "При делении на отрицательный коэффициент знак меняется." : "Знак сохраняется, коэффициент положителен." },
    ],
    answer: latex,
    text,
    checks: [`Граница: x = ${fmt(boundary)}`],
    warnings: [warning],
  };
}

function solveSingle(source: string): SympySolution {
  const pieces = source.split("=");
  if (pieces.length > 2) throw new Error("Введите одно уравнение с одним знаком =.");
  const left = pieces[0].trim();
  const right = (pieces[1] || "0").trim();
  if (!left) throw new Error("Введите уравнение.");
  const difference = `${left} - (${right})`;
  const list = coefficients(difference);
  const steps: SympySolution["steps"] = [];
  let roots: number[] = [];
  let answer = "";
  let text = "";
  let method = "";

  if (list && list.length === 1) {
    if (Math.abs(list[0]) < 1e-12) {
      return {
        kind: "Equation", type: "Тождество", method: "Упрощение",
        steps: [{ title: "Упрощение", latex: "0=0", note: "Уравнение выполняется при любом x." }],
        answer: "x\\in\\mathbb{R}", text: "Любое действительное x", warnings: [warning],
      };
    }
    return {
      kind: "Equation", type: "Противоречие", method: "Упрощение",
      steps: [{ title: "Упрощение", latex: `${fmt(list[0])}=0`, note: "Ненулевая константа не может равняться нулю." }],
      answer: "\\varnothing", text: "Нет решений", warnings: [warning],
    };
  }

  if (list && list.length === 2) {
    const [constant, slope] = list;
    roots = [-constant / slope];
    method = "Линейное уравнение";
    steps.push({ title: "Исходное уравнение", latex: `${left}=${right}`, note: "Приводим к виду ax + b = 0." });
    steps.push({ title: "Изолируем x", latex: `x=${fmt(roots[0])}`, note: "Делим обе части на коэффициент при x." });
    answer = `x=${fmt(roots[0])}`;
  } else if (list && list.length === 3) {
    const [constant, linear, quadratic] = list;
    const discriminant = linear * linear - 4 * quadratic * constant;
    method = "Квадратное уравнение";
    steps.push({ title: "Исходное уравнение", latex: `${left}=${right}`, note: "Приводим к виду ax^2 + bx + c = 0." });
    steps.push({ title: "Коэффициенты", latex: `a=${fmt(quadratic)},\\;b=${fmt(linear)},\\;c=${fmt(constant)}`, note: "Коэффициенты получены после приведения." });
    steps.push({ title: "Дискриминант", latex: `D=${fmt(discriminant)}`, note: "D = b² − 4ac." });
    if (discriminant >= -1e-12) {
      const root = Math.sqrt(Math.max(0, discriminant));
      roots = Math.abs(root) < 1e-10
        ? [-linear / (2 * quadratic)]
        : [(-linear - root) / (2 * quadratic), (-linear + root) / (2 * quadratic)].sort((a, b) => a - b);
      answer = roots.map((value, index) => `x_{${index + 1}}=${fmt(value)}`).join(";\\;");
      steps.push({ title: "Корни", latex: answer, note: "Применена формула корней квадратного уравнения." });
    } else {
      const real = -linear / (2 * quadratic);
      const imaginary = Math.sqrt(-discriminant) / (2 * Math.abs(quadratic));
      answer = `x_{1}=${fmt(real)}-${fmt(imaginary)}i;\\;x_{2}=${fmt(real)}+${fmt(imaginary)}i`;
      text = `Комплексные корни: ${fmt(real)} ± ${fmt(imaginary)}i`;
      steps.push({ title: "Комплексные корни", latex: answer, note: "Дискриминант отрицателен, реальных корней нет." });
    }
  } else if (list && list.length > 3) {
    method = "Многочлен старшей степени";
    roots = numericRoots(compile(difference));
    answer = roots.length ? roots.map((value, index) => `x_{${index + 1}}=${fmt(value)}`).join(";\\;") : "\\varnothing";
    steps.push({ title: "Многочлен", latex: `${polynomialText(list)}=0`, note: "Реальные корни ищутся численно на [-100; 100]." });
    steps.push({ title: "Результат", latex: answer, note: "Корни уточнены методом половинного деления." });
  } else {
    method = "Численный поиск";
    roots = numericRoots(compile(difference), -20, 20, 6000);
    answer = roots.length ? roots.map((value, index) => `x_{${index + 1}}=${fmt(value)}`).join(";\\;") : "\\varnothing";
    steps.push({ title: "Не полином", latex: `${left}-(${right})=0`, note: "Выражение не приведено к многочлену, используется численный поиск." });
    steps.push({ title: "Найденные корни", latex: answer, note: "Поиск знакопеременных участков на [-20; 20]." });
  }

  if (!text) text = roots.length ? roots.map((value, index) => `x${roots.length > 1 ? index + 1 : ""} = ${fmt(value)}`).join(", ") : "Нет действительных решений";
  const fn = compile(difference);
  const checks = roots.map((root, index) => `x${roots.length > 1 ? index + 1 : ""}: |f(x)| = ${fmt(Math.abs(fn(root)))}`);
  return {
    kind: "Equation", type: "Упрощённый решатель", method,
    steps, answer, text, checks, warnings: [warning],
  };
}

/** Решает выражение без Pyodide. На входе — LaTeX или ASCII-математика. */
export function solveWithMathjs(input: string): SympySolution {
  try {
    const source = input.includes("\\") ? latexToAscii(input) : input;
    const lines = source.split(";").map((line) => line.trim()).filter(Boolean);
    if (lines.length > 1) return solveLinearSystem(lines);
    if (/<=|>=|<|>/.test(source)) return solveInequality(source);
    return solveSingle(source);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Не удалось решить выражение." };
  }
}
