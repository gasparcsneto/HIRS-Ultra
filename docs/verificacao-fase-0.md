# Verificação da Fase 0

Execução local em 5 de dezembro de 2026, em Debian 13, com Rust 1.94.1,
Node.js 24.22.3 e Python 3.12. Os ensaios usaram exclusivamente dados
sintéticos e bancos temporários.

| Verificação | Resultado observado |
| --- | --- |
| `cargo fmt --all -- --check` | Passou |
| `cargo clippy --locked --all-targets -- -D warnings` | Passou |
| `cargo test --locked` | 4 testes passaram |
| `python3 -m unittest discover -s tests -v` | 4 testes passaram |
| `npm --prefix web run build` | TypeScript e bundle de produção passaram |
| `npm --prefix web test` | 2 testes de ponta a ponta passaram, um em Chromium desktop e um em WebKit com perfil de iPhone 13 |
| Gitleaks 8.30.0 | Varredura dos arquivos preparados para publicação sem detecção de segredos |

Os testes em Rust conferiram pontuação e rejeição de respostas inválidas,
isolamento de origem, versão do consentimento, repetição idempotente,
revogação, persistência após reabertura, rejeição de chave incorreta,
restauração de cópia cifrada, exportação e exclusão. O erro de decifragem
registrado no teste de chave incorreta foi esperado. A verificação Python
cobriu contratos JSON e referências do catálogo. Os testes de navegador
percorreram o mesmo fluxo sintético, incluindo as páginas do Atlas, da
Academy e do registro, o download JSON e a exclusão pela interface.

O ambiente de teste WebKit precisou de bibliotecas Debian extraídas em
diretório temporário. O launcher local recebeu esse caminho para carregar
as dependências. A CI instala as dependências do navegador no runner antes
do teste. A revisão inicial de iPhone se limita à emulação em Linux, sem
ensaio em Safari de dispositivo físico nem em proxy HTTPS de produção.

Os resultados dizem respeito à engenharia da fatia sintética. As pendências
de aplicação científica, profissional, jurídica e operacional constam no
[plano diretor](plano-diretor.md) e no [protocolo de segurança](privacidade-seguranca.md).
