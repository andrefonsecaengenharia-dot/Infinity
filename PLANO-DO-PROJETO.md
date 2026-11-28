# Plano do Projeto — Infinity (gestão de obra)

> Fonte da verdade deste projeto. Quando mudar de ideia, mude aqui primeiro.
> Última atualização: 27/11/2026 · **RASCUNHO da Etapa 1, ainda sem correção do dono**

## Em uma frase

Um sistema de **gestão de obra** que resolve **[AINDA NÃO RESPONDIDO: qual das dores é a principal]** para **o engenheiro responsável pela obra**, fazendo **um painel diário que mostra o que está parado, o que está vencendo e o que é urgente, organizado pela Matriz de Eisenhower**.

---

# 1. Visão Estratégica

## A obra

Edifício com térreo, 1º ao 10º pavimento (cada um diferente), 11º ao 36º pavimento tipo, ático, casa de máquinas e reservatório. **[CONFIRMAR a lista de pavimentos]**

## Os problemas

### Problema 1 — [AINDA NÃO RESPONDIDO: a dor que mais custa]
- **Como acontece hoje:** [AINDA NÃO RESPONDIDO]
- **Frequência:** [AINDA NÃO RESPONDIDO]
- **Custo:** [AINDA NÃO RESPONDIDO: horas por semana]
- **Último caso:** [AINDA NÃO RESPONDIDO]

Dores citadas, ainda sem ordem de prioridade:
1. Administrar o cronograma da obra
2. Montar a lista de tarefas
3. Controlar o estoque
4. Gerenciar os contratos e as datas de validade deles
5. Elaborar medições e relatórios
6. Montar o orçamento 4D da obra
7. Acompanhamento 4D com BIM (hoje é feito à mão)

## A solução

Um sistema único para a obra: o cronograma organizado por pavimento e frente de serviço, a lista de tarefas com prioridade, o diário de obra, o estoque, os contratos com aviso de vencimento, as medições e os relatórios. O engenheiro abre um painel de manhã e vê na hora o que está parado, há quantos dias, e o que precisa de ação.

**O que ele NÃO faz (v1) — proposta:**
- App nativo de loja (Play Store/App Store): funciona no navegador do celular
- Financeiro completo (contas a pagar, fluxo de caixa, notas fiscais)
- Visualizador do modelo BIM 3D (arquivo IFC) — [CONFIRMAR: ver o módulo de Avanço 4D]

## Funcionalidades (rascunho)

### Painel do dia (a tela de toda manhã)
- **Abre em:** painel em 4 quadros (Matriz de Eisenhower): Fazer agora · Agendar · Delegar · Eliminar
- **Mostra:** frentes paradas (com "parada há N dias"), tarefas atrasadas, contratos vencendo em até 30 dias, itens de estoque abaixo do mínimo
- **Ordem e filtro:** dentro de cada quadro, o mais antigo primeiro · filtro por pavimento
- **Ações:** mudar o quadro de um item, marcar como feito, delegar para alguém do nível 2
- **Ao clicar num item:** abre o detalhe (a tarefa, a frente ou o contrato)
- **Vazio:** "Nada urgente hoje. Bom sinal."

### Frentes de serviço e cronograma
- **Abre em:** lista por pavimento (térreo ao reservatório), com cada frente de serviço dentro
- **Mostra:** serviço, pavimento, início e fim previstos, início e fim reais, % executado, situação (Não iniciada · Em andamento · Parada · Concluída), motivo da parada
- **Ordem e filtro:** de baixo para cima no prédio · filtro por situação e por serviço
- **Ações:** criar, editar, marcar como parada (com motivo), atualizar o %
- **Ao clicar:** abre a frente, com o histórico e as tarefas ligadas a ela
- **Vazio:** "Nenhuma frente cadastrada. Comece pelo pavimento em execução."

### Tarefas (lista de afazeres)
- **Abre em:** lista
- **Mostra:** título, frente ou pavimento ligado, responsável, prazo, quadro da Matriz de Eisenhower, situação
- **Ordem e filtro:** prazo mais próximo primeiro · filtro por responsável e por quadro
- **Ações:** criar, editar, concluir, delegar
- **Vazio:** "Nenhuma tarefa aberta."

### Diário de obra
- **Abre em:** lista por dia, o mais recente primeiro
- **Mostra:** data, clima, efetivo (quantas pessoas por equipe), serviços executados, ocorrências, fotos
- **Ações:** o nível 2 lança; o engenheiro revisa
- **Vazio:** "Nenhum diário lançado hoje."

### Estoque
- **Abre em:** lista de materiais
- **Mostra:** material, unidade, saldo, estoque mínimo, últimas entradas e saídas, pavimento ou frente que consumiu
- **Ações:** dar entrada, dar saída, ajustar o saldo
- **Vazio:** "Nenhum material cadastrado."

### Contratos
- **Abre em:** lista
- **Mostra:** fornecedor ou empreiteiro, objeto, valor, início, vencimento, situação (Vigente · Vence em 30 dias · Vencido · Encerrado), anexo do contrato
- **Ordem:** o vencimento mais próximo primeiro
- **Ações:** criar, editar, anexar PDF, encerrar
- **Vazio:** "Nenhum contrato cadastrado."

### Medições
- **Abre em:** lista por contrato
- **Mostra:** contrato, período, itens medidos (quantidade e valor), % acumulado, situação (Rascunho · Enviada · Aprovada)
- **Ações:** criar a partir do contrato, aprovar, gerar o PDF
- **Vazio:** "Nenhuma medição neste contrato."

### Relatórios
- **Abre em:** lista
- **Mostra:** título, período, tipo (avanço, diário, medição), quem pode ver (só eu · nível 2 · cliente)
- **Ações:** gerar, liberar ou esconder para o cliente, baixar o PDF
- **Vazio:** "Nenhum relatório gerado."

### Orçamento e Avanço 4D (proposta simplificada para a v1)
- **Abre em:** um desenho do prédio em corte, andar por andar, cada pavimento pintado conforme o avanço (cinza = não iniciado, amarelo = em andamento, verde = concluído)
- **Mostra:** ao lado de cada pavimento, o % físico executado e o valor orçado contra o executado
- **Como liga:** cada item do orçamento fica ligado a uma frente de serviço e a um pavimento; o cronograma diz quando deve acontecer; o diário e as medições dizem quando aconteceu
- **IFC na v1 (decidido em 27/11/2026):** o app lê o arquivo IFC, identifica pilares, vigas, lajes, paredes, portas e janelas por pavimento, multiplica a quantidade pelo preço unitário e coloca o custo no mês em que o pavimento termina no cronograma.
- **Modelo 3D na v1 (decidido em 27/11/2026):** ver o IFC em 3D, girar, aproximar, filtrar por pavimento, clicar num elemento para ver pavimento, quantidade e custo, esconder e isolar. Usa duas bibliotecas liberadas só para esta tela: web-ifc e three.js.
- **Próximo passo do 3D:** pintar o prédio pelo cronograma, com uma barra de tempo (o 4D na tela).
- **Fora do app:** editar a forma dos elementos (mover, redimensionar, criar). Isso continua no Revit: modela lá, exporta o IFC e importa aqui.

## Unidade principal

**Obra** — vai existir mais de uma? **Sim** (confirmado em 27/11/2026). Hoje é uma obra por vez, mas a próxima obra entra no mesmo sistema e a anterior fica guardada como histórico. Alguém trabalha em mais de uma ao mesmo tempo? **[AINDA NÃO RESPONDIDO]** — por enquanto o sistema permite: cada pessoa tem acesso às obras em que foi incluída.

## Perfis de usuário

- **Engenheiro (nível 1):** você · vê tudo · primeira tela: Painel do dia
- **Equipe de campo (nível 2):** [AINDA NÃO RESPONDIDO: quem é na vida real — estagiário, mestre, encarregado?] · lança o diário, cuida das tarefas · primeira tela: Tarefas
- **Cliente:** vê só os relatórios que você liberar · primeira tela: Relatórios

### Matriz de permissões (proposta)

| Ação | Engenheiro | Equipe de campo | Cliente |
|---|---|---|---|
| Painel do dia | sim | não | não |
| Frentes e cronograma | vê e edita | só vê | não |
| Tarefas | tudo | vê as dele e conclui | não |
| Diário de obra | tudo | lança e edita o do dia | não |
| Estoque | tudo | dá entrada e saída | não |
| Contratos (valores) | tudo | **não vê** | não |
| Medições (valores) | tudo | **não vê** | não |
| Orçamento | tudo | **não vê** | não |
| Relatórios | tudo | só os que você liberar | só os que você liberar |
| Apagar qualquer coisa | sim | não | não |
| Gerenciar usuários | sim | não | não |
| **Quem não fez login** | **não vê nada** | | |

## Fluxo de cadastro

1. A pessoa se cadastra sozinha com e-mail e senha
2. Entra sem perfil e não vê dado nenhum
3. Vê o aviso "Conta aguardando liberação do engenheiro"
4. Você libera e escolhe o perfil (equipe de campo ou cliente)

## Ferramentas e custo

| Peça | Para que serve | Custo |
|---|---|---|
| Claude | construir o sistema | a assinatura que você já tem |
| React + Vite | a interface | grátis |
| Supabase | banco, login e arquivos | grátis até crescer |
| Vercel | colocar no ar | grátis |
| GitHub | guardar o código | grátis |

**Total por mês:** R$ 0 no começo
**O que custaria a alternativa pronta:** [AINDA NÃO RESPONDIDO]

## Prazo

- **Quer usar de verdade em:** [AINDA NÃO RESPONDIDO]
- **Horas por semana disponíveis:** [AINDA NÃO RESPONDIDO]

---

# 2. Insights do Mercado

[AINDA NÃO RESPONDIDO]

---

# 3. Arquitetura

[AINDA NÃO RESPONDIDO]

---

# A conta que vai chegar depois

Nada aqui ainda.

# Decidir depois de usar

Nada aqui ainda.
