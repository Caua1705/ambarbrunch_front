# Seção “Cookies, medição e publicidade” — texto definitivo para aprovação (07/12/2026)

Versão da seção: **2026-12-v2** (`src/data/privacidade.ts`, `medicao.versao`). É o texto que
`secaoMedicao({ ga4: true, clarity: true, meta: true })` publica quando a seção é aprovada e as três
ferramentas estão ligadas. Se alguma ficar de fora, o parágrafo dela sai sozinho (o texto nunca cita
ferramenta que não roda). Ao ser aprovada, esta seção substitui a atual “Cookies e armazenamento no
navegador” da política.

---

**Cookies, medição e publicidade**

1. Usamos cookies e ferramentas de outras empresas só com a sua permissão, pedida num aviso na
   primeira visita. São duas escolhas separadas — medição e publicidade —, e você pode aceitar uma sem
   a outra. Sem a sua permissão, nenhuma delas é carregada.
2. Medição — Google Analytics 4 (Google): conta as visitas e de onde as pessoas chegam (busca do
   Google, Google Maps, Instagram, campanhas), as páginas vistas, o aparelho, o navegador, a cidade
   aproximada, a rolagem e os toques nos botões (reservar, cardápio, WhatsApp, como chegar). Grava no
   seu navegador os cookies _ga e _ga_…, com um número aleatório, que vencem em até 13 meses. Os sinais
   de publicidade e de personalização de anúncios do Google ficam desligados.
3. Medição — Microsoft Clarity (Microsoft): mapas de calor e gravações da navegação (movimentos, toques
   e rolagem), para encontrar o que atrapalha o uso do site, como um botão que não responde. O nome, o
   telefone, o e-mail e as observações da reserva ficam mascarados e não aparecem nas gravações. Grava
   os cookies _clck e _clsk, que vencem em até 1 ano.
4. Publicidade — Meta Pixel (Meta Platforms): mede quantas pessoas que viram um anúncio do Âmbar no
   Instagram ou no Facebook visitaram o site, falaram com a gente ou reservaram, e ajuda a mostrar os
   anúncios a quem tem mais interesse. Grava o cookie _fbp, que vence em até 90 dias. Se você estiver
   conectado ao Instagram ou ao Facebook neste navegador, a Meta pode associar a visita à sua conta,
   conforme a política de privacidade dela.
5. O que nunca enviamos a essas ferramentas: seu nome, telefone, e-mail, observações e o código da
   reserva. De uma reserva feita pelo site, elas recebem só a situação, o ambiente, o número de
   pessoas, o dia da semana, o horário e a antecedência — sem valores. Ao Google, os endereços das
   páginas vão sem parâmetros, exceto os de campanha (utm_).
6. A base legal é o seu consentimento (Lei 13.709/2018, art. 7º, I), que você pode retirar quando
   quiser, tão facilmente quanto deu.
7. O Google, a Microsoft e a Meta são empresas estrangeiras e podem tratar esses dados fora do Brasil
   (transferência internacional, art. 33 da lei).
8. Para mudar ou retirar a sua escolha, use o botão logo abaixo ou “Preferências de cookies”, no
   rodapé de cada página. A escolha fica guardada só neste navegador por 12 meses; depois, perguntamos
   de novo. Se o seu navegador enviar o sinal Global Privacy Control, nada disso é carregado.
9. As páginas do Clube Âmbar e o painel da equipe não são medidos.
10. Ficam também só no seu navegador a escolha “pausar animações”, a sua escolha de cookies e, durante
    a visita, de onde você chegou ao site (guardado na própria aba e apagado quando você a fecha). O que
    você digita na reserva não fica guardado no navegador.

---

## Pontos para o responsável conferir antes de aprovar

- Item 6: consentimento separado por finalidade, como recomenda o Guia de Cookies da ANPD (2022).
- Item 7: o mecanismo do art. 33 está nos termos de cada ferramenta (Google Ads Data Processing
  Terms, Microsoft Products and Services DPA, Meta Data Processing Terms — cláusulas-padrão da ANPD,
  Res. CD/ANPD nº 19/2024). Aceitar esses termos nas contas é parte da ativação.
- Marca: o texto diz “Âmbar”. Se a transição para Roll Café acontecer antes, o nome muda junto com o
  resto do site (não é uma decisão desta seção).

## Ativação depois do “aprovado” (tudo pronto; ~10 minutos)

1. Vercel (projeto ambarbrunch-front, Production): `PUBLIC_GA4_ID=G-1WXHVQT08F`,
   `PUBLIC_CLARITY_ID=zo4e5jmn60`, `PUBLIC_META_PIXEL_ID=1493865532724280` (só as aprovadas).
2. Front: `medicao.aprovada = true` em `src/data/privacidade.ts` (um commit; o deploy da Vercel
   publica). Sem o passo 1 e o 2 juntos, nada carrega.
3. Backend: `docker exec ambar-api python -m app.cli aprovar-privacidade --unidade ambar_cafe
   --versao "<versão da política com esta seção>"`.
4. Conferir como em `MEDICAO.md` → “Validar depois do deploy” (nada antes do “Aceitar”; DebugView do
   GA4; Clarity com máscara; Pixel Helper com `PageView` só depois do aceite de publicidade).
5. Nas ferramentas: o que `MEDICAO.md` → “Configuração nas ferramentas” lista (retenção de 14 meses
   no GA4, Google Signals desligado, máscara “Strict” no Clarity, domínio verificado na Meta).
