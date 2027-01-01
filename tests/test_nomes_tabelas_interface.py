"""Lote Accelerated 24: nomes acessíveis e escopo dos cabeçalhos das tabelas da interface.

Verificação estática e determinística, com a biblioteca padrão. Cobre também as
tabelas renderizadas somente depois de carregar arquivos, que a inspeção no
navegador não alcança sem esses arquivos. Não lê dados pessoais.
"""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILES = ("web/src/analysis.tsx", "web/src/unified-matrix-explorer.tsx")
TABLE_RE = re.compile(r"<table(\s[^>]*)?>")
TH_RE = re.compile(r"<th(\s[^>]*)?>")


def tables(source: str):
    for match in TABLE_RE.finditer(source):
        end = source.find("</table>", match.end())
        yield match, source[match.end(): end if end != -1 else len(source)]


class NomesDeTabelasTest(unittest.TestCase):
    def test_toda_tabela_tem_nome_acessivel(self):
        checked = 0
        for rel in FILES:
            source = (ROOT / rel).read_text(encoding="utf-8")
            for match, body in tables(source):
                checked += 1
                attrs = match.group(1) or ""
                named = "aria-label=" in attrs or "aria-labelledby=" in attrs or "<caption" in body
                line = source.count("\n", 0, match.start()) + 1
                self.assertTrue(named, f"{rel}:{line}: tabela sem nome acessível")
        self.assertGreaterEqual(checked, 64)

    def test_cabecalhos_de_coluna_declaram_scope(self):
        checked = 0
        for rel in FILES:
            source = (ROOT / rel).read_text(encoding="utf-8")
            for head in re.finditer(r"<thead>.*?</thead>", source, re.S):
                for th in TH_RE.finditer(head.group(0)):
                    checked += 1
                    attrs = th.group(1) or ""
                    self.assertRegex(attrs, r'\bscope="(col|colgroup)"', f"{rel}: cabeçalho de coluna sem scope")
        self.assertGreater(checked, 0)

    def test_cruzamento_da_matriz_unificada_usa_o_titulo_existente(self):
        source = (ROOT / "web/src/unified-matrix-explorer.tsx").read_text(encoding="utf-8")
        self.assertIn('data-testid="unified-crosswalk-table" aria-labelledby="unified-matrix-table-title"', source)
        self.assertIn('id="unified-matrix-table-title"', source)

    def test_regiao_de_rolagem_do_cruzamento_e_acessivel_por_teclado(self):
        """Lote Accelerated 25: o contêiner rolável do cruzamento é uma região nomeada e focável."""
        source = (ROOT / "web/src/unified-matrix-explorer.tsx").read_text(encoding="utf-8")
        wrapper = '<div className="table-wrap" role="region" aria-labelledby="unified-matrix-table-title" tabIndex={0}>'
        self.assertEqual(source.count(wrapper), 1)
        start = source.index(wrapper)
        table = source.index('data-testid="unified-crosswalk-table"', start)
        self.assertNotIn("</div>", source[start:table])
        self.assertIn('id="unified-matrix-table-title"', source)


if __name__ == "__main__":
    unittest.main()
