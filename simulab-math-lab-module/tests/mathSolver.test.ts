import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { solveEquation, solveLinearInequality, solveSystem } from "../src/mathSolver";

describe("equation solver", () => {
  it("solves linear and quadratic equations and verifies their roots", () => {
    assert.deepEqual(solveEquation("2x + 7 = 15").solutions, [4]);
    const quadratic = solveEquation("x^2 - 5x + 6 = 0");
    assert.deepEqual(quadratic.solutions, [2, 3]);
    assert.match(quadratic.verification, /\|LHS - RHS\| = 0/);
  });

  it("finds multiple roots for higher-degree polynomials", () => {
    const roots = solveEquation("x^3 - 4x = 0").solutions;
    assert.equal(roots.length, 3);
    assert.ok(Math.abs(roots[0] + 2) < 1e-8);
    assert.ok(Math.abs(roots[1]) < 1e-8);
    assert.ok(Math.abs(roots[2] - 2) < 1e-8);
  });

  it("reports identities and equations without real roots", () => {
    assert.equal(solveEquation("x = x").result, "All real numbers");
    assert.equal(solveEquation("x^2 + 1 = 0").result, "No real solution");
  });

  it("reverses an inequality when dividing by a negative coefficient", () => {
    assert.match(solveLinearInequality("-3x + 2 >= 8"), /x ≤ -2/);
  });

  it("solves and verifies a two-variable linear system", () => {
    const result = solveSystem("x + y = 3\nx - y = 1");
    assert.deepEqual(result.solutions, [2, 1]);
    assert.match(result.verification, /Residuals: 0, 0/);
  });

  it("rejects non-linear systems", () => {
    assert.throws(() => solveSystem("x^2 + y = 3\ny = 1"), /linear equations only/);
  });
});
