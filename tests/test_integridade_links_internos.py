"""Integridade estática dos links internos da interface (Lote Accelerated 22).

Usa somente a biblioteca padrão do Python e roda no job Python da CI sem
depender de node_modules. Extrai rotas, seções e links do código da interface.
Verificação estrutural e descritiva; nenhum dado pessoal é lido.

Uso direto: python3 tests/test_integridade_links_internos.py --listar
"""
from __future__ import annotations

import bisect
import copy
import json
import re
import sys
import unittest
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]
BT = chr(96)
OPEN = "$" + "{"

# Aliases antigos aceitos pelo leitor do endereço. Cada um deve continuar
# canonizado na leitura do endereço recebido, como no Lote Accelerated 21.
LEGACY_ANALYSIS_SECTIONS = {
    "governanca-catalogos": (
        "auditoria-catalogos",
        "Lote Accelerated 21: antigo atalho da linhagem SKAE para a auditoria de catálogos.",
    ),
}

# Âncoras locais que não são páginas.
LOCAL_ANCHORS = {
    ("web/src/main.tsx", "principal"): "Pular para o conteúdo da página atual.",
}

COLOR = re.compile(r"#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\Z")


def load_sources(root: Path = ROOT) -> dict[str, str]:
    sources: dict[str, str] = {}
    for p in sorted((root / "web/src").rglob("*")):
        if p.is_file() and p.suffix in {".ts", ".tsx", ".js", ".jsx"}:
            sources[p.relative_to(root).as_posix()] = p.read_text(encoding="utf-8")
    extra = ["web/index.html", "server/src/storage/evidence.rs", "catalog/hmaa-protocols.json"]
    for p in sorted((root / "server/src").rglob("*.rs")):
        rel = p.relative_to(root).as_posix()
        if rel not in extra and re.search(r"""\broute\s*:\s*"#""", p.read_text(encoding="utf-8")):
            extra.append(rel)
    for rel in extra:
        sources[rel] = (root / rel).read_text(encoding="utf-8")
    return sources


@dataclass
class Literal:
    value: str
    start: int
    end: int


@dataclass
class Lexed:
    code: str
    literals: list[Literal] = field(default_factory=list)


@lru_cache(maxsize=128)
def lex(text: str) -> Lexed:
    """Separa comentários e literais, preservando linhas e posições."""
    out = list(text)
    literals: list[Literal] = []
    n = len(text)

    def blank(a: int, b: int) -> None:
        for k in range(a, b):
            if out[k] != "\n":
                out[k] = " "

    def scan(i: int, nested: bool = False) -> int:
        depth = 0
        while i < n:
            c = text[i]
            if text.startswith("//", i):
                j = text.find("\n", i)
                j = n if j < 0 else j
                blank(i, j)
                i = j
                continue
            if text.startswith("/*", i):
                j = text.find("*/", i + 2)
                j = n if j < 0 else j + 2
                blank(i, j)
                i = j
                continue
            if c in "\"'":
                j = i + 1
                while j < n and text[j] != c and text[j] != "\n":
                    j += 2 if text[j] == "\\" else 1
                if j < n and text[j] == c:
                    literals.append(Literal(text[i + 1:j], i, j + 1))
                    i = j + 1
                else:
                    i += 1  # apóstrofo em texto JSX
                continue
            if c == BT:
                j = i + 1
                while j < n and text[j] != BT:
                    if text[j] == "\\":
                        j += 2
                    elif text.startswith(OPEN, j):
                        j = scan(j + 2, True)
                    else:
                        j += 1
                j = min(j, n - 1)
                literals.append(Literal(text[i + 1:j], i, j + 1))
                i = j + 1
                continue
            if c == "/" and i + 1 < n and text[i + 1] not in "/* \n":
                k = i - 1
                while k >= 0 and out[k] in " \t":
                    k -= 1
                prev = out[k] if k >= 0 else ""
                if prev and prev in "=(:,[!&|?{};":
                    j = i + 1
                    in_class = False
                    while j < n and text[j] != "\n":
                        if text[j] == "\\":
                            j += 2
                            continue
                        if text[j] == "[":
                            in_class = True
                        elif text[j] == "]":
                            in_class = False
                        elif text[j] == "/" and not in_class:
                            break
                        j += 1
                    if j < n and text[j] == "/":
                        i = j + 1
                        continue
            if nested:
                if c == "{":
                    depth += 1
                elif c == "}":
                    if depth == 0:
                        return i + 1
                    depth -= 1
            i += 1
        return i

    scan(0)
    literals.sort(key=lambda x: x.start)
    return Lexed("".join(out), literals)


def expression_end(text: str, start: int) -> int:
    stack: list[str] = []
    pairs = {"(": ")", "[": "]", "{": "}"}
    i = start
    while i < len(text):
        c = text[i]
        if c in "\"'" or c == BT:
            j = i + 1
            while j < len(text) and text[j] != c:
                j += 2 if text[j] == "\\" else 1
            i = j + 1
            continue
        if c in pairs:
            stack.append(pairs[c])
        elif c in ")]}":
            if not stack:
                return i
            stack.pop()
        elif c in ",;\n" and not stack:
            return i
        i += 1
    return i


def segment(text: str, start_pattern: str, end_pattern: str) -> str | None:
    m = re.search(start_pattern, text)
    if not m:
        return None
    e = re.search(end_pattern, text[m.end():])
    return text[m.start():m.end() + e.start()] if e else None


@dataclass
class Ref:
    file: str
    line: int
    kind: str
    value: str

    def describe(self) -> str:
        return f"{self.file}:{self.line}: {self.kind} {self.value!r}"


@dataclass
class Result:
    routes: set[str] = field(default_factory=set)
    sections: dict[str, str] = field(default_factory=dict)
    refs: list[Ref] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


def element_ids(text: str) -> set[str]:
    ids = set(re.findall(r"""(?<![\w.-])id\s*=\s*\\?["']([^"'\\]+)""", text))
    ids.update(re.findall(r"""(?<![\w.-])id\s*=\s*\{\s*['"]([^'"]+)['"]\s*\}""", text))
    for m in re.finditer(r"""(?<![\w.-])id\s*=\s*\{([^}\n]*\?[^}\n]*)\}""", text):
        ids.update(re.findall(r"""['"]([^'"]+)['"]""", m.group(1).split("?", 1)[1]))
    return ids


def check(sources: dict[str, str]) -> Result:
    r = Result()
    lexed = {p: lex(s) for p, s in sorted(sources.items()) if p.startswith("web/src/")}
    code = {p: x.code for p, x in lexed.items()}
    navigation = code.get("web/src/navigation.tsx", "")
    main = code.get("web/src/main.tsx", "")
    analysis = code.get("web/src/analysis.tsx", "")

    nav_parts = []
    for name in ("investigation", "activities", "advanced"):
        part = segment(navigation, rf"\bconst {name}\s*=", r"\bas const\b")
        if part is None:
            r.errors.append(f"web/src/navigation.tsx: lista de rotas '{name}' não encontrada")
        else:
            nav_parts.append(part)
    route_list = re.findall(r"""\bid\s*:\s*['"]([^'"]+)['"]""", "\n".join(nav_parts))
    r.routes = set(route_list)
    if len(route_list) != len(r.routes):
        r.errors.append("web/src/navigation.tsx: rotas duplicadas")
    rendered = set(re.findall(r"""\bpage\s*===\s*['"]([^'"]+)['"]""", main))
    for missing in sorted(r.routes ^ rendered):
        r.errors.append(f"rota {missing!r}: navegação e renderização em web/src/main.tsx divergem")

    analysis_ids = element_ids(analysis)
    all_ids: set[str] = set(element_ids(sources.get("web/index.html", "")))
    for text in code.values():
        all_ids.update(element_ids(text))

    effect = segment(
        analysis,
        r"useEffect\(\(\)\s*=>\s*\{\s*if\s*\(\s*targetSection\s*===",
        r"\},\s*\[\s*targetSection\s*,",
    )
    if effect is None:
        r.errors.append("web/src/analysis.tsx: efeito de navegação entre seções não encontrado")
        effect = ""
    branches = list(re.finditer(r"""\bif\s*\(\s*targetSection\s*===\s*['"]([^'"]+)['"]""", effect))
    for i, m in enumerate(branches):
        name = m.group(1)
        body = effect[m.end():branches[i + 1].start() if i + 1 < len(branches) else len(effect)]
        targets = re.findall(r"""document\.getElementById\(\s*['"]([^'"]+)['"]\s*\)""", body)
        if len(targets) != 1:
            r.errors.append(f"web/src/analysis.tsx: seção {name!r} sem um único elemento de destino")
            continue
        if targets[0] not in analysis_ids:
            r.errors.append(
                f"web/src/analysis.tsx: seção {name!r} aponta para o elemento inexistente {targets[0]!r}"
            )
            continue
        r.sections[name] = targets[0]

    parser = segment(analysis, r"function parseAnalysisHash\(", r"\n\}") or ""
    canonicalizer = segment(
        analysis,
        r"""useEffect\(\(\)\s*=>\s*\{\s*if\s*\(\s*!route\s*\|\|\s*!route\.startsWith\(\s*['"]#analise['"]""",
        r"\},\s*\[\s*route\s*\]",
    ) or ""
    for alias, (canonical, description) in sorted(LEGACY_ANALYSIS_SECTIONS.items()):
        if not description.strip() or canonical not in r.sections:
            r.errors.append(f"alias antigo {alias!r}: destino canônico inválido {canonical!r}")
        a, c = re.escape(alias), re.escape(canonical)
        if not re.search(
            rf"""params\.get\(\s*['"]secao['"]\s*\)\s*\|\|\s*['"]['"]\s*\)\s*===\s*['"]{a}['"]\s*\?\s*['"]{c}['"]""",
            parser,
        ):
            r.errors.append(f"alias antigo {alias!r}: leitura do endereço não o converte em {canonical!r}")
        if not (
            re.search(rf"""\.get\(\s*['"]secao['"]\s*\)\s*===\s*['"]{a}['"]""", canonicalizer)
            and "window.history.replaceState(null, '', canonical)" in canonicalizer
            and re.search(r"secao\s*:\s*parsed\.targetSection", canonicalizer)
        ):
            r.errors.append(f"alias antigo {alias!r}: canonicalização no endereço recebido ausente")

    line_index = {p: [m.start() for m in re.finditer("\n", s)] for p, s in sources.items()}

    def ref(p: str, pos: int, kind: str, value: str) -> Ref:
        item = Ref(p, bisect.bisect_left(line_index[p], pos) + 1, kind, value)
        r.refs.append(item)
        return item

    def fail(item: Ref, message: str) -> None:
        r.errors.append(f"{item.describe()}: {message}")

    def unknown(p: str, pos: int, value: str) -> None:
        fail(ref(p, pos, "expressão dinâmica", value), "origem não registrada; declare os valores possíveis")

    def check_section(p: str, pos: int, value: str, kind: str = "seção") -> None:
        value = value.strip()
        if not value:
            return
        if OPEN in value:
            template = re.fullmatch(r"\$\{(.+)\}", value, re.S)
            expr = re.sub(r"\s+", "", template.group(1) if template else value)
            item = ref(p, pos, "seção dinâmica", expr)
            known = {
                ("web/src/analysis.tsx", "item.id"),
                ("web/src/analysis.tsx", "encodeURIComponent(sectionId)"),
                ("web/src/analysis.tsx", "dom.section_anchor"),
            }
            if (p, expr) not in known:
                fail(item, "expressão dinâmica não registrada; declare a origem dos seus valores")
            return
        item = ref(p, pos, kind, value)
        alias = LEGACY_ANALYSIS_SECTIONS.get(value)
        if value not in r.sections and not (alias and alias[0] in r.sections):
            fail(item, "seção inexistente na Análise")

    def split_query(query: str) -> list[str]:
        parts, current = [], []
        i = depth = 0
        while i < len(query):
            if query.startswith(OPEN, i):
                depth += 1
                current.append(OPEN)
                i += 2
                continue
            c = query[i]
            if c == "}" and depth:
                depth -= 1
            if c == "&" and not depth:
                parts.append("".join(current))
                current = []
            else:
                current.append(c)
            i += 1
        parts.append("".join(current))
        return parts

    def check_link(p: str, pos: int, value: str) -> None:
        link = value[1:] if value.startswith("/#") else value
        path, sep, query = link[1:].partition("?")
        item = ref(p, pos, "link", value)
        if (p, path) in LOCAL_ANCHORS:
            if path not in element_ids(code.get(p, "")) or sep:
                fail(item, "âncora local inexistente")
        elif path not in r.routes:
            fail(item, "rota inexistente")
        if sep:
            for part in split_query(query):
                key, _, raw = part.partition("=")
                if unquote(key) == "secao":
                    if path != "analise":
                        fail(item, "parâmetro secao usado fora da rota #analise")
                    elif OPEN in raw:
                        check_section(p, pos, raw)
                    else:
                        check_section(p, pos, unquote(raw.replace("+", " ")))

    menu = segment(analysis, r"const analysisSectionLinks\s*=", r"return items\.filter")
    if menu is None:
        r.errors.append("web/src/analysis.tsx: lista analysisSectionLinks não encontrada")
        menu = ""
    menu_start = analysis.find("const analysisSectionLinks")
    for m in re.finditer(r"""\bid\s*:\s*['"]([^'"]*)['"]""", menu):
        if m.group(1):
            check_section("web/src/analysis.tsx", menu_start + m.start(), m.group(1), "seção do menu")

    evidence_path = "server/src/storage/evidence.rs"
    evidence = sources.get(evidence_path, "")
    domains = list(re.finditer(r"Self::build_consolidated_domain\s*\(", evidence))
    if not domains:
        r.errors.append(f"{evidence_path}: nenhuma âncora de domínio encontrada")
    rust_strings = "".join(
        r"""\s*"(?P<g%d>(?:[^"\\]|\\.)*)"\s*,""" % i for i in range(4)
    )
    for m in domains:
        call = re.match(rust_strings, evidence[m.end():], re.S)
        if not call:
            fail(ref(evidence_path, m.start(), "domínio", "<não literal>"), "âncora de domínio não reconhecida")
        else:
            check_section(evidence_path, m.start(), call.group("g3"), "seção de domínio")

    # O clique no mapa de domínios deve resolver um elemento existente.
    bridge_marker = "atlasDomainCoverage.domain_bridge.map((dom) => ("
    bridge_start = analysis.find(bridge_marker)
    if bridge_start < 0:
        r.errors.append("web/src/analysis.tsx: tabela de domínios do Atlas não encontrada")
    else:
        bridge_body = analysis[bridge_start:].split("</tr>", 1)[0]
        special = re.search(
            r"document\.getElementById\(\s*dom\.section_anchor\s*===\s*'cobertura'\s*\?\s*'([^']+)'\s*:\s*dom\.section_anchor\s*,?\s*\)",
            bridge_body,
        )
        direct = re.search(r"document\.getElementById\(\s*dom\.section_anchor\s*\)", bridge_body)
        if not special and not direct:
            fail(ref("web/src/analysis.tsx", bridge_start, "clique em domínio", "<não reconhecido>"),
                 "tratamento do clique não reconhecido")
        for m in domains:
            call = re.match(rust_strings, evidence[m.end():], re.S)
            if not call:
                continue
            anchor = call.group("g3")
            target = special.group(1) if special and anchor == "cobertura" else anchor
            if target not in analysis_ids:
                fail(ref("web/src/analysis.tsx", bridge_start, "clique em domínio", anchor),
                     f"elemento inexistente {target!r} no clique")

    embedded_href = re.compile(r"""(?<![\w-])(?:href|xlink:href)\s*=\s*\\?["'](/?#[^"'\\]*)""")

    def check_concatenated(p: str, pos: int, text: str) -> bool:
        concat = re.match(r"\s*\+\s*", text[pos:])
        if not concat:
            return False
        start = pos + concat.end()
        expr = text[start:expression_end(text, start)].strip()
        mm = re.fullmatch(r"""(['"])(.*)\1""", expr)
        if mm:
            check_section(p, start, mm.group(2))
        else:
            unknown(p, start, expr)
        return True

    for p, x in lexed.items():
        text = x.code
        seen: set[int] = set()
        explicit_positions: set[int] = set()
        for m in re.finditer(r"""(?<![\w-])(?:href|xlinkHref)\s*=\s*\{""", text):
            start = m.end()
            end = expression_end(text, start)
            for lit in x.literals:
                if start <= lit.start < end:
                    explicit_positions.add(lit.start)

        for lit in x.literals:
            v = lit.value
            before = text[max(0, lit.start - 100):lit.start]
            explicit = bool(re.search(
                r"""(?:\b(?:href|xlinkHref)\s*=\s*\{?\s*|\bhash\s*=\s*|\b(?:route|href)\s*:\s*)$""",
                before,
            ))
            if v.startswith("#") or v.startswith("/#"):
                after = text[lit.end:lit.end + 80]
                if v == "#":
                    if re.match(r"\s*\+\s*id\b", after) and p == "web/src/navigation.tsx":
                        for route in sorted(r.routes):
                            check_link(p, lit.start, "#" + route)
                    else:
                        unknown(p, lit.start, v + after.split("\n")[0])
                    seen.add(lit.start)
                    continue
                fragment = v[2:] if v.startswith("/#") else v[1:]
                in_href = lit.start in explicit_positions
                if COLOR.fullmatch(v) and not explicit:
                    continue
                if not explicit and not in_href and (not fragment or re.search(r"\s", fragment)):
                    continue  # títulos Markdown e textos exportados
                check_link(p, lit.start, v)
                seen.add(lit.start)
                if re.search(r"[?&]secao=$", v):
                    check_concatenated(p, lit.end, text)

            # Links em HTML gerado dentro de strings ou templates.
            for m in embedded_href.finditer(v):
                check_link(p, lit.start + 1 + m.start(), m.group(1))

            for m in re.finditer(r"url\(\s*#([A-Za-z_][\w-]*)\s*\)", v):
                item = ref(p, lit.start + 1 + m.start(), "referência SVG", m.group(1))
                if m.group(1) not in all_ids:
                    fail(item, "elemento SVG inexistente")

        for lit in x.literals:
            if lit.start in seen:
                continue
            v = lit.value
            covered = [m.span() for m in embedded_href.finditer(v)]
            for m in re.finditer(r"""(?:^|[?&#\s])secao=""", v):
                if any(a <= m.start() < b for a, b in covered):
                    continue
                value_match = re.match(
                    r"""((?:\$\{[^{}]*\}|[^&\s"'<>$])*)""", v[m.end():]
                )
                value = value_match.group(1) if value_match else ""
                pos = lit.start + 1 + m.start()
                if not value:
                    if not (
                        m.end() == len(v) and check_concatenated(p, lit.end, text)
                    ):
                        unknown(p, pos, "secao=")
                else:
                    check_section(p, pos, value if OPEN in value else unquote(value))

        # Propriedades secao: '...' em objetos passados a analysisHref.
        for m in re.finditer(r"""(?:\bsecao|['"]secao['"])\s*:\s*""", text):
            start = m.end()
            expr = re.sub(r"\s+", " ", text[start:expression_end(text, start)].strip())
            mm = re.fullmatch(r"""(['"\x60])(.*)\1""", expr, re.S)
            if mm:
                check_section(p, m.start(), mm.group(2))
            elif p == "web/src/analysis.tsx" and expr in {"parsed.targetSection", "targetSection"}:
                continue
            elif "?" in expr:
                for branch in expr.split("?", 1)[1].split(":"):
                    bm = re.fullmatch(r"""(['"])(.*)\1""", branch.strip(), re.S)
                    if bm:
                        check_section(p, m.start(), bm.group(2))
                    else:
                        unknown(p, m.start(), expr)
            else:
                unknown(p, m.start(), expr)

        for m in re.finditer(r"""\.(?:set|append)\(\s*['"]secao['"]\s*,\s*""", text):
            start = m.end()
            expr = text[start:expression_end(text, start)].strip()
            mm = re.fullmatch(r"""(['"])(.*)\1""", expr, re.S)
            if mm:
                check_section(p, m.start(), mm.group(2))
            elif p == "web/src/atlas-links.ts" and expr == "params.secao.trim()":
                continue
            else:
                unknown(p, m.start(), expr)

        # Navegação direta pelos botões da Análise.
        known_direct = {
            "parsed.targetSection", "anchor", "sectionId", "anchor: string",
            "sectionId: string", "event.target.value", "item.id",
            "dom.section_anchor", "domain.section_anchor",
            "analysisSectionLinks[currentAnalysisSectionIndex - 1].id",
            "analysisSectionLinks[currentAnalysisSectionIndex + 1].id",
        }
        for m in re.finditer(
            r"""\b(setTargetSection|jumpToAnalysisSection|jumpToAuditSection)\(\s*""", text
        ):
            start = m.end()
            expr = text[start:expression_end(text, start)].strip()
            mm = re.fullmatch(r"""(['"])(.*)\1""", expr, re.S)
            if mm:
                check_section(p, m.start(), mm.group(2), "navegação direta")
            elif p != "web/src/analysis.tsx" or expr not in known_direct:
                unknown(p, m.start(), expr)

        # Chamadas ao construtor precisam usar objetos explícitos.
        for m in re.finditer(r"(?<![\w.])analysisHref\(\s*", text):
            if re.search(r"function\s+$", text[max(0, m.start() - 20):m.start()]):
                continue
            start = m.end()
            if start < len(text) and text[start] == ")":
                continue
            if start >= len(text) or text[start] != "{":
                unknown(p, m.start(), text[start:expression_end(text, start)].strip())
                continue
            body = text[start + 1:expression_end(text, start + 1)]
            if "..." in body or re.search(r"(?:^|,)\s*secao\s*(?:,|$)", body):
                unknown(p, m.start(), body.strip())

    for m in embedded_href.finditer(sources.get("web/index.html", "")):
        check_link("web/index.html", m.start(), m.group(1))

    for p, s in sorted(sources.items()):
        if p.startswith("server/src/"):
            for m in re.finditer(r"""\broute\s*:\s*"([^"\n]*)"\s*[,}]""", s):
                value = m.group(1)
                if value.startswith("#") or value.startswith("/#"):
                    check_link(p, m.start(), value)

    catalog_path = "catalog/hmaa-protocols.json"
    catalog = sources.get(catalog_path, "{}")

    def walk(obj: object) -> None:
        if isinstance(obj, dict):
            for k, v in obj.items():
                if k in {"route", "href"} and isinstance(v, str) and (v.startswith("#") or v.startswith("/#")):
                    pos = catalog.find(json.dumps(v, ensure_ascii=False))
                    check_link(catalog_path, max(pos, 0), v)
                else:
                    walk(v)
        elif isinstance(obj, list):
            for v in obj:
                walk(v)

    walk(json.loads(catalog))
    r.errors = sorted(set(r.errors))
    return r


class IntegridadeLinksInternosTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.sources = load_sources()
        cls.result = check(cls.sources)

    def mutated(self, path: str, old: str, new: str) -> Result:
        data = copy.copy(self.sources)
        self.assertIn(old, data[path])
        data[path] = data[path].replace(old, new, 1)
        return check(data)

    def added(self, snippet: str) -> Result:
        data = copy.copy(self.sources)
        data["web/src/zz-sintetico.tsx"] = snippet.replace("BTK", BT).replace("TMPL", OPEN)
        return check(data)

    def assertDead(self, result: Result, value: str) -> None:
        self.assertTrue(
            any(value in error for error in result.errors),
            f"destino inexistente {value!r} não foi detectado; erros: {result.errors}",
        )

    def test_todos_os_links_internos_resolvem(self) -> None:
        self.assertEqual(self.result.errors, [], "\n".join(self.result.errors))

    def test_extracao_nao_fica_vazia(self) -> None:
        self.assertIn("analise", self.result.routes)
        self.assertIn("auditoria-catalogos", self.result.sections)
        self.assertGreater(sum(x.kind == "link" for x in self.result.refs), 0)
        self.assertGreater(sum(x.kind == "seção" for x in self.result.refs), 0)

    def test_detecta_secao_inexistente_em_todas_as_formas(self) -> None:
        snippets = [
            '<a href="#analise?secao=secao-inexistente">x</a>',
            "<a href={'#analise?busca=sono&secao=secao-inexistente'}>x</a>",
            "const x = analysisHref({ secao: 'secao-inexistente' })",
            "const x = '?secao=secao-inexistente'",
            'const x = BTK<a href="#analise?secao=secao-inexistente">x</a>BTK',
            "const x = '#analise?secao=secao%2Dinexistente'",
            "query.set('secao', 'secao-inexistente')",
            "jumpToAnalysisSection('secao-inexistente')",
            "const x = analysisHref({ secao: ok ? 'auditoria-catalogos' : 'secao-inexistente' })",
            "const x = '#analise?secao=' + 'secao-inexistente'",
        ]
        for snippet in snippets:
            with self.subTest(snippet=snippet):
                self.assertDead(self.added(snippet), "secao-inexistente")

    def test_detecta_rota_inexistente(self) -> None:
        cases = [
            ('<a href="#rota-inexistente">x</a>', "rota-inexistente"),
            ("const x = '/#rota-inexistente'", "rota-inexistente"),
            ("window.location.hash = '#rota-inexistente'", "rota-inexistente"),
            ('<a href={ok ? "#analise" : "#rota-inexistente"}>x</a>', "rota-inexistente"),
            ('const x = BTK<a href="#rota-inexistente">x</a>BTK', "rota-inexistente"),
            ('<a href="#abc">x</a>', "#abc"),
        ]
        for snippet, value in cases:
            with self.subTest(snippet=snippet):
                self.assertDead(self.added(snippet), value)

    def test_detecta_expressao_dinamica_nao_registrada(self) -> None:
        for snippet in [
            "const x = BTK#analise?secao=TMPLdesconhecida}BTK",
            "const x = analysisHref({ secao: desconhecida })",
            "const x = analysisHref(desconhecida)",
            "const x = '#' + desconhecida",
            "const x = analysisHref({ ...desconhecida })",
            "const x = BTK#TMPLdesconhecida}BTK",
        ]:
            with self.subTest(snippet=snippet):
                result = self.added(snippet)
                self.assertTrue(any("zz-sintetico.tsx" in e for e in result.errors), result.errors)

    def test_detecta_remocao_do_elemento_ou_da_rota(self) -> None:
        removed = self.mutated("web/src/analysis.tsx", 'id="auditoria-catalogos"', 'id="outro-elemento"')
        self.assertDead(removed, "auditoria-catalogos")
        route = self.mutated("web/src/main.tsx", "page === 'academy'", "page === 'outra-pagina'")
        self.assertDead(route, "academy")
        anchor = self.mutated("web/src/main.tsx", '<main id="principal"', '<main id="outro-principal"')
        self.assertDead(anchor, "principal")

    def test_detecta_destinos_invalidos_vindos_do_servidor_e_catalogo(self) -> None:
        data = copy.copy(self.sources)
        changed, count = re.subn(
            r'("HIAV",\s*"Cobertura descritiva de evidências",\s*)"cobertura"',
            r'\1"dominio-inexistente"',
            data["server/src/storage/evidence.rs"],
            count=1,
        )
        self.assertEqual(count, 1)
        data["server/src/storage/evidence.rs"] = changed
        self.assertDead(check(data), "dominio-inexistente")

        data = copy.copy(self.sources)
        catalog = json.loads(data["catalog/hmaa-protocols.json"])
        catalog["sintetico"] = {"route": "#catalogo-inexistente"}
        data["catalog/hmaa-protocols.json"] = json.dumps(catalog)
        self.assertDead(check(data), "catalogo-inexistente")

    def test_detecta_clique_de_dominio_sem_elemento(self) -> None:
        broken = self.mutated(
            "web/src/analysis.tsx",
            "dom.section_anchor === 'cobertura' ? 'analysis-page-title' : dom.section_anchor,",
            "dom.section_anchor === 'cobertura' ? 'elemento-inexistente' : dom.section_anchor,",
        )
        self.assertDead(broken, "elemento-inexistente")

    def test_aliases_antigos_exigem_canonicalizacao(self) -> None:
        result = self.added('<a href="#analise?secao=governanca-catalogos">x</a>')
        self.assertEqual(result.errors, [])
        broken = self.mutated(
            "web/src/analysis.tsx",
            "route.slice(queryIndex + 1)).get('secao') === 'governanca-catalogos'",
            "route.slice(queryIndex + 1)).get('secao') === 'outro-alias'",
        )
        self.assertDead(broken, "governanca-catalogos")

    def test_cores_comentarios_e_links_externos_nao_sao_rotas(self) -> None:
        result = self.added(
            """// <a href="#rota-em-comentario">x</a>
/* const x = '#outra-rota-em-comentario' */
const cor = '#2563eb'
const externo = <a href="https://example.org/#secao">x</a>
const markdown = '# Título exportado'
const valido = <a href="#analise?secao=auditoria-catalogos">x</a>
"""
        )
        self.assertEqual(result.errors, [])

    def test_secao_em_outra_rota_e_rejeitada(self) -> None:
        self.assertDead(self.added('<a href="#atlas?secao=auditoria-catalogos">x</a>'), "#atlas")

    def test_execucao_deterministica(self) -> None:
        again = check(dict(reversed(list(self.sources.items()))))
        self.assertEqual(self.result.errors, again.errors)
        key = lambda x: (x.file, x.line, x.kind, x.value)
        self.assertEqual(sorted(map(key, self.result.refs)), sorted(map(key, again.refs)))


if __name__ == "__main__":
    if "--listar" in sys.argv:
        result = check(load_sources())
        print(json.dumps({
            "rotas": sorted(result.routes),
            "secoes": result.sections,
            "referencias": len(result.refs),
            "erros": result.errors,
        }, ensure_ascii=False, indent=2))
        sys.exit(1 if result.errors else 0)
    unittest.main()
