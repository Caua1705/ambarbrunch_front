// Vendas: faturamento do PDV (Eyemobile) por dia, semana ou mês, com ticket médio e o recebido por meio.
// Faturamento PDV = o total da Eyemobile (com a taxa de serviço); receita líquida = sem a taxa. Nomes diferentes, sempre.
// Rota: GET /admin/financeiro/relatorios/vendas?de&ate&agrupar=dia|semana|mes (até 400 dias). Os números vêm prontos do
// backend (view oficial v_vendas_dia): aqui só se escolhe o período e se formata. Sem a loja ligada, "—", nunca zero.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Wallet, Receipt, Percent, HandCoins, RefreshCw, Store, ShoppingBag } from 'lucide-preact';
import type { ContextoPainel } from '../../lib/sessao';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { moeda, num, inteiro, plural, dataCurta, mesAno, mesCurto, hojeISO, inicioMes, fimMes, somarDias, somarMeses, relativo, dataHora } from '../../lib/formato';
import { lerParam, gravarParams } from '../../lib/rotas';
import { Cartao, Segmentado, Indicador, Aviso, Situacao } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import { Tabela, type Coluna } from '../../ui/tabela';
import { GraficoBarras, Legenda } from '../../ui/graficos';
import type { AgrupamentoVendas, CanalFaturamento, PeriodoVendas, RelatorioVendas } from '../../lib/tipos/financeiro';
import { MEIO } from './comum';
import { FaturamentoConsolidadoBloco } from './Faturamento';

const CANAIS: CanalFaturamento[] = ['todos', 'presencial', 'delivery'];

type Periodo = '7dias' | 'mes' | 'mes_anterior' | '90dias' | '12meses' | 'personalizado';
const PERIODOS: { valor: Periodo; rotulo: string }[] = [
  { valor: '7dias', rotulo: 'Últimos 7 dias' },
  { valor: 'mes', rotulo: 'Este mês' },
  { valor: 'mes_anterior', rotulo: 'Mês passado' },
  { valor: '90dias', rotulo: 'Últimos 90 dias' },
  { valor: '12meses', rotulo: 'Últimos 12 meses' },
  { valor: 'personalizado', rotulo: 'Escolher datas…' },
];
const AGRUPAR: AgrupamentoVendas[] = ['dia', 'semana', 'mes'];

/** Datas do período escolhido (só o calendário; os números são todos do backend). */
function intervalo(p: Periodo, de: string, ate: string): [string, string] {
  const hoje = hojeISO();
  if (p === '7dias') return [somarDias(hoje, -6), hoje];
  if (p === 'mes') return [inicioMes(hoje), hoje];
  if (p === 'mes_anterior') {
    const a = somarMeses(inicioMes(hoje), -1);
    return [a, fimMes(a)];
  }
  if (p === '90dias') return [somarDias(hoje, -89), hoje];
  if (p === '12meses') return [somarMeses(inicioMes(hoje), -11), hoje];
  return [de || inicioMes(hoje), ate || hoje];
}

function rotuloPeriodo(agrupar: AgrupamentoVendas, p: PeriodoVendas) {
  if (agrupar === 'mes') return mesAno(p.inicio);
  if (agrupar === 'semana') return `${dataCurta(p.primeiro_dia)} a ${dataCurta(p.ultimo_dia)}`;
  return dataCurta(p.inicio, { semana: true });
}

function rotuloCurto(agrupar: AgrupamentoVendas, p: PeriodoVendas) {
  if (agrupar === 'mes') return mesCurto(p.inicio);
  return dataCurta(agrupar === 'semana' ? p.primeiro_dia : p.inicio);
}

export function Vendas(_: { contexto: ContextoPainel }) {
  const inicialAgrupar = lerParam('agrupar') as AgrupamentoVendas | null;
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [agrupar, setAgrupar] = useState<AgrupamentoVendas>(inicialAgrupar && AGRUPAR.includes(inicialAgrupar) ? inicialAgrupar : 'dia');
  // Canal (0045): filtra o faturamento consolidado — Presencial (Eyemobile) ou Delivery (Rapidex, com retirada).
  const inicialCanal = lerParam('canal') as CanalFaturamento | null;
  const [canal, setCanal] = useState<CanalFaturamento>(inicialCanal && CANAIS.includes(inicialCanal) ? inicialCanal : 'todos');
  useEffect(() => gravarParams({ agrupar: agrupar === 'dia' ? null : agrupar, canal: canal === 'todos' ? null : canal }), [agrupar, canal]);
  useEffect(() => () => gravarParams({ agrupar: null, canal: null }), []);

  const [d1, d2] = intervalo(periodo, de, ate);
  const consulta = useConsulta(`financeiro/vendas:${d1}:${d2}:${agrupar}:${canal}`, () => financeiro.vendas(d1, d2, agrupar, canal));

  const mudarPeriodo = (p: Periodo) => {
    setPeriodo(p);
    // 12 meses por dia vira uma tabela enorme: agrupa por mês, como no painel antigo.
    if (p === '12meses' && agrupar === 'dia') setAgrupar('mes');
  };

  return (
    <>
      <p class="suave pequeno">Faturamento do PDV (Eyemobile) por período. A venda entra uma vez; o repasse da Stone é recebimento, não receita.</p>
      <div class="filtros">
        <select class="selecao" aria-label="Período" value={periodo} onChange={(e) => mudarPeriodo(e.currentTarget.value as Periodo)}>
          {PERIODOS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
        </select>
        {periodo === 'personalizado' && (
          <>
            <input type="date" class="entrada" style={{ width: 'auto' }} aria-label="De" value={de || d1} max={ate || d2} onChange={(e) => setDe(e.currentTarget.value)} />
            <input type="date" class="entrada" style={{ width: 'auto' }} aria-label="Até" value={ate || d2} min={de || d1} max={hojeISO()} onChange={(e) => setAte(e.currentTarget.value)} />
          </>
        )}
        <Segmentado<AgrupamentoVendas> rotulo="Agrupar por" valor={agrupar} aoMudar={setAgrupar} opcoes={[{ valor: 'dia', rotulo: 'Dia' }, { valor: 'semana', rotulo: 'Semana' }, { valor: 'mes', rotulo: 'Mês' }]} />
        <Segmentado<CanalFaturamento> rotulo="Canal" valor={canal} aoMudar={setCanal} opcoes={[{ valor: 'todos', rotulo: 'Todos' }, { valor: 'presencial', rotulo: 'Presencial' }, { valor: 'delivery', rotulo: 'Delivery' }]} />
      </div>
      <Dados consulta={consulta} recurso="O relatório de vendas" esqueleto={<Esqueleto linhas={8} altura={28} />}>
        {(r: RelatorioVendas) => (
          <>
            {r.consolidado && <Cartao titulo="Faturamento" descricao="Presencial (Eyemobile) + Delivery (Rapidex, com retirada)"><FaturamentoConsolidadoBloco c={r.consolidado} /></Cartao>}
            {canal === 'delivery' ? null : r.disponivel ? <Relatorio r={r} /> : (
              <Cartao>
                <Vazio icone={<Store aria-hidden="true" />} titulo="Vendas indisponíveis">{r.motivo}</Vazio>
              </Cartao>
            )}
          </>
        )}
      </Dados>
    </>
  );
}

function Relatorio({ r }: { r: Extract<RelatorioVendas, { disponivel: true }> }) {
  const t = r.totais;
  const s = r.sincronizacao;
  const colunas: Coluna<PeriodoVendas>[] = useMemo(() => [
    { id: 'periodo', titulo: r.agrupar === 'mes' ? 'Mês' : r.agrupar === 'semana' ? 'Semana' : 'Dia', ordenar: (p) => p.inicio, celula: (p) => <span style={{ whiteSpace: 'nowrap' }}>{rotuloPeriodo(r.agrupar, p)}</span> },
    { id: 'vendas', titulo: 'Vendas', numero: true, prioridade: 'media', ordenar: (p) => p.vendas, celula: (p) => <span class="num">{inteiro(p.vendas)}</span> },
    { id: 'faturamento', titulo: 'Faturamento PDV', numero: true, ordenar: (p) => num(p.faturamento_pdv), celula: (p) => <span class="num forte" style={{ whiteSpace: 'nowrap' }}>{moeda(p.faturamento_pdv)}</span> },
    { id: 'bruto', titulo: 'Bruto', numero: true, prioridade: 'baixa', ordenar: (p) => num(p.faturamento_bruto), celula: (p) => <span class="num">{moeda(p.faturamento_bruto)}</span> },
    { id: 'descontos', titulo: 'Descontos', numero: true, prioridade: 'baixa', celula: (p) => <span class="num">{moeda(p.descontos)}</span> },
    { id: 'devolucoes', titulo: 'Devoluções', numero: true, prioridade: 'baixa', celula: (p) => <span class="num">{moeda(p.devolucoes)}</span> },
    { id: 'liquida', titulo: 'Receita líquida', numero: true, ordenar: (p) => num(p.receita_liquida), celula: (p) => <span class="num" style={{ whiteSpace: 'nowrap' }}>{moeda(p.receita_liquida)}</span> },
    { id: 'ticket', titulo: 'Ticket por venda', numero: true, prioridade: 'media', ordenar: (p) => num(p.ticket_medio_venda), celula: (p) => <span class="num">{moeda(p.ticket_medio_venda)}</span> },
    { id: 'servico', titulo: 'Taxa de serviço*', numero: true, prioridade: 'baixa', celula: (p) => <span class="num">{moeda(p.taxa_servico)}</span> },
  ], [r.agrupar]);

  return (
    <>
      {s.atrasada ? (
        <Aviso tom="atencao" icone={<RefreshCw aria-hidden="true" />}>
          <strong>Sincronização da Eyemobile atrasada ou com falhas</strong> (última com sucesso: {dataHora(s.ultimo_sucesso_em)}; falhas seguidas: {inteiro(s.falhas_seguidas)}). Os números de vendas podem estar incompletos.
        </Aviso>
      ) : (
        <p class="fraco">Eyemobile sincronizada {relativo(s.ultimo_sucesso_em)}.</p>
      )}

      {r.conferencia?.situacao === 'divergente' ? (
        <Aviso tom="atencao">
          <strong>Em conferência:</strong> a Eyemobile e o sistema não bateram em {r.conferencia.dias_divergentes.map((d) => `${dataCurta(d.dia)} (Eyemobile ${moeda(d.faturamento_pdv)} × sistema ${moeda(d.faturamento_interno)})`).join(', ')}. Os totais deste período ainda não estão confirmados.
        </Aviso>
      ) : r.conferencia?.situacao === 'conferido' ? (
        <p class="fraco">Conferido com a Eyemobile, venda a venda{r.conferencia.ultima_em ? ` (${relativo(r.conferencia.ultima_em)})` : ''}.</p>
      ) : null}

      <section class="indicadores" aria-label="Totais do período">
        <Indicador rotulo="Faturamento PDV" medio icone={<ShoppingBag aria-hidden="true" />} valor={moeda(t.faturamento_pdv)} rodape={<>{r.conferencia?.situacao === 'divergente' && <Situacao tom="atencao">Em conferência</Situacao>} {`Total da Eyemobile · ${plural(t.vendas, 'venda', 'vendas')}`}</>} />
        <Indicador rotulo="Receita líquida" medio icone={<Wallet aria-hidden="true" />} valor={moeda(t.receita_liquida)} rodape="Sem a taxa de serviço, menos devoluções" />
        <Indicador rotulo="Ticket médio presencial" medio icone={<Receipt aria-hidden="true" />} valor={moeda(t.ticket_medio_venda)} rodape={`Por pagamento ${moeda(t.ticket_medio_pagamento)} · ${plural(t.pagamentos ?? 0, 'pagamento', 'pagamentos')}`} />
        <Indicador rotulo="Taxa de serviço" medio icone={<HandCoins aria-hidden="true" />} valor={moeda(t.taxa_servico)} rodape="Fora da receita (vai para a equipe)" />
        <Indicador rotulo="Descontos" medio icone={<Percent aria-hidden="true" />} valor={moeda(t.descontos)} rodape={`Devoluções ${moeda(t.devolucoes)} · ${plural(t.vendas_canceladas, 'cancelada', 'canceladas')}`} />
      </section>

      {r.periodos.length > 1 && (
        <Cartao titulo="Receita líquida por período" descricao={`${dataCurta(r.de, { ano: true })} a ${dataCurta(r.ate, { ano: true })}`}>
          <div class="pilha">
            <GraficoBarras
              rotulo="Receita líquida de vendas por período"
              rotulos={r.periodos.map((p) => rotuloCurto(r.agrupar, p))}
              formatar={(v) => moeda(v)}
              series={[{ nome: 'Receita líquida', cor: 'var(--receita)', valores: r.periodos.map((p) => num(p.receita_liquida)) }]}
            />
            <Legenda series={[{ nome: 'Receita líquida', cor: 'var(--receita)' }]} />
          </div>
        </Cartao>
      )}

      <div class="duas-colunas">
        <Cartao titulo="Vendas por período" justo>
          <Tabela
            rotulo="Vendas por período"
            colunas={colunas}
            linhas={r.periodos}
            chave={(p) => p.inicio}
            ordemInicial={{ coluna: 'periodo', desc: true }}
            vazio={<Vazio compacto titulo="Nenhuma venda no período">Mude o período. Dias sem venda (loja fechada) não aparecem.</Vazio>}
          />
        </Cartao>
        <Cartao titulo="Recebido por meio" descricao="Registrado no PDV, não o crédito no banco" justo>
          {r.por_meio.length ? (
            <ul class="lista">
              {r.por_meio.map((m) => (
                <li key={m.meio} class="lista__item">
                  <span class="lista__texto"><strong>{MEIO[m.meio] ?? m.meio}</strong><span>{plural(m.pagamentos, 'pagamento', 'pagamentos')}</span></span>
                  <span class="lista__fim" style={{ color: 'var(--texto)' }}><span class="num forte">{moeda(m.valor)}</span></span>
                </li>
              ))}
            </ul>
          ) : (
            <Vazio compacto titulo="Nenhum pagamento no período" />
          )}
        </Cartao>
      </div>
      <p class="fraco">* {r.observacao}</p>
    </>
  );
}
