import re, json, math
import sympy as sp
from sympy import (Symbol, Integer, sqrt, Abs, S, Poly, fraction, together, factor, expand, simplify,
                    latex, pi, oo, Interval, Union, FiniteSet, Intersection, Matrix, linsolve, nsimplify)
from sympy.parsing.sympy_parser import parse_expr, standard_transformations, implicit_multiplication_application

TR = standard_transformations + (implicit_multiplication_application,)
LD = {n: Symbol(n) for n in 'SNQO'}
LD.update({'log10': lambda a: sp.log(a, 10), 'ctg': sp.cot, 'tg': sp.tan})
FUN = {'sin': 'sin', 'cos': 'cos', 'tan': 'tan', 'tg': 'tan', 'cot': 'cot', 'ctg': 'cot', 'sec': 'sec', 'csc': 'csc',
       'arcsin': 'asin', 'arccos': 'acos', 'arctan': 'atan', 'ln': 'log', 'lg': 'log10', 'log': 'log10',
       'exp': 'exp', 'sinh': 'sinh', 'cosh': 'cosh', 'tanh': 'tanh'}
INEQ = ('<', '>', '<=', '>=')


# ---------------------------------------------------------------- LaTeX -> SymPy
def skip(s, j):
    while j < len(s) and s[j] == ' ':
        j += 1
    return j


def grp(s, i):
    d = 0
    for k in range(i, len(s)):
        if s[k] == '{':
            d += 1
        elif s[k] == '}':
            d -= 1
            if d == 0:
                return s[i + 1:k], k + 1
    raise ValueError('Не закрыта фигурная скобка')


def conv(s):
    s = re.sub(r'(?<![A-Za-z\\])e(?=\s*\^)', 'E', s)
    out, i, n = [], 0, len(s)
    while i < n:
        c = s[i]
        if c == '\\':
            name = re.match(r'\\([A-Za-z]+|.)', s[i:]).group(1)
            j = i + 1 + len(name)
            if name in ('frac', 'dfrac', 'tfrac'):
                a, j = grp(s, skip(s, j)); b, j = grp(s, skip(s, j))
                out.append('((%s)/(%s))' % (conv(a), conv(b)))
            elif name == 'sqrt':
                if s[j:j + 1] == '[':
                    k = s.index(']', j); idx = s[j + 1:k]; a, j = grp(s, skip(s, k + 1))
                    out.append('((%s)**(1/(%s)))' % (conv(a), conv(idx)))
                else:
                    a, j = grp(s, skip(s, j)); out.append('sqrt(%s)' % conv(a))
            elif name == 'log' and s[j:j + 1] == '_':
                j += 1
                if s[j] == '{':
                    b, j = grp(s, j)
                else:
                    b = s[j]; j += 1
                j = skip(s, j)
                if s[j:j + 1] == '(' or s[j:j + 6] == '\\left(':
                    if s[j:j + 6] == '\\left(':
                        j += 5
                    d = 0
                    for k in range(j, n):
                        if s[k] == '(': d += 1
                        elif s[k] == ')':
                            d -= 1
                            if d == 0: break
                    a = s[j + 1:k]; j = k + 1
                    if s[j:j + 7] == '\\right)': j += 7
                elif s[j:j + 1] == '{':
                    a, j = grp(s, j)
                else:
                    a = re.match(r'[A-Za-z0-9.]+', s[j:]).group(0); j += len(a)
                out.append('log(%s,%s)' % (conv(a), conv(b)))
            elif name in FUN:
                out.append(FUN[name] + ' ')
            elif name == 'pi':
                out.append('pi ')
            elif name in ('cdot', 'times'):
                out.append('*')
            elif name == 'div':
                out.append('/')
            elif name in ('left', 'right'):
                pass
            elif name in ('le', 'leq', 'leqslant'):
                out.append('<=')
            elif name in ('ge', 'geq', 'geqslant'):
                out.append('>=')
            elif name in ('ne', 'neq'):
                out.append('!=')
            elif name in ('mathrm', 'text', 'operatorname', 'mathit'):
                a, j = grp(s, skip(s, j))
                out.append({'e': 'E', 'i': 'I'}.get(a, a))
            elif name == 'placeholder':
                raise ValueError('Заполните пустые ячейки (□) в уравнении.')
            elif name == 'ne2':
                pass
            elif name in ('imaginaryI',):
                out.append('I ')
            elif name == 'exponentialE':
                out.append('E ')
            elif name == 'infty':
                out.append('oo ')
            elif name in (',', ' ', '!', ';', ':', '\\'):
                out.append(' ')
            else:
                raise ValueError('Неизвестная команда \\' + name)
            i = j
        elif c == '^':
            j = i + 1
            if s[j:j + 1] == '{':
                a, j = grp(s, j); out.append('**(%s)' % conv(a))
            elif s[j:j + 1] == '\\':
                m = re.match(r'\\[A-Za-z]+', s[j:]); out.append('**(%s)' % conv(m.group(0))); j += len(m.group(0))
            else:
                out.append('**(%s)' % s[j]); j += 1
            i = j
        elif c == '_':
            j = i + 1
            if s[j:j + 1] == '{':
                a, j = grp(s, j); out.append('_' + re.sub(r'\W', '', conv(a)))
            else:
                out.append('_' + s[j]); j += 1
            i = j
        elif c == '{':
            a, j = grp(s, i); out.append('(' + conv(a) + ')'); i = j
        elif c == '}':
            raise ValueError('Лишняя закрывающая скобка }')
        elif c == '&':
            i += 1
        else:
            out.append(c); i += 1
    return ''.join(out)


def bars2(t):
    out, depth = [], 0
    for ch in t:
        if ch == '|':
            prev = ''.join(out).rstrip()[-1:]
            if depth == 0 or prev == '' or prev in '+-*/(^=<>,!':
                out.append('Abs('); depth += 1
            else:
                out.append(')'); depth -= 1
        else:
            out.append(ch)
    if depth:
        raise ValueError('Не закрыт модуль |…|')
    return ''.join(out)


REL = re.compile(r'(<=|>=|!=|<|>|=)')


def parse_line(line):
    t = bars2(conv(line.strip()))
    parts = REL.split(t)
    exprs = []
    for p in parts[::2]:
        if not p.strip():
            raise ValueError('Пустая часть выражения рядом со знаком отношения')
        exprs.append(parse_expr(p, local_dict=LD, transformations=TR))
    ops = parts[1::2]
    return [(ops[k], exprs[k], exprs[k + 1]) for k in range(len(ops))] or [('expr', exprs[0], S.Zero)]


# ---------------------------------------------------------------- helpers
def L(e):
    return latex(e)


def P(e):
    s = L(e)
    return '(' + s + ')' if (isinstance(e, sp.Add) or getattr(e, 'is_negative', False)) else s


def st(title, tex='', note=''):
    return {'title': title, 'latex': tex, 'note': note}


def is_real(r):
    try:
        return bool(r.is_real) or abs(complex(sp.N(sp.im(r)))) < 1e-12
    except Exception:
        return False


def zero_ok(val):
    try:
        if val.has(sp.zoo, sp.nan, oo, -oo):
            return False
        if simplify(val) == 0:
            return True
        return abs(complex(sp.N(val, 30))) < 1e-9
    except Exception:
        return False


def sort_roots(rs):
    def key(r):
        try:
            c = complex(sp.N(r))
            return (0 if is_real(r) else 1, c.real, c.imag)
        except Exception:
            return (2, 0, 0)
    return sorted(rs, key=key)


def names(v, n):
    return ('%s_{%d}' % (L(v), n))


def roots_answer(v, rs):
    if not rs:
        return '\\varnothing', 'решений нет'
    if len(rs) == 1:
        return '%s=%s' % (L(v), L(rs[0])), '%s = %s' % (v, rs[0])
    tex = ';\\ '.join('%s=%s' % (names(v, k + 1), L(r)) for k, r in enumerate(rs))
    return tex, '; '.join('%s%d = %s' % (v, k + 1, r) for k, r in enumerate(rs))


def num_scan(f, v, lo=-100, hi=100, n=8000):
    try:
        g = sp.lambdify(v, f, 'math')
    except Exception:
        return []
    xs = [lo + (hi - lo) * k / n for k in range(n + 1)]
    ys = []
    for x in xs:
        try:
            y = g(x)
            ys.append(y if isinstance(y, float) and math.isfinite(y) else None)
        except Exception:
            ys.append(None)
    found = []
    for k in range(n):
        a, b = ys[k], ys[k + 1]
        if a is None or b is None:
            continue
        if a == 0:
            found.append(xs[k])
        elif a * b < 0:
            l, r = xs[k], xs[k + 1]
            for _ in range(70):
                m = (l + r) / 2
                try:
                    fm = g(m)
                except Exception:
                    break
                if g(l) * fm <= 0:
                    r = m
                else:
                    l = m
            if abs(g((l + r) / 2)) < 1e-6:
                found.append((l + r) / 2)
    out = []
    for r in found:
        if not any(abs(r - o) < 1e-7 for o in out):
            out.append(r)
    return out


def in_domain(f, v, r):
    try:
        if not is_real(r):
            return True
        for lg in f.atoms(sp.log):
            a = lg.args[0].subs(v, r)
            if is_real(a) and sp.N(a) <= 0:
                return False
        for p in f.atoms(sp.Pow):
            if p.exp.is_Rational and not p.exp.is_Integer and p.exp.q % 2 == 0:
                a = p.base.subs(v, r)
                if is_real(a) and sp.N(a) < 0:
                    return False
        return True
    except Exception:
        return True


def classify(f, v, params):
    if params:
        return 'Уравнение с параметром'
    if f.has(Abs):
        return 'Уравнение с модулем'
    if f.has(sp.sin, sp.cos, sp.tan, sp.cot, sp.sec, sp.csc, sp.asin, sp.acos, sp.atan):
        return 'Тригонометрическое уравнение'
    if f.has(sp.log):
        return 'Логарифмическое уравнение'
    pw = [p for p in f.atoms(sp.Pow)]
    if any(x.has(v) for x in f.atoms(sp.exp)) or any(p.exp.has(v) for p in pw):
        return 'Показательное уравнение'
    if any(p.base.has(v) and p.exp.is_Rational and not p.exp.is_Integer for p in pw):
        return 'Иррациональное уравнение'
    num, den = fraction(together(f))
    if den.has(v):
        return 'Дробно-рациональное уравнение'
    try:
        p = Poly(expand(num), v)
    except Exception:
        return 'Уравнение'
    d = p.degree()
    cs = p.all_coeffs()[::-1]
    if d <= 0:
        return 'Тождество или противоречие'
    if d == 1:
        return 'Линейное уравнение'
    if d == 2:
        return 'Неполное квадратное уравнение' if (cs[1] == 0 or cs[0] == 0) else (
            'Приведённое квадратное уравнение' if cs[2] == 1 else 'Квадратное уравнение')
    if d == 4 and cs[1] == 0 and cs[3] == 0:
        return 'Биквадратное уравнение'
    if d == 3:
        return 'Кубическое уравнение'
    if d == 4:
        return 'Уравнение 4-й степени'
    return 'Полиномиальное уравнение степени %d' % d


# ---------------------------------------------------------------- polynomial steps
def quad_steps(a, b, c, v, steps, var_tex=None):
    vt = var_tex or L(v)
    steps.append(st('Коэффициенты', 'a=%s,\\ b=%s,\\ c=%s' % (L(a), L(b), L(c))))
    D = sp.expand(b * b - 4 * a * c)
    steps.append(st('Дискриминант', 'D=b^2-4ac=%s^2-4\\cdot %s\\cdot %s=%s' % (P(b), P(a), P(c), L(D))))
    if D.free_symbols:
        steps.append(st('Число корней зависит от параметра', 'D>0:\\ 2\\text{ корня};\\quad D=0:\\ 1\\text{ корень};\\quad D<0:\\ \\text{нет вещественных корней}'))
        ps = list(D.free_symbols)
        if len(ps) == 1:
            try:
                for rel, txt in ((D > 0, 'D>0'), (sp.Eq(D, 0), 'D=0'), (D < 0, 'D<0')):
                    res = sp.solveset(rel, ps[0], S.Reals) if txt == 'D=0' else sp.solve_univariate_inequality(rel, ps[0], relational=False)
                    steps.append(st('Случай ' + txt, '%s:\\ %s\\in %s' % (txt, L(ps[0]), L(res))))
            except Exception:
                pass
        return
    if D > 0:
        sd = sqrt(D)
        steps.append(st('Формула корней', 'x_{1,2}=\\frac{-b\\pm\\sqrt{D}}{2a}=\\frac{%s\\pm\\sqrt{%s}}{%s}' % (L(-b), L(D), L(2 * a)),
                        'D>0 — два различных вещественных корня'))
        r1 = sp.simplify((-b - sd) / (2 * a)); r2 = sp.simplify((-b + sd) / (2 * a))
        steps.append(st('Корни', '%s=%s,\\quad %s=%s' % (names(v, 1), L(r1), names(v, 2), L(r2))))
    elif D == 0:
        steps.append(st('Единственный корень', 'x=-\\frac{b}{2a}=%s' % L(sp.simplify(-b / (2 * a))), 'D=0 — корень кратности 2'))
    else:
        steps.append(st('Комплексные корни', 'x_{1,2}=\\frac{-b\\pm i\\sqrt{|D|}}{2a}=\\frac{%s\\pm i\\sqrt{%s}}{%s}' % (L(-b), L(-D), L(2 * a)),
                        'D<0 — вещественных корней нет, есть пара комплексных'))
        r = sp.simplify((-b + sp.I * sqrt(-D)) / (2 * a)); r2 = sp.simplify((-b - sp.I * sqrt(-D)) / (2 * a))
        steps.append(st('Корни', '%s=%s,\\quad %s=%s' % (names(v, 1), L(r2), names(v, 2), L(r))))


def poly_roots(num, v):
    p = Poly(expand(num), v)
    rd = sp.roots(p, v)
    rs = []
    for r, m in rd.items():
        rs.append(sp.simplify(r))
    if sum(rd.values()) < p.degree():
        rs = [sp.N(r, 15) for r in p.nroots(n=15, maxsteps=200)]
        return sort_roots(rs), False
    return sort_roots(rs), True


# ---------------------------------------------------------------- single equation
def solve_single(lhs, rhs, v, params, steps, orig_text):
    f = lhs - rhs
    typ = classify(f, v, params)
    method = next((m for k, m in (('Линейное', 'Линейное преобразование'), ('квадратное', 'Дискриминант'), ('Биквадратное', 'Замена t = x²'),
                                  ('Дробно', 'ОДЗ + числитель'), ('Иррац', 'Возведение в степень + проверка'), ('модул', 'Раскрытие модулей'),
                                  ('Кубическое', 'Разложение на множители'), ('Уравнение 4', 'Разложение на множители'), ('Полином', 'Разложение на множители'),
                                  ('параметр', 'Аналитическое решение')) if k in typ), 'solveset (SymPy)')
    answer_tex = answer_txt = None
    checks = []
    warn = []
    roots = []
    exact = True
    steps.append(st('Исходное уравнение', '%s=%s' % (L(lhs), L(rhs)), 'Тип: ' + typ.lower()))
    if sp.simplify(f) == 0:
        return typ, 'Тождество', steps, '%s\\in\\mathbb{R}' % L(v), 'x — любое число', [], warn
    if f.free_symbols == set():
        return typ, 'Противоречие', steps + [st('Вывод', '%s\\ne 0' % L(f))], '\\varnothing', 'решений нет', [], warn
    num, den = fraction(together(f))
    try:
        if typ == 'Линейное уравнение':
            p = Poly(expand(num), v); b, a = p.all_coeffs()[::-1][0], p.all_coeffs()[::-1][1]
            steps.append(st('Приводим к виду ax+b=0', '%s\\cdot %s+%s=0' % (P(a), L(v), P(b)), 'a=%s, b=%s' % (a, b)))
            steps.append(st('Переносим b и делим на a', '%s=-\\frac{b}{a}=%s' % (L(v), L(-b / a))))
            roots = [sp.nsimplify(-b / a)]
        elif typ in ('Квадратное уравнение', 'Приведённое квадратное уравнение', 'Неполное квадратное уравнение'):
            p = Poly(expand(num), v); c, b, a = p.all_coeffs()[::-1]
            steps.append(st('Приводим к виду ax²+bx+c=0', '%s=0' % L(expand(num))))
            if typ.startswith('Неполное') and not (a.free_symbols):
                if b == 0:
                    steps.append(st('Неполное уравнение (b=0)', '%s^2=%s' % (L(v), L(-c / a)), 'Выражаем x² и извлекаем корень'))
                elif c == 0:
                    steps.append(st('Неполное уравнение (c=0): выносим x за скобки', '%s\\,(%s)=0' % (L(v), L(sp.expand(a * v + b))),
                                    'Произведение равно нулю, если один из множителей равен нулю'))
            quad_steps(a, b, c, v, steps)
            roots, exact = poly_roots(num, v)
        elif typ == 'Биквадратное уравнение':
            p = Poly(expand(num), v); e, _, d, _, c0 = p.all_coeffs()[::-1][4], 0, p.all_coeffs()[::-1][2], 0, p.all_coeffs()[::-1][0]
            a, b, c = e, d, c0
            t = Symbol('t')
            steps.append(st('Замена t = x²', 'a t^2+b t+c=0:\\quad %s t^2+%s t+%s=0' % (P(a), P(b), P(c)), 'Для вещественных x нужно t ≥ 0'))
            quad_steps(a, b, c, t, steps, 't')
            ts = sort_roots(list(sp.roots(Poly(a * t ** 2 + b * t + c, t)).keys()))
            for k, tv in enumerate(ts):
                steps.append(st('Обратная замена', '%s^2=%s' % (L(v), L(tv)),
                                'подходит (t≥0)' if (is_real(tv) and tv >= 0) else 'вещественных корней нет (t<0)'))
            roots, exact = poly_roots(num, v)
        elif typ.startswith('Кубическое') or typ.startswith('Уравнение 4') or typ.startswith('Полиномиальное'):
            fc = factor(expand(num))
            steps.append(st('Разложение на множители', '%s=0' % L(fc), 'Каждый множитель приравниваем к нулю'))
            roots, exact = poly_roots(num, v)
            if not exact:
                warn.append('Точные корни найти не удалось, показаны численные значения.')
        elif typ == 'Дробно-рациональное уравнение':
            steps.append(st('Приводим к общему знаменателю', '\\frac{%s}{%s}=0' % (L(sp.expand(num)), L(sp.factor(den)))))
            bad = sp.solveset(den, v, S.Complexes)
            badr = [r for r in bad if is_real(r)] if isinstance(bad, FiniteSet) else []
            steps.append(st('ОДЗ', '%s\\ne %s' % (L(sp.factor(den)), '0') + (',\\quad ' + ',\\ '.join('%s\\ne %s' % (L(v), L(r)) for r in badr) if badr else ''),
                            'Знаменатель не может быть равен нулю'))
            steps.append(st('Числитель равен нулю', '%s=0' % L(sp.factor(num))))
            cand, exact = poly_roots(num, v)
            kept = []
            for r in cand:
                if any(sp.simplify(r - b) == 0 for b in badr):
                    steps.append(st('Проверка по ОДЗ', '%s=%s' % (L(v), L(r)), 'посторонний корень — обращает знаменатель в 0'))
                else:
                    kept.append(r)
            roots = kept
        elif typ == 'Иррациональное уравнение':
            rad = [p.base for p in f.atoms(sp.Pow) if p.base.has(v) and p.exp.is_Rational and not p.exp.is_Integer and p.exp.q % 2 == 0]
            for rd_ in rad:
                try:
                    dom = sp.solve_univariate_inequality(rd_ >= 0, v, relational=False)
                    steps.append(st('ОДЗ', '%s\\ge 0\\ \\Rightarrow\\ %s\\in %s' % (L(rd_), L(v), L(dom))))
                except Exception:
                    pass
            steps.append(st('Возводим в степень / избавляемся от корней', '', 'Получаем уравнение-следствие, поэтому проверка корней обязательна'))
            cand = sort_roots(list(set(sp.solve(f, v, check=False, rational=True))))
            for r in cand:
                ok = zero_ok(f.subs(v, r))
                steps.append(st('Проверка корня подстановкой', '%s=%s' % (L(v), L(r)), 'корень подходит' if ok else 'посторонний корень'))
                if ok and is_real(r):
                    roots.append(r)
        elif typ == 'Уравнение с модулем':
            absn = list(f.atoms(Abs))
            if any(a.args[0].has(Abs) for a in absn) or len(absn) > 3:
                roots = sort_roots([r for r in sp.solveset(f, v, S.Reals)]) if isinstance(sp.solveset(f, v, S.Reals), FiniteSet) else []
            else:
                import itertools
                for signs in itertools.product([1, -1], repeat=len(absn)):
                    g = f.subs({a: s * a.args[0] for a, s in zip(absn, signs)}, simultaneous=True)
                    conds = ',\\ '.join('%s%s0' % (L(a.args[0]), '\\ge ' if s == 1 else '<') for a, s in zip(absn, signs))
                    sol = sp.solve(g, v)
                    good = []
                    for r in sol:
                        r = sp.nsimplify(r)
                        if is_real(r) and all((s * a.args[0].subs(v, r) >= 0) if s == 1 else (a.args[0].subs(v, r) < 0) for a, s in zip(absn, signs)):
                            good.append(r)
                    steps.append(st('Раскрытие модулей', '%s=0,\\quad %s' % (L(g), conds),
                                    'подходят: ' + (', '.join(str(r) for r in good) if good else 'нет')))
                    roots += good
                roots = sort_roots(list(set(roots)))
        else:
            domain = S.Reals
            if typ == 'Логарифмическое уравнение':
                for lg in f.atoms(sp.log):
                    try:
                        dom = sp.solve_univariate_inequality(lg.args[0] > 0, v, relational=False)
                        steps.append(st('ОДЗ', '%s>0\\ \\Rightarrow\\ %s\\in %s' % (L(lg.args[0]), L(v), L(dom))))
                    except Exception:
                        pass
            elif typ == 'Уравнение с параметром':
                steps.append(st('Параметры', ',\\ '.join(L(s) for s in params), 'Решаем относительно ' + str(v) + ', остальные буквы — параметры'))
            res = None
            for cand_f in (f, sp.simplify(f), sp.logcombine(sp.expand_log(f, force=True), force=True)):
                try:
                    res = sp.solveset(cand_f, v, domain if not params else S.Complexes)
                except Exception:
                    continue
                if not (isinstance(res, sp.ConditionSet) or (hasattr(res, 'has') and res.has(sp.ConditionSet))):
                    break
            if res is None:
                raise ValueError('solveset failed')
            if isinstance(res, sp.ConditionSet) or (hasattr(res, 'has') and res.has(sp.ConditionSet)):
                found = num_scan(f, v)
                roots = [sp.Float(r, 12) for r in found]
                exact = False
                warn.append('Точное решение найти не удалось. Показаны численные корни на промежутке [-100; 100].')
                steps.append(st('Численный поиск корней', '', 'Смена знака функции + метод бисекции на [-100; 100]'))
            elif isinstance(res, FiniteSet):
                roots = sort_roots(list(res))
                steps.append(st('Решение', '%s=0\\ \\Rightarrow\\ %s' % (L(f), roots_answer(v, roots)[0])))
            else:
                answer_tex = '%s\\in %s' % (L(v), L(res)); answer_txt = '%s ∈ %s' % (v, res)
                steps.append(st('Общее решение', answer_tex))
                if typ == 'Тригонометрическое уравнение':
                    seg = sp.solveset(f, v, Interval(0, 2 * pi))
                    steps.append(st('Корни на промежутке [0; 2π]', '%s\\in %s' % (L(v), L(seg))))
                    answer_tex += ',\\quad ' + '\\text{на }[0;2\\pi]:\\ ' + L(seg)
    except Exception as ex:
        found = num_scan(f, v)
        roots = [sp.Float(r, 12) for r in found]
        exact = False
        warn.append('Символьное решение не удалось (%s). Показаны численные корни.' % str(ex)[:80])
    if answer_tex is None:
        bad = [r for r in roots if not in_domain(f, v, r)]
        for r in bad:
            steps.append(st('Проверка по ОДЗ', '%s=%s' % (L(v), L(r)), 'посторонний корень — выражение под логарифмом или корнем не удовлетворяет ОДЗ'))
        roots = [r for r in roots if r not in bad]
        answer_tex, answer_txt = roots_answer(v, roots)
    if not exact:
        warn.append('Значения приближённые.')
    for r in roots[:8]:
        try:
            l_, r_ = sp.simplify(lhs.subs(v, r)), sp.simplify(rhs.subs(v, r))
            checks.append('%s=%s:\\ %s=%s' % (L(v), L(r), L(l_), L(r_)) + ('\\ \\checkmark' if zero_ok(l_ - r_) else '\\ \\times'))
        except Exception:
            pass
    return typ, method, steps, answer_tex, answer_txt, checks, warn


# ---------------------------------------------------------------- inequalities
def solve_ineq(rels, v):
    steps, sets = [], []
    for op, lhs, rhs in rels:
        f = sp.simplify(lhs - rhs)
        steps.append(st('Неравенство', '%s%s%s' % (L(lhs), {'<=': '\\le ', '>=': '\\ge '}.get(op, op), L(rhs))))
        steps.append(st('Переносим всё в одну часть', '%s%s0' % (L(f), {'<=': '\\le ', '>=': '\\ge '}.get(op, op))))
        num, den = fraction(together(f))
        pts = set()
        for part in (num, den):
            try:
                ss = sp.solveset(part, v, S.Reals)
                if isinstance(ss, FiniteSet):
                    pts |= set(ss)
            except Exception:
                pass
        pts = sorted(pts, key=lambda r: float(r))
        if pts:
            steps.append(st('Критические точки (нули числителя и знаменателя)', ',\\ '.join(L(p) for p in pts)))
            xs = [float(p) for p in pts]
            tests = [xs[0] - 1] + [(xs[k] + xs[k + 1]) / 2 for k in range(len(xs) - 1)] + [xs[-1] + 1]
            bounds = [-oo] + list(pts) + [oo]
            lines = []
            for k, tpt in enumerate(tests):
                try:
                    sg = sp.N(f.subs(v, sp.nsimplify(tpt)))
                    lines.append('\\left(%s;\\ %s\\right):\\ %s' % (L(bounds[k]), L(bounds[k + 1]), '+' if sg > 0 else '-'))
                except Exception:
                    pass
            steps.append(st('Метод интервалов: знак выражения', ';\\quad '.join(lines)))
        s = sp.solve_univariate_inequality(sp.Rel(f, 0, op), v, relational=False)
        sets.append(s)
        steps.append(st('Решение неравенства', '%s\\in %s' % (L(v), L(s))))
    res = sets[0]
    if len(sets) > 1:
        for s in sets[1:]:
            res = Intersection(res, s)
        res = res.simplify() if hasattr(res, 'simplify') else res
        steps.append(st('Пересечение решений', '%s\\in %s' % (L(v), L(res)), 'Решение системы — общая часть всех промежутков'))
    rel_tex = ''
    try:
        rel_tex = L(res.as_relational(v))
    except Exception:
        pass
    ans = '%s\\in %s' % (L(v), L(res)) if res != S.EmptySet else '\\varnothing'
    return steps, ans, '%s ∈ %s' % (v, res), rel_tex


# ---------------------------------------------------------------- systems
def is_linear(f, vs):
    try:
        return all(sp.degree(sp.expand(f), x) <= 1 for x in vs) and sp.Poly(sp.expand(f), *vs).total_degree() <= 1
    except Exception:
        return False


def solve_system(rels, unknowns, params):
    steps = []
    fs = [l - r for _, l, r in rels]
    tex = '\\begin{cases}' + '\\\\'.join('%s=%s' % (L(l), L(r)) for _, l, r in rels) + '\\end{cases}'
    linear = all(is_linear(f, unknowns) for f in fs)
    typ = 'Система линейных уравнений' if linear else 'Система нелинейных уравнений'
    dens = []
    for f in fs:
        n, d = fraction(together(f))
        if any(d.has(u) for u in unknowns):
            dens.append(d)
    if dens:
        typ = 'Система дробно-рациональных уравнений'
    elif any(f.has(Abs) for f in fs):
        typ = 'Система с модулями'
    elif any(any(p.base.has(u) and p.exp.is_Rational and not p.exp.is_Integer for p in f.atoms(sp.Pow)) for f in fs for u in unknowns):
        typ = 'Система с корнями'
    steps.append(st('Исходная система', tex, 'Тип: ' + typ.lower()))
    warn = []
    sols = []
    if linear:
        A, b = sp.linear_eq_to_matrix(fs, unknowns)
        aug = A.row_join(b)
        steps.append(st('Расширенная матрица', '\\left(\\begin{array}{%s|c}%s\\end{array}\\right)' % ('c' * len(unknowns), '\\\\'.join('&'.join(L(x) for x in aug.row(i)) for i in range(aug.rows)))))
        rref, piv = aug.rref()
        steps.append(st('Приводим к ступенчатому виду (метод Гаусса–Жордана)', '\\left(\\begin{array}{%s|c}%s\\end{array}\\right)' % ('c' * len(unknowns), '\\\\'.join('&'.join(L(x) for x in rref.row(i)) for i in range(rref.rows)))))
        ls = linsolve(fs, unknowns)
        if ls == S.EmptySet:
            steps.append(st('Вывод', '', 'Система несовместна — решений нет'))
        else:
            sol = list(ls)[0]
            if any(e.free_symbols & set(unknowns) for e in sol):
                steps.append(st('Вывод', '', 'Система имеет бесконечно много решений (свободные переменные)'))
            sols = [dict(zip(unknowns, sol))]
    else:
        lin_i = next((i for i, f in enumerate(fs) if len(unknowns) == 2 and is_linear(f, unknowns) and any(f.coeff(u) != 0 for u in unknowns)), None)
        if lin_i is not None:
            u = next(u for u in unknowns if fs[lin_i].coeff(u) != 0); w = [x for x in unknowns if x != u][0]
            expr = sp.solve(fs[lin_i], u)[0]
            steps.append(st('Выражаем %s из линейного уравнения' % u, '%s=%s' % (L(u), L(expr))))
            others = [f for i, f in enumerate(fs) if i != lin_i]
            if others:
                g = sp.simplify(others[0].subs(u, expr))
                steps.append(st('Подставляем во второе уравнение', '%s=0' % L(sp.factor(sp.together(g)))))
        if any(f.has(Abs) for f in fs):
            rmap = {u: Symbol(u.name, real=True) for u in unknowns}
            back = {v_: k for k, v_ in rmap.items()}
            raw = [{back[k]: val for k, val in d.items()} for d in sp.solve([f.subs(rmap) for f in fs], list(rmap.values()), dict=True)]
        else:
            raw = sp.solve(fs, unknowns, dict=True)
        sols = raw
        if not sols and not raw:
            steps.append(st('Вывод', '', 'Вещественных и комплексных решений не найдено'))
    # filter by domain and verify
    good = []
    if dens:
        steps.append(st('ОДЗ', ',\\ '.join('%s\\ne 0' % L(sp.factor(d)) for d in dens), 'Знаменатели не равны нулю'))
    for s in sols:
        ok = True
        for f in fs:
            val = f.subs(s)
            if not zero_ok(val):
                ok = False
        for d in dens:
            if d.subs(s) == 0:
                ok = False
        if ok:
            good.append(s)
    def tup(s):
        return '(%s)' % ';\\ '.join(L(s[u]) for u in unknowns if u in s)
    if len(good) != len(sols):
        steps.append(st('Проверка подстановкой', '', 'Часть кандидатов отброшена: не удовлетворяют системе или ОДЗ'))
    if not good:
        return typ, steps, '\\varnothing', 'решений нет', [], warn
    if len(good) == 1 and not (set(good[0].values()) and any(isinstance(x, sp.Basic) and x.free_symbols & set(unknowns) for x in good[0].values())):
        ans = '\\begin{cases}%s\\end{cases}' % '\\\\'.join('%s=%s' % (L(u), L(good[0][u])) for u in unknowns if u in good[0])
        txt = ', '.join('%s = %s' % (u, good[0][u]) for u in unknowns if u in good[0])
    else:
        ans = '(%s)=' % ';\\ '.join(L(u) for u in unknowns) + ',\\ '.join(tup(s) for s in good)
        txt = '; '.join('(%s)' % ', '.join(str(s[u]) for u in unknowns if u in s) for s in good)
    checks = []
    for s in good[:6]:
        for _, l, r in rels:
            checks.append('%s:\\ %s=%s\\ \\checkmark' % (tup(s), L(sp.simplify(l.subs(s))), L(sp.simplify(r.subs(s)))))
    return typ, steps, ans, txt, checks, warn


# ---------------------------------------------------------------- entry
def pref(sym):
    k = 'xyztuvwsrpqabcdmn'.find(sym.name)
    return (k if k >= 0 else 99, sym.name)


def solve_ode(src):
    t = src.replace('\\left', '').replace('\\right', '')
    t = re.sub(r"\\frac\{d\^\{?2\}?y\}\{dx\^\{?2\}?\}", "y''", t)
    t = re.sub(r"\\frac\{dy\}\{dx\}", "y'", t)
    t = t.replace('^{\\prime\\prime}', "''").replace('^{\\prime}', "'").replace('\\prime', "'").replace('′', "'")
    c = conv(t)
    c = c.replace("y''", '@D2@').replace("y'", '@D1@')
    c = re.sub(r'(?<![A-Za-z_])y(?![A-Za-z_(])', 'y(x)', c)
    c = c.replace('@D2@', 'Derivative(y(x),x,2)').replace('@D1@', 'Derivative(y(x),x)')
    x = Symbol('x'); y = sp.Function('y')
    ld = dict(LD); ld.update({'x': x, 'y': y})
    parts = c.split('=')
    if len(parts) != 2:
        raise ValueError('Введите дифференциальное уравнение вида y\' = f(x, y).')
    lhs = parse_expr(bars2(parts[0]), local_dict=ld, transformations=TR); rhs = parse_expr(bars2(parts[1]), local_dict=ld, transformations=TR)
    eq = sp.Eq(lhs, rhs)
    steps = [st('Исходное дифференциальное уравнение', L(eq))]
    try:
        hints = [h for h in sp.classify_ode(eq, y(x)) if not h.endswith('_Integral')]
        names = {'separable': 'с разделяющимися переменными', '1st_linear': 'линейное 1-го порядка', 'Bernoulli': 'Бернулли', '1st_exact': 'в полных дифференциалах',
                 'nth_linear_constant_coeff_homogeneous': 'линейное однородное с постоянными коэффициентами', 'nth_linear_constant_coeff_undetermined_coefficients': 'линейное неоднородное с постоянными коэффициентами',
                 '1st_homogeneous_coeff_best': 'однородное', '2nd_power_series_ordinary': 'степенными рядами'}
        steps.append(st('Тип уравнения', '', ', '.join(names.get(h, h) for h in hints[:3]) or 'не определён'))
    except Exception:
        hints = []
    sol = sp.dsolve(eq, y(x))
    steps.append(st('Общее решение', L(sol), 'C₁, C₂ — произвольные постоянные'))
    checks = []
    try:
        ok = sp.checkodesol(eq, sol)
        checks.append('%s\\ %s' % ('\\text{подстановка в уравнение}', '\\checkmark' if (ok[0] if isinstance(ok, tuple) else ok) else '\\times'))
    except Exception:
        pass
    sols = sol if isinstance(sol, list) else [sol]
    return {'kind': 'Equation', 'type': 'Дифференциальное уравнение', 'method': 'dsolve (SymPy)', 'steps': steps, 'answer': ';\\ '.join(L(z) for z in sols),
            'text': '; '.join(('y(x) = %s' % z.rhs) if hasattr(z, 'rhs') else str(z) for z in sols), 'checks': checks, 'warnings': []}


def solve_dioph(rels):
    op, lhs, rhs = rels[0]
    f = sp.expand(lhs - rhs)
    syms = sorted(f.free_symbols, key=pref)
    steps = [st('Исходное уравнение', '%s=%s' % (L(lhs), L(rhs)), 'Ищем решения в целых числах'),
             st('Диофантово уравнение', '', 'Алгоритмы SymPy: линейные, квадратичные и другие диофантовы уравнения')]
    sols = sp.diophantine(f, syms=syms)
    if not sols:
        return {'kind': 'Equation', 'type': 'Диофантово уравнение', 'method': 'Целочисленные решения', 'steps': steps, 'answer': '\\varnothing', 'text': 'целых решений нет', 'checks': [], 'warnings': []}
    lst = sorted(sols, key=str)[:12]
    tex = ',\\ '.join('(%s)' % ';\\ '.join(L(c) for c in t) for t in lst)
    pars = sorted({str(a) for t in lst for e in t for a in e.free_symbols})
    ans = '(%s)\\in\\{%s\\}' % (';\\ '.join(L(u) for u in syms), tex) + (',\\quad %s\\in\\mathbb{Z}' % ',\\ '.join(pars) if pars else '')
    steps.append(st('Целочисленные решения', ans))
    return {'kind': 'Equation', 'type': 'Диофантово уравнение', 'method': 'Целочисленные решения', 'steps': steps, 'answer': ans, 'text': '; '.join(str(t) for t in lst), 'checks': [], 'warnings': ['Показаны первые %d семейств/решений.' % len(lst)] if len(sols) > 12 else []}


def _solve(src, mode='auto'):
    if re.search(r"y'|\\prime|′|\\frac\{d\^?\{?2?\}?y\}\{dx", src):
        return solve_ode(src)
    s = src.replace('\\left', '').replace('\\right', '')
    s = re.sub(r'\\begin\{(cases|array|aligned|gathered)\}(\{[^}]*\})?', '', s)
    s = re.sub(r'\\end\{(cases|array|aligned|gathered)\}', '', s)
    lines = [x for x in re.split(r'\\\\|;|\n', s) if x.strip()]
    if not lines:
        return {'error': 'Введите уравнение.'}
    rels = []
    for ln in lines:
        rels += parse_line(ln)
    kinds = {r[0] for r in rels}
    if mode == 'int' and len(rels) == 1 and rels[0][0] == '=':
        return solve_dioph(rels)
    syms = sorted(set().union(*[(l - r).free_symbols for _, l, r in rels]), key=pref)
    if not syms:
        ok = all(sp.simplify(l - r) == 0 for op, l, r in rels if op == '=')
        return {'kind': 'Equation', 'type': 'Числовое равенство', 'method': 'Проверка', 'steps': [], 'answer': '\\text{%s}' % ('верно' if ok else 'неверно'), 'text': 'верно' if ok else 'неверно', 'checks': [], 'warnings': []}
    out = {'steps': [], 'checks': [], 'warnings': []}
    if kinds & set(INEQ) or '!=' in kinds:
        if '!=' in kinds or kinds - set(INEQ):
            return {'error': 'В системе неравенств допускаются только знаки <, >, ≤, ≥.'}
        if len(syms) != 1:
            return {'error': 'Неравенства решаются с одной неизвестной.'}
        steps, ans, txt, rel = solve_ineq(rels, syms[0])
        out.update(kind='Inequality', type='Система неравенств' if len(rels) > 1 else 'Неравенство', method='Метод интервалов', steps=steps, answer=ans, text=txt, relational=rel)
        if any((l - r).has(sp.sin, sp.cos, sp.tan, sp.cot) for _, l, r in rels):
            out['warnings'].append('Тригонометрическая функция периодична: решение показано на одном периоде, для всех x добавьте период (2πn для sin/cos, πn для tg/ctg).')
        return out
    if len(rels) == 1 and rels[0][0] in ('=', 'expr'):
        op, lhs, rhs = rels[0]
        v = next((x for x in syms if x.name == 'x'), syms[0])
        params = [x for x in syms if x != v]
        typ, method, steps, ans, txt, checks, warn = solve_single(lhs, rhs, v, params, [], src)
        out.update(kind='Equation', type=typ, method=method, steps=steps, answer=ans, text=txt, checks=checks, warnings=warn)
        if rels[0][0] == 'expr':
            out['warnings'].append('Знак «=» не найден: выражение приравнено к нулю.')
        return out
    unknowns = syms[:len(rels)]
    params = syms[len(rels):]
    typ, steps, ans, txt, checks, warn = solve_system(rels, unknowns, params)
    out.update(kind='System', type=typ, method='Подстановка / метод Гаусса', steps=steps, answer=ans, text=txt, checks=checks, warnings=warn)
    return out


def solve_latex(src, mode='auto'):
    try:
        res = _solve(src, mode)
    except Exception as ex:
        res = {'error': 'Не удалось решить: %s' % (str(ex)[:200] or ex.__class__.__name__)}
    return json.dumps(res, ensure_ascii=False, default=str)
