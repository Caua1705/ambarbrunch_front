// Financeiro — CONTRATO-PAINEL-FINANCEIRO-ESTOQUE.md (§2, §5, §8, §9, §11), formatos conferidos no código do backend.
// Ainda NÃO publicado em produção (banco na 0004; o Financeiro chega com a 0010+).
import type { Data, Dec, Instante, Uuid } from './comum';

export type NivelQualidade = 'completo' | 'parcial' | 'estimado' | 'indisponivel';
export interface Qualidade {
  nivel: NivelQualidade;
  motivos: { nivel: string; codigo: string; texto: string }[];
}

export type ContasResumo = Record<'vencidas' | 'hoje' | 'proximas', { qtd: number; valor: Dec }>;

export type EstadoConciliacao = 'sem_contas' | 'nao_conferido' | 'parcial' | 'aguardando_revisao' | 'integral_informado' | 'conciliado' | 'reaberto';

export interface AvisoConciliacao {
  mes: Data;
  estado: EstadoConciliacao;
  contas_pendentes: string[];
  texto: string;
  rota: string;
}

export interface Sincronizacao {
  ultimo_sucesso_em: Instante | null;
  falhas_seguidas: number;
  atrasada: boolean;
}

export interface ResumoFinanceiro {
  hoje: { dia: Data; receita: Dec | null; vendas: number; ticket_medio: Dec | null };
  mes: {
    inicio: Data;
    receita: Dec | null;
    receita_mes_anterior_ate_o_mesmo_dia: Dec | null;
    despesas_confirmadas: Dec;
    pago: Dec;
    a_pagar: Dec;
    resultado_parcial: Dec | null;
    cmv_fonte?: 'por_inventario' | 'teorico' | 'indisponivel';
    qualidade: Qualidade;
  };
  contas: ContasResumo;
  revisao: { despesas: number; documentos: number };
  /** 0029: contagem da aba Pendências (sem categoria e/ou sem pagador) e o que segue bloqueado em outro fluxo. */
  pendencias?: { total: number; documentos: number; despesas_em_conferencia: number };
  sincronizacao: Sincronizacao | { configurada: false };
  conciliacao_mes_anterior: AvisoConciliacao | null;
  /** Unidade em uso (`identificacao` do backend). `teste`: unidade de ensaio. */
  unidade?: { codigo: string; nome: string; teste: boolean };
}

export type TipoLancamento = 'venda_dia' | 'despesa' | 'pagamento' | 'outra_receita';
export interface Lancamento {
  tipo: TipoLancamento;
  id: string;
  /** 0033: pode vir null (lançamento sem data); dataCurta mostra "—". */
  data: Data;
  descricao: string;
  /** 0030: lado da conta pagadora (ambar, roll, conjunta = Conjunto). */
  pagador_lado?: 'ambar' | 'roll' | 'conjunta' | null;
  /** Sempre positivo; o sentido está em `sinal`. */
  valor: Dec;
  sinal: 1 | -1;
  categoria: string | null;
  /** painel · julia · compra · recorrencia · extrato · eyemobile */
  origem: string;
  fornecedor_id: Uuid | null;
  fornecedor: string | null;
  /** em_revisao · confirmada · cancelada · confirmado · estornado */
  status: string;
  tem_comprovante: boolean;
  compra_id: Uuid | null;
  despesa_id: Uuid | null;
  /** 0029: conta que pagou (despesa: a do 1º pagamento; pagamento: a dele). null = não identificado. */
  pagador_conta_id?: Uuid | null;
  /** apelido da conta pagadora */
  pagador?: string | null;
  /**
   * Varia com o tipo (consultas.py): venda_dia {vendas, taxa_servico, total_vendido, descontos, recebido_pdv};
   * despesa {motivos_revisao, valor_a_confirmar, versao}; pagamento {forma, parcela_id, parcela, conciliacao};
   * outra_receita {recebido_em, forma_recebimento, origem, observacao, versao, operacional, competencia, recebido, saldo,
   * recebimentos, ultimo_recebimento_em}. 0055: venda_dia vem por fonte (origem eyemobile = "Vendas PDV", rapidex =
   * "Vendas Rapidex"); valor = FATURAMENTO da regra única (com taxa); receita_liquida fica no detalhe.
   */
  detalhes: Record<string, unknown> & {
    vendas?: number;
    taxa_servico?: Dec | null;
    forma?: string;
    parcela_id?: Uuid;
    parcela?: number;
    conciliacao?: string;
    /** Pagamento confirmado: o que o extrato diz dele (21/12). */
    extrato?: ExtratoPagamento;
    recebido_em?: Data | null;
    forma_recebimento?: string | null;
    origem?: string | null;
    observacao?: string | null;
    versao?: number;
    /** Outra receita: false = empréstimo, aporte, transferência… (fora do faturamento). */
    operacional?: boolean;
  };
}

export interface ListaLancamentos {
  total: number;
  itens: Lancamento[];
  /** `outras_receitas`: só as operacionais. `entradas_fora_da_receita` (empréstimo, aporte…) e `receitas_a_receber` vêm à parte. */
  totais: { quantidade?: number; valor?: Dec; receita_pdv: Dec; outras_receitas: Dec; despesas_confirmadas: Dec; despesas_em_revisao: Dec; pagamentos: Dec; entradas_fora_da_receita?: Dec; receitas_a_receber?: Dec;
    /** 0055: faturamento do Rapidex no período e quantas receitas têm saldo a receber. */
    receita_rapidex?: Dec; quantidade_a_receber?: number;
    /** 17/11: pago por conta PESSOAL de sócio (não saiu da conta da empresa) e sem pagador identificado. */
    pagamentos_conta_pessoal?: Dec; pagamentos_sem_pagador?: Dec };
}

/** 0056: `cancelada` só com `incluir_canceladas` (fica no histórico, não soma). */
export type SituacaoConta = 'paga' | 'vencida' | 'vence_hoje' | 'parcial' | 'a_vencer' | 'cancelada';
export interface ContaPagar {
  /** 0031: avulsa, recorrente (conta fixa) ou parcelada. */
  tipo_conta?: 'avulsa' | 'recorrente' | 'parcelada';
  parcelas_total?: number;
  parcela_id: Uuid;
  despesa_id: Uuid;
  unidade_negocio_id: number;
  descricao: string;
  categoria: string;
  grupo: string;
  fornecedor_id: Uuid | null;
  fornecedor: string | null;
  numero: number;
  vencimento: Data;
  valor: Dec;
  valor_pago: Dec;
  saldo: Dec;
  situacao: 'aberta' | 'paga';
  status_despesa: 'em_revisao' | 'confirmada';
  /** Conta fixa de valor variável (energia, vale-transporte): o valor do mês ainda não foi confirmado. */
  valor_a_confirmar: boolean;
  recorrencia_id: Uuid | null;
  compra_id: Uuid | null;
  situacao_painel: SituacaoConta;
  /** 0038: conciliação ativa (pagamento já registrado ligado a esta conta), se houver. */
  conciliacao_id?: Uuid | null;
}
export interface ListaContas {
  total: number;
  itens: ContaPagar[];
  /** 0056: `quantidade` = contas no período (sem as canceladas; parcial conta uma vez). */
  totais: { saldo: Dec; valor: Dec; valor_pago?: Dec; quantidade?: number; canceladas?: number; vencidas?: number };
}

export type FormaPagamento = 'pix' | 'boleto' | 'cartao' | 'dinheiro' | 'transferencia' | 'debito_automatico' | 'outro';

export interface PagamentoSaida {
  id: Uuid;
  /** O que saiu (extrato/comprovante). Com juros: inclui `encargos`. */
  valor: Dec;
  /** 0042: juros/multa/encargos dentro de `valor`; só `valor − encargos` quitou a conta. Backend antigo: ausente. */
  encargos?: Dec;
  pago_em: Data;
  forma: FormaPagamento;
  identificador_transacao: string | null;
  arquivo_id: Uuid | null;
  origem: string;
  conciliacao: 'manual' | 'automatica';
  registrado_por: string | null;
  criado_em: Instante;
  estornado_em: Instante | null;
  estorno_motivo: string | null;
  /** 0050: item do detalhamento (pessoa) pago; null/ausente = pagamento agrupado. */
  item_id?: Uuid | null;
}

/** POST /despesas/{id}/parcelar (17/11): `pago_em` preenchido = a parcela já foi paga nessa data. */
export interface ParcelamentoEntrada {
  versao: number;
  motivo: string;
  parcelas: { vencimento: Data; valor: Dec; pago_em: Data | null }[];
  conta_pagadora_id?: Uuid | null;
}

export interface ParcelaSaida {
  id: Uuid;
  numero: number;
  vencimento: Data;
  valor: Dec;
  valor_pago: Dec;
  saldo: Dec;
  situacao: 'aberta' | 'paga' | 'cancelada';
  pagamentos: PagamentoSaida[];
}

/** 0079: para quê a despesa de uma pessoa da equipe foi paga (complementa a categoria). */
export type FinalidadePessoal = 'salario' | 'adiantamento' | 'passagem' | 'extra' | 'comissao' | 'ajuste' | 'alimentacao' | 'outros';

/** 0079: adiantamentos de uma pessoa na competência da folha. */
export interface AdiantamentosDaPessoa {
  item_id: Uuid;
  item: string;
  funcionario_id: Uuid;
  funcionario: string | null;
  total_item: Dec;
  adiantamentos: { id: Uuid; descricao: string; valor: Dec; competencia: Data; pago: boolean; situacao: 'a_descontar' | 'descontado_nesta' | 'descontado_em_outra' | 'nao_pago' }[];
}

/** 0097: valor definitivo confirmado para uma conta paga por valor diferente do previsto. */
export type TipoQuitacao = 'previsao_incorreta' | 'desconto' | 'abatimento' | 'credito' | 'pagamento_excedente';
export interface QuitacaoDefinitiva {
  id: Uuid; parcela_id: Uuid; tipo: TipoQuitacao; tipo_rotulo: string; motivo: string; valor_antes: Dec; valor_definitivo: Dec; valor_pago: Dec; diferenca: Dec;
  itens: { item_id: Uuid; descricao: string; antes: Dec; depois: Dec }[];
  status: 'ativa' | 'revertida'; criado_por: string; criado_em: Instante; revertida_por: string | null; revertida_em: Instante | null; revertida_motivo: string | null;
}
export interface PreviaQuitacao {
  parcela_id: Uuid; despesa_id: Uuid; descricao: string; versao: number; recorrente: boolean; bloqueio: string | null;
  valor_previsto: Dec | null; valor_atual: Dec; valor_pago: Dec; saldo: Dec; diferenca: Dec; situacao: string;
  tipos_a_menos: { codigo: TipoQuitacao; rotulo: string }[]; tipos_a_mais: { codigo: TipoQuitacao; rotulo: string }[];
  itens: { id: Uuid; descricao: string; previsto: Dec; pago_identificado: Dec; sugerido: Dec | null }[]; divisao_sugerida: boolean;
  creditos_abertos: { id: Uuid; descricao: string; disponivel: Dec }[];
  /** Passagem paga a mais em semana anterior e ainda não descontada. Backend antigo não manda. */
  pagos_a_mais?: { item_id: Uuid; nome: string; semana: Data; valor: Dec }[];
}
export interface DespesaSaida {
  /** 0097. Backend antigo não manda: a tela não oferece a ação. */
  quitacoes?: QuitacaoDefinitiva[];
  /** 0079: funcionário ligado (backend antigo não manda). */
  funcionario_id?: Uuid | null;
  funcionario_nome?: string | null;
  finalidade_pessoal?: FinalidadePessoal | null;
  /** 0034: detalhamento (composição do valor). */
  itens?: ItemDetalhe[];
  /** 0043: observações livres (separadas da descrição). Backend antigo não manda. */
  observacoes?: string | null;
  id: Uuid;
  unidade_negocio_id: number;
  descricao: string;
  valor: Dec;
  /** 0033: pode vir null (lançamento sem data); dataCurta mostra "—". */
  competencia: Data;
  categoria_codigo: string;
  grupo: string;
  fornecedor: { id: Uuid; nome: string; documento: string | null } | null;
  origem: string;
  status: 'em_revisao' | 'confirmada' | 'cancelada';
  motivos_revisao: string[];
  valor_a_confirmar: boolean;
  compra_id: Uuid | null;
  recorrencia_id: Uuid | null;
  arquivo_id: Uuid | null;
  versao: number;
  /** 0029: quem deveria pagar (Âmbar, Roll ou 50/50). Backend antigo não manda. */
  responsavel?: Responsavel;
  criado_por: string | null;
  criado_em: Instante;
  confirmado_em: Instante | null;
  cancelado_em: Instante | null;
  cancelado_motivo: string | null;
  parcelas: ParcelaSaida[];
  rateio: { categoria: string; valor: Dec }[];
  historico?: { em: Instante; acao: string; ator: string | null; ator_tipo: string; dados: unknown }[];
  /** 0060: ressarcimentos de quem dividiu a despesa (só no GET da despesa). Backend antigo não manda. */
  ressarcimentos?: RessarcimentosDespesa;
  /** 0039: o agrupamento em que a despesa está (só organização). */
  agrupamento?: { id: Uuid; titulo: string; quantidade: number; total: Dec } | null;
  /** 0049: o que a recorrência previu para a competência (null: lançada com o valor real). Backend antigo não manda. */
  valor_previsto?: Dec | null;
  /** 0049: o valor, quando já é o real (confirmado, quitado ou lançado à mão); null = ainda previsto. */
  valor_confirmado?: Dec | null;
  /** 0049: o que já abateu as parcelas (sem juros/encargos) e o que falta. */
  valor_pago?: Dec;
  saldo?: Dec;
  valor_confirmado_em?: Instante | null;
  valor_confirmado_por?: string | null;
}

/** 0034: item do detalhamento (total = base + acréscimos − descontos). */
/** 0050: situação de quem recebeu. `agrupado` = há pagamento agrupado parcial (sem divisão: saldo da pessoa
 *  indeterminado); `pago_agrupado` = quitado pelo pagamento agrupado do restante. */
export type SituacaoItem = 'pendente' | 'parcial' | 'pago' | 'pago_agrupado' | 'agrupado';
export interface ItemDetalhe {
  /** 0050: id do item (leitura; na edição volta para o item ser atualizado no lugar). Sem id = item novo. */
  id?: Uuid;
  descricao: string;
  valor_base: Dec;
  observacao?: string | null;
  acrescimos?: { descricao: string; valor: Dec }[];
  descontos?: { descricao: string; valor: Dec }[];
  /** 0056 (só recorrência semanal): desconto fixo na semana com o último domingo do mês (folga). */
  desconto_ultimo_domingo?: Dec | null;
  /** 0066: funcionário do item (folha/passagens). */
  funcionario_id?: Uuid | null;
  /** 0083: categoria do item (rateio da despesa). null = a da despesa. Backend antigo: ausente. */
  categoria_codigo?: string | null;
  /** 0083 (só leitura): finalidade de pessoal e vínculos com a nota e o insumo. */
  finalidade_pessoal?: string | null;
  compra_item_id?: Uuid | null;
  insumo_id?: Uuid | null;
  /** Só na leitura. */
  total?: Dec;
  /** 0050 (só leitura): pago para esta pessoa, o que falta e os pagamentos dela. Backend antigo: ausentes. */
  pago?: Dec;
  saldo?: Dec | null;
  situacao?: SituacaoItem;
  pagamentos?: { id: Uuid; valor: Dec; encargos: Dec; pago_em: Data; forma: FormaPagamento; arquivo_id: Uuid | null; identificador_transacao: string | null }[];
}
/** 0034: edição genérica (PATCH /despesas/{id}). */
export interface DespesaCorrecao {
  versao: number;
  motivo?: string;
  fornecedor_id?: Uuid;
  descricao?: string;
  valor?: Dec;
  competencia?: Data;
  categoria?: string;
  responsavel?: ResponsavelNovo;
  vencimento?: Data;
  itens?: ItemDetalhe[];
  confirmar?: boolean;
  aplicar_proximas?: boolean;
  /** 0043: omitido = não muda; '' apaga. */
  observacoes?: string;
  /** 0049: o valor (o novo, se mudar junto) passa a ser o real desta competência. */
  confirmar_valor?: boolean;
}
export interface DespesaEntrada {
  /** 0079: funcionário a quem a despesa se refere (opcional; coletiva fica sem). */
  funcionario_id?: Uuid | null;
  finalidade_pessoal?: FinalidadePessoal | null;
  /** A6: viu o aviso de despesa parecida e é outro gasto. */
  ciente_duplicidade?: boolean;
  itens?: ItemDetalhe[] | null;
  /** 0043: observações livres (opcional). */
  observacoes?: string | null;
  descricao: string;
  valor: Dec;
  /** 0033: opcional por enquanto. */
  competencia: Data | null;
  categoria: string;
  /** `id`: fornecedor escolhido na busca (vale sozinho; desativado → 409 fornecedor_inativo). Sem ele, documento/nome
   *  resolvem ou criam o fornecedor. */
  fornecedor?: { id?: Uuid | null; documento?: string | null; nome?: string | null } | null;
  arquivo_id?: Uuid | null;
  parcelas?: { vencimento: Data; valor: Dec }[] | null;
  pagamento?: { pago_em: Data; forma: FormaPagamento; identificador_transacao?: string | null; arquivo_id?: Uuid | null; conta_pagadora_id?: Uuid | null } | null;
  /** 24/12: compra paga em mais de uma forma: UMA despesa com vários pagamentos (somam o valor), no lugar de `pagamento`. */
  pagamentos?: { valor: Dec; pago_em: Data; forma: FormaPagamento; identificador_transacao?: string | null; arquivo_id?: Uuid | null; conta_pagadora_id?: Uuid | null }[] | null;
  /** 0031: omitido = o responsável padrão da unidade (Conjunto). */
  responsavel?: ResponsavelNovo | null;
}

export interface PagamentoEntrada {
  pago_em: Data;
  forma: FormaPagamento;
  /** O total que saiu (valor da conta quitado + encargos). */
  valor: Dec;
  /** 0042: parte de `valor` que é juros, multa ou encargos. Sem ela, valor acima do saldo é recusado. */
  encargos?: Dec | null;
  identificador_transacao?: string | null;
  arquivo_id?: Uuid | null;
  /** 0029: conta que pagou (o painel sugere a conta padrão). */
  conta_pagadora_id?: Uuid | null;
  /** 0050: a pessoa (item do detalhamento) paga; sem ela, pagamento agrupado. */
  item_id?: Uuid | null;
}

export type GrupoCategoria = 'compras_estoque' | 'pessoal' | 'ocupacao' | 'operacional' | 'marketing' | 'impostos' | 'financeiro' | 'investimento' | 'retirada' | 'repasse' | 'pendente';
/** Categoria de despesa (§5.7, 0019): dado do banco, por unidade. Os campos depois de `ativo` chegam com a 0019; o
 *  backend antigo manda só os cinco primeiros (por isso opcionais). */
export interface Categoria {
  codigo: string;
  nome: string;
  grupo: GrupoCategoria;
  aliases: string[];
  /** Ativa no cadastro todo. */
  ativo: boolean;
  descricao?: string | null;
  /** Nasce ativa em unidade nova. */
  padrao?: boolean;
  ordem?: number;
  /** "Sem categoria": o estado pendente de classificação, nunca uma categoria de despesa. */
  pendencia?: boolean;
  /** Ativa na unidade do topo (só com ?unidade=). */
  ativa_na_unidade?: boolean | null;
  /** Códigos das unidades onde está ativa. */
  unidades?: string[];
  /** Lançamentos que a usam (categoria em uso não se exclui: desativa-se). */
  em_uso?: number;
}

export interface CategoriaEntrada {
  codigo: string;
  nome: string;
  grupo: Exclude<GrupoCategoria, 'pendente'>;
  descricao?: string | null;
  aliases?: string[];
  padrao?: boolean;
  unidades?: string[];
}

export interface CategoriaAlteracao {
  nome?: string;
  descricao?: string | null;
  aliases?: string[];
  padrao?: boolean;
  ativo?: boolean;
}

export interface ProximaPendente {
  despesa_id: Uuid | null;
  competencia: Data;
  vencimento: Data;
  valor: Dec;
  valor_pago: Dec;
  saldo: Dec;
  gerada: boolean;
  vencida: boolean;
  /** Só na semanal: "14/12 a 20/12". */
  referencia?: string;
}

export interface Recorrencia {
  itens?: ItemDetalhe[];
  /** 0043: observações livres, copiadas para cada competência gerada. */
  observacoes?: string | null;
  vencimento_dia_util?: boolean;
  vencimento_mes_seguinte?: boolean;
  id: Uuid;
  descricao: string;
  categoria_codigo: string;
  fornecedor: { id: Uuid; nome: string; documento?: string | null } | null;
  valor_previsto: Dec;
  valor_variavel: boolean;
  /** 0056: `semanal` = dia_vencimento é o dia da semana (1 = segunda … 7 = domingo). */
  periodicidade?: 'mensal' | 'semanal';
  dia_vencimento: number;
  intervalo_meses: number;
  inicio: Data;
  fim: Data | null;
  antecedencia_dias: number;
  ativo: boolean;
  versao: number;
  proximas: { competencia: Data; vencimento: Data }[];
  /** 14/12/2026: a próxima conta que REALMENTE falta pagar, com o valor dela — a gerada mais antiga com saldo
   * (`gerada`), ou a próxima ainda não gerada, com o valor com que vai nascer. `null` = nada pendente. */
  proxima_pendente?: ProximaPendente | null;
  /** Só na resposta da alteração: competências em aberto já ajustadas/confirmadas que mantiveram valor e itens. */
  preservadas?: { despesa_id: Uuid; competencia: Data; valor: Dec; motivo: string }[];
  /** 0065: mudanças futuras do valor (os meses antes da data mantêm o valor atual). */
  valores_programados?: { id: Uuid; a_partir_de: Data; valor_previsto: Dec }[];
}

/** Conta gerada pela recorrência, na prévia da exclusão (GET /recorrencias/{id}/exclusao). */
export interface ContaDaExclusao {
  despesa_id: Uuid;
  descricao: string;
  competencia: Data;
  vencimento: Data | null;
  valor: Dec;
  valor_pago: Dec;
  status: string;
  motivo?: string | null;
}

/** `remover`: sem pagamento e a vencer (saem). `vencidas`: sem pagamento e já vencidas (saem só se pedido).
 * `preservadas`: com pagamento, agrupadas ou ligadas a compra (ficam). */
export interface PreviaExclusaoRecorrencia {
  recorrencia_id: Uuid;
  descricao: string;
  versao: number;
  remover: ContaDaExclusao[];
  vencidas: ContaDaExclusao[];
  preservadas: ContaDaExclusao[];
}

export interface ExclusaoRecorrencia { canceladas: number; preservadas: number; vencidas_mantidas: number }

export type Evidencia = 'mesmo_beneficiario' | 'valor_exato' | 'identificador_da_transacao' | 'mesma_linha_digitavel' | 'sem_boleto_a_conferir' | 'obrigacao_definida';

/** Conta aberta que o COMPROVANTE pode pagar (`candidatas`) → `pagar_parcela`. */
export interface CandidataRevisao {
  parcela_id: string;
  despesa_id: string;
  vencimento: string;
  saldo: string;
  descricao: string;
  fornecedor: string | null;
  forca: 'forte' | 'fraca';
  evidencias: string[];
  faltando: string[];
}

/** Conta a pagar já lançada que o BOLETO pode ser (`contas_candidatas`) → `vincular_despesa`, nunca "marcar como paga". */
export interface ContaCandidata {
  parcela_id: string | null;
  despesa_id: string;
  descricao: string;
  fornecedor: string | null;
  saldo: Dec | null;
  vencimento: Data | null;
  valor_a_confirmar?: boolean;
}

/** Pagamento lançado à mão (sem comprovante) que o COMPROVANTE pode provar (`pagamentos_candidatos`) → `vincular_pagamento`. */
export interface PagamentoCandidato {
  pagamento_id: string;
  parcela_id: string | null;
  despesa_id: string;
  pago_em: Data | null;
  valor: Dec | null;
  forma: string | null;
  descricao: string;
  fornecedor: string | null;
}

/** Despesa já lançada que a NOTA pode cobrir (`despesas_candidatas`) → `vincular_despesa`. */
export interface DespesaCandidata {
  despesa_id: string;
  descricao: string;
  valor: Dec | null;
  competencia: Data | null;
  forca?: 'forte' | 'fraca';
}

/** Como a Júlia chegou à categoria do documento (§5.7). */
export interface ClassificacaoDocumento {
  codigo?: string | null;
  origem?: 'legenda' | 'legenda_ia' | 'fornecedor' | 'ia' | 'conflito' | 'ambigua' | 'sugestao_ia' | 'sem_evidencia' | 'movimentacao' | 'painel' | string;
  confianca?: string | null;
  opcoes?: string[];
  motivo?: string | null;
  anterior?: string | null;
  ia?: { codigo?: string | null; sugeriu?: string | null; confianca?: string | null; alternativas?: string[]; natureza?: string | null } | null;
}

export type TipoDocumento = 'comprovante_pagamento' | 'boleto' | 'recibo' | 'nota_compra' | 'ambiguo';

/** Anexo de uma despesa (GET /admin/financeiro/despesas/{id}/documentos, §5.5): um por arquivo. */
export interface AnexoDespesa {
  arquivo_id: Uuid;
  nome: string | null;
  mime: string | null;
  tipo_arquivo: string | null;
  papeis: string[];
  pagamento_id: Uuid | null;
  comprovante_id: Uuid | null;
  compra_id: Uuid | null;
  criado_em: Instante | null;
}

export interface DespesaRevisao {
  id: Uuid;
  descricao: string;
  valor: Dec;
  competencia: Data;
  categoria: string;
  motivos_revisao: string[];
  origem: string;
  arquivo_id: Uuid | null;
  criado_em: Instante;
  versao: number;
  fornecedor: string | null;
  /** Pagamento registrado sem categoria (comprovante sem legenda): classificar aqui. */
  sem_categoria?: boolean;
}

export type LeituraDocumento = Partial<{
  tipo_documento: string;
  valor: string;
  data: string;
  vencimento: string;
  recebedor_nome: string;
  recebedor_documento: string;
  /** Quem pagou (num comprovante de entrada, quem mandou o dinheiro). */
  pagador_nome: string;
  identificador_transacao: string;
  linha_digitavel: string;
  descricao: string;
  categoria_sugerida: string;
  forma: string;
}>;

/** Documento do grupo pendente (§5.2). Normalizado em lib/api/financeiro.ts: as listas sempre existem, mesmo quando o
 *  backend antigo não as manda (ou manda a lista antiga misturada em `candidatas`). */
export interface DocumentoRevisao {
  id: Uuid;
  unidade_negocio_id?: number;
  tipo_documento: TipoDocumento;
  situacao?: string;
  legenda: string | null;
  autor_nome: string | null;
  extraido: LeituraDocumento;
  /** Leitura da IA antes da 1ª correção no painel (null sem correção). */
  extraido_original?: LeituraDocumento | null;
  corrigido_por?: string | null;
  corrigido_em?: Instante | null;
  versao?: number;
  motivos: string[];
  candidatas: CandidataRevisao[];
  contas_candidatas: ContaCandidata[];
  pagamentos_candidatos: PagamentoCandidato[];
  despesas_candidatas: DespesaCandidata[];
  arquivo_id: Uuid | null;
  despesa_id?: Uuid | null;
  pagamento_id?: Uuid | null;
  compra_id?: Uuid | null;
  /** Categoria decidida (pela Júlia ou corrigida no painel); null quando ficou para a gerência escolher. */
  categoria_codigo?: string | null;
  classificacao: ClassificacaoDocumento;
  criado_em: Instante;
}

/** PATCH /admin/financeiro/revisao/documentos/{id} (§5.3): campo ausente fica; `null` apaga a leitura errada. */
export interface CorrecaoDocumento {
  versao: number;
  motivo: string;
  tipo_documento?: TipoDocumento;
  valor?: Dec | null;
  data?: Data | null;
  vencimento?: Data | null;
  recebedor_nome?: string | null;
  recebedor_documento?: string | null;
  identificador_transacao?: string | null;
  linha_digitavel?: string | null;
  forma?: FormaPagamento | null;
  descricao?: string | null;
  unidade?: string;
  categoria?: string;
}

/** POST …/resolver (§5.4). */
// 0060: ressarcimento de despesa compartilhada — a ENTRADA de quem dividiu a despesa. Não é receita.
export type FormaRessarcimento = 'pix' | 'transferencia' | 'dinheiro' | 'boleto' | 'outro';
export interface RessarcimentoDespesa {
  id: Uuid;
  despesa_id: Uuid;
  valor: Dec;
  origem: string;
  recebido_em: Data | null;
  situacao: 'recebido' | 'a_receber' | 'cancelado';
  conta: { id: Uuid; apelido: string; parte: string; natureza: string } | null;
  forma: FormaRessarcimento | null;
  identificador_transacao: string | null;
  arquivo_id: Uuid | null;
  comprovante_id: Uuid | null;
  observacao: string | null;
  criado_em: Instante;
  criado_por: string;
  cancelado_em: Instante | null;
  cancelado_motivo: string | null;
  versao: number;
}
export interface RessarcimentosDespesa {
  resumo: { valor_despesa: Dec; pago: Dec; ressarcido: Dec; a_receber: Dec; custo_proprio: Dec; desembolso_liquido: Dec };
  itens: RessarcimentoDespesa[];
}
export interface RessarcimentoEntrada {
  valor: Dec;
  origem: string;
  recebido_em?: Data | null;
  conta_id?: Uuid | null;
  forma?: FormaRessarcimento | null;
  identificador_transacao?: string | null;
  arquivo_id?: Uuid | null;
  observacao?: string | null;
}
export interface DespesaParaRessarcir {
  despesa_id: Uuid; descricao: string; valor: Dec; competencia: Data; categoria_codigo: string; responsavel: string; ressarcido: Dec; disponivel: Dec;
}

export type ResolucaoDocumento = { versao?: number; motivo?: string; valor?: Dec; data?: Data; vencimento?: Data; forma?: FormaPagamento } & (
  | { acao: 'pagar_parcela'; parcela_id: string }
  | { acao: 'registrar_despesa'; categoria?: string; paga?: boolean }
  | { acao: 'vincular_despesa'; despesa_id: string }
  | { acao: 'vincular_pagamento'; pagamento_id: string }
  | { acao: 'descartar'; motivo: string }
  | { acao: 'ressarcimento'; despesa_id: string; conta_id: string; origem?: string }
);

export interface FilaRevisao {
  /** `sem_categoria_total`: pagamentos sem categoria na unidade (contador do filtro), com ou sem o filtro aplicado. */
  despesas: { total: number; itens: DespesaRevisao[]; sem_categoria_total?: number };
  documentos: { total: number; itens: DocumentoRevisao[] };
}

// Relatórios -------------------------------------------------------------------------------------------------------------

export interface MesEvolucao {
  mes: Data;
  receita_liquida: Dec | null;
  cmv: Dec | null;
  cmv_fonte?: string | null;
  despesas_operacionais?: Dec | null;
  resultado_gerencial?: Dec | null;
  qualidade: NivelQualidade;
}

export interface MesAnterior {
  mes: Data;
  receita_liquida: Dec | null;
  resultado_gerencial: Dec | null;
  qualidade: NivelQualidade;
}

export interface CmvBloco {
  fonte: 'por_inventario' | 'teorico' | 'indisponivel';
  valor: Dec | null;
  motivos_indisponivel: { fonte: string; codigo: string; texto: string }[];
  alternativas: { por_inventario: Dec | null; teorico: Dec | null };
  cobertura_fichas: Dec | null;
  vendas_validas: number;
  vendas_processadas: number;
  teorico_incompleto: boolean;
  indicadores: { compras_estoque_mes: Dec; compras_estoque_sobre_receita_pct: Dec | null; aviso: string };
}

export type ResultadoMes =
  | { mes: Data; unidade_negocio_id: number; disponivel: false; qualidade: Qualidade; mes_anterior: MesAnterior }
  | {
      mes: Data;
      unidade_negocio_id: number;
      disponivel: true;
      receita: {
        vendas: number;
        faturamento_bruto: Dec | null;
        descontos: Dec | null;
        devolucoes: Dec | null;
        receita_liquida_vendas: Dec | null;
        /** 18/12/2026: delivery (Rapidex) na receita do resultado. */
        delivery?: Dec;
        outras_receitas: Dec;
        receita_liquida: Dec | null;
        taxa_servico_fora_da_receita: Dec | null;
        /** Empréstimo, aporte, transferência, reembolso, rendimento: registrados, fora da receita. */
        entradas_fora_da_receita?: Dec;
      };
      cmv: CmvBloco;
      margem_bruta: Dec | null;
      margem_bruta_pct: Dec | null;
      despesas_operacionais: { pessoal: Dec; ocupacao: Dec; operacional: Dec; marketing: Dec; total: Dec };
      taxas_cartao_estimadas: { valor: Dec | null; por_meio: Record<string, { recebido: Dec; taxa_percentual: Dec | null; taxa_estimada: Dec }>; meios_sem_taxa: string[] };
      resultado_operacional: Dec | null;
      resultado_operacional_pct: Dec | null;
      impostos: Dec;
      financeiro: Dec;
      resultado_gerencial: Dec | null;
      resultado_gerencial_pct: Dec | null;
      /** Sem CMV (ou outro dado): o resultado com o que se sabe, rotulado, e o que falta. */
      resultado_antes_do_cmv?: Dec | null;
      resultado_parcial?: ResultadoParcial;
      /** `retirada` só vem para quem tem financeiro.ver_societario (sigilo.py): sem ela, a chave não existe. */
      fora_do_resultado: { investimento: Dec; retirada?: Dec; repasse: Dec };
      compras_estoque_no_mes: Dec;
      qualidade: Qualidade;
      observacao: string;
      mes_anterior: MesAnterior;
    };

export interface DespesasPorCategoria {
  total: Dec;
  /** `grupo_relatorio` (0077): equipe, estoque, estrutura, operacao, administrativo, comercial, financeiro. */
  itens: { grupo: string; grupo_relatorio?: string; categoria: string; nome: string; valor: Dec; despesas: number; pct: Dec | null }[];
}

// Regimes (18/12/2026, financeiro/regimes.py): a estrutura única de competência × caixa ----------------------------

/** competencia = DRE (reconhece o não pago); caixa = pela data do pagamento; realizado = o PAGO, na competência da despesa
 * (visão gerencial da Visão Geral). */
export type Regime = 'competencia' | 'caixa' | 'realizado';

export interface FaltaResultado {
  codigo: 'cmv' | 'taxas_cartao' | 'tributos' | 'receita' | string;
  texto: string;
}

/** Resultado do período. DRE (competência): gerencial (tudo conhecido), parcial (sem o que falta, rotulado) ou
 *  indisponível. Visão Geral (`realizado`): Receitas − Despesas pagas, exatamente os dois números da tela. */
export interface ResultadoParcial {
  valor: Dec | null;
  tipo: 'gerencial' | 'parcial' | 'indisponivel' | 'realizado';
  rotulo: string;
  completo: boolean;
  faltam: FaltaResultado[];
  pct?: Dec | null;
}

export interface SaldoCaixa {
  tipo: 'caixa';
  valor: Dec | null;
  rotulo: string;
  entradas: Dec | null;
  saidas: Dec;
  faltam: FaltaResultado[];
}

export interface Balde {
  inicio: Data;
  valor: Dec | null;
}

export interface PainelFinanceiro {
  regime: Regime;
  de: Data;
  ate: Data;
  hoje: Data;
  receitas: {
    disponivel: boolean;
    total: Dec | null;
    faturamento: Dec | null;
    presencial: Dec | null;
    delivery: Dec | null;
    outras: Dec;
    vendas: number;
    /** Faturamento ÷ vendas, Presencial + Delivery (31/12: o mesmo número da Júlia e da Muse). */
    ticket_medio?: Dec | null;
    ticket_presencial?: Dec | null;
    ticket_delivery?: Dec | null;
    completo: boolean;
    periodos?: Balde[];
  };
  despesas: {
    total: Dec;
    itens: (DespesasPorCategoria['itens'][number] & { ressarcido: Dec })[];
    por_grupo: Record<string, Dec>;
    periodos?: Balde[];
    detalhe: {
      // competência
      pago?: Dec;
      a_pagar?: { qtd: number; valor: Dec; vencido: Dec };
      valor_previsto?: { qtd: number; valor: Dec };
      em_revisao?: { qtd: number; valor: Dec };
      // caixa
      pago_bruto?: Dec;
      ressarcido?: Dec;
      encargos?: Dec;
      de_despesas_em_revisao?: Dec;
      por_competencia?: { anterior: Dec; no_periodo: Dec; posterior: Dec; sem_competencia: Dec };
    };
  };
  /** Competência: resultado gerencial/parcial. Caixa: saldo de caixa do período (entradas − saídas; não é saldo bancário). */
  resultado: ResultadoParcial | SaldoCaixa;
  obrigacoes: { contas: ContasResumo; em_aberto: { qtd: number; valor: Dec } };
  /** Realizado: contas do período ainda em aberto (o Resultado só desconta o que foi pago). */
  a_pagar_do_periodo?: { qtd: number; valor: Dec; vencido: Dec };
  anterior?: { de: Data; ate: Data; receitas: Dec | null; despesas: Dec; resultado: Dec | null; resultado_tipo: string; ticket_medio?: Dec | null };
  mes_completo?: { de: Data; ate: Data; despesas: Dec; despesas_apos_o_periodo: Dec; transcorrido_dias: number; dias_no_mes: number };
  qualidade: { despesas_sem_competencia: { qtd: number; valor: Dec } };
}

// Vendas (GET /relatorios/vendas) ---------------------------------------------------------------------------------------

export type AgrupamentoVendas = 'dia' | 'semana' | 'mes';

export interface SomaVendas {
  vendas: number;
  faturamento_bruto: Dec;
  descontos: Dec;
  receita_liquida_produtos: Dec;
  devolucoes: Dec;
  receita_liquida: Dec;
  /** Fora da receita (H2). */
  taxa_servico: Dec;
  recebido_pdv: Dec;
  vendas_canceladas: number;
  /** Receita de produtos (sem a taxa de serviço) ÷ vendas. */
  ticket_medio: Dec | null;
  /** Faturamento PDV: o total da Eyemobile (produtos − descontos + taxa de serviço) — a "Receita total" dela. */
  faturamento_pdv: Dec;
  /** Pagamentos confirmados (conta dividida conta cada parte). */
  pagamentos: number;
  /** Faturamento PDV ÷ vendas. */
  ticket_medio_venda: Dec | null;
  /** Faturamento PDV ÷ pagamentos. */
  ticket_medio_pagamento: Dec | null;
}

/** Conferência Eyemobile × banco (vendas/conferencia.py): `divergente` = números EM CONFERÊNCIA. */
export interface ConferenciaVendas {
  situacao: 'conferido' | 'divergente' | 'pendente';
  /** `motivos` (0055): o porquê de cada alerta, em português; ausente em backend anterior. */
  dias_divergentes: { dia: Data; loja: string; faturamento_pdv: Dec; faturamento_interno: Dec; diferenca: Dec; conferido_em: string | null; motivos?: string[] }[];
  dias_conferidos: number;
  dias_sem_conferencia: Data[];
  ultima_em: string | null;
}

export interface PeriodoVendas extends SomaVendas {
  /** Início do dia, da semana (segunda) ou do mês (date_trunc): pode ser antes de `de`. */
  inicio: Data;
  primeiro_dia: Data;
  ultimo_dia: Data;
}

export type MeioPdv = 'credito' | 'debito' | 'pix' | 'outro';

// Faturamento consolidado (backend 0045, financeiro/faturamento.apurar): Presencial (Eyemobile) + Delivery (Rapidex Roll,
// com retirada). A MESMA regra da Visão Geral, do Financeiro e da Júlia. Grupo sem dado completo: faturamento null (com o
// conhecido em faturamento_conhecido e os dias em dias_faltando); grupo sem fonte configurada: configurado false ("—").
export type CanalFaturamento = 'todos' | 'presencial' | 'delivery';
export type GrupoFaturamento = 'presencial' | 'delivery';
export interface BlocoFaturamento {
  faturamento: Dec | null;
  faturamento_conhecido?: Dec;
  vendas: number | null;
  ticket_medio: Dec | null;
  disponivel: boolean;
  configurado: boolean;
  dias_faltando: Data[];
}
export interface SomaFaturamento {
  faturamento: Dec;
  vendas: number;
  ticket_medio: Dec | null;
  completo: boolean;
  faturamento_confirmado: Dec | null;
  presencial?: BlocoFaturamento;
  delivery?: BlocoFaturamento;
}
export type SituacaoFonte = 'nao_configurada' | 'nunca_sincronizada' | 'indisponivel' | 'desatualizada' | 'atualizada';
export interface FonteFaturamento {
  fonte: 'eyemobile' | 'rapidex';
  nome: string;
  grupo: GrupoFaturamento;
  configurada: boolean;
  em_escopo: boolean;
  situacao: SituacaoFonte;
  texto: string;
  ultimo_sucesso_em: Instante | null;
  falhas_seguidas: number;
}
export interface FaturamentoConsolidado {
  de: Data;
  ate: Data;
  canal: CanalFaturamento;
  agrupar: AgrupamentoVendas;
  apurado_em: Instante;
  totais: SomaFaturamento & { taxa_entrega: Dec; taxa_servico: Dec };
  canais: Partial<Record<'salao' | 'delivery' | 'retirada', { faturamento: Dec; vendas: number; ticket_medio: Dec | null }>>;
  periodos: (SomaFaturamento & { inicio: Data; primeiro_dia: Data; ultimo_dia: Data; outras_recebidas?: OutrasRecebidas; receitas_recebidas?: Dec })[];
  fontes: FonteFaturamento[];
  completo: boolean;
  em_andamento: boolean;
  faltando: { fonte: string; nome: string; dias: Data[] }[];
  definicoes: Record<string, string>;
  outras_receitas?: { qtd: number; valor: Dec };
  receita_consolidada?: Dec;
  /** Finalização 08/12/2026 (canal "todos"): o que ENTROU — faturamento + outras receitas operacionais pela data do
   * recebimento (o sinal do evento no dia em que foi pago). A mesma conta da Júlia. Ausente em backend anterior. */
  outras_recebidas?: OutrasRecebidas;
  outras_a_receber?: { qtd: number; valor: Dec };
  receitas_recebidas?: { total: Dec; presencial: Dec | null; delivery: Dec | null; outras: Dec; completo: boolean };
}
/** `deduzido` (negativo): sinal de evento já contado antes e lançado depois na Eyemobile com vínculo (0057). */
export interface OutrasRecebidas { qtd: number; recebido: Dec; deduzido: Dec; valor: Dec }

export type RelatorioVendas =
  | { disponivel: false; de: Data; ate: Data; agrupar: AgrupamentoVendas; motivo: string; consolidado?: FaturamentoConsolidado }
  | {
      disponivel: true;
      de: Data;
      ate: Data;
      agrupar: AgrupamentoVendas;
      periodos: PeriodoVendas[];
      totais: SomaVendas;
      por_meio: { meio: string; pagamentos: number; valor: Dec }[];
      sincronizacao: Sincronizacao;
      /** Ausente em backend anterior à conferência (tratar como pendente). */
      conferencia?: ConferenciaVendas;
      observacao: string;
      /** Ausente em backend anterior à 0045 (só Eyemobile). */
      consolidado?: FaturamentoConsolidado;
    };

// Outras receitas, taxas e contas fixas (entradas) ----------------------------------------------------------------------

/** Só as categorias com `operacional` entram na receita; empréstimo, aporte e transferência ficam fora do faturamento. */
export interface OpcoesReceita {
  categorias: { codigo: string; nome: string; operacional: boolean }[];
  formas: { codigo: string; nome: string }[];
}

export interface OutraReceitaEntrada {
  /** 0032: operação dona da receita (repasses do Conjunto). */
  operacao?: 'ambar' | 'roll' | 'ambarxroll' | null;
  descricao: string;
  valor: Dec;
  /** 0033: opcional por enquanto. */
  competencia: Data | null;
  /** Vazio = a receber. */
  recebido_em?: Data | null;
  /** 0056: quando o saldo a receber vence (aparece nesse período). */
  vencimento?: Data | null;
  arquivo_id?: Uuid | null;
  categoria?: string;
  forma_recebimento?: string | null;
  origem?: string | null;
  observacao?: string | null;
  /** A pessoa viu o aviso de possível venda do PDV ou receita repetida e confirma que é outro dinheiro. */
  ciente_duplicidade?: boolean;
}

export interface OutraReceitaAlteracao extends Partial<Omit<OutraReceitaEntrada, 'arquivo_id'>> {
  versao: number;
  motivo: string;
  marcar_pendente?: boolean;
  /** 0056: receita recebida cujo valor sobe para o total contratado: o recebido vira um recebimento. */
  manter_recebido?: boolean;
}

export interface RecebimentoReceita {
  id: Uuid;
  valor: Dec;
  recebido_em: Data;
  forma_recebimento: string | null;
  observacao: string | null;
  criado_por: string | null;
  criado_em: Instante;
  cancelado_em: Instante | null;
  cancelado_motivo: string | null;
}

export interface OutraReceitaSaida {
  operacao?: 'ambar' | 'roll' | 'ambarxroll' | null;
  id: Uuid;
  descricao: string;
  valor: Dec;
  /** 0033: pode vir null (lançamento sem data); dataCurta mostra "—". */
  competencia: Data;
  recebido_em: Data | null;
  vencimento?: Data | null;
  /** 0055: `parcial` = parte recebida (sinal), saldo ainda a receber. */
  situacao_recebimento?: 'recebida' | 'parcial' | 'pendente';
  recebido?: Dec;
  saldo?: Dec;
  /** Recebimentos parciais, com os cancelados (histórico). */
  recebimentos?: RecebimentoReceita[];
  categoria?: string;
  operacional?: boolean;
  forma_recebimento?: string | null;
  origem?: string | null;
  observacao?: string | null;
  status: 'confirmada' | 'cancelada';
  versao?: number;
  criado_por?: string | null;
  atualizado_por?: string | null;
  atualizado_em?: Instante | null;
}

export interface TaxaPagamento {
  /** BIGINT no banco (não é UUID). */
  id: number;
  meio: MeioPdv;
  /** Percentual ESTIMADO do contrato da adquirente (a Eyemobile não informa a taxa cobrada). */
  taxa_percentual: Dec;
  prazo_dias: number;
  vigente_de: Data;
}

export type TaxaEntrada = Omit<TaxaPagamento, 'id'>;

export interface RecorrenciaEntrada {
  itens?: ItemDetalhe[] | null;
  /** 0043: observações livres (opcional). */
  observacoes?: string | null;
  vencimento_dia_util?: boolean;
  vencimento_mes_seguinte?: boolean;
  descricao: string;
  categoria: string;
  /** `id`: fornecedor escolhido na busca (vale sozinho; desativado → 409 fornecedor_inativo). Sem ele, documento/nome
   *  resolvem ou criam o fornecedor. */
  fornecedor?: { id?: Uuid | null; documento?: string | null; nome?: string | null } | null;
  valor_previsto: Dec;
  valor_variavel: boolean;
  periodicidade?: 'mensal' | 'semanal';
  dia_vencimento: number;
  intervalo_meses?: number;
  inicio: Data;
  fim?: Data | null;
  antecedencia_dias?: number;
  /** 0031: responsável das despesas geradas; omitido = o padrão da unidade. */
  responsavel?: ResponsavelNovo | null;
}

// Participação (GET /apuracoes/{mes}/participacao — só com financeiro.ver_societario) ------------------------------------

export type BaseParticipacao = 'receita_liquida' | 'margem_bruta' | 'resultado_operacional' | 'resultado_gerencial';

export interface ParticipacaoOficial {
  regra_id: string;
  beneficiario: string;
  base: BaseParticipacao;
  percentual: Dec;
  valor_base: Dec | null;
  valor: Dec | null;
  documento_referencia: string | null;
}

/** Beneficiário (ou `sem_regra_registrada`) → percentual ainda não aprovado e o valor em cada base possível. */
export type SimulacaoParticipacao = Record<string, { percentual: Dec | null; bases: Partial<Record<BaseParticipacao, { valor_base: Dec | null; valor: Dec | null }>> }>;

/** 200 = regra aprovada (valores oficiais); 409 `regra_nao_aprovada` = só a simulação (`dados.simulacao`). */
export type Participacao =
  | { tipo: 'oficial'; mes: Data; status: string; situacao: 'aprovada'; oficiais: ParticipacaoOficial[]; aviso: string | null }
  | { tipo: 'simulacao'; mes: string; simulacao: SimulacaoParticipacao; aviso: string };

// Banco e conciliação ---------------------------------------------------------------------------------------------------

export interface ContaBancaria {
  id: Uuid;
  unidade_negocio_id: number;
  instituicao: string;
  codigo_banco: string | null;
  apelido: string;
  agencia: string | null;
  conta: string | null;
  reconhece_ofx: boolean;
  escopo: 'operacional' | 'reserva' | 'socio' | 'outra';
  status: 'ativa' | 'inativa';
  versao: number;
  criado_em: Instante;
}

/** Importação sem movimentações: o backend manda só `{analisadas: 0, por_nivel: {}, creditos: {}, debitos: {}}`
 *  (api_conciliacao.py) — por isso tudo além de `analisadas` é opcional. */
export interface ResultadoImportacao {
  analisadas: number;
  ja_conciliadas?: number;
  correspondencias_fortes?: number;
  possiveis?: number;
  sem_registro?: number;
  conflitos?: number;
  duplicadas?: number;
  por_nivel: Partial<Record<NivelConciliacao, number>>;
  creditos: Partial<{ quantidade: number; valor: Dec; conciliado: Dec }>;
  debitos: Partial<{ quantidade: number; valor: Dec; conciliado: Dec }>;
}

/** Valores aceitos pelo backend (api_conciliacao.py); qualquer outro é 422. */
export interface MapeamentoCsv {
  separador: ';' | ',' | '\t' | '|' | string;
  codificacao: 'utf-8-sig' | 'utf-8' | 'cp1252' | 'latin-1' | string;
  linha_cabecalho: number | null;
  colunas: Partial<Record<'data' | 'descricao' | 'valor' | 'entrada' | 'saida' | 'tipo' | 'identificador' | 'saldo', number>>;
  formato_data: 'dd/mm/aaaa' | 'dd/mm/aa' | 'aaaa-mm-dd' | 'dd-mm-aaaa' | 'dd.mm.aaaa' | 'mm/dd/aaaa' | 'aaaammdd' | string;
  decimal: ',' | '.';
  sinal?: 'valor' | 'invertido';
}

export interface Importacao {
  id: Uuid;
  conta: { id: Uuid; apelido: string; instituicao: string };
  formato: 'ofx' | 'csv';
  status: 'aguardando_mapeamento' | 'processada' | 'recusada';
  ja_existia?: boolean;
  periodo: { de: Data | null; ate: Data | null };
  cobertura: { de: Data | null; ate: Data | null; origem: 'arquivo' | 'confirmada' | null; confirmada_por: string | null };
  saldo_final: Dec | null;
  saldo_final_em: Data | null;
  contagem: { linhas: number; movimentos: number; novos: number; ja_existentes: number; conflitos: number; ignoradas: number; erros: number };
  erros: unknown[];
  ignoradas_por_motivo: Record<string, number>;
  resultado?: ResultadoImportacao;
  reconhecimento?: { cabecalho: string[]; colunas: MapeamentoCsv['colunas']; avisos: string[]; assinatura: string; amostra: string[][] } | null;
  mapeamento?: MapeamentoCsv | null;
  modelo_id?: Uuid | null;
  criado_em: Instante;
}

export type NivelConciliacao = 'vinculo_confirmado' | 'forte' | 'possivel' | 'ambigua' | 'sem_correspondencia' | 'classificacao_pendente' | 'conflito' | 'duplicado';

export interface CandidatoConciliacao {
  /** `aporte` (0086): aporte de sócio já cadastrado; só vem para quem vê os aportes. */
  tipo: 'pagamento' | 'parcela' | 'outra_receita' | 'vendas' | 'par' | 'aporte';
  acao: string;
  /** Nulos nos candidatos de vendas (conciliacao.py `Candidato`). */
  referencia: string | null;
  valor: Dec | null;
  data: Data | null;
  descricao: string;
  pontuacao: number;
  valor_exato: boolean;
  evidencias: { codigo: string; texto: string }[];
  alertas: string[];
  parametros: Record<string, string>;
}

export interface MovimentoBancario {
  id: Uuid;
  conta: { id: Uuid; apelido: string };
  data: Data;
  direcao: 'credito' | 'debito';
  valor: Dec;
  descricao: string;
  tipo_banco: string | null;
  fitid: string | null;
  identificador_pix: string | null;
  situacao: 'pendente' | 'parcial' | 'conciliado' | 'duplicado';
  valor_conciliado: Dec;
  saldo_a_conciliar: Dec;
  /** Possível duplicidade: `tipo` (ex.: possivel_duplicidade), com quem e a decisão já tomada. */
  conflito: { tipo: string; com: Uuid | null; decisao: string | null } | null;
  nivel: NivelConciliacao;
  candidatos: CandidatoConciliacao[];
  /** Sugestão pela descrição do banco (Motor.classificacao_sugerida): despesa com categoria ou classificação. */
  classificacao_sugerida: { acao: 'registrar_despesa' | 'classificar' | string; texto: string; categoria?: string; classificacao?: string } | null;
  acoes_possiveis: string[];
  versao: number;
  importacao_id: Uuid;
}

export interface EstadoContaMes {
  conta: { id: Uuid; apelido: string; instituicao: string };
  estado: EstadoConciliacao;
  cobertura_integral: boolean;
  lacunas: { de: Data; ate: Data }[];
  importacoes: number;
  movimentos: number;
  pendentes: number;
  parciais: number;
  conflitos: number;
  duplicados: number;
  creditos: Dec;
  debitos: Dec;
  creditos_a_conciliar: Dec;
  debitos_a_conciliar: Dec;
}

export interface ConciliacaoMes {
  mes: Data;
  estado: EstadoConciliacao;
  conciliado: boolean;
  contas: EstadoContaMes[];
}

export interface ItemFechamento {
  codigo: string;
  titulo: string;
  situacao: 'ok' | 'pendente' | 'atencao' | 'indisponivel';
  quantidade: number | null;
  valor: Dec | null;
  detalhe: string | null;
  rota: string | null;
}

export interface MovimentoDetalhe extends MovimentoBancario {
  /** 29/12: mês que a descrição ou a conta sugere, com o motivo. Só sugestão. */
  competencia_sugerida?: { competencia: Data; rotulo: string; motivo: string } | null;
  /** `saida_vinculo` do backend (conciliacao.py). */
  vinculos?: {
    id: Uuid;
    /** pagamento · outra_receita · vendas · transferencia_propria · aporte_socio · emprestimo · reembolso · estorno · nao_operacional */
    tipo: string;
    valor: Dec;
    pagamento_id: Uuid | null;
    outra_receita_id: Uuid | null;
    movimento_par_id: Uuid | null;
    vendas: { meio: string; de: Data; ate: Data } | null;
    criados: Record<string, unknown>;
    origem: string | null;
    evidencias: unknown;
    observacao: string | null;
    status: 'ativa' | 'desfeita';
    criado_por: string | null;
    criado_em: Instante;
    desfeita_por: string | null;
    desfeita_em: Instante | null;
    desfeita_motivo: string | null;
  }[];
  arquivos?: { importacao_id: Uuid; linha: number | null; novo: boolean }[];
  historico?: { em: Instante; acao: string; ator: string | null; dados?: unknown }[];
}

export interface Repasses {
  periodo: { de: Data; ate: Data };
  meios: { meio: string; vendido: Dec; liquidado_vinculado: Dec; diferenca_a_conferir: Dec; vendido_por_tipo?: Record<string, Dec> }[];
  /** 0029 */
  resumo?: ResumoRecebiveis;
  aviso: string;
}

export interface Apuracao {
  mes: Data;
  status: 'rascunho' | 'conferida' | 'fechada' | string;
  congelada?: boolean;
  /** Sempre o objeto completo (apuracao.py), nunca só o nível. */
  qualidade?: Qualidade;
  excecao_conciliacao?: { motivo: string; por: string } | null;
  [k: string]: unknown;
}

/** 0099: o que dá para afirmar do mês. `lucro_liquido` só vem com tudo o que é essencial conferido. */
export interface LeituraFechamento {
  situacao: 'completo' | 'incompleto'; texto: string;
  lucro_liquido: Dec | null; resultado_ate_aqui: Dec | null; resultado_operacional: Dec | null;
  fluxo_de_caixa: { entradas: Dec | null; saidas: Dec; valor: Dec | null } | null;
  falta: string[]; fora_dos_numeros: string[];
}

export interface Fechamento {
  leitura?: LeituraFechamento;
  /** Mês fechado que recebeu lançamento depois; o número fechado não muda. */
  mudou_depois_de_fechar?: { resultado_fechado: Dec; resultado_hoje: Dec; diferenca: Dec; aviso: string } | null;
  mes: Data;
  concluido: boolean;
  pendencias: ItemFechamento[];
  itens: ItemFechamento[];
  conciliacao: ConciliacaoMes & { /** Conta já conciliada que recebeu movimentação depois. */ novidades?: string[] };
  apuracao: { status: string; congelada: boolean; qualidade: NivelQualidade | null; excecao_conciliacao: { motivo: string; por: string } | null };
}

// Fornecedores (app/modulos/financeiro/api_admin.py: GET/POST /fornecedores, PATCH e GET /fornecedores/{id}) --------------

/** CPF vem mascarado do backend; para lançar com um fornecedor achado, mande `fornecedor: { id }`. */
export interface FornecedorCadastro {
  id: Uuid;
  nome: string;
  documento: string | null;
  ativo?: boolean;
  /** painel · julia · compra … (de onde o cadastro nasceu) */
  origem?: string | null;
}

/** GET /fornecedores/{id}: últimas 30 despesas da unidade e o que falta pagar a ele. */
export interface FornecedorDetalhe {
  id: Uuid;
  nome: string;
  documento: string | null;
  despesas: DespesaSaida[];
  a_pagar: ListaContas;
}

// --- 0029: quem pagou, Pendências (categoria e pagador), acertos Âmbar × Roll ---------------------------------------
// Backend: app/modulos/financeiro/api_pagadores.py. Contrato: CONTRATO-PAINEL-FINANCEIRO-ESTOQUE.md §13.

/** 0030: conjunta = a empresa Âmbar × Roll (sempre empresarial). */
export type ParteConta = 'ambar' | 'roll' | 'conjunta';
export type NaturezaConta = 'pessoal' | 'empresarial';
/** 0031: conjunto = a operação compartilhada Âmbar × Roll (padrão); compartilhada = legado 50/50. */
export type Responsavel = 'conjunto' | 'ambar' | 'roll' | 'compartilhada';
export type ResponsavelNovo = 'conjunto' | 'ambar' | 'roll';
export interface ConfiguracaoFinanceira {
  responsavel_padrao: ResponsavelNovo;
  /** 0032: regras dos repasses (null = não definida → pendência). */
  operacao_vendas_pdv?: 'ambar' | 'roll' | null;
  rateio_conjunto_ambar?: Dec | null;
  /** 0053: de quem é a receita do Rapidex e em qual conta cai (informativo; não cria repasse). */
  rapidex_titular?: EmpresaPagadora | null;
  rapidex_conta_id?: Uuid | null;
  /** 0 = ainda sem configuração gravada (vale o padrão inicial, conjunto). */
  versao: number;
  atualizado_por: string | null;
  atualizado_em: Instante | null;
  responsaveis: ResponsavelNovo[];
}
export type Tratamento = 'nao_se_aplica' | 'a_definir' | 'reembolsar' | 'aporte' | 'sem_reembolso';

/** Conta pagadora para listas e seleção (financeiro.lancar): sem titular nem documento. */
export interface ContaPagadora {
  id: Uuid;
  apelido: string;
  parte: ParteConta;
  natureza: NaturezaConta;
  instituicao: string;
  /** "…1234" (só os finais) */
  conta: string | null;
  padrao: boolean;
  status: 'ativa' | 'inativa';
}

/** Cadastro (financeiro.configurar): dados sempre mascarados. */
export interface ContaPagadoraCadastro extends ContaPagadora {
  titular_nome: string;
  titular_tipo: 'pf' | 'pj';
  /** CPF: "***.456.789-**"; CNPJ inteiro. */
  documento: string | null;
  codigo_banco: string | null;
  agencia: string | null;
  chave_pix: string | null;
  versao: number;
  atualizado_em: Instante;
}

export interface ContaPagadoraEntrada {
  apelido: string;
  instituicao: string;
  parte: ParteConta;
  natureza: NaturezaConta;
  titular_nome: string;
  documento?: string | null;
  codigo_banco?: string | null;
  agencia?: string | null;
  conta?: string | null;
  chave_pix?: string | null;
  padrao?: boolean;
}

export type FaltaPendencia = 'categoria' | 'pagador' | 'competencia';
export interface Pendencia {
  despesa_id: Uuid;
  descricao: string;
  valor: Dec;
  /** data do pagamento (ou a competência, se ainda não paga) */
  data: Data;
  /** null = sem competência (fora do Resultado de todos os meses). */
  competencia: Data | null;
  categoria: { codigo: string; nome: string } | null;
  pagador: ContaPagadora | null;
  /** Nome parecido no comprovante: só sugestão, nunca aplicada sozinha. */
  sugestao_pagador: ContaPagadora | null;
  falta: FaltaPendencia[];
  status: 'em_revisao' | 'confirmada';
  origem: string;
  fornecedor: string | null;
  tem_comprovante: boolean;
  versao: number;
  /** 0031: editável no modal; nunca é motivo de pendência. */
  responsavel?: Responsavel;
}
export interface ListaPendencias {
  total: number;
  itens: Pendencia[];
  /** O que continua bloqueado em outro fluxo (Revisão de documentos / despesas em conferência). */
  alertas: { documentos: number; despesas_em_conferencia: number };
}

export interface PagadorPagamento {
  pagamento_id: Uuid;
  conta: ContaPagadora | null;
  sugestao?: ContaPagadora | null;
  metodo: 'automatico' | 'manual' | 'nao_identificado';
  tratamento: Tratamento;
  valor_reembolso: Dec | null;
  definido_por?: string | null;
  definido_em?: Instante | null;
  versao: number | null;
  /** FIN-14: empresa do lote histórico importado (sem conta identificada). Só exibição. */
  empresa_historica?: 'ambar' | 'roll' | 'ambarxroll' | null;
  empresa_historica_nome?: string | null;
  /** Última troca registrada (para o "Desfazer"); null quando só houve leitura automática. */
  ultima_troca?: TrocaPagador | null;
}

/** Uma troca de pagador na auditoria (FIN-14): anterior, novo, motivo e quem. */
export interface TrocaPagador {
  id: number;
  quando: Instante;
  acao: 'pagador_definido' | 'pagador_revertido';
  antes: string;
  depois: string;
  motivo: string | null;
  por: string | null;
  reverte?: number | null;
}

export interface SocioAcerto {
  conta: ContaPagadora | null;
  pago: Dec;
  a_definir: Dec;
  a_definir_quantidade: number;
  reembolsar: Dec;
  aporte: Dec;
  sem_reembolso: Dec;
  reembolsado: Dec;
  a_reembolsar: Dec;
  /** Lado da pessoa: quem deve o reembolso a ela. */
  lado?: 'ambar' | 'roll' | null;
}
export interface MovimentoAcerto {
  id: Uuid;
  sentido: 'roll_para_ambar' | 'ambar_para_roll' | 'ambar_para_socio' | 'conjunto_para_ambar' | 'conjunto_para_roll' | 'ajuste_ambar' | 'ajuste_roll';
  valor: Dec;
  data: Data;
  descricao: string;
  conta: ContaPagadora | null;
  criado_por: string | null;
  criado_em: Instante;
  cancelado_em: Instante | null;
}
export interface ItemAcerto {
  pagamento_id: Uuid;
  despesa_id: Uuid;
  descricao: string;
  pago_em: Data;
  valor: Dec;
  responsavel: Responsavel;
  pagador: ContaPagadora | null;
  adiantou_pelo_outro: Dec;
  /** Parte do pagamento pessoal que a empresa assumiu (reembolso ou aporte): fora do saldo entre sócios. */
  assumido_pela_empresa?: Dec;
  tratamento: Tratamento | null;
  valor_reembolso: Dec | null;
  versao: number | null;
  /** Por que o pagamento está nos acertos: dívida entre os lados ou pendência (fora da conta). */
  situacao?: SituacaoAcerto;
  devedor?: 'ambar' | 'roll' | null;
  valor_no_acerto?: Dec;
  lado?: 'ambar' | 'roll' | 'conjunta' | null;
  status_despesa?: string;
}
export type SituacaoAcerto = 'acerto' | 'sem_divida' | 'sem_regra' | 'conta_conjunta' | 'sem_pagador';
export type PendenciaAcerto = 'sem_regra' | 'conta_conjunta' | 'sem_pagador' | 'reembolso_a_definir';
export interface DividaAcerto { gerado: Dec; pago: Dec; em_aberto: Dec }
export interface Acertos {
  /** Dívida entre os lados (despesas pagas por um lado para o outro) e o líquido, já com os acertos pagos. */
  acerto?: { ambar_deve_a_roll: DividaAcerto; roll_deve_ao_ambar: DividaAcerto; liquido: { situacao: 'roll_deve' | 'ambar_deve' | 'zerado'; valor: Dec; saldo: Dec } };
  /** Quanto cada lado deve às pessoas do próprio lado que pagaram com dinheiro próprio. */
  reembolsos?: Record<'ambar' | 'roll', { a_reembolsar: Dec; a_definir: Dec; a_definir_quantidade: number }>;
  /** O que ainda não entra na conta (sem regra de divisão, conta conjunta, sem pagador, reembolso a decidir). */
  pendencias?: Record<PendenciaAcerto, { quantidade: number; valor: Dec; por_lado: Record<'ambar' | 'roll', Dec> }>;
  itens_total?: number;
  roll: {
    ambar_adiantou_pela_roll: Dec;
    roll_adiantou_pelo_ambar: Dec;
    compensado_roll_para_ambar: Dec;
    compensado_ambar_para_roll: Dec;
    /** positivo: a Roll deve ao Âmbar; negativo: o Âmbar deve à Roll */
    saldo: Dec;
    situacao: 'roll_deve' | 'ambar_deve' | 'zerado';
    valor: Dec;
  };
  socios: SocioAcerto[];
  /** 0030: pagamentos da conta conjunta (a própria empresa) — não geram dívida entre os sócios. */
  empresa?: { pago: Dec; quantidade: number; por_responsavel: Record<Responsavel, Dec>; assumido_de_socios: Dec };
  /** Pagamentos pessoais ainda "a definir" (contam como adiantamento do lado até a decisão). */
  decisoes_pendentes?: number;
  aportes: { registrados: Dec; por_pagamento_pessoal: Dec };
  sem_pagador: { quantidade: number; valor: Dec };
  itens: ItemAcerto[];
  movimentos: MovimentoAcerto[];
  /** false: há pagamentos sem pagador — o saldo não está completo. */
  completo: boolean;
}

// --- 0032: repasses do Conjunto (Master) para Âmbar e Roll ---
export type PendenciaRepasse = 'vendas_pdv_sem_operacao' | 'receitas_sem_operacao' | 'conjunto_sem_rateio' | 'sem_pagador';
export interface ItemRepasse {
  tipo: 'venda_pdv' | 'receita' | 'despesa' | 'repasse' | 'ajuste';
  data: Data;
  descricao: string;
  valor: Dec;
  /** Efeito no repasse (+ receita/ajuste, − despesa/repasse). */
  efeito: Dec;
  id: Uuid | null;
  arquivo_id: Uuid | null;
}
export interface RepasseLado {
  receitas: Dec; despesas: Dec; ajustes: Dec; repassado: Dec;
  calculado: Dec;
  /** null = há pendência (origem das receitas ou regra de rateio): não mostrar como saldo certo. */
  pendente: Dec | null;
  itens: ItemRepasse[];
  itens_total: number;
}
/** Ressarcimento de um gasto adiantado: um PAGAMENTO vivo (histórico importado ou Júlia/painel), 17/11. */
export type EmpresaPagadora = 'ambar' | 'roll' | 'ambarxroll';
export interface ItemRessarcimento {
  descricao: string;
  categoria?: string | null;
  valor_original: Dec;
  /** Quem pagou (lado da conta de onde o dinheiro saiu); null = não identificado. */
  pagador_empresa: EmpresaPagadora | null;
  /** Conta/pessoa que pagou (ex.: Marcelo), só para conferência. */
  pagador_conta?: string | null;
  pagador_natureza?: 'pessoal' | 'empresarial' | null;
  /** Quem é responsável pelo gasto (não é quem pagou). */
  responsavel: string;
  percentual_ressarcimento: Dec;
  valor_a_receber: Dec;
  /** Quem ressarce o pagador (o outro lado), ou null. */
  devedor?: 'ambar' | 'roll' | null;
  pendencia?: 'sem_pagador' | 'antes_da_divisao' | 'conjunta_pagou_de_um_lado' | null;
  origem?: 'historico' | 'lancamento';
  data_pagamento: Data | null;
  despesa_id: Uuid;
  pagamento_id: Uuid;
}
export interface PendenciaRessarcimento { quantidade: number; valor: Dec; itens: ItemRessarcimento[] }
export interface Ressarcimentos {
  disponivel: boolean;
  de?: Data | null;
  ate?: Data | null;
  rateio?: { ambar: Dec; roll: Dec; configurado: boolean };
  inicio_divisao?: Data;
  empresas: Record<EmpresaPagadora, { a_receber: Dec; pago: Dec; quantidade: number; itens: ItemRessarcimento[] }>;
  total_a_receber: Dec;
  saldo?: { devedor: 'ambar' | 'roll' | null; credor: 'ambar' | 'roll' | null; valor: Dec };
  pagamentos?: number;
  pendencias?: Partial<Record<'sem_pagador' | 'antes_da_divisao' | 'conjunta_pagou_de_um_lado', PendenciaRessarcimento>>;
}

/** 0039: agrupamento organizacional de despesas existentes (o total é calculado; nunca somar de novo). */
export interface AgrupamentoResumo {
  id: Uuid;
  titulo: string;
  observacao: string | null;
  quantidade: number;
  total: Dec;
  pago: Dec;
  primeiro_pagamento: Data | null;
  ultimo_pagamento: Data | null;
  criado_por: string | null;
  criado_em: Instante;
  atualizado_em: Instante;
  versao: number;
}
export interface ItemAgrupamento {
  despesa_id: Uuid;
  descricao: string;
  valor: Dec;
  pago: Dec;
  pago_em: Data | null;
  competencia: Data | null;
  status: string;
  categoria: string;
  responsavel: string;
  adicionado_em: Instante;
}
export interface Agrupamento extends AgrupamentoResumo { itens: ItemAgrupamento[] }
export interface RepassesConjunto {
  ambar: RepasseLado;
  roll: RepasseLado;
  completo: boolean;
  pendencias: Record<PendenciaRepasse, { quantidade: number; valor: Dec; itens: Omit<ItemRepasse, 'efeito'>[] }>;
  regras: { operacao_vendas_pdv: 'ambar' | 'roll' | null; rateio_conjunto_ambar: Dec | null };
}

/** Resumo de cartão e Pix em GET /conciliacao/repasses (0029). Tudo o que é líquido é ESTIMADO. */
export interface ResumoRecebiveis {
  vendido: Dec;
  liquido_estimado: Dec | null;
  liquido_estimado_parcial: Dec;
  recebido_confirmado: Dec;
  ainda_no_prazo: Dec;
  diferenca_a_conferir: Dec | null;
  estimativa: true;
  meios_sem_taxa: string[];
  por_meio: Record<'credito' | 'debito' | 'pix', { vendido: Dec; liquido_estimado: Dec | null; ainda_no_prazo: Dec; sem_taxa: Dec }>;
  aviso: string;
}

// --- Conciliação de contas a pagar (0038): o sistema sugere, uma pessoa confirma ----------------------------------
export type MotivoDiferenca = 'juros_multa' | 'desconto' | 'parcial' | 'ajuste_valor';
export interface ContaConciliar {
  parcela_id: Uuid;
  despesa_id: Uuid;
  numero: number;
  parcelas_total: number;
  vencimento: Data;
  valor: Dec;
  valor_pago: Dec;
  saldo: Dec;
  descricao: string;
  categoria: string;
  fornecedor: string | null;
  valor_a_confirmar: boolean;
}
/** Pagamento já registrado (despesa avulsa que nasceu paga) que pode ser o desta conta. */
export interface PagamentoRegistrado {
  pagamento_id: Uuid;
  despesa_id: Uuid;
  descricao: string;
  valor: Dec;
  pago_em: Data;
  forma: FormaPagamento;
  origem: string;
  categoria: string;
  fornecedor: string | null;
  em_revisao: boolean;
  conta_pagadora_id: Uuid | null;
  conta_pagadora: string | null;
  pontos: number;
  compativel: boolean;
  valor_confere: 'igual' | 'variavel' | 'maior' | 'menor' | 'parcial' | 'acima';
  diferenca: Dec;
  dias: number;
  evidencias: string[];
  so_valor: boolean;
  outras_contas?: number;
  recusado?: boolean;
  /** Conta semanal (14/12/2026): início da semana a que o pagamento se refere. */
  semana_pagamento?: Data | null;
  /** Conta semanal: o pagamento é de outra semana (ou desta, com a anterior em aberto) — conciliar exige confirmar. */
  outra_semana?: boolean;
}
export interface SugestaoConciliacao {
  conta: ContaConciliar;
  candidatos: PagamentoRegistrado[];
  ambigua: boolean;
}
export interface ConciliacaoFeita {
  id: Uuid;
  status: 'ativa' | 'desfeita' | 'recusada';
  parcela_id: Uuid;
  pagamento_id: Uuid | null;
  valor_pago: Dec | null;
  pago_em: Data | null;
  motivo_diferenca: string | null;
  diferenca: Dec | null;
  conta?: { situacao: 'pendente' | 'parcial' | 'paga'; valor: Dec; valor_pago: Dec; saldo: Dec };
}
export interface ConciliacaoRecente {
  id: Uuid;
  parcela_id: Uuid;
  despesa_id: Uuid;
  descricao: string;
  descricao_origem: string;
  valor_pago: Dec;
  pago_em: Data;
  motivo_diferenca: string | null;
  diferenca: Dec | null;
  vencimento: Data;
  situacao: 'aberta' | 'paga';
  conta_pagadora: string | null;
  criado_em: Instante;
}

// --- 0053: dinheiro entre empresas e sócios (api_entre_empresas.py) -------------------------------------------------

/** Conta como o backend devolve nas listas curtas (sem titular nem documento). */
export type ContaCurta = Pick<ContaPagadora, 'id' | 'apelido' | 'parte' | 'natureza' | 'instituicao' | 'conta'> | null;

/** Baixa (pagamento parcial/integral) ou ajuste manual entre duas empresas. */
export interface LancamentoRepasse {
  id: Uuid;
  tipo: 'pagamento' | 'ajuste';
  devedor: EmpresaPagadora;
  credor: EmpresaPagadora;
  valor: Dec;
  data: Data;
  descricao: string;
  /** Ajuste ligado a um pagamento: SUBSTITUI o automático daquele pagamento. */
  pagamento_id: Uuid | null;
  conta_origem: ContaCurta;
  conta_destino: ContaCurta;
  arquivo_id: Uuid | null;
  criado_por: string | null;
  criado_em: Instante;
  cancelado_em: Instante | null;
}

export interface SentidoRepasse { devedor: EmpresaPagadora; credor: EmpresaPagadora; automatico: Dec; ajustes: Dec; aportes?: Dec; bruto: Dec; pago: Dec }
export interface ParRepasse { empresas: [EmpresaPagadora, EmpresaPagadora]; sentidos: SentidoRepasse[]; devedor: EmpresaPagadora | null; credor: EmpresaPagadora | null; saldo: Dec }
export interface EmpresaRepasse { a_receber_bruto: Dec; a_pagar_bruto: Dec; recebido: Dec; pago: Dec; saldo_liquido: Dec; despesas_pagas: Dec }

export interface SaldosEntreEmpresas {
  de: Data | null;
  ate: Data | null;
  rateio: { ambar: Dec; roll: Dec; configurado: boolean };
  inicio_divisao: Data;
  empresas: Record<EmpresaPagadora, EmpresaRepasse>;
  pares: ParRepasse[];
  lancamentos: LancamentoRepasse[];
  acertos_antigos: { id: Uuid; devedor: EmpresaPagadora; credor: EmpresaPagadora; valor: Dec; data: Data; descricao: string }[];
  substituidos: (ItemRessarcimento & { ajuste_id: Uuid; ajuste_valor: Dec; ajuste_devedor: EmpresaPagadora; ajuste_credor: EmpresaPagadora })[];
  /** Aportes entre empresas que geram valor a receber (08/12): o destino deve à origem; já estão nos pares. */
  aportes?: Aporte[];
  pendencias: Ressarcimentos['pendencias'];
  calculo: Ressarcimentos;
}

export interface LancamentoRepasseEntrada {
  tipo: 'pagamento' | 'ajuste';
  devedor: EmpresaPagadora;
  credor: EmpresaPagadora;
  valor: string;
  data: Data;
  descricao: string;
  pagamento_id?: Uuid | null;
  conta_origem_id?: Uuid | null;
  conta_destino_id?: Uuid | null;
  arquivo_id?: Uuid | null;
}

export interface DevolucaoAporte { id: Uuid; valor: Dec; data: Data; descricao: string | null; arquivo_id: Uuid | null; cancelado_em: Instante | null; cancelado_motivo?: string | null; conta_origem: ContaCurta; conta_destino: ContaCurta }
export interface Aporte {
  id: Uuid;
  data: Data;
  valor: Dec;
  descricao: string;
  origem_tipo: 'empresa' | 'socio';
  origem_empresa: EmpresaPagadora | null;
  /** Empresa (código) ou o nome do sócio. */
  origem_nome: string;
  origem_conta: ContaCurta;
  destino_empresa: EmpresaPagadora;
  destino_conta: ContaCurta;
  reembolsavel: boolean;
  vencimento: Data | null;
  devolvido: Dec;
  saldo: Dec;
  situacao: 'a_devolver' | 'parcial' | 'devolvido' | 'nao_reembolsavel' | 'cancelado';
  arquivo_id: Uuid | null;
  criado_por: string | null;
  criado_em: Instante;
  cancelado_em: Instante | null;
  cancelado_motivo: string | null;
  devolucoes: DevolucaoAporte[];
}
export interface ListaAportes { itens: Aporte[]; por_origem?: { origem_tipo: 'empresa' | 'socio'; nome: string; aportado: Dec; devolvido: Dec; a_devolver: Dec }[]; totais: { aportado: Dec; reembolsavel: Dec; devolvido: Dec; a_devolver: Dec } }
export interface AporteEntrada {
  data: Data;
  valor: string;
  origem_tipo: 'empresa' | 'socio';
  origem_empresa?: EmpresaPagadora | null;
  origem_conta_id?: Uuid | null;
  origem_nome?: string | null;
  destino_empresa: EmpresaPagadora;
  destino_conta_id?: Uuid | null;
  reembolsavel: boolean;
  vencimento?: Data | null;
  descricao: string;
  arquivo_id?: Uuid | null;
}

/** `externo` (0060): quem devolveu um ressarcimento (texto, não é empresa do sistema). */
export interface PontaMovimento { empresa: EmpresaPagadora | null; conta: ContaCurta; natureza: NaturezaConta | null; socio?: string | null; externo?: string | null }
export type TipoMovimento = 'despesa_paga' | 'ressarcimento' | 'aporte' | 'devolucao_aporte' | 'repasse' | 'reembolso_socio' | 'transferencia';
export interface MovimentoFinanceiro {
  tipo: TipoMovimento;
  id: Uuid;
  data: Data | null;
  valor: Dec;
  descricao: string;
  de: PontaMovimento;
  para: PontaMovimento;
  despesa_id?: Uuid;
  aporte_id?: Uuid;
  arquivo_id?: Uuid | null;
  categoria?: string | null;
  responsavel?: string;
  reembolsavel?: boolean;
  referencia?: string | null;
  entre_empresas?: boolean;
}
export interface DesembolsoEmpresa {
  despesas_contas_empresa: Dec; despesas_contas_pessoais: Dec; aportes_feitos: Dec; repasses_pagos: Dec; devolucoes_pagas: Dec;
  reembolsos_socios: Dec; transferencias_saida: Dec; total: Dec;
  aportes_recebidos: Dec; repasses_recebidos: Dec; devolucoes_recebidas: Dec; transferencias_entrada: Dec; entradas: Dec;
  /** 0060: ressarcimentos de despesas compartilhadas recebidos (entrada; não é receita). Backend antigo não manda. */
  ressarcimentos_recebidos?: Dec;
}
export interface FluxoFinanceiro {
  de: Data | null;
  ate: Data | null;
  itens: MovimentoFinanceiro[];
  desembolso: { empresas: Record<EmpresaPagadora, DesembolsoEmpresa>; sem_pagador: { quantidade: number; valor: Dec }; socios: { aportado: Dec; devolvido: Dec; reembolsado: Dec } };
  contas: { conta: NonNullable<ContaCurta>; saidas: Dec; entradas: Dec; liquido: Dec; quantidade: number }[];
}

export interface ItemAReceber { origem: 'repasse' | 'aporte' | 'reembolso_socio'; credor: string; devedor: string; valor: Dec; descricao: string; id: Uuid | null; vencimento: Data | null; bruto?: Dec; devolvido?: Dec; data?: Data }
export interface ValoresAReceber { itens: ItemAReceber[]; empresas: Record<EmpresaPagadora, { a_receber: Dec; a_pagar: Dec; liquido: Dec }> }

export interface ItemRevisao {
  pagamento_id: Uuid;
  despesa_id: Uuid;
  descricao: string;
  valor: Dec;
  pago_em: Data | null;
  responsavel: string;
  categoria?: string | null;
  conta: ContaCurta;
  pagador_empresa: EmpresaPagadora | null;
  tratamento?: string | null;
  versao: number | null;
}
export interface GrupoRevisao { quantidade: number; valor: Dec; itens: ItemRevisao[] }
export interface RevisaoRepasses {
  pessoais_a_definir: GrupoRevisao;
  sem_pagador: GrupoRevisao;
  pagador_importado: GrupoRevisao;
  casos: { chave: string; titulo: string; texto: string; pagamento: ItemRevisao; resolvido: boolean }[];
}

export interface ProdutoInterno { eye_product_id: string; nome: string; grupo?: string | null }
export interface ProdutoRapidex { chave: string; nome: string; codigo: string | null; quantidade: string; valor: Dec; pedidos: number; preco_medio: Dec | null; participacao: string | null;
  /** 0056: vínculo explícito com o produto interno (o ranking soma os dois canais nele). */
  produto_interno?: (ProdutoInterno & { vinculado_por?: string | null }) | null;
  /** Nome parecido: só para a pessoa confirmar. */
  sugestoes?: (ProdutoInterno & { score: number })[] }
export interface ProdutosRapidex {
  de: Data;
  ate: Data;
  pedidos: number;
  produtos: ProdutoRapidex[];
  produtos_internos?: ProdutoInterno[];
  adicionais: { grupo: string; nome: string; quantidade: string; itens: string }[];
  conciliacao: { soma_itens: Dec; descontos: Dec; cashback: Dec; taxa_entrega: Dec; estornado: Dec; faturado: Dec; outros: Dec; sem_itens: { pedidos: number; faturado: Dec } };
}

// --- Missão 2 (17/12/2026): revisão em lote ----------------------------------------------------------------------------

export interface PropostaCompetencia {
  despesa_id: string;
  descricao: string;
  valor: string;
  grupo: string | null;
  categoria: string | null;
  origem: string;
  criado_por: string | null;
  pago_em: string | null;
  versao: number;
  competencia_proposta: string | null;
  regra: string;
  confianca: 'alta' | 'media' | 'nenhuma';
  motivo: string;
  lancada_em?: string | null;
  fornecedor?: string | null;
  tem_comprovante?: boolean;
  formas?: string | null;
}

export interface PropostasCompetencia {
  itens: PropostaCompetencia[];
  resumo: Record<string, unknown>;
  aviso: string;
}

export interface ParDuplicidade {
  automatica_id: string;
  automatica: string;
  automatica_origem: string;
  automatica_pago_em: string;
  automatica_comprovante: boolean;
  manual_id: string;
  manual: string;
  manual_pago_em: string;
  manual_comprovante: boolean;
  manual_versao: number;
  valor: string;
  manual_lancada_em: string;
  /** 21/12: por que o par foi apontado (duplicidades.py). Forte = mesmo identificador da transação ou mesmo comprovante. */
  motivo?: string;
  nivel?: 'forte' | 'possivel';
}

/** 21/12: o que o extrato diz de um pagamento (situacao_bancaria.py). `sem_saida` só quando o extrato daquela conta cobre
 *  aquele dia por inteiro; senão é `sem_extrato`. */
export type SituacaoExtrato = 'conferido' | 'parcial' | 'dinheiro' | 'sem_conta' | 'sem_extrato' | 'a_confirmar' | 'sem_saida';
export interface ExtratoPagamento {
  situacao: SituacaoExtrato;
  saida_em: Data | null;
  saida_descricao: string | null;
  conta: string | null;
  valor_conferido: Dec | null;
}

export type TipoPendenciaBanco = 'saida_sem_lancamento' | 'saida_a_decidir' | 'saida_a_confirmar' | 'saida_em_parte' | 'pagamento_sem_saida';
/** GET /pendencias/banco: uma linha por problema (`chave` estável), e os pares possivelmente duplicados. */
export interface PendenciasBanco {
  de: Data;
  ate: Data;
  tem_extrato: boolean;
  itens: {
    chave: string; tipo: TipoPendenciaBanco; data: Data; valor: Dec; falta: Dec; descricao: string | null; conta: string | null;
    movimento_id: Uuid | null; despesa_id: Uuid | null; sugestao: string | null;
  }[];
  /** Quantidades sem o limite da lista. */
  contagem: Partial<Record<TipoPendenciaBanco, number>>;
  total: number;
  duplicidades: ParDuplicidade[];
}

/** GET /contas-bancarias/estado: cada conta com a integração, a última sincronização e os dias cobertos. */
export interface EstadoContasBancarias {
  contas: (ContaBancaria & {
    integracao: { tipo: 'arquivo' | 'stone'; estado: 'manual' | 'desligada' | 'aguardando' | 'ativa' | 'falhando'; ultima_leitura_ok?: Instante | null; lido_ate?: Data | null; falhas_seguidas?: number; ultimo_erro?: string | null };
    ultima_sincronizacao: Instante | null;
    ultimo_formato: string | null;
    cobertura: { de: Data; ate: Data }[];
    saidas_pendentes: number;
  })[];
  historico: {
    via: 'arquivo' | 'api'; id: string; em: Instante; conta: string; formato: string; status: string; novos: number | null; ja_existentes: number | null;
    conflitos: number | null; cobertura_de: Data | null; cobertura_ate: Data | null; erro: string | null;
  }[];
}

/** GET /relatorios/comandas-abertas (vendas/comandas.py): pedidos do dia sem venda depois deles. */
export type ComandasAbertas =
  | { disponivel: false; motivo: string }
  | {
      disponivel: true;
      lido_as: string;
      quantidade: number;
      valor: Dec;
      /** 22/12/2026: sem as que o histórico do número mostra serem da equipe ou dos sócios. */
      de_clientes?: number;
      possiveis_internas?: number;
      valor_clientes?: Dec;
      comandas: { possivel_interna?: boolean; /** 0089: 'manual' = alguém disse de quem é o número; 'historico' = dedução. */ marcacao?: 'manual' | 'historico' | null; /** 24/12: confirmada (alguém marcou) ou só indício (nome escrito no pedido). */ pessoa?: { nome: string | null; tipo: 'funcionario' | 'socio' | null; situacao: 'confirmada' | 'indicio' } | null; descricao?: string | null; comanda: string; aberta_desde: string; minutos: number; pedidos: number; valor: Dec; atendente: string | null; itens: { produto: string; quantidade: Dec }[] }[];
      aviso: string;
    };

// --- 0093: planejamento e caixa físico -----------------------------------------------------------
type Cenarios<T> = Record<'conservador' | 'provavel' | 'otimista', T>;
export interface PrevisaoCaixa {
  de: string; ate: string; dias: number;
  contas_a_pagar: { total: string; vencidas: string; confirmadas: string; a_confirmar: string; previstas: string };
  compras_estimadas: { total: string };
  /** 28/12: o que se repete e ninguém cadastrou; já entra na sobra ou falta. */
  contas_provaveis?: { total: string; itens: { descricao: string; valor: string; vencimento: string; base: string }[] };
  conferir?: string[];
  a_receber: { total: string };
  saldo_informado: string | null;
  resultado: Cenarios<{ vendas: string; sobra_ou_falta: string; saldo_no_fim: string | null }> | null;
  limites: string[];
}
export interface CentralPagamentos {
  contas: {
    despesa_id: string; descricao: string; quando: 'vencida' | 'hoje' | 'proxima'; vencimento: string; pago: string; saldo: string;
    situacao: string; parcela: string | null; favorecido: string | null; forma_habitual: string | null; faltando: string[];
    pessoas: { nome: string; total: string; motivos: string[] }[];
  }[];
  totais: { vencida: string; hoje: string; proxima: string; necessario: string };
}
export interface CartaoDivergente { nsu: string; dia: string; comanda: string | null; bruto?: string; na_venda?: string; devolvido?: string }
interface ResumoCartoes {
  cobrancas: number; bruto: string; taxa: string; taxa_percentual: string | null; avisos: string[];
  a_receber_a_vista: { dia: string; cobrancas: number; valor: string }[];
}
export interface ConferenciaCartoes {
  de: string; ate: string; regra: string;
  stone: ResumoCartoes & {
    situacao: 'sem_arquivo' | 'parcial' | 'completo'; dias_sem_arquivo: string[]; conferidas: number;
    divergencias: Record<'cobrada_sem_venda' | 'valor_diferente' | 'devolvida_com_venda_valida' | 'venda_sem_cobranca', CartaoDivergente[]> & { devolucao_parcial?: CartaoDivergente[] };
  };
  mercado_pago: ResumoCartoes & { situacao: 'sem_arquivo' | 'com_arquivo'; sem_pedido_correspondente: { id_externo: string; dia: string; bruto: string }[] };
}
export interface CaixaFisico {
  saldo_esperado: string | null; aviso: string;
  /** 0097: sangria do mesmo valor e dia de uma despesa em dinheiro (backend antigo não manda). */
  conferir?: { movimento_id: string; texto: string }[];
  turnos: { dia: string; turno: string; vendas: number; dinheiro: string; cartao: string; outros: string; total: string }[];
  divergencias: { tipo: 'diferenca' | 'sem_fechamento'; dia: string; momento?: string; diferenca?: string }[];
  desde_a_contagem: { id?: string; origem?: string; dia: string; descricao: string; valor: string; sinal: number; fora_do_caixa?: string | null }[];
  lancadas_depois_da_contagem: { dia: string; descricao: string; valor: string }[];
  contagens: { id: string; dia: string; momento: string; valor_contado: string; valor_esperado: string | null; diferenca: string | null; responsavel: string; observacao: string | null; cedulas?: Record<string, number> | null }[];
}
