import { compileFunction, formatNumber, numericRoots, polynomialFrom, realPolynomialRoots } from "./mathTools";

export type ScienceDomain = "Physics" | "Mathematics" | "Engineering" | "Science";

export type FormulaVariable = {
  symbol: string;
  label: string;
  unit: string;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: boolean;
  integer?: boolean;
};

export type ScienceFormula = {
  id: string;
  domain: ScienceDomain;
  category: string;
  name: string;
  display: string;
  equation: string;
  description: string;
  variables: FormulaVariable[];
  conditions: string;
  example: Record<string, number>;
};

const variable = (symbol: string, label: string, unit: string, minimum?: number, exclusiveMinimum = false, maximum?: number, integer = false): FormulaVariable => ({
  symbol, label, unit, minimum, maximum, exclusiveMinimum, integer,
});

export const SCIENCE_FORMULAS: ScienceFormula[] = [
  {
    id: "kinematics-average-speed", domain: "Physics", category: "Mechanics · Kinematics",
    name: "Average speed", display: "v = s / t", equation: "v = s / t",
    description: "Distance travelled per elapsed time.", variables: [variable("v", "Average speed", "m/s", 0), variable("s", "Distance", "m", 0), variable("t", "Time", "s", 0, true)],
    conditions: "t > 0; speed is non-negative.", example: { s: 100, t: 20 },
  },
  {
    id: "kinematics-acceleration", domain: "Physics", category: "Mechanics · Kinematics",
    name: "Average acceleration", display: "a = (v − v₀) / t", equation: "a = (v - v0) / t",
    description: "Change in velocity over elapsed time.", variables: [variable("a", "Acceleration", "m/s²"), variable("v", "Final velocity", "m/s"), variable("v0", "Initial velocity", "m/s"), variable("t", "Time", "s")],
    conditions: "t > 0; constant average acceleration over the interval.", example: { v: 20, v0: 0, t: 4 },
  },
  {
    id: "kinematics-position", domain: "Physics", category: "Mechanics · Kinematics",
    name: "Uniformly accelerated position", display: "x = x₀ + v₀t + ½at²", equation: "x = x0 + v0*t + 0.5*a*t^2",
    description: "Position under constant acceleration in one dimension.", variables: [variable("x", "Final position", "m"), variable("x0", "Initial position", "m"), variable("v0", "Initial velocity", "m/s"), variable("t", "Time", "s"), variable("a", "Acceleration", "m/s²")],
    conditions: "Acceleration is constant; signed coordinates and velocities are allowed.", example: { x0: 0, v0: 2, t: 3, a: 2 },
  },
  {
    id: "kinematics-torricelli", domain: "Physics", category: "Mechanics · Kinematics",
    name: "Torricelli equation", display: "v² = v₀² + 2as", equation: "v^2 = v0^2 + 2*a*s",
    description: "Relates velocity and displacement without requiring time.", variables: [variable("v", "Final velocity", "m/s"), variable("v0", "Initial velocity", "m/s"), variable("a", "Acceleration", "m/s²"), variable("s", "Displacement", "m")],
    conditions: "Constant acceleration; real solutions require a non-negative radicand when solving for velocity.", example: { v0: 0, a: 2, s: 9 },
  },
  {
    id: "newton-second-law", domain: "Physics", category: "Mechanics · Dynamics",
    name: "Newton's second law", display: "F = ma", equation: "F = m*a",
    description: "Net force equals mass times acceleration.", variables: [variable("F", "Net force", "N"), variable("m", "Mass", "kg", 0, true), variable("a", "Acceleration", "m/s²")],
    conditions: "Classical mechanics; m > 0.", example: { m: 4, a: 3 },
  },
  {
    id: "weight", domain: "Physics", category: "Mechanics · Dynamics",
    name: "Weight near a celestial body", display: "F = mg", equation: "F = m*g",
    description: "Gravitational force for a locally uniform gravitational field.", variables: [variable("F", "Weight", "N"), variable("m", "Mass", "kg"), variable("g", "Gravitational field strength", "m/s²")],
    conditions: "Near Earth's surface g ≈ 9.80665 m/s²; weight is a force, not mass.", example: { m: 2, g: 9.80665 },
  },
  {
    id: "momentum", domain: "Physics", category: "Mechanics · Dynamics",
    name: "Linear momentum", display: "p = mv", equation: "p = m*v",
    description: "Momentum of a point mass moving at velocity v.", variables: [variable("p", "Momentum", "kg·m/s"), variable("m", "Mass", "kg"), variable("v", "Velocity", "m/s")],
    conditions: "Classical definition; relativistic speeds require relativistic momentum.", example: { m: 3, v: 5 },
  },
  {
    id: "friction-kinetic", domain: "Physics", category: "Mechanics · Dynamics",
    name: "Kinetic friction", display: "F = μN", equation: "F = mu*N",
    description: "Magnitude of sliding friction in the Coulomb friction model.", variables: [variable("F", "Friction force magnitude", "N"), variable("mu", "Kinetic friction coefficient", "1"), variable("N", "Normal force", "N")],
    conditions: "Approximate dry-friction model; μ ≥ 0 and N ≥ 0.", example: { mu: 0.25, N: 40 },
  },
  {
    id: "hooke-law", domain: "Physics", category: "Mechanics · Dynamics",
    name: "Hooke's law", display: "F = −kx", equation: "F = -k*x",
    description: "Restoring force of an ideal linear spring.", variables: [variable("F", "Restoring force", "N"), variable("k", "Spring constant", "N/m"), variable("x", "Displacement from equilibrium", "m")],
    conditions: "Valid within the spring's linear elastic range; sign follows the chosen axis.", example: { k: 120, x: 0.05 },
  },
  {
    id: "work-constant-force", domain: "Physics", category: "Mechanics · Energy",
    name: "Work by a constant force", display: "W = Fs cos θ", equation: "W = F*s*cos(theta)",
    description: "Work done by a constant force over a straight displacement.", variables: [variable("W", "Work", "J"), variable("F", "Force magnitude", "N"), variable("s", "Displacement", "m"), variable("theta", "Angle between force and displacement", "rad")],
    conditions: "θ is in radians; force and displacement directions must be defined.", example: { F: 10, s: 3, theta: 0 },
  },
  {
    id: "kinetic-energy", domain: "Physics", category: "Mechanics · Energy",
    name: "Translational kinetic energy", display: "Eₖ = ½mv²", equation: "E = 0.5*m*v^2",
    description: "Kinetic energy of a non-relativistic point mass.", variables: [variable("E", "Kinetic energy", "J", 0), variable("m", "Mass", "kg", 0, true), variable("v", "Speed", "m/s", 0)],
    conditions: "Classical approximation; use relativistic energy near the speed of light.", example: { m: 2, v: 5 },
  },
  {
    id: "gravitational-potential", domain: "Physics", category: "Mechanics · Energy",
    name: "Gravitational potential energy", display: "Eₚ = mgh", equation: "E = m*g*h",
    description: "Change in gravitational potential energy in a uniform field.", variables: [variable("E", "Potential energy change", "J"), variable("m", "Mass", "kg"), variable("g", "Gravitational field strength", "m/s²"), variable("h", "Vertical height change", "m")],
    conditions: "Near-surface, uniform-field approximation; the zero of potential is arbitrary.", example: { m: 2, g: 9.80665, h: 3 },
  },
  {
    id: "spring-energy", domain: "Physics", category: "Mechanics · Energy",
    name: "Elastic potential energy", display: "E = ½kx²", equation: "E = 0.5*k*x^2",
    description: "Energy stored in an ideal linear spring.", variables: [variable("E", "Elastic energy", "J", 0), variable("k", "Spring constant", "N/m", 0, true), variable("x", "Extension or compression", "m")],
    conditions: "Ideal linear spring within its elastic range.", example: { k: 100, x: 0.2 },
  },
  {
    id: "power-average", domain: "Physics", category: "Mechanics · Energy",
    name: "Average power", display: "P = W / t", equation: "P = W/t",
    description: "Work transferred per unit time.", variables: [variable("P", "Average power", "W"), variable("W", "Work", "J"), variable("t", "Elapsed time", "s", 0, true)],
    conditions: "t > 0.", example: { W: 600, t: 30 },
  },
  {
    id: "pressure", domain: "Physics", category: "Mechanics · Fluids",
    name: "Pressure", display: "p = F / A", equation: "p = F/A",
    description: "Normal force distributed over an area.", variables: [variable("p", "Pressure", "Pa"), variable("F", "Normal force", "N"), variable("A", "Area", "m²", 0, true)],
    conditions: "A > 0; force is the component normal to the surface.", example: { F: 100, A: 0.02 },
  },
  {
    id: "density", domain: "Physics", category: "Mechanics · Fluids",
    name: "Mass density", display: "ρ = m / V", equation: "rho = m/V",
    description: "Mass per unit volume.", variables: [variable("rho", "Density", "kg/m³"), variable("m", "Mass", "kg", 0), variable("V", "Volume", "m³", 0, true)],
    conditions: "V > 0; for non-uniform materials this is average density.", example: { m: 2, V: 0.001 },
  },
  {
    id: "hydrostatic-pressure", domain: "Physics", category: "Mechanics · Fluids",
    name: "Hydrostatic pressure difference", display: "Δp = ρgh", equation: "dp = rho*g*h",
    description: "Pressure increase with depth in a static fluid.", variables: [variable("dp", "Pressure difference", "Pa"), variable("rho", "Fluid density", "kg/m³"), variable("g", "Gravitational field strength", "m/s²"), variable("h", "Depth difference", "m")],
    conditions: "Uniform-density fluid at rest; does not include surface pressure.", example: { rho: 1000, g: 9.80665, h: 2 },
  },
  {
    id: "archimedes", domain: "Physics", category: "Mechanics · Fluids",
    name: "Archimedes' principle", display: "Fᵦ = ρgV", equation: "Fb = rho*g*V",
    description: "Buoyant force equals the weight of displaced fluid.", variables: [variable("Fb", "Buoyant force", "N"), variable("rho", "Fluid density", "kg/m³"), variable("g", "Gravitational field strength", "m/s²"), variable("V", "Displaced volume", "m³")],
    conditions: "V is the immersed displaced volume.", example: { rho: 1000, g: 9.80665, V: 0.002 },
  },
  {
    id: "wave-speed", domain: "Physics", category: "Waves",
    name: "Wave speed", display: "v = λf", equation: "v = lambda*f",
    description: "Wave propagation speed from wavelength and frequency.", variables: [variable("v", "Wave speed", "m/s"), variable("lambda", "Wavelength", "m"), variable("f", "Frequency", "Hz")],
    conditions: "For a periodic wave in a uniform medium.", example: { lambda: 0.68, f: 500 },
  },
  {
    id: "frequency-period", domain: "Physics", category: "Oscillations",
    name: "Frequency and period", display: "f = 1 / T", equation: "f = 1/T",
    description: "Frequency is the reciprocal of the period.", variables: [variable("f", "Frequency", "Hz", 0), variable("T", "Period", "s", 0, true)],
    conditions: "T > 0.", example: { T: 0.02 },
  },
  {
    id: "angular-frequency", domain: "Physics", category: "Oscillations",
    name: "Angular frequency", display: "ω = 2πf", equation: "omega = 2*pi*f",
    description: "Angular frequency corresponding to cyclic frequency.", variables: [variable("omega", "Angular frequency", "rad/s"), variable("f", "Frequency", "Hz")],
    conditions: "f is cycles per second.", example: { f: 50 },
  },
  {
    id: "pendulum-period", domain: "Physics", category: "Oscillations",
    name: "Simple pendulum period", display: "T = 2π√(l / g)", equation: "T = 2*pi*sqrt(l/g)",
    description: "Small-angle period of an ideal simple pendulum.", variables: [variable("T", "Period", "s", 0, true), variable("l", "Pendulum length", "m", 0, true), variable("g", "Gravitational field strength", "m/s²", 0, true)],
    conditions: "Small oscillation angle; massless string and point bob; l > 0 and g > 0.", example: { l: 1, g: 9.80665 },
  },
  {
    id: "ideal-gas", domain: "Physics", category: "Thermodynamics",
    name: "Ideal gas law", display: "pV = nRT", equation: "p*V = n*R*T",
    description: "Equation of state for a dilute ideal gas.", variables: [variable("p", "Absolute pressure", "Pa", 0, true), variable("V", "Volume", "m³", 0, true), variable("n", "Amount of substance", "mol", 0, true), variable("R", "Gas constant", "J/(mol·K)", 0, true), variable("T", "Absolute temperature", "K", 0, true)],
    conditions: "Use absolute pressure and temperature; R = 8.314462618 J/(mol·K).", example: { V: 0.024, n: 1, R: 8.314462618, T: 300 },
  },
  {
    id: "heat-capacity", domain: "Physics", category: "Thermodynamics",
    name: "Sensible heat", display: "Q = mcΔT", equation: "Q = m*c*dT",
    description: "Heat transfer for a temperature change without a phase change.", variables: [variable("Q", "Heat transferred", "J"), variable("m", "Mass", "kg"), variable("c", "Specific heat capacity", "J/(kg·K)"), variable("dT", "Temperature change", "K")],
    conditions: "Specific heat capacity is treated as constant over the temperature interval.", example: { m: 1, c: 4184, dT: 10 },
  },
  {
    id: "carnot-efficiency", domain: "Physics", category: "Thermodynamics",
    name: "Carnot engine efficiency", display: "η = 1 − T₍c₎ / T₍h₎", equation: "eta = 1 - Tc/Th",
    description: "Maximum efficiency for a reversible engine between two reservoirs.", variables: [variable("eta", "Thermal efficiency", "1"), variable("Tc", "Cold-reservoir temperature", "K"), variable("Th", "Hot-reservoir temperature", "K")],
    conditions: "Th > Tc > 0; temperatures must be in kelvin.", example: { Tc: 300, Th: 600 },
  },
  {
    id: "coulomb-force", domain: "Physics", category: "Electricity · Electrostatics",
    name: "Coulomb force magnitude", display: "F = k|q₁q₂| / r²", equation: "F = k*abs(q1*q2)/r^2",
    description: "Electrostatic force magnitude between two point charges in vacuum.", variables: [variable("F", "Force magnitude", "N"), variable("k", "Coulomb constant", "N·m²/C²"), variable("q1", "First charge", "C"), variable("q2", "Second charge", "C"), variable("r", "Separation", "m")],
    conditions: "Point charges; r > 0; k ≈ 8.9875517923×10⁹ N·m²/C².", example: { k: 8987551792.3, q1: 1e-6, q2: 2e-6, r: 0.1 },
  },
  {
    id: "ohms-law", domain: "Physics", category: "Electricity · Circuits",
    name: "Ohm's law", display: "V = IR", equation: "V = I*R",
    description: "Voltage-current relationship for an ohmic component at fixed conditions.", variables: [variable("V", "Voltage", "V"), variable("I", "Current", "A"), variable("R", "Resistance", "Ω")],
    conditions: "Applies to ohmic elements; component parameters may vary with temperature or operating point.", example: { I: 0.02, R: 220 },
  },
  {
    id: "electric-power", domain: "Physics", category: "Electricity · Circuits",
    name: "Electrical power", display: "P = VI", equation: "P = V*I",
    description: "Instantaneous power for the passive sign convention; also average DC power.", variables: [variable("P", "Power", "W"), variable("V", "Voltage", "V"), variable("I", "Current", "A")],
    conditions: "For AC, use instantaneous values or RMS values with the appropriate power factor.", example: { V: 12, I: 0.5 },
  },
  {
    id: "capacitor-energy", domain: "Physics", category: "Electricity · Circuits",
    name: "Capacitor energy", display: "E = ½CV²", equation: "E = 0.5*C*V^2",
    description: "Energy stored in an ideal linear capacitor.", variables: [variable("E", "Stored energy", "J"), variable("C", "Capacitance", "F"), variable("V", "Voltage", "V")],
    conditions: "Ideal capacitor; C ≥ 0.", example: { C: 0.001, V: 12 },
  },
  {
    id: "snells-law", domain: "Physics", category: "Optics",
    name: "Snell's law", display: "n₁ sin θ₁ = n₂ sin θ₂", equation: "n1*sin(theta1) = n2*sin(theta2)",
    description: "Refraction at an interface between two transparent media.", variables: [variable("n1", "Incident refractive index", "1"), variable("theta1", "Incident angle", "rad"), variable("n2", "Transmitted refractive index", "1"), variable("theta2", "Refracted angle", "rad")],
    conditions: "Angles measured from the surface normal in radians; total internal reflection may prevent a real transmitted angle.", example: { theta1: 0.5235987756, n2: 1.5, theta2: 0.3398369095 },
  },
  {
    id: "photon-energy", domain: "Physics", category: "Modern Physics",
    name: "Photon energy", display: "E = hf", equation: "E = h*f",
    description: "Energy of a photon with frequency f.", variables: [variable("E", "Photon energy", "J"), variable("h", "Planck constant", "J·s"), variable("f", "Frequency", "Hz")],
    conditions: "h = 6.62607015×10⁻³⁴ J·s.", example: { h: 6.62607015e-34, f: 5e14 },
  },
  {
    id: "mass-energy", domain: "Physics", category: "Modern Physics",
    name: "Mass-energy equivalence", display: "E = mc²", equation: "E = m*c^2",
    description: "Rest energy equivalent of mass m.", variables: [variable("E", "Rest energy", "J"), variable("m", "Mass", "kg"), variable("c", "Speed of light", "m/s")],
    conditions: "For rest energy; c = 299792458 m/s.", example: { m: 0.001, c: 299792458 },
  },
  {
    id: "percent", domain: "Mathematics", category: "Arithmetic · Algebra",
    name: "Percentage", display: "p = 100a / b", equation: "p = 100*a/b",
    description: "Expresses part a as a percentage of whole b.", variables: [variable("p", "Percentage", "%"), variable("a", "Part", "1"), variable("b", "Whole", "1")],
    conditions: "b ≠ 0; the ratio is dimensionless.", example: { a: 25, b: 80 },
  },
  {
    id: "arithmetic-mean", domain: "Mathematics", category: "Statistics",
    name: "Arithmetic mean of two values", display: "m = (a + b) / 2", equation: "m = (a+b)/2",
    description: "Mean of two numeric observations.", variables: [variable("m", "Arithmetic mean", "same as a and b"), variable("a", "First value", "1"), variable("b", "Second value", "1")],
    conditions: "For a list of n values, divide their sum by n.", example: { a: 4, b: 10 },
  },
  {
    id: "linear-slope", domain: "Mathematics", category: "Functions · Analytic Geometry",
    name: "Slope through two points", display: "m = (y₂ − y₁) / (x₂ − x₁)", equation: "m = (y2-y1)/(x2-x1)",
    description: "Slope of the unique line through two points with different x-coordinates.", variables: [variable("m", "Slope", "1"), variable("x1", "First x-coordinate", "1"), variable("y1", "First y-coordinate", "1"), variable("x2", "Second x-coordinate", "1"), variable("y2", "Second y-coordinate", "1")],
    conditions: "x₂ ≠ x₁; vertical lines have undefined slope.", example: { x1: 1, y1: 2, x2: 4, y2: 8 },
  },
  {
    id: "distance-2d", domain: "Mathematics", category: "Geometry · Analytic Geometry",
    name: "Distance between two 2D points", display: "d = √((x₂ − x₁)² + (y₂ − y₁)²)", equation: "d = sqrt((x2-x1)^2+(y2-y1)^2)",
    description: "Euclidean distance between two points in the plane.", variables: [variable("d", "Distance", "same as coordinate units"), variable("x1", "First x-coordinate", "1"), variable("y1", "First y-coordinate", "1"), variable("x2", "Second x-coordinate", "1"), variable("y2", "Second y-coordinate", "1")],
    conditions: "Coordinates must use the same length units on both axes.", example: { x1: 0, y1: 0, x2: 3, y2: 4 },
  },
  {
    id: "pythagorean", domain: "Mathematics", category: "Geometry",
    name: "Pythagorean theorem", display: "c² = a² + b²", equation: "c^2 = a^2+b^2",
    description: "Relates the sides of a right triangle.", variables: [variable("a", "First leg", "m", 0), variable("b", "Second leg", "m", 0), variable("c", "Hypotenuse", "m", 0)],
    conditions: "a, b are perpendicular legs; side lengths are non-negative.", example: { b: 4, c: 5 },
  },
  {
    id: "circle-area", domain: "Mathematics", category: "Geometry",
    name: "Circle area", display: "A = πr²", equation: "A = pi*r^2",
    description: "Area enclosed by a circle of radius r.", variables: [variable("A", "Area", "m²", 0), variable("r", "Radius", "m", 0)],
    conditions: "r ≥ 0.", example: { r: 2 },
  },
  {
    id: "circle-circumference", domain: "Mathematics", category: "Geometry",
    name: "Circle circumference", display: "C = 2πr", equation: "C = 2*pi*r",
    description: "Distance around a circle.", variables: [variable("C", "Circumference", "m", 0), variable("r", "Radius", "m", 0)],
    conditions: "r ≥ 0.", example: { r: 2 },
  },
  {
    id: "triangle-area", domain: "Mathematics", category: "Geometry",
    name: "Triangle area", display: "A = ½bh", equation: "A = 0.5*b*h",
    description: "Area of a triangle from a base and its perpendicular height.", variables: [variable("A", "Area", "m²"), variable("b", "Base", "m"), variable("h", "Perpendicular height", "m")],
    conditions: "b ≥ 0 and h ≥ 0.", example: { b: 6, h: 4 },
  },
  {
    id: "quadratic-discriminant", domain: "Mathematics", category: "Algebra · Equations",
    name: "Quadratic discriminant", display: "D = b² − 4ac", equation: "D = b^2-4*a*c",
    description: "Determines the number and type of roots of ax² + bx + c = 0.", variables: [variable("D", "Discriminant", "coefficient-dependent"), variable("a", "Quadratic coefficient", "1"), variable("b", "Linear coefficient", "1"), variable("c", "Constant coefficient", "1")],
    conditions: "a ≠ 0; D > 0 gives two real roots, D = 0 one repeated real root, D < 0 a complex pair.", example: { a: 1, b: -5, c: 6 },
  },
  {
    id: "quadratic-roots", domain: "Mathematics", category: "Algebra · Equations",
    name: "Quadratic equation roots", display: "x = (−b ± √D) / (2a)", equation: "x = (-b + sqrt(b^2-4*a*c))/(2*a)",
    description: "Calculates the plus-branch root of ax² + bx + c = 0; the second branch is also shown when real.", variables: [variable("x", "Root (+ branch)", "1"), variable("a", "Quadratic coefficient", "1"), variable("b", "Linear coefficient", "1"), variable("c", "Constant coefficient", "1")],
    conditions: "a ≠ 0; real roots require b² − 4ac ≥ 0. The − branch is not included in this single-output equation.", example: { a: 1, b: -5, c: 6 },
  },
  {
    id: "arithmetic-sequence", domain: "Mathematics", category: "Sequences",
    name: "Arithmetic sequence term", display: "aₙ = a₁ + (n − 1)d", equation: "an = a1+(n-1)*d",
    description: "Term n of a sequence with common difference d.", variables: [variable("an", "Nth term", "1"), variable("a1", "First term", "1"), variable("n", "Term index", "1", 1, false, undefined, true), variable("d", "Common difference", "1")],
    conditions: "n is a positive integer.", example: { a1: 2, n: 5, d: 3 },
  },
  {
    id: "geometric-sequence", domain: "Mathematics", category: "Sequences",
    name: "Geometric sequence term", display: "aₙ = a₁q⁽ⁿ⁻¹⁾", equation: "an = a1*q^(n-1)",
    description: "Term n of a sequence with common ratio q.", variables: [variable("an", "Nth term", "1"), variable("a1", "First term", "1"), variable("n", "Term index", "1", 1, false, undefined, true), variable("q", "Common ratio", "1")],
    conditions: "n is a positive integer.", example: { a1: 3, n: 4, q: 2 },
  },
  {
    id: "trig-sine-rule", domain: "Mathematics", category: "Trigonometry",
    name: "Sine rule (one side)", display: "\\frac{a}{\\sin A} = \\frac{b}{\\sin B}", equation: "a/sin(A) = b/sin(B)",
    description: "Relates two sides and their opposite angles in a triangle.", variables: [variable("a", "Side opposite angle A", "m"), variable("A", "Angle opposite side a", "rad"), variable("b", "Side opposite angle B", "m"), variable("B", "Angle opposite side b", "rad")],
    conditions: "A and B are in radians; the equation can admit supplementary-angle solutions.", example: { b: 10, A: 0.5235987756, B: 0.7853981634 },
  },
  {
    id: "matrix-determinant-2x2", domain: "Mathematics", category: "Linear Algebra",
    name: "2×2 determinant", display: "det(A) = ad − bc", equation: "det = a*d-b*c",
    description: "Determinant of a two-by-two matrix [[a,b],[c,d]].", variables: [variable("det", "Determinant", "1"), variable("a", "Entry (1,1)", "1"), variable("b", "Entry (1,2)", "1"), variable("c", "Entry (2,1)", "1"), variable("d", "Entry (2,2)", "1")],
    conditions: "A is a square 2×2 matrix; determinant zero means non-invertible.", example: { a: 1, b: 2, c: 3, d: 4 },
  },
  {
    id: "conditional-probability", domain: "Mathematics", category: "Probability",
    name: "Conditional probability", display: "P(A|B) = P(A∩B) / P(B)", equation: "pAB = pA*pBgivenA/pB",
    description: "Bayes' rule written as a product relationship for conditional probabilities.", variables: [variable("pAB", "P(A ∩ B)", "1"), variable("pA", "P(A)", "1"), variable("pBgivenA", "P(B | A)", "1"), variable("pB", "P(B)", "1")],
    conditions: "All probabilities lie in [0,1]; pB > 0.", example: { pA: 0.2, pBgivenA: 0.5, pB: 0.4 },
  },
  {
    id: "series-resistance", domain: "Engineering", category: "Electronics · Circuits",
    name: "Series resistance", display: "Rₑq = R₁ + R₂", equation: "Req = R1+R2",
    description: "Equivalent resistance of two ideal resistors connected in series.", variables: [variable("Req", "Equivalent resistance", "Ω"), variable("R1", "First resistance", "Ω"), variable("R2", "Second resistance", "Ω")],
    conditions: "Ideal two-terminal resistors in series; extend by summing all resistances.", example: { R1: 220, R2: 330 },
  },
  {
    id: "parallel-resistance", domain: "Engineering", category: "Electronics · Circuits",
    name: "Parallel resistance", display: "1/Rₑq = 1/R₁ + 1/R₂", equation: "1/Req = 1/R1+1/R2",
    description: "Equivalent resistance of two ideal resistors in parallel.", variables: [variable("Req", "Equivalent resistance", "Ω"), variable("R1", "First resistance", "Ω"), variable("R2", "Second resistance", "Ω")],
    conditions: "R₁, R₂ > 0 for passive resistors.", example: { R1: 1000, R2: 1000 },
  },
  {
    id: "rc-time-constant", domain: "Engineering", category: "Electronics · Transients",
    name: "RC time constant", display: "τ = RC", equation: "tau = R*C",
    description: "Characteristic time of a first-order RC circuit.", variables: [variable("tau", "Time constant", "s"), variable("R", "Resistance", "Ω"), variable("C", "Capacitance", "F")],
    conditions: "Ideal lumped first-order circuit; R, C > 0.", example: { R: 10000, C: 0.00001 },
  },
  {
    id: "rc-cutoff", domain: "Engineering", category: "Electronics · Filters",
    name: "RC cutoff frequency", display: "f₍c₎ = 1 / (2πRC)", equation: "fc = 1/(2*pi*R*C)",
    description: "−3 dB corner frequency of a first-order RC low-pass or high-pass filter.", variables: [variable("fc", "Cutoff frequency", "Hz"), variable("R", "Resistance", "Ω"), variable("C", "Capacitance", "F")],
    conditions: "Ideal first-order RC filter; R, C > 0.", example: { R: 10000, C: 1e-8 },
  },
  {
    id: "led-resistor", domain: "Engineering", category: "Electronics · Components",
    name: "LED series resistor estimate", display: "R = (Vₛ − V₍f₎) / I", equation: "R = (Vs-Vf)/I",
    description: "First-order resistor estimate for an LED driven from a DC supply.", variables: [variable("R", "Series resistance", "Ω"), variable("Vs", "Supply voltage", "V"), variable("Vf", "LED forward voltage", "V"), variable("I", "Target LED current", "A")],
    conditions: "Vs > Vf and I > 0; choose a standard resistor above the computed value and verify LED and resistor power ratings. This is not a nonlinear LED model.", example: { Vs: 5, Vf: 2, I: 0.01 },
  },
  {
    id: "voltage-divider", domain: "Engineering", category: "Electronics · Circuits",
    name: "Unloaded voltage divider", display: "Vₒᵤₜ = Vᵢₙ R₂ / (R₁ + R₂)", equation: "Vout = Vin*R2/(R1+R2)",
    description: "Output voltage across R₂ in a two-resistor divider.", variables: [variable("Vout", "Output voltage", "V"), variable("Vin", "Input voltage", "V"), variable("R1", "Upper resistance", "Ω"), variable("R2", "Lower resistance", "Ω")],
    conditions: "No output load; R₁ + R₂ ≠ 0.", example: { Vin: 12, R1: 10000, R2: 10000 },
  },
  {
    id: "ac-angular-frequency", domain: "Engineering", category: "Electronics · AC",
    name: "AC angular frequency", display: "ω = 2πf", equation: "omega = 2*pi*f",
    description: "Angular frequency of a sinusoidal electrical signal.", variables: [variable("omega", "Angular frequency", "rad/s"), variable("f", "Frequency", "Hz")],
    conditions: "f ≥ 0.", example: { f: 60 },
  },
  {
    id: "capacitive-reactance", domain: "Engineering", category: "Electronics · AC",
    name: "Capacitive reactance magnitude", display: "X꜀ = 1 / (2πfC)", equation: "Xc = 1/(2*pi*f*C)",
    description: "Magnitude of ideal capacitor reactance for sinusoidal steady state.", variables: [variable("Xc", "Capacitive reactance", "Ω"), variable("f", "Frequency", "Hz"), variable("C", "Capacitance", "F")],
    conditions: "f > 0 and C > 0; this is a magnitude, not complex impedance.", example: { f: 1000, C: 1e-6 },
  },
  {
    id: "inductive-reactance", domain: "Engineering", category: "Electronics · AC",
    name: "Inductive reactance magnitude", display: "Xₗ = 2πfL", equation: "Xl = 2*pi*f*L",
    description: "Magnitude of ideal inductor reactance for sinusoidal steady state.", variables: [variable("Xl", "Inductive reactance", "Ω"), variable("f", "Frequency", "Hz"), variable("L", "Inductance", "H")],
    conditions: "Ideal inductor and sinusoidal steady state.", example: { f: 1000, L: 0.01 },
  },
  {
    id: "mechanical-stress", domain: "Engineering", category: "Mechanics · Design",
    name: "Normal stress", display: "σ = F / A", equation: "sigma = F/A",
    description: "Average normal force divided by cross-sectional area.", variables: [variable("sigma", "Normal stress", "Pa"), variable("F", "Axial force", "N"), variable("A", "Cross-sectional area", "m²")],
    conditions: "Uniform stress approximation; A > 0.", example: { F: 1000, A: 0.0001 },
  },
  {
    id: "strain", domain: "Engineering", category: "Mechanics · Design",
    name: "Engineering strain", display: "ε = ΔL / L₀", equation: "epsilon = dL/L0",
    description: "Change in length relative to original length.", variables: [variable("epsilon", "Engineering strain", "1"), variable("dL", "Length change", "m"), variable("L0", "Original length", "m")],
    conditions: "L₀ > 0; small-strain approximation is commonly used in linear elasticity.", example: { dL: 0.001, L0: 1 },
  },
  {
    id: "young-modulus", domain: "Engineering", category: "Mechanics · Design",
    name: "Young's modulus (linear elastic)", display: "σ = Eε", equation: "sigma = E*epsilon",
    description: "Linear relation between uniaxial stress and strain in an elastic material.", variables: [variable("sigma", "Normal stress", "Pa"), variable("E", "Young's modulus", "Pa"), variable("epsilon", "Engineering strain", "1")],
    conditions: "Linear-elastic regime and uniaxial loading.", example: { E: 200e9, epsilon: 0.0005 },
  },
  {
    id: "beam-second-moment", domain: "Engineering", category: "Mechanics · Design",
    name: "Rectangular section second moment", display: "I = bh³ / 12", equation: "I = b*h^3/12",
    description: "Second moment of area for a rectangle about its centroidal axis parallel to width b.", variables: [variable("I", "Second moment of area", "m⁴"), variable("b", "Width", "m"), variable("h", "Section height", "m")],
    conditions: "The axis is through the centroid and parallel to b; swapping axes swaps b and h.", example: { b: 0.04, h: 0.08 },
  },
  {
    id: "rotational-power", domain: "Engineering", category: "Mechanics · Machines",
    name: "Rotational mechanical power", display: "P = τω", equation: "P = tau*omega",
    description: "Mechanical power transmitted by torque at angular velocity.", variables: [variable("P", "Power", "W"), variable("tau", "Torque", "N·m"), variable("omega", "Angular velocity", "rad/s")],
    conditions: "Torque component along the rotation axis; angular velocity in rad/s.", example: { tau: 2, omega: 150 },
  },
  {
    id: "motor-torque", domain: "Engineering", category: "Robotics · Actuators",
    name: "Ideal DC motor torque", display: "τ = KₜI", equation: "tau = Kt*I",
    description: "Torque-current relationship for an ideal DC motor below saturation.", variables: [variable("tau", "Motor torque", "N·m"), variable("Kt", "Torque constant", "N·m/A"), variable("I", "Armature current", "A")],
    conditions: "Ideal linear motor model; ignores saturation, friction, and thermal limits.", example: { Kt: 0.05, I: 2 },
  },
  {
    id: "wheel-linear-speed", domain: "Engineering", category: "Robotics · Motion",
    name: "Wheel linear speed", display: "v = ωr", equation: "v = omega*r",
    description: "Linear speed at the rim of a rolling wheel.", variables: [variable("v", "Linear speed", "m/s"), variable("omega", "Angular speed", "rad/s"), variable("r", "Wheel radius", "m")],
    conditions: "Rolling without slip; omega in rad/s.", example: { omega: 10, r: 0.05 },
  },
  {
    id: "ultrasonic-distance", domain: "Engineering", category: "Robotics · Sensors",
    name: "Ultrasonic time-of-flight distance", display: "d = vt / 2", equation: "d = v*t/2",
    description: "Distance estimated from round-trip sound travel time.", variables: [variable("d", "Distance to target", "m"), variable("v", "Sound speed", "m/s"), variable("t", "Round-trip travel time", "s")],
    conditions: "Stationary sensor and target; sound speed depends on medium and temperature.", example: { v: 343, t: 0.01 },
  },
  {
    id: "battery-runtime", domain: "Engineering", category: "Robotics · Power",
    name: "Ideal battery runtime estimate", display: "t = C / I", equation: "t = C/I",
    description: "First-order runtime estimate from charge capacity and average current.", variables: [variable("t", "Runtime", "h"), variable("C", "Capacity", "Ah"), variable("I", "Average current", "A")],
    conditions: "C is in ampere-hours and result is in hours; ignores rate effects, cutoff voltage, losses, and aging; I > 0.", example: { C: 2, I: 0.5 },
  },
  {
    id: "specific-heat", domain: "Physics", category: "Thermodynamics · Heat",
    name: "Sensible heat", display: "Q = mcΔT", equation: "Q = m*c*deltaT",
    description: "Heat transferred when a body's temperature changes without a phase change.", variables: [variable("Q", "Heat energy", "J"), variable("m", "Mass", "kg", 0, true), variable("c", "Specific heat capacity", "J/(kg·K)", 0, true), variable("deltaT", "Temperature change", "K")],
    conditions: "Assumes approximately constant specific heat capacity and no phase transition.", example: { m: 2, c: 4184, deltaT: 10 },
  },
  {
    id: "latent-heat", domain: "Physics", category: "Thermodynamics · Heat",
    name: "Latent heat", display: "Q = mL", equation: "Q = m*L",
    description: "Energy associated with a phase change at approximately constant temperature.", variables: [variable("Q", "Heat energy", "J"), variable("m", "Mass", "kg", 0, true), variable("L", "Specific latent heat", "J/kg", 0)],
    conditions: "Use the latent heat for the specified material and phase transition.", example: { m: 0.5, L: 334000 },
  },
  {
    id: "pendulum-period-small-angle", domain: "Physics", category: "Oscillations · Mechanics",
    name: "Simple pendulum period", display: "T = 2π√(l/g)", equation: "T = 2*pi*sqrt(l/g)",
    description: "Approximate period of a simple pendulum for small angular oscillations.", variables: [variable("T", "Period", "s", 0, true), variable("l", "Pendulum length", "m", 0, true), variable("g", "Gravitational acceleration", "m/s²", 0, true)],
    conditions: "Small-angle approximation; ideal point bob and massless inextensible string.", example: { l: 1, g: 9.80665 },
  },
  {
    id: "wave-speed-acoustics", domain: "Physics", category: "Waves · Acoustics",
    name: "Wave speed", display: "v = fλ", equation: "v = f*lambda",
    description: "Wave propagation speed equals frequency times wavelength.", variables: [variable("v", "Wave speed", "m/s", 0), variable("f", "Frequency", "Hz", 0, true), variable("lambda", "Wavelength", "m", 0, true)],
    conditions: "Frequency and wavelength must describe the same wave in the same medium.", example: { f: 440, lambda: 0.78 },
  },
  {
    id: "centripetal-acceleration", domain: "Physics", category: "Mechanics · Circular motion",
    name: "Centripetal acceleration", display: "a = v²/r", equation: "a = v^2/r",
    description: "Radial acceleration for motion along a circular path.", variables: [variable("a", "Centripetal acceleration", "m/s²", 0), variable("v", "Tangential speed", "m/s", 0), variable("r", "Path radius", "m", 0, true)],
    conditions: "Circular-path model; r > 0.", example: { v: 12, r: 4 },
  },
  {
    id: "centripetal-force", domain: "Physics", category: "Mechanics · Circular motion",
    name: "Centripetal force", display: "F = mv²/r", equation: "F = m*v^2/r",
    description: "Net inward radial force required for circular motion at constant speed.", variables: [variable("F", "Radial net force", "N", 0), variable("m", "Mass", "kg", 0, true), variable("v", "Speed", "m/s", 0), variable("r", "Radius", "m", 0, true)],
    conditions: "Point-mass model; F is the magnitude of the net radial force.", example: { m: 2, v: 5, r: 2 },
  },
  {
    id: "buoyant-force", domain: "Physics", category: "Fluids · Hydrostatics",
    name: "Archimedes' buoyant force", display: "Fᵦ = ρgV", equation: "Fb = rho*g*V",
    description: "Buoyant force equals the weight of displaced fluid.", variables: [variable("Fb", "Buoyant force", "N", 0), variable("rho", "Fluid density", "kg/m³", 0, true), variable("g", "Gravitational acceleration", "m/s²", 0, true), variable("V", "Displaced volume", "m³", 0)],
    conditions: "Static fluid with locally uniform density and gravitational field.", example: { rho: 1000, g: 9.80665, V: 0.002 },
  },
  {
    id: "hydrostatic-pressure-gauge", domain: "Physics", category: "Fluids · Hydrostatics",
    name: "Hydrostatic gauge pressure", display: "p = ρgh", equation: "p = rho*g*h",
    description: "Gauge pressure increase with depth in a fluid at rest.", variables: [variable("p", "Gauge pressure", "Pa", 0), variable("rho", "Fluid density", "kg/m³", 0, true), variable("g", "Gravitational acceleration", "m/s²", 0, true), variable("h", "Depth", "m", 0)],
    conditions: "Incompressible fluid approximation; does not include surface atmospheric pressure.", example: { rho: 1000, g: 9.80665, h: 3 },
  },
  {
    id: "volumetric-flow", domain: "Engineering", category: "Fluids · Flow",
    name: "Volumetric flow rate", display: "Q = Av", equation: "Q = A*v",
    description: "Volume flow rate for a uniform velocity profile across a section.", variables: [variable("Q", "Volumetric flow rate", "m³/s", 0), variable("A", "Cross-sectional area", "m²", 0, true), variable("v", "Mean flow velocity", "m/s", 0)],
    conditions: "Uses mean velocity normal to the flow area; A > 0.", example: { A: 0.01, v: 2 },
  },
  {
    id: "ideal-gas-state", domain: "Physics", category: "Thermodynamics · Gas laws",
    name: "Ideal gas law", display: "pV = nRT", equation: "p*V = n*R*T",
    description: "State equation for an ideal gas using absolute pressure and temperature.", variables: [variable("p", "Absolute pressure", "Pa", 0, true), variable("V", "Volume", "m³", 0, true), variable("n", "Amount of substance", "mol", 0, true), variable("R", "Molar gas constant", "J/(mol·K)", 0, true), variable("T", "Absolute temperature", "K", 0, true)],
    conditions: "Ideal-gas approximation; use absolute pressure and Kelvin. R = 8.31446261815324 J/(mol·K).", example: { V: 0.024, n: 1, R: 8.31446261815324, T: 293.15 },
  },
  {
    id: "ohms-law-dc", domain: "Engineering", category: "Electrical · DC circuits",
    name: "Ohm's law", display: "V = IR", equation: "V = I*R",
    description: "Voltage across an ohmic component is current multiplied by resistance.", variables: [variable("V", "Voltage", "V"), variable("I", "Current", "A"), variable("R", "Resistance", "Ω", 0, true)],
    conditions: "Ohmic component under conditions where its resistance is approximately constant.", example: { I: 0.25, R: 220 },
  },
  {
    id: "electrical-power", domain: "Engineering", category: "Electrical · DC circuits",
    name: "Electrical power", display: "P = VI", equation: "P = V*I",
    description: "Instantaneous or DC electrical power using voltage and current with consistent sign convention.", variables: [variable("P", "Electrical power", "W"), variable("V", "Voltage", "V"), variable("I", "Current", "A")],
    conditions: "For AC circuits, use real power and the appropriate power-factor relation.", example: { V: 12, I: 2 },
  },
  {
    id: "joule-heating", domain: "Engineering", category: "Electrical · DC circuits",
    name: "Joule heating in a resistor", display: "Q = I²Rt", equation: "Q = I^2*R*t",
    description: "Electrical energy dissipated as heat by an ideal resistor under constant current.", variables: [variable("Q", "Heat energy", "J", 0), variable("I", "Current", "A"), variable("R", "Resistance", "Ω", 0), variable("t", "Time", "s", 0)],
    conditions: "Constant current and resistance over the interval; Q is non-negative in the passive resistor model.", example: { I: 2, R: 10, t: 5 },
  },
  {
    id: "parallel-resistors", domain: "Engineering", category: "Electrical · DC circuits",
    name: "Two resistors in parallel", display: "1/Rₑq = 1/R₁ + 1/R₂", equation: "1/R = 1/R1 + 1/R2",
    description: "Equivalent resistance of two ideal resistors connected in parallel.", variables: [variable("R", "Equivalent resistance", "Ω", 0, true), variable("R1", "First resistance", "Ω", 0, true), variable("R2", "Second resistance", "Ω", 0, true)],
    conditions: "Both resistances are positive and connected across the same two nodes.", example: { R1: 100, R2: 200 },
  },
  {
    id: "voltage-divider-loaded", domain: "Engineering", category: "Electrical · DC circuits",
    name: "Unloaded voltage divider", display: "Vout = Vin · R₂/(R₁ + R₂)", equation: "Vout = Vin*R2/(R1+R2)",
    description: "Output voltage at the junction of two series resistors with no load connected.", variables: [variable("Vout", "Output voltage", "V"), variable("Vin", "Input voltage", "V"), variable("R1", "Upper resistance", "Ω", 0), variable("R2", "Lower resistance", "Ω", 0)],
    conditions: "Ideal source, positive resistances, and negligible load current.", example: { Vin: 12, R1: 1000, R2: 2000 },
  },
  {
    id: "capacitor-charge", domain: "Engineering", category: "Electrical · Components",
    name: "Capacitor charge", display: "Q = CV", equation: "Q = C*V",
    description: "Stored charge on an ideal capacitor at voltage V.", variables: [variable("Q", "Charge", "C"), variable("C", "Capacitance", "F", 0, true), variable("V", "Voltage", "V")],
    conditions: "Linear ideal capacitor; Q denotes charge magnitude on one plate.", example: { C: 0.0001, V: 5 },
  },
  {
    id: "capacitive-reactance-ac", domain: "Engineering", category: "Electrical · AC circuits",
    name: "Capacitive reactance", display: "Xc = 1/(2πfC)", equation: "Xc = 1/(2*pi*f*C)",
    description: "Magnitude of the reactance of an ideal capacitor in sinusoidal steady state.", variables: [variable("Xc", "Capacitive reactance", "Ω", 0), variable("f", "Frequency", "Hz", 0, true), variable("C", "Capacitance", "F", 0, true)],
    conditions: "Sinusoidal steady-state model; f > 0 and C > 0.", example: { f: 50, C: 0.00001 },
  },
  {
    id: "inductive-reactance-ac", domain: "Engineering", category: "Electrical · AC circuits",
    name: "Inductive reactance", display: "XL = 2πfL", equation: "XL = 2*pi*f*L",
    description: "Magnitude of the reactance of an ideal inductor in sinusoidal steady state.", variables: [variable("XL", "Inductive reactance", "Ω", 0), variable("f", "Frequency", "Hz", 0, true), variable("L", "Inductance", "H", 0, true)],
    conditions: "Sinusoidal steady-state model; f > 0 and L > 0.", example: { f: 50, L: 0.1 },
  },
  {
    id: "three-phase-power", domain: "Engineering", category: "Electrical · Three-phase",
    name: "Balanced three-phase real power", display: "P = √3 · VL · IL · cosφ", equation: "P = sqrt(3)*V*I*cos(phi)",
    description: "Real power in a balanced three-phase system using line-to-line voltage and line current.", variables: [variable("P", "Real power", "W"), variable("V", "Line voltage", "V"), variable("I", "Line current", "A"), variable("phi", "Power-factor angle", "rad")],
    conditions: "Balanced sinusoidal system; phi is in radians; V is line-to-line RMS voltage.", example: { V: 400, I: 10, phi: 0.35 },
  },
  {
    id: "thermal-expansion", domain: "Engineering", category: "Thermal · Materials",
    name: "Linear thermal expansion", display: "ΔL = αL₀ΔT", equation: "dL = alpha*L0*deltaT",
    description: "Approximate change in length for a uniform temperature change.", variables: [variable("dL", "Length change", "m"), variable("alpha", "Linear expansion coefficient", "1/K"), variable("L0", "Original length", "m", 0), variable("deltaT", "Temperature change", "K")],
    conditions: "Small temperature interval and approximately constant expansion coefficient.", example: { alpha: 0.000012, L0: 2, deltaT: 50 },
  },
  {
    id: "reynolds-number", domain: "Engineering", category: "Fluids · Flow",
    name: "Reynolds number", display: "Re = ρvD/μ", equation: "Re = rho*v*D/mu",
    description: "Dimensionless ratio of inertial to viscous effects in a flow.", variables: [variable("Re", "Reynolds number", "1", 0), variable("rho", "Fluid density", "kg/m³", 0, true), variable("v", "Mean velocity", "m/s", 0), variable("D", "Characteristic diameter", "m", 0, true), variable("mu", "Dynamic viscosity", "Pa·s", 0, true)],
    conditions: "Use consistent SI units and a characteristic length appropriate to the geometry.", example: { rho: 1000, v: 1, D: 0.02, mu: 0.001 },
  },
  {
    id: "darcy-weisbach", domain: "Engineering", category: "Fluids · Pipe flow",
    name: "Darcy–Weisbach pressure loss", display: "Δp = f(L/D)(ρv²/2)", equation: "deltaP = f*(L/D)*(rho*v^2/2)",
    description: "Pressure loss from wall friction in a straight pipe using the Darcy friction factor.", variables: [variable("deltaP", "Pressure loss", "Pa", 0), variable("f", "Darcy friction factor", "1", 0), variable("L", "Pipe length", "m", 0), variable("D", "Pipe inner diameter", "m", 0, true), variable("rho", "Fluid density", "kg/m³", 0, true), variable("v", "Mean velocity", "m/s", 0)],
    conditions: "Straight, full pipe with a defined Darcy friction factor; excludes local fittings and elevation changes.", example: { f: 0.025, L: 20, D: 0.05, rho: 998, v: 1.5 },
  },
  {
    id: "molarity", domain: "Science", category: "Chemistry · Solutions",
    name: "Molar concentration", display: "c = n/V", equation: "c = n/V",
    description: "Amount of dissolved substance per solution volume.", variables: [variable("c", "Molar concentration", "mol/L", 0), variable("n", "Amount of substance", "mol", 0), variable("V", "Solution volume", "L", 0, true)],
    conditions: "Volume is the final solution volume in litres, not solvent volume.", example: { n: 0.5, V: 1 },
  },
  {
    id: "ph-concentration", domain: "Science", category: "Chemistry · Acids and bases",
    name: "pH from hydrogen-ion concentration", display: "pH = −log₁₀[H⁺]", equation: "pH = -log10(H)",
    description: "Ideal concentration-based pH approximation from hydrogen-ion concentration in mol/L.", variables: [variable("pH", "pH value", "1"), variable("H", "Hydrogen-ion concentration", "mol/L", 0, true)],
    conditions: "Introductory approximation; thermodynamic pH is defined using hydrogen-ion activity, not concentration alone.", example: { H: 0.00001 },
  },
  {
    id: "bending-stress", domain: "Engineering", category: "Mechanics · Strength of materials",
    name: "Elastic bending stress", display: "σ = My/I", equation: "sigma = M*y/I",
    description: "Normal bending stress at distance y from the neutral axis for a prismatic beam in elastic bending.", variables: [variable("sigma", "Bending stress", "Pa"), variable("M", "Bending moment", "N·m"), variable("y", "Distance from neutral axis", "m", 0), variable("I", "Second moment of area", "m⁴", 0, true)],
    conditions: "Linear elastic beam theory; verify section, boundary conditions, load cases, and applicable design code.", example: { M: 500, y: 0.05, I: 0.00001 },
  },
  {
    id: "factor-of-safety", domain: "Engineering", category: "Mechanics · Design",
    name: "Factor of safety", display: "n = σᵧ/σₐ", equation: "n = sigmaY/sigmaApplied",
    description: "Ratio of a specified yield strength to a calculated applied stress.", variables: [variable("n", "Factor of safety", "1", 0), variable("sigmaY", "Yield strength", "Pa", 0, true), variable("sigmaApplied", "Applied stress", "Pa", 0, true)],
    conditions: "A simplified comparison only; actual design criteria depend on failure modes, reliability, codes, and load combinations.", example: { sigmaY: 250e6, sigmaApplied: 100e6 },
  },
  {
    id: "coulombs-law", domain: "Physics", category: "Electricity · Electrostatics",
    name: "Coulomb force magnitude", display: "F = k|q₁q₂|/r²", equation: "F = k*abs(q1*q2)/r^2",
    description: "Magnitude of the electrostatic force between two point charges in vacuum.", variables: [variable("F", "Force magnitude", "N", 0), variable("k", "Coulomb constant", "N·m²/C²", 0, true), variable("q1", "First charge", "C"), variable("q2", "Second charge", "C"), variable("r", "Separation", "m", 0, true)],
    conditions: "Point charges in vacuum; direction is attractive for unlike signs and repulsive for like signs.", example: { k: 8.9875517923e9, q1: 0.000001, q2: 0.000002, r: 0.1 },
  },
  {
    id: "lorentz-magnetic-force", domain: "Physics", category: "Electricity · Magnetism",
    name: "Magnetic force on a moving charge", display: "F = |q|vB sinθ", equation: "F = abs(q)*v*B*sin(theta)",
    description: "Magnitude of the magnetic component of the Lorentz force on a moving point charge.", variables: [variable("F", "Magnetic force", "N", 0), variable("q", "Charge", "C"), variable("v", "Speed", "m/s", 0), variable("B", "Magnetic flux density", "T", 0), variable("theta", "Angle between velocity and field", "rad")],
    conditions: "theta is in radians; force magnitude is non-negative.", example: { q: 0.000001, v: 1000, B: 0.2, theta: 1.57079632679 },
  },
];

export type UnitDefinition = { name: string; symbol: string; scale: number; offset?: number };
export type UnitGroup = { category: string; units: UnitDefinition[] };

export const UNIT_GROUPS: UnitGroup[] = [
  { category: "Length", units: [{ name: "metre", symbol: "m", scale: 1 }, { name: "kilometre", symbol: "km", scale: 1000 }, { name: "centimetre", symbol: "cm", scale: 0.01 }, { name: "millimetre", symbol: "mm", scale: 0.001 }, { name: "inch", symbol: "in", scale: 0.0254 }, { name: "foot", symbol: "ft", scale: 0.3048 }, { name: "mile", symbol: "mi", scale: 1609.344 }] },
  { category: "Area", units: [{ name: "square metre", symbol: "m²", scale: 1 }, { name: "square centimetre", symbol: "cm²", scale: 1e-4 }, { name: "hectare", symbol: "ha", scale: 10000 }, { name: "acre", symbol: "ac", scale: 4046.8564224 }] },
  { category: "Volume", units: [{ name: "cubic metre", symbol: "m³", scale: 1 }, { name: "litre", symbol: "L", scale: 0.001 }, { name: "millilitre", symbol: "mL", scale: 1e-6 }, { name: "US gallon", symbol: "gal", scale: 0.003785411784 }] },
  { category: "Mass", units: [{ name: "kilogram", symbol: "kg", scale: 1 }, { name: "gram", symbol: "g", scale: 0.001 }, { name: "milligram", symbol: "mg", scale: 1e-6 }, { name: "tonne", symbol: "t", scale: 1000 }, { name: "pound", symbol: "lb", scale: 0.45359237 }] },
  { category: "Time", units: [{ name: "second", symbol: "s", scale: 1 }, { name: "millisecond", symbol: "ms", scale: 0.001 }, { name: "minute", symbol: "min", scale: 60 }, { name: "hour", symbol: "h", scale: 3600 }, { name: "day", symbol: "d", scale: 86400 }] },
  { category: "Speed", units: [{ name: "metre per second", symbol: "m/s", scale: 1 }, { name: "kilometre per hour", symbol: "km/h", scale: 1 / 3.6 }, { name: "mile per hour", symbol: "mph", scale: 0.44704 }, { name: "knot", symbol: "kn", scale: 0.5144444444 }] },
  { category: "Acceleration", units: [{ name: "metre per second squared", symbol: "m/s²", scale: 1 }, { name: "standard gravity", symbol: "g₀", scale: 9.80665 }] },
  { category: "Force", units: [{ name: "newton", symbol: "N", scale: 1 }, { name: "kilonewton", symbol: "kN", scale: 1000 }, { name: "pound-force", symbol: "lbf", scale: 4.4482216153 }] },
  { category: "Energy", units: [{ name: "joule", symbol: "J", scale: 1 }, { name: "kilojoule", symbol: "kJ", scale: 1000 }, { name: "calorie", symbol: "cal", scale: 4.184 }, { name: "kilowatt-hour", symbol: "kWh", scale: 3600000 }, { name: "electronvolt", symbol: "eV", scale: 1.602176634e-19 }] },
  { category: "Power", units: [{ name: "watt", symbol: "W", scale: 1 }, { name: "kilowatt", symbol: "kW", scale: 1000 }, { name: "horsepower", symbol: "hp", scale: 745.6998716 }] },
  { category: "Pressure", units: [{ name: "pascal", symbol: "Pa", scale: 1 }, { name: "kilopascal", symbol: "kPa", scale: 1000 }, { name: "bar", symbol: "bar", scale: 100000 }, { name: "atmosphere", symbol: "atm", scale: 101325 }, { name: "pound per square inch", symbol: "psi", scale: 6894.757293 }] },
  { category: "Temperature", units: [{ name: "kelvin", symbol: "K", scale: 1 }, { name: "degree Celsius", symbol: "°C", scale: 1, offset: 273.15 }, { name: "degree Fahrenheit", symbol: "°F", scale: 5 / 9, offset: 255.3722222222 }] },
  { category: "Charge", units: [{ name: "coulomb", symbol: "C", scale: 1 }, { name: "milliampere-hour", symbol: "mAh", scale: 3.6 }, { name: "ampere-hour", symbol: "Ah", scale: 3600 }] },
  { category: "Current", units: [{ name: "ampere", symbol: "A", scale: 1 }, { name: "milliampere", symbol: "mA", scale: 0.001 }, { name: "microampere", symbol: "μA", scale: 1e-6 }] },
  { category: "Voltage", units: [{ name: "volt", symbol: "V", scale: 1 }, { name: "millivolt", symbol: "mV", scale: 0.001 }, { name: "kilovolt", symbol: "kV", scale: 1000 }] },
  { category: "Resistance", units: [{ name: "ohm", symbol: "Ω", scale: 1 }, { name: "kilohm", symbol: "kΩ", scale: 1000 }, { name: "megohm", symbol: "MΩ", scale: 1e6 }] },
  { category: "Capacitance", units: [{ name: "farad", symbol: "F", scale: 1 }, { name: "millifarad", symbol: "mF", scale: 1e-3 }, { name: "microfarad", symbol: "μF", scale: 1e-6 }, { name: "nanofarad", symbol: "nF", scale: 1e-9 }] },
  { category: "Inductance", units: [{ name: "henry", symbol: "H", scale: 1 }, { name: "millihenry", symbol: "mH", scale: 1e-3 }, { name: "microhenry", symbol: "μH", scale: 1e-6 }] },
  { category: "Magnetic induction", units: [{ name: "tesla", symbol: "T", scale: 1 }, { name: "millitesla", symbol: "mT", scale: 1e-3 }, { name: "gauss", symbol: "G", scale: 1e-4 }] },
  { category: "Frequency", units: [{ name: "hertz", symbol: "Hz", scale: 1 }, { name: "kilohertz", symbol: "kHz", scale: 1000 }, { name: "megahertz", symbol: "MHz", scale: 1e6 }, { name: "gigahertz", symbol: "GHz", scale: 1e9 }] },
  { category: "Angle", units: [{ name: "radian", symbol: "rad", scale: 1 }, { name: "degree", symbol: "°", scale: Math.PI / 180 }, { name: "turn", symbol: "turn", scale: 2 * Math.PI }] },
  { category: "Dimensionless", units: [{ name: "decimal fraction", symbol: "1", scale: 1 }, { name: "percent", symbol: "%", scale: 0.01 }] },
];

export function convertUnit(value: number, from: UnitDefinition, to: UnitDefinition) {
  if (!Number.isFinite(value)) throw new Error("Enter a finite number.");
  const baseValue = value * from.scale + (from.offset || 0);
  return (baseValue - (to.offset || 0)) / to.scale;
}

export type FormulaSolution = {
  unknown: string;
  roots: number[];
  steps: string[];
  method: string;
};

function replaceIdentifier(expression: string, identifier: string, replacement: string) {
  const escaped = identifier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return expression.replace(new RegExp(`(^|[^A-Za-z0-9_])${escaped}(?=$|[^A-Za-z0-9_])`, "g"), `$1(${replacement})`);
}

export function solveScienceFormula(formula: ScienceFormula, unknown: string, supplied: Record<string, number>): FormulaSolution {
  if (!formula.variables.some((item) => item.symbol === unknown)) throw new Error("Choose an unknown that belongs to this formula.");
  for (const item of formula.variables) {
    if (item.symbol === unknown) continue;
    if (!Number.isFinite(supplied[item.symbol])) throw new Error(`Enter a finite value for ${item.symbol}.`);
    if (item.minimum !== undefined && (item.exclusiveMinimum ? supplied[item.symbol] <= item.minimum : supplied[item.symbol] < item.minimum)) {
      throw new Error(`${item.label} must be ${item.exclusiveMinimum ? "greater than" : "at least"} ${item.minimum}.`);
    }
    if (item.maximum !== undefined && supplied[item.symbol] > item.maximum) throw new Error(`${item.label} must be at most ${item.maximum}.`);
    if (item.integer && !Number.isInteger(supplied[item.symbol])) throw new Error(`${item.label} must be an integer.`);
  }

  const sides = formula.equation.split("=");
  if (sides.length !== 2) throw new Error("This formula must be written as one equation.");
  const substituted = sides.map((side) => formula.variables
    .filter((item) => item.symbol !== unknown)
    .reduce((current, item) => replaceIdentifier(current, item.symbol, String(supplied[item.symbol])), side));
  const difference = `${substituted[0]} - (${substituted[1]})`;
  const expression = replaceIdentifier(difference, unknown, "x");
  const steps = [`Substitute known values into ${formula.display}.`, `Solve ${difference} = 0 for ${unknown}.`];
  const coefficients = polynomialFrom(expression);
  let roots: number[];
  let method: string;

  if (coefficients) {
    while (coefficients.length > 1 && Math.abs(coefficients.at(-1) || 0) < 1e-12) coefficients.pop();
    const degree = coefficients.length - 1;
    if (degree === 0) {
      if (Math.abs(coefficients[0]) < 1e-10) throw new Error("The inputs make this equation an identity; the unknown is not uniquely determined.");
      throw new Error("The supplied values are inconsistent with this equation; no real solution exists.");
    }
    if (degree === 1) {
      roots = [-coefficients[0] / coefficients[1]];
      method = "Exact linear rearrangement";
    } else if (degree === 2) {
      const [constant, linear, quadratic] = coefficients;
      const discriminant = linear * linear - 4 * quadratic * constant;
      const tolerance = 1e-12 * Math.max(1, linear * linear, Math.abs(4 * quadratic * constant));
      if (discriminant < -tolerance) throw new Error("No real solution exists for these values (the discriminant is negative).");
      const radical = Math.sqrt(Math.max(0, discriminant));
      roots = radical <= Math.sqrt(tolerance)
        ? [-linear / (2 * quadratic)]
        : [(-linear - radical) / (2 * quadratic), (-linear + radical) / (2 * quadratic)];
      method = "Exact quadratic solution";
    } else {
      roots = realPolynomialRoots(coefficients, -1e6, 1e6);
      method = "Numerical polynomial root isolation on [−1,000,000, 1,000,000]";
    }
  } else {
    const fn = compileFunction(expression);
    roots = numericRoots(fn, -1e4, 1e4, 12000);
    method = "Numerical bracketing on [−10,000, 10,000]";
    if (!roots.length) throw new Error("No real root was detected in the numeric search interval [−10,000, 10,000]. The equation may have a root outside this interval or a root without a sign change.");
  }

  roots = roots.filter((root) => Number.isFinite(root)).sort((left, right) => left - right)
    .filter((root, index, list) => index === 0 || Math.abs(root - list[index - 1]) > 1e-7 * Math.max(1, Math.abs(root)));
  const unknownVariable = formula.variables.find((item) => item.symbol === unknown)!;
  roots = roots.filter((root) =>
    (unknownVariable.minimum === undefined || (unknownVariable.exclusiveMinimum ? root > unknownVariable.minimum : root >= unknownVariable.minimum))
    && (unknownVariable.maximum === undefined || root <= unknownVariable.maximum)
    && (!unknownVariable.integer || Math.abs(root - Math.round(root)) < 1e-8));
  if (!roots.length) throw new Error("No real solution satisfies the selected variable's physical range.");
  const fn = compileFunction(expression);
  roots = roots.filter((root) => {
    const residual = fn(root);
    return Number.isFinite(residual) && Math.abs(residual) <= 1e-7 * Math.max(1, Math.abs(root));
  });
  if (!roots.length) throw new Error("The numerical solution did not pass substitution verification.");
  steps.push(...roots.map((root, index) => `Solution ${index + 1}: ${unknown} = ${formatNumber(root, 10)}; substitution residual = ${formatNumber(fn(root), 3)}.`));
  return { unknown, roots, steps, method };
}
