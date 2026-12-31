// Repasses → Aportes a devolver (30/12/2026): registrar a devolução (parcial ou integral), o histórico e o cancelamento com
// motivo. A demonstração não grava aportes: as respostas vêm daqui, no formato de GET/POST /admin/financeiro/aportes. Tudo fictício.
import { expect, test, type Page, type Route } from '@playwright/test';
import { DEMO, entrarDemo, semRolagemHorizontal } from './apoio';

type Dev = { id: string; valor: string; data: string; descricao: string | null; arquivo_id: string | null; cancelado_em: string | null; conta_origem: null; conta_destino: null };
type Pedido = { url: string; corpo: Record<string, unknown> };

/** Backend mínimo com um aporte de empresa, um de sócio, um que não gera valor a receber e um cancelado. */
async function simular(page: Page, { recusar }: { recusar?: { status: number; json: unknown } } = {}) {
  const pedidos: Pedido[] = [];
  const devs: Record<string, Dev[]> = { a1: [], a2: [], a3: [], a4: [] };
  const base = { origem_conta: null, destino_conta: null, vencimento: null, arquivo_id: null, criado_por: 'demo', cancelado_em: null, cancelado_motivo: null };
  const ap = (id: string, x: { descricao: string; valor: string } & Record<string, unknown>) => {
    const devolvido = devs[id].filter((d) => !d.cancelado_em).reduce((t, d) => t + Number(d.valor), 0);
    const saldo = x.reembolsavel && !x.cancelado_em ? Number(x.valor) - devolvido : 0;
    return { ...base, id, data: '2026-12-07', criado_em: '2026-12-07T12:00:00Z', ...x, devolvido: devolvido.toFixed(2), saldo: saldo.toFixed(2),
      situacao: x.cancelado_em ? 'cancelado' : !x.reembolsavel ? 'nao_reembolsavel' : saldo === 0 ? 'devolvido' : devolvido ? 'parcial' : 'a_devolver', devolucoes: devs[id] };
  };
  const itens = () => [
    ap('a1', { descricao: 'Capital de giro', valor: '1500.00', origem_tipo: 'empresa', origem_empresa: 'ambar', origem_nome: 'ambar', destino_empresa: 'ambarxroll', reembolsavel: true }),
    ap('a2', { descricao: 'Aporte fictício de sócio', valor: '300.00', origem_tipo: 'socio', origem_empresa: null, origem_nome: 'Sócio Fictício', destino_empresa: 'ambar', reembolsavel: true }),
    ap('a3', { descricao: 'Ajuda sem volta', valor: '50.00', origem_tipo: 'empresa', origem_empresa: 'ambar', origem_nome: 'ambar', destino_empresa: 'roll', reembolsavel: false }),
    ap('a4', { descricao: 'Aporte desfeito', valor: '80.00', origem_tipo: 'empresa', origem_empresa: 'roll', origem_nome: 'roll', destino_empresa: 'ambar', reembolsavel: true, cancelado_em: '2026-12-08T10:00:00Z' }),
  ];
  await page.route('**/admin/api/financeiro/aportes**', async (rota: Route) => {
    const req = rota.request();
    const caminho = new URL(req.url()).pathname.split('/financeiro/')[1];
    if (req.method() === 'GET') return rota.fulfill({ json: { itens: itens(), totais: { aportado: '1850.00', reembolsavel: '1800.00', devolvido: '0.00', a_devolver: '1800.00' } } });
    const corpo = req.postDataJSON() as Record<string, unknown>;
    pedidos.push({ url: caminho, corpo });
    await new Promise((r) => setTimeout(r, 250));
    if (recusar) return rota.fulfill(recusar);
    const nova = /^aportes\/(\w+)\/devolucoes$/.exec(caminho);
    if (nova) {
      devs[nova[1]].push({ id: `d${pedidos.length}`, valor: corpo.valor as string, data: corpo.data as string, descricao: corpo.descricao as string | null, arquivo_id: corpo.arquivo_id as string | null, cancelado_em: null, conta_origem: null, conta_destino: null });
      return rota.fulfill({ status: 201, json: itens().find((a) => a.id === nova[1]) });
    }
    const cancelada = /^aportes\/devolucoes\/(\w+)\/cancelar$/.exec(caminho)![1];
    const [id, lista] = Object.entries(devs).find(([, l]) => l.some((d) => d.id === cancelada))!;
    lista.find((d) => d.id === cancelada)!.cancelado_em = '2026-12-30T15:00:00Z';
    return rota.fulfill({ json: itens().find((a) => a.id === id) });
  });
  return pedidos;
}

const tabela = (page: Page) => page.getByRole('table', { name: 'Aportes a devolver' });
const formulario = (page: Page) => page.getByRole('dialog', { name: 'Registrar devolução' });

async function abrir(page: Page, descricao = 'Capital de giro') {
  await page.goto(`${DEMO}/admin/financeiro?aba=repasses`);
  await page.getByRole('button', { name: `Registrar devolução de ${descricao}` }).click();
  await expect(formulario(page)).toBeVisible();
  return formulario(page);
}

test('devolução parcial, depois integral: saldo, histórico e cancelamento com motivo', async ({ page }) => {
  await entrarDemo(page, 'admin');
  const pedidos = await simular(page);
  const form = await abrir(page);
  // Só os que geram valor a receber e não foram cancelados; o de sócio entra com o nome.
  await expect(tabela(page).locator('tbody tr')).toHaveCount(2);
  await expect(tabela(page)).toContainText('Sócio: Sócio Fictício → ÂMBAR');
  await expect(form.getByText(/É só um registro: o painel não transfere dinheiro/)).toBeVisible();

  // Vazio, acima do saldo e data futura não chegam ao backend.
  const salvar = form.getByRole('button', { name: 'Registrar devolução' });
  await salvar.click();
  await expect(form.getByText('Informe o valor devolvido.')).toBeVisible();
  await form.getByLabel('Valor').fill('1500,01');
  await salvar.click();
  await expect(form.getByText(/Passa do que falta devolver \(R\$\s?1\.500,00\)/)).toBeVisible();
  await form.getByLabel('Valor').fill('500,00');
  await form.getByLabel('Data').fill('2099-01-01');
  await salvar.click();
  await expect(form.getByText(/a data está no futuro/)).toBeVisible();
  expect(pedidos).toEqual([]);

  // Cada lado só oferece as contas da própria empresa.
  for (const [campo, empresa] of [['Saiu da conta', /· ÂMBARXROLL/], ['Entrou na conta', /· ÂMBAR(?!XROLL)/]] as const) {
    const opcoes = (await form.getByLabel(campo).locator('option').allInnerTexts()).slice(1);
    expect(opcoes.length, campo).toBeGreaterThan(0);
    for (const o of opcoes) expect(o, campo).toMatch(empresa);
  }
  await form.getByLabel('Data').fill('2026-12-20');
  await form.getByLabel('Saiu da conta').selectOption({ index: 1 });
  await form.getByLabel('Descrição').fill('Pix de devolução');
  await salvar.click();
  await expect(form).toHaveCount(0);
  expect(pedidos).toHaveLength(1);
  expect(pedidos[0]).toMatchObject({ url: 'aportes/a1/devolucoes', corpo: { valor: '500.00', data: '2026-12-20', descricao: 'Pix de devolução', conta_destino_id: null, arquivo_id: null } });
  expect(pedidos[0].corpo.conta_origem_id).toBeTruthy();
  const linha = tabela(page).getByRole('row', { name: /Capital de giro/ });
  await expect(linha).toContainText('Devolvido em parte');
  await expect(linha).toContainText(/1\.000,00/);

  // O resto: quita, e o botão de registrar some.
  await linha.getByRole('button', { name: /Registrar devolução/ }).click();
  await form.getByLabel('Valor').fill('1000');
  await salvar.click();
  await expect(linha.getByRole('button', { name: /Registrar devolução/ })).toHaveCount(0);

  // Histórico e cancelamento: pede motivo, o registro continua na lista como cancelado e o saldo volta.
  await linha.getByRole('button', { name: /Ver devoluções/ }).click();
  const historico = page.getByRole('dialog', { name: 'Devoluções do aporte' });
  await expect(historico.getByRole('listitem')).toHaveCount(2);
  await historico.getByRole('button', { name: /Cancelar devolução de R\$\s?500,00/ }).click();
  const dialogo = page.getByRole('alertdialog');
  await expect(dialogo.getByRole('button', { name: 'Cancelar devolução' })).toBeDisabled();
  await dialogo.getByLabel('Motivo').fill('Lançada no aporte errado');
  await dialogo.getByRole('button', { name: 'Cancelar devolução' }).click();
  await expect(dialogo).toHaveCount(0);
  expect(pedidos.at(-1)).toEqual({ url: 'aportes/devolucoes/d1/cancelar', corpo: { motivo: 'Lançada no aporte errado' } });
  await expect(historico.getByRole('listitem').filter({ hasText: '500,00' })).toContainText('Cancelada em');
  await expect(historico.getByRole('button', { name: /Cancelar devolução de/ })).toHaveCount(1);
  await expect(historico.locator('.fin-valores')).toContainText(/Falta devolver\s*R\$\s?500,00/);
});

test('clique duplo no mesmo instante registra e cancela uma vez só', async ({ page }) => {
  await entrarDemo(page, 'admin');
  const pedidos = await simular(page);
  const form = await abrir(page);
  await form.getByLabel('Valor').fill('100');
  await form.getByRole('button', { name: 'Registrar devolução' }).evaluate((b: HTMLButtonElement) => { b.click(); b.click(); });
  await expect(form).toHaveCount(0);
  expect(pedidos).toHaveLength(1);
  await page.getByRole('button', { name: 'Ver devoluções de Capital de giro' }).click();
  await page.getByRole('button', { name: /Cancelar devolução de/ }).click();
  await page.getByRole('alertdialog').getByLabel('Motivo').fill('Registro repetido');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar devolução' }).evaluate((b: HTMLButtonElement) => { b.click(); b.click(); });
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(pedidos).toHaveLength(2);
});

test('recusa do backend aparece no formulário, que continua aberto', async ({ page }) => {
  await entrarDemo(page, 'admin');
  await simular(page, { recusar: { status: 422, json: { detail: [{ loc: ['body', 'valor'], msg: 'Falta devolver só 40.00.', type: 'devolucao_maior_que_saldo' }] } } });
  const form = await abrir(page);
  await form.getByLabel('Valor').fill('100');
  await form.getByRole('button', { name: 'Registrar devolução' }).click();
  await expect(form.getByText('Falta devolver só 40.00.')).toBeVisible();
  await expect(form.getByRole('button', { name: 'Registrar devolução' })).toBeEnabled();
  await expect(form.getByLabel('Valor')).toHaveValue('100,00');
});

test('comprovante: não deixa salvar enquanto sobe e vai junto no registro', async ({ page }) => {
  await entrarDemo(page, 'admin');
  const pedidos = await simular(page);
  let liberar = () => {};
  const espera = new Promise<void>((r) => { liberar = r; });
  await page.route('**/admin/api/arquivos', async (r) => { await espera; await r.fulfill({ status: 201, json: { id: 'arq-ficticio', mime: 'application/pdf', ja_existia: false } }); });
  const form = await abrir(page, 'Aporte fictício de sócio');
  await form.getByLabel('Valor').fill('300');
  await form.locator('input[type=file]').setInputFiles({ name: 'comprovante-ficticio.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 teste') });
  await expect(form.getByRole('button', { name: 'Registrar devolução' })).toBeDisabled();
  liberar();
  await expect(form.getByText('comprovante-ficticio.pdf')).toBeVisible();
  await form.getByRole('button', { name: 'Registrar devolução' }).click();
  await expect(form).toHaveCount(0);
  expect(pedidos).toHaveLength(1);
  expect(pedidos[0]).toMatchObject({ url: 'aportes/a2/devolucoes', corpo: { valor: '300.00', arquivo_id: 'arq-ficticio' } });
});

test('celular: cartões sem rolagem horizontal; a gerente não vê nem pede os aportes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrarDemo(page, 'admin');
  await simular(page);
  const form = await abrir(page);
  expect(await semRolagemHorizontal(page)).toBe(true);
  await form.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.getByRole('list', { name: 'Aportes a devolver' }).getByText('Capital de giro')).toBeVisible();

  await entrarDemo(page, 'gerente');
  let pediu = false;
  page.on('request', (r) => { if (r.url().includes('/financeiro/aportes')) pediu = true; });
  await page.goto(`${DEMO}/admin/financeiro?aba=repasses`);
  await expect(page.getByRole('tab', { name: /^Movimentações/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Aportes a devolver')).toHaveCount(0);
  expect(pediu).toBe(false);
  expect((await page.request.get(`${DEMO}/admin/api/financeiro/aportes`)).status()).toBe(403);
});

test('recusa ao cancelar: o diálogo mostra a explicação do backend, não só "campos destacados"', async ({ page }) => {
  await entrarDemo(page, 'admin');
  await simular(page);
  const form = await abrir(page);
  await form.getByLabel('Valor').fill('10');
  await form.getByRole('button', { name: 'Registrar devolução' }).click();
  await expect(form).toHaveCount(0);
  await page.route('**/admin/api/financeiro/aportes/devolucoes/**', (r) => r.fulfill({ status: 422, json: { detail: [{ loc: ['body', 'motivo'], msg: 'Diga o motivo.', type: 'regra_violada' }] } }));
  await page.getByRole('button', { name: 'Ver devoluções de Capital de giro' }).click();
  await page.getByRole('button', { name: /Cancelar devolução de/ }).click();
  await page.getByRole('alertdialog').getByLabel('Motivo').fill('.....');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar devolução' }).click();
  await expect(page.getByRole('alertdialog').getByRole('alert')).toHaveText('Diga o motivo.');
});
