# Escala e custo: Infinity
Data: 28/11/2026 · Preços conferidos em: 05/10/2026 (Supabase e Cloudflare R2) · Vercel [a conferir em vercel.com/pricing] · Dólar a R$ 5,50 [a conferir]

## Em uma frase
Hoje, com 1 obra e 7 pessoas, o app custa **uns US$ 45 por mês (cerca de R$ 250)**: US$ 25 do Supabase e uns US$ 20 da Vercel. Com 3 obras e 35 pessoas, sobe para **uns US$ 57 (cerca de R$ 315)** depois de 5 anos de arquivos guardados. O que pode estragar a conta não é gente: é **foto sem encolher** e **vídeo**.

## As respostas que viraram conta
| o quê | valor usado | de onde veio |
|---|---|---|
| obras | hoje 1 · empresa 3 | "1 a 3" (usei o teto) |
| pessoas | hoje 7 · empresa 35 | "4 a 10" e "11 a 50" (meio da faixa) |
| fotos | 60 por obra por dia, 300 KB cada | "50 ou mais"; 300 KB porque o app encolhe a foto antes de enviar (desde 28/11) |
| fotos vistas | 40 por pessoa por dia | "umas 40" |
| vídeos | 20 por obra por mês, 80 MB cada, 5 vistas | "com frequência" |
| PDF de planta | 50 por mês, 20 MB, 2,5 aberturas por dia | "50 ou mais" |
| DWG/DXF | 50 por mês, 10 MB, 10 aberturas por mês | "50 ou mais" |
| IFC | 2 por mês, 150 MB, 20 aberturas por mês (o 3D baixa o arquivo) | deduzido: modelo novo é raro |
| relatórios | 22 por mês, 5 MB, 3 downloads cada | "sim, todo dia" |
| guarda | 60 meses | "5 anos (garantia da obra)" |
| banco | 200 telas por pessoa por dia | padrão da skill |

Se algum desses estiver longe da realidade, é só dizer: a conta roda de novo em segundos (`custos/premissas.json`).

Na página `custos/ESCALA.html`, os botões têm valores fixos; arredondei DWG para 15 por mês e IFC para 1 por mês. Por isso a página dá um número um pouco diferente: vale o desta folha.

## Os cenários (custo no mês 60, com 5 anos de arquivos guardados)
| cenário | pessoas | sai do servidor por mês | guardado no mês 60 | tudo no Supabase | arquivos no R2 |
|---|---|---|---|---|---|
| hoje (1 obra) | 7 | 12 GB (2% do incluso) | 228 GB | US$ 27,69 | US$ 28,27 |
| empresa (3 obras) | 35 | 40 GB (8% do incluso) | 685 GB | US$ 37,28 | US$ 35,12 |
| apertado (dobro de gente e de fotos) | 70 | 50 GB (10%) | 753 GB | US$ 38,71 | US$ 36,14 |
| empresa, foto **sem** encolher (3,5 MB) | 35 | 134 GB (27%) | 1.410 GB | US$ 52,51 | US$ 46,00 |
| empresa, com o dever de casa feito | 35 | 13 GB (3%) | 481 GB | US$ 33,00 | US$ 32,06 |

"Dever de casa": foto encolhida e com miniatura nas listas, vídeo limitado a uns 20 MB, IFC guardado no aparelho depois da primeira abertura.

Somar a Vercel em todos: a Hobby (grátis) é só para uso pessoal; em empresa é a Pro, uns US$ 20 por pessoa da equipe que mexe na Vercel (só você) [a conferir em vercel.com/pricing]. Quem só usa o app não paga.

O 10 vezes não foi rodado: o app é da empresa, não vai ser vendido para outras.

## A decisão
- **Arquivos:** ficam no Supabase. O R2 economiza uns US$ 2 por mês no mês 60, e não vale ter dois fornecedores por isso.
- **Login:** fica no Supabase, porque as regras de acesso do banco (RLS) leem dele.
- **Banco:** a máquina menor do Pro basta. Um projeto só para todas as obras (o app já separa por obra), o que evita US$ 10 por obra a mais.
- **Teto de gastos:** o Pro do Supabase vem com o teto ligado. Passou do incluso, ele limita em vez de cobrar. Não há conta surpresa.
- **O plano grátis do Supabase não serve:** 1 GB de arquivo acaba na primeira semana de fotos. É Pro desde o primeiro dia com dado de verdade.

## Quantos usuários cabem
- **Login:** o Pro inclui 100 mil pessoas diferentes entrando por mês. Os 35 da empresa usam 0,04% disso.
- **Cadastro parado não custa:** conta só quem entrou no mês. A equipe de uma obra encerrada não pesa.
- **Ao mesmo tempo:** quem limita é a máquina do banco, não o número de pessoas. Para 70 pessoas, a menor basta. O sinal para subir é lentidão medida no painel.
- **Crescer não abre dado de ninguém**, desde que toda tabela filtre pela obra e pelo perfil (já é a regra do app; vira RLS na Etapa 7).

## Quando uma obra acabar
- Cada obra deixa uns **4 GB de arquivo por mês**. Uma obra de 2 anos deixa perto de **95 GB**: uns 38 de vídeo, 24 de PDF, 12 de DWG, 10 de fotos, 7 de IFC e 3 de relatórios. O texto (diário, tarefas, medições) fica no app e pesa quase nada.
- **Caminho:** a obra vira "encerrada" (só consulta) → o app monta o dossiê (relatório final e as pastas de fotos, plantas, atas) → o dossiê vai para o Google Drive da empresa (ou Backblaze B2) → as miniaturas ficam no app → o original só sai do Supabase **depois de conferir a cópia**.
- **Custo de guardar uma obra encerrada, por mês:** Supabase uns US$ 2,00 · Drive US$ 0 se houver espaço · Backblaze uns US$ 0,67.
- **Guardar, não apagar:** a construtora responde por solidez e segurança por 5 anos (Código Civil, art. 618).
- O Supabase não tem "arquivo morto" mais barato: todo arquivo custa o mesmo. Com 3 obras, levar as encerradas para o Drive é o que segura a conta depois do mês 9.

## O que está certo e não precisa mexer
1. Um banco para todas as obras, com a obra em cada registro (`src/lib/dados.js`, `definirObraAtual`).
2. Uma porta só para os dados (`src/lib/dados.js`): quando a lista ganhar "50 por vez", muda num lugar.
3. O 3D só carrega na tela Modelo 3D (`import()` em `src/screens/modelo3d.jsx`), o que não pesa a abertura do app.
4. **Foto encolhida antes de enviar** (feito em 28/11): `lerFotosLocais` em `src/components/index.jsx` reduz para 1600 px e prepara a miniatura de 320 px; regra em `src/lib/fotos.js`, com teste. No teste, 11,5 MB viraram 0,6 MB.

## Hoje (o que fazer antes do Supabase)
1. **Vídeo ainda não existe no app.** Decidir antes de construir: limite de 1 minuto em 720p (uns 20 MB), ou guardar só o link de onde o vídeo já mora. Peso **alto**: é o arquivo mais caro da conta (23 GB por mês de saída, 290 GB guardados em 5 anos).

## Antes de crescer
1. **IFC guardado no aparelho:** o 3D baixa 150 MB a cada abertura. Guardar no próprio navegador depois da primeira vez e baixar de novo só se o modelo mudou. Peso **médio**.
2. **Upload com cache de 1 ano e nome único**, e link temporário guardado na tela. Peso médio.
3. **Listas com 50 por vez** (diário, fotos, pendências) e só as colunas da tela. Peso baixo hoje, cresce com os anos.
4. **Obra encerrada vira dossiê no Drive** (seção acima). Peso médio a partir do segundo ano.

## Só se um dia
1. Levar os arquivos para o Cloudflare R2: só se o app passar de umas 10 obras ao mesmo tempo, ou se o painel mostrar a saída perto de 250 GB por mês.

## O que só o painel confirma
Ainda não há Supabase ligado: todos os números acima são estimativa. Quando houver, conferir no painel (Usage) depois do primeiro mês: saída de arquivos, tamanho das pastas e tamanho do banco, e comparar com a linha "hoje".

## Medições
| data | o quê | antes | depois |
|---|---|---|---|
| 28/11/2026 | estimativa inicial (calculadora) | — | empresa US$ 37,28 no mês 60 |
| 28/11/2026 | foto encolhida no aparelho (teste no Diário) | 11,5 MB | 0,6 MB; sem isso a empresa iria a US$ 52,51 |
| 28/11/2026 | conta refeita, mesmas respostas | US$ 37,28 | US$ 37,28 (sem mudança) |
