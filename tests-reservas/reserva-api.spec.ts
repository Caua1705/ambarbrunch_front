// Reserva pública em modo API (como em produção), contra a API falsa no formato real do backend.
// "Hoje" = 28/10/2026 em Fortaleza; abertura = 09/11/2026 (dias anteriores chegam em datasFechadas, como no backend, e o
// site também os bloqueia sozinho). O café fecha às segundas (08/11/2026): 09/11 é segunda, então a primeira data
// reservável é 10/11 (PRIMEIRA). A API falsa NÃO fecha as segundas — quem as bloqueia é o site.
import { test, expect, type Page } from '@playwright/test';
import { apiFalsa, relogio, API, ABERTURA, PRIMEIRA_RESERVAVEL as PRIMEIRA, DIA_EVENTO, DIA_LOTADO, DIA_PARCIAL, type Cenario } from './api-falsa';

const comanda = (page: Page) => page.locator('form.ticket');
const dia = (page: Page, iso: string) => page.locator(`.cal__dia[data-valor="${iso}"]`);

// 13/12/2026 — alinhado ao layout V3 (81bfc29): a comanda (ilha client:visible) fica abaixo da dobra em /reservar/ e só
// hidrata perto da tela. Os testes antigos clicavam nela antes de hidratar (o clique se perdia: ambiente e contador
// ficavam no padrão) ou esperavam a hidratação sem rolar até ela. Agora: rola até a comanda e espera a ilha.
async function hidratada(page: Page) {
  await comanda(page).scrollIntoViewIfNeeded();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

async function abrir(page: Page, c: Cenario = {}, url = '/reservar/') {
  await relogio(page);
  const reg = await apiFalsa(page, c);
  await page.goto(url);
  await hidratada(page);
  return reg;
}

/** No celular o calendário abre num campo; no desktop (≥ 960 px) fica sempre aberto. */
async function abrirCalendario(page: Page) {
  await comanda(page).scrollIntoViewIfNeeded();
  // espera a comanda com a configuração da API (o campo de data no celular ou a grade no desktop)
  await expect(page.locator('.data-campo:visible, .cal__grade:visible').first()).toBeVisible();
  // o campo já vem no HTML: clicar antes de a ilha hidratar perde o clique (na máquina carregada, o teste corre mais que a ilha)
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  const campo = page.locator('.data-campo');
  if ((await campo.isVisible()) && (await campo.getAttribute('aria-expanded')) !== 'true') await campo.click();
  await expect(page.locator('.cal__dia[data-valor]').first()).toBeVisible();
}

async function irParaMes(page: Page, iso: string) {
  for (let i = 0; i < 4 && !(await dia(page, iso).count()); i++) await page.getByRole('button', { name: 'Próximo mês' }).click();
}

async function escolherData(page: Page, iso: string) {
  await abrirCalendario(page);
  await irParaMes(page, iso);
  await dia(page, iso).click();
}

async function preencherEConfirmar(page: Page, hora = '09:00') {
  await page.getByRole('radio', { name: hora, exact: true }).click();
  await page.getByLabel('Nome').fill('Maria Teste');
  await page.getByLabel('WhatsApp ou telefone').fill('85987654321');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('button', { name: 'Confirmar reserva' })).toBeVisible();
}

test.describe('datas: primeira data 09/11, janela de 60 dias e dias fechados', () => {
  test('o calendário abre em novembro: 08/11 e antes bloqueados; 09/11 é segunda (fechado); 10/11 é a primeira data e mostra os horários da API', async ({ page }) => {
    const reg = await abrir(page);
    await abrirCalendario(page);
    // abre direto no mês da primeira data; outubro (hoje = 28/10) nem é alcançável
    await expect(page.locator('.cal__mes')).toHaveText(/novembro/i);
    await expect(page.getByRole('button', { name: 'Mês anterior' })).toBeDisabled();
    for (const d of ['2026-11-01', '2026-11-03', '2026-11-06', '2026-11-07', '2026-11-08']) await expect(dia(page, d), d).toBeDisabled();
    await expect(dia(page, ABERTURA)).toHaveAttribute('aria-disabled', 'true');
    await expect(dia(page, PRIMEIRA)).toBeEnabled();
    await expect(dia(page, PRIMEIRA)).not.toHaveAttribute('aria-disabled', 'true');
    // o único dia focável pelo Tab é 10/11
    await expect(page.locator('.cal__dia[tabindex="0"]')).toHaveAttribute('data-valor', PRIMEIRA);
    await dia(page, PRIMEIRA).click();
    const horas = page.getByRole('radiogroup', { name: /horário/i }).getByRole('radio');
    await expect(horas).toHaveCount(19);
    await expect(horas.first()).toHaveText('07:00');
    await expect(horas.last()).toHaveText('16:00');
    // nenhum pedido de horários para datas antes da abertura nem para a segunda
    expect(reg.disponibilidades.every((q) => q.data >= PRIMEIRA)).toBe(true);
  });

  test('API mal configurada (abertura em 03/11): o site continua sem oferecer 03–08/11 nem pedir horários deles', async ({ page }) => {
    const reg = await abrir(page, { aberturaApi: '2026-11-03' });
    await abrirCalendario(page);
    for (const d of ['2026-11-03', '2026-11-05', '2026-11-08']) await expect(dia(page, d), d).toBeDisabled();
    await expect(dia(page, PRIMEIRA)).toBeEnabled();
    // clique forçado num dia desabilitado (como quem mexe no DOM) não escolhe nada
    await dia(page, '2026-11-08').evaluate((b) => { (b as HTMLButtonElement).disabled = false; (b as HTMLButtonElement).click(); });
    await expect(page.getByText('Escolha uma data para ver os horários.')).toBeVisible();
    expect(reg.disponibilidades).toHaveLength(0);
  });

  test('teclado: das setas a partir de 10/11 não se chega à segunda 09/11, a 08/11 nem a 03/11', async ({ page }) => {
    const reg = await abrir(page, { aberturaApi: '2026-11-03' });
    await abrirCalendario(page);
    await dia(page, PRIMEIRA).focus();
    // ← pularia a segunda 09/11 e cairia em 08/11 (antes da abertura): nada muda
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('.cal__dia[aria-checked="true"]')).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await expect(dia(page, '2026-11-11')).toHaveAttribute('aria-checked', 'true');
    // o foco anda para o dia escolhido no quadro seguinte
    await expect(dia(page, '2026-11-11')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(dia(page, PRIMEIRA)).toHaveAttribute('aria-checked', 'true');
    await expect(dia(page, PRIMEIRA)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(dia(page, PRIMEIRA)).toHaveAttribute('aria-checked', 'true');
    // ↓ de 10/11 vai a 17/11; ← pula a segunda 16/11 e cai no domingo 15/11; → pula de volta à terça 17/11
    await page.keyboard.press('ArrowDown');
    await expect(dia(page, '2026-11-17')).toHaveAttribute('aria-checked', 'true');
    await expect(dia(page, '2026-11-17')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(dia(page, '2026-11-15')).toHaveAttribute('aria-checked', 'true');
    await expect(dia(page, '2026-11-15')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(dia(page, '2026-11-17')).toHaveAttribute('aria-checked', 'true');
    expect(reg.disponibilidades.every((q) => q.data >= PRIMEIRA && q.data !== '2026-11-16')).toBe(true);
  });

  test('segunda-feira: riscada em todo o calendário mesmo com horários na API; tocar avisa, não escolhe e não pede horários', async ({ page }) => {
    const reg = await abrir(page);
    await abrirCalendario(page);
    for (const d of ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']) {
      await expect(dia(page, d), d).toHaveAttribute('aria-disabled', 'true');
      // V3: o rótulo traz o mês por extenso (“segunda, 9 de novembro, fechado”)
      await expect(dia(page, d), d).toHaveAttribute('aria-label', /^segunda, \d+ de \S+, fechado$/);
    }
    // terça a domingo da mesma semana continuam livres (regras de sempre)
    for (const d of ['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22']) await expect(dia(page, d), d).toBeEnabled();
    // toque de verdade (o Playwright não clica em aria-disabled sem forçar; o navegador entrega o toque)
    await dia(page, '2026-11-16').click({ force: true });
    await expect(page.getByRole('alert')).toHaveText('Não funcionamos às segundas-feiras. Escolha uma data de terça a domingo.');
    await expect(page.locator('.cal__dia[aria-checked="true"]')).toHaveCount(0);
    await expect(page.locator('.data-campo__texto')).toHaveText('Escolher uma data');
    // quem mexe no DOM (tira a marca) também não escolhe a segunda
    await dia(page, '2026-11-23').evaluate((b) => { b.removeAttribute('aria-disabled'); (b as HTMLButtonElement).click(); });
    await expect(page.locator('.cal__dia[aria-checked="true"]')).toHaveCount(0);
    // escolher uma terça tira o aviso
    await dia(page, '2026-11-17').click();
    await expect(page.getByText('Não funcionamos às segundas-feiras.')).toHaveCount(0);
    await expect(page.getByRole('radiogroup', { name: /horário/i }).getByRole('radio').first()).toBeVisible();
    expect(reg.disponibilidades.some((q) => ['2026-11-09', '2026-11-16', '2026-11-23'].includes(q.data))).toBe(false);
  });

  test('reserva até o fim: nenhum envio leva segunda-feira (só terça a domingo chegam à API)', async ({ page }) => {
    const reg = await abrir(page);
    await escolherData(page, '2026-11-15');
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page).toHaveURL(/reserva-confirmada/);
    expect(reg.envios).toHaveLength(1);
    expect(reg.envios[0].corpo).toMatchObject({ data: '2026-11-15' });
    expect(reg.envios.every((e) => new Date(`${e.corpo.data}T12:00:00Z`).getUTCDay() !== 1)).toBe(true);
  });

  test('data recusada por ser antes da abertura (422 antes_da_abertura): mensagem do backend no topo, nada confirmado', async ({ page }) => {
    await abrir(page, { envio: 'abertura' });
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.getByRole('alert')).toContainText('Reservas a partir de 09/11/2026.');
    await expect(page.getByText('Mesa reservada')).toHaveCount(0);
  });

  test('13/11 com ocupação parcial (alguns horários esgotados) e 14/11 fechado por evento', async ({ page }) => {
    await abrir(page);
    await abrirCalendario(page);
    await irParaMes(page, DIA_PARCIAL);
    await expect(dia(page, DIA_EVENTO)).toBeDisabled();
    await dia(page, DIA_PARCIAL).click();
    const horas = page.getByRole('radiogroup', { name: /horário/i }).getByRole('radio');
    await expect(horas).toHaveCount(19);
    const desligados = await horas.evaluateAll((bs) => bs.filter((b) => (b as HTMLButtonElement).disabled).length);
    expect(desligados).toBeGreaterThan(0);
    expect(desligados).toBeLessThan(19);
  });

  test('limite de 60 dias: 27/12 é o último dia; 28/12 e o mês seguinte ficam fora', async ({ page }) => {
    await abrir(page);
    await abrirCalendario(page);
    await irParaMes(page, '2026-12-27');
    await expect(dia(page, '2026-12-27')).toBeEnabled();
    await expect(dia(page, '2026-12-28')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Próximo mês' })).toBeDisabled();
  });

  test('ambiente lotado: sem horários no Jardim em 12/11; no Salão, no mesmo dia, há horários', async ({ page }) => {
    await abrir(page);
    await page.getByRole('radio', { name: 'Jardim externo' }).click();
    await escolherData(page, DIA_LOTADO);
    await expect(page.getByText('Sem horários nesta data para este ambiente. Tente outro dia ou outro ambiente.')).toBeVisible();
    await page.getByRole('radio', { name: 'Salão principal' }).click();
    await expect(page.getByRole('radiogroup', { name: /horário/i }).getByRole('radio').first()).toBeEnabled();
  });

  test('contador: no máximo do ambiente (Lounge 15, da API) o “+” some sem aviso; com “−” ele volta; o número não sai do lugar', async ({ page }) => {
    const reg = await abrir(page);
    await page.getByRole('radio', { name: 'Lounge' }).click();
    const saida = page.locator('.stepper output');
    const botaoMais = page.locator('.stepper button').nth(1);
    const posicao = async () => (await saida.boundingBox())!.x;
    const x0 = await posicao();
    for (let i = 0; i < 13; i++) await page.getByRole('button', { name: 'Mais uma pessoa' }).click();
    await expect(saida).toHaveText('15');
    await expect(botaoMais).toBeHidden();
    await expect(botaoMais).toBeDisabled();
    expect(await posicao(), 'o contador não anda quando o “+” some').toBe(x0);
    const passo2 = page.locator('fieldset').filter({ has: page.locator('[id$="-l2"]') });
    // 07/12 (7bab9a5, conversão da reserva): no máximo, o grupo maior tem para onde ir — o WhatsApp oficial, um link só
    await expect(passo2).toContainText('Mais de 15 pessoas? Fale com a gente no WhatsApp.');
    await expect(passo2).not.toContainText(/vão até|equipe|grupo/i);
    await expect(comanda(page).locator('a[href*="wa.me"]')).toHaveCount(1);
    await expect(comanda(page).locator('a[href*="wa.me"]')).toHaveAttribute('href', /wa\.me\/5585958551280/);
    // o calendário e os horários continuam: com 15 pessoas a reserva segue normalmente
    await escolherData(page, PRIMEIRA);
    await expect(page.getByRole('radiogroup', { name: /horário/i }).getByRole('radio').first()).toBeVisible();
    await page.getByRole('button', { name: 'Menos uma pessoa' }).click();
    await expect(saida).toHaveText('14');
    await expect(botaoMais).toBeVisible();
    // nenhum pedido com mais pessoas que o limite do ambiente
    expect(reg.disponibilidades.filter((q) => q.ambiente === 'lounge').every((q) => Number(q.pessoas) <= 15)).toBe(true);
  });

  test('contador: o mínimo (Sala privativa, 6) e a troca de ambiente ajustam o número ao limite de cada um', async ({ page }) => {
    await abrir(page);
    const saida = page.locator('.stepper output');
    const botaoMais = page.locator('.stepper button').nth(1);
    await page.getByRole('radio', { name: 'Sala privativa' }).click();
    await expect(saida).toHaveText('6');
    await expect(page.getByRole('button', { name: 'Menos uma pessoa' })).toBeDisabled();
    await page.getByRole('radio', { name: 'Salão principal' }).click();
    for (let i = 0; i < 18; i++) await page.getByRole('button', { name: 'Mais uma pessoa' }).click();
    await expect(saida).toHaveText('24');
    await expect(botaoMais).toBeVisible();   // Salão vai até 30
    await page.getByRole('radio', { name: 'Lounge' }).click();
    await expect(saida).toHaveText('15');    // Lounge vai até 15: o número desce ao limite
    await expect(botaoMais).toBeHidden();
  });

  test('contador pelo teclado: no máximo o “+” some e o foco vai para o “−” (nunca fica num botão invisível)', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'teclado: desktop');
    await abrir(page);
    await page.getByRole('radio', { name: 'Lounge' }).click();
    for (let i = 0; i < 12; i++) await page.getByRole('button', { name: 'Mais uma pessoa' }).click();
    await page.getByRole('button', { name: 'Mais uma pessoa' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.stepper output')).toHaveText('15');
    await expect(page.getByRole('button', { name: 'Menos uma pessoa' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.stepper output')).toHaveText('14');
  });
});

test.describe('tela estável ao escolher data e horário', () => {
  test('tocar num dia: o campo de data fica onde estava, o foco volta a ele e os horários chegam num pedido só', async ({ page }) => {
    const reg = await abrir(page);
    await abrirCalendario(page);
    await dia(page, PRIMEIRA).scrollIntoViewIfNeeded();
    const campo = page.locator('.data-campo:visible, .cal__grade:visible').first();
    const antes = (await campo.boundingBox())!.y;
    await dia(page, PRIMEIRA).click();
    await expect(page.getByRole('radiogroup', { name: /horário/i }).getByRole('radio').first()).toBeVisible();
    expect(Math.abs((await campo.boundingBox())!.y - antes), 'o campo de data não pula').toBeLessThanOrEqual(1);
    expect(reg.disponibilidades.filter((q) => q.data === PRIMEIRA)).toHaveLength(1);
  });

  test('trocar a data com horários e dados na tela: a lista fica (apagada) até a nova chegar, sem esqueleto, e os dados não somem', async ({ page }) => {
    const reg = await abrir(page);
    let soltar = () => {};
    await escolherData(page, PRIMEIRA);
    await page.getByRole('radio', { name: '09:00', exact: true }).click();
    await page.getByLabel('Nome').fill('Maria Teste');
    // a próxima consulta de horários fica pendurada até o teste soltar: dá para ver o estado intermediário
    await page.route('**/reservas/disponibilidade**', async (r) => { await new Promise<void>((ok) => { soltar = ok; }); return r.fallback(); });
    const n = reg.disponibilidades.length;
    await escolherData(page, DIA_PARCIAL);
    const lista = page.locator('[role="radiogroup"][aria-busy="true"]');
    await expect(lista).toBeVisible();
    await expect(page.locator('.chip--skeleton')).toHaveCount(0);
    await expect(page.getByLabel('Nome')).toHaveValue('Maria Teste');
    // inerte enquanto atualiza: um toque na lista antiga não escolhe nada
    await lista.locator('.chip:not([disabled])').first().click({ force: true, timeout: 2000 }).catch(() => {});
    await expect(page.locator('[id$="-l4"] ~ .chips .chip[aria-checked="true"]')).toHaveCount(0);
    soltar();
    await expect(page.locator('[role="radiogroup"][aria-busy="true"]')).toHaveCount(0);
    await expect(page.getByRole('radiogroup', { name: /horário/i }).getByRole('radio').first()).toBeVisible();
    await expect(page.getByLabel('Nome')).toHaveValue('Maria Teste');
    expect(reg.disponibilidades.length - n, 'um pedido por troca de data').toBe(1);
  });
});

test.describe('envio: confirmação, clique duplo, erro e horário esgotado', () => {
  test('confirmação válida envia exatamente o que foi escolhido, com chave de idempotência', async ({ page }) => {
    const reg = await abrir(page);
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.getByText('Mesa reservada')).toBeVisible();
    await expect(page).toHaveURL(/\/reserva-confirmada\/$/);
    expect(reg.envios).toHaveLength(1);
    expect(reg.envios[0].corpo).toMatchObject({ ambienteId: 'jardim', pessoas: 2, data: PRIMEIRA, hora: '09:00', nome: 'Maria Teste', telefone: '85987654321', consentimentoPrivacidade: true, origem: 'site' });
    expect(reg.envios[0].chave?.length).toBeGreaterThanOrEqual(8);
  });

  test('clique duplo em "Confirmar reserva" envia um pedido só', async ({ page }) => {
    const reg = await abrir(page, { atrasoEnvio: 1200 });
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).dblclick();
    await expect(page.getByText('Mesa reservada')).toBeVisible();
    expect(reg.envios).toHaveLength(1);
  });

  test('erro da API: nada é confirmado e a pessoa pode tentar de novo com os mesmos dados', async ({ page }) => {
    const c: Cenario = { envio: 'erro' };
    const reg = await abrir(page, c);
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.getByRole('alert')).toContainText('Não foi possível concluir');
    await expect(page.getByText('Mesa reservada')).toHaveCount(0);
    c.envio = 'ok';
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByText('Mesa reservada')).toBeVisible();
    // a nova tentativa reaproveita a mesma chave: o servidor não duplica se o primeiro pedido tiver chegado
    expect(reg.envios[1].chave).toBe(reg.envios[0].chave);
  });

  test('sem conexão no envio: avisa e nada é confirmado; com a conexão de volta, a mesma reserva segue', async ({ page }) => {
    const reg = await abrir(page);
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.route(`${API}/reservas`, (r) => (r.request().method() === 'POST' ? r.abort('internetdisconnected') : r.fallback()));
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.getByRole('alert')).toContainText('Sem conexão');
    await expect(page.getByText('Mesa reservada')).toHaveCount(0);
    await page.unroute(`${API}/reservas`);
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByText('Mesa reservada')).toBeVisible();
    expect(reg.envios).toHaveLength(1);
  });

  test('horário esgotado durante a confirmação: volta à escolha, avisa e recarrega os horários', async ({ page }) => {
    const reg = await abrir(page, { envio: 'esgotado' });
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    const pedidosAntes = reg.disponibilidades.length;
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.getByRole('alert')).toContainText('Este horário acabou de esgotar');
    await expect.poll(() => reg.disponibilidades.length).toBeGreaterThan(pedidosAntes);
    await expect(page.getByRole('radiogroup', { name: /horário/i }).getByRole('radio', { checked: true })).toHaveCount(0);
  });

  test('data recusada pelo servidor (prazo/abertura): mostra a mensagem do backend e recarrega os horários', async ({ page }) => {
    const reg = await abrir(page, { envio: 'prazo' });
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    const pedidosAntes = reg.disponibilidades.length;
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.getByRole('alert')).toContainText('fora do prazo de reserva online');
    await expect.poll(() => reg.disponibilidades.length).toBeGreaterThan(pedidosAntes);
    // o aviso fica à vista: o foco volta ao topo da comanda
    await expect(page.locator('.ticket__title')).toBeFocused();
  });

  test('reserva pendente (ambiente com aprovação): "pedido recebido", nunca "mesa reservada" nem "garantida"', async ({ page }) => {
    await abrir(page, { envio: 'pendente' });
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.locator('.ticket__title')).toHaveText('Pedido recebido');
    await expect(page.locator('main')).toContainText('A reserva só vale depois de aprovada pela equipe do Âmbar.');
    const texto = (await page.locator('main').innerText()).toLowerCase();
    for (const falso of ['mesa reservada', 'garantida']) expect(texto, falso).not.toContain(falso);
    // 07/12 (7bab9a5): o pendente diz por onde vem a resposta da equipe
    await expect(page.locator('[data-aviso-whatsapp]')).toHaveText('A resposta da equipe chega pelo WhatsApp do número informado.');
    // na agenda, o pedido pendente diz que aguarda a equipe
    const google = new URL((await page.getByRole('link', { name: 'Adicionar à agenda' }).getAttribute('href'))!);
    expect(google.searchParams.get('details')).toContain('aguardando a aprovação da equipe');
  });

  test('agenda: um botão só, “Adicionar à agenda”, que abre o Google Agenda preenchido (não baixa arquivo), só no toque', async ({ page, context }) => {
    await abrir(page);
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.getByText('Mesa reservada')).toBeVisible();
    // 07/12 (7bab9a5): "Como chegar" (Google Maps) entre a agenda e o início
    await expect(page.locator('.ticket__actions a')).toHaveText(['Adicionar à agenda', /^Como chegar · /, 'Voltar ao início']);
    await expect(page.getByText(/outros calendários|\.ics/i)).toHaveCount(0);
    expect(context.pages(), 'nada abre sem o toque').toHaveLength(1);
    const botao = page.getByRole('link', { name: 'Adicionar à agenda' });
    await expect(botao).toHaveClass(/btn--wine/);
    await expect(botao).not.toHaveAttribute('download');
    await expect(botao).toHaveAttribute('target', '_blank');
    await expect(botao).toHaveAttribute('href', /^https:\/\/calendar\.google\.com\//);
    const url = new URL((await botao.getAttribute('href'))!);
    expect(`${url.origin}${url.pathname}`).toBe('https://calendar.google.com/calendar/render');
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('text')).toBe('Reserva no Âmbar Café');
    // 09:00 a 12:00 no horário do café: duracaoMin = 180 veio da resposta do backend (api-falsa: formato real)
    expect(url.searchParams.get('dates')).toBe('20261110T090000/20261110T120000');
    expect(url.searchParams.get('ctz')).toBe('America/Fortaleza');
    expect(url.searchParams.get('location')).toBe('Âmbar Café, Rua Tavares Coutinho, 1580, Meireles, Fortaleza - CE');
    expect(url.searchParams.get('details')).toBe('Jardim externo · 2 pessoas');
    // o toque abre o Google Agenda numa aba nova, sem download (o pedido é interceptado: o teste não sai para a internet)
    let baixou = false; page.on('download', () => { baixou = true; });
    await context.route('https://calendar.google.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Google Agenda</title>' }));
    const [aba] = await Promise.all([context.waitForEvent('page'), botao.click()]);
    await aba.waitForLoadState();
    expect(aba.url()).toContain('calendar.google.com/calendar/render?action=TEMPLATE');
    expect(baixou, 'nenhum arquivo baixado').toBe(false);
    await aba.close();
  });

  test('confirmação não promete WhatsApp; nova reserva começa do zero e pede o aceite de novo', async ({ page }) => {
    await abrir(page);
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.getByText('Mesa reservada')).toBeVisible();
    expect((await page.locator('main').innerText()).toLowerCase()).not.toContain('whatsapp');
    await page.goto('/reservar/');
    await escolherData(page, PRIMEIRA);
    await page.getByRole('radio', { name: '10:00', exact: true }).click();
    await expect(page.getByRole('checkbox')).not.toBeChecked();
  });

  test('429: mostra a mensagem do backend (alguns minutos) e nada é confirmado', async ({ page }) => {
    await abrir(page, { envio: 'limite' });
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.getByRole('alert')).toContainText('Muitas tentativas. Tente de novo em alguns minutos.');
    await expect(page.getByText('Mesa reservada')).toHaveCount(0);
  });

  test('e-mail e aceite recusados pelo backend: mensagem em português no campo certo, dados mantidos', async ({ page }) => {
    const c: Cenario = { envio: 'email' };
    await abrir(page, c);
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.locator(`#rf-email-erro`)).toHaveText('Confira o e-mail.');
    await expect(page.getByLabel('Nome')).toHaveValue('Maria Teste');
    c.envio = 'consentimento';
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.locator('#rf-consentimento-erro')).toContainText('É preciso aceitar a política de privacidade');
  });

  test('sem conexão e "Editar" sem mudar nada: a nova confirmação usa a mesma chave (não duplica)', async ({ page }) => {
    const reg = await abrir(page);
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    let primeiraChave = '';
    await page.route(`${API}/reservas`, (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      primeiraChave = r.request().headers()['idempotency-key'] ?? '';
      return r.abort('internetdisconnected');
    });
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.getByRole('alert')).toContainText('A reserva pode já ter sido registrada');
    await page.unroute(`${API}/reservas`);
    await page.getByRole('button', { name: 'Editar' }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.getByText('Mesa reservada')).toBeVisible();
    // o primeiro pedido foi cortado; o segundo, depois de "Editar" sem mudanças, leva a mesma chave
    expect(primeiraChave.length).toBeGreaterThanOrEqual(8);
    expect(reg.envios.map((e) => e.chave)).toEqual([primeiraChave]);
  });
});

test('navegador sem AbortSignal.any/timeout (iOS < 17.4): horários carregam e a reserva é enviada', async ({ page }) => {
  await page.addInitScript(() => {
    const s = AbortSignal as unknown as Record<string, unknown>;
    delete s.any;
    delete s.timeout;
  });
  await abrir(page);
  await escolherData(page, PRIMEIRA);
  await expect(page.getByRole('radio', { name: '09:00', exact: true })).toBeVisible();
  await preencherEConfirmar(page);
  await page.getByRole('button', { name: 'Confirmar reserva' }).click();
  await expect(page.getByText('Mesa reservada')).toBeVisible();
});

test.describe('API fechada ou fora do ar: nada de horários por conta própria', () => {
  test('reservas fechadas (503): estado discreto, sem calendário nem horários; reabertas, a página funciona sem novo build', async ({ page }) => {
    const c: Cenario = { fechada: true };
    const reg = await abrir(page, c);
    await expect(comanda(page)).toContainText('As reservas pelo site não estão abertas no momento.');
    await expect(page.locator('.cal__dia')).toHaveCount(0);
    await expect(page.getByRole('radiogroup', { name: /horário/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Continuar' })).toHaveCount(0);
    await expect(comanda(page).locator('a[href*="wa.me"]')).toHaveCount(0);
    expect(reg.disponibilidades).toHaveLength(0);
    // o backend abre as reservas: ao voltar para a aba, a comanda confere de novo e libera
    c.fechada = false;
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await abrirCalendario(page);
    await irParaMes(page, PRIMEIRA);
    await expect(dia(page, PRIMEIRA)).toBeEnabled();
  });

  test('erro ao carregar a configuração: aviso com "Tentar de novo", sem janela de datas inventada', async ({ page }) => {
    const c: Cenario = { configFalha: true };
    await abrir(page, c);
    await expect(comanda(page).getByRole('alert')).toContainText('Não foi possível carregar as reservas agora.');
    await expect(page.locator('.cal__dia')).toHaveCount(0);
    c.configFalha = false;
    await comanda(page).getByRole('button', { name: 'Tentar de novo' }).click();
    await abrirCalendario(page);
    await irParaMes(page, PRIMEIRA);
    await expect(dia(page, PRIMEIRA)).toBeEnabled();
  });

  test('reservas fechadas no meio do envio: nada é confirmado e a comanda mostra o estado fechado', async ({ page }) => {
    await abrir(page, { envio: 'fechada' });
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(comanda(page)).toContainText('As reservas pelo site não estão abertas no momento.');
    await expect(page.getByText('Mesa reservada')).toHaveCount(0);
  });
});

test.describe('fuso de Fortaleza', () => {
  test.use({ timezoneId: 'Asia/Tokyo' });
  test('em outro fuso (Tóquio já em 29/10), a janela conta de 28/10 de Fortaleza: 27/12 é o último dia', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-28T23:30:00-03:00'));
    await apiFalsa(page);
    await page.goto('/reservar/');
    await abrirCalendario(page);
    await expect(dia(page, PRIMEIRA)).toBeEnabled();
    await irParaMes(page, '2026-12-27');
    await expect(dia(page, '2026-12-27')).toBeEnabled();
    await expect(dia(page, '2026-12-28')).toBeDisabled();
  });
});

test.describe('fuso de Fortaleza a oeste', () => {
  test.use({ timezoneId: 'America/Manaus' });
  test('Fortaleza já em 10/11 de madrugada com o navegador ainda na segunda 09/11 (Manaus): 10/11 é hoje e reservável', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-10T00:30:00-03:00'));
    await apiFalsa(page, { hoje: '2026-11-10' });
    await page.goto('/reservar/');
    await abrirCalendario(page);
    await expect(page.locator('.cal__dia[data-hoje]')).toHaveAttribute('data-valor', PRIMEIRA);
    await expect(dia(page, PRIMEIRA)).toBeEnabled();
    await expect(dia(page, ABERTURA)).toHaveAttribute('aria-disabled', 'true');
  });
});

test('da home: o botão de reservar leva à comanda já com os ambientes da API', async ({ page }) => {
  await relogio(page);
  await apiFalsa(page);
  await page.goto('/');
  // V3 (b6933de): a home não tem mais a comanda; a capa leva a /reservar/, onde ela está
  await page.locator('.capa').getByRole('link', { name: 'Reservar mesa' }).click();
  await expect(page).toHaveURL(/\/reservar\/$/);
  await hidratada(page);
  await expect(page.locator('#reservar')).toBeInViewport();
  await expect(comanda(page).getByRole('radio', { name: 'Salão principal' })).toBeVisible();
  await abrirCalendario(page);
  await irParaMes(page, PRIMEIRA);
  await expect(dia(page, PRIMEIRA)).toBeEnabled();
});

for (const largura of [360, 375, 390, 430]) {
  test(`celular ${largura}px: comanda inteira sem rolagem horizontal, calendário e horários abertos`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'larguras de celular');
    await page.setViewportSize({ width: largura, height: 844 });
    await abrir(page);
    await escolherData(page, PRIMEIRA);
    await expect(page.getByRole('radiogroup', { name: /horário/i }).getByRole('radio').first()).toBeVisible();
    await page.getByRole('radio', { name: '09:00', exact: true }).click();
    await expect(page.getByLabel('Nome')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

test('acessibilidade (axe): comanda com campos, erros de validação e confirmação', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  // a comanda; na confirmação (página própria), a página inteira
  const checar = async (onde: string, alvo = 'form.ticket') => {
    const { violations } = await new AxeBuilder({ page }).include(alvo).analyze();
    const serias = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serias.map((v) => `${onde} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
  };
  await abrir(page);
  await escolherData(page, PRIMEIRA);
  await page.getByRole('radio', { name: '09:00', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('#rf-nome-erro')).not.toBeEmpty();
  await checar('erros');
  await preencherEConfirmar(page);
  await checar('revisão');
  await page.getByRole('button', { name: 'Confirmar reserva' }).click();
  await expect(page.getByText('Mesa reservada')).toBeVisible();
  await checar('confirmação', 'body');
});

test.describe('página de confirmação (/reserva-confirmada/)', () => {
  test('tela própria: só o cartão (sem landing, comanda, menu, botão fixo nem rodapé), no topo e sem o código da reserva', async ({ page }) => {
    await abrir(page);
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page).toHaveURL(/\/reserva-confirmada\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Mesa reservada' })).toBeVisible();
    await expect(page.locator('main')).toContainText('Tudo certo! Sua reserva está registrada.');
    // nada da landing nem da comanda — rolar para cima não mostra “Reserve sua mesa”
    for (const s of ['form', '.mega', '#reservar', '[data-sticky-cta]', 'dialog.sheet', 'footer']) await expect(page.locator(s), s).toHaveCount(0);
    // V3: o “Pular para o conteúdo” de toda página fica (acessibilidade), mas fora da tela até receber o foco
    await expect(page.locator('.skip-link')).not.toBeInViewport();
    await expect(page.locator('body')).not.toContainText(/reserve sua mesa/i);
    // no topo, o cartão vem logo abaixo do logo: não há nada acima para onde rolar
    expect(await page.evaluate(() => scrollY)).toBe(0);
    expect((await page.locator('main .ticket').boundingBox())!.y).toBeLessThan(260);
    // o código fica no sistema, não na tela
    await expect(page.locator('body')).not.toContainText('AMB-7Q2K');
    const detalhes = page.locator('.ticket__review');
    for (const t of ['Jardim externo', '2', 'terça-feira, 10 de novembro', '09:00']) await expect(detalhes).toContainText(t);
    await expect(page.getByRole('link', { name: 'Voltar ao início', exact: true })).toHaveAttribute('href', '/');
    // nada pessoal na URL
    expect(page.url()).not.toMatch(/Maria|8598|nome|telefone|AMB-/);
  });

  test('recarregar mostra a mesma confirmação sem enviar nada; voltar não reabre a comanda preenchida', async ({ page }) => {
    await relogio(page);
    const reg = await apiFalsa(page);
    await page.goto('/privacidade/');
    await page.goto('/reservar/');
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page).toHaveURL(/\/reserva-confirmada\/$/);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Mesa reservada' })).toBeVisible();
    await expect(page.locator('.ticket__review')).toContainText('09:00');
    expect(reg.envios, 'recarregar não envia de novo').toHaveLength(1);
    // a comanda foi TROCADA pela confirmação: voltar sai dela (aqui, para a página anterior), sem reenviar
    await page.goBack();
    await expect(page).toHaveURL(/\/privacidade\/$/);
    await page.goForward();
    await expect(page.getByRole('heading', { level: 1, name: 'Mesa reservada' })).toBeVisible();
    expect(reg.envios).toHaveLength(1);
  });

  test('aberta sem reserva nesta aba (link direto, outro aparelho): aviso e volta ao início, sem dados inventados', async ({ page }) => {
    await page.goto('/reserva-confirmada/');
    await expect(page.getByRole('heading', { level: 1, name: 'Nenhuma reserva recente' })).toBeVisible();
    await expect(page.locator('.ticket__review')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Adicionar à agenda' })).toHaveCount(0);
  });

  for (const largura of [360, 390, 430]) {
    test(`celular ${largura}px: cartão inteiro, botões alcançáveis e sem rolagem horizontal`, async ({ page, isMobile }) => {
      test.skip(!isMobile, 'larguras de celular');
      await page.setViewportSize({ width: largura, height: 740 });
      await abrir(page);
      await escolherData(page, PRIMEIRA);
      await preencherEConfirmar(page);
      await page.getByRole('button', { name: 'Confirmar reserva' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Mesa reservada' })).toBeVisible();
      expect(await page.evaluate(() => scrollY), 'começa no topo').toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      for (const nome of ['Adicionar à agenda', 'Voltar ao início']) {
        const b = (await page.getByRole('link', { name: nome, exact: true }).boundingBox())!;
        expect(b.x, nome).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, nome).toBeLessThanOrEqual(largura);
        expect(b.height, `${nome}: alvo de toque`).toBeGreaterThanOrEqual(44);
      }
    });
  }
});

test.describe('“Confira sua reserva”: só a comanda na tela, como a confirmação', () => {
  // V3 (81bfc29): a comanda mora só em /reservar/ (a home leva até lá) e, na revisão, o cabeçalho do site fica — é a saída
  // (styles/v3/reserva.css, html[data-comanda-sozinha]); a antiga barra .reserva-marca não existe mais.
  test('/reservar/: na revisão a landing some (não há o que ver rolando para cima); "Editar" traz tudo de volta com os dados', async ({ page }) => {
    await abrir(page);
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await expect(page.locator('form.ticket .ticket__title')).toHaveText('Confira sua reserva');
    await expect(page.locator('html')).toHaveAttribute('data-comanda-sozinha', '');
    // no topo, só o cabeçalho e o cartão
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await expect(page.locator('header.cab')).toBeVisible();
    expect((await page.locator('form.ticket').boundingBox())!.y, 'o cartão logo abaixo do cabeçalho').toBeLessThan(260);
    for (const s of ['.capa', '#ambientes', '.reserva__cabeca', '.reserva__ajuda--topo', 'footer', '[data-sticky-cta]']) await expect(page.locator(s).first(), s).toBeHidden();
    // nada visível acima do cartão além do cabeçalho (e do marcador invisível de 1 px dele, data-cab-marco)
    const acima = await page.evaluate(() => {
      const topo = document.querySelector('form.ticket')!.getBoundingClientRect().top + scrollY;
      return [...document.querySelectorAll('main *, body > *')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.height > 0 && r.bottom + scrollY > 0 && r.bottom + scrollY <= topo && !e.closest('.cab, [data-cab-marco]') && !e.closest('.skip-link') && !e.closest('.reserva');
      }).map((e) => e.className || e.tagName);
    });
    expect(acima, 'elementos da landing acima da revisão').toEqual([]);
    await expect(page.getByRole('button', { name: 'Confirmar reserva' })).toBeVisible();
    // "Editar": volta a landing e a página fica na comanda, com os dados
    await page.getByRole('button', { name: 'Editar' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-comanda-sozinha');
    await expect(page.locator('.capa')).toBeAttached();
    await expect(page.locator('form.ticket')).toBeInViewport();
    await expect(page.getByLabel('Nome')).toHaveValue('Maria Teste');
  });

  test('a home não tem comanda: o “Reservar mesa” da capa leva a /reservar/', async ({ page }) => {
    await relogio(page);
    await apiFalsa(page);
    await page.goto('/');
    await expect(page.locator('form.ticket')).toHaveCount(0);
    await expect(page.locator('.capa').getByRole('link', { name: 'Reservar mesa' })).toHaveAttribute('href', '/reservar/');
  });

  test('erro de envio: a falha aparece na mesma tela só da comanda; horário esgotado (409) volta ao formulário com a landing', async ({ page }) => {
    const c: Cenario = { envio: 'erro' };
    await abrir(page, c);
    await escolherData(page, PRIMEIRA);
    await preencherEConfirmar(page);
    await page.getByRole('button', { name: 'Confirmar reserva' }).click();
    await expect(page.getByRole('alert')).toContainText('Não foi possível concluir');
    await expect(page.locator('html')).toHaveAttribute('data-comanda-sozinha', '');
    await expect(page.locator('.capa')).toBeHidden();
    c.envio = 'esgotado';
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByRole('alert')).toContainText('Este horário acabou de esgotar');
    await expect(page.locator('html')).not.toHaveAttribute('data-comanda-sozinha');
    await expect(page.locator('form.ticket')).toBeInViewport();
  });
});
