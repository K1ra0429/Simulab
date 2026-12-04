import {
  cleanExpression,
  compileFunction,
  formatNumber,
  math,
  numericRoots,
  polynomialFrom,
  realPolynomialRoots,
} from "./mathTools";

export type EquationStep = { title: string; expression: string; detail: string };
export type EquationResult = {
  steps: EquationStep[];
  solutions: number[];
  result: string;
  verification: string;
  method?: string;
};

export function formatPolynomial(coefficients: number[]) {
  const terms: string[] = [];
  for (let power = coefficients.length - 1; power >= 0; power--) {
    const coefficient = coefficients[power] || 0;
    if (Math.abs(coefficient) < 1e-10) continue;
    const sign = coefficient < 0 ? "-" : "+";
    const amount = Math.abs(coefficient);
    const lead = power > 0 && Math.abs(amount - 1) < 1e-10 ? "" : formatNumber(amount, 5);
    const variable = power === 0 ? "" : power === 1 ? "x" : `x^${power}`;
    terms.push(`${sign} ${lead}${variable}`);
  }
  if (!terms.length) return "0";
  return terms.join(" ").replace(/^\+\s*/, "").replace(/-\s/g, "- ");
}

export function integratePolynomialCoefficients(coefficients: number[]) {
  return [0, ...coefficients.map((coefficient, index) => coefficient / (index + 1))];
}

export function subtractCoefficients(left: number[], right: number[]) {
  return Array.from({ length: Math.max(left.length, right.length) }, (_, index) => (left[index] || 0) - (right[index] || 0));
}

export function safeEvaluate(input: string, scope: Record<string, number> = {}) {
  return compileFunction(input)(scope.x ?? 0, scope);
}

export function rationalText(value: number) {
  const fraction = (math as any).fraction(value);
  const numerator = BigInt(fraction.s) * BigInt(fraction.n);
  const denominator = BigInt(fraction.d);
  return denominator === 1n ? numerator.toString() : `${numerator}/${denominator}`;
}

export function solveEquation(input: string): EquationResult {
  const pieces = input.trim().replace(/[−–]/g, "-").split("=");
  if (pieces.length > 2) throw new Error("Enter a single equation with one equals sign.");
  const left = cleanExpression(pieces[0]);
  const right = cleanExpression(pieces[1] || "0");
  if (!left) throw new Error("Enter an equation to solve.");
  const difference = `${left} - (${right})`;
  const coefficients = polynomialFrom(difference);
  const steps: EquationStep[] = [
    { title: "Set the equation to zero", expression: `${left} - (${right}) = 0`, detail: "Move every term to the left-hand side." },
  ];
  let solutions: number[] = [];
  let method = "";

  if (coefficients && coefficients.length <= 3) {
    const degree = coefficients.length - 1;
    if (degree === 0) {
      if (Math.abs(coefficients[0]) < 1e-12) {
        return { steps: [...steps, { title: "Identity", expression: "0 = 0", detail: "Every real x satisfies this identity." }], solutions: [], result: "All real numbers", verification: "The equation reduces to an identity." };
      }
      return { steps: [...steps, { title: "Contradiction", expression: `${formatNumber(coefficients[0])} = 0`, detail: "A non-zero constant cannot equal zero." }], solutions: [], result: "No solution", verification: "The equation is inconsistent." };
    }
    if (degree === 1) {
      const [constant, coefficient] = coefficients;
      const root = -constant / coefficient;
      solutions = [root];
      method = "Linear isolation";
      steps.push({ title: "Collect like terms", expression: `${formatNumber(coefficient)}x ${constant < 0 ? "-" : "+"} ${formatNumber(Math.abs(constant))} = 0`, detail: "The equation is linear in x." });
      steps.push({ title: "Isolate x", expression: `x = ${formatNumber(-constant)} / ${formatNumber(coefficient)}`, detail: "Divide both sides by the coefficient of x." });
    } else {
      const [constant, linear, quadratic] = coefficients;
      const discriminant = linear * linear - 4 * quadratic * constant;
      method = "Quadratic formula";
      steps.push({ title: "Identify coefficients", expression: `${formatNumber(quadratic)}x^2 + ${formatNumber(linear)}x + ${formatNumber(constant)} = 0`, detail: "Write the equation in the form ax^2 + bx + c = 0." });
      steps.push({ title: "Calculate the discriminant", expression: `D = b^2 - 4ac = ${formatNumber(discriminant)}`, detail: "The discriminant determines the number of real roots." });
      if (discriminant >= -1e-10) {
        const rootTerm = Math.sqrt(Math.max(0, discriminant));
        solutions = Math.abs(rootTerm) < 1e-10 ? [-linear / (2 * quadratic)] : [(-linear - rootTerm) / (2 * quadratic), (-linear + rootTerm) / (2 * quadratic)].sort((a, b) => a - b);
        if (solutions.length === 1) steps.push({ title: "Repeated root", expression: `x = -b / 2a = ${formatNumber(solutions[0])}`, detail: "A zero discriminant gives one repeated real root." });
        else steps.push({ title: "Apply the quadratic formula", expression: `x = (-b ± sqrt(D)) / 2a`, detail: `Substitute the coefficients to obtain ${solutions.map((root) => formatNumber(root)).join(" and ")}.` });
      } else {
        steps.push({ title: "No real roots", expression: `D = ${formatNumber(discriminant)} < 0`, detail: "The discriminant is negative, so the equation has no real solutions." });
      }
    }
  } else if (coefficients && coefficients.length > 3) {
    method = "Polynomial root isolation";
    solutions = realPolynomialRoots(coefficients, -1000, 1000);
    steps.push({ title: "Recognize the polynomial", expression: `${formatPolynomial(coefficients)} = 0`, detail: "Real roots are isolated using derivative critical points and bracketed bisection on [-1000, 1000]." });
    steps.push({ title: "Approximate real roots", expression: solutions.length ? solutions.map((root) => `x ≈ ${formatNumber(root, 7)}`).join(", ") : "No real roots found in [-1000, 1000]", detail: "Each reported value is numerically refined against the original polynomial." });
  } else {
    method = "Numerical root search";
    const fnLeft = compileFunction(left);
    const fnRight = compileFunction(right);
    solutions = numericRoots((x) => fnLeft(x) - fnRight(x), -20, 20, 6000);
    steps.push({ title: "Use a numerical method", expression: `${left} - (${right}) = 0`, detail: "This expression is not a polynomial supported by the symbolic solver. Searching for real roots in [-20, 20]." });
    steps.push({ title: "Refine sign changes", expression: solutions.length ? solutions.map((root) => `x ≈ ${formatNumber(root, 7)}`).join(", ") : "No sign-changing roots detected in [-20, 20]", detail: "Roots are located with bracketed bisection; this finite search may not find even-multiplicity roots." });
  }

  const residuals = solutions.map((root) => {
    try { return Math.abs(safeEvaluate(left, { x: root }) - safeEvaluate(right, { x: root })); }
    catch { return Number.NaN; }
  });
  const result = solutions.length ? solutions.map((root, index) => `x${solutions.length > 1 ? index + 1 : ""} = ${formatNumber(root, 8)}`).join("     ") : "No real solution";
  const verification = solutions.length
    ? residuals.map((residual, index) => `x${solutions.length > 1 ? index + 1 : ""}: |LHS - RHS| = ${formatNumber(residual, 8)}`).join("\n")
    : "There are no real values to substitute into the equation.";
  return { steps, solutions, result, verification, method };
}

export function solveLinearInequality(input: string) {
  const match = input.match(/(<=|>=|<|>)/);
  if (!match || match.index === undefined) throw new Error("Use a linear inequality such as 2x + 3 < 9.");
  const left = cleanExpression(input.slice(0, match.index));
  const right = cleanExpression(input.slice(match.index + match[0].length));
  const coefficients = polynomialFrom(`${left} - (${right})`);
  if (!coefficients || coefficients.length > 2) throw new Error("The current inequality solver supports linear inequalities only.");
  const constant = coefficients[0] || 0;
  const coefficient = coefficients[1] || 0;
  if (!coefficient) throw new Error("This inequality does not have a unique linear boundary.");
  const root = -constant / coefficient;
  const sign = match[0];
  const pointsRight = coefficient > 0 ? sign === ">" || sign === ">=" : sign === "<" || sign === "<=";
  const includeBoundary = sign.includes("=");
  const boundary = includeBoundary ? "[" : "(";
  return pointsRight ? `x ${sign.includes("=") ? "≥" : ">"} ${formatNumber(root)}   |   ${boundary}${formatNumber(root)}, ∞)` : `x ${sign.includes("=") ? "≤" : "<"} ${formatNumber(root)}   |   (-∞, ${formatNumber(root)}${includeBoundary ? "]" : ")"}`;
}

export function solveSystem(input: string): EquationResult {
  const equations = input.split(/\n|;/).map((line) => line.trim()).filter(Boolean);
  const variables = ["x", "y", "z"].slice(0, equations.length);
  if (equations.length < 2 || equations.length > 3) throw new Error("Enter two or three linear equations on separate lines.");
  const A: number[][] = [];
  const b: number[] = [];
  equations.forEach((equation) => {
    const parts = equation.split("=");
    if (parts.length !== 2) throw new Error("Every system equation needs one equals sign.");
    const difference = `${cleanExpression(parts[0])} - (${cleanExpression(parts[1])})`;
    const fn = compileFunction(difference);
    const zeroScope: Record<string, number> = { x: 0, y: 0, z: 0 };
    const evaluate = (scope: Record<string, number>) => fn(scope.x ?? 0, scope);
    const base = evaluate(zeroScope);
    const row = variables.map((variable) => {
      const scope = { ...zeroScope, [variable]: 1 };
      return evaluate(scope) - base;
    });
    const validationScopes = variables.flatMap((variable) => [2, 3].map((value) => ({ ...zeroScope, [variable]: value })));
    validationScopes.push(variables.reduce<Record<string, number>>((scope, variable, index) => ({ ...scope, [variable]: index + 2 }), zeroScope));
    const predicted = (scope: Record<string, number>) => base + row.reduce((sum, value, index) => sum + value * scope[variables[index]], 0);
    if (validationScopes.some((scope) => Math.abs(evaluate(scope) - predicted(scope)) > 1e-7)) {
      throw new Error("The system solver accepts linear equations only.");
    }
    A.push(row);
    b.push(-base);
  });
  const rawSolution = (math as any).lusolve(A, b);
  const solution = (Array.isArray(rawSolution) ? rawSolution : rawSolution.toArray()).map((item: unknown) => Number(Array.isArray(item) ? item[0] : item));
  const result = variables.map((variable, index) => `${variable} = ${formatNumber(solution[index], 8)}`).join("     ");
  return {
    steps: [
      { title: "Build the augmented system", expression: `[A | b] = ${JSON.stringify(A.map((row, index) => [...row, b[index]]))}`, detail: "Collect coefficients for each variable and move constants to the right-hand side." },
      { title: "Eliminate variables", expression: "A · x = b", detail: "Gaussian elimination reduces the system to an equivalent triangular form." },
      { title: "Back-substitute", expression: result, detail: "The linear system has a unique solution." },
    ],
    solutions: solution,
    result,
    verification: equations.map((equation, index) => `${index + 1}. ${equation}`).join("\n") + "\nResiduals: " + A.map((row, index) => formatNumber(row.reduce((sum, value, column) => sum + value * solution[column], 0) - b[index], 8)).join(", "),
    method: "Gaussian elimination",
  };
}
