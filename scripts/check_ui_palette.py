#!/usr/bin/env python3
"""Fail on unapproved literal UI colors. Explicit inputs only; not a rendered screenshot test."""
import argparse
import colorsys
import fnmatch
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PALETTE = ROOT / "policies/brebre-colors.json"
SOURCE_EXTS = {".css", ".scss", ".less", ".html", ".htm", ".svg", ".js", ".jsx",
               ".ts", ".tsx", ".vue", ".svelte", ".astro", ".xml", ".kt", ".dart"}
MARKUP_EXTS = {".html", ".htm", ".svg", ".xml"}
SKIP_DIRS = {".git", "node_modules", "dist", "build", "coverage", ".next", "vendor",
             "__pycache__", "tests", "test", "__tests__"}

HEX = re.compile(r"(?<![\w-])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![0-9a-f])", re.I)
ANDROID = re.compile(r"(?<![\w])0x[0-9a-f]{8}(?![0-9a-f])", re.I)
FUNC_HEAD = re.compile(r"\b(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color-mix|light-dark)\s*\(", re.I)
CSS_COLOR_HEAD = re.compile(
    r"\bcolor\s*\(\s*(?:srgb(?:-linear)?|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz(?:-d50|-d65)?)\b",
    re.I,
)
GRADIENT_OR_SHADOW_HEAD = re.compile(
    r"\b(?:(?:repeating-)?(?:linear|radial|conic)-gradient|drop-shadow)\s*\(",
    re.I,
)
TAILWIND = re.compile(
    r"\b(?:bg|text|border|ring|ring-offset|fill|stroke|from|via|to|outline|shadow|decoration|accent|caret|divide|placeholder)-"
    r"(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}(?:/\d{1,3})?\b",
    re.I,
)
TAILWIND_ARBITRARY_NAMED = re.compile(
    r"\b(?:bg|text|border|ring|ring-offset|fill|stroke|from|via|to|outline|shadow|decoration|accent|caret|divide|placeholder)-\[([a-z]+)\]",
    re.I,
)
COMPOSE = re.compile(r"\bColor\.(?!Black\b|White\b|Transparent\b)([A-Za-z]+)\b")
ATTR_COLOR = re.compile(
    r"\b(fill|stroke|color|stop-color|flood-color|lighting-color|bgcolor)\s*=\s*(['\"])([^'\"]*)\2",
    re.I,
)
COLOR_PROP = re.compile(
    r"(?<![\w-])("
    r"background(?:-color|-image)?|"
    r"color|"
    r"border(?:-(?:top|right|bottom|left|inline(?:-(?:start|end))?|block(?:-(?:start|end))?))?(?:-color)?|"
    r"outline(?:-color)?|"
    r"(?:box|text)-shadow|"
    r"fill|stroke|"
    r"caret-color|accent-color|"
    r"text-decoration(?:-color)?|"
    r"column-rule(?:-color)?|"
    r"stop-color|flood-color|lighting-color|scrollbar-color|"
    r"backgroundColor|backgroundImage|"
    r"borderColor|borderTop|borderRight|borderBottom|borderLeft|"
    r"borderTopColor|borderRightColor|borderBottomColor|borderLeftColor|"
    r"outlineColor|boxShadow|textShadow|textDecoration|textDecorationColor|"
    r"caretColor|accentColor|columnRule|columnRuleColor|"
    r"stopColor|floodColor|lightingColor|scrollbarColor|"
    r"--[A-Za-z0-9_-]+"
    r")\s*:",
    re.I,
)
OPAQUE_FUNC_HEAD = re.compile(r"\b(?:url|var|attr|counter|counters|env)\s*\(", re.I)

# Complete CSS Color Module Level 4 named color table (lowercase -> canonical #RRGGBB).
CSS_NAMED_COLORS = {
    "aliceblue": "#F0F8FF", "antiquewhite": "#FAEBD7", "aqua": "#00FFFF",
    "aquamarine": "#7FFFD4", "azure": "#F0FFFF", "beige": "#F5F5DC",
    "bisque": "#FFE4C4", "black": "#000000", "blanchedalmond": "#FFEBCD",
    "blue": "#0000FF", "blueviolet": "#8A2BE2", "brown": "#A52A2A",
    "burlywood": "#DEB887", "cadetblue": "#5F9EA0", "chartreuse": "#7FFF00",
    "chocolate": "#D2691E", "coral": "#FF7F50", "cornflowerblue": "#6495ED",
    "cornsilk": "#FFF8DC", "crimson": "#DC143C", "cyan": "#00FFFF",
    "darkblue": "#00008B", "darkcyan": "#008B8B", "darkgoldenrod": "#B8860B",
    "darkgray": "#A9A9A9", "darkgreen": "#006400", "darkgrey": "#A9A9A9",
    "darkkhaki": "#BDB76B", "darkmagenta": "#8B008B", "darkolivegreen": "#556B2F",
    "darkorange": "#FF8C00", "darkorchid": "#9932CC", "darkred": "#8B0000",
    "darksalmon": "#E9967A", "darkseagreen": "#8FBC8F", "darkslateblue": "#483D8B",
    "darkslategray": "#2F4F4F", "darkslategrey": "#2F4F4F", "darkturquoise": "#00CED1",
    "darkviolet": "#9400D3", "deeppink": "#FF1493", "deepskyblue": "#00BFFF",
    "dimgray": "#696969", "dimgrey": "#696969", "dodgerblue": "#1E90FF",
    "firebrick": "#B22222", "floralwhite": "#FFFAF0", "forestgreen": "#228B22",
    "fuchsia": "#FF00FF", "gainsboro": "#DCDCDC", "ghostwhite": "#F8F8FF",
    "gold": "#FFD700", "goldenrod": "#DAA520", "gray": "#808080",
    "green": "#008000", "greenyellow": "#ADFF2F", "grey": "#808080",
    "honeydew": "#F0FFF0", "hotpink": "#FF69B4", "indianred": "#CD5C5C",
    "indigo": "#4B0082", "ivory": "#FFFFF0", "khaki": "#F0E68C",
    "lavender": "#E6E6FA", "lavenderblush": "#FFF0F5", "lawngreen": "#7CFC00",
    "lemonchiffon": "#FFFACD", "lightblue": "#ADD8E6", "lightcoral": "#F08080",
    "lightcyan": "#E0FFFF", "lightgoldenrodyellow": "#FAFAD2", "lightgray": "#D3D3D3",
    "lightgreen": "#90EE90", "lightgrey": "#D3D3D3", "lightpink": "#FFB6C1",
    "lightsalmon": "#FFA07A", "lightseagreen": "#20B2AA", "lightskyblue": "#87CEFA",
    "lightslategray": "#778899", "lightslategrey": "#778899", "lightsteelblue": "#B0C4DE",
    "lightyellow": "#FFFFE0", "lime": "#00FF00", "limegreen": "#32CD32",
    "linen": "#FAF0E6", "magenta": "#FF00FF", "maroon": "#800000",
    "mediumaquamarine": "#66CDAA", "mediumblue": "#0000CD", "mediumorchid": "#BA55D3",
    "mediumpurple": "#9370DB", "mediumseagreen": "#3CB371", "mediumslateblue": "#7B68EE",
    "mediumspringgreen": "#00FA9A", "mediumturquoise": "#48D1CC", "mediumvioletred": "#C71585",
    "midnightblue": "#191970", "mintcream": "#F5FFFA", "mistyrose": "#FFE4E1",
    "moccasin": "#FFE4B5", "navajowhite": "#FFDEAD", "navy": "#000080",
    "oldlace": "#FDF5E6", "olive": "#808000", "olivedrab": "#6B8E23",
    "orange": "#FFA500", "orangered": "#FF4500", "orchid": "#DA70D6",
    "palegoldenrod": "#EEE8AA", "palegreen": "#98FB98", "paleturquoise": "#AFEEEE",
    "palevioletred": "#DB7093", "papayawhip": "#FFEFD5", "peachpuff": "#FFDAB9",
    "peru": "#CD853F", "pink": "#FFC0CB", "plum": "#DDA0DD",
    "powderblue": "#B0E0E6", "purple": "#800080", "rebeccapurple": "#663399",
    "red": "#FF0000", "rosybrown": "#BC8F8F", "royalblue": "#4169E1",
    "saddlebrown": "#8B4513", "salmon": "#FA8072", "sandybrown": "#F4A460",
    "seagreen": "#2E8B57", "seashell": "#FFF5EE", "sienna": "#A0522D",
    "silver": "#C0C0C0", "skyblue": "#87CEEB", "slateblue": "#6A5ACD",
    "slategray": "#708090", "slategrey": "#708090", "snow": "#FFFAFA",
    "springgreen": "#00FF7F", "steelblue": "#4682B4", "tan": "#D2B48C",
    "teal": "#008080", "thistle": "#D8BFD8", "tomato": "#FF6347",
    "turquoise": "#40E0D0", "violet": "#EE82EE", "wheat": "#F5DEB3",
    "white": "#FFFFFF", "whitesmoke": "#F5F5F5", "yellow": "#FFFF00",
    "yellowgreen": "#9ACD32",
}
NAMED_TOKEN = re.compile(r"(?<![\w.-])([A-Za-z]+)(?![\w(-])")


def canonical_hex(value, android=False):
    digits = value[2:] if android else value[1:]
    if android:  # Kotlin/Android 0xAARRGGBB
        digits = digits[2:]
    elif len(digits) in (3, 4):
        digits = "".join(ch * 2 for ch in digits[:3])
    else:  # CSS #RRGGBBAA is compared by its underlying RGB
        digits = digits[:6]
    return "#" + digits.upper()


def _parse_hue_turns(token):
    lower = token.lower()
    if lower.endswith("turn"):
        return float(lower.removesuffix("turn")) % 1.0
    if lower.endswith("grad"):
        return (float(lower.removesuffix("grad")) % 400.0) / 400.0
    if lower.endswith("rad"):
        return (float(lower.removesuffix("rad")) % (2.0 * math.pi)) / (2.0 * math.pi)
    if lower.endswith("deg"):
        return (float(lower.removesuffix("deg")) % 360.0) / 360.0
    return (float(lower) % 360.0) / 360.0


def function_color(expr):
    name, arguments = expr.split("(", 1)
    name = name.strip().lower()
    body = arguments[:-1].replace(",", " ").replace("/", " ")
    parts = body.split()
    try:
        if name in ("rgb", "rgba") and len(parts) in (3, 4):
            channels = [round(float(s[:-1]) * 2.55) if s.endswith("%") else round(float(s)) for s in parts[:3]]
            if all(0 <= c <= 255 for c in channels):
                return "#" + "".join(f"{c:02X}" for c in channels)
        if name in ("hsl", "hsla") and len(parts) in (3, 4):
            h, s, l = parts[:3]
            if s.endswith("%") and l.endswith("%"):
                hue = _parse_hue_turns(h)
                sat = float(s[:-1]) / 100.0
                light = float(l[:-1]) / 100.0
                if 0.0 <= sat <= 1.0 and 0.0 <= light <= 1.0:
                    r, g, b = colorsys.hls_to_rgb(hue, light, sat)
                    return "#" + "".join(f"{round(v * 255):02X}" for v in (r, g, b))
    except (ValueError, OverflowError):
        pass
    return None  # Unsupported expressions must not silently pass.


def strip_comments(text, ext=""):
    """Replace /* ... */, <!-- ... -->, and // ... comments with spaces, preserving newlines.

    Universal CSS selectors (* { ... }) are never treated as comment lines because
    only actual delimited comments are stripped.
    """
    out = []
    n = len(text)
    i = 0
    quote = None
    is_markup = ext.lower() in MARKUP_EXTS
    while i < n:
        ch = text[i]
        if quote is not None:
            out.append(ch)
            if ch == "\\" and i + 1 < n and not is_markup:
                out.append(text[i + 1])
                i += 2
                continue
            if ch == quote or (ch == "\n" and quote in ("'", '"')):
                quote = None
            i += 1
            continue
        if text.startswith("/*", i):
            end = text.find("*/", i + 2)
            stop = n if end < 0 else end + 2
            for j in range(i, stop):
                out.append("\n" if text[j] == "\n" else " ")
            i = stop
            continue
        if text.startswith("<!--", i):
            end = text.find("-->", i + 4)
            stop = n if end < 0 else end + 3
            for j in range(i, stop):
                out.append("\n" if text[j] == "\n" else " ")
            i = stop
            continue
        if not is_markup and text.startswith("//", i) and (i == 0 or text[i - 1] not in (":", "(")):
            end = text.find("\n", i + 2)
            stop = n if end < 0 else end
            out.extend(" " * (stop - i))
            i = stop
            continue
        if ch == '"' or (ch == "'" and not is_markup):
            quote = ch
        out.append(ch)
        i += 1
    return "".join(out)


def _find_matching_paren(text, open_idx):
    depth = 0
    quote = None
    n = len(text)
    i = open_idx
    while i < n:
        ch = text[i]
        if quote is not None:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == quote or ch == "\n":
                quote = None
        else:
            if ch in ("'", '"'):
                quote = ch
            elif ch == "(":
                depth += 1
            elif ch == ")":
                depth -= 1
                if depth == 0:
                    return i
        i += 1
    return -1


def _iter_balanced_calls(text, head_regex):
    for match in head_regex.finditer(text):
        open_idx = text.find("(", match.start())
        if open_idx < 0:
            continue
        close_idx = _find_matching_paren(text, open_idx)
        if close_idx < 0:
            continue
        yield match.start(), close_idx + 1, text[match.start():close_idx + 1]


def _mask_opaque_functions(fragment):
    """Mask opaque bodies and var identifiers, preserving literal var fallbacks and offsets."""
    chars = list(fragment)
    for start, end, _ in _iter_balanced_calls(fragment, OPAQUE_FUNC_HEAD):
        open_idx = fragment.find("(", start)
        mask_end = end - 1
        if fragment[start:open_idx].strip().lower() == "var":
            # The first unescaped comma separates the custom-property name
            # from its literal fallback; nested calls in that fallback are
            # processed separately by _iter_balanced_calls.
            cursor = open_idx + 1
            while cursor < mask_end:
                if fragment[cursor] == "\\":
                    cursor += 2
                    continue
                if fragment[cursor] == ",":
                    mask_end = cursor
                    break
                cursor += 1
        for idx in range(open_idx + 1, mask_end):
            if chars[idx] != "\n":
                chars[idx] = " "
    # Mask JS template interpolations ${...} so variable identifiers aren't scanned as CSS names.
    i = 0
    n = len(fragment)
    while i < n - 1:
        if fragment[i] == "$" and fragment[i + 1] == "{":
            depth = 1
            j = i + 2
            while j < n and depth > 0:
                if fragment[j] == "{":
                    depth += 1
                elif fragment[j] == "}":
                    depth -= 1
                if depth > 0 and chars[j] != "\n":
                    chars[j] = " "
                j += 1
            i = j
            continue
        i += 1
    return "".join(chars)


CODE_EXTS = {".js", ".jsx", ".ts", ".tsx", ".kt", ".dart"}


def _extract_declaration_value(text, start_idx, is_code=False):
    """Extract a CSS or JS-style declaration value starting right after ':', across lines."""
    n = len(text)
    i = start_idx
    while i < n and text[i] in " \t\r\n":
        i += 1
    if i >= n:
        return i, i
    if text[i] in ("'", '"', "`"):
        quote = text[i]
        val_start = i + 1
        j = val_start
        while j < n:
            ch = text[j]
            if ch == "\\" and j + 1 < n:
                j += 2
                continue
            if ch == quote:
                return val_start, j
            if ch == "\n" and quote in ("'", '"'):
                return val_start, j
            j += 1
        return val_start, n
    val_start = i
    depth = 0
    quote = None
    j = val_start
    while j < n:
        ch = text[j]
        if quote is not None:
            if ch == "\\" and j + 1 < n:
                j += 2
                continue
            if ch == quote or ch == "\n":
                quote = None
            j += 1
            continue
        if ch in ("'", '"'):
            if depth == 0 and not is_code:
                return val_start, j
            quote = ch
        elif ch == "(":
            depth += 1
        elif ch == ")":
            if depth > 0:
                depth -= 1
            else:
                return val_start, j
        elif depth == 0 and ch in (";", "}", ">", "`", "{"):
            return val_start, j
        elif depth == 0 and is_code and ch == "," and j > val_start and text[j - 1] in ("'", '"', ")"):
            return val_start, j
        j += 1
    return val_start, n


def _line_number(text, offset):
    return text.count("\n", 0, offset) + 1


def scan_source(text, allowed, ext=""):
    """Return list of (lineno, literal, problem) for all unapproved colors across a source file."""
    cleaned = strip_comments(text, ext=ext)
    is_code = ext.lower() in CODE_EXTS
    problems = []
    seen_named = set()

    def add_named_from_fragment(fragment, base_offset, prefix=""):
        masked = _mask_opaque_functions(fragment)
        for token in NAMED_TOKEN.finditer(masked):
            name = token.group(1).lower()
            canonical = CSS_NAMED_COLORS.get(name)
            if canonical is None or canonical in allowed:
                continue
            abs_pos = base_offset + token.start(1)
            if abs_pos in seen_named:
                continue
            seen_named.add(abs_pos)
            literal = f"{prefix}{token.group(1)}" if prefix else token.group(1)
            problems.append((_line_number(cleaned, abs_pos), literal, f"{canonical} unapproved named color"))

    for regex, is_android in ((HEX, False), (ANDROID, True)):
        for match in regex.finditer(cleaned):
            value = canonical_hex(match.group(), android=is_android)
            if value not in allowed:
                problems.append((_line_number(cleaned, match.start()), match.group(), f"{value} not an approved token"))

    for head_regex in (FUNC_HEAD, CSS_COLOR_HEAD):
        for start, _, expr in _iter_balanced_calls(cleaned, head_regex):
            value = function_color(expr)
            if value not in allowed:
                compact = " ".join(expr.split())
                problems.append((_line_number(cleaned, start), compact, f"{value or 'unsupported color expression'}"))

    for match in TAILWIND.finditer(cleaned):
        problems.append((_line_number(cleaned, match.start()), match.group(), "unapproved named/framework color"))

    for match in TAILWIND_ARBITRARY_NAMED.finditer(cleaned):
        name = match.group(1).lower()
        canonical = CSS_NAMED_COLORS.get(name)
        if canonical is not None and canonical not in allowed:
            problems.append((_line_number(cleaned, match.start()), match.group(), f"{canonical} unapproved named/framework color"))

    for match in COMPOSE.finditer(cleaned):
        problems.append((_line_number(cleaned, match.start()), match.group(), "unapproved named/framework color"))

    for match in ATTR_COLOR.finditer(cleaned):
        attr_name, quote, val = match.group(1), match.group(2), match.group(3)
        add_named_from_fragment(val, match.start(3), prefix=f"{attr_name}={quote}")

    for start, end, expr in _iter_balanced_calls(cleaned, GRADIENT_OR_SHADOW_HEAD):
        open_idx = cleaned.find("(", start)
        add_named_from_fragment(cleaned[open_idx + 1:end - 1], open_idx + 1)

    for match in COLOR_PROP.finditer(cleaned):
        val_start, val_end = _extract_declaration_value(cleaned, match.end(), is_code=is_code)
        if val_end > val_start:
            add_named_from_fragment(cleaned[val_start:val_end], val_start)

    problems.sort(key=lambda item: (item[0], item[1]))
    return problems


def violations(line, allowed):
    """Return (literal, problem) for explicitly expressed colors on one source line."""
    return [(literal, reason) for _, literal, reason in scan_source(line, allowed)]


def iter_sources(inputs, excludes):
    visited = set()
    for item in inputs:
        path = Path(item)
        if not path.exists():
            raise FileNotFoundError(str(path))
        paths = path.rglob("*") if path.is_dir() else [path]
        for source in paths:
            if not source.is_file() or source.suffix.lower() not in SOURCE_EXTS:
                continue
            if any(part in SKIP_DIRS for part in source.parts):
                continue
            if any(fnmatch.fnmatch(source.as_posix(), rule) or
                   fnmatch.fnmatch(source.name, rule) for rule in excludes):
                continue
            resolved = source.resolve()
            if resolved not in visited:
                visited.add(resolved)
                yield source


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("paths", nargs="+", help="UI source files or directories to inspect")
    parser.add_argument("--exclude", action="append", default=[], metavar="GLOB",
                        help="Explicitly exclude an artwork/vendor path; document authorization")
    parser.add_argument("--json", action="store_true", dest="as_json",
                        help="Emit machine-readable JSON summary")
    args = parser.parse_args(argv)
    approved = {v.upper() for v in json.loads(PALETTE.read_text(encoding="utf-8"))["colors"].values()}
    scanned = 0
    found = []
    try:
        for source in iter_sources(args.paths, args.exclude):
            scanned += 1
            text = source.read_text(encoding="utf-8")
            for lineno, literal, reason in scan_source(text, approved, ext=source.suffix):
                found.append({
                    "file": str(source),
                    "line": lineno,
                    "token": literal,
                    "reason": reason,
                })
                if not args.as_json:
                    print(f"FAIL {source}:{lineno}: {literal} ({reason})")
    except (OSError, UnicodeError, ValueError) as exc:
        if args.as_json:
            print(json.dumps({
                "ok": False,
                "files_scanned": scanned,
                "violations": found,
                "error": str(exc),
            }, indent=2))
        else:
            print(f"ERROR: could not inspect all sources: {exc}", file=sys.stderr)
        return 2
    if not scanned:
        if args.as_json:
            print(json.dumps({
                "ok": False,
                "files_scanned": 0,
                "violations": [],
                "error": "no UI source files scanned; cannot certify compliance",
            }, indent=2))
        else:
            print("ERROR: no UI source files scanned; cannot certify compliance", file=sys.stderr)
        return 2
    if args.as_json:
        print(json.dumps({
            "ok": len(found) == 0,
            "files_scanned": scanned,
            "violations": found,
        }, indent=2))
    else:
        print(f"BreBre UI palette: {scanned} source files checked; {len(found)} violations")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
