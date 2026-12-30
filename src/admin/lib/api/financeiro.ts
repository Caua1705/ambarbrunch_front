// Financeiro — rotas reais /admin/financeiro* e /admin/arquivos (código do backend; ainda não publicadas em produção).
// Contratos conferidos no backend (app/modulos/financeiro/api_*.py, julia/api.py) e no painel antigo (app/painel, fcdd8a1).
import { pedir, novaChave, ErroApi } from './cliente';
import type { Pagina } from '../tipos/comum';
import type {
  AdiantamentosDaPessoa, FinalidadePessoal,
  PropostasCompetencia, PendenciasBanco, EstadoContasBancarias, ExtratoPagamento, PainelFinanceiro, Regime,
  RessarcimentosDespesa, RessarcimentoEntrada, FormaRessarcimento, DespesaParaRessarcir,
  Categoria, ContaBancaria, ConciliacaoMes, DespesaEntrada, DespesaSaida, DespesasPorCategoria, Fechamento, FilaRevisao,
  Importacao, ListaContas, ListaLancamentos, MapeamentoCsv, MesEvolucao, MovimentoBancario, PagamentoEntrada, ParcelaSaida,
  Recorrencia, ResultadoMes, ResumoFinanceiro, NivelConciliacao, Repasses, Apuracao, MovimentoDetalhe, AgrupamentoVendas, CanalFaturamento,
  RelatorioVendas, ComandasAbertas, OutraReceitaEntrada, OutraReceitaSaida, OutraReceitaAlteracao, OpcoesReceita, TaxaPagamento, TaxaEntrada, RecorrenciaEntrada, Participacao,
  SimulacaoParticipacao, EstadoContaMes, DocumentoRevisao, CorrecaoDocumento, ResolucaoDocumento, AnexoDespesa,
  CategoriaEntrada, CategoriaAlteracao, CandidataRevisao, DespesaCandidata, FornecedorCadastro, FornecedorDetalhe,
  ContaPagadora, ContaPagadoraCadastro, ContaPagadoraEntrada, ListaPendencias, Pendencia, PagadorPagamento, TrocaPagador, Acertos, RepassesConjunto, Ressarcimentos, DespesaCorrecao, ItemDetalhe,
  MovimentoAcerto, Responsavel, Tratamento, ConfiguracaoFinanceira, ResponsavelNovo, PreviaExclusaoRecorrencia, ExclusaoRecorrencia,
  SugestaoConciliacao, PagamentoRegistrado, ContaConciliar, ConciliacaoFeita, ConciliacaoRecente, MotivoDiferenca,
  ParcelamentoEntrada, Agrupamento, AgrupamentoResumo,
  SaldosEntreEmpresas, LancamentoRepasse, LancamentoRepasseEntrada, ListaAportes, Aporte, AporteEntrada, FluxoFinanceiro,
  ValoresAReceber, RevisaoRepasses, ProdutosRapidex, EmpresaPagadora,
  PrevisaoCaixa, CentralPagamentos, CaixaFisico, ConferenciaCartoes, PreviaQuitacao, TipoQuitacao } from '../tipos/financeiro';

const lista = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Documento da revisão sempre com as listas e objetos que a tela percorre. Resposta incompleta (backend antigo, campo
 *  faltando) não pode derrubar a tela: lista ausente vira vazia. Antes da 0018 a despesa que uma nota podia cobrir vinha
 *  misturada em `candidatas` (sem parcela nem evidências) e quebrava a lista: ela vai para `despesas_candidatas`. */
export function normalizarDocumento(d: DocumentoRevisao): DocumentoRevisao {
  const brutas = lista<Partial<CandidataRevisao> & { valor?: string; competencia?: string; tipo?: string }>(d.candidatas);
  const candidatas: CandidataRevisao[] = [];
  const despesasAntigas: DespesaCandidata[] = [];
  for (const c of brutas) {
    if (!c || typeof c !== 'object') continue;
    if (c.parcela_id && (!c.tipo || c.tipo === 'parcela')) candidatas.push({ ...c, evidencias: lista<string>(c.evidencias), faltando: lista<string>(c.faltando) } as CandidataRevisao);
    else if (c.despesa_id && (!c.tipo || c.tipo === 'despesa')) despesasAntigas.push({ despesa_id: c.despesa_id, descricao: c.descricao ?? 'Despesa', valor: c.valor ?? c.saldo ?? null, competencia: c.competencia ?? c.vencimento ?? null, forca: c.forca });
  }
  const objeto = <T extends object>(v: unknown): T | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : null);
  const original = objeto<DocumentoRevisao['extraido']>(d.extraido_original);
  const classificacao = objeto<DocumentoRevisao['classificacao']>(d.classificacao) ?? {};
  return {
    ...d,
    extraido: objeto<DocumentoRevisao['extraido']>(d.extraido) ?? {},
    extraido_original: original && Object.keys(original).length ? original : null,
    motivos: lista<string>(d.motivos),
    candidatas,
    contas_candidatas: lista(d.contas_candidatas),
    pagamentos_candidatos: lista(d.pagamentos_candidatos),
    despesas_candidatas: [...lista<DespesaCandidata>(d.despesas_candidatas), ...despesasAntigas],
    classificacao: { ...classificacao, opcoes: lista<string>(classificacao.opcoes) },
  };
}

function normalizarFila(f: Partial<FilaRevisao> | null | undefined): FilaRevisao {
  const bloco = <T,>(b: { total?: number; itens?: T[] } | undefined) => {
    const itens = lista<T>(b?.itens);
    return { total: typeof b?.total === 'number' ? b.total : itens.length, itens };
  };
  const documentos = bloco<DocumentoRevisao>(f?.documentos);
  const despesas = bloco<FilaRevisao['despesas']['itens'][number]>(f?.despesas);
  const sem = (f?.despesas as { sem_categoria_total?: unknown } | undefined)?.sem_categoria_total;
  return {
    despesas: { ...despesas, sem_categoria_total: typeof sem === 'number' ? sem : undefined, itens: despesas.itens.filter((d) => d && d.id).map((d) => ({ ...d, motivos_revisao: lista<string>(d.motivos_revisao) })) },
    documentos: { ...documentos, itens: documentos.itens.filter((d) => d && d.id).map(normalizarDocumento) },
  };
}

type FiltroLancamentos = { de?: string; ate?: string; sem_data?: boolean; tipo?: string; categoria?: string; origem?: string; status?: string; busca?: string; recebimento?: 'recebida' | 'pendente'; pagador?: string; lado?: string; grupo?: 'receitas' | 'despesas'; situacao_receita?: 'recebidas' | 'a_receber'; limite?: number; deslocamento?: number };
type FiltroMovimentos = { de: string; ate: string; conta_id?: string; nivel?: NivelConciliacao; situacao?: string; importacao_id?: string; direcao?: string; limite?: number; deslocamento?: number };

export const financeiro = {
  resumo: () => pedir<ResumoFinanceiro>('financeiro/resumo'),
  revisao: async (semCategoria = false) =>
    normalizarFila(await pedir<Partial<FilaRevisao>>('financeiro/revisao', { query: { limite: 100, sem_categoria: semCategoria || undefined } })),
  lancamentos: (q: FiltroLancamentos): Promise<ListaLancamentos> =>
    pedir<ListaLancamentos>('financeiro/lancamentos', { query: { limite: 100, ...q } }),
  /** Todas as páginas da lista (200 por vez, até 2.000). Antes, o que passava de 200 ficava escondido. */
  lancamentosTodos: async (q: FiltroLancamentos): Promise<ListaLancamentos> => {
    const r = await financeiro.lancamentos({ ...q, limite: 200 });
    const itens = [...r.itens];
    for (let desl = 200; itens.length >= desl && desl < Math.min(r.total, 2000); desl += 200) {
      const mais = (await financeiro.lancamentos({ ...q, limite: 200, deslocamento: desl })).itens;
      if (!mais.length) break;
      itens.push(...mais);
    }
    // Um lançamento novo entre uma página e outra empurra a lista: a mesma linha não aparece duas vezes.
    const vistos = new Set<string>();
    return { ...r, itens: itens.filter((l) => !vistos.has(`${l.tipo}:${l.id}`) && vistos.add(`${l.tipo}:${l.id}`)) };
  },
  /** Só as categorias VÁLIDAS na unidade do topo (a ponte manda ?unidade=): o que os seletores oferecem. */
  categorias: async () => lista<Categoria>(await pedir<Categoria[]>('financeiro/categorias')),
  /** Cadastro inteiro, com `ativa_na_unidade`, `unidades` e `em_uso` (tela Categorias e nome de lançamento antigo). */
  cadastroCategorias: async () => lista<Categoria>(await pedir<Categoria[]>('financeiro/categorias', { query: { todas: true, incluir_inativas: true } })),
  criarCategoria: (c: CategoriaEntrada) => pedir<Categoria>('financeiro/categorias', { metodo: 'POST', corpo: c }),
  alterarCategoria: (codigo: string, c: CategoriaAlteracao) => pedir<Categoria>(`financeiro/categorias/${encodeURIComponent(codigo)}`, { metodo: 'PATCH', corpo: c }),
  categoriaNaUnidade: (codigo: string, unidade: string, ativo: boolean) =>
    pedir<Categoria>(`financeiro/categorias/${encodeURIComponent(codigo)}/unidades/${encodeURIComponent(unidade)}`, { metodo: 'PUT', corpo: { ativo } }),
  /** Busca (CPF vem mascarado: para lançar com um fornecedor achado aqui, mande `fornecedor: {id}`, não o nome). */
  fornecedores: async (busca?: string, q: { limite?: number; incluirInativos?: boolean } = {}) =>
    lista<FornecedorCadastro>(await pedir<FornecedorCadastro[]>('financeiro/fornecedores', { query: { busca, limite: q.limite ?? 20, incluir_inativos: q.incluirInativos || undefined } })),
  /** Cadastro antes do primeiro lançamento. Já existe (mesmo CNPJ/CPF; sem documento, mesmo nome) → 409 `fornecedor_existente`. */
  criarFornecedor: (f: { nome: string; documento?: string | null }) => pedir<FornecedorCadastro>('financeiro/fornecedores', { metodo: 'POST', corpo: f }),
  /** Nome, documento que faltava e `ativo` — sempre com motivo. Não se apaga: desativado some da busca e da seleção. */
  alterarFornecedor: (id: string, f: { motivo: string; nome?: string; documento?: string; ativo?: boolean }) => pedir<FornecedorCadastro>(`financeiro/fornecedores/${id}`, { metodo: 'PATCH', corpo: f }),
  fornecedor: (id: string) => pedir<FornecedorDetalhe>(`financeiro/fornecedores/${id}`),
  despesa: (id: string) => pedir<DespesaSaida>(`financeiro/despesas/${id}`),
  criarDespesa: (d: DespesaEntrada, chave = novaChave()) => pedir<DespesaSaida>('financeiro/despesas', { metodo: 'POST', corpo: d, idempotencia: chave }),
  corrigirDespesa: (id: string, c: DespesaCorrecao) =>
    pedir<DespesaSaida>(`financeiro/despesas/${id}`, { metodo: 'PATCH', corpo: c }),
  /** 0079: liga (ou desliga, com null) a despesa a um funcionário. Não muda valor nem pagamento. */
  vincularFuncionario: (id: string, funcionario_id: string | null, finalidade_pessoal: FinalidadePessoal | null) =>
    pedir<DespesaSaida>(`financeiro/despesas/${id}/funcionario`, { metodo: 'PUT', corpo: { funcionario_id, finalidade_pessoal } }),
  /** 0079: adiantamentos da pessoa na competência da folha (a descontar, descontado, não pago). */
  adiantamentosDaFolha: (id: string) => pedir<{ itens: AdiantamentosDaPessoa[] }>(`financeiro/despesas/${id}/adiantamentos`),
  descontarAdiantamentos: (id: string, versao: number, adiantamentos: string[]) =>
    pedir<DespesaSaida>(`financeiro/despesas/${id}/adiantamentos/descontar`, { metodo: 'POST', corpo: { versao, adiantamentos } }),
  /** Classifica/confirma a MESMA despesa (nada é lançado de novo). Insumos/embalagens abrem a conferência em Estoque → Compras. */
  confirmarDespesa: (id: string, categoria?: string, descricao?: string) =>
    pedir<DespesaSaida>(`financeiro/despesas/${id}/confirmar`, { metodo: 'POST', corpo: categoria || descricao ? { ...(categoria ? { categoria } : {}), ...(descricao ? { descricao } : {}) } : null }),
  /** Missão 2: revisão em lote das competências (sugestão + evidência; só aplica o que o dono marca) e duplicidades. */
  propostasCompetencia: () => pedir<PropostasCompetencia>('financeiro/competencias/propostas'),
  aplicarCompetencias: (itens: { despesa_id: string; versao: number; competencia: string }[]) =>
    pedir<{ aplicadas: { despesa_id: string }[]; ja_aplicadas: unknown[]; conflitos: unknown[] }>('financeiro/competencias/aplicar', { metodo: 'POST', corpo: { itens } }),
  lotesCompetencia: () => pedir<{ itens: { lote: string; em: string; quantidade: number; desfeitas: number }[] }>('financeiro/competencias/lotes'),
  desfazerLoteCompetencia: (lote: string) => pedir<{ revertidas: unknown[] }>(`financeiro/competencias/lotes/${encodeURIComponent(lote)}/desfazer`, { metodo: 'POST' }),
  descartarDuplicidade: (corpo: { despesa_id: string; par_id: string; motivo: string }) => pedir<void>('financeiro/duplicidades/descartar', { metodo: 'POST', corpo }),
  cancelarDuplicada: (corpo: { despesa_id: string; par_id: string; versao: number; motivo: string }) =>
    pedir<{ cancelada: string; pagamentos_estornados: number }>('financeiro/duplicidades/cancelar', { metodo: 'POST', corpo }),
  cancelarDespesa: (id: string, motivo: string) => pedir<DespesaSaida>(`financeiro/despesas/${id}/cancelar`, { metodo: 'POST', corpo: { motivo } }),
  // 0060: ressarcimento de despesa compartilhada (entrada de quem dividiu; não é receita).
  ressarcimentosDespesa: (despesaId: string) => pedir<RessarcimentosDespesa>(`financeiro/despesas/${despesaId}/ressarcimentos`),
  registrarRessarcimento: (despesaId: string, r: RessarcimentoEntrada) =>
    pedir<RessarcimentosDespesa>(`financeiro/despesas/${despesaId}/ressarcimentos`, { metodo: 'POST', corpo: r }),
  receberRessarcimento: (id: string, r: { recebido_em: string; conta_id: string; forma: FormaRessarcimento; identificador_transacao?: string | null; arquivo_id?: string | null; versao?: number }) =>
    pedir<RessarcimentosDespesa>(`financeiro/ressarcimentos/${id}/receber`, { metodo: 'POST', corpo: r }),
  cancelarRessarcimento: (id: string, motivo: string, versao?: number) =>
    pedir<RessarcimentosDespesa>(`financeiro/ressarcimentos/${id}/cancelar`, { metodo: 'POST', corpo: { motivo, ...(versao ? { versao } : {}) } }),
  despesasParaRessarcir: async (valor?: string | null, data?: string | null) =>
    lista<DespesaParaRessarcir>(await pedir<DespesaParaRessarcir[]>('financeiro/ressarcimentos/candidatas', { query: { valor: valor || undefined, data: data || undefined } })),
  /** 17/11: compra que entrou paga de uma vez vira parcelas; só as pagas saem, cada uma na data real. */
  parcelarDespesa: (id: string, corpo: ParcelamentoEntrada) => pedir<DespesaSaida>(`financeiro/despesas/${id}/parcelar`, { metodo: 'POST', corpo }),
  // Documentos da Júlia (§5.2–5.4): ler, corrigir a leitura (PATCH com versão e motivo) e resolver.
  documentoRevisao: async (id: string) => normalizarDocumento(await pedir<DocumentoRevisao>(`financeiro/revisao/documentos/${id}`)),
  corrigirDocumento: async (id: string, c: CorrecaoDocumento) => normalizarDocumento(await pedir<DocumentoRevisao>(`financeiro/revisao/documentos/${id}`, { metodo: 'PATCH', corpo: c })),
  resolverDocumento: (id: string, r: ResolucaoDocumento) =>
    pedir<{ id: string; situacao: string; despesa_id: string | null; pagamento_id: string | null; versao?: number }>(`financeiro/revisao/documentos/${id}/resolver`, { metodo: 'POST', corpo: r }),
  /** Anexos da despesa (§5.5): o dela, os dos pagamentos, o da compra e os documentos vinculados, um por arquivo. */
  anexosDespesa: async (id: string) => lista<AnexoDespesa>(await pedir<AnexoDespesa[]>(`financeiro/despesas/${id}/documentos`)),
  /** Despesa lançada na unidade errada (§5.6). 409: despesa_de_compra, despesa_conciliada, apuracao_fechada. */
  mudarUnidadeDespesa: (id: string, m: { unidade: string; versao: number; motivo: string }) => pedir<DespesaSaida>(`financeiro/despesas/${id}/unidade`, { metodo: 'POST', corpo: m }),
  enviarParaCompras: (id: string) => pedir<{ compra_id: string; compra_nova: boolean }>(`financeiro/comprovantes/${id}/enviar-para-compras`, { metodo: 'POST' }),
  contas: (q: { situacao?: string; de?: string; ate?: string; limite?: number; so_contas?: boolean; busca?: string; incluir_canceladas?: boolean }) => pedir<ListaContas>('financeiro/contas-a-pagar', { query: { limite: 200, ...q } }),
  // Conciliação de contas a pagar (0038): sugestões nunca dão baixa; conciliar/recusar/desfazer são de uma pessoa.
  sugestoesConciliacao: async () => lista<SugestaoConciliacao>((await pedir<{ itens: SugestaoConciliacao[] }>('financeiro/conciliacao-contas/sugestoes'))?.itens),
  conciliacoesRecentes: async () => lista<ConciliacaoRecente>((await pedir<{ itens: ConciliacaoRecente[] }>('financeiro/conciliacao-contas/recentes'))?.itens),
  buscarPagamentos: (parcelaId: string, busca?: string) => pedir<{ conta: ContaConciliar; itens: PagamentoRegistrado[]; total: number }>(`financeiro/parcelas/${parcelaId}/pagamentos-candidatos`, { query: busca ? { busca } : {} }),
  conciliarConta: (parcelaId: string, c: { pagamento_id: string; valor?: string | null; pago_em?: string | null; conta_pagadora_id?: string | null; motivo_diferenca?: MotivoDiferenca | null; observacao?: string | null; outra_semana?: boolean }) =>
    pedir<ConciliacaoFeita>(`financeiro/parcelas/${parcelaId}/conciliar`, { metodo: 'POST', corpo: c }),
  /** Vários pagamentos da mesma conta numa confirmação (tudo ou nada); cada um continua separado, com o seu comprovante. */
  conciliarVarios: (parcelaId: string, c: { pagamentos_ids: string[]; outra_semana?: boolean }) =>
    pedir<{ itens: ConciliacaoFeita[]; conta: NonNullable<ConciliacaoFeita['conta']> }>(`financeiro/parcelas/${parcelaId}/conciliar-varios`, { metodo: 'POST', corpo: c }),
  recusarPagamento: (parcelaId: string, pagamentoId: string) => pedir<ConciliacaoFeita>(`financeiro/parcelas/${parcelaId}/recusar-pagamento`, { metodo: 'POST', corpo: { pagamento_id: pagamentoId } }),
  desfazerConciliacao: (id: string, motivo: string) => pedir<ConciliacaoFeita>(`financeiro/conciliacao-contas/${id}/desfazer`, { metodo: 'POST', corpo: { motivo } }),
  pagar: (parcelaId: string, p: PagamentoEntrada) => pedir<ParcelaSaida>(`financeiro/parcelas/${parcelaId}/pagamentos`, { metodo: 'POST', corpo: p }),
  // 0097: valor definitivo de uma conta paga por valor diferente do previsto (nenhum pagamento é criado ou mudado).
  previaQuitacao: (parcelaId: string) => pedir<PreviaQuitacao>(`financeiro/parcelas/${parcelaId}/quitacao`),
  quitarConta: (parcelaId: string, q: { tipo: TipoQuitacao; motivo: string; valor_definitivo: string; versao: number; itens: { id: string; valor: string }[]; credito_origem_id?: string }) =>
    pedir<{ quitacao_id: string; conta: PreviaQuitacao }>(`financeiro/parcelas/${parcelaId}/quitacao`, { metodo: 'POST', corpo: q }),
  reverterQuitacao: (id: string, motivo: string) => pedir<{ quitacao_id: string; conta: PreviaQuitacao }>(`financeiro/quitacoes/${id}/reverter`, { metodo: 'POST', corpo: { motivo } }),
  estornarPagamento: (id: string, motivo: string) => pedir<ParcelaSaida>(`financeiro/pagamentos/${id}/estornar`, { metodo: 'POST', corpo: { motivo } }),
  // Outras receitas (fora do PDV): POST 201 com Idempotency-Key; cancelar exige motivo (409 receita_conciliada).
  opcoesReceita: () => pedir<OpcoesReceita>('financeiro/outras-receitas/opcoes'),
  outraReceita: (id: string) => pedir<OutraReceitaSaida>(`financeiro/outras-receitas/${id}`),
  // Correção com versão e motivo (409 versao_desatualizada, receita_conciliada, possivel_venda_pdv, receita_parecida).
  alterarOutraReceita: (id: string, r: OutraReceitaAlteracao) => pedir<OutraReceitaSaida>(`financeiro/outras-receitas/${id}`, { metodo: 'PATCH', corpo: r }),
  criarOutraReceita: (r: OutraReceitaEntrada, chave = novaChave()) => pedir<OutraReceitaSaida>('financeiro/outras-receitas', { metodo: 'POST', corpo: r, idempotencia: chave }),
  // 0055: recebimento parcial (sinal de evento etc.); a receita é uma só, o saldo cai a cada recebimento.
  registrarRecebimento: (id: string, r: { versao: number; valor: string; recebido_em: string; forma_recebimento?: string | null; observacao?: string | null }) =>
    pedir<OutraReceitaSaida>(`financeiro/outras-receitas/${id}/recebimentos`, { metodo: 'POST', corpo: r }),
  cancelarRecebimento: (id: string, recebimentoId: string, motivo: string) =>
    pedir<OutraReceitaSaida>(`financeiro/outras-receitas/${id}/recebimentos/${recebimentoId}/cancelar`, { metodo: 'POST', corpo: { motivo } }),
  cancelarOutraReceita: (id: string, motivo: string) => pedir<{ id: string; status: OutraReceitaSaida['status'] }>(`financeiro/outras-receitas/${id}/cancelar`, { metodo: 'POST', corpo: { motivo } }),
  // Contas fixas (recorrências) e taxas do cartão/PIX: financeiro.lancar no backend (gerente e proprietário).
  /** Pausar (true) ou retomar (false) uma conta recorrente. */
  pausarRecorrencia: (id: string, versao: number, pausar: boolean) => pedir<Recorrencia>(`financeiro/recorrencias/${id}`, { metodo: 'PATCH', corpo: { versao, pausar } }),
  recorrencias: (ativas = true) => pedir<Recorrencia[]>('financeiro/recorrencias', { query: { ativas } }),
  criarRecorrencia: (r: RecorrenciaEntrada) => pedir<Recorrencia>('financeiro/recorrencias', { metodo: 'POST', corpo: r }),
  /** 0065: desfaz uma mudança de valor programada. */
  cancelarValorProgramado: (recorrenciaId: string, programadoId: string) =>
    pedir<Recorrencia>(`financeiro/recorrencias/${recorrenciaId}/valores-programados/${programadoId}`, { metodo: 'DELETE' }),
  alterarRecorrencia: (id: string, r: { versao: number; aplicar_a_partir_de?: string; encerrar_em?: string; valor_previsto?: string; descricao?: string; dia_vencimento?: number; valor_variavel?: boolean; itens?: ItemDetalhe[] | null; vencimento_dia_util?: boolean; vencimento_mes_seguinte?: boolean; categoria?: string; observacoes?: string }) =>
    pedir<Recorrencia>(`financeiro/recorrencias/${id}`, { metodo: 'PATCH', corpo: r }),
  /** O que a exclusão cancela e o que preserva (não muda nada). */
  previaExclusaoRecorrencia: (id: string) => pedir<PreviaExclusaoRecorrencia>(`financeiro/recorrencias/${id}/exclusao`),
  /** Para de gerar e cancela as geradas sem pagamento (as vencidas só com `incluir_vencidas`). */
  excluirRecorrencia: (id: string, versao: number, incluir_vencidas: boolean) =>
    pedir<ExclusaoRecorrencia>(`financeiro/recorrencias/${id}/excluir`, { metodo: 'POST', corpo: { versao, incluir_vencidas } }),
  taxas: () => pedir<TaxaPagamento[]>('financeiro/taxas-pagamento'),
  registrarTaxa: (t: TaxaEntrada) => pedir<TaxaEntrada>('financeiro/taxas-pagamento', { metodo: 'POST', corpo: t }),
  // Relatórios
  /** `canal`: filtra só o consolidado (Presencial/Delivery); o detalhe do PDV vem sempre. */
  vendas: (de: string, ate: string, agrupar: AgrupamentoVendas, canal: CanalFaturamento = 'todos') =>
    pedir<RelatorioVendas>('financeiro/relatorios/vendas', { query: canal === 'todos' ? { de, ate, agrupar } : { de, ate, agrupar, canal } }),
  /** Comandas da Eyemobile ainda sem venda (ao vivo, só leitura). Não entram no faturamento. */
  comandasAbertas: () => pedir<ComandasAbertas>('financeiro/relatorios/comandas-abertas'),
  /** 0089: de quem é o NÚMERO daqui em diante (equipe/sócios ou cliente). Não fecha nem altera a comanda. */
  marcarComanda: (numero: string, interna: boolean, pessoa: { pessoa_tipo?: 'funcionario' | 'socio'; funcionario_id?: string; descricao?: string } = {}) => pedir<void>(`financeiro/relatorios/comandas-abertas/${encodeURIComponent(numero)}`, { metodo: 'PUT', corpo: { interna, ...pessoa } }),
  evolucao: (meses = 12) => pedir<MesEvolucao[]>('financeiro/relatorios/evolucao', { query: { meses } }),
  resultado: (mes: string) => pedir<ResultadoMes>('financeiro/relatorios/resultado', { query: { mes } }),
  // base 'pagamentos': só o efetivamente pago no período (data real do pagamento); sem base: competência.
  porCategoria: (de: string, ate: string, base?: 'pagamentos') => pedir<DespesasPorCategoria>('financeiro/relatorios/despesas-por-categoria', { query: { de, ate, base } }),
  /** Visão Geral num regime (competência é o padrão): tudo do backend (financeiro/regimes.py), nada calculado aqui. */
  painel: (q: { de: string; ate: string; regime: Regime; agrupar?: AgrupamentoVendas; anterior_de?: string; anterior_ate?: string }) =>
    pedir<PainelFinanceiro>('financeiro/relatorios/painel', { query: q }),
  fechamento: (mes: string) => pedir<Fechamento>(`financeiro/fechamento/${mes}`),
  // Banco e conciliação
  contasBancarias: () => pedir<ContaBancaria[]>('financeiro/contas-bancarias'),
  criarContaBancaria: (c: { instituicao: string; apelido: string; codigo_banco?: string; agencia?: string; conta?: string; escopo?: ContaBancaria['escopo'] }) =>
    pedir<ContaBancaria>('financeiro/contas-bancarias', { metodo: 'POST', corpo: c }),
  importarExtrato: (arquivo: File, conta_id: string) => {
    const f = new FormData();
    f.set('arquivo', arquivo);
    f.set('conta_id', conta_id);
    return pedir<Importacao>('financeiro/extratos', { metodo: 'POST', formulario: f });
  },
  extratos: () => pedir<Pagina<Importacao>>('financeiro/extratos', { query: { limite: 20 } }),
  extrato: (id: string) => pedir<Importacao>(`financeiro/extratos/${id}`),
  mapear: (id: string, mapeamento: MapeamentoCsv, salvar_como?: string) => pedir<Importacao>(`financeiro/extratos/${id}/mapeamento`, { metodo: 'POST', corpo: { mapeamento, salvar_como: salvar_como || null } }),
  cobertura: (id: string, de: string, ate: string) => pedir<Importacao>(`financeiro/extratos/${id}/cobertura`, { metodo: 'POST', corpo: { de, ate } }),
  // Banco: tudo com financeiro.conciliar; reabrir o mês conciliado exige financeiro.configurar (só Proprietário).
  movimentos: (q: FiltroMovimentos): Promise<Pagina<MovimentoBancario>> =>
    pedir<Pagina<MovimentoBancario>>('financeiro/conciliacao/movimentos', { query: { limite: 100, ...q } }),
  /** O extrato inteiro do filtro (200 por vez, até 2.000). */
  movimentosTodos: async (q: FiltroMovimentos): Promise<Pagina<MovimentoBancario>> => {
    const r = await financeiro.movimentos({ ...q, limite: 200 });
    const itens = [...r.itens];
    for (let desl = 200; itens.length >= desl && desl < Math.min(r.total, 2000); desl += 200) {
      const mais = (await financeiro.movimentos({ ...q, limite: 200, deslocamento: desl })).itens;
      if (!mais.length) break;
      itens.push(...mais);
    }
    const vistos = new Set<string>();
    return { ...r, itens: itens.filter((m) => !vistos.has(m.id) && vistos.add(m.id)) };
  },
  movimento: (id: string) => pedir<MovimentoDetalhe>(`financeiro/conciliacao/movimentos/${id}`),
  acaoMovimento: (id: string, a: Record<string, unknown> & { versao: number; acao: string }) =>
    pedir<MovimentoDetalhe & { conciliacao_id: string }>(`financeiro/conciliacao/movimentos/${id}/acoes`, { metodo: 'POST', corpo: a }),
  identidade: (id: string, versao: number, decisao: 'distinto' | 'duplicado') => pedir<MovimentoDetalhe>(`financeiro/conciliacao/movimentos/${id}/identidade`, { metodo: 'POST', corpo: { versao, decisao } }),
  conciliacaoMes: (mes: string) => pedir<ConciliacaoMes>(`financeiro/conciliacao/meses/${mes}`),
  conciliarMes: (mes: string, contaId: string) => pedir<EstadoContaMes & { estado_calculado?: string; marcado?: unknown }>(`financeiro/conciliacao/meses/${mes}/contas/${contaId}/conciliar`, { metodo: 'POST' }),
  reabrirMes: (mes: string, contaId: string, motivo: string) => pedir<EstadoContaMes & { estado_calculado?: string; marcado?: unknown }>(`financeiro/conciliacao/meses/${mes}/contas/${contaId}/reabrir`, { metodo: 'POST', corpo: { motivo } }),
  desfazerVinculo: (conciliacaoId: string, motivo: string) => pedir<MovimentoDetalhe>(`financeiro/conciliacao/vinculos/${conciliacaoId}/desfazer`, { metodo: 'POST', corpo: { motivo } }),
  repasses: (de: string, ate: string) => pedir<Repasses>('financeiro/conciliacao/repasses', { query: { de, ate } }),
  /** 21/12: o que o banco pede de uma pessoa (saídas e pagamentos) e as possíveis duplicidades, num pedido só. */
  pendenciasBanco: () => pedir<PendenciasBanco>('financeiro/pendencias/banco'),
  estadoContasBancarias: () => pedir<EstadoContasBancarias>('financeiro/contas-bancarias/estado'),
  /** O que o extrato diz de cada pagamento da despesa, por id do pagamento. */
  extratoDaDespesa: (id: string) => pedir<Record<string, ExtratoPagamento>>(`financeiro/despesas/${id}/extrato`),
  // Apuração mensal (ver e conferir: financeiro.visualizar; fechar e reabrir: financeiro.configurar = Proprietário)
  apuracao: (mes: string) => pedir<Apuracao>(`financeiro/apuracoes/${mes}`),
  conferirApuracao: (mes: string) => pedir<Apuracao>(`financeiro/apuracoes/${mes}/conferir`, { metodo: 'POST' }),
  fecharApuracao: (mes: string, excecao_conciliacao?: string) => pedir<Apuracao>(`financeiro/apuracoes/${mes}/fechar`, { metodo: 'POST', corpo: excecao_conciliacao ? { excecao_conciliacao } : null }),
  reabrirApuracao: (mes: string, motivo: string) => pedir<Apuracao>(`financeiro/apuracoes/${mes}/reabrir`, { metodo: 'POST', corpo: { motivo } }),
  /** Participação (ex.: Roll), só com financeiro.ver_societario. Sem regra aprovada o backend responde 409
   *  `regra_nao_aprovada` com a simulação em `dados`: aqui isso vira `{ tipo: 'simulacao' }` (não é erro da tela). */
  participacao: async (mes: string): Promise<Participacao> => {
    try {
      const r = await pedir<Omit<Extract<Participacao, { tipo: 'oficial' }>, 'tipo'>>(`financeiro/apuracoes/${mes}/participacao`);
      return { ...r, tipo: 'oficial' };
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'regra_nao_aprovada') {
        return { tipo: 'simulacao', mes, simulacao: (e.dados?.simulacao ?? {}) as SimulacaoParticipacao, aviso: e.message };
      }
      throw e;
    }
  },
  // Documentos (URL assinada de 5 min)
  enviarArquivo: (arquivo: File, tipo: 'comprovante' | 'nota' | 'documento') => {
    const f = new FormData();
    f.set('arquivo', arquivo);
    f.set('tipo', tipo);
    return pedir<{ id: string; mime: string; ja_existia: boolean }>('arquivos', { metodo: 'POST', formulario: f });
  },
  urlArquivo: (id: string) => pedir<{ url: string; expira_em: string; mime: string }>(`arquivos/${id}/url`),
  // --- 0029: quem pagou, Pendências e acertos (api_pagadores.py; contrato §13) ---
  /** Para escolher o pagador (financeiro.lancar): apelido, lado, finais da conta; `padrao_id` = a empresarial do Âmbar. */
  contasPagadoras: async () => {
    const r = await pedir<{ itens: ContaPagadora[]; padrao_id: string | null }>('financeiro/contas-pagadoras');
    return { itens: lista<ContaPagadora>(r?.itens), padrao_id: r?.padrao_id ?? null };
  },
  /** Cadastro (financeiro.configurar): titular e documento mascarados, inclusive inativas. */
  cadastroContasPagadoras: async () => lista<ContaPagadoraCadastro>((await pedir<{ itens: ContaPagadoraCadastro[] }>('financeiro/contas-pagadoras/cadastro'))?.itens),
  criarContaPagadora: (c: ContaPagadoraEntrada) => pedir<ContaPagadoraCadastro>('financeiro/contas-pagadoras', { metodo: 'POST', corpo: c }),
  alterarContaPagadora: (id: string, c: Partial<ContaPagadoraEntrada> & { versao: number; status?: 'ativa' | 'inativa' }) =>
    pedir<ContaPagadoraCadastro>(`financeiro/contas-pagadoras/${id}`, { metodo: 'PATCH', corpo: c }),
  /** Uma lista: despesas sem categoria, sem pagador e/ou sem competência. Busca todas as páginas
   *  (200 por vez, até 2.000): antes, o que passava de 200 ficava escondido. */
  pendencias: async (): Promise<ListaPendencias> => {
    const r = await pedir<Partial<ListaPendencias>>('financeiro/pendencias', { query: { limite: 200 } });
    const brutos = lista<Pendencia>(r?.itens);
    const total = typeof r?.total === 'number' ? r.total : brutos.length;
    for (let desl = 200; brutos.length >= desl && desl < Math.min(total, 2000); desl += 200) {
      const mais = lista<Pendencia>((await pedir<Partial<ListaPendencias>>('financeiro/pendencias', { query: { limite: 200, deslocamento: desl } }))?.itens);
      if (!mais.length) break;
      brutos.push(...mais);
    }
    const vistos = new Set<string>();
    const itens = brutos.filter((i) => !vistos.has(i.despesa_id) && vistos.add(i.despesa_id)).map((i) => ({ ...i, falta: lista<Pendencia['falta'][number]>(i.falta) }));
    return {
      total: typeof r?.total === 'number' ? r.total : itens.length,
      itens,
      alertas: { documentos: r?.alertas?.documentos ?? 0, despesas_em_conferencia: r?.alertas?.despesas_em_conferencia ?? 0 },
    };
  },
  /** Corrige a MESMA despesa. 409 conflito_versao quando outra pessoa mudou antes. */
  resolverPendencia: (despesaId: string, c: { versao: number; categoria?: string | null; conta_id?: string | null; responsavel?: ResponsavelNovo | null; competencia?: string | null }) =>
    pedir<{ resolvida: boolean; item: Pendencia | null }>(`financeiro/pendencias/${despesaId}`, { metodo: 'POST', corpo: c }),
  pagador: (pagamentoId: string) => pedir<PagadorPagamento>(`financeiro/pagamentos/${pagamentoId}/pagador`),
  /** Trocar um pagador já definido (inclusive a empresa do histórico): só financeiro.configurar, com motivo
   *  (409 pagador_ja_definido para os outros; 422 motivo_obrigatorio; 409 pagador_travado com conciliação/apuração). */
  definirPagador: (pagamentoId: string, conta_id: string, versao?: number | null, motivo?: string | null) =>
    pedir<PagadorPagamento>(`financeiro/pagamentos/${pagamentoId}/pagador`, { metodo: 'PUT', corpo: { conta_id, versao: versao ?? null, motivo: motivo || null } }),
  /** FIN-14: trocas de pagador deste pagamento (anterior, novo, motivo, quem, quando). */
  historicoPagador: (pagamentoId: string) =>
    pedir<{ itens: TrocaPagador[] }>(`financeiro/pagamentos/${pagamentoId}/pagador/historico`),
  /** FIN-14: desfaz a última troca (só o Proprietário), com motivo. */
  reverterPagador: (pagamentoId: string, versao: number, motivo: string) =>
    pedir<PagadorPagamento>(`financeiro/pagamentos/${pagamentoId}/pagador/reverter`, { metodo: 'POST', corpo: { versao, motivo } }),
  definirTratamento: (pagamentoId: string, t: { versao: number; tratamento: Exclude<Tratamento, 'nao_se_aplica'>; valor_reembolso?: string | null }) =>
    pedir<PagadorPagamento>(`financeiro/pagamentos/${pagamentoId}/tratamento`, { metodo: 'PUT', corpo: t }),
  definirResponsavel: (despesaId: string, versao: number, responsavel: Responsavel) =>
    pedir<{ despesa_id: string; responsavel: Responsavel; versao: number }>(`financeiro/despesas/${despesaId}/responsavel`, { metodo: 'PUT', corpo: { versao, responsavel } }),
  acertos: () => pedir<Acertos>('financeiro/acertos'),
  /** 0032: quanto o Conjunto (Master) ainda repassa ao Âmbar e à Roll, com o cálculo. */
  /** Âmbar e Roll a receber um do outro: todos os pagamentos vivos, pela data do pagamento (17/11; só leitura). */
  ressarcimentos: (q: { de?: string; ate?: string } = {}) => pedir<Ressarcimentos>('financeiro/repasses/historicos', { query: q }),
  // 0039: agrupamentos (só organizam despesas existentes; nenhum valor novo).
  agrupamentos: (busca?: string) => pedir<{ itens: AgrupamentoResumo[]; total: number }>('financeiro/agrupamentos', { query: { busca } }),
  agrupamento: (id: string) => pedir<Agrupamento>(`financeiro/agrupamentos/${id}`),
  criarAgrupamento: (a: { titulo: string; observacao?: string | null; despesas: string[] }) =>
    pedir<Agrupamento>('financeiro/agrupamentos', { metodo: 'POST', corpo: a }),
  alterarAgrupamento: (id: string, a: { versao: number; titulo?: string; observacao?: string | null }) =>
    pedir<Agrupamento>(`financeiro/agrupamentos/${id}`, { metodo: 'PATCH', corpo: a }),
  vincularAgrupamento: (id: string, despesas: string[]) =>
    pedir<Agrupamento>(`financeiro/agrupamentos/${id}/despesas`, { metodo: 'POST', corpo: { despesas } }),
  desvincularAgrupamento: (id: string, despesaId: string) =>
    pedir<Agrupamento>(`financeiro/agrupamentos/${id}/despesas/${despesaId}`, { metodo: 'DELETE' }),
  excluirAgrupamento: (id: string) => pedir<void>(`financeiro/agrupamentos/${id}`, { metodo: 'DELETE' }),
  repassesConjunto: () => pedir<RepassesConjunto>('financeiro/repasses'),
  registrarRepasse: (m: { sentido: 'conjunto_para_ambar' | 'conjunto_para_roll' | 'ajuste_ambar' | 'ajuste_roll'; valor: string; data: string; descricao: string }) =>
    pedir<MovimentoAcerto>('financeiro/repasses/movimentos', { metodo: 'POST', corpo: m }),
  alterarRegrasRepasse: (versao: number, regras: { operacao_vendas_pdv?: 'ambar' | 'roll' | null; rateio_conjunto_ambar?: string | null }) =>
    pedir<ConfiguracaoFinanceira>('financeiro/configuracao', { metodo: 'PUT', corpo: { versao, ...regras } }),
  /** 0031: responsável padrão das despesas novas (ler: financeiro.lancar; mudar: financeiro.configurar). */
  configuracao: () => pedir<ConfiguracaoFinanceira>('financeiro/configuracao'),
  alterarConfiguracao: (versao: number, responsavel_padrao: ResponsavelNovo) =>
    pedir<ConfiguracaoFinanceira>('financeiro/configuracao', { metodo: 'PUT', corpo: { versao, responsavel_padrao } }),
  registrarAcerto: (m: { sentido: MovimentoAcerto['sentido']; valor: string; data: string; descricao: string; conta_id?: string | null }) =>
    pedir<MovimentoAcerto>('financeiro/acertos/movimentos', { metodo: 'POST', corpo: m }),
  // --- 0053: dinheiro entre empresas e sócios (api_entre_empresas.py) ---
  /** Repasses entre ÂMBAR, ROLL e ÂMBARXROLL: bruto, pago e líquido (financeiro.ver_societario). */
  saldosEntreEmpresas: (q: { de?: string; ate?: string } = {}) => pedir<SaldosEntreEmpresas>('financeiro/entre-empresas/saldos', { query: q }),
  registrarLancamentoRepasse: (l: LancamentoRepasseEntrada) => pedir<LancamentoRepasse>('financeiro/entre-empresas/lancamentos', { metodo: 'POST', corpo: l }),
  cancelarLancamentoRepasse: (id: string, motivo: string) => pedir<LancamentoRepasse>(`financeiro/entre-empresas/lancamentos/${id}/cancelar`, { metodo: 'POST', corpo: { motivo } }),
  aportes: (q: { de?: string; ate?: string } = {}) => pedir<ListaAportes>('financeiro/aportes', { query: q }),
  criarAporte: (a: AporteEntrada) => pedir<Aporte>('financeiro/aportes', { metodo: 'POST', corpo: a }),
  editarAporte: (id: string, a: AporteEntrada) => pedir<Aporte>(`financeiro/aportes/${id}/editar`, { metodo: 'POST', corpo: a }),
  cancelarAporte: (id: string, motivo: string) => pedir<Aporte>(`financeiro/aportes/${id}/cancelar`, { metodo: 'POST', corpo: { motivo } }),
  registrarDevolucao: (aporteId: string, d: { valor: string; data: string; descricao?: string | null; conta_origem_id?: string | null; conta_destino_id?: string | null; arquivo_id?: string | null }) =>
    pedir<Aporte>(`financeiro/aportes/${aporteId}/devolucoes`, { metodo: 'POST', corpo: d }),
  cancelarDevolucao: (id: string, motivo: string) => pedir<Aporte>(`financeiro/aportes/devolucoes/${id}/cancelar`, { metodo: 'POST', corpo: { motivo } }),
  criarTransferencia: (t: { data: string; valor: string; conta_origem_id: string; conta_destino_id: string; descricao: string; referencia?: string | null; arquivo_id?: string | null }) =>
    pedir<{ id: string }>('financeiro/transferencias', { metodo: 'POST', corpo: t }),
  cancelarTransferencia: (id: string, motivo: string) => pedir<{ id: string }>(`financeiro/transferencias/${id}/cancelar`, { metodo: 'POST', corpo: { motivo } }),
  /** Todo dinheiro que se moveu (despesa paga, aporte, devolução, repasse, reembolso, transferência) e o desembolso. */
  fluxo: (q: { de?: string; ate?: string } = {}) => pedir<FluxoFinanceiro>('financeiro/fluxo', { query: q }),
  aReceber: () => pedir<ValoresAReceber>('financeiro/a-receber'),
  revisaoRepasses: () => pedir<RevisaoRepasses>('financeiro/revisao-repasses'),
  produtosRapidex: (de: string, ate: string) => pedir<ProdutosRapidex>('financeiro/relatorios/produtos-rapidex', { query: { de, ate } }),
  /** 0056: liga (ou desfaz, com null) o produto do Rapidex ao produto interno. */
  vincularProdutoRapidex: (chave: string, nome: string, eye_product_id: string | null) =>
    pedir<{ chave: string; produto_interno: ProdutosRapidex['produtos'][number]['produto_interno'] }>('financeiro/relatorios/produtos-rapidex/vinculo', { metodo: 'PUT', corpo: { chave, nome, eye_product_id } }),
  alterarRapidex: (versao: number, r: { rapidex_titular?: EmpresaPagadora | null; rapidex_conta_id?: string | null }) =>
    pedir<ConfiguracaoFinanceira>('financeiro/configuracao', { metodo: 'PUT', corpo: { versao, ...r } }),
  // --- 0093: planejamento e caixa físico (api_planejamento.py) ---
  previsao: (dias: number, saldo: string | null) => pedir<PrevisaoCaixa>('financeiro/previsao', { query: { dias: String(dias), saldo: saldo ?? undefined } }),
  centralPagamentos: (dias: number) => pedir<CentralPagamentos>('financeiro/central-pagamentos', { query: { dias: String(dias) } }),
  /** 0096: Stone e Mercado Pago contra as vendas (30 dias). O envio só confere, não lança nada. */
  cartoes: () => pedir<ConferenciaCartoes>('financeiro/cartoes'),
  enviarCartoes: (arquivo: File) => {
    const f = new FormData();
    f.set('arquivo', arquivo);
    return pedir<{ ja_existia: boolean }>('financeiro/cartoes/arquivos', { metodo: 'POST', formulario: f });
  },
  caixaFisico: () => pedir<CaixaFisico>('financeiro/caixa-fisico'),
  contarCaixa: (c: { dia: string; momento: 'abertura' | 'fechamento'; valor_contado: string; responsavel: string; observacao: string | null; cedulas?: Record<string, number> }) =>
    pedir<{ id: string; diferenca: string | null }>('financeiro/caixa-fisico/contagens', { metodo: 'POST', corpo: c }),
  moverCaixa: (m: { dia: string; tipo: string; valor: string; descricao: string; responsavel: string; chave: string }) =>
    pedir<{ id: string; aviso?: string }>('financeiro/caixa-fisico/movimentos', { metodo: 'POST', corpo: m }),
  historicoCaixa: (de: string, ate: string) => pedir<HistoricoCaixa>('financeiro/caixa-fisico/historico', { query: { de, ate } }),
  cancelarCaixa: (tipo: 'contagem' | 'movimento', id: string, motivo: string) => pedir<unknown>(`financeiro/caixa-fisico/${tipo}/${id}/cancelar`, { metodo: 'POST', corpo: { motivo } }),
  cancelarAcerto: (id: string, motivo: string) => pedir<MovimentoAcerto>(`financeiro/acertos/movimentos/${id}/cancelar`, { metodo: 'POST', corpo: { motivo } }),
};

/** Contagens e movimentos do período, com os cancelados (quem e por quê). */
export interface HistoricoCaixa {
  contagens: { id: string; dia: string; momento: string; valor_contado: string; valor_esperado: string | null; diferenca: string | null; responsavel: string; registrado_por_nome?: string | null; cancelada_em: string | null; cancelada_por_nome: string | null; cancelada_motivo: string | null }[];
  movimentos: { id: string; dia: string; tipo_nome: string; valor: string; descricao: string; registrado_por_nome?: string | null; cancelado_em: string | null; cancelado_por_nome: string | null; cancelado_motivo: string | null }[];
}
