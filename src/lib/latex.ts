// Небольшие помощники для обмена между LaTeX-редактором и текстовыми движками.
// Основной путь: MathLive сам отдаёт ASCII-математику через getValue('ascii-math').
// Эти функции нужны только для текстового fallback и старых записей истории.

/** Приводит ASCII-математику MathLive к синтаксису, понятному текстовым движкам. */
export function normalizeAsciiMath(input: string): string {
  return input
    .replace(/∗/g, "*")
    .replace(/[−–]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/\u00a0/g, " ");
}

function readGroup(source: string, start: number): [string, number] {
  let depth = 0;
  for (let index = start; index < source.length; index++) {
    if (source[index] === "{") depth++;
    else if (source[index] === "}") {
      depth--;
      if (depth === 0) return [source.slice(start + 1, index), index + 1];
    }
  }
  return [source.slice(start + 1), source.length];
}

function replaceGroups(source: string, names: string[], render: (...args: string[]) => string) {
  const pattern = new RegExp(`\\\\(?:${names.join("|")})\\s*\\{`, "g");
  let result = source;
  let cursor = 0;
  while (cursor < result.length) {
    const match = pattern.exec(result);
    if (!match || match.index < cursor) break;
    const args: string[] = [];
    let position = match.index + match[0].length;
    const wanted = Math.max(1, render.length);
    for (let index = 0; index < wanted; index++) {
      const [group, next] = readGroup(result, position);
      args.push(group);
      position = next;
      while (/\s/.test(result[position] || "")) position++;
      if (index < wanted - 1) {
        if (result[position] !== "{") break;
        position++;
      }
    }
    if (args.length < wanted) {
      pattern.lastIndex = match.index + match[0].length;
      continue;
    }
    const replacement = render(...args);
    result = result.slice(0, match.index) + replacement + result.slice(position);
    pattern.lastIndex = match.index + replacement.length;
  }
  return result;
}

/** Грубое преобразование LaTeX в синтаксис mathjs для текстового резервного режима. */
export function latexToAscii(input: string): string {
  let source = input
    .replace(/\\placeholder\{\}/g, "")
    .replace(/\\(?:left|right|displaystyle|limits|quad|qquad|,|!|;|:)/g, "")
    .replace(/\\begin\{cases\}/g, "")
    .replace(/\\end\{cases\}/g, "")
    .replace(/\\\\/g, ";");

  source = replaceGroups(source, ["dfrac", "tfrac", "frac"], (a, b) => `((${a})/(${b}))`);
  source = replaceGroups(source, ["sqrt"], (a) => `sqrt(${a})`);
  source = replaceGroups(source, ["overline"], (a) => `(${a})`);
  source = replaceGroups(source, ["mathrm", "mathbf", "text"], (a) => a);

  source = source
    .replace(/\^\{([^{}]*)\}/g, "^($1)")
    .replace(/\^\s*([A-Za-z0-9])/g, "^$1")
    .replace(/_\{([^{}]*)\}/g, "")
    .replace(/\\(?:sin|cos|tan|cot|arcsin|arccos|arctan|sinh|cosh|tanh|exp|lg|ln)\b/g, (match) =>
      match.slice(1) === "lg" ? "log10" : match.slice(1),
    )
    .replace(/\\log_\{([^{}]+)\}/g, "log($1,")
    .replace(/\\log\b/g, "log10")
    .replace(/\\(?:pi|PI)\b/g, "pi")
    .replace(/\\imaginaryI\b/g, "i")
    .replace(/\\mathrm\{e\}/g, "e")
    .replace(/\\infty\b/g, "Infinity")
    .replace(/\\(?:cdot|times)\b/g, "*")
    .replace(/\\(?:le|leq)\b/g, "<=")
    .replace(/\\(?:ge|geq)\b/g, ">=")
    .replace(/\\ne\b/g, "!=")
    .replace(/\\abs\b/g, "abs")
    .replace(/\\\{/g, "")
    .replace(/\\\}/g, "")
    .replace(/[∗−–]/g, (char) => (char === "∗" ? "*" : "-"))
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/\s*;\s*/g, " ; ")
    .replace(/\s+/g, " ")
    .trim();

  // \log_{2}(x) превратилось в log(2,(x) — закрываем скобку аргумента.
  let depth = 0;
  for (const char of source) {
    if (char === "(") depth++;
    else if (char === ")") depth--;
  }
  if (/log\(/.test(source) && depth > 0) source += ")".repeat(depth);
  return source;
}

/** Приводит старые записи истории (обычный текст) к LaTeX для MathLive. */
export function asciiToLatex(input: string): string {
  if (!input || input.includes("\\")) return input;
  return input
    .replace(/<=/g, "\\le ")
    .replace(/>=/g, "\\ge ")
    .replace(/\*/g, "\\cdot ")
    .replace(/([A-Za-z])\^\{?(-?[A-Za-z0-9]+)\}?/g, "$1^{$2}")
    .replace(/\bsqrt\(([^()]*)\)/g, "\\sqrt{$1}")
    .replace(/\bpi\b/g, "\\pi ")
    .trim();
}
