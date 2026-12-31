// Movimentações (fase final, 0031): a primeira aba do Financeiro, com duas visões simples — Receitas | Despesas.
// Uma barra só: busca, período e, no canto, os botões pequenos + Receita e + Despesa. Sem indicadores no topo e sem
// painel de filtros (nenhum filtro escondido fica aplicado: a consulta é só período + busca + visão).
//  - Receitas: vendas do PDV (Eyemobile) agrupadas por dia + outras receitas. A linha do dia abre o detalhe com o que
//    a integração informa (venda não é dinheiro recebido no banco); a receita manual abre a correção.
//  - Despesas: os PAGAMENTOS, na data real do pagamento (parcela paga entra no dia em que foi paga; o valor cheio de
//    uma compra parcelada nunca), cada um uma vez. Colunas: Data, Descrição, Categoria, Valor, Pagador, Responsável e
//    Situação; a linha abre o detalhe (edição autorizada, inclusive o responsável). Conta a pagar em aberto é a MESMA
//    despesa que aparece em Contas a pagar.
//  - Empresas (18/11, pedido do dono): só as TRÊS — ÂMBAR, ROLL e ÂMBARXROLL (no banco: ambar, roll, conjunta). O
//    Pagador mostra só a empresa, sem "pessoal" nem a conta; o filtro "Empresa" (Despesas) usa o lado da conta que
//    pagou (`lado`), e os totais do topo vêm do backend com o mesmo filtro. Pagamento feito com conta pessoal de sócio
//    continua na empresa da conta (nada é redistribuído; o detalhe da despesa mantém a conta usada).
//  - Receitas (18/11): PDV + todas as outras receitas (a receber e canceladas marcadas); o topo soma o que entrou e
//    mostra o a receber à parte. Receita não tem empresa pagadora no banco, por isso o filtro Empresa é só de Despesas.
//  - Agrupamentos (0039; sem aba própria desde 17/11): os pagamentos de despesas agrupadas viram UMA linha consolidada
//    (nome, total, quantidade, situação) que expande nas linhas de sempre (abrir e editar cada despesa). Só organização:
//    o total da linha é a soma dos pagamentos dela que estão na lista, e os totais do topo continuam os do backend —
//    nada é contado duas vezes. Datas, pagadores, categorias e responsáveis diferentes não viram um valor único.
//  - Pagamentos da MESMA despesa (0056: folha, passagens da semana — vários pagamentos individuais de uma despesa só):
//    com dois ou mais na lista viram uma linha (descrição e total) que expande nos pagamentos, cada um com quem
//    recebeu (pessoa do detalhamento, recebedor do comprovante ou legenda), valor, data e comprovante; abrir e editar
//    continuam os de sempre. Os pagamentos e os totais do topo não mudam (soma do backend, cada um uma vez).
//  - Extrato (21/12): cada pagamento mostra, discretamente, se já foi conferido com a saída do banco; o que pede decisão
//    fica em Pendências. Receitas: além do a receber do período, o topo mostra o total em aberto de todas as datas.
//  - Período (0056): o filtro de Periodo.tsx, o mesmo de Contas a pagar. Receitas: a situação é uma lista discreta ao
//    lado do período; a receber com vencimento entra no período do vencimento.
// Rotas: GET /admin/financeiro/lancamentos?grupo=receitas|despesas e /relatorios/vendas (detalhe do dia).
import { Fragment } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Plus, Search, MoreHorizontal, Pencil, Layers, ChevronRight } from 'lucide-preact';
import type { ContextoPainel } from '../../lib/sessao';
import { useConsulta, type Consulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { moeda, dataCurta, hojeISO, inicioMes, somarDias, plural, num } from '../../lib/formato';
import { lerParam, gravarParams } from '../../lib/rotas';
import { useConfirmacao, Suspenso, Gaveta, type PedidoConfirmacao } from '../../ui/camadas';
import { Botao, Cartao, Segmentado, Situacao, Etiqueta } from '../../ui/base';
import { FiltroPeriodo, intervaloPeriodo, filtroPeriodo, type Periodo } from './Periodo';
import { Dados, Esqueleto, EsqueletoTabela, Vazio } from '../../ui/estados';
import { Tabela, type Coluna } from '../../ui/tabela';
import type { Agrupamento, Aporte, Lancamento, ListaAportes, ListaLancamentos, OutraReceitaSaida } from '../../lib/tipos/financeiro';
import { SituacaoLancamento, useCadastroCategorias, nomeCategoria, temPermissao, atualizarFinanceiro, avisarFalha, RESPONSAVEL, MEIO, PARTE, LADOS, EMPRESA, ExtratoDoPagamento } from './comum';
import { NovaDespesa, EditarDespesa } from './NovaDespesa';
import { NovaReceita } from './NovaReceita';
import { DetalheDespesa } from './DetalheDespesa';
import { NovoAgrupamento, GerenciarAgrupamento, useAgrupamentosDespesas, pedidoDesfazerAgrupamento } from './Agrupamentos';
import { ProdutosRapidex } from './ProdutosRapidex';
import { FormAporte, FormTransferencia } from './EntreEmpresas';
import { ArquivoLink } from './Repasses';
import { CorrigirPagador } from './CorrigirPagador';

/** 'aportes' (08/12, no lugar de Entre contas): aportes entre as empresas — só com financeiro.ver_societario. */
export type VistaMovimentacoes = 'receitas' | 'despesas' | 'aportes';
/** Empresa pagadora (lado da conta): '' = as três. */
type Empresa = '' | (typeof LADOS)[number];
const empresaDoEndereco = (): Empresa => { const e = lerParam('empresa'); return (LADOS as readonly string[]).includes(e ?? '') ? (e as Empresa) : ''; };

/** Tipos de cada visão. Vendas do PDV (venda_dia) são RECEITA: nunca entram em Despesas, mesmo que um backend anterior
 * à 0031 (que ignora `grupo`) devolva tudo — foi assim que "Vendas PDV" apareceu em Despesas como "A pagar". */
// Despesas = PAGAMENTOS realizados (cada um uma vez, pelo valor pago, na data do pagamento); a conta em aberto fica em
// Contas a pagar. Receitas = o que já entrou.
const TIPOS_DA_VISTA: Record<VistaMovimentacoes, string[]> = { receitas: ['venda_dia', 'outra_receita'], despesas: ['pagamento'], aportes: [] };

const diasEntre = (de: string, ate: string) => (Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000;

type SituacaoReceita = '' | 'recebidas' | 'a_receber';

/** Correções (sempre com motivo, no histórico). */
function pedidoCorrecao(l: Lancamento): PedidoConfirmacao | null {
  if (l.tipo === 'despesa' && l.status !== 'cancelada') {
    return { titulo: 'Cancelar esta despesa?', texto: 'A despesa sai das contas a pagar e do resultado. Se já tiver pagamento, estorne o pagamento antes.', confirmar: 'Cancelar despesa', perigo: true, motivo: { rotulo: 'Motivo do cancelamento' }, acao: async (m) => { await financeiro.cancelarDespesa(l.id, m); atualizarFinanceiro(); }, sucesso: 'Despesa cancelada.' };
  }
  if (l.tipo === 'outra_receita' && l.status === 'confirmada') {
    return { titulo: 'Cancelar esta receita?', texto: 'A receita sai do resultado do mês. Receita conciliada com o extrato precisa ser desfeita na conciliação antes.', confirmar: 'Cancelar receita', perigo: true, motivo: { rotulo: 'Motivo do cancelamento' }, acao: async (m) => { await financeiro.cancelarOutraReceita(l.id, m); atualizarFinanceiro(); }, sucesso: 'Receita cancelada.' };
  }
  return null;
}

export function Movimentacoes({ contexto }: { contexto: ContextoPainel }) {
  const lancar = temPermissao(contexto.usuario, 'financeiro.lancar');
  const societario = temPermissao(contexto.usuario, 'financeiro.ver_societario');
  const [produtos, setProdutos] = useState<[string, string] | null>(null);
  const [aporte, setAporte] = useState(false);
  const [aporteEditar, setAporteEditar] = useState<Aporte | null>(null);
  // ?vista=agrupamentos (a antiga terceira visão) cai em Despesas, onde os agrupamentos aparecem agora.
  const [vista, setVista] = useState<VistaMovimentacoes>(() => (lerParam('vista') === 'receitas' || lerParam('tipo') === 'receitas' ? 'receitas' : ['entre', 'aportes'].includes(lerParam('vista') ?? '') && societario ? 'aportes' : 'despesas'));
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [busca, setBusca] = useState('');
  const [buscaAtiva, setBuscaAtiva] = useState('');
  const [empresa, setEmpresa] = useState<Empresa>(empresaDoEndereco);
  // 0055/0056: Todas as situações · Recebidas · A receber (com saldo). Só em Receitas.
  const [situacao, setSituacao] = useState<SituacaoReceita>('');
  const [nova, setNova] = useState(false);
  const [receita, setReceita] = useState(false);
  const [transferencia, setTransferencia] = useState(false);
  const [despesa, setDespesa] = useState<string | null>(lerParam('despesa'));
  const [receitaEditar, setReceitaEditar] = useState<OutraReceitaSaida | null>(null);
  const [dia, setDia] = useState<Lancamento | null>(null);
  const [editar, setEditar] = useState<string | null>(null);
  const [agrupar, setAgrupar] = useState(false);
  const [gerenciar, setGerenciar] = useState<string | null>(null);
  /** Agrupamentos expandidos na tabela de Despesas. */
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const agrupamentos = useAgrupamentosDespesas(vista === 'despesas');
  // Despesa → título do agrupamento em que já está (a busca de "Agrupar despesas" não deixa escolher de novo).
  const ocupadas = useMemo(() => new Map((agrupamentos.dados ?? []).flatMap((g) => g.itens.map((i) => [i.despesa_id, g.titulo] as const))), [agrupamentos.dados]);
  const { confirmar, elemento: dialogo } = useConfirmacao();

  // Endereços antigos com filtros (?tipo=, ?situacao=): nada fica aplicado escondido.
  useEffect(() => gravarParams({ vista: vista === 'despesas' ? null : vista, tipo: null, situacao: null }), [vista]);
  useEffect(() => gravarParams({ despesa }), [despesa]);
  useEffect(() => gravarParams({ empresa: empresa || null }), [empresa]);
  useEffect(() => {
    const t = setTimeout(() => setBuscaAtiva(busca.trim()), 300);
    return () => clearTimeout(t);
  }, [busca]);

  const abrirReceita = async (id: string) => {
    try {
      setReceitaEditar(await financeiro.outraReceita(id));
    } catch (e) {
      avisarFalha(e);
    }
  };

  return (
    <>
      <div class="barra-ferramentas">
        <div class="entrada-grupo barra-ferramentas__busca">
          <Search aria-hidden="true" />
          <input class="entrada" type="search" placeholder="Buscar descrição ou fornecedor" aria-label="Buscar movimentação" maxLength={80} value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
        </div>
        <FiltroPeriodo valor={periodo} aoMudar={setPeriodo} de={de} ate={ate} setDe={setDe} setAte={setAte} semData />
        {vista === 'receitas' && (
          <select class="selecao selecao--auto" aria-label="Situação das receitas" value={situacao} onChange={(e) => setSituacao(e.currentTarget.value as SituacaoReceita)}>
            <option value="">Todas as situações</option>
            <option value="recebidas">Recebidas</option>
            <option value="a_receber">A receber</option>
          </select>
        )}
        {vista === 'despesas' && (
          <select class="selecao selecao--auto" aria-label="Empresa" value={empresa} onChange={(e) => setEmpresa(e.currentTarget.value as Empresa)}>
            <option value="">Todas as empresas</option>
            {LADOS.map((l) => <option key={l} value={l}>{PARTE[l]}</option>)}
          </select>
        )}
        {lancar && (
          <div class="barra-ferramentas__acoes">
            {vista === 'despesas' && <Botao tamanho="p" variante="fantasma" icone={<Layers aria-hidden="true" />} onClick={() => setAgrupar(true)}>Agrupar despesas</Botao>}
            {vista === 'receitas' && <Botao tamanho="p" variante="fantasma" onClick={() => setProdutos(intervaloPeriodo(periodo === 'todo' || periodo === 'sem_data' ? 'mes' : periodo, de, ate))}>Produtos do Rapidex</Botao>}
            {societario && <Botao tamanho="p" aria-label="Novo aporte" icone={<Plus aria-hidden="true" />} onClick={() => setAporte(true)}>Aporte</Botao>}
            {vista !== 'aportes' && <Botao tamanho="p" variante="fantasma" onClick={() => setTransferencia(true)}>Transferência entre contas</Botao>}
            <Botao tamanho="p" aria-label="Outra receita" icone={<Plus aria-hidden="true" />} onClick={() => setReceita(true)}>Receita</Botao>
            <Botao tamanho="p" variante="primario" aria-label="Nova despesa" icone={<Plus aria-hidden="true" />} onClick={() => setNova(true)}>Despesa</Botao>
          </div>
        )}
      </div>

      <Segmentado<VistaMovimentacoes>
        rotulo="Visão de Movimentações"
        valor={vista}
        aoMudar={setVista}
        opcoes={[{ valor: 'receitas', rotulo: 'Receitas' }, { valor: 'despesas', rotulo: 'Despesas' }, ...(societario ? [{ valor: 'aportes' as const, rotulo: 'Aportes' }] : [])]}
      />

      {vista === 'aportes' ? <Aportes {...filtroPeriodo(periodo, de, ate)} busca={buscaAtiva} confirmar={confirmar} editar={setAporteEditar} /> : <Lista
        vista={vista} periodo={periodo} de={de} ate={ate} busca={buscaAtiva} empresa={empresa} situacao={situacao} lancar={lancar}
        proprietario={temPermissao(contexto.usuario, 'financeiro.configurar')} confirmar={confirmar}
        abrirDespesa={setDespesa} abrirReceita={abrirReceita} abrirDia={setDia} editarDespesa={setEditar}
        abrirRapidex={(d) => setProdutos([d, d])}
        verAReceber={() => { setPeriodo('todo'); setSituacao('a_receber'); setBusca(''); }}
        irPara={(d, a) => { setDe(d); setAte(a); setPeriodo('personalizado'); }}
        agrupamentos={agrupamentos} abertos={abertos} alternarGrupo={(id) => setAbertos((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; })}
        gerenciarGrupo={setGerenciar}
      />}
      <ProdutosRapidex periodo={produtos} aoFechar={() => setProdutos(null)} editavel={lancar} />
      {lancar && <FormTransferencia aberto={transferencia} aoFechar={() => setTransferencia(false)} />}
      {societario && <FormAporte aberto={aporte || !!aporteEditar} editar={aporteEditar} aoFechar={() => { setAporte(false); setAporteEditar(null); }} />}

      {agrupar && <NovoAgrupamento ocupadas={ocupadas} aoFechar={() => setAgrupar(false)} aoCriar={(id) => { setAgrupar(false); setAbertos((x) => new Set(x).add(id)); }} />}
      {gerenciar && lancar && <GerenciarAgrupamento id={gerenciar} ocupadas={ocupadas} aoFechar={() => setGerenciar(null)} abrirDespesa={setDespesa} confirmar={confirmar} />}
      <NovaDespesa aberta={nova} aoFechar={() => setNova(false)} aoCriar={(id) => setDespesa(id)} />
      <NovaReceita aberta={receita || !!receitaEditar} editar={receitaEditar} aoFechar={() => { setReceita(false); setReceitaEditar(null); }} />
      <DetalheDespesa id={despesa} aoFechar={() => setDespesa(null)} confirmar={confirmar} />
      <VendasDoDia dia={dia} aoFechar={() => setDia(null)} />
      <EditarDespesa id={editar} aoFechar={() => setEditar(null)} />
      {dialogo}
    </>
  );
}

/** Situação de PAGAMENTO da despesa (a conta a pagar é a mesma despesa). Comprovante registrado (pagamento vivo)
 * = Paga, mesmo com categoria/pagador ainda por conferir: isso é pendência à parte (etiqueta), não muda o pagamento. */
function SituacaoDespesa({ l }: { l: Lancamento }) {
  if (l.tipo === 'pagamento') {
    // A conta deste pagamento ainda tem saldo: não é "Paga". Backend antigo não manda `falta`.
    const falta = Number(l.detalhes.falta ?? 0);
    const paga = falta > 0.004 ? <Situacao tom="info">{`Parcial · falta ${moeda(falta)}`}</Situacao> : <Situacao tom="ok">Paga</Situacao>;
    // 0042: pagamento com juros/multa — o valor da linha é o que saiu; a etiqueta mostra a parte dos encargos.
    const encargos = Number(l.detalhes.encargos ?? 0);
    const juros = encargos > 0 ? <Etiqueta tom="info">{`inclui ${moeda(encargos)} de juros/encargos`}</Etiqueta> : null;
    const pendencia = l.detalhes.status_despesa === 'em_revisao' ? <Etiqueta tom="atencao">pendência</Etiqueta> : null;
    return juros || pendencia ? <span class="linha" style={{ gap: '6px', flexWrap: 'wrap' }}>{paga}{juros}{pendencia}</span> : paga;
  }
  if (l.status === 'cancelada') return <Situacao tom="apagado">Cancelada</Situacao>;
  const pago = Number(l.detalhes.pago ?? 0);
  const valor = Number(l.valor);
  const proximo = l.detalhes.proximo_vencimento as string | null | undefined;
  const situacao = pago >= valor - 0.004 ? <Situacao tom="ok">Paga</Situacao>
    : proximo && proximo < hojeISO() ? <Situacao tom="perigo" destaque>Vencida</Situacao>
      : pago > 0 ? <Situacao tom="info">Parcialmente paga</Situacao>
        : <Situacao tom="neutro">A pagar</Situacao>;
  if (l.status !== 'em_revisao') return situacao;
  return <span class="linha" style={{ gap: '6px', flexWrap: 'wrap' }}>{situacao}<Etiqueta tom="atencao">pendência</Etiqueta></span>;
}

/** Quem pagou: SÓ a empresa — ÂMBAR, ROLL ou ÂMBARXROLL (o lado da conta de onde o dinheiro saiu). 18/11 (pedido do
 *  dono): sem "pessoal" e sem a conta embaixo; a conta usada continua no banco e no detalhe da despesa. Responsabilidade
 *  (quem deve arcar) é a coluna ao lado, não esta. */
function PagadorCelula({ l, corrigir }: { l: Lancamento; corrigir?: (l: Lancamento) => void }) {
  const texto = l.pagador_lado && PARTE[l.pagador_lado] ? <span>{PARTE[l.pagador_lado]}</span>
    : l.detalhes.tem_pagamento === false || l.status === 'cancelada' ? <span class="fraco">—</span>
      : <span class="fin-falta">Não identificado</span>;
  // FIN-14: o Proprietário corrige o pagador de UM pagamento direto na linha (sem abrir a despesa).
  if (!corrigir || l.tipo !== 'pagamento' || l.status === 'estornado') return texto;
  return (
    <button type="button" class="link" title="Corrigir o pagador deste pagamento" aria-label={`Corrigir o pagador de ${l.descricao}`}
      onClick={(e) => { e.stopPropagation(); corrigir(l); }}>
      {texto}
    </button>
  );
}

/** Linha da tabela de Despesas: um pagamento (`filho` = dentro de uma despesa expandida: mostra quem recebeu), um
 *  agrupamento consolidado com os pagamentos dele que estão na lista, ou (0056) uma despesa com vários pagamentos. */
type LinhaDespesa = { tipo: 'pag'; l: Lancamento; filho?: boolean } | { tipo: 'grupo'; g: Agrupamento; itens: Lancamento[] }
  | { tipo: 'despesa'; id: string; itens: Lancamento[] };
const textoDe = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

const centavos = (v: string) => Math.round(Number(v) * 100);
/** O valor, se for o mesmo em todas as linhas; senão null (nunca inventar um valor único para o grupo). */
function unico<V>(vals: V[]): V | null {
  return vals.length && vals.every((v) => v === vals[0]) ? vals[0] : null;
}
const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');

/** Situação do AGRUPAMENTO inteiro (o que o backend calcula: pago × total das despesas), mais a pendência de alguma. */
function SituacaoGrupo({ g, itens }: { g: Agrupamento; itens: Lancamento[] }) {
  const pago = centavos(g.pago);
  const total = centavos(g.total);
  const s = pago >= total ? <Situacao tom="ok">Paga</Situacao> : pago > 0 ? <Situacao tom="info">Parcialmente paga</Situacao> : <Situacao tom="neutro">A pagar</Situacao>;
  return itens.some((l) => l.detalhes.status_despesa === 'em_revisao') ? <span class="linha" style={{ gap: '6px', flexWrap: 'wrap' }}>{s}<Etiqueta tom="atencao">pendência</Etiqueta></span> : s;
}

function Lista(p: {
  vista: Exclude<VistaMovimentacoes, 'aportes'>; periodo: Periodo; de: string; ate: string; busca: string; empresa: Empresa; situacao: SituacaoReceita; lancar: boolean;
  /** FIN-14: financeiro.configurar (Proprietário) — corrige o pagador na linha. */
  proprietario: boolean;
  confirmar: (p: PedidoConfirmacao) => void; abrirDespesa: (id: string) => void; abrirReceita: (id: string) => void;
  abrirDia: (l: Lancamento) => void; irPara: (de: string, ate: string) => void; editarDespesa: (id: string) => void;
  abrirRapidex: (dia: string) => void; verAReceber: () => void;
  agrupamentos: Consulta<Agrupamento[]>; abertos: Set<string>; alternarGrupo: (id: string) => void; gerenciarGrupo: (id: string) => void;
}) {
  const { vista, lancar, confirmar, abrirDespesa, abrirReceita, abrirDia, editarDespesa, abertos, alternarGrupo, gerenciarGrupo } = p;
  const situacao = vista === 'receitas' ? p.situacao : '';
  const [corrigirPagamento, setCorrigirPagamento] = useState<Lancamento | null>(null);
  const corrigir = p.proprietario ? setCorrigirPagamento : undefined;
  const cats = useCadastroCategorias();
  const opReceita = useConsulta('financeiro/outras-receitas/opcoes', () => financeiro.opcoesReceita());
  const [d1, d2] = intervaloPeriodo(p.periodo, p.de, p.ate);
  const livre = p.periodo === 'todo' || p.periodo === 'sem_data';
  const q = { ...(livre ? {} : { de: d1, ate: d2 }), ...(p.periodo === 'sem_data' ? { sem_data: true } : {}), grupo: vista, busca: p.busca || undefined,
    ...(vista === 'despesas' && p.empresa ? { lado: p.empresa } : {}), ...(vista === 'receitas' && situacao ? { situacao_receita: situacao } : {}) };
  const lista = useConsulta(`financeiro/lancamentos?${JSON.stringify(q)}`, () => financeiro.lancamentosTodos(q));
  // Período vazio: o lançamento mais recente ANTES dele (até um ano), para o vazio dizer onde estão os registros.
  const qAntes = { ...q, de: somarDias(d1, -366), ate: somarDias(d1, -1) };
  const anterior = useConsulta(lista.dados?.total === 0 && !livre ? `financeiro/lancamentos:anterior?${JSON.stringify(qAntes)}` : null,
    () => financeiro.lancamentos({ ...qAntes, limite: 1 }));
  const ultimo = lista.dados?.total === 0 ? anterior.dados?.itens[0]?.data ?? null : null;
  const desde = ultimo && diasEntre(inicioMes(ultimo), d2) <= 366 ? inicioMes(ultimo) : ultimo;

  // Agrupamentos (só Despesas): despesa → agrupamento. Sem eles (carregando ou falha), a lista segue pagamento a pagamento.
  const grupos = vista === 'despesas' ? p.agrupamentos.dados ?? null : null;
  const grupoDa = useMemo(() => new Map((grupos ?? []).flatMap((g) => g.itens.map((i) => [i.despesa_id, g] as const))), [grupos]);
  // Busca pelo NOME do agrupamento: a busca do backend só olha descrição e fornecedor dos pagamentos, então os pagamentos
  // de um agrupamento achado pelo nome vêm de uma consulta do mesmo período sem a busca.
  const achados = useMemo(() => (p.busca && grupos ? grupos.filter((g) => semAcento(g.titulo).includes(semAcento(p.busca))).map((g) => g.id) : []), [grupos, p.busca]);
  const qSemBusca = { ...q, busca: undefined };
  const doPeriodo = useConsulta(achados.length ? `financeiro/lancamentos?${JSON.stringify(qSemBusca)}` : null, () => financeiro.lancamentosTodos(qSemBusca));
  /** Pagamentos dos agrupamentos achados pelo nome que a busca não trouxe (somam no topo, para o total bater com a tabela). */
  const extras = useMemo(() => {
    if (!achados.length || !doPeriodo.dados || !lista.dados) return [];
    const ja = new Set(lista.dados.itens.map((l) => `${l.tipo}:${l.id}`));
    return doPeriodo.dados.itens.filter((l) => l.tipo === 'pagamento' && !ja.has(`${l.tipo}:${l.id}`) && achados.includes(grupoDa.get(l.despesa_id ?? '')?.id ?? ''));
  }, [achados, doPeriodo.dados, lista.dados, grupoDa]);

  // Contas a receber: o que está em aberto em QUALQUER data (o topo da lista é só do período).
  const todasAReceber = useConsulta(vista === 'receitas' ? 'financeiro/lancamentos:a-receber' : null, () => financeiro.lancamentos({ grupo: 'receitas', situacao_receita: 'a_receber', limite: 1 }));
  const emAberto = todasAReceber.dados?.totais.receitas_a_receber ?? '0';

  const linhasDespesas = (r: ListaLancamentos): LinhaDespesa[] => {
    const porDespesa = new Map<string, Lancamento[]>();
    const porGrupo = new Map<string, Lancamento[]>();
    const soltas: Lancamento[] = [];
    for (const l of [...r.itens, ...extras].filter((x) => TIPOS_DA_VISTA.despesas.includes(x.tipo))) {
      const g = grupoDa.get(l.despesa_id ?? '');
      if (g) porGrupo.set(g.id, [...(porGrupo.get(g.id) ?? []), l]);
      else if (l.despesa_id) porDespesa.set(l.despesa_id, [...(porDespesa.get(l.despesa_id) ?? []), l]);
      else soltas.push(l);
    }
    // Um pagamento só da despesa: a linha de sempre. Dois ou mais: uma linha da despesa que expande neles.
    const daDespesa = [...porDespesa].map(([id, itens]): LinhaDespesa => (itens.length > 1 ? { tipo: 'despesa', id, itens } : { tipo: 'pag', l: itens[0] }));
    return [...soltas.map((l): LinhaDespesa => ({ tipo: 'pag', l })), ...daDespesa,
      ...[...porGrupo].map(([id, itens]) => ({ tipo: 'grupo' as const, g: grupos!.find((x) => x.id === id)!, itens }))];
  };
  // Busca ativa: os agrupamentos já abrem mostrando o que foi achado (o clique recolhe).
  const aberto = (id: string) => abertos.has(id) !== !!p.busca;
  const chaveGrupo = (x: Exclude<LinhaDespesa, { tipo: 'pag' }>) => (x.tipo === 'grupo' ? x.g.id : `despesa:${x.id}`);

  const acoes: Coluna<Lancamento> = {
    id: 'acoes', titulo: '', prioridade: 'media',
    celula: (l) => {
      const correcao = lancar ? pedidoCorrecao(l) : null;
      const editavel = lancar && (l.tipo === 'despesa' || l.tipo === 'pagamento') && l.status !== 'cancelada' && !!l.despesa_id;
      if (!correcao && !editavel) return null;
      return (
        <span class="linha" style={{ gap: '2px', justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
          {editavel && <Botao tamanho="p" variante="fantasma" so_icone aria-label={`Editar ${l.descricao}`} icone={<Pencil aria-hidden="true" />} onClick={(e: Event) => { e.stopPropagation(); editarDespesa(l.despesa_id!); }} />}
          {correcao && (
            <Suspenso rotulo={`Ações para ${l.descricao}`} gatilho={(g) => <Botao tamanho="p" variante="fantasma" so_icone {...g} icone={<MoreHorizontal aria-hidden="true" />} />}>
              {(fechar) => <button class="suspenso__item" role="menuitem" style={{ color: 'var(--perigo)' }} onClick={() => { fechar(); confirmar(correcao); }}>{l.tipo === 'despesa' ? 'Cancelar despesa' : 'Cancelar receita'}</button>}
            </Suspenso>
          )}
        </span>
      );
    },
  };
  const data: Coluna<Lancamento> = { id: 'data', titulo: 'Data', prioridade: 'media', ordenar: (l) => l.data, largura: '84px', celula: (l) => <span class="num" style={{ whiteSpace: 'nowrap' }}>{dataCurta(l.data)}</span> };

  const colunasReceitas: Coluna<Lancamento>[] = useMemo(() => [
    data,
    {
      id: 'descricao', titulo: 'Descrição', ordenar: (l) => l.descricao,
      celula: (l) => (
        <>
          <span class="principal-celula">{l.tipo === 'venda_dia' ? (l.origem === 'rapidex' ? 'Vendas Rapidex' : 'Vendas PDV') : l.descricao}</span>
          <span class="sub">
            <span class="fin-so-celular">{dataCurta(l.data)} · </span>
            {l.tipo === 'venda_dia'
              ? (l.origem === 'rapidex' ? `Rapidex (delivery e retirada) · ${plural(l.detalhes.vendas ?? 0, 'pedido', 'pedidos')}` : `Eyemobile (presencial) · ${plural(l.detalhes.vendas ?? 0, 'venda', 'vendas')}`)
              : [situacaoReceita(l), l.detalhes.competencia && l.detalhes.competencia !== l.data ? `competência ${dataCurta(l.detalhes.competencia as string)}` : null, l.detalhes.operacional === false ? 'fora do faturamento' : null].filter(Boolean).join(' · ')}
          </span>
        </>
      ),
    },
    { id: 'categoria', titulo: 'Categoria', prioridade: 'media', celula: (l) => (l.tipo === 'venda_dia' ? <span class="fraco">Vendas</span> : (opReceita.dados?.categorias.find((c) => c.codigo === l.categoria)?.nome ?? l.categoria ?? '—')) },
    { id: 'valor', titulo: 'Valor', numero: true, ordenar: (l) => Number(l.valor), celula: (l) => <span class="num forte" style={{ whiteSpace: 'nowrap', color: 'var(--ok)' }}>+ {moeda(l.valor)}</span> },
    { id: 'situacao', titulo: 'Situação', prioridade: 'media', celula: (l) => (aReceber(l) ? <Situacao tom="atencao">{num(l.detalhes.recebido as string) ? 'Recebida em parte' : 'A receber'}</Situacao> : <SituacaoLancamento status={l.status} tipo={l.tipo} />) },
    acoes,
  ], [opReceita.dados, lancar]);

  // Despesas: cada coluna sabe desenhar o pagamento (como antes) e o agrupamento consolidado. No agrupamento, o que
  // difere entre as despesas (datas, categoria, pagador, responsável) aparece como intervalo ou "Vários", nunca um
  // valor inventado; o valor é a soma dos pagamentos da linha, contados uma vez só.
  const colunasDespesas: Coluna<LinhaDespesa>[] = useMemo(() => {
    const datas = (itens: Lancamento[]) => itens.map((l) => l.data).filter(Boolean).sort();
    const periodoGrupo = (itens: Lancamento[]) => {
      const d = datas(itens);
      return !d.length ? '—' : d[0] === d[d.length - 1] ? dataCurta(d[0]) : `${dataCurta(d[0])} a ${dataCurta(d[d.length - 1])}`;
    };
    // Datas diferentes: o intervalo em duas linhas (de / a), para não alargar a coluna.
    const dataGrupo = (itens: Lancamento[]) => {
      const d = datas(itens);
      if (!d.length || d[0] === d[d.length - 1]) return periodoGrupo(itens);
      return <>{dataCurta(d[0])}<span class="sub">a {dataCurta(d[d.length - 1])}</span></>;
    };
    const soma = (itens: Lancamento[]) => (itens.reduce((t, l) => t + centavos(l.valor), 0) / 100).toFixed(2);
    const despesasDe = (itens: Lancamento[]) => new Set(itens.map((l) => l.despesa_id)).size;
    // Mesma empresa pagadora em todas as linhas: o grupo mostra a empresa (a conta não aparece aqui).
    const pagadorDe = (l: Lancamento) => l.pagador_lado ?? '';
    const varios = <span class="fraco">Vários</span>;
    const tituloDe = (x: Exclude<LinhaDespesa, { tipo: 'pag' }>) => (x.tipo === 'grupo' ? x.g.titulo : x.itens[0].descricao);
    return [
      { id: 'data', titulo: 'Data', prioridade: 'media', largura: '84px', ordenar: (x) => (x.tipo === 'pag' ? x.l.data : datas(x.itens).at(-1) ?? null),
        celula: (x) => <span class="num" style={{ whiteSpace: 'nowrap' }}>{x.tipo === 'pag' ? dataCurta(x.l.data) : dataGrupo(x.itens)}</span> },
      {
        id: 'descricao', titulo: 'Descrição', ordenar: (x) => (x.tipo === 'pag' ? x.l.descricao : tituloDe(x)),
        celula: (x) => {
          if (x.tipo === 'pag') {
            const l = x.l;
            const quem = x.filho ? textoDe(l.detalhes.recebedor) : null;
            const arquivo = x.filho ? textoDe(l.detalhes.arquivo_id) : null;
            return (
              <>
                <span class="principal-celula">{quem ?? l.descricao}</span>
                <span class="sub">
                  <span class="fin-so-celular">{dataCurta(l.data)} · {(l.pagador_lado && PARTE[l.pagador_lado]) || 'pagador não identificado'} · </span>
                  {x.filho ? (quem ? '' : 'quem recebeu não informado') : l.fornecedor ?? ''}
                  {arquivo && <>{quem ? '' : ' · '}<span onClick={(e) => e.stopPropagation()}><ArquivoLink id={arquivo} /></span></>}
                  {!x.filho && Number(l.detalhes.ressarcido ?? 0) > 0 && <> · ressarcido {moeda(String(l.detalhes.ressarcido))} (custo próprio menor; o pagamento fica inteiro)</>}
                </span>
              </>
            );
          }
          const exp = aberto(chaveGrupo(x));
          const titulo = tituloDe(x);
          let contagem: string;
          if (x.tipo === 'grupo') {
            const n = despesasDe(x.itens);
            contagem = n === x.g.quantidade ? plural(n, 'despesa', 'despesas') : `${n} de ${plural(x.g.quantidade, 'despesa', 'despesas')}`;
          } else contagem = plural(x.itens.length, 'pagamento', 'pagamentos');
          return (
            <span class="fin-grupo">
              <button type="button" class="fin-grupo__alternar" aria-expanded={exp} aria-label={`${exp ? 'Recolher' : 'Expandir'} ${titulo}`} onClick={(e) => { e.stopPropagation(); alternarGrupo(chaveGrupo(x)); }}>
                <ChevronRight aria-hidden="true" />
              </button>
              <span>
                <span class="principal-celula">{titulo}</span>
                <span class="sub"><span class="fin-so-celular">{periodoGrupo(x.itens)} · </span>{contagem}</span>
              </span>
            </span>
          );
        },
      },
      { id: 'categoria', titulo: 'Categoria', prioridade: 'media', ordenar: (x) => (x.tipo === 'pag' ? x.l.categoria ?? '' : unico(x.itens.map((l) => l.categoria)) ?? ''),
        celula: (x) => {
          const c = x.tipo === 'pag' ? x.l.categoria : unico(x.itens.map((l) => l.categoria));
          if (x.tipo !== 'pag' && c === null) return varios;
          return c === 'a_classificar' ? <span class="fin-falta">Sem categoria</span> : nomeCategoria(cats.dados, c);
        } },
      { id: 'valor', titulo: 'Valor', numero: true, ordenar: (x) => Number(x.tipo === 'pag' ? x.l.valor : soma(x.itens)),
        celula: (x) => <span class="num forte" style={{ whiteSpace: 'nowrap' }}>{moeda(x.tipo === 'pag' ? x.l.valor : soma(x.itens))}</span> },
      { id: 'pagador', titulo: 'Pagador', prioridade: 'media', ordenar: (x) => (x.tipo === 'pag' ? x.l.pagador_lado ?? '' : unico(x.itens.map((l) => l.pagador_lado ?? '')) ?? ''),
        celula: (x) => (x.tipo === 'pag' ? <PagadorCelula l={x.l} corrigir={corrigir} /> : unico(x.itens.map(pagadorDe)) !== null ? <PagadorCelula l={x.itens[0]} /> : varios) },
      { id: 'responsavel', titulo: 'Responsável', prioridade: 'media', ordenar: (x) => (x.tipo === 'pag' ? String(x.l.detalhes.responsavel ?? '') : unico(x.itens.map((l) => String(l.detalhes.responsavel ?? ''))) ?? ''),
        celula: (x) => {
          const r = x.tipo === 'pag' ? String(x.l.detalhes.responsavel ?? '') : unico(x.itens.map((l) => String(l.detalhes.responsavel ?? '')));
          return r === null ? varios : RESPONSAVEL[r] ?? '—';
        } },
      { id: 'situacao', titulo: 'Situação', prioridade: 'media', celula: (x) => (x.tipo === 'pag' ? <span class="linha" style={{ gap: '6px', flexWrap: 'wrap' }}><SituacaoDespesa l={x.l} /><ExtratoDoPagamento x={x.l.detalhes.extrato} /></span> : x.tipo === 'grupo' ? <SituacaoGrupo g={x.g} itens={x.itens} /> : <SituacaoDespesa l={x.itens[0]} />) },
      {
        id: 'acoes', titulo: '',
        celula: (x) => {
          if (x.tipo === 'pag') return acoes.celula(x.l);
          if (x.tipo === 'despesa') return acoes.celula(x.itens[0]);
          if (!lancar) return null;
          return (
            <span class="linha" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
              <Suspenso rotulo={`Ações para ${x.g.titulo}`} gatilho={(g) => <Botao tamanho="p" variante="fantasma" so_icone {...g} icone={<MoreHorizontal aria-hidden="true" />} />}>
                {(fechar) => (
                  <>
                    <button class="suspenso__item" role="menuitem" onClick={() => { fechar(); gerenciarGrupo(x.g.id); }}>Gerenciar agrupamento</button>
                    <button class="suspenso__item" role="menuitem" onClick={() => { fechar(); confirmar(pedidoDesfazerAgrupamento(x.g)); }}>Desfazer agrupamento</button>
                  </>
                )}
              </Suspenso>
            </span>
          );
        },
      },
    ];
  }, [cats.dados, lancar, abertos, p.busca]);

  // Totais do topo: os do backend (cada pagamento uma vez; o agrupamento nunca soma). Só quando a busca pelo nome de um
  // agrupamento trouxe pagamentos que a busca do backend não pegou, eles entram aqui, para o topo bater com a tabela.
  const extraValor = extras.reduce((t, l) => t + centavos(l.valor), 0);
  const mais = (v: string | undefined, c: number) => ((centavos(v ?? '0') + c) / 100).toFixed(2);

  const vazio = ultimo && desde ? (
    <Vazio titulo="Nenhuma movimentação no período" acao={<Botao onClick={() => p.irPara(desde, d2)}>Ver desde {dataCurta(desde, { ano: true })}</Botao>}>
      {`A mais recente antes deste período é de ${dataCurta(ultimo, { ano: true })}.`}{vista === 'despesas' && ' Comprovantes da Júlia entram na data do pagamento, não na do envio.'}
    </Vazio>
  ) : (
    <Vazio titulo="Nenhuma movimentação no período">{vista === 'receitas' ? 'Vendas do PDV entram sozinhas; outras receitas pelo botão “+ Receita”.' : 'Despesas novas entram pelo botão “+ Despesa” ou pela Júlia.'}</Vazio>
  );

  return (
    <Cartao justo>
      {lista.dados && (
        <div class="fin-totais">
          <div><span>{vista === 'despesas' ? 'Pagamentos realizados' : 'Recebimentos'}</span><strong class="num">{(lista.dados.totais.quantidade ?? lista.dados.total) + extras.length}</strong></div>
          <div><span>{vista === 'despesas' ? 'Total pago' : 'Total recebido'}</span><strong class="num">{moeda(mais(lista.dados.totais.valor, extraValor))}</strong></div>
          {vista === 'receitas' && (
            <div><span>Total a receber</span><strong class="num">{moeda(lista.dados.totais.receitas_a_receber ?? '0')}</strong>
              {centavos(emAberto) !== centavos(lista.dados.totais.receitas_a_receber ?? '0') && <button type="button" class="link pequeno" onClick={p.verAReceber}>{moeda(emAberto)} somando todas as datas</button>}
            </div>
          )}
        </div>
      )}
      <Dados consulta={lista} recurso="As movimentações" esqueleto={<EsqueletoTabela />}>
        {(r: ListaLancamentos) => (
          <>
            {vista === 'despesas' && p.agrupamentos.erro && (
              <p class="fraco" role="status" style={{ margin: '8px 20px 0' }}>
                Não foi possível carregar os agrupamentos; as despesas aparecem uma a uma. <button type="button" class="link" onClick={p.agrupamentos.recarregar}>Tentar de novo</button>
              </p>
            )}
            {vista === 'despesas' && !p.agrupamentos.dados && !p.agrupamentos.erro ? (
              // Espera os agrupamentos: sem isso as despesas agrupadas piscariam soltas antes de virar uma linha.
              <EsqueletoTabela />
            ) : vista === 'receitas' ? (
              <Tabela
                rotulo="Receitas do período"
                colunas={colunasReceitas}
                linhas={r.itens.filter((l) => TIPOS_DA_VISTA.receitas.includes(l.tipo))}
                chave={(l) => `${l.tipo}:${l.id}`}
                aoAbrir={(l) => {
                  if (l.tipo === 'venda_dia' && l.origem === 'rapidex') p.abrirRapidex(l.data);
                  else if (l.tipo === 'venda_dia') abrirDia(l);
                  else if (l.tipo === 'outra_receita') void abrirReceita(l.id);
                }}
                destaque={(l) => l.status === 'em_revisao'}
                apagada={(l) => l.status === 'cancelada'}
                ordemInicial={{ coluna: 'data', desc: true }}
                vazio={vazio}
              />
            ) : (
              <Tabela
                rotulo="Despesas do período"
                colunas={colunasDespesas}
                linhas={linhasDespesas(r)}
                chave={(x) => (x.tipo === 'pag' ? `${x.l.tipo}:${x.l.id}` : x.tipo === 'grupo' ? `grupo:${x.g.id}` : `despesa:${x.id}`)}
                filhos={(x) => (x.tipo !== 'pag' && aberto(chaveGrupo(x)) ? x.itens.map((l) => ({ tipo: 'pag' as const, l, filho: x.tipo === 'despesa' })) : null)}
                aoAbrir={(x) => {
                  if (x.tipo !== 'pag') alternarGrupo(chaveGrupo(x));
                  else if (x.l.tipo === 'despesa') abrirDespesa(x.l.id);
                  else if (x.l.tipo === 'pagamento' && x.l.despesa_id) abrirDespesa(x.l.despesa_id);
                }}
                destaque={(x) => x.tipo === 'pag' && x.l.status === 'em_revisao'}
                apagada={(x) => x.tipo === 'pag' && x.l.status === 'cancelada'}
                ordemInicial={{ coluna: 'data', desc: true }}
                vazio={vazio}
              />
            )}
            {r.total > r.itens.length && <p class="fraco" style={{ padding: '10px 20px' }}>Mostrando {r.itens.length} de {r.total}: use a busca ou o período.</p>}
          </>
        )}
      </Dados>
      {corrigirPagamento && (
        <CorrigirPagador pagamentoId={corrigirPagamento.id} titulo={`${corrigirPagamento.descricao} · ${moeda(corrigirPagamento.valor)} em ${dataCurta(corrigirPagamento.data)}`}
          aoFechar={() => setCorrigirPagamento(null)} />
      )}
    </Cartao>
  );
}

/** Aportes entre as empresas (08/12): tabela simples no padrão de Despesas. Cancelado sai da lista (fica no histórico). */
function Aportes({ de, ate, busca, confirmar, editar }: { de?: string; ate?: string; busca: string; confirmar: (p: PedidoConfirmacao) => void; editar: (a: Aporte) => void }) {
  const q = { de, ate };
  const lista = useConsulta(`financeiro/aportes?${JSON.stringify(q)}`, () => financeiro.aportes(q));
  const parte = (a: Aporte) => (a.origem_empresa ? EMPRESA[a.origem_empresa] : `Sócio: ${a.origem_nome}`);
  const cancelar = (a: Aporte): PedidoConfirmacao => ({
    titulo: 'Cancelar este aporte?', texto: 'Sai de Aportes e, se gerava valor a receber, de Repasses. Fica no histórico com o motivo.', confirmar: 'Cancelar aporte', perigo: true,
    motivo: { rotulo: 'Motivo do cancelamento' }, acao: async (m) => { await financeiro.cancelarAporte(a.id, m); atualizarFinanceiro(); }, sucesso: 'Aporte cancelado.',
  });
  const colunas: Coluna<Aporte>[] = useMemo(() => [
    { id: 'data', titulo: 'Data', prioridade: 'media', largura: '84px', ordenar: (a) => a.data, celula: (a) => <span class="num" style={{ whiteSpace: 'nowrap' }}>{dataCurta(a.data)}</span> },
    { id: 'descricao', titulo: 'Descrição', ordenar: (a) => a.descricao,
      celula: (a) => <><span class="principal-celula">{a.descricao}</span><span class="sub fin-so-celular">{dataCurta(a.data)} · {parte(a)} → {EMPRESA[a.destino_empresa]}</span></> },
    { id: 'valor', titulo: 'Valor', numero: true, ordenar: (a) => Number(a.valor), celula: (a) => <span class="num forte" style={{ whiteSpace: 'nowrap' }}>{moeda(a.valor)}</span> },
    { id: 'origem', titulo: 'Empresa pagadora', prioridade: 'media', ordenar: (a) => parte(a), celula: parte },
    { id: 'destino', titulo: 'Empresa destinatária', prioridade: 'media', ordenar: (a) => a.destino_empresa, celula: (a) => EMPRESA[a.destino_empresa] },
    { id: 'ressarcimento', titulo: 'Gera ressarcimento', prioridade: 'media', ordenar: (a) => (a.reembolsavel ? 1 : 0), celula: (a) => (a.reembolsavel ? 'Sim' : 'Não') },
    { id: 'comprovante', titulo: 'Comprovante', prioridade: 'media', celula: (a) => (a.arquivo_id ? <span onClick={(e) => e.stopPropagation()}><ArquivoLink id={a.arquivo_id} /></span> : <span class="fraco">—</span>) },
    { id: 'acoes', titulo: '',
      celula: (a) => (
        <span class="linha" style={{ gap: '2px', justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
          <Botao tamanho="p" variante="fantasma" so_icone aria-label={`Editar ${a.descricao}`} icone={<Pencil aria-hidden="true" />} onClick={(e: Event) => { e.stopPropagation(); editar(a); }} />
          <Suspenso rotulo={`Ações para ${a.descricao}`} gatilho={(g) => <Botao tamanho="p" variante="fantasma" so_icone {...g} icone={<MoreHorizontal aria-hidden="true" />} />}>
            {(fechar) => <button class="suspenso__item" role="menuitem" style={{ color: 'var(--perigo)' }} onClick={() => { fechar(); confirmar(cancelar(a)); }}>Cancelar aporte</button>}
          </Suspenso>
        </span>
      ) },
  ], []);
  return (
    <Cartao justo>
      <Dados consulta={lista} recurso="Os aportes" esqueleto={<EsqueletoTabela />}>
        {(r: ListaAportes) => {
          const termo = semAcento(busca);
          const itens = r.itens.filter((a) => !a.cancelado_em && (!termo || semAcento(a.descricao).includes(termo)));
          const total = itens.reduce((t, a) => t + centavos(a.valor), 0) / 100;
          return (
            <>
              <div class="fin-totais">
                <div><span>Aportes</span><strong class="num">{itens.length}</strong></div>
                <div><span>Total aportado</span><strong class="num">{moeda(total)}</strong></div>
              </div>
              {!termo && (r.por_origem?.length ?? 0) > 0 && (
                <ul class="lista" aria-label="Aportes por sócio e empresa">{r.por_origem!.map((o) => (
                  <li key={`${o.origem_tipo}-${o.nome}`} class="lista__item">
                    <span class="lista__texto"><strong>{o.origem_tipo === 'empresa' ? EMPRESA[o.nome as keyof typeof EMPRESA] ?? o.nome : o.nome}</strong>
                      <span>{Number(o.a_devolver) > 0 ? `Falta devolver ${moeda(o.a_devolver)}` : 'Nada a devolver'}{Number(o.devolvido) > 0 ? ` · devolvido ${moeda(o.devolvido)}` : ''}</span></span>
                    <span class="num">{moeda(o.aportado)}</span>
                  </li>
                ))}</ul>
              )}
              <Tabela rotulo="Aportes do período" colunas={colunas} linhas={itens} chave={(a) => a.id} aoAbrir={editar}
                ordemInicial={{ coluna: 'data', desc: true }}
                vazio={<Vazio titulo="Nenhum aporte no período">Aportes entre as empresas entram pelo botão “+ Aporte”.</Vazio>} />
            </>
          );
        }}
      </Dados>
    </Cartao>
  );
}

/** Receita confirmada com saldo a receber (0055: total ou só o restante depois de um sinal). */
const aReceber = (l: Lancamento) => l.tipo === 'outra_receita' && l.status === 'confirmada' && (num(l.detalhes.saldo as string) ?? (l.detalhes.recebido_em ? 0 : 1)) > 0;

function situacaoReceita(l: Lancamento): string {
  const d = l.detalhes as Record<string, string | number | null | undefined>;
  if (d.recebido_em) return `recebida em ${dataCurta(d.recebido_em as string)}`;
  if (num(d.recebido as string)) return `contratado ${moeda(l.valor)} · recebido ${moeda(d.recebido as string)} · falta ${moeda(d.saldo as string)}`;
  if (d.vencimento) return `a receber · vence ${dataCurta(d.vencimento as string)}`;
  return 'a receber';
}

/** Detalhe de um dia de vendas: só o que a Eyemobile informa. Venda não é dinheiro já recebido no banco. */
function VendasDoDia({ dia, aoFechar }: { dia: Lancamento | null; aoFechar: () => void }) {
  const relatorio = useConsulta(dia ? `financeiro/vendas-dia:${dia.data}` : null, () => financeiro.vendas(dia!.data, dia!.data, 'dia'));
  if (!dia) return <Gaveta aberta={false} aoFechar={aoFechar} titulo="">{null}</Gaveta>;
  const d = dia.detalhes as Record<string, string | number | null | undefined>;
  const linha = (rotulo: string, valor: string | number | null | undefined, dinheiro = true) =>
    valor === undefined || valor === null ? null : <Fragment key={rotulo}><dt>{rotulo}</dt><dd class="num">{dinheiro ? moeda(valor) : String(valor)}</dd></Fragment>;
  return (
    <Gaveta aberta aoFechar={aoFechar} titulo={`Vendas de ${dataCurta(dia.data, { ano: true, semana: true })}`} subtitulo="Eyemobile (PDV)">
      <div class="pilha">
        <dl class="definicoes">
          {linha('Vendas', d.vendas, false)}
          {linha('Faturamento (como na Eyemobile)', dia.valor)}
          {linha('Taxa de serviço (no faturamento)', d.taxa_servico)}
          {linha('Descontos', d.descontos)}
          {linha('Devoluções', d.devolucoes)}
          {linha('Receita líquida (sem a taxa, menos devoluções)', d.receita_liquida)}
          {linha('Recebido no PDV', d.recebido_pdv)}
        </dl>
        <section class="pilha pilha--p">
          <h3 class="secao-titulo">Por forma de pagamento</h3>
          <Dados consulta={relatorio} recurso="As formas de pagamento do dia" compacto esqueleto={<Esqueleto linhas={3} />}>
            {(r) => (r.disponivel && r.por_meio.length ? (
              <dl class="definicoes">
                {r.por_meio.map((m) => <Fragment key={m.meio}><dt>{MEIO[m.meio as keyof typeof MEIO] ?? m.meio} <span class="fraco">({plural(m.pagamentos, 'pagamento', 'pagamentos')})</span></dt><dd class="num">{moeda(m.valor)}</dd></Fragment>)}
              </dl>
            ) : <p class="fraco">A Eyemobile não informou as formas de pagamento deste dia.</p>)}
          </Dados>
        </section>
        <p class="fraco">Valores registrados no PDV. Consumo de funcionário e cortesia (formas que não totalizam na Eyemobile) ficam fora do faturamento. Venda não é dinheiro já recebido no banco: o cartão cai depois, com a taxa da adquirente.</p>
      </div>
    </Gaveta>
  );
}
