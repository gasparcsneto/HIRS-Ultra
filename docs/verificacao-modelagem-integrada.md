# Verificação da engenharia preventiva e modelagem integrada

## Modelagem

Cada uma das três condições usou seis sementes fixadas, com intervalos de
1, 2 e 3 unidades, dois métodos ancorados e observações ausentes. Houve
160 ocasiões de treino e 120 de avaliação temporal. A alteração das
observações futuras preservou as estimativas de taxa e o intervalo de
treino, e mudou a pontuação preditiva.

| Condição sintética | Apoio condicional | Abstenção |
| --- | ---: | --- |
| Taxas diferentes por contexto | 3/6 | 3/6 por ganho preditivo instável |
| Taxas constantes | 0/6 | 6/6 por ganho preditivo instável |
| Sem variação de contexto | 0/6 | 6/6 por suporte insuficiente |

Na condição contextual, as seis estimativas preservaram a ordenação
das taxas. O erro absoluto máximo do traço estimado foi 0,044 nas
unidades sintéticas. A metade dos casos contextuais sem ganho estável
justifica manter a abstenção. A sensibilidade varia a carga do segundo
método. A grade, as variâncias ancoradas e o intervalo condicional
limitam a inferência sobre parâmetros livres. A comparação não testa
uma população ou um participante. [Método](modelos-matematicos.md)

## Catálogo e operação

A triagem cruzou 100 selecionados do Open Test Archive com a resposta
DataCite, em um inventário total de 135 registros de descoberta que
inclui famílias, versões e sobreposições. O Atlas 0.7.0 contém 50
macrodomínios, 5 subdomínios, 18 construtos, 13 facetas, 2 nuances e
2 indicadores. A expansão usa conceitos e relações vinculados a fonte.
A redundância conceitual ainda exige revisão humana. Nenhum dos nove
dossiês SIRE autoriza aplicação. O estudo brasileiro do ERQ documenta
evidência para a versão estudada. Reprodução em software, correspondência
dessa versão, equivalência digital e situação regulatória permanecem
em revisão. [SKAE](skae.md) · [ERQ brasileiro](https://doi.org/10.47626/2237-6089-2020-0015)

O ASIE individual usa contagens locais com consentimento ativo.
A recusa anterior ao agendamento permanece na tela. A interrupção de
uma sessão e a recusa de uma avaliação planejada persistem no
histórico. O DPE registra blocos de texto, sem armazenar o conteúdo.
A importação de resultados externos valida o lote inteiro antes de
gravar, preservando a proveniência declarada e sem reproduzir itens.

A auditoria do npm retornou zero vulnerabilidades nas dependências
consultadas. O cargo-audit examinou 159 dependências com a base local de
avisos e sinalizou `paste 1.0.15` como descontinuado, sem upgrade
corretivo disponível. [RUSTSEC-2024-0436](https://rustsec.org/advisories/RUSTSEC-2024-0436)
