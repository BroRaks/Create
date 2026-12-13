"""FancyMenu 3.11.2 레이아웃 해석 시뮬레이터 (검증용).

실제 모드 소스(1.21.1 브랜치)의 규칙을 그대로 옮긴 것:
  - PropertiesParser.deserializeSetFromFancyString
  - PlaceholderScanner (start/end, isEscaped, skipStructuralWhitespace)
  - PlaceholderValueParser (value start/end — 중첩 플레이스홀더는 이스케이프 없이 raw 로 들어가야 함)
  - PlaceholderEvaluator.replacePlaceholders (값을 재귀적으로 치환한 뒤 placeholder 실행)
  - Property.ManualInputProperty (값이 int 가 아니면 manualInput → 런타임 치환 → 실패하면 기본값)
  - AbstractElement.getAbsoluteX/Y/Width/Height (advanced_* 가 기본값이 아니면 advanced_* 사용)
"""
import math
import pathlib
import re
import sys

MIN = -2147483647 - 1


# ---------------------------------------------------------------- properties
def parse_layout(path):
    """PropertiesParser 와 같은 규칙으로 .txt 를 파싱."""
    text = open(path, encoding="utf-8").read().replace("\r", "\n")
    containers = []
    ctype = None
    cur = None
    inside = False
    for line in text.split("\n"):
        compact = re.sub(r"[\s\u00a0\u2000-\u200a\u202f\u205f\u3000]+", "", line)
        if compact.startswith("type=") and not inside:
            ctype = compact.split("=", 1)[1]
            continue
        if compact.endswith("{"):
            if inside:
                containers.append(cur)
            cur = {"__type__": compact.split("{")[0], "__props__": {}}
            inside = True
            continue
        if compact.startswith("}") and inside:
            containers.append(cur)
            cur = None
            inside = False
            continue
        if inside and "=" in compact:
            value = line.split("=", 1)[1]
            if value.startswith(" "):
                value = value[1:]
            cur["__props__"][compact.split("=", 1)[0]] = value
    return ctype, containers


# ---------------------------------------------------------------- placeholders
KEY = '"placeholder"'


def skip_ws(t, i):
    n = len(t)
    while i < n:
        c = t[i]
        if c in " \t\n\r":
            i += 1
        elif c == "%" and i + 2 < n and t[i + 1] == "n" and t[i + 2] == "%":
            i += 3
        else:
            break
    return i


def is_escaped(t, i):
    n = 0
    j = i - 1
    while j >= 0 and t[j] == "\\":
        n += 1
        j -= 1
    return n % 2 == 1


def match_start(t, b):
    if b < 0 or b >= len(t) or t[b] != "{":
        return -1
    i = skip_ws(t, b + 1)
    if not t.startswith(KEY, i):
        return -1
    i = skip_ws(t, i + len(KEY))
    if i >= len(t) or t[i] != ":":
        return -1
    i = skip_ws(t, i + 1)
    if i >= len(t) or t[i] != '"':
        return -1
    return i + 1


def scan_end(t, b):
    depth = 0
    esc = False
    q = False
    for i in range(b + 1, len(t)):
        c = t[i]
        if esc:
            esc = False
        elif c == "\\":
            esc = True
        elif c == '"':
            q = not q
        elif not q:
            if c == "{":
                depth += 1
            elif c == "}":
                if depth == 0:
                    return i
                depth -= 1
    return -1


def find_placeholders(t):
    """[(start, end+1, identifierStart)] — PlaceholderScanner.next() 와 동일."""
    out = []
    i = 0
    while i < len(t):
        k = t.find(KEY, i)
        if k < 0:
            break
        b = k - 1
        while b >= i and t[b] in " \t\n\r%n":
            b -= 1
        if b >= i and t[b] == "{":
            bs = match_start(t, b)
            if bs >= 0:
                e = scan_end(t, b)
                if e >= 0:
                    out.append((b, e + 1, bs - b))   # identifierStart 은 원문 기준 상대 위치
                    i = e + 1
                    continue
        i = k + 1
    return out


def value_names_of(pid):
    if pid == "calc":
        return ["expression", "decimal"]
    return []


def parse_values(raw, idstart, names):
    """PlaceholderValueParser.parseValues 와 동일."""
    vals = {}
    if not names:
        return vals
    q = raw.find('"', idstart)
    if q < 0:
        return vals
    comma = raw.rfind(",", q, len(raw))
    # 실제 구현은 identifier 뒤 첫 콤마
    comma = raw.find(",", q)
    if comma < 0:
        return vals
    i = comma + 1
    n = len(raw)
    while i < n:
        qi = raw.find('"', i)
        if qi < 0:
            break
        name = None
        for nm in names:
            ns = qi + 1
            ne = ns + len(nm)
            if ne < n and raw[ne] == '"' and raw.startswith(nm, ns):
                j = skip_ws(raw, ne + 1)
                if j >= n or raw[j] != ":":
                    continue
                j = skip_ws(raw, j + 1)
                if j >= n or raw[j] != '"':
                    continue
                name = nm
                cs = j + 1
                break
        if name is None:
            i = qi + 1
            continue
        # findContentEnd
        ce = -1
        k = cs
        while k < n:
            c = raw[k]
            if c == '"':
                if not is_escaped(raw, k) and _is_value_end(raw, k, names):
                    ce = k
                    break
            elif c == "{":
                if not is_escaped(raw, k):
                    e = scan_end(raw, k)
                    if e >= 0:
                        k = e
            k += 1
        if ce < 0:
            break
        vals[name] = raw[cs:ce]
        i = ce + 1
    return vals


def _is_value_end(raw, qi, names):
    n = len(raw)
    i = skip_ws(raw, qi + 1)
    if i >= n:
        return False
    if raw[i] == ",":
        i = skip_ws(raw, i + 1)
        if i >= n or raw[i] != '"':
            return False
        for nm in names:
            ns = i + 1
            ne = ns + len(nm)
            if ne < n and raw[ne] == '"' and raw.startswith(nm, ns):
                j = skip_ws(raw, ne + 1)
                if j < n and raw[j] == ":":
                    j = skip_ws(raw, j + 1)
                    if j < n and raw[j] == '"':
                        return True
        return False
    if raw[i] == "}":
        i = skip_ws(raw, i + 1)
        if i >= n or raw[i] != "}":
            return False
        return skip_ws(raw, i + 1) >= n
    return False


# ---------------------------------------------------------------- exp4j subset
TOKEN = re.compile(r"\s*(?:(\d+(?:\.\d+)?)|([-+*/^%(),]))")


def calc(expr):
    """exp4j 가 받아들이는 단순 사칙연산만. 실패하면 None (변수/기호가 남으면 실패)."""
    pos = 0
    toks = []
    s = expr
    while pos < len(s):
        m = TOKEN.match(s, pos)
        if not m:
            return None  # 숫자/연산자가 아닌 문자 → exp4j 실패
        if m.group(1):
            toks.append(("n", float(m.group(1))))
        else:
            toks.append(("o", m.group(2)))
        pos = m.end()
    # shunting-yard
    prec = {"+": 1, "-": 1, "*": 2, "/": 2, "^": 3}
    out = []
    ops = []
    for kind, v in toks:
        if kind == "n":
            out.append(v)
        elif v == "(":
            ops.append(v)
        elif v == ")":
            while ops and ops[-1] != "(":
                out.append(ops.pop())
            if not ops:
                return None
            ops.pop()
        else:
            while ops and ops[-1] != "(" and prec.get(ops[-1], 0) >= prec[v]:
                out.append(ops.pop())
            ops.append(v)
    while ops:
        ctx = ops.pop()
        if ctx == "(":
            return None
        out.append(ctx)
    st = []
    for v in out:
        if isinstance(v, float):
            st.append(v)
        else:
            if len(st) < 2:
                return None
            b = st.pop()
            a = st.pop()
            try:
                st.append({"+": lambda: a + b, "-": lambda: a - b, "*": lambda: a * b,
                           "/": lambda: a / b, "^": lambda: a ** b}[v]())
            except Exception:
                return None
    if len(st) != 1:
        return None
    return st[0]


# ---------------------------------------------------------------- replacement
def replace_placeholders(text, ctx, depth=0):
    """PlaceholderEvaluator.replacePlaceholders (재귀 치환 후 실행)."""
    if text is None:
        return ""
    if depth > 12:
        return text
    out = []
    last = 0
    changed = False
    for start, end, idstart in find_placeholders(text):
        raw = text[start:end]
        idend = raw.find('"', idstart)
        pid = raw[idstart:idend] if idend > 0 else ""
        vals = parse_values(raw, idstart, value_names_of(pid))
        rep = evaluate(pid, vals, raw, ctx, depth)
        if rep is None:
            rep = raw  # 실패하면 원문 유지
        else:
            changed = True
        out.append(text[last:start])
        out.append(rep)
        last = end
    out.append(text[last:])
    res = "".join(out)
    if changed and find_placeholders(res):
        return replace_placeholders(res, ctx, depth + 1)
    return res


def evaluate(pid, vals, raw, ctx, depth):
    if pid in ("guiwidth", "guiheight"):
        return str(ctx[pid]) if pid in ctx else None
    if pid == "calc":
        ex = vals.get("expression")
        if ex is None:
            return None
        ex = replace_placeholders(ex, ctx, depth + 1)
        v = calc(ex)
        if v is None:
            return None
        decimal = (vals.get("decimal") or "true").lower() != "false"
        return str(v) if decimal else str(int(round_half_up(v)))
    return None


def round_half_up(v):
    return math.floor(v + 0.5)


# ---------------------------------------------------------------- properties
def is_integer(s):
    return bool(re.fullmatch(r"-?\d+", s or ""))


def is_number(s):
    return bool(re.fullmatch(r"-?\d+(\.\d+)?", s or ""))


class IntProp:
    """Property.IntegerProperty (manual input 포함) 재현."""

    def __init__(self, key, default, raw):
        self.key = key
        self.default = default
        self.current = default
        self.manual = None
        if raw is None:
            return
        if is_integer(raw):
            self.current = int(raw)
        else:
            self.manual = raw
            self.current = default

    def is_default(self):
        return False if self.manual is not None else self.current == self.default

    def get_int(self, ctx):
        if self.manual is not None:
            resolved = replace_placeholders(self.manual, ctx)
            if is_integer(resolved):
                return int(resolved)
            if is_number(resolved):
                return int(float(resolved))
        return self.current if self.current is not None else self.default


def element_rect(c, ctx):
    props = c["__props__"]
    ax = IntProp("advanced_posx", MIN, props.get("advanced_posx"))
    ay = IntProp("advanced_posy", MIN, props.get("advanced_posy"))
    aw = IntProp("advanced_width", MIN, props.get("advanced_width"))
    ah = IntProp("advanced_height", MIN, props.get("advanced_height"))
    stretch_x = props.get("width") == "%guiwidth%" or props.get("stretch_x") == "true"
    stretch_y = props.get("height") == "%guiheight%" or props.get("stretch_y") == "true"
    base_w = int(props["width"]) if is_integer(props.get("width")) else 100
    base_h = int(props["height"]) if is_integer(props.get("height")) else 100

    x = 0
    if not ax.is_default():
        x = ax.get_int(ctx)
    y = 0
    if not ay.is_default():
        y = ay.get_int(ctx)
    if not aw.is_default():
        w = aw.get_int(ctx)
    elif stretch_x:
        w = ctx["guiwidth"]
    else:
        w = base_w
    if not ah.is_default():
        h = ah.get_int(ctx)
    elif stretch_y:
        h = ctx["guiheight"]
    else:
        h = base_h
    return x, y, w, h


def main(path):
    ctype, containers = parse_layout(path)
    print("type:", ctype, "| containers:", len(containers))
    for size in ((1920, 1080, 2), (2560, 1440, 2), (1366, 768, 2)):
        sw, sh, gs = size
        ctx = {"guiwidth": sw // gs, "guiheight": sh // gs}
        print("\n%d x %d (gui scale %d) -> gui %dx%d" % (sw, sh, gs, ctx["guiwidth"], ctx["guiheight"]))
        for c in containers:
            p = c["__props__"]
            kind = p.get("element_type")
            if c["__type__"] != "element" or not kind:
                continue
            x, y, w, h = element_rect(c, ctx)
            bad = ""
            if min(x, y, w, h) <= -1000:
                bad = "   <<< FancyMenu 가 그리지 못하는 값 (advanced_* 해석 실패)"
            elif w <= 0 or h <= 0 or x < 0 or y < 0 or x + w > ctx["guiwidth"] + 1 or y + h > ctx["guiheight"] + 1:
                bad = "   <<< 화면 밖/0 크기"
            print("  %-16s %-14s x=%-12d y=%-12d w=%-12d h=%-12d%s" % (p.get("instance_identifier"), kind, x, y, w, h, bad))


if __name__ == "__main__":
    default = str(pathlib.Path(__file__).resolve().parents[2]
                  / "pack/config/fancymenu/customization/raks_create_main_menu.txt")
    main(sys.argv[1] if len(sys.argv) > 1 else default)
