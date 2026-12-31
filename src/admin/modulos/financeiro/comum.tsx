// Rótulos e utilidades do Financeiro, comuns às abas.
import { createContext } from 'preact';
import { Landmark } from 'lucide-preact';
import { useContext } from 'preact/hooks';
import { useConsulta, invalidar } from '../../lib/consulta';
import { dataCurta } from '../../lib/formato';
import { financeiro } from '../../lib/api/financeiro';
import { Situacao, Etiqueta, type Tom } from '../../ui/base';
import type { Categoria, NivelQualidade, Qualidade, SituacaoConta, EstadoConciliacao, FormaPagamento, NivelConciliacao, TipoDocumento, SituacaoExtrato, ExtratoPagamento } from '../../lib/tipos/financeiro';
import { ErroApi } from '../../lib/api/cliente';
import { avisar, avisarErro } from '../../ui/camadas';
import type { Papel, Usuario, Unidade } from '../../lib/sessao';

// Permissões do Financeiro como o backend decide (GET /admin/auth/me → usuario.permissoes). Sem a lista (demonstração,
// sessão antiga), vale o espelho da matriz do backend (app/modulos/usuarios/permissoes.py). Só esconde o que a pessoa
// não pode usar: quem decide é a rota (403).
export type PermissaoFinanceiro = 'financeiro.visualizar' | 'financeiro.lancar' | 'financeiro.conciliar' | 'financeiro.ver_societario' | 'financeiro.configurar';
const ESPELHO: Record<Papel, PermissaoFinanceiro[]> = {
  admin: ['financeiro.visualizar', 'financeiro.lancar', 'financeiro.conciliar', 'financeiro.ver_societario', 'financeiro.configurar'],
  gerente: ['financeiro.visualizar', 'financeiro.lancar', 'financeiro.conciliar'],
  operador: [],
};
export function temPermissao(usuario: Usuario, p: PermissaoFinanceiro): boolean {
  return usuario.permissoes ? usuario.permissoes.includes(p) : ESPELHO[usuario.papel].includes(p);
}

/** Usuário da sessão para as partes do módulo que não recebem o contexto (seletores, gavetas). */
export const UsuarioFinanceiro = createContext<Usuario | null>(null);
/** Permissão do Financeiro no componente (fora do provedor: nega). */
export function usePermissao(p: PermissaoFinanceiro): boolean {
  const u = useContext(UsuarioFinanceiro);
  return !!u && temPermissao(u, p);
}

export const atualizarFinanceiro = () => invalidar('financeiro');

/** Erro de ação: 409 conflito_versao recarrega os dados antes de avisar. */
export function avisarFalha(e: unknown) {
  if (e instanceof ErroApi && e.tipo === 'conflito') atualizarFinanceiro();
  avisarErro(e);
}
export { avisar };

export const ORIGEM: Record<string, string> = {
  painel: 'Painel',
  julia: 'Júlia',
  compra: 'Compra',
  recorrencia: 'Conta fixa',
  extrato: 'Extrato',
  eyemobile: 'PDV',
};

export const TIPO_LANCAMENTO: Record<string, string> = {
  venda_dia: 'Vendas do PDV',
  despesa: 'Despesa',
  pagamento: 'Pagamento',
  outra_receita: 'Outra receita',
};

export function SituacaoLancamento({ status, tipo }: { status: string; tipo: string }) {
  if (status === 'em_revisao') return <Situacao tom="atencao" destaque>Para revisar</Situacao>;
  if (status === 'cancelada') return <Situacao tom="apagado">Cancelada</Situacao>;
  if (status === 'estornado') return <Situacao tom="apagado">Estornado</Situacao>;
  if (tipo === 'pagamento') return <Situacao tom="ok">Pago</Situacao>;
  if (tipo === 'venda_dia') return <Situacao tom="ok">Sincronizada</Situacao>;
  return <Situacao tom="ok">Confirmada</Situacao>;
}

export const QUALIDADE: Record<NivelQualidade, { rotulo: string; tom: Tom; explicacao: string }> = {
  completo: { rotulo: 'Completo', tom: 'ok', explicacao: 'Todos os dados do período estão lançados e conferidos.' },
  parcial: { rotulo: 'Parcial', tom: 'atencao', explicacao: 'Faltam dados: o número pode mudar.' },
  estimado: { rotulo: 'Estimado', tom: 'atencao', explicacao: 'Parte do cálculo usa estimativas.' },
  indisponivel: { rotulo: 'Indisponível', tom: 'apagado', explicacao: 'Não há dados suficientes para calcular.' },
};

export function SeloQualidade({ q }: { q: NivelQualidade }) {
  const x = QUALIDADE[q] ?? QUALIDADE.indisponivel;
  return <Etiqueta tom={x.tom === 'apagado' ? 'neutro' : x.tom}>{x.rotulo}</Etiqueta>;
}

export function MotivosQualidade({ q }: { q: Qualidade }) {
  if (!q.motivos.length) return null;
  return (
    <ul class="fraco" style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
      {q.motivos.map((m) => (
        <li key={m.codigo}>{m.texto}</li>
      ))}
    </ul>
  );
}

export const SITUACAO_CONTA: Record<SituacaoConta, { rotulo: string; tom: Tom; destaque?: boolean }> = {
  vencida: { rotulo: 'Vencida', tom: 'perigo', destaque: true },
  vence_hoje: { rotulo: 'A pagar · hoje', tom: 'atencao', destaque: true },
  parcial: { rotulo: 'Parcialmente paga', tom: 'info' },
  a_vencer: { rotulo: 'A pagar', tom: 'neutro' },
  paga: { rotulo: 'Paga', tom: 'ok' },
  cancelada: { rotulo: 'Cancelada', tom: 'apagado' },
};

export const ESTADO_CONCILIACAO: Record<EstadoConciliacao, { rotulo: string; tom: Tom }> = {
  sem_contas: { rotulo: 'Nenhuma conta bancária cadastrada', tom: 'apagado' },
  nao_conferido: { rotulo: 'Extrato não importado', tom: 'atencao' },
  parcial: { rotulo: 'Extrato incompleto', tom: 'atencao' },
  aguardando_revisao: { rotulo: 'Movimentos para conferir', tom: 'atencao' },
  integral_informado: { rotulo: 'Pronto para conciliar', tom: 'info' },
  conciliado: { rotulo: 'Conciliado', tom: 'ok' },
  reaberto: { rotulo: 'Reaberto', tom: 'atencao' },
};

export const FORMAS: { valor: FormaPagamento; rotulo: string }[] = [
  { valor: 'pix', rotulo: 'Pix' },
  { valor: 'boleto', rotulo: 'Boleto' },
  { valor: 'cartao', rotulo: 'Cartão' },
  { valor: 'transferencia', rotulo: 'Transferência' },
  { valor: 'debito_automatico', rotulo: 'Débito automático' },
  { valor: 'dinheiro', rotulo: 'Dinheiro' },
  { valor: 'outro', rotulo: 'Outro' },
];

/** 21/12: a situação do banco no próprio pagamento (não há tela só de conciliação). Na lista, só o conferido
 *  (discreto) e o que pede atenção; a explicação completa de cada pagamento fica no detalhe da despesa. */
const EXTRATO: Record<SituacaoExtrato, { texto: string; atencao?: boolean }> = {
  conferido: { texto: 'Conferido no extrato' },
  parcial: { texto: 'Conferido em parte', atencao: true },
  a_confirmar: { texto: 'Extrato a confirmar', atencao: true },
  sem_saida: { texto: 'Sem saída no banco', atencao: true },
  sem_extrato: { texto: 'Extrato deste dia não importado' },
  sem_conta: { texto: 'Conta pagadora não informada' },
  dinheiro: { texto: 'Pago em dinheiro: não passa pelo banco' },
};
export function textoExtrato(x: ExtratoPagamento): string {
  const base = EXTRATO[x.situacao]?.texto ?? x.situacao;
  return x.situacao === 'conferido' && x.saida_em ? `${base}: saída de ${dataCurta(x.saida_em)}${x.conta ? `, ${x.conta}` : ''}` : base;
}
export function ExtratoDoPagamento({ x }: { x: ExtratoPagamento | null | undefined }) {
  if (!x || !EXTRATO[x.situacao]) return null;
  if (EXTRATO[x.situacao].atencao) return <span class="fin-extrato fin-extrato--atencao">{EXTRATO[x.situacao].texto}</span>;
  if (x.situacao !== 'conferido') return null;
  return <span class="fin-extrato" title={textoExtrato(x)}><Landmark aria-hidden="true" /> no extrato</span>;
}

export const NIVEL: Record<NivelConciliacao, { rotulo: string; tom: Tom; ordem: number }> = {
  conflito: { rotulo: 'Possível duplicidade', tom: 'perigo', ordem: 0 },
  forte: { rotulo: 'Sugestão forte', tom: 'ok', ordem: 1 },
  ambigua: { rotulo: 'Mais de uma opção', tom: 'atencao', ordem: 2 },
  possivel: { rotulo: 'Possível correspondência', tom: 'info', ordem: 3 },
  classificacao_pendente: { rotulo: 'Classificar', tom: 'atencao', ordem: 4 },
  sem_correspondencia: { rotulo: 'Sem registro', tom: 'atencao', ordem: 5 },
  vinculo_confirmado: { rotulo: 'Conciliada', tom: 'ok', ordem: 6 },
  duplicado: { rotulo: 'Duplicada', tom: 'apagado', ordem: 7 },
};

export const EVIDENCIA: Record<string, string> = {
  mesmo_beneficiario: 'Mesmo beneficiário (CNPJ/CPF)',
  valor_exato: 'Valor exato',
  identificador_da_transacao: 'Identificador da transação',
  mesma_linha_digitavel: 'Mesma linha digitável do boleto',
  sem_boleto_a_conferir: 'Sem boleto para conferir',
  obrigacao_definida: 'Conta com valor definido',
};

export const MOTIVO_REVISAO: Record<string, string> = {
  categoria_a_classificar: 'Sem categoria',
  acima_do_limite: 'Valor acima do limite',
  sem_data: 'Sem data',
  data_suspeita: 'Data suspeita',
  documento_ambiguo: 'Documento ambíguo',
  sem_valor: 'Valor ilegível',
  boleto_incompleto: 'Boleto incompleto',
  conta_compativel: 'Pode pagar uma conta',
  nota_sem_sinal_objetivo: 'Nota sem sinal claro',
  pode_ser_pagamento_lancado: 'Pode ser pagamento já lançado',
  nota_de_pagamento_lancado: 'Nota de pagamento já lançado',
  valor_a_confirmar: 'Conta de valor variável',
  identificador_repetido: 'Identificador já usado',
  // 0018 (documentos da Júlia)
  tipo_em_conflito: 'A legenda não combina com o documento',
  pode_ser_conta_lancada: 'Pode ser de uma conta já lançada',
  pode_ser_pagamento_registrado: 'Pode ser de um pagamento já lançado',
  pagamento_dividido: 'Paga em mais de uma forma: falta o valor de cada uma',
  movimentacao_nao_despesa: 'Troco, aporte, retirada ou transferência (não é despesa)',
  // 30/12: quem recebeu foi a própria empresa.
  transferencia_entre_contas_proprias: 'Transferência entre contas da empresa',
  entrada_na_empresa: 'Dinheiro que entrou na empresa, não é despesa',
  corrigido: 'Corrigido no painel',
  // 31/10: valor em dinheiro na legenda diferente do lido; nada foi lançado e corrigir o valor tira o motivo.
  valor_diverge_da_legenda: 'O valor da legenda não bate com o documento',
};
// Comprovante sem data ou com data estranha: o mesmo aviso nos dois casos (a data fica à mão para corrigir).
MOTIVO_REVISAO.sem_data = MOTIVO_REVISAO.data_suspeita = 'Data do pagamento a conferir';

/** Upload com `ja_existia` (B2): o mesmo arquivo não prova dois lançamentos — se já estiver em outro (ou na Revisão), o
 *  backend responde 409 arquivo_ja_registrado e nada é gravado. */
export const AVISO_ARQUIVO_REPETIDO =
  'Este arquivo já tinha sido enviado. Se ele já estiver em outro lançamento ou na Revisão de documentos, o lançamento será recusado: abra o lançamento existente em vez de registrar de novo.';

export const TIPO_DOC: Record<TipoDocumento, string> = {
  comprovante_pagamento: 'Comprovante de pagamento',
  boleto: 'Boleto',
  recibo: 'Recibo',
  nota_compra: 'Nota fiscal',
  ambiguo: 'Documento não identificado',
};

/** Como a Júlia chegou à categoria (classificacao.origem). */
export const ORIGEM_CLASSIFICACAO: Record<string, string> = {
  legenda: 'pela legenda',
  legenda_ia: 'pela legenda e pela IA',
  fornecedor: 'pelo fornecedor',
  ia: 'pela IA',
  regra_dono: 'passagem da equipe = Folha (regra do dono)',
  sugestao_ia: 'sugestão da IA, a confirmar',
  conflito: 'a confirmar (legenda e IA discordam)',
  ambigua: 'a confirmar (mais de uma possível)',
  sem_evidencia: 'a confirmar (sem pista)',
  movimentacao: 'não é despesa',
  painel: 'corrigida no painel',
};

/** Em que papel um arquivo aparece numa despesa (GET …/despesas/{id}/documentos → papeis[]). */
export const PAPEL_ANEXO: Record<string, string> = {
  despesa: 'Documento do lançamento',
  pagamento: 'Comprovante do pagamento',
  compra: 'Nota da compra',
  comprovante_pagamento: 'Comprovante enviado à Júlia',
  recibo: 'Recibo enviado à Júlia',
  boleto: 'Boleto enviado à Júlia',
  nota_compra: 'Nota fiscal enviada à Júlia',
  ambiguo: 'Documento enviado à Júlia',
};

export const CLASSIFICACOES: { valor: string; rotulo: string; ajuda: string; direcao?: 'credito' | 'debito' }[] = [
  { valor: 'transferencia_propria', rotulo: 'Transferência entre contas próprias', ajuda: 'Dinheiro que só mudou de conta. Não é receita nem despesa.' },
  { valor: 'aporte_socio', rotulo: 'Aporte de sócio', ajuda: 'Dinheiro dos sócios para a empresa. Não é receita nem despesa.' },
  { valor: 'emprestimo', rotulo: 'Empréstimo', ajuda: 'Entrada ou pagamento de empréstimo.' },
  { valor: 'reembolso', rotulo: 'Reembolso', ajuda: 'Devolução de valor pago antes.' },
  { valor: 'estorno', rotulo: 'Estorno', ajuda: 'Valor devolvido pelo banco ou pela maquininha.' },
  { valor: 'nao_operacional', rotulo: 'Não operacional (explique)', ajuda: 'Fora da operação. Exige observação.' },
];

// Categorias (§5.7): dados do banco, por unidade — nenhuma lista fixa aqui. Duas consultas:
//  - `useCategorias`: só as VÁLIDAS na unidade do topo (GET …/categorias?unidade=, sem `todas`) → todo seletor de
//    lançamento (Nova despesa, Revisão, Detalhe, Contas fixas, Banco). Categoria nova ou reativada aparece sozinha.
//  - `useCadastroCategorias`: o cadastro inteiro (todas=true&incluir_inativas=true) → tela Categorias e o NOME de
//    lançamentos antigos, que continuam com categorias que não valem mais na unidade (aluguel, energia…).

/** Categorias válidas na unidade (operador também lê): o que os seletores oferecem. */
export function useCategorias() {
  return useConsulta('financeiro/categorias', () => financeiro.categorias());
}

export function useCadastroCategorias() {
  return useConsulta('financeiro/categorias?todas', () => financeiro.cadastroCategorias());
}

/** Nome de qualquer categoria (inclusive fora de uso), pelo cadastro; sem ele, pelas válidas; sem nada, o código. */
export function useNomeCategoria() {
  const cadastro = useCadastroCategorias();
  const validas = useCategorias();
  return (codigo: string | null | undefined) => nomeCategoria([...(cadastro.dados ?? []), ...(validas.dados ?? [])], codigo);
}

export function nomeCategoria(cats: Categoria[] | undefined, codigo: string | null | undefined) {
  if (!codigo) return '—';
  if (codigo === 'a_classificar') return cats?.find((c) => c.codigo === codigo)?.nome ?? 'Sem categoria';
  return cats?.find((c) => c.codigo === codigo)?.nome ?? codigo;
}

/** Categoria que pode ir num lançamento novo desta unidade. */
export const categoriaValida = (c: Categoria) => c.ativo && c.ativa_na_unidade !== false && !c.pendencia && c.grupo !== 'pendente';

export const GRUPO: Record<string, string> = {
  compras_estoque: 'Compra para estoque',
  pessoal: 'Pessoal',
  ocupacao: 'Fixo / ocupação',
  operacional: 'Operacional',
  marketing: 'Marketing',
  impostos: 'Tributos',
  financeiro: 'Financeiro',
  investimento: 'Investimento',
  retirada: 'Retirada',
  repasse: 'Repasse',
  pendente: 'Sem categoria',
};

/** Grupos do relatório (0078): como o dono lê, nesta ordem. O grupo contábil (GRUPO) segue no DRE e no CMV. Os
 *  códigos antigos (0077) continuam com nome, para um backend anterior não aparecer cru. */
export const GRUPO_RELATORIO: Record<string, string> = {
  pessoal: 'Pessoal',
  estoque: 'Estoque',
  fixo: 'Fixo',
  operacional: 'Operacional',
  marketing: 'Marketing',
  investimentos: 'Investimentos',
  financeiro: 'Financeiro',
  fora: 'Fora do resultado',
  pendente: 'Sem categoria',
  equipe: 'Pessoal',
  estrutura: 'Estrutura',
  operacao: 'Operacional',
  administrativo: 'Operacional',
  comercial: 'Marketing',
};
export const ORDEM_GRUPO_RELATORIO = Object.keys(GRUPO_RELATORIO);

/** O que cada grupo significa no resultado (tela Categorias e formulário). */
export const GRUPO_AJUDA: Record<string, string> = {
  compras_estoque: 'Compra para o estoque. Não é custo do que foi vendido (CMV): vira custo quando é consumida.',
  pessoal: 'Salários, encargos e benefícios.',
  ocupacao: 'Custos fixos do ponto: aluguel, energia, conta de água, gás, alarme.',
  operacional: 'Despesas do dia a dia: limpeza, manutenção, entregas, sistemas, serviços de terceiros.',
  marketing: 'Divulgação e eventos de marketing.',
  impostos: 'Impostos e taxas do governo.',
  financeiro: 'Tarifas bancárias, juros e taxas de cartão.',
  investimento: 'Aquisição de bem (equipamento, obra): fica fora do resultado.',
  retirada: 'Retirada dos sócios: fica fora do resultado.',
  repasse: 'Dinheiro que só passa pelo caixa (ex.: taxa de serviço): fica fora do resultado.',
};

/** Select de categorias agrupadas: só as válidas na unidade ("Sem categoria" fica de fora — é o que se está
 *  corrigindo). Retiradas de sócios só para quem tem financeiro.ver_societario: para os outros o backend recusa (403).
 *  `atual`: categoria que o registro já tem e que não vale mais aqui — aparece desabilitada para a tela não mentir. */
export function OpcoesCategoria({ cats, atual }: { cats: Categoria[]; atual?: { codigo: string; nome: string } | null }) {
  const societario = usePermissao('financeiro.ver_societario');
  const grupos = new Map<string, Categoria[]>();
  const validas = cats.filter((c) => categoriaValida(c) && (societario || c.grupo !== 'retirada'));
  for (const c of [...validas].sort((a, b) => (a.ordem ?? 100) - (b.ordem ?? 100))) {
    const g = grupos.get(c.grupo) ?? [];
    g.push(c);
    grupos.set(c.grupo, g);
  }
  const foraDeUso = atual && atual.codigo !== 'a_classificar' && !validas.some((c) => c.codigo === atual.codigo);
  return (
    <>
      {foraDeUso && <option value={atual.codigo} disabled>{atual.nome} (fora de uso nesta unidade)</option>}
      {[...grupos].map(([g, lista]) => (
        <optgroup key={g} label={GRUPO[g] ?? g}>
          {lista.map((c) => (
            <option key={c.codigo} value={c.codigo}>{c.nome}</option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

/** Unidades do topo para as partes do módulo que mudam a unidade de um documento ou lançamento. */
export const UnidadesFinanceiro = createContext<{ unidade: Unidade | null; unidades: Unidade[] }>({ unidade: null, unidades: [] });
export const useUnidades = () => useContext(UnidadesFinanceiro);

/** Meios de pagamento registrados no PDV (relatório de vendas e taxas do cartão/PIX). */
export const MEIO: Record<string, string> = {
  credito: 'Crédito',
  debito: 'Débito',
  pix: 'Pix',
  outro: 'Outros (dinheiro, voucher…)',
};

/** Bases possíveis da participação (apuracao.py BASES). */
export const BASE_PARTICIPACAO: Record<string, string> = {
  receita_liquida: 'Receita líquida',
  margem_bruta: 'Margem bruta',
  resultado_operacional: 'Resultado operacional',
  resultado_gerencial: 'Resultado gerencial',
};

// --- 0029: quem pagou ---------------------------------------------------------------------------------------------------

// 17/11 (pedido do dono): só TRÊS identificações na interface — ÂMBAR, ROLL e ÂMBARXROLL. Elas não significam a mesma
// coisa: ÂMBAR e ROLL dizem QUEM PAGOU (o lado da conta de onde o dinheiro saiu); ÂMBARXROLL é a RESPONSABILIDADE
// compartilhada. A conta, a pessoa (ex.: Marcelo) e se é pessoal continuam guardadas e aparecem no detalhe — nada é
// trocado no banco por um nome genérico.
/** Lado de quem pagou (o valor interno da conta conjunta continua 'conjunta'). */
export const PARTE: Record<string, string> = { ambar: 'ÂMBAR', roll: 'ROLL', conjunta: 'ÂMBARXROLL' };
/** Empresa pagadora como o backend devolve nos repasses (ambarxroll = a conta conjunta pagou). */
export const EMPRESA: Record<string, string> = { ambar: 'ÂMBAR', roll: 'ROLL', ambarxroll: 'ÂMBARXROLL' };
export const LADOS = ['ambar', 'roll', 'conjunta'] as const;
export const RESPONSAVEL: Record<string, string> = { conjunto: 'ÂMBARXROLL', ambar: 'ÂMBAR', roll: 'ROLL', compartilhada: 'ÂMBARXROLL (50/50)' };
/** Responsáveis oferecidos em lançamento novo (o legado 50/50 só aparece onde já existe). */
export const RESPONSAVEIS_NOVOS = ['conjunto', 'ambar', 'roll'] as const;

/** Configuração do Financeiro da unidade (responsável padrão das despesas novas). */
export function useConfiguracaoFinanceira() {
  return useConsulta('financeiro/configuracao', () => financeiro.configuracao());
}
export const TRATAMENTO: Record<string, string> = {
  a_definir: 'A definir',
  reembolsar: 'Reembolsar',
  aporte: 'Aporte de capital',
  sem_reembolso: 'Sem reembolso',
  nao_se_aplica: '—',
};

/** Contas que podem ser o pagador (sem titular nem documento), com a padrão (empresarial do Âmbar). */
export function useContasPagadoras() {
  return useConsulta('financeiro/contas-pagadoras', () => financeiro.contasPagadoras());
}

/** "Cauã · ÂMBAR": a conta e a empresa dela (18/11: sem "(pessoal)" nas telas de lançamento; o tipo da conta fica
 *  só em Configurações → Contas pagadoras). Sem dado pessoal. */
export function rotuloConta(c: { apelido: string; parte: string; natureza: string } | null | undefined): string {
  if (!c) return 'Não identificado';
  return `${c.apelido} · ${PARTE[c.parte] ?? c.parte}`;
}
