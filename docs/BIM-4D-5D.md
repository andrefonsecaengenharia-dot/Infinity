# Infinity · Gestão BIM 4D e 5D

Plano da ferramenta, decidido com o dono em 28/11/2026. Fonte da verdade do módulo:
o que mudar aqui muda o que se constrói.

- **4D** = o modelo 3D + o tempo (cronograma): quando cada peça é construída.
- **5D** = o 4D + o custo (orçamento): quanto cada peça custa e quando o dinheiro sai.

## As decisões do dono

| Pergunta | Decisão |
|---|---|
| De onde vem o preço (5D) | **Planilha orçamentária da empresa** (Excel): itens com código, descrição, unidade, quantidade e preço unitário |
| De onde vem o avanço real | **Marcando as peças executadas no 3D**, com a data |
| Análises que importam | **Curva S previsto × real**, **valor agregado (IDP/IDC)**, **fluxo de caixa previsto** e **simulação 4D animada** |
| Cronograma | MS Project em XML ou PDF (já funciona), ligado às peças pelo nome e corrigido clicando no 3D |

## A ideia central: a peça é o centro de tudo

Cada peça do IFC liga três coisas:

```
             TAREFA do cronograma  →  QUANDO (início, fim, linha de base)
            ↗
   PEÇA DO IFC  →  ITEM da planilha orçamentária  →  QUANTO (quantidade do IFC × preço unitário)
            ↘
             EXECUÇÃO marcada no 3D  →  O QUE JÁ FOI FEITO (data, quem marcou)
```

- **Custo planejado da peça** = quantidade da peça (volume, área, comprimento ou unidade,
  lida do IFC) × preço unitário do item da planilha ligado a ela.
- **Item sem peça** (canteiro, administração, instalações que não estão no modelo): fica
  ligado direto à tarefa, e o custo é espalhado igualmente pelos dias da tarefa.
- **Uma peça pode ter mais de um item** (forma, armação e concreto da mesma laje), cada um
  com a sua quantidade e preço.

## O que entra no sistema

| O quê | Origem | Observação |
|---|---|---|
| Modelo | IFC exportado do Revit | Guarda as **versões**; a peça é identificada pelo **GlobalId** do IFC, que não muda quando o modelo é exportado de novo |
| Cronograma | MS Project (XML ou PDF) | Guarda a **linha de base** (o planejado original) para comparar com as reprogramações |
| Orçamento | Planilha da empresa (Excel) | Itens com EAP, unidade, quantidade e preço; ligados às peças pelo tipo e pela descrição, e corrigidos clicando no 3D |
| Execução | Marcação no 3D pelo engenheiro ou mestre | Peça executada, data e quem marcou (pode ser em lote: "todos os pilares do 3º") |
| Custo real | Medições dos empreiteiros (já existem no app) | Entra como custo real do valor agregado |

## As análises e as contas

Valores acumulados até uma data `t`:

| Sigla | Nome em português | Conta |
|---|---|---|
| **VP** (PV) | Valor planejado | Custo planejado das peças e itens que, pelo cronograma, deveriam estar prontos até `t` (tarefa em andamento conta pela fração dos dias passados) |
| **VA** (EV) | Valor agregado | Custo planejado das peças **marcadas como executadas** até `t` |
| **CR** (AC) | Custo real | Soma das medições aprovadas até `t` |
| **IDP** (SPI) | Índice de desempenho de prazo | VA ÷ VP. Abaixo de 1 = atrasado |
| **IDC** (CPI) | Índice de desempenho de custo | VA ÷ CR. Abaixo de 1 = gastando mais do que produziu |
| **ONT** (BAC) | Orçamento no término | Custo planejado total |

- **Curva S:** VP e VA acumulados mês a mês (financeiro); físico = VA ÷ ONT em %.
- **Fluxo de caixa previsto:** VP de cada mês (não acumulado) = quanto sai em cada mês.
- **Simulação 4D:** o 3D anda semana a semana sozinho (botão de tocar, velocidade), pintando
  o planejado e, se quiser, o real ao lado.

## As telas

Tudo dentro da **Obra 3D** (a tela inicial do engenheiro), na aba lateral:

| Aba | O que mostra |
|---|---|
| Arquivos | IFC (versões), cronograma (XML/PDF, linha de base) e planilha orçamentária |
| Orçamento (5D) | Itens da planilha, custo por pavimento/tarefa/mês, ligação item ↔ peça |
| Cronograma (4D) | Régua de semanas, peças em execução, simulação animada |
| Execução | Marcar peças executadas no 3D (uma a uma ou em lote), com data |
| Indicadores | Curva S, IDP, IDC, fluxo de caixa previsto |

## A ordem de construção

Cada etapa é um lote que fecha com a régua em zero, teste na tela e itens na página de testes.

1. **Base sólida.** ✅ Feita em 28/11/2026: a ligação à mão é guardada pelo GlobalId (sobrevive
   a um IFC exportado de novo); linha de base lida do Project ou guardada no app, com o desvio do
   término de cada tarefa; recarregar o cronograma (reprogramação) mantém a base e os ajustes.
1b. **Construir e editar o cronograma no 3D.** ✅ Feita em 28/11/2026, a pedido do dono: tocar
   na peça abre a ficha com os dados do IFC e as tarefas dela, para editar, criar (com as peças
   iguais do pavimento) e apagar; o cronograma pode nascer no app, sem arquivo. Falta exportar o
   cronograma editado de volta para o MS Project (XML).
2a. **Orçamento construído no modelo.** ✅ Feito em 28/11/2026, a pedido do dono: itens criados
   e ligados às peças no 3D, quantidade do IFC, custo de cada peça alimentando o 5D. A importação
   da planilha da empresa (abaixo) continua para depois.
2. **Planilha orçamentária.** Importar o Excel (.xlsx ou .csv), entender as colunas
   (código, descrição, unidade, quantidade, preço) e ligar itens às peças: automático pelo
   tipo e descrição, e clicando no 3D, como já é com as tarefas.
3. **5D.** Custo por peça, por tarefa e por período; fluxo de caixa previsto.
4. **Execução.** Marcar peças executadas no 3D com data (em lote também); o 3D pinta
   planejado × executado.
5. **Indicadores.** Curva S previsto × real e valor agregado (IDP/IDC), usando as medições
   como custo real.
6. **Simulação 4D animada.** Tocar o cronograma no 3D semana a semana.
7. **Banco de dados** (Etapa 7 do app): tabelas por obra, com RLS, para tudo isso ficar
   guardado. Até lá, tudo funciona com dados fictícios e some ao recarregar a página.

## Pontos em aberto

- **Excel .xlsx sem biblioteca:** o .xlsx é um zip de XML; dá para ler no navegador sem
  biblioteca (o navegador já descompacta), ou pedir para salvar como .csv. Decidir na etapa 2.
- **Quantidade da planilha × quantidade do IFC:** quando as duas diferem (o IFC não modela
  tudo), qual vale para o custo? Proposta: o IFC vale para a peça; a diferença aparece como
  "quantidade sem modelo" no item, para o engenheiro conferir.
- **Custo real além das medições:** compras de material (pedidos) também entram no CR?
