/** Configurações → Contas bancárias (21/12): contas, extrato do mês ou cartão e Pix. */
export function hrefContasBancarias(parte?: 'extrato' | 'recebiveis', mes?: string | null): string {
  return `/admin/configuracoes?secao=contas-bancarias${parte ? `&parte=${parte}` : ''}${mes ? `&mes=${mes}` : ''}`;
}

// Converte a `rota` que o backend manda nos achados e pendências (rota da API, ex.: /admin/estoque/analises/cardapio?…)
// para a tela do painel que resolve aquilo. Rota desconhecida cai no módulo certo, nunca numa página inexistente.
export function rotaPainel(rota: string | null | undefined): string | null {
  if (!rota) return null;
  const [caminho, busca = ''] = rota.split('?');
  const q = new URLSearchParams(busca);
  if (caminho.startsWith('/admin/estoque/analises')) return '/admin/estoque?aba=custos&secao=cmv';
  if (caminho.startsWith('/admin/estoque/compras')) {
    const compra = /^\/admin\/estoque\/compras\/([0-9a-f-]{36})/.exec(caminho)?.[1];
    return `/admin/estoque?aba=recebimentos${compra ? `&compra=${compra}` : ''}`;
  }
  if (caminho.startsWith('/admin/estoque/fichas')) return '/admin/estoque?aba=custos';
  if (caminho.startsWith('/admin/estoque/inventarios')) return '/admin/estoque?aba=contagem';
  if (caminho.startsWith('/admin/estoque/cancelamentos')) return '/admin/estoque?cancelamentos=1';
  if (caminho.startsWith('/admin/estoque/insumos') || caminho.startsWith('/admin/estoque/perdas')) return '/admin/estoque';
  if (caminho.startsWith('/admin/estoque')) return '/admin/estoque';
  if (caminho.startsWith('/admin/financeiro/contas-a-pagar')) return `/admin/financeiro?aba=contas${q.get('situacao') ? `&situacao=${q.get('situacao')}` : ''}`;
  // Financeiro: três abas (Movimentações, Contas a pagar, Pendências; Relatórios só por endereço); cadastros em Configurações → Financeiro.
  if (caminho.startsWith('/admin/financeiro/comprovantes') || caminho.startsWith('/admin/financeiro/revisao/documentos')) return '/admin/financeiro?aba=pendencias&vista=revisao';
  if (caminho.startsWith('/admin/financeiro/revisao') || caminho.startsWith('/admin/financeiro/pendencias')) return '/admin/financeiro?aba=pendencias';
  if (caminho.startsWith('/admin/financeiro/conciliacao/repasses')) return hrefContasBancarias('recebiveis');
  if (caminho.startsWith('/admin/financeiro/contas-bancarias')) return hrefContasBancarias();
  if (caminho.startsWith('/admin/financeiro/conciliacao') || caminho.startsWith('/admin/financeiro/extratos')) return hrefContasBancarias('extrato');
  if (caminho.startsWith('/admin/financeiro/lancamentos') || caminho.startsWith('/admin/financeiro/despesas') || caminho.startsWith('/admin/financeiro/outras-receitas') || caminho.startsWith('/admin/financeiro/pagamentos')) return '/admin/financeiro';
  if (caminho.startsWith('/admin/financeiro/relatorios/vendas')) return '/admin/financeiro?aba=relatorios&relatorio=vendas';
  const fechamento = /^\/admin\/financeiro\/fechamento(?:\/(\d{4}-\d{2}))?/.exec(caminho);
  if (fechamento) return `/admin/financeiro?aba=relatorios&relatorio=fechamento${fechamento[1] ? `&mes=${fechamento[1]}` : ''}`;
  if (caminho.startsWith('/admin/financeiro/relatorios') || caminho.startsWith('/admin/financeiro/apuracoes')) return '/admin/financeiro?aba=relatorios';
  if (caminho.startsWith('/admin/financeiro/recorrencias')) return '/admin/financeiro?aba=contas&vista=recorrentes';
  if (caminho.startsWith('/admin/financeiro/taxas-pagamento')) return hrefContasBancarias('recebiveis');
  if (caminho.startsWith('/admin/financeiro/fornecedores')) return '/admin/configuracoes?secao=financeiro&cadastro=fornecedores';
  if (caminho.startsWith('/admin/financeiro/categorias')) return '/admin/configuracoes?secao=financeiro&cadastro=categorias';
  if (caminho.startsWith('/admin/financeiro')) return '/admin/financeiro';
  if (caminho.startsWith('/admin/reservas')) return '/admin/reservas';
  return null;
}

/** Lê e grava parâmetros da URL da página sem recarregar (abas, filtros). */
export function lerParam(nome: string): string | null {
  return typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(nome);
}
export function gravarParams(mudancas: Record<string, string | null | undefined>) {
  const u = new URL(location.href);
  for (const [k, v] of Object.entries(mudancas)) {
    if (v === null || v === undefined || v === '') u.searchParams.delete(k);
    else u.searchParams.set(k, v);
  }
  history.replaceState(history.state, '', u);
}
