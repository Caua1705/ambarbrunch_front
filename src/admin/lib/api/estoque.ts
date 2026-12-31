// Estoque e Visão Geral — rotas reais /admin/estoque* e /admin/visao-geral*. Formatos conferidos no código do backend
// (app/modulos/estoque/api_admin.py, api_compras.py, api_fichas.py, api_analises.py). A ponte do painel acrescenta
// `?unidade=` em toda consulta; no envio de arquivo (multipart) o backend lê a unidade do FORMULÁRIO, então ela vai lá.
import { pedir, novaChave } from './cliente';
import type { Pagina, Cursor } from '../tipos/comum';
import type { EstoqueOperacao, PreparoLista, Setor, UnidadeCusto,
  CompraDetalhe, CompraLista, CompraManualEntrada, ConfirmacaoCompra, DespesaDaCompra, FichaDetalhe, FichaLista, FichaSalva, Insumo, InsumoCadastro,
  InsumoDetalhe, MovimentoEstoque, ResolucaoItem, ResumoEstoque, SugestaoInsumo, ProdutoAnalise, Ruptura, Reposicao, PedidoCompra, PedidoCompraEntrada, Cardapio,
  FornecedoresAnalise, CmvAnalise, SugestaoInventario, Inventario, InventarioResumo, ContagemItem, FechamentoInventario, UnidadeBase, EtapaCompra,
  CancelamentoEstoque, SituacaoCancelamento, DecisaoCancelamento, EscopoInventario, StatusInventario, AjusteSaldo, MotivoAjuste, MotivoDiferenca,
  InsumoCriado, OpcaoInsumo, InsumoSemelhante, Correspondencia, VinculosCardapio, CardapioComercial, EdicaoCardapio, SincronizacaoCardapio, ConsumoInterno } from '../tipos/estoque';
import type { VisaoGeral, RadarInsight } from '../tipos/visao-geral';

export type FiltroInsumos = { busca?: string; situacao?: 'abaixo_minimo' | 'negativo' | 'inativo'; tipo?: 'comprado' | 'preparo'; categoria?: string; limite?: number; deslocamento?: number };

export const estoque = {
  resumo: () => pedir<ResumoEstoque>('estoque/resumo'),
  // Insumos (catálogo e edição: estoque.editar; leitura e perda: estoque.visualizar)
  insumos: (q: FiltroInsumos = {}) => pedir<Pagina<Insumo>>('estoque/insumos', { query: { limite: 200, ...q } }),
  insumo: (id: string) => pedir<InsumoDetalhe>(`estoque/insumos/${id}`),
  /** 0028: `quantidade_inicial` e `custo_unitario_inicial` gravam a abertura na MESMA transação (`abertura` na resposta);
   *  custo sem quantidade > 0 → 422 `custo_sem_entrada`. O backend anterior ignora os dois (a resposta vem sem
   *  `abertura`): quem chama confere a chave antes de achar que gravou. */
  criarInsumo: (
    i: { nome: string; unidade_base: UnidadeBase; tipo?: 'comprado' | 'preparo'; controle_preparo?: 'explodir' | 'lote' | null; categoria?: string | null; estoque_minimo?: string | null; estoque_ideal?: string | null; quantidade_inicial?: string; custo_unitario_inicial?: string },
    chave = novaChave(),
  ) => pedir<InsumoCriado>('estoque/insumos', { metodo: 'POST', corpo: i, idempotencia: chave }),
  /** Missão 3: vários de uma vez. Sem `confirmar` só a prévia; com, cria numa transação (semelhante só com ciência). */
  insumosLote: (itens: { nome: string; unidade_base: UnidadeBase; categoria?: string | null; estoque_minimo?: string | null; ciente_semelhante?: boolean }[], confirmar = false) =>
    pedir<{ criados: number; linhas: { linha: number; nome: string; unidade_base: UnidadeBase; situacao: 'novo' | 'semelhante' | 'ja_existe' | 'repetido_na_lista' | 'invalido' | 'criado'; mensagem?: string; semelhantes?: { nome: string }[] }[] }>(
      'estoque/insumos/lote', { metodo: 'POST', corpo: { itens, confirmar } }),
  /** Campos omitidos não mudam; `estoque_ideal: null` LIMPA o ideal (0028); os campos de reposição também aceitam null (0087). */
  alterarInsumo: (id: string, i: { versao: number; nome?: string; categoria?: string; estoque_minimo?: string; estoque_ideal?: string | null; controle_preparo?: 'explodir' | 'lote'; prazo_reposicao_dias?: number; ativo?: boolean; setor?: Setor } & Partial<Pick<InsumoCadastro, 'estoque_seguranca' | 'perfil_reposicao' | 'validade_dias' | 'dias_entrega' | 'frequencia_entrega_dias' | 'fornecedor_id' | 'unidade_compra' | 'fator_compra' | 'compra_minima'>>) =>
    pedir<InsumoCadastro>(`estoque/insumos/${id}`, { metodo: 'PATCH', corpo: i }),
  /** Combobox (0028): acha pelo nome e pelos textos de nota já confirmados. Backend anterior: 404 de rota. */
  opcoesInsumo: (busca: string, limite = 50) => pedir<OpcaoInsumo[]>('estoque/insumos/opcoes', { query: { busca: busca || undefined, limite } }),
  /** Antes de cadastrar: ativos que parecem o mesmo (só aviso, 0028). */
  semelhantes: (nome: string, unidade_base: UnidadeBase) => pedir<InsumoSemelhante[]>('estoque/insumos/semelhantes', { query: { nome, unidade_base } }),
  /** Motor de correspondência para um item lido (0028): candidatos ordenados; nada é confirmado sozinho. */
  candidatosItem: (compraId: string, itemId: string) => pedir<Correspondencia>(`estoque/compras/${compraId}/itens/${itemId}/candidatos`),
  /** Produto do PDV × catálogo oficial (0028). */
  vinculosCardapio: () => pedir<VinculosCardapio>('estoque/vinculos-cardapio'),
  /** Vínculo explícito (null desfaz). 422 catalogo_item_inexistente · 409 catalogo_ja_vinculado · 422 taxa_de_servico. */
  vincularCatalogo: (eyeProductId: string, catalogo_item_id: string | null) =>
    pedir<{ eye_product_id: string; catalogo_item_id: string | null; vinculado_em: string | null }>(`estoque/fichas/produto/${encodeURIComponent(eyeProductId)}/catalogo`, { metodo: 'PUT', corpo: { catalogo_item_id } }),
  /** 0057 — Configurações → Cardápio: catálogo comercial com preço da Eyemobile, disponibilidade, visibilidade e vínculo. */
  cardapioComercial: (busca?: string) => pedir<CardapioComercial>('estoque/cardapio-comercial', { query: { busca: busca || undefined } }),
  /** Só o que veio muda; preço não (vem da Eyemobile). `categoria` renomeia o grupo inteiro. */
  editarCardapio: (chave: string, mudancas: EdicaoCardapio) =>
    pedir<{ chave: string; mudou: boolean; campos?: string[] }>(`estoque/cardapio-comercial/${encodeURIComponent(chave)}`, { metodo: 'PATCH', corpo: mudancas }),
  /** Sincronizar agora (só GET na Eyemobile). 409 `sincronizacao_desligada` enquanto AMBAR_EYEMOBILE_CARDAPIO_ATIVO=false. */
  sincronizarCardapio: () => pedir<{ ok: boolean; lidos: number; precos_atualizados: number; identidades_suspensas: number; precos_divergentes: string[]; erros: string[]; sincronizacao: SincronizacaoCardapio }>('estoque/cardapio-comercial/sincronizar', { metodo: 'POST' }),
  /** 0059: `aprovar` = usa a foto da Eyemobile (uma ou várias); `manter` = fica a atual e esta não pede mais decisão. */
  decidirFotos: (acao: 'aprovar' | 'manter', chaves: string[]) =>
    pedir<{ acao: string; feitas: string[]; ignoradas: { chave: string; motivo: string }[] }>('estoque/cardapio-comercial/fotos', { metodo: 'POST', corpo: { acao, chaves } }),
  /** 0059: rascunho → item do cardápio (visível) numa categoria existente, com vínculo. 409 `nome_ja_no_catalogo` · `ja_vinculado` · `rascunho_descartado`. */
  publicarRascunho: (eyeProductId: string, corpo: { categoria: string; nome: string; descricao: string | null; usar_foto: boolean }) =>
    pedir<{ chave: string; eye_product_id: string }>(`estoque/cardapio-comercial/rascunhos/${encodeURIComponent(eyeProductId)}/publicar`, { metodo: 'POST', corpo }),
  descartarRascunho: (eyeProductId: string, descartar: boolean) =>
    pedir<{ eye_product_id: string; mudou: boolean }>(`estoque/cardapio-comercial/rascunhos/${encodeURIComponent(eyeProductId)}/descartar`, { metodo: 'POST', corpo: { descartar } }),
  /** Revalida a identidade do id da Eyemobile (tira a suspensão). Sem nome: o nome atual do cadastro. */
  validarIdentidade: (eyeProductId: string, nome?: string) =>
    pedir<{ eye_product_id: string; situacao: string; nome: string | null }>(`estoque/fichas/produto/${encodeURIComponent(eyeProductId)}/identidade`, { metodo: 'POST', corpo: { nome: nome || null } }),
  movimentos: (id: string, antes_de?: number) => pedir<Cursor<MovimentoEstoque>>(`estoque/insumos/${id}/movimentos`, { query: { antes_de, limite: 30 } }),
  /** O que o sistema sugeriria para uma descrição da nota: UM objeto (insumo_id null = sem sugestão). */
  sugestaoInsumo: (texto: string, unidade_fiscal?: string, fornecedor_id?: string | null) =>
    pedir<SugestaoInsumo>('estoque/insumos-sugestoes', { query: { texto, unidade_fiscal, fornecedor_id } }),
  /** Saída manual. `uso_interno` (backend 02/11) sai do estoque sem contar como perda; o backend anterior recusa (422).
   *  `ocorreu_em` opcional (padrão: agora). */
  registrarPerda: (p: { insumo_id: string; quantidade: string; motivo: 'vencido' | 'quebra' | 'preparo' | 'desperdicio' | 'uso_interno' | 'alimentacao_equipe' | 'outro'; observacao?: string; ocorreu_em?: string }, chave = novaChave()) =>
    pedir<MovimentoEstoque>('estoque/perdas', { metodo: 'POST', corpo: p, idempotencia: chave }),
  /** Ajuste avulso com motivo (backend 02/11): saldo anterior, novo, diferença e responsável. Backend anterior: 404. */
  ajustar: (a: { insumo_id: string; quantidade: string; motivo: MotivoAjuste; observacao?: string; custo_unitario?: string }, chave = novaChave()) =>
    pedir<AjusteSaldo>('estoque/ajustes', { metodo: 'POST', corpo: a, idempotencia: chave }),
  // Contagem (inventário): no máximo uma aberta por unidade; 409 inventario_aberto traz dados.inventario_id
  sugestaoInventario: () => pedir<SugestaoInventario[]>('estoque/inventarios/sugestao'),
  inventarios: (q: { status?: StatusInventario; limite?: number } = {}) => pedir<InventarioResumo[]>('estoque/inventarios', { query: { limite: 20, ...q } }),
  abrirInventario: (escopo: EscopoInventario, insumos?: string[]) => pedir<Inventario>('estoque/inventarios', { metodo: 'POST', corpo: { escopo, insumos: insumos ?? null } }),
  inventario: (id: string) => pedir<Inventario>(`estoque/inventarios/${id}`),
  /** `quantidade` null apaga (volta a não contado). `visto` = o que a tela mostrava: 409 `contado_em_outro_aparelho` se já mudou. */
  contar: (id: string, insumoId: string, quantidade: string | null, extra: { visto: string | null; ha_segundos: number }) => pedir<ContagemItem>(`estoque/inventarios/${id}/itens/${insumoId}`, { metodo: 'PUT', corpo: { quantidade, ...extra } }),
  fecharInventario: (id: string) => pedir<FechamentoInventario>(`estoque/inventarios/${id}/fechar`, { metodo: 'POST' }),
  cancelarInventario: (id: string) => pedir<{ id: string; status: StatusInventario }>(`estoque/inventarios/${id}/cancelar`, { metodo: 'POST' }),
  // Compras (conferir: estoque.conferir; cancelar: estoque.editar)
  compras: (q: { etapa?: EtapaCompra; fila?: 'pendentes' | 'historico'; historico?: boolean; fornecedor_id?: string; de?: string; ate?: string; limite?: number; deslocamento?: number }) => pedir<Pagina<CompraLista>>('estoque/compras', { query: { limite: 100, ...q } }),
  compra: (id: string) => pedir<CompraDetalhe>(`estoque/compras/${id}`),
  enviarNota: (arquivo: File, unidade?: string | null) => {
    const f = new FormData();
    f.set('arquivo', arquivo);
    if (unidade) f.set('unidade', unidade);
    return pedir<{ id: string; etapa: EtapaCompra; ja_existia: boolean }>('estoque/compras', { metodo: 'POST', formulario: f });
  },
  /** 201 com a compra inteira (mesmo formato do detalhe). */
  compraManual: (c: CompraManualEntrada, chave = novaChave()) => pedir<CompraDetalhe>('estoque/compras/manual', { metodo: 'POST', corpo: c, idempotencia: chave }),
  /** Compra em conferência sem itens da nota (ex.: veio do comprovante do Pix) ou rascunho digitado: refazer devolve a
   *  compra que substituiu o rascunho (`id` novo). Itens lidos da nota: 409 compra_ja_lida. */
  preencherManual: (id: string, c: CompraManualEntrada & { versao: number }) => pedir<CompraDetalhe>(`estoque/compras/${id}/manual`, { metodo: 'PUT', corpo: c }),
  /** Nota fiscal da compra pendente de um pagamento, enviada no painel: nasce a compra da nota (`id`), que confere o MESMO
   *  pagamento (nenhuma despesa nova); a pendência anterior é cancelada. */
  anexarNota: (id: string, arquivo: File) => {
    const f = new FormData();
    f.set('arquivo', arquivo);
    return pedir<{ id: string; etapa: EtapaCompra; substitui: string; ja_existia: boolean }>(`estoque/compras/${id}/nota`, { metodo: 'POST', formulario: f });
  },
  resolverItem: (compraId: string, itemId: string, r: ResolucaoItem) => pedir<CompraDetalhe>(`estoque/compras/${compraId}/itens/${itemId}`, { metodo: 'PATCH', corpo: r }),
  confirmarCompra: (id: string, c: { versao: number; recebida_em?: string; /** Chegou no dia de uma contagem: já estava na prateleira contada? (409 recebida_no_dia_da_contagem) */ ja_contada?: boolean; despesa?: DespesaDaCompra; motivo_divergencia?: string; diferenca_financeira?: { motivo: MotivoDiferenca; observacao: string } }) => pedir<ConfirmacaoCompra>(`estoque/compras/${id}/confirmar`, { metodo: 'POST', corpo: c }),
  /** 0088: tira da fila sem cancelar nem mexer no Financeiro; reabrir devolve. */
  arquivarCompra: (id: string, motivo: string) => pedir<CompraDetalhe>(`estoque/compras/${id}/arquivar`, { metodo: 'POST', corpo: { motivo } }),
  reabrirCompra: (id: string) => pedir<CompraDetalhe>(`estoque/compras/${id}/reabrir`, { metodo: 'POST' }),
  cancelarCompra: (id: string, motivo: string) => pedir<CompraDetalhe>(`estoque/compras/${id}/cancelar`, { metodo: 'POST', corpo: { motivo } }),
  /** 19/12/2026: desfaz só a CONFERÊNCIA de uma compra confirmada (estorna as entradas, devolve custo e aprendizado da
   *  confirmação, cancela a conta da compra) e a compra volta a "aguardando conferência" com os itens lidos. 409
   *  tem_pagamento se a conta da compra já foi paga (estorne no Financeiro antes). */
  desfazerConferencia: (id: string, motivo: string) => pedir<CompraDetalhe>(`estoque/compras/${id}/desfazer-conferencia`, { metodo: 'POST', corpo: { motivo } }),
  /** Liga à pendência uma das notas guardadas do grupo Financeiro (sem novo envio): nasce a compra da nota (`id`), que
   *  confere o MESMO pagamento. 409 nota_nao_confere se a nota não bate (dia e total). */
  ligarNotaGuardada: (id: string, comprovanteId: string) => pedir<{ id: string; etapa: EtapaCompra; substitui: string }>(`estoque/compras/${id}/nota-guardada`, { metodo: 'POST', corpo: { comprovante_id: comprovanteId } }),
  /** Nota do grupo ligada à compra errada (antes de confirmar): a compra da nota é cancelada, a pendência volta e a nota
   *  fica guardada de novo. Devolve a pendência (`id` novo). */
  desligarNota: (id: string, motivo: string) => pedir<CompraDetalhe>(`estoque/compras/${id}/desligar-nota`, { metodo: 'POST', corpo: { motivo } }),
  /** Confirma de uma vez as sugestões confiáveis; nada entra no estoque aqui. */
  confirmarSugestoes: (id: string, versao: number) => pedir<CompraDetalhe>(`estoque/compras/${id}/confirmar-sugestoes`, { metodo: 'POST', corpo: { versao } }),
  /** Lê de novo (falhou ou ficou sem itens): nasce uma compra NOVA (`id`), a antiga é cancelada. */
  reprocessar: (id: string) => pedir<{ id: string; etapa: EtapaCompra; substitui: string }>(`estoque/compras/${id}/reprocessar`, { metodo: 'POST' }),
  // Fichas técnicas (estoque.editar)
  /** `incluir_sem_venda` (0028): também os produtos do cardápio da loja e os que já têm ficha. O backend anterior ignora. */
  fichas: (situacao: 'sem_ficha' | 'com_ficha' | 'todas' = 'todas', dias = 30, incluir_sem_venda = false) =>
    pedir<FichaLista[]>('estoque/fichas', { query: { situacao, dias, ...(incluir_sem_venda ? { incluir_sem_venda: true } : {}) } }),
  /** 0098: o que é feito na casa, com a situação da receita e onde é usado. */
  preparos: () => pedir<PreparoLista[]>('estoque/preparos'),
  /** 0098: custo à mão; a quantidade em estoque não muda. */
  informarCusto: (id: string, c: { preco: string; quantidade: string; unidade: UnidadeCusto }, chave: string) =>
    pedir<{ id: string }>(`estoque/insumos/${id}/custo`, { metodo: 'POST', corpo: c, idempotencia: chave }),
  /** 0098: comprado ↔ produção, no mesmo cadastro. */
  mudarTipo: (id: string, versao: number, tipo: 'comprado' | 'preparo') => pedir<{ id: string }>(`estoque/insumos/${id}/tipo`, { metodo: 'POST', corpo: { versao, tipo } }),
  /** 0098: só o preço dos itens conferidos; nada entra no estoque nem muda no Financeiro. */
  aproveitarCusto: (id: string, versao: number) =>
    pedir<{ custos: number; aplicados: number; itens_abertos: number; arquivada: boolean }>(`estoque/compras/${id}/aproveitar-custo`, { metodo: 'POST', corpo: { versao } }),
  ficha: (alvo: 'produto' | 'preparo', id: string) => pedir<FichaDetalhe>(`estoque/fichas/${alvo}/${id}`),
  salvarFicha: (alvo: 'produto' | 'preparo', id: string, f: { rendimento: string | null; itens: { insumo_id: string; quantidade: string; perda_percentual?: string; opcional?: boolean; substitui_insumo_id?: string; mesma_quantidade?: boolean }[]; observacao?: string; incompleta?: boolean }) =>
    pedir<FichaSalva>(`estoque/fichas/${alvo}/${id}`, { metodo: 'PUT', corpo: f }),
  // Vendas canceladas depois da baixa (estoque.visualizar). Sem `situacao` o backend usa "pendente".
  cancelamentos: (situacao: SituacaoCancelamento = 'pendente', limite = 100, deslocamento = 0) =>
    pedir<Pagina<CancelamentoEstoque>>('estoque/cancelamentos', { query: { situacao, limite, deslocamento } }),
  resolverCancelamento: (id: string, versao: number, decisao: DecisaoCancelamento, observacao?: string) =>
    pedir<CancelamentoEstoque>(`estoque/cancelamentos/${id}/resolver`, { metodo: 'POST', corpo: { versao, decisao, ...(observacao ? { observacao } : {}) } }),
  // Análises (estoque.visualizar)
  // consolidado (0055): também os itens do Rapidex (delivery e retirada), cada um com a sua `fonte` (ranking da Visão Geral).
  produtos: (de: string, ate: string, ordenar: 'receita' | 'quantidade' | 'contribuicao' | 'margem' = 'receita', consolidado = false) =>
    pedir<ProdutoAnalise[]>('estoque/analises/produtos', { query: { de, ate, ordenar, ...(consolidado ? { consolidado: true } : {}) } }),
  cmv: (mes: string) => pedir<CmvAnalise>('estoque/analises/cmv', { query: { mes } }),
  cardapio: (de: string, ate: string, q: { grupo?: string; minimo_vendas?: number } = {}) => pedir<Cardapio>('estoque/analises/cardapio', { query: { de, ate, ...q } }),
  fornecedores: (de: string, ate: string, insumo_id?: string) => pedir<FornecedoresAnalise>('estoque/analises/fornecedores', { query: { de, ate, insumo_id } }),
  ruptura: () => pedir<Ruptura>('estoque/analises/ruptura'),
  /** E4: alimentação da equipe, uso interno, perdas por motivo e consumo de funcionário (backend 17/12; antes: 404). */
  consumoInterno: (de: string, ate: string) => pedir<ConsumoInterno>('estoque/analises/consumo-interno', { query: { de, ate } }),
  // Reposição e pedidos (0087): recomendação e registro do que foi pedido. Nada compra, paga ou envia mensagem.
  reposicaoDoDia: (semana = false) => pedir<Reposicao>('estoque/reposicao', { query: { semana: semana || undefined } }),
  criarPedido: (p: PedidoCompraEntrada, chave = novaChave()) => pedir<PedidoCompra>('estoque/pedidos', { metodo: 'POST', corpo: p, idempotencia: chave }),
  receberPedido: (id: string, versao: number, itens: { insumo_id: string; quantidade_recebida: string }[]) =>
    pedir<PedidoCompra>(`estoque/pedidos/${id}/receber`, { metodo: 'POST', corpo: { versao, itens } }),
  cancelarPedido: (id: string, versao: number, motivo: string) => pedir<PedidoCompra>(`estoque/pedidos/${id}/cancelar`, { metodo: 'POST', corpo: { versao, motivo } }),
};

/** Estoque no tablet (0088): registrar produção, perda e contagem com `estoque.operar`. Repetir com a MESMA chave não grava duas vezes. */
export const estoqueTablet = {
  tela: () => pedir<EstoqueOperacao>('estoque/operacao'),
  produzir: (p: { preparo_id: string; receitas?: string; rendeu: string; ingredientes: { insumo_id: string; quantidade: string }[]; responsavel: string; observacao?: string; ciente_repetida?: boolean }, chave: string) =>
    pedir<{ id: string }>('estoque/operacao/producoes', { metodo: 'POST', corpo: p, idempotencia: chave }),
  perder: (p: { insumo_id: string; quantidade: string; motivo: string; responsavel: string; observacao?: string }, chave: string) =>
    pedir<{ id: number }>('estoque/operacao/perdas', { metodo: 'POST', corpo: p, idempotencia: chave }),
  contar: (p: { itens: { insumo_id: string; quantidade: string; ha_segundos: number }[]; responsavel: string; area?: 'bar' | 'cozinha' }, chave: string) =>
    pedir<{ id: string; itens: number }>('estoque/operacao/contagens', { metodo: 'POST', corpo: p, idempotencia: chave }),
};

export const visaoGeral = {
  obter: () => pedir<VisaoGeral>('visao-geral'),
  radar: () => pedir<Pagina<RadarInsight>>('visao-geral/radar', { query: { status: 'abertos', limite: 20 } }),
  statusRadar: (id: number, status: RadarInsight['status']) => pedir<RadarInsight>(`visao-geral/radar/${id}/status`, { metodo: 'POST', corpo: { status } }),
};
