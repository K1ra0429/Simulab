// Данные портированы из собранного Math Lab (math-lab (4).html).
// Шаблоны уравнений и палитра символов для редактора формул.

export type EquationType = {
  id: string;
  group: "Уравнения" | "Системы" | "Неравенства";
  title: string;
  hint: string;
  latex: string;
  mode?: string;
};

export const EQUATION_GROUPS = ["Уравнения", "Системы", "Неравенства"] as const;

export const EQUATION_TYPES: EquationType[] = [
  {
    "id": "free",
    "group": "Уравнения",
    "title": "Свой ввод",
    "hint": "Пустое поле — любое уравнение, система или неравенство",
    "latex": ""
  },
  {
    "id": "linear",
    "group": "Уравнения",
    "title": "Линейное",
    "hint": "ax + b = 0, дробные коэффициенты",
    "latex": "\\frac{x}{2}+3=\\frac{2x}{3}-1"
  },
  {
    "id": "quadratic",
    "group": "Уравнения",
    "title": "Квадратное",
    "hint": "Дискриминант, корни, комплексные корни",
    "latex": "2x^{2}-8x+6=0"
  },
  {
    "id": "incomplete",
    "group": "Уравнения",
    "title": "Неполное квадратное",
    "hint": "b = 0 или c = 0",
    "latex": "x^{2}-4x=0"
  },
  {
    "id": "biquadratic",
    "group": "Уравнения",
    "title": "Биквадратное",
    "hint": "Замена t = x²",
    "latex": "x^{4}-5x^{2}+4=0"
  },
  {
    "id": "cubic",
    "group": "Уравнения",
    "title": "Кубическое и высших степеней",
    "hint": "Разложение на множители, численные корни",
    "latex": "x^{3}-6x^{2}+11x-6=0"
  },
  {
    "id": "fractional",
    "group": "Уравнения",
    "title": "Дробно-рациональное",
    "hint": "ОДЗ и проверка корней",
    "latex": "\\frac{x+2}{x-3}=2"
  },
  {
    "id": "irrational",
    "group": "Уравнения",
    "title": "Иррациональное",
    "hint": "Корни, посторонние корни",
    "latex": "\\sqrt{x+7}=x+1"
  },
  {
    "id": "modulus",
    "group": "Уравнения",
    "title": "С модулем",
    "hint": "Раскрытие модулей по знаку",
    "latex": "\\left|x-2\\right|=3"
  },
  {
    "id": "exp",
    "group": "Уравнения",
    "title": "Показательное",
    "hint": "aˣ = b",
    "latex": "2^{x+1}=\\frac{1}{4}"
  },
  {
    "id": "log",
    "group": "Уравнения",
    "title": "Логарифмическое",
    "hint": "ОДЗ по аргументам логарифмов",
    "latex": "\\log_{2}(x+1)=3"
  },
  {
    "id": "trig",
    "group": "Уравнения",
    "title": "Тригонометрическое",
    "hint": "Общее решение и корни на [0; 2π]",
    "latex": "2\\sin x=1"
  },
  {
    "id": "param",
    "group": "Уравнения",
    "title": "С параметром",
    "hint": "Решаем относительно x, остальные буквы — параметры",
    "latex": "ax^{2}+bx+c=0"
  },
  {
    "id": "multi",
    "group": "Уравнения",
    "title": "С несколькими переменными",
    "hint": "Выражаем x через остальные",
    "latex": "x^{2}+y^{2}=25"
  },
  {
    "id": "complex",
    "group": "Уравнения",
    "title": "Комплексные корни",
    "hint": "Корни в комплексных числах",
    "latex": "z^{2}+4=0"
  },
  {
    "id": "dioph",
    "group": "Уравнения",
    "title": "В целых числах (диофантово)",
    "hint": "Целочисленные решения",
    "latex": "3x+5y=11",
    "mode": "int"
  },
  {
    "id": "ode",
    "group": "Уравнения",
    "title": "Дифференциальное",
    "hint": "y′ = f(x, y), y″ …",
    "latex": "y'+y=x"
  },
  {
    "id": "sys2",
    "group": "Системы",
    "title": "Линейная система 2×2",
    "hint": "Метод Гаусса",
    "latex": "\\begin{cases}2x+3y=12\\\\x-y=1\\end{cases}"
  },
  {
    "id": "sys3",
    "group": "Системы",
    "title": "Линейная система 3×3",
    "hint": "Три неизвестных x, y, z",
    "latex": "\\begin{cases}x+y+z=6\\\\x-y=0\\\\2z=4\\end{cases}"
  },
  {
    "id": "sysnl",
    "group": "Системы",
    "title": "Нелинейная система",
    "hint": "Подстановка и проверка",
    "latex": "\\begin{cases}x^{2}+y^{2}=25\\\\x-y=1\\end{cases}"
  },
  {
    "id": "sysq",
    "group": "Системы",
    "title": "Система квадратных уравнений",
    "hint": "Две параболы, парабола и прямая",
    "latex": "\\begin{cases}x^{2}+y=3\\\\x+y=1\\end{cases}"
  },
  {
    "id": "sysfrac",
    "group": "Системы",
    "title": "Система дробных уравнений",
    "hint": "ОДЗ знаменателей",
    "latex": "\\begin{cases}\\frac{1}{x}+\\frac{1}{y}=1\\\\x-y=0\\end{cases}"
  },
  {
    "id": "sysrad",
    "group": "Системы",
    "title": "Система с корнями и модулями",
    "hint": "Проверка решений подстановкой",
    "latex": "\\begin{cases}\\left|x\\right|+y=3\\\\x-y=1\\end{cases}"
  },
  {
    "id": "ineq1",
    "group": "Неравенства",
    "title": "Линейное неравенство",
    "hint": "ax + b < c",
    "latex": "2x+3<9"
  },
  {
    "id": "ineq2",
    "group": "Неравенства",
    "title": "Квадратное неравенство",
    "hint": "Метод интервалов",
    "latex": "x^{2}-4>0"
  },
  {
    "id": "ineqf",
    "group": "Неравенства",
    "title": "Дробно-рациональное неравенство",
    "hint": "Знаки по интервалам",
    "latex": "\\frac{x-1}{x+2}\\ge 0"
  },
  {
    "id": "ineqm",
    "group": "Неравенства",
    "title": "Неравенство с модулем",
    "hint": "|f(x)| < a",
    "latex": "\\left|x-1\\right|<3"
  },
  {
    "id": "ineqe",
    "group": "Неравенства",
    "title": "Показательное / логарифмическое",
    "hint": "aˣ > b, log < c",
    "latex": "2^{x}>8"
  },
  {
    "id": "ineqi",
    "group": "Неравенства",
    "title": "Иррациональное неравенство",
    "hint": "√f(x) > a",
    "latex": "\\sqrt{x+1}>2"
  },
  {
    "id": "ineqs",
    "group": "Неравенства",
    "title": "Система неравенств",
    "hint": "Пересечение решений",
    "latex": "\\begin{cases}x>1\\\\x<5\\end{cases}"
  }
];

export type PaletteItem = [label: string, latex: string, title: string];
export type PaletteGroup = { name: string; items: PaletteItem[] };

export const EQUATION_PALETTE: PaletteGroup[] = [
  {
    "name": "Структура",
    "items": [
      [
        "a/b",
        "\\frac{\\placeholder{}}{\\placeholder{}}",
        "Дробь"
      ],
      [
        "xⁿ",
        "^{\\placeholder{}}",
        "Степень"
      ],
      [
        "x²",
        "^{2}",
        "Квадрат"
      ],
      [
        "x³",
        "^{3}",
        "Куб"
      ],
      [
        "√",
        "\\sqrt{\\placeholder{}}",
        "Квадратный корень"
      ],
      [
        "ⁿ√",
        "\\sqrt[\\placeholder{}]{\\placeholder{}}",
        "Корень любой степени"
      ],
      [
        "|x|",
        "\\left|\\placeholder{}\\right|",
        "Модуль"
      ],
      [
        "( )",
        "\\left(\\placeholder{}\\right)",
        "Скобки"
      ],
      [
        "xₙ",
        "_{\\placeholder{}}",
        "Индекс"
      ]
    ]
  },
  {
    "name": "Системы",
    "items": [
      [
        "система 2",
        "\\begin{cases}\\placeholder{}\\\\\\placeholder{}\\end{cases}",
        "Система из двух уравнений"
      ],
      [
        "система 3",
        "\\begin{cases}\\placeholder{}\\\\\\placeholder{}\\\\\\placeholder{}\\end{cases}",
        "Система из трёх уравнений"
      ]
    ]
  },
  {
    "name": "Функции",
    "items": [
      [
        "sin",
        "\\sin\\left(\\placeholder{}\\right)",
        "Синус"
      ],
      [
        "cos",
        "\\cos\\left(\\placeholder{}\\right)",
        "Косинус"
      ],
      [
        "tg",
        "\\tan\\left(\\placeholder{}\\right)",
        "Тангенс"
      ],
      [
        "ctg",
        "\\cot\\left(\\placeholder{}\\right)",
        "Котангенс"
      ],
      [
        "arcsin",
        "\\arcsin\\left(\\placeholder{}\\right)",
        "Арксинус"
      ],
      [
        "ln",
        "\\ln\\left(\\placeholder{}\\right)",
        "Натуральный логарифм"
      ],
      [
        "lg",
        "\\lg\\left(\\placeholder{}\\right)",
        "Десятичный логарифм"
      ],
      [
        "log_a",
        "\\log_{\\placeholder{}}\\left(\\placeholder{}\\right)",
        "Логарифм по основанию a"
      ],
      [
        "eˣ",
        "\\mathrm{e}^{\\placeholder{}}",
        "Экспонента"
      ]
    ]
  },
  {
    "name": "Символы",
    "items": [
      [
        "π",
        "\\pi",
        "Число пи"
      ],
      [
        "e",
        "\\mathrm{e}",
        "Число Эйлера"
      ],
      [
        "∞",
        "\\infty",
        "Бесконечность"
      ],
      [
        "i",
        "\\imaginaryI",
        "Мнимая единица"
      ],
      [
        "=",
        "=",
        "Равно"
      ],
      [
        "<",
        "<",
        "Меньше"
      ],
      [
        ">",
        ">",
        "Больше"
      ],
      [
        "≤",
        "\\le",
        "Меньше или равно"
      ],
      [
        "≥",
        "\\ge",
        "Больше или равно"
      ],
      [
        "·",
        "\\cdot",
        "Умножить"
      ],
      [
        "x",
        "x",
        "Переменная x"
      ],
      [
        "y",
        "y",
        "Переменная y"
      ],
      [
        "z",
        "z",
        "Переменная z"
      ]
    ]
  }
];
