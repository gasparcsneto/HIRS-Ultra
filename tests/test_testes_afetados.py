import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from scripts import testes_afetados as ta  # noqa: E402


class SelecaoTest(unittest.TestCase):
    def test_sem_alteracoes_nao_seleciona_suites(self):
        plan = ta.select([])
        self.assertEqual(plan["modo"], "nenhum")
        self.assertEqual(plan["suites"], [])
        self.assertEqual(plan["comandos"], [])

    def test_documentacao_nao_seleciona_suites(self):
        plan = ta.select(["docs/engenharia-ci.md", "README.md"])
        self.assertEqual(plan["modo"], "nenhum")
        self.assertEqual(plan["suites"], [])

    def test_interface_seleciona_playwright(self):
        plan = ta.select(["web/src/analysis.tsx", "web/src/style.css"])
        self.assertEqual(plan["modo"], "parcial")
        self.assertEqual(plan["suites"], ["python", "playwright"])
        self.assertEqual(plan["python"], ["tests.test_integridade_links_internos", "tests.test_nomes_tabelas_interface"])
        self.assertIn("npm --prefix web run build", plan["comandos"])
        self.assertIn("cargo build --locked", plan["comandos"])
        estilo = ta.select(["web/src/style.css"])
        self.assertEqual(estilo["suites"], ["playwright"])

    def test_pesquisa_rust_seleciona_rust_e_playwright(self):
        plan = ta.select(["server/src/research/graph.rs"])
        self.assertEqual(plan["suites"], ["rust", "playwright"])

    def test_catalogo_seleciona_todas_as_suites_sem_modo_integral_por_risco(self):
        plan = ta.select(["catalog/ontology.json", "schemas/ontology.schema.json"])
        self.assertEqual(plan["modo"], "parcial")
        self.assertEqual(plan["suites"], ["rust", "python", "playwright"])
        self.assertEqual(plan["python"], ["tests"])

    def test_script_seleciona_modulos_python_relacionados(self):
        plan = ta.select(["scripts/haes.py", "scripts/tpae.py"])
        self.assertEqual(plan["suites"], ["python"])
        self.assertEqual(plan["python"], ["tests.test_haes", "tests.test_haes_next_lot",
                                          "tests.test_tpae", "tests.test_tpae_workbench"])
        self.assertEqual(plan["comandos"], [
            "python3 -m unittest -v tests.test_haes tests.test_haes_next_lot tests.test_tpae tests.test_tpae_workbench"
        ])

    def test_arquivo_de_teste_python_seleciona_o_proprio_modulo(self):
        plan = ta.select(["tests/test_skae.py"])
        self.assertEqual(plan["python"], ["tests.test_skae"])

    def test_uniao_de_areas_diferentes(self):
        plan = ta.select(["web/src/main.tsx", "scripts/skae.py"])
        self.assertEqual(plan["suites"], ["python", "playwright"])
        self.assertEqual(plan["python"], ["tests.test_integridade_links_internos", "tests.test_nomes_tabelas_interface", "tests.test_skae"])

    def test_deterministico_independe_da_ordem_e_de_repeticoes(self):
        a = ta.select(["scripts/tpae.py", "web/src/main.tsx", "scripts/tpae.py"])
        b = ta.select(["web/src/main.tsx", "scripts/tpae.py"])
        self.assertEqual(json.dumps(a, sort_keys=True), json.dumps(b, sort_keys=True))

    def test_caminhos_criticos_exigem_bateria_integral(self):
        casos = {
            ".github/workflows/ci.yml": "workflow da CI",
            "server/migrations/0013_nova.sql": "migração",
            "server/src/storage/personal.rs": "armazenamento, criptografia ou consentimento",
            "server/src/auth.rs": "autenticação e permissões",
            "server/src/http.rs": "autenticação, permissões e consentimento na API",
            "Cargo.lock": "dependências travadas",
            "web/playwright.config.ts": "configuração dos testes de navegador",
            "scripts/preflight": "verificação obrigatória",
            "web/src/consent-panel.tsx": "consentimento",
            "server/src/research/crypto_helpers.rs": "criptografia",
        }
        for path, motivo in casos.items():
            with self.subTest(path=path):
                plan = ta.select(["docs/engenharia-ci.md", path])
                self.assertEqual(plan["modo"], "integral")
                self.assertEqual(plan["suites"], ["rust", "python", "playwright"])
                self.assertEqual(plan["python"], ["tests"])
                self.assertIn({"arquivo": path, "motivo": motivo}, plan["motivos_integral"])
                self.assertIn("python3 -m unittest discover -s tests -v", plan["comandos"])
                self.assertIn("cargo test --locked", plan["comandos"])

    def test_caminho_desconhecido_exige_bateria_integral(self):
        for path in ["novo/arquivo.txt", "scripts/compare_research.py", "web/vite.config.ts", "tests/dados.json"]:
            with self.subTest(path=path):
                plan = ta.select([path])
                self.assertEqual(plan["modo"], "integral")
                self.assertEqual(plan["motivos_integral"][0]["motivo"], "caminho desconhecido")

    def test_documentacao_com_palavra_critica_continua_documentacao(self):
        plan = ta.select(["docs/verificacao-governanca-consentimento.md"])
        self.assertEqual(plan["modo"], "nenhum")

    def test_todo_arquivo_rastreado_e_classificado_de_forma_estavel(self):
        tracked = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, check=True,
                                 capture_output=True, text=True).stdout.split("\0")
        tracked = [p for p in tracked if p]
        self.assertGreater(len(tracked), 100)
        first = ta.select(tracked)
        second = ta.select(list(reversed(tracked)))
        self.assertEqual(first, second)
        # O workflow da CI está entre os arquivos rastreados e força a bateria integral.
        self.assertEqual(first["modo"], "integral")
        conhecidos = [d for d in first["detalhes"] if d["integral"] != "caminho desconhecido"]
        self.assertGreater(len(conhecidos), len(first["detalhes"]) // 2)


    def test_build_protocol_indicator_matrix_seleciona_modulo(self):
        res = ta.select(["scripts/build_protocol_indicator_matrix.py"])
        self.assertEqual(res["modo"], "parcial")
        self.assertEqual(res["suites"], ["python"])
        self.assertEqual(res["python"], ["tests.test_protocol_indicator_matrix"])

    def test_build_hmaa_family_matrix_seleciona_modulo(self):
        res = ta.select(["scripts/build_hmaa_family_matrix.py"])
        self.assertEqual(res["modo"], "parcial")
        self.assertEqual(res["suites"], ["python"])
        self.assertEqual(res["python"], ["tests.test_hmaa_family_matrix"])

    def test_build_unified_catalog_matrix_seleciona_modulo(self):
        res = ta.select(["scripts/build_unified_catalog_matrix.py"])
        self.assertEqual(res["modo"], "parcial")
        self.assertEqual(res["suites"], ["python"])
        self.assertEqual(res["python"], ["tests.test_unified_catalog_matrix"])

    def test_build_curriculum_matrix_seleciona_modulo(self):
        res = ta.select(["scripts/build_curriculum_matrix.py"])
        self.assertEqual(res["modo"], "parcial")
        self.assertEqual(res["suites"], ["python"])
        self.assertEqual(res["python"], ["tests.test_curriculum_matrix"])

    def test_verify_archival_catalog_attachments_seleciona_modulo(self):
        res = ta.select(["scripts/verify_archival_catalog_attachments.py"])
        self.assertEqual(res["modo"], "parcial")
        self.assertEqual(res["suites"], ["python"])
        self.assertEqual(res["python"], ["tests.test_archival_catalog_attachments"])

class GitTest(unittest.TestCase):
    def git(self, repo, *args):
        return subprocess.run(["git", "-c", "user.name=Teste", "-c", "user.email=teste@example.invalid",
                               "-c", "commit.gpgSign=false", *args], cwd=repo, check=True,
                              capture_output=True, text=True).stdout

    def test_lista_commits_alteracoes_locais_e_nao_rastreados(self):
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp)
            self.git(repo, "init", "--quiet")
            (repo / "docs").mkdir()
            (repo / "docs" / "a.md").write_text("a\n")
            self.git(repo, "add", ".")
            self.git(repo, "commit", "--quiet", "-m", "base")
            base = self.git(repo, "rev-parse", "HEAD").strip()
            (repo / "web" / "src").mkdir(parents=True)
            (repo / "web" / "src" / "novo.ts").write_text("export {}\n")
            self.git(repo, "add", ".")
            self.git(repo, "commit", "--quiet", "-m", "commit")
            (repo / "docs" / "a.md").write_text("b\n")
            (repo / "scripts").mkdir()
            (repo / "scripts" / "skae.py").write_text("# sintético\n")
            self.assertEqual(ta.changed_files(repo, base),
                             ["docs/a.md", "scripts/skae.py", "web/src/novo.ts"])

    def test_renomeacao_inclui_o_caminho_antigo(self):
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp)
            self.git(repo, "init", "--quiet")
            (repo / "server" / "migrations").mkdir(parents=True)
            (repo / "server" / "migrations" / "0001.sql").write_text("-- sintético\n")
            self.git(repo, "add", ".")
            self.git(repo, "commit", "--quiet", "-m", "base")
            base = self.git(repo, "rev-parse", "HEAD").strip()
            (repo / "docs").mkdir()
            self.git(repo, "mv", "server/migrations/0001.sql", "docs/0001.sql")
            changed = ta.changed_files(repo, base)
            self.assertEqual(changed, ["docs/0001.sql", "server/migrations/0001.sql"])
            self.assertEqual(ta.select(changed)["modo"], "integral")

    def criar_repositorio(self, repo):
        self.git(repo, "init", "--quiet")
        (repo / ".gitignore").write_text("/target/\n/web/node_modules/\n*.local\n__pycache__/\n")
        (repo / "docs").mkdir()
        (repo / "docs" / "a.md").write_text("a\n")
        self.git(repo, "add", ".")
        self.git(repo, "commit", "--quiet", "-m", "base")
        return self.git(repo, "rev-parse", "HEAD").strip()

    def test_ignora_artefatos_locais_nao_rastreados_e_caminhos_ignorados(self):
        with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryDirectory() as externo:
            repo = Path(tmp)
            base = self.criar_repositorio(repo)
            (repo / "web" / "src").mkdir(parents=True)
            (repo / "web" / "src" / "main.tsx").write_text("export {}\n")
            # Regra de diretório (/web/node_modules/) não alcança um link simbólico.
            (repo / "web" / "node_modules").symlink_to(externo, target_is_directory=True)
            (repo / "target").symlink_to(externo, target_is_directory=True)
            (repo / "web" / "dist").mkdir()
            (repo / "web" / "dist" / "app.js").write_text("// gerado\n")
            (repo / ".pytest_cache").mkdir()
            (repo / ".pytest_cache" / "estado").write_text("sintético\n")
            (repo / "ignorado.local").write_text("sintético\n")
            (repo / ".DS_Store").write_text("sintético\n")

            nao_rastreados = self.git(repo, "ls-files", "--others", "--exclude-standard", "-z").split("\0")
            self.assertIn("web/node_modules", nao_rastreados)
            changed = ta.changed_files(repo, base)
            self.assertEqual(changed, ["web/src/main.tsx"])
            plan = ta.select(changed)
            self.assertEqual(plan["modo"], "parcial")
            self.assertEqual(plan["suites"], ["python", "playwright"])
            self.assertEqual(plan["motivos_integral"], [])

            # A consulta direta ao Git ignora apenas os caminhos marcados pelas regras.
            self.assertEqual(
                ta.ignored_untracked(repo, {"ignorado.local", "web/src/main.tsx", "desconhecido.txt"}),
                {"ignorado.local"},
            )

    def test_caminhos_rastreados_e_desconhecidos_reais_continuam_exigindo_bateria_integral(self):
        casos_rastreados = [
            "desconhecido.txt",
            "rastreado.local",
            "web/dist/rastreado.js",
            "node_modules/pacote/indice.js",
        ]
        for caminho in casos_rastreados:
            for operacao in ("preparado", "commit", "modificado", "excluido"):
                with self.subTest(caminho=caminho, operacao=operacao):
                    with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryDirectory() as externo:
                        repo = Path(tmp)
                        base = self.criar_repositorio(repo)
                        arquivo = repo / caminho
                        arquivo.parent.mkdir(parents=True, exist_ok=True)
                        arquivo.write_text("inicial\n")
                        self.git(repo, "add", "-f", caminho)
                        if operacao != "preparado":
                            self.git(repo, "commit", "--quiet", "-m", "adiciona")
                        if operacao in ("modificado", "excluido"):
                            base = self.git(repo, "rev-parse", "HEAD").strip()
                        if operacao == "modificado":
                            arquivo.write_text("alterado\n")
                        if operacao == "excluido":
                            arquivo.unlink()
                        (repo / "web").mkdir(exist_ok=True)
                        (repo / "web" / "node_modules").symlink_to(externo, target_is_directory=True)

                        changed = ta.changed_files(repo, base)
                        self.assertIn(caminho, changed)
                        self.assertNotIn("web/node_modules", changed)
                        plan = ta.select(changed)
                        self.assertEqual(plan["modo"], "integral")
                        self.assertIn({"arquivo": caminho, "motivo": "caminho desconhecido"}, plan["motivos_integral"])

    def test_nao_rastreados_desconhecidos_e_fontes_continuam_selecionados(self):
        with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryDirectory() as externo:
            repo = Path(tmp)
            base = self.criar_repositorio(repo)
            desconhecidos = ["novo/arquivo.txt", "web/vite.config.ts", "web/node_modules_extra.ts", "target"]
            (repo / "novo").mkdir()
            (repo / "web" / "src").mkdir(parents=True)
            for caminho in desconhecidos:
                # Um arquivo comum chamado target não é um diretório de artefatos.
                (repo / caminho).write_text("sintético\n")
            (repo / "link-desconhecido").symlink_to(externo, target_is_directory=True)
            (repo / "web" / "src" / "auth-panel.tsx").write_text("export {}\n")
            desconhecidos.append("link-desconhecido")

            changed = ta.changed_files(repo, base)
            self.assertEqual(changed, sorted(desconhecidos + ["web/src/auth-panel.tsx"]))
            plan = ta.select(changed)
            self.assertEqual(plan["modo"], "integral")
            for caminho in desconhecidos:
                self.assertIn({"arquivo": caminho, "motivo": "caminho desconhecido"}, plan["motivos_integral"])

    def test_exclusao_de_rastreado_seguida_de_artefato_mantem_a_exclusao(self):
        with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryDirectory() as externo:
            repo = Path(tmp)
            self.criar_repositorio(repo)
            (repo / "web").mkdir()
            (repo / "web" / "node_modules").write_text("rastreado\n")
            self.git(repo, "add", "-f", "web/node_modules")
            self.git(repo, "commit", "--quiet", "-m", "rastreado")
            base = self.git(repo, "rev-parse", "HEAD").strip()
            self.git(repo, "rm", "--quiet", "--cached", "web/node_modules")
            (repo / "web" / "node_modules").unlink()
            (repo / "web" / "node_modules").symlink_to(externo, target_is_directory=True)
            changed = ta.changed_files(repo, base)
            self.assertEqual(changed, ["web/node_modules"])
            self.assertEqual(ta.select(changed)["modo"], "integral")

    def test_caminhos_explicitos_de_artefatos_continuam_classificados(self):
        for caminho in ["web/node_modules", "target", "web/dist/app.js"]:
            with self.subTest(caminho=caminho):
                self.assertEqual(ta.select([caminho])["modo"], "integral")

    def test_linha_de_comando_json_com_arquivos(self):
        proc = subprocess.run([sys.executable, str(ROOT / "scripts" / "testes_afetados.py"), "--json",
                               "--arquivo", "web/src/main.tsx"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        plan = json.loads(proc.stdout)
        self.assertEqual(plan["suites"], ["python", "playwright"])
        self.assertIsNone(plan["base"])


    def test_novos_auditores_de_catalogos_lote_04(self):
        plan = ta.select([
            "scripts/audit_scientific_references.py",
            "scripts/audit_protocols_and_indicators.py",
        ])
        self.assertEqual(plan["modo"], "parcial")
        self.assertEqual(plan["suites"], ["python"])
        self.assertEqual(
            plan["python"],
            ["tests.test_protocols_and_indicators", "tests.test_scientific_references"],
        )


    def test_auditor_composto_governanca_catalogos_lote_05(self):
        plan = ta.select(["scripts/audit_catalog_governance.py"])
        self.assertEqual(plan["modo"], "parcial")
        self.assertEqual(plan["suites"], ["python"])
        self.assertEqual(plan["python"], ["tests.test_audit_catalog_governance"])


    def test_auditor_catalogos_auxiliares_lote_06(self):
        plan = ta.select(["scripts/audit_auxiliary_catalogs.py"])
        self.assertEqual(plan["modo"], "parcial")
        self.assertEqual(plan["suites"], ["python"])
        self.assertEqual(plan["python"], ["tests.test_auxiliary_catalogs"])


    def test_matriz_linhagem_skae_lote_09(self):
        plan = ta.select(["scripts/build_skae_lineage_matrix.py"])
        self.assertEqual(plan["modo"], "parcial")
        self.assertEqual(plan["suites"], ["python"])
        self.assertEqual(plan["python"], ["tests.test_skae_lineage_matrix"])


if __name__ == "__main__":
    unittest.main()
