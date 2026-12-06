# Protocolo científico e validação

## Protocolo 1.0.0 da demonstração

1. A pergunta é se o sistema registra respostas de teste, calcula o total
   correto e recupera uma execução com proveniência após reiniciar.
2. A unidade é uma execução sintética com quatro sequências fixas. A interface
   registra a decisão de consentimento e habilita a tarefa enquanto a versão
   corrente estiver aceita.
3. A instrução pede que se contem círculos. Cada resposta contém o identificador
   do item e uma alternativa permitida. A execução exige todas as respostas.
   Cancelamento ou ausência de resposta interrompem o registro. O servidor
   confere versão, alternativas e autorização dentro da transação de escrita.
4. O relatório associa o total de respostas exatas à data UTC, à tarefa, à
   regra de pontuação, à fonte e ao evento de consentimento. Todos os
   resultados da demonstração são observações descritivas sintéticas.
5. A revogação encerra novas coletas. A interface oferece exportação e exclusão
   também após revogar. A versão do protocolo deve mudar quando a finalidade ou
   as condições de uso mudarem. Nessa situação, uma nova coleta exige aceite
   explícito da nova versão.

## Classes de evidência

| Classe | Conteúdo e condições |
| --- | --- |
| Observação | Evento, resposta ou estatística descritiva com método, unidade, contexto e origem |
| Escore validado | Transformação verificada conforme instrumento, versão, população, contexto e finalidade cobertos por evidência e autorização |
| Interpretação | Leitura humana vinculada à evidência, a hipóteses concorrentes e aos limites do método |
| Hipótese | Proposição testável que explicita como observações futuras poderiam contrariá-la |

Um resultado correlacional comporta hipóteses concorrentes. Atribuir efeito
causal exige desenho e pressupostos de identificação defendidos no
pré-registro. Diagnóstico autônomo e teste adaptativo sem calibração ficam
fora dos fluxos autorizados. Testes restritos exigem profissional habilitado.

## Protocolo de validação progressiva

- Pré-registre pergunta, unidade, população, condições, versão do instrumento,
  variáveis, exclusões, perdas, análise, critérios de interrupção e quais
  conclusões o desenho permite. Registre desvios antes de atualizar a análise.
- Para entradas científicas, reúna documentação primária, revisão da
  licença, situação SATEPSI na data consultada e evidência para uso no
  Brasil. Examine comparabilidade entre idiomas e contextos, precisão,
  validade para a finalidade e lacunas. Um parecer favorável precisa ser
  interpretado no contexto da versão e da aplicação pretendida.
- Verifique reprodutibilidade com insumos sintéticos conhecidos. Inspecione
  recuperação de parâmetros e sensibilidade às hipóteses em simulações.
  Valide prospectivamente e verifique mudança de contexto, efeitos de prática e
  autocorrelação antes de comparar medidas ao longo do tempo.
- Separe avaliação técnica, validação científica, revisão profissional e
  autorização institucional. Sempre defina critérios de aceitação e de
  suspensão para a finalidade específica.

## Validação de modelos digitais

Antes de atribuir significado psicológico a um sinal digital, defina a
operacionalização e teste efeitos de método, diferenças entre contextos,
viés de seleção e mecanismos de ausência. Mantenha a validação de mensuração
separada da generalização de previsões. A demonstração DCHIM usa um gerador
conhecido, desenho pequeno, corte temporal e abstenção explícita. Ela exercita
a validade do procedimento computacional em condições simuladas. Protocolos
para novas condições e fontes precisam justificar coleta, identificabilidade,
critérios de aceitação e limites da inferência. [Protocolo DPE e DCHIM](dpe-dchim.md)
