// Atendimento (demonstração): central única — abas da caixa, conversa com mídia e linha do tempo única, assistente
// ligado/desligado, responder assume, "Enviar template" fora da janela, base de conhecimento e cadastros duplicados (em
// Configurações) e o fim da página Clientes (redireciona para cá).
// Saíram da tela por decisão do dono, e os testes conferem que continuam fora: Nova conversa, Cardápio e Campanhas
// (83fe0d2, 11/11/2026); Assumir, Encerrar, Ficha do contato e o menu "…" (6a741bb, 30/11/2026, modelo do Rapidex). As
// regras por trás (campanha só para número de teste, consentimento, gerência) seguem testadas no backend
// (tests/test_atendimento_central.py).
import { test, expect, type Page } from '@playwright/test';
import { ATENDENTE_CONVERSAS } from '../src/admin/lib/permissoes';
import { DEMO, entrarDemo, post, semRolagemHorizontal } from './apoio';

async function abrirAtendimento(page: Page, papel: 'admin' | 'gerente' | 'operador' = 'operador') {
  // Conversas fora do tablet do Atendente (15/11/2026): enquanto desligado, a caixa é exercitada pela gerência.
  if (papel === 'operador' && !ATENDENTE_CONVERSAS) papel = 'gerente';
  await entrarDemo(page, papel);
  await page.goto(`${DEMO}/admin/atendimento`);
  // O Atendente vê as Conversas dentro do Modo Operação (o painel administrativo não é dele).
  if (papel === 'operador') await expect(page).toHaveURL(/\/admin\/operacao\?secao=atendimento/);
  else await expect(page.getByRole('heading', { name: 'Atendimento', level: 1 })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Conversas' })).toBeVisible();
}
const conversa = (page: Page, nome: RegExp) => page.getByRole('list', { name: 'Conversas' }).getByRole('button', { name: nome });

test('conversa com o assistente: responder assume e desliga o assistente; ligar de novo devolve a conversa a ele', async ({ page }) => {
  await abrirAtendimento(page);
  await conversa(page, /Marcos Sales/).click();
  // com o assistente: ninguém é dono; sem botão "Assumir" (30/11), a nota avisa que responder assume
  const chave = page.getByRole('switch', { name: /Assistente/ });
  await expect(chave).toBeVisible();
  await expect(page.getByText('Ao responder, você assume a conversa e o assistente para de responder nela.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Resposta' }).fill('Oi, Marcos! Aqui é a equipe do Âmbar.');
  await page.getByRole('button', { name: 'Enviar resposta' }).click();
  await expect(page.locator('.mensagens')).toContainText('Aqui é a equipe do Âmbar');
  // responder desligou o assistente nesta conversa e ela passou a ser de quem respondeu
  await expect(chave).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('.conversa__estado')).toHaveText('Com você');
  await expect(page.getByText(/^Pode responder até /)).toBeVisible();
  await chave.click();
  await page.getByRole('dialog', { name: 'Ligar o assistente nesta conversa?' }).getByRole('button', { name: 'Ligar assistente' }).click();
  await expect(page.getByText('Assistente ligado nesta conversa.')).toBeVisible();
  await expect(chave).toHaveAttribute('aria-checked', 'true');
});

test('conversa de outra pessoa: só "Assumir no lugar" libera a resposta', async ({ page }) => {
  test.skip(!ATENDENTE_CONVERSAS, 'Conversas fora do tablet do Atendente (dono, 15/11/2026)');
  // a demonstração guarda o estado no servidor: antes, a Gerente fica com a conversa (transferindo se preciso)
  await entrarDemo(page, 'gerente');
  const [paula] = await (await page.request.get(`${DEMO}/admin/api/atendimento/conversas?busca=Paula`)).json();
  expect((await post(page.request, `${DEMO}/admin/api/atendimento/conversas/${paula.id}/assumir`, { transferir: true }, { 'X-Painel': '1', Origin: DEMO })).ok()).toBe(true);
  await abrirAtendimento(page);
  await conversa(page, /Paula Ximenes/).click();
  await expect(page.getByRole('textbox', { name: 'Resposta' })).toBeDisabled();
  await page.getByRole('button', { name: /^Assumir no lugar/ }).click();
  await page.getByRole('dialog', { name: /^Assumir a conversa no lugar de / }).getByRole('button', { name: 'Assumir no lugar' }).click();
  await expect(page.getByText('Conversa transferida para você.')).toBeVisible();
});

test('caixa: abas Todas e Não respondidas (com contador), links antigos e o estado de cada conversa', async ({ page }) => {
  await abrirAtendimento(page);
  const filtros = page.getByRole('group', { name: 'Filtrar conversas' });
  // duas abas, como no Rapidex (30/11/2026)
  await expect(filtros.getByRole('button')).toHaveText([/^Todas/, /^Não respondidas/]);
  const naoRespondidas = filtros.getByRole('button', { name: /^Não respondidas/ });
  await expect(naoRespondidas.locator('.contador')).toHaveText(/^\d+$/);
  await naoRespondidas.click();
  await expect(page).toHaveURL(/filtro=esperando/);
  const renata = conversa(page, /Renata Holanda/);
  await expect(renata).toBeVisible();
  await expect(renata).toHaveAttribute('data-estado', 'esperando');
  await expect(renata.locator('.conversa-item__conta')).toBeVisible();
  await expect(conversa(page, /Marcos Sales/)).toHaveCount(0);
  // a configuração da demonstração tem o assistente e o envio ligados: nenhum aviso de configuração
  await expect(page.getByText('Assistente virtual desligado')).toHaveCount(0);
  // link antigo do sino (filtro=aguardando) cai em Não respondidas; filtro que saiu (encerradas) volta para Todas
  await page.goto(`${DEMO}/admin/atendimento?filtro=aguardando`);
  await expect(page.getByRole('group', { name: 'Filtrar conversas' }).getByRole('button', { name: /^Não respondidas/ })).toHaveAttribute('aria-pressed', 'true');
  await page.goto(`${DEMO}/admin/atendimento?filtro=encerradas`);
  await expect(page.getByRole('group', { name: 'Filtrar conversas' }).getByRole('button', { name: /^Todas/ })).toHaveAttribute('aria-pressed', 'true');
});

test('linha do tempo: imagem, documento, campanha e mensagens de reserva na mesma conversa', async ({ page }) => {
  await abrirAtendimento(page);
  await conversa(page, /Renata Holanda/).click();
  const msgs = page.locator('.mensagens');
  const img = msgs.locator('.msg__midia img');
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((e) => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(msgs.getByRole('link', { name: /Abrir arquivo: lista-de-convidados\.txt/ })).toBeVisible();
  await expect(msgs.locator('[data-autor="campanha"]').first()).toContainText('Campanha');
  await expect(msgs.locator('[data-autor="campanha"]').first()).toContainText('Template');
  await conversa(page, /Mariana Albuquerque/).click();
  await expect(msgs.locator('[data-externa="reserva"]')).toContainText('Confirmação da reserva AMB-DEMO2');
  await expect(msgs.locator('[data-externa="automacao"]')).toContainText('Presença confirmada');
  await expect(msgs.locator('[data-autor="automacao"]')).toContainText('Follow-up');
});

test('ponte da mídia: imagem abre no painel; documento HTML do cliente desce como download, nunca como página', async ({ page }) => {
  await entrarDemo(page, 'operador');
  const lista = await (await page.request.get(`${DEMO}/admin/api/atendimento/conversas?busca=Teixeira`)).json();
  const detalhe = await (await page.request.get(`${DEMO}/admin/api/atendimento/conversas/${lista[0].id}`)).json();
  const html = detalhe.mensagens.find((m: { midia_mime: string | null }) => m.midia_mime === 'text/html');
  const r = await page.request.get(`${DEMO}/admin/api/atendimento/mensagens/${html.id}/midia`);
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toBe('application/octet-stream');
  expect(r.headers()['content-disposition']).toMatch(/^attachment/);
  expect(r.headers()['content-security-policy']).toBeUndefined();
  const [renata] = await (await page.request.get(`${DEMO}/admin/api/atendimento/conversas?busca=Renata`)).json();
  const d2 = await (await page.request.get(`${DEMO}/admin/api/atendimento/conversas/${renata.id}`)).json();
  const imagem = d2.mensagens.find((m: { tipo: string }) => m.tipo === 'imagem');
  const ri = await page.request.get(`${DEMO}/admin/api/atendimento/mensagens/${imagem.id}/midia`);
  expect(ri.headers()['content-type']).toBe('image/png');
  expect(ri.headers()['content-disposition']).toMatch(/^inline/);
  expect(ri.headers()['x-content-type-options']).toBe('nosniff');
  expect((await ri.body()).subarray(1, 4).toString()).toBe('PNG');
});

test('cabeçalho da conversa no modelo do Rapidex: nome, telefone que liga e estado; só o interruptor do assistente', async ({ page }) => {
  await abrirAtendimento(page, 'gerente');
  await conversa(page, /Mariana Albuquerque/).click();
  const topo = page.locator('.conversa__topo');
  await expect(topo.getByRole('heading', { name: 'Mariana Albuquerque' })).toBeVisible();
  await expect(topo.getByRole('link', { name: /^\(\d{2}\) \d{4,5}-\d{4}$/ })).toHaveAttribute('href', /^tel:\+55\d{10,11}$/);
  await expect(topo.locator('.conversa__estado')).not.toBeEmpty();
  await expect(topo.getByRole('switch', { name: /Assistente/ })).toHaveCount(1);
  // 30/11/2026 (pedido do responsável): sem Ficha do contato, Assumir, Encerrar nem o menu "…"
  for (const nome of ['Ficha do contato', 'Assumir conversa', 'Encerrar conversa', 'Mais ações da conversa']) await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
});

test('mensagem que não saiu nunca aparece como enviada; sem "Nova conversa" na caixa (11/11)', async ({ page }) => {
  await abrirAtendimento(page);
  await expect(page.getByRole('button', { name: 'Nova conversa' })).toHaveCount(0);
  // número sem WhatsApp: a resposta do assistente voltou com falha da Meta
  await conversa(page, /\(85\) 99123-0004/).click();
  const falha = page.locator('.mensagens .msg--saida', { hasText: 'Aceitamos pets no Jardim' });
  await expect(falha).toHaveClass(/msg--falha/);
  await expect(falha.locator('.msg__falha')).toContainText(/^\s*Falhou/);
  await expect(falha.locator('.msg__meta')).not.toContainText(/Enviada|Entregue|Lida|Enviando/);
});

test('conversa vencida: "Enviar template" mostra a retomada aprovada, confirma com um clique e não repete', async ({ page }) => {
  // Tiago Moura: última mensagem do cliente há mais de 24 h. Atendente no tablet (Modo Operação).
  await abrirAtendimento(page, 'operador');
  await conversa(page, /Tiago Moura/).click();
  await expect(page.getByText(/Passaram 24 h desde a última mensagem do cliente/)).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Resposta' })).toBeDisabled();
  await page.locator('.conversa__resposta').getByRole('button', { name: 'Enviar template' }).click();
  const g = page.getByRole('dialog', { name: 'Enviar template' });
  // a mensagem real já vem escolhida, sem campos e sem texto livre (a demonstração tem 3 templates, por isso a lista
  // aparece; com um só, como na produção, ela some)
  await expect(g.getByRole('group', { name: 'Prévia da mensagem' })).toHaveText(/Oii! Estamos entrando em contato sobre sua solicitação anterior ao Âmbar Café\. Podemos continuar seu atendimento por aqui\?/);
  await expect(g.getByLabel('Template')).toHaveValue('retomada_atendimento');
  await expect(g.getByRole('textbox')).toHaveCount(0);
  await expect(g.getByText('Texto livre')).toHaveCount(0);
  await g.getByRole('button', { name: 'Confirmar envio' }).click();
  await expect(page.getByText('Template enviado. A conversa volta ao normal quando o cliente responder.')).toBeVisible();
  const ultima = page.locator('.mensagens .msg--saida').last();
  await expect(ultima).toContainText('Podemos continuar seu atendimento por aqui?');
  await expect(ultima.locator('.etiqueta', { hasText: 'Template' })).toBeVisible();
  await expect(ultima).toContainText('Enviada');
  // a janela não reabre com o template: a resposta livre continua bloqueada
  await expect(page.getByRole('textbox', { name: 'Resposta' })).toBeDisabled();
  // de novo, sem o cliente responder: recusado, nada sai
  await page.locator('.conversa__resposta').getByRole('button', { name: 'Enviar template' }).click();
  await g.getByRole('button', { name: 'Confirmar envio' }).click();
  await expect(g.getByText('Este template já foi enviado e o cliente ainda não respondeu. Nada foi enviado de novo.')).toBeVisible();
  await g.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.locator('.mensagens .msg--saida', { hasText: 'Podemos continuar seu atendimento' })).toHaveCount(1);
});

test('Proprietário e Gerente também veem a retomada em "Enviar template"', async ({ page }) => {
  // sem o menu "…" (30/11): "Enviar template" fica no aviso da caixa de resposta, na conversa fora da janela de 24 h
  for (const papel of ['admin', 'gerente'] as const) {
    await abrirAtendimento(page, papel);
    await conversa(page, /Tiago Moura/).click();
    await page.locator('.conversa__resposta').getByRole('button', { name: 'Enviar template' }).click();
    const g = page.getByRole('dialog', { name: 'Enviar template' });
    await expect(g.getByRole('group', { name: 'Prévia da mensagem' })).toContainText('Podemos continuar seu atendimento por aqui?');
    await expect(g.getByRole('button', { name: 'Confirmar envio' })).toBeEnabled();
    await g.getByRole('button', { name: 'Cancelar' }).click();
  }
});

test('Atendente: caixa enxuta, só a leitura da base de conhecimento; sem Cardápio nem Campanhas (11/11)', async ({ page }) => {
  await abrirAtendimento(page, 'operador');
  await expect(page.getByRole('button', { name: 'Base de conhecimento' })).toBeVisible();
  for (const nome of ['Cardápio', 'Campanhas', 'Nova conversa']) await expect(page.getByRole('button', { name: nome, exact: true })).toHaveCount(0);
  // a gerência das campanhas e da base continua fechada para o Atendente na API
  expect((await page.request.get(`${DEMO}/admin/api/atendimento/campanhas`)).status()).toBe(403);
  expect((await post(page.request, `${DEMO}/admin/api/atendimento/cardapio/pdf`, {}, { 'X-Painel': '1', Origin: DEMO })).status()).toBe(403);
});

async function abrirConfiguracoes(page: Page) {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/configuracoes?secao=atendimento`);
}

test('Gerência: caixa enxuta — busca, abas e lista; Nova conversa, Cardápio, Campanhas, Base e Duplicados fora do Atendimento', async ({ page }) => {
  await abrirAtendimento(page, 'gerente');
  // 11/11/2026: sem Nova conversa, Cardápio e Campanhas; a Base e os Duplicados ficam em Configurações
  for (const nome of ['Mais opções do Atendimento', 'Nova conversa', 'Cardápio', 'Campanhas', 'Base de conhecimento', 'Cadastros duplicados']) {
    await expect(page.getByRole('button', { name: nome, exact: true }), nome).toHaveCount(0);
  }
  await expect(page.getByRole('searchbox', { name: 'Buscar conversa' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Filtrar conversas' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Conversas' })).toBeVisible();
  // a busca filtra a caixa pelo nome
  await page.getByRole('searchbox', { name: 'Buscar conversa' }).fill('Renata');
  await expect(conversa(page, /Renata Holanda/)).toBeVisible();
  await expect(conversa(page, /Marcos Sales/)).toHaveCount(0);
});


test('base de conhecimento em Configurações: a gerência cadastra com fonte; o Atendente só lê, no Atendimento', async ({ page }) => {
  test.skip(!ATENDENTE_CONVERSAS, 'Conversas fora do tablet do Atendente (dono, 15/11/2026)');
  await abrirConfiguracoes(page);
  await page.getByRole('button', { name: /Base de conhecimento da IA/ }).click();
  const g = page.getByRole('dialog', { name: 'Base de conhecimento' });
  await expect(g.getByText('Só o que o Âmbar confirmou. Sem a informação aqui, o assistente passa para a equipe.')).toBeVisible();
  await g.getByRole('button', { name: /Estacionamento/ }).click();
  await g.getByLabel('O que o assistente pode dizer').fill('Há vagas gratuitas na rua em frente; não temos estacionamento próprio.');
  await g.getByLabel('Fonte').fill('Gerência, reunião de 02/11');
  await g.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Salvo: o assistente já pode usar.')).toBeVisible();
  await expect(g.getByRole('list', { name: 'Itens da base de conhecimento' })).toContainText('vagas gratuitas');

  await abrirAtendimento(page, 'operador');
  await expect(page.getByRole('button', { name: 'Campanhas', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Base de conhecimento' }).click();
  const leitura = page.getByRole('dialog', { name: 'Base de conhecimento' });
  await expect(leitura.getByText('vagas gratuitas')).toBeVisible();
  await expect(leitura.getByRole('button', { name: /Editar/ })).toHaveCount(0);
  expect((await page.request.get(`${DEMO}/admin/api/atendimento/campanhas`)).status()).toBe(403);
  expect((await page.request.get(`${DEMO}/admin/api/atendimento/duplicidades`)).status()).toBe(403);
  await page.goto(`${DEMO}/admin/configuracoes`);
  await expect(page.getByRole('button', { name: /Base de conhecimento da IA/ })).toHaveCount(0);
});

test('cadastros duplicados em Configurações: liga ao principal sem apagar nada', async ({ page }) => {
  await abrirConfiguracoes(page);
  await page.getByRole('button', { name: /Cadastros duplicados/ }).click();
  const g = page.getByRole('dialog', { name: 'Cadastros duplicados' });
  await expect(g.getByText('Nada é apagado nem fundido.', { exact: false })).toBeVisible();
  const grupo = g.locator('.grupo-duplicado', { hasText: 'Provável mesma pessoa' });
  await grupo.getByRole('button', { name: /Ligar 1 cadastro ao principal/ }).click();
  const confirmar = page.getByRole('dialog', { name: /^Ligar 1 cadastro a / });
  await confirmar.getByLabel('Por que são a mesma pessoa?').fill('Mesmo nome e e-mail, confirmado pelo WhatsApp');
  await confirmar.getByRole('button', { name: 'Ligar' }).click();
  await expect(page.getByText('Cadastros ligados ao principal.')).toBeVisible();
  await expect(g.locator('.grupo-duplicado', { hasText: 'Provável mesma pessoa' })).toHaveCount(0);
});

test('a página Clientes saiu do menu e os links antigos caem no Atendimento', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin`);
  await expect(page.getByRole('navigation', { name: 'Módulos' }).getByRole('link', { name: 'Clientes' })).toHaveCount(0);
  const r = await page.request.get(`${DEMO}/admin/clientes?id=c0000000-0000-4000-8000-000000000001`, { maxRedirects: 0 });
  expect(r.status()).toBe(303);
  expect(r.headers()['location']).toBe('/admin/atendimento');
  await page.goto(`${DEMO}/admin/clientes`);
  await expect(page).toHaveURL(`${DEMO}/admin/atendimento`);
  await expect(page.getByRole('heading', { name: 'Atendimento', level: 1 })).toBeVisible();
});

test('celular: conversa aberta sem rolagem horizontal, com voltar e o interruptor do assistente', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await abrirAtendimento(page);
  await conversa(page, /Renata Holanda/).click();
  await expect(page.getByRole('button', { name: 'Voltar para a lista' })).toBeVisible();
  await expect(page.getByRole('switch', { name: /Assistente/ })).toBeVisible();
  expect(await semRolagemHorizontal(page)).toBe(true);
  await page.getByRole('button', { name: 'Voltar para a lista' }).click();
  await expect(page.getByRole('list', { name: 'Conversas' })).toBeVisible();
  expect(await semRolagemHorizontal(page)).toBe(true);
});

test('cardápio em PDF em Configurações: a gerência troca a versão sem deploy; o Atendente não troca (07/12)', async ({ page }) => {
  // 08/12: o PDF mora em Configurações → Cardápio (continua acessível com o Atendimento oculto).
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/configuracoes?secao=cardapio`);
  await page.getByRole('button', { name: /Cardápio \(PDF\)/ }).click();
  const g = page.getByRole('dialog', { name: 'Cardápio e capacidades' });
  await expect(g.getByRole('region', { name: 'PDF do cardápio' })).toContainText('Versão');
  await expect(g.getByRole('link', { name: 'Abrir o PDF vigente' })).toHaveAttribute('href', '/admin/api/atendimento/cardapio/pdf');
  await g.getByRole('button', { name: 'Nova versão' }).click();
  await expect(g.getByLabel('Arquivo PDF')).toHaveAttribute('accept', 'application/pdf,.pdf');
  await expect(g.getByRole('button', { name: 'Usar esta versão' })).toBeDisabled();
  await g.getByLabel('Arquivo PDF').setInputFiles({ name: 'cardapio.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') });
  await g.getByLabel('Versão').fill('2026-12');
  await g.getByLabel('Fonte').fill('Dono, 07/12');
  await g.getByRole('button', { name: 'Usar esta versão' }).click();
  await expect(g.getByText('Na demonstração o PDF não é trocado.')).toBeVisible();   // chegou ao backend (demo)
  expect((await post(page.request, `${DEMO}/admin/api/atendimento/cardapio/pdf`, {}, { 'X-Painel': '1', Origin: DEMO })).status()).not.toBe(403);
});
