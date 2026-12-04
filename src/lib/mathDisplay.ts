import { math } from "../mathTools";

type Relation = { operator: string; latex: string };

const relations: Relation[] = [
  { operator: "<=", latex: "\\le " },
  { operator: ">=", latex: "\\ge " },
  { operator: "!=", latex: "\\ne " },
  { operator: "==", latex: "=" },
  { operator: "\u2264", latex: "\\le " },
  { operator: "\u2265", latex: "\\ge " },
  { operator: "\u2260", latex: "\\ne " },
  { operator: "\u2248", latex: "\\approx " },
  { operator: "\u2261", latex: "\\equiv " },
  { operator: "\u2208", latex: "\\in " },
  { operator: "\u2209", latex: "\\notin " },
  { operator: "=", latex: "=" },
];

const superscripts: Record<string, string> = {
  "\u2070": "0", "\u00b9": "1", "\u00b2": "2", "\u00b3": "3",
  "\u2074": "4", "\u2075": "5", "\u2076": "6", "\u2077": "7",
  "\u2078": "8", "\u2079": "9", "\u207f": "n", "\u2071": "i",
  "\u207b": "-", "\u207a": "+", "\u207d": "(", "\u207e": ")",
  "\u1d43": "a", "\u1d47": "b",
  "\u1d9c": "c", "\u1d48": "d", "\u1d49": "e", "\u1da0": "f",
  "\u02b0": "h", "\u02b2": "j", "\u1d4f": "k", "\u02e1": "l",
  "\u1d50": "m", "\u02b3": "r", "\u02e2": "s",
  "\u1d57": "t", "\u1d58": "u", "\u1d5b": "v", "\u02b7": "w",
  "\u02e3": "x", "\u02b8": "y", "\u1dbb": "z",
};

const subscripts: Record<string, string> = {
  "\u2080": "0", "\u2081": "1", "\u2082": "2", "\u2083": "3",
  "\u2084": "4", "\u2085": "5", "\u2086": "6", "\u2087": "7",
  "\u2088": "8", "\u2089": "9", "\u2090": "a", "\u2091": "e",
  "\u2092": "o", "\u2093": "x", "\u2095": "h", "\u2096": "k",
  "\u2097": "l", "\u2098": "m", "\u2099": "n", "\u209a": "p",
  "\u209b": "s", "\u209c": "t", "\u208d": "(", "\u208e": ")",
  "\u1d62": "i", "\u1d63": "r", "\u1d64": "u", "\u1d66": "\\beta",
  "\ua700": "c",
};

const vulgarFractions: Record<string, string> = {
  "\u00bc": "1/4", "\u00bd": "1/2", "\u00be": "3/4",
  "\u2153": "1/3", "\u2154": "2/3", "\u2155": "1/5",
  "\u2156": "2/5", "\u2157": "3/5", "\u2158": "4/5",
  "\u2159": "1/6", "\u215a": "5/6", "\u215b": "1/8",
  "\u215c": "3/8", "\u215d": "5/8", "\u215e": "7/8",
};

const greek: Record<string, string> = {
  "\u03b1": "\\alpha", "\u03b2": "\\beta", "\u03b3": "\\gamma",
  "\u03b4": "\\delta", "\u03b5": "\\epsilon", "\u03b8": "\\theta",
  "\u03bb": "\\lambda", "\u03bc": "\\mu", "\u03c0": "\\pi",
  "\u03c1": "\\rho", "\u03c3": "\\sigma", "\u03c4": "\\tau",
  "\u03c6": "\\phi", "\u03c9": "\\omega", "\u03a3": "\\sum",
  "\u2211": "\\sum", "\u222b": "\\int",
};

function splitRelations(source: string): { parts: string[]; operators: string[] } {
  const parts: string[] = [];
  const operators: string[] = [];
  let start = 0;
  let depth = 0;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if ("([{".includes(character)) {
      depth += 1;
      continue;
    }
    if (")]}".includes(character)) {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth !== 0) continue;

    const relation = relations.find(({ operator }) => source.startsWith(operator, index));
    if (!relation) continue;
    parts.push(source.slice(start, index));
    operators.push(relation.latex);
    index += relation.operator.length - 1;
    start = index + 1;
  }

  if (!operators.length) return { parts: [source], operators };
  parts.push(source.slice(start));
  return { parts, operators };
}

function normalizeExpression(source: string): string {
  let normalized = source.trim()
    .replace(/\u222b([\u2090-\u209c])([\u1d43-\u1da0])/g, "integral_$1^$2")
    .replace(/\u221a/g, "sqrt")
    .replace(/\u03c0/g, "pi")
    .replace(/\u221e/g, "Infinity")
    .replace(/[\u00bc-\u00be\u2153-\u215e]/g, (character) => `(${vulgarFractions[character]})`)
    .replace(/\u00d7|\u00b7/g, "*")
    .replace(/\u00f7/g, "/")
    .replace(/\u00b1/g, "pm")
    .replace(/\u2229/g, "cap")
    .replace(/\u222a/g, "cup")
    .replace(/\u03a3|\u2211/g, "sum")
    .replace(/\u222b/g, "integral");

  normalized = normalized.replace(
    /([A-Za-z0-9\u0370-\u03ff])([\u2070\u00b9\u00b2\u00b3\u2074-\u2079\u207f\u2071\u207b\u207a\u1d43\u1d47-\u1d50\u1d57-\u1d5b\u1d9c\u1da0\u1dbb\u02b0\u02b2\u02b3\u02b7\u02b8\u02e1-\u02e3]+)/g,
    (_match, base: string, exponent: string) => {
      const value = [...exponent].map((character) => superscripts[character] || character).join("");
      return `${base}^${/[+-]/.test(value) || /[()]/.test(value) ? `(${value})` : value}`;
    },
  );
  normalized = normalized.replace(
    /(\([^()]*\))([\u2070\u00b9\u00b2\u00b3\u2074-\u2079\u207f\u2071\u207b\u207a\u1d43\u1d47-\u1d50\u1d57-\u1d5b\u1d9c\u1da0\u1dbb\u02b0\u02b2\u02b3\u02b7\u02b8\u02e1-\u02e3]+)/g,
    (_match, base: string, exponent: string) => {
      const value = [...exponent].map((character) => superscripts[character] || character).join("");
      return `${base}^${/[+-]/.test(value) || /[()]/.test(value) ? `(${value})` : value}`;
    },
  );
  normalized = normalized.replace(
    /([A-Za-z0-9])([\u2080-\u209c\u1d62-\u1d66\ua700]+)/g,
    (_match, base: string, subscript: string) =>
      `${base}_${[...subscript].map((character) => subscripts[character] || character).join("")}`,
  );

  return normalized;
}

function cleanTex(tex: string): string {
  let cleaned = tex.replace(/~/g, "");
  for (const [symbol, command] of Object.entries(greek)) {
    cleaned = cleaned.split(symbol).join(`${command} `);
  }
  return cleaned
    .replace(/\{\s+(\\[A-Za-z]+|[A-Za-z])\}/g, "$1")
    .replace(/\\mathrm\{pm\}/g, "\\pm")
    .replace(/\\mathrm\{cap\}/g, "\\cap")
    .replace(/\\mathrm\{cup\}/g, "\\cup")
    .replace(/\\mathrm\{sum\}/g, "\\sum")
    .replace(/\\mathrm\{integral\}/g, "\\int")
    .replace(/\bsum\s*(?=\()/g, "\\sum ")
    .replace(/\\mathrm\{gcd\}/g, "\\gcd")
    .replace(/\\mathrm\{lcm\}/g, "\\operatorname{lcm}")
    .replace(/([A-Za-z])\\_([A-Za-z0-9]+)/g, "$1_{$2}")
    .replace(/\\mathrm\{([A-Za-z])\}/g, "$1")
    .replace(/\\mathrm\{([A-Za-z]+)\\_([A-Za-z0-9]+)\}/g, "$1_{$2}");
}

function fallbackTex(source: string): string {
  let tex = source
    .replace(/[\u00bc-\u00be\u2153-\u215e]/g, (character) => {
      const fraction = vulgarFractions[character];
      return fraction ? `\\frac{${fraction.split("/")[0]}}{${fraction.split("/")[1]}}` : character;
    })
    .replace(/\u222b([\u2090-\u209c])([\u1d43-\u1da0])/g, (_match, lower: string, upper: string) =>
      `\\int_{${subscripts[lower] || lower}}^{${superscripts[upper] || upper}}`,
    )
    .replace(/\u221a\s*\(([^()]*)\)/g, "\\sqrt{$1}")
    .replace(/\u221a([A-Za-z0-9]+)/g, "\\sqrt{$1}")
    .replace(/([A-Za-z0-9])\^\(([^()]*)\)/g, "$1^{$2}")
    .replace(/([A-Za-z0-9])\^([A-Za-z0-9]+)/g, "$1^{$2}")
    .replace(
      /(\([^()]*\))([\u2070\u00b9\u00b2\u00b3\u2074-\u2079\u207f\u2071\u207b\u207a\u1d43\u1d47-\u1d50\u1d57-\u1d5b\u1d9c\u1da0\u1dbb\u02b0\u02b2\u02b3\u02b7\u02b8\u02e1-\u02e3]+)/g,
      (_match, base: string, exponent: string) =>
        `${base}^{${[...exponent].map((character) => superscripts[character] || character).join("")}}`,
    )
    .replace(
      /([A-Za-z0-9])([\u2070\u00b9\u00b2\u00b3\u2074-\u2079\u207f\u2071\u207b\u207a\u1d43\u1d47-\u1d50\u1d57-\u1d5b\u1d9c\u1da0\u1dbb\u02b0\u02b2\u02b3\u02b7\u02b8\u02e1-\u02e3]+)/g,
      (_match, base: string, exponent: string) =>
        `${base}^{${[...exponent].map((character) => superscripts[character] || character).join("")}}`,
    )
    .replace(
      /([A-Za-z0-9])([\u2080-\u209c\u1d62-\u1d66\ua700]+)/g,
      (_match, base: string, subscript: string) =>
        `${base}_{${[...subscript].map((character) => subscripts[character] || character).join("")}}`,
    )
    .replace(/([A-Za-z0-9]+)\s*\/\s*([A-Za-z0-9]+)/g, "\\frac{$1}{$2}")
    .replace(/<=/g, "\\le ")
    .replace(/>=/g, "\\ge ")
    .replace(/!=/g, "\\ne ")
    .replace(/\u2264/g, "\\le ")
    .replace(/\u2265/g, "\\ge ")
    .replace(/\u2260/g, "\\ne ")
    .replace(/\u2248/g, "\\approx ")
    .replace(/\u2261/g, "\\equiv ")
    .replace(/\u2208/g, "\\in ")
    .replace(/\u2209/g, "\\notin ")
    .replace(/\u00b1/g, "\\pm ")
    .replace(/\u2229/g, "\\cap ")
    .replace(/\u222a/g, "\\cup ")
    .replace(/\u00d7|\u00b7/g, "\\cdot ")
    .replace(/\u00f7/g, "/");

  for (const [symbol, command] of Object.entries(greek)) {
    tex = tex.split(symbol).join(`${command} `);
  }
  return tex;
}

export function mathTextToLatex(value: string): string {
  const source = value.trim();
  if (!source) return "";
  if (/\\[A-Za-z]+/.test(source)) return source;
  if (
    source.includes("\u222b") ||
    /[\u00bc-\u00be\u2153-\u215e\u208d\u208e\u1d66\ua700]/.test(source) ||
    /[A-Za-z][\u0370-\u03ff]|[\u0370-\u03ff][A-Za-z]/.test(source)
  ) return fallbackTex(source);

  const { parts, operators } = splitRelations(source);
  const latexParts = parts.map((part) => {
    const normalized = normalizeExpression(part);
    try {
      return cleanTex(math.parse(normalized).toTex());
    } catch {
      return fallbackTex(normalized);
    }
  });

  return latexParts.reduce(
    (result, part, index) => result + (index ? `${operators[index - 1]}${part}` : part),
    "",
  );
}
