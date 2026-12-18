// Visão Geral: o painel executivo. Responde "quanto vendemos, quanto gastamos, estamos positivos e o que mais pesou?"
// com UM filtro de período para tudo. Pendências não moram aqui: ficam no sino do topo (layout/avisos.ts).
//
// Fontes (todas oficiais do backend; nada é recalculado aqui):
//  - Faturamento PDV e ticket médio por venda: GET /financeiro/relatorios/vendas (view v_vendas_dia — a venda da
//    Eyemobile, uma vez só; o repasse da Stone é recebimento, não receita). Faturamento PDV é o MESMO total da Eyemobile
//    (com a taxa de serviço); a receita líquida (sem a taxa) aparece com esse nome, nunca como se fossem o mesmo número
//    (divergência de 14/11/2026: Eyemobile R$ 1.318,90 × "Receita" R$ 1.199,00 = taxa de serviço de 10%).
//  - Conferência Eyemobile × banco (`conferencia` no mesmo relatório): dia que não bateu deixa os números de vendas
//    "Em conferência" em vez de confirmados. 08/12/2026: sem faixa amarela fixa; uma linha discreta abre o detalhe (dia,
//    Eyemobile × sistema, diferença e motivo). Consumo de funcionário/cortesia (forma que não totaliza) já fica fora do
//    faturamento no backend (0055) e não gera divergência.
//  - Receitas, Despesas, Resultado, gráfico Receitas × despesas e Despesas por categoria (18/12/2026): UMA chamada,
//    GET /financeiro/relatorios/painel?regime= (financeiro/regimes.py, a estrutura única do backend), no regime escolhido no
//    seletor discreto Competência | Caixa (padrão: competência). Competência = cada despesa no período a que se refere
//    (folha de novembro paga em dezembro é de novembro); caixa = o que saiu pela data do pagamento. O resultado por
//    competência é o gerencial quando tudo é conhecido e, sem CMV, o "Resultado parcial" com o que falta; no caixa é o
//    "Saldo de caixa" (entradas − saídas, não é saldo bancário). Nada aqui soma ou recalcula: os baldes do gráfico, as
//    categorias, a comparação com o período anterior e o mês completo × transcorrido vêm prontos.
//  - Produtos mais vendidos: GET /estoque/analises/produtos?consolidado=true — Eyemobile (presencial) + itens do Rapidex
//    (delivery e retirada), só vendas que faturam. 0056: o produto do Rapidex vinculado ao produto interno (Financeiro →
//    Produtos do Rapidex) soma numa linha só; sem vínculo, cada um fica com a sua fonte (nome parecido nunca junta). Sem eles, as vendas por forma de pagamento do próprio relatório de vendas.
//  - Receitas: competência = faturamento (Presencial + Delivery, com as taxas) + outras receitas pela competência;
//    caixa = faturamento + outras pela data do recebimento (receitas_recebidas, a mesma conta da Júlia). Ticket médio
//    continua comercial (relatório de vendas).
//
// Estados: sem a loja do PDV ligada, o backend responde `disponivel: false` e a tela mostra "—", nunca zero, sem faixa de
// aviso. Falha de API é outra coisa: fica no próprio indicador ou cartão, com "Tentar de novo", e nunca vira "sem vendas".
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { AlertTriangle, CalendarCheck, Users } from 'lucide-preact';
import type { ContextoPainel } from '../../lib/sessao';
import { pode, type Modulo } from '../../lib/permissoes';
import { useConsulta, type Consulta } from '../../lib/consulta';
import { reservas } from '../../lib/api/reservas';
import { financeiro } from '../../lib/api/financeiro';
import { estoque } from '../../lib/api/estoque';
import { moeda, num, hojeISO, dataLonga, dataCurta, inteiro, plural, relativo, mesAno, mesCurto, decimal } from '../../lib/formato';
import { lerParam, gravarParams } from '../../lib/rotas';
import { Raiz, Dialogo } from '../../ui/camadas';
import { Indicador, Cartao, Segmentado, Variacao, Situacao, Aviso, Botao } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import { GraficoBarras, Legenda, Ranking } from '../../ui/graficos';
import type { FaltaResultado, PainelFinanceiro, Regime, RelatorioVendas } from '../../lib/tipos/financeiro';
import { statusBase } from '../reservas/comum';
import { OPCOES, MAX_DIAS, periodoDe, anterior, mesDoPeriodo, agrupamento, janelaGrafico, dias, type TipoPeriodo, type Periodo } from './periodo';

/** Regime dos números financeiros (18/12/2026): competência é o padrão dos indicadores de desempenho. */
const REGIMES: { valor: Regime; rotulo: string }[] = [
  { valor: 'competencia', rotulo: 'Competência' },
  { valor: 'caixa', rotulo: 'Caixa' },
];
const lerRegime = (v: string | null): Regime => (v === 'caixa' ? 'caixa' : 'competencia');

const COR_RECEITA = 'var(--receita)';
const COR_DESPESA = 'var(--despesa)';

const SEM_VENDAS = 'Sem vendas sincronizadas';

/** Indicadores limpos (17/11): o rodapé só traz o status essencial (Em conferência, variação, qualidade, falha); sem
 * nada disso, o cartão fica sem rodapé. */
const variacao = (atual: number | null, ant: number | null, inverter = false) => (atual === null || ant === null || ant === 0 ? null : <Variacao atual={atual} anterior={ant} inverter={inverter} />);
const rodape = (...partes: (ComponentChildren | null)[]) => { const v = partes.filter((x) => x !== null && x !== undefined && x !== false); return v.length ? <>{v}</> : null; };

const lerTipo = (v: string | null): TipoPeriodo => (OPCOES.some((o) => o.valor === v) ? (v as TipoPeriodo) : 'mes');

export default function VisaoGeral({ contexto }: { contexto: ContextoPainel }) {
  const papel = contexto.usuario.papel;
  const liberado = (m: Modulo) => contexto.modulos.includes(m);
  const gerencia = pode(papel, 'visao.financeiro') && liberado('financeiro');

  return (
    <Raiz>
      <header class="cabecalho cabecalho--saudacao">
        <div>
          <h2>{saudacao()}, {contexto.usuario.nome.split(' ')[0]}</h2>
          <p>{dataLonga(hojeISO())}</p>
        </div>
      </header>
      {gerencia ? <Executiva produtos={liberado('estoque') && pode(papel, 'estoque.analises_custo')} /> : liberado('reservas') ? <SoReservas /> : null}
    </Raiz>
  );
}

function saudacao() {
  const h = Number(new Date().toLocaleString('en-US', { timeZone: 'America/Fortaleza', hour: 'numeric', hour12: false }));
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

function rotuloPeriodo(p: Periodo) {
  if (p.tipo === 'hoje') return 'hoje';
  if (p.tipo === '7d') return 'nos últimos 7 dias';
  if (p.tipo === '30d') return 'nos últimos 30 dias';
  if (p.tipo === 'mes') return `em ${mesAno(p.de).toLowerCase()} até hoje`;
  return p.de === p.ate ? `em ${dataCurta(p.de, { ano: true })}` : `de ${dataCurta(p.de)} a ${dataCurta(p.ate, { ano: true })}`;
}

/** Erro discreto de um indicador. Enquanto ele aparece o cartão não é link: botão dentro de link não funciona. */
function FalhaIndicador({ consulta }: { consulta: Consulta<unknown> }) {
  return (
    <span class="indicador__falha" role="status">
      <AlertTriangle aria-hidden="true" /> {consulta.erro?.message}{' '}
      <button type="button" class="link" onClick={consulta.recarregar}>Tentar de novo</button>
    </span>
  );
}

function Executiva({ produtos }: { produtos: boolean }) {
  const hoje = hojeISO();
  const [tipo, setTipoEstado] = useState<TipoPeriodo>(() => lerTipo(lerParam('periodo')));
  const [regime, setRegimeEstado] = useState<Regime>(() => lerRegime(lerParam('regime')));
  const [pers, setPers] = useState(() => ({ de: lerParam('de') ?? periodoDe('30d').de, ate: lerParam('ate') ?? hoje }));
  const setTipo = (t: TipoPeriodo) => {
    setTipoEstado(t);
    gravarParams({ periodo: t === 'mes' ? null : t, de: t === 'personalizado' ? pers.de : null, ate: t === 'personalizado' ? pers.ate : null });
  };
  const setRegime = (r: Regime) => {
    setRegimeEstado(r);
    gravarParams({ regime: r === 'competencia' ? null : r });
  };
  const persValido = pers.de <= pers.ate && pers.ate <= hoje && dias(pers.de, pers.ate) <= MAX_DIAS;
  const p = periodoDe(tipo === 'personalizado' && !persValido ? '30d' : tipo, pers);
  const ant = anterior(p);
  const mes = mesDoPeriodo(p);
  const janela = janelaGrafico(p);
  const agrupar = agrupamento(janela.de, janela.ate);

  const vendas = useConsulta(`financeiro/relatorios/vendas:${p.de}:${p.ate}`, () => financeiro.vendas(p.de, p.ate, 'dia'));
  const vendasAnt = useConsulta(`financeiro/relatorios/vendas:${ant.de}:${ant.ate}`, () => financeiro.vendas(ant.de, ant.ate, 'dia'));
  // 18/12/2026: receitas, despesas, resultado, gráfico e categorias saem de UMA chamada (financeiro/regimes.py), no regime
  // escolhido. O painel não soma nem recalcula nada.
  const painel = useConsulta(
    `financeiro/relatorios/painel:${regime}:${p.de}:${p.ate}:${janela.ampliada ? '-' : agrupar}:${ant.de}:${ant.ate}`,
    () => financeiro.painel({ de: p.de, ate: p.ate, regime, agrupar: janela.ampliada ? undefined : agrupar, anterior_de: ant.de, anterior_ate: ant.ate }),
  );
  const painelJanela = useConsulta(
    janela.ampliada ? `financeiro/relatorios/painel:${regime}:${janela.de}:${janela.ate}:${agrupar}` : null,
    () => financeiro.painel({ de: janela.de, ate: janela.ate, regime, agrupar }),
  );
  const grafico = janela.ampliada ? painelJanela : painel;
  const maisVendidos = useConsulta(produtos ? `estoque/analises/produtos:consolidado:${p.de}:${p.ate}` : null, () => estoque.produtos(p.de, p.ate, 'quantidade', true));

  const v = vendas.dados?.disponivel ? vendas.dados : null;
  const va = vendasAnt.dados?.disponivel ? vendasAnt.dados : null;
  const divergentes = v?.conferencia?.situacao === 'divergente' ? v.conferencia.dias_divergentes : [];
  const emConferencia = divergentes.length > 0 ? <Situacao tom="atencao">Em conferência</Situacao> : null;
  const [verConferencia, setVerConferencia] = useState(false);
  const naPeriodo = rotuloPeriodo(p);
  const fin = painel.dados;
  const rec = fin?.receitas;
  const desp = fin?.despesas;
  const res = fin?.resultado;
  const competencia = regime === 'competencia';
  // Só cai para "formas de pagamento" quando não há análise por produto. Erro de API aparece no cartão, com nova tentativa.
  const semProdutos = !produtos || maisVendidos.erro?.tipo === 'nao_implantado' || (maisVendidos.dados?.length === 0 && !!v?.por_meio.length);
  const linkResultado = competencia ? (mes ? `/admin/financeiro?aba=relatorios&relatorio=resultado&mes=${mes}` : '/admin/financeiro?aba=relatorios&relatorio=resultado') : '/admin/financeiro?tipo=despesas';

  return (
    <>
      <div class="filtro-periodo">
        <Segmentado rotulo="Período" valor={tipo} aoMudar={setTipo} opcoes={OPCOES} />
        {tipo === 'personalizado' && (
          <div class="filtro-periodo__datas">
            <label class="sr" for="vg-de">De</label>
            <input id="vg-de" class="entrada entrada--data" type="date" value={pers.de} max={hoje} onChange={(e) => { const de = e.currentTarget.value; setPers((x) => ({ ...x, de })); gravarParams({ de }); }} />
            <span aria-hidden="true">até</span>
            <label class="sr" for="vg-ate">Até</label>
            <input id="vg-ate" class="entrada entrada--data" type="date" value={pers.ate} max={hoje} onChange={(e) => { const ate = e.currentTarget.value; setPers((x) => ({ ...x, ate })); gravarParams({ ate }); }} />
            {!persValido && <span class="campo__erro" role="alert">Escolha até {MAX_DIAS} dias, sem datas futuras. Mostrando os últimos 30 dias.</span>}
          </div>
        )}
        <div class="filtro-periodo__regime" title={competencia ? 'Cada despesa no período a que se refere, mesmo paga antes ou depois.' : 'O que efetivamente entrou e saiu, pela data do pagamento.'}>
          <Segmentado rotulo="Regime" valor={regime} aoMudar={setRegime} opcoes={REGIMES} />
        </div>
      </div>

      {v?.sincronizacao.atrasada && p.ate === hoje && (
        <Aviso tom="atencao">
          <strong>Vendas desatualizadas.</strong> {v.sincronizacao.ultimo_sucesso_em ? `Última sincronização com a Eyemobile ${relativo(v.sincronizacao.ultimo_sucesso_em)}.` : 'A sincronização com a Eyemobile ainda não concluiu.'} Os números de hoje podem estar incompletos.
        </Aviso>
      )}

      {divergentes.length > 0 && (
        <p class="suave pequeno" role="status" style={{ margin: 0 }}>
          Vendas em conferência em {plural(divergentes.length, 'dia', 'dias')}.{' '}
          <button type="button" class="link" onClick={() => setVerConferencia(true)}>Ver detalhe</button>
        </p>
      )}
      <Dialogo
        aberto={verConferencia}
        aoFechar={() => setVerConferencia(false)}
        titulo="Vendas em conferência"
        acoes={<Botao onClick={() => setVerConferencia(false)}>Fechar</Botao>}
      >
        <p class="suave">Dias em que o faturamento do sistema não bateu com o da Eyemobile na última conferência. Faturamento e ticket desses dias ficam marcados até a próxima conferência.</p>
        <ul class="pilha pilha--p" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {divergentes.map((d) => (
            <li key={`${d.dia}:${d.loja}`}>
              <strong>{dataCurta(d.dia, { ano: true })}</strong>: Eyemobile {moeda(d.faturamento_pdv)} · sistema {moeda(d.faturamento_interno)} · diferença {moeda(d.diferenca)}
              {d.motivos?.length ? <div class="suave pequeno">{d.motivos.join('; ')}</div> : null}
            </li>
          ))}
        </ul>
      </Dialogo>

      <section class="indicadores" aria-label="Indicadores do período">
        <Indicador
          rotulo={competencia ? 'Receitas' : 'Receitas recebidas'}
          carregando={painel.carregando}
          valor={rec?.total != null ? moeda(rec.total) : '—'}
          rodape={
            painel.erro ? <FalhaIndicador consulta={painel} />
            : rec && !rec.disponivel ? SEM_VENDAS
            : rec ? rodape(
                !rec.completo ? <Situacao tom="atencao">Parcial</Situacao> : emConferencia,
                <span>{origensReceitas(rec)}</span>,
                variacao(num(rec.total), fin?.anterior ? num(fin.anterior.receitas) : null),
              )
            : null
          }
          href={painel.erro ? undefined : '/admin/financeiro?aba=relatorios&relatorio=vendas'}
        />
        <Indicador
          rotulo={competencia ? 'Despesas' : 'Despesas pagas'}
          carregando={painel.carregando}
          valor={desp ? moeda(desp.total) : '—'}
          rodape={
            painel.erro ? <FalhaIndicador consulta={painel} />
            : desp ? rodape(
                competencia && num(desp.detalhe.a_pagar?.valor ?? null) ? <span>{moeda(desp.detalhe.a_pagar!.valor)} a pagar</span> : null,
                !competencia && num(desp.detalhe.ressarcido ?? null) ? <span>{moeda(desp.detalhe.ressarcido!)} ressarcidos</span> : null,
                variacao(num(desp.total), fin?.anterior ? num(fin.anterior.despesas) : null, true),
              )
            : null
          }
          href={painel.erro ? undefined : '/admin/financeiro?tipo=despesas'}
        />
        <Indicador
          rotulo={!competencia ? 'Saldo de caixa' : res && res.tipo === 'parcial' ? 'Resultado parcial' : 'Resultado gerencial'}
          carregando={painel.carregando}
          valor={res && res.valor !== null ? <span class={num(res.valor)! < 0 ? 'negativo' : 'positivo'}>{moeda(res.valor)}</span> : '—'}
          rodape={
            painel.erro ? <FalhaIndicador consulta={painel} />
            : res ? rodape(
                res.tipo === 'caixa' ? <span>Entradas − saídas · não é saldo bancário</span>
                : res.tipo === 'gerencial' ? <Situacao tom={res.completo ? 'ok' : 'atencao'}>{res.completo ? 'Completo' : 'Parcial'}</Situacao>
                : res.tipo === 'parcial' ? <><Situacao tom="atencao">Parcial</Situacao><span>sem {faltamCurto(res.faltam)}</span></>
                : <Situacao tom="apagado">Indisponível</Situacao>,
                variacao(num(res.valor), fin?.anterior && fin.anterior.resultado_tipo === res.tipo ? num(fin.anterior.resultado) : null),
              )
            : null
          }
          href={painel.erro ? undefined : linkResultado}
        />
        <Indicador
          rotulo="Ticket médio por venda"
          carregando={vendas.carregando}
          valor={v && v.totais.ticket_medio_venda != null ? moeda(v.totais.ticket_medio_venda) : '—'}
          rodape={vendas.erro ? <FalhaIndicador consulta={vendas} /> : !v ? SEM_VENDAS : v.totais.vendas ? rodape(emConferencia, variacao(num(v.totais.ticket_medio_venda), va ? num(va.totais.ticket_medio_venda) : null)) : 'Nenhuma venda no período'}
        />
      </section>

      {fin && <NotasRegime painel={fin} tipo={tipo} />}

      <Cartao titulo="Receitas × despesas" descricao={`${agrupar === 'dia' ? 'Por dia' : agrupar === 'semana' ? 'Por semana' : 'Por mês'} · ${competencia ? 'por competência' : 'pelo caixa'}${janela.ampliada ? ' · últimos 7 dias' : ''}`} acoes={<Legenda series={[{ nome: 'Receitas', cor: COR_RECEITA }, { nome: 'Despesas', cor: COR_DESPESA }]} />}>
        <Dados consulta={grafico} recurso="O gráfico" esqueleto={<Esqueleto linhas={6} altura={28} />} compacto>
          {(g) => <GraficoEvolucao painel={g} agrupar={agrupar} />}
        </Dados>
      </Cartao>

      <div class="colunas-iguais">
        {!semProdutos ? (
          <Cartao titulo="Produtos mais vendidos" descricao={`Top 5 por quantidade, presencial e delivery, ${naPeriodo}`}>
            <Dados consulta={maisVendidos} recurso="A análise de produtos" esqueleto={<Esqueleto linhas={5} />} compacto>
              {(lista) =>
                lista.length ? (
                  <Ranking
                    rotulo="Produtos mais vendidos"
                    itens={lista
                      .slice()
                      .sort((a, b) => (num(b.quantidade) ?? 0) - (num(a.quantidade) ?? 0))
                      .slice(0, 5)
                      .map((x) => ({ nome: x.produto, valor: num(x.quantidade) ?? 0, texto: `${decimal(x.quantidade, 0)} un.`, detalhe: x.fonte === 'rapidex' ? `${moeda(x.receita_liquida)} · Delivery` : x.fonte === 'consolidado' ? `${moeda(x.receita_liquida)} · Presencial + Delivery` : moeda(x.receita_liquida) }))}
                  />
                ) : (
                  <Vazio compacto titulo="Sem vendas por produto no período">Os produtos aparecem quando houver vendas sincronizadas da Eyemobile ou do Rapidex.</Vazio>
                )
              }
            </Dados>
          </Cartao>
        ) : (
          <Cartao titulo="Vendas por forma de pagamento" descricao={`Registrado no PDV, ${naPeriodo}`}>
            <Dados consulta={vendas} recurso="O relatório de vendas" esqueleto={<Esqueleto linhas={4} />} compacto>
              {(r) => <PorMeio relatorio={r} />}
            </Dados>
          </Cartao>
        )}

        <Cartao titulo="Despesas por categoria" descricao={`${competencia ? 'Por competência' : 'Pagas'}, ${naPeriodo}`} acoes={<a class="btn btn--p btn--fantasma" href="/admin/financeiro?tipo=despesas">Movimentações</a>}>
          <Dados consulta={painel} recurso="O relatório de despesas" esqueleto={<Esqueleto linhas={5} />} compacto>
            {(f) =>
              f.despesas.itens.length ? (
                <Ranking
                  rotulo="Despesas por categoria"
                  cor={COR_DESPESA}
                  itens={f.despesas.itens
                    .slice(0, 6)
                    .map((x) => ({ nome: x.nome, valor: num(x.valor) ?? 0, texto: moeda(x.valor), detalhe: x.pct !== null ? `${decimal(x.pct, 1)}%` : undefined }))}
                />
              ) : (
                <Vazio compacto titulo={competencia ? 'Nenhuma despesa reconhecida no período' : 'Nenhum pagamento de despesa no período'} />
              )
            }
          </Dados>
        </Cartao>
      </div>
    </>
  );
}

const FALTA: Record<string, string> = { cmv: 'CMV', tributos: 'tributos', taxas_cartao: 'taxas de cartão', receita: 'vendas' };
const faltamCurto = (faltam: FaltaResultado[]) => faltam.map((f) => FALTA[f.codigo] ?? f.codigo).join(', ');

/** Uma linha discreta que diz o que o número é: mês transcorrido × completo (competência) ou de que competência eram os
 * pagamentos (caixa). Os valores vêm prontos do backend. */
function NotasRegime({ painel, tipo }: { painel: PainelFinanceiro; tipo: TipoPeriodo }) {
  const partes: ComponentChildren[] = [];
  const d = painel.despesas.detalhe;
  if (painel.regime === 'competencia') {
    const mc = painel.mes_completo;
    if (mc && tipo === 'mes') {
      partes.push(<>{mesAno(mc.de)} até hoje ({mc.transcorrido_dias} de {mc.dias_no_mes} dias). Despesas do mês completo: {moeda(mc.despesas)}{num(mc.despesas_apos_o_periodo) ? <> ({moeda(mc.despesas_apos_o_periodo)} com competência depois de hoje)</> : null}.</>);
    }
    if (d.em_revisao?.qtd) partes.push(<>{plural(d.em_revisao.qtd, 'despesa em revisão', 'despesas em revisão')} ({moeda(d.em_revisao.valor)}) fora da conta.</>);
  } else {
    const anteriores = num(d.por_competencia?.anterior ?? null);
    if (anteriores) partes.push(<>{moeda(d.por_competencia!.anterior)} pagos eram de competências anteriores (ex.: folha do mês passado).</>);
  }
  const res = painel.resultado;
  if (res.tipo === 'parcial' && res.faltam.length) {
    partes.push(<>Resultado parcial: sem {faltamCurto(res.faltam)}. Compras de estoque não entram (não são CMV).</>);
  }
  if (!partes.length) return null;
  return <p class="suave pequeno" role="note" style={{ margin: 0 }}>{partes.map((x, i) => <span key={i}>{i ? ' ' : ''}{x}</span>)}</p>;
}

function rotuloBalde(iso: string, agrupar: 'dia' | 'semana' | 'mes') {
  if (agrupar === 'mes') return mesCurto(iso);
  return iso.slice(8, 10) + '/' + iso.slice(5, 7);
}

/** "Presencial R$ x · Delivery R$ y · Outras R$ z": Delivery só com o Rapidex; Outras só quando houve. */
function origensReceitas(r: PainelFinanceiro['receitas']) {
  const partes = [`Presencial ${moeda(r.presencial)}`];
  if (r.delivery !== null && r.delivery !== undefined) partes.push(`Delivery ${moeda(r.delivery)}`);
  if (num(r.outras)) partes.push(`Outras ${moeda(r.outras)}`);
  return partes.join(' · ');
}

function GraficoEvolucao({ painel, agrupar }: { painel: PainelFinanceiro; agrupar: 'dia' | 'semana' | 'mes' }) {
  const eixo = painel.despesas.periodos ?? [];
  const receita = new Map((painel.receitas.periodos ?? []).map((b) => [b.inicio, b.valor]));
  const semVendas = !painel.receitas.disponivel;
  if (semVendas && !eixo.some((b) => num(b.valor))) return <Vazio compacto titulo="Sem dados no período">Vendas sincronizadas e despesas aparecem aqui.</Vazio>;
  const competencia = painel.regime === 'competencia';
  return (
    <div class="pilha pilha--p">
      <GraficoBarras
        rotulo="Receitas e despesas no período"
        rotulos={eixo.map((b) => rotuloBalde(b.inicio, agrupar))}
        formatar={(x) => moeda(x)}
        altura={260}
        series={[
          // Sem a loja ligada, sem dado (null), nunca zero.
          { nome: 'Receitas', cor: COR_RECEITA, valores: eixo.map((b) => (semVendas ? null : num(receita.get(b.inicio) ?? null) ?? 0)) },
          { nome: 'Despesas', cor: COR_DESPESA, valores: eixo.map((b) => num(b.valor) ?? 0) },
        ]}
      />
      {semVendas && <span class="fraco">Receita indisponível: as vendas da Eyemobile ainda não estão sincronizadas.</span>}
      <span class="fraco">
        {competencia
          ? 'Por competência: vendas pela data da venda e outras receitas pela competência; despesas no período a que se referem (folha no mês trabalhado, aluguel no mês de referência), mesmo pagas depois. Juros entram no dia do pagamento.'
          : 'Pelo caixa: vendas pela data da venda e outras receitas pela data do recebimento; despesas pela data do pagamento (conta em aberto só entra quando é paga; parcelada, parcela a parcela).'}
      </span>
    </div>
  );
}

const MEIOS: Record<string, string> = { credito: 'Crédito', debito: 'Débito', pix: 'Pix', dinheiro: 'Dinheiro', outro: 'Outros' };

function PorMeio({ relatorio }: { relatorio: RelatorioVendas }) {
  if (!relatorio.disponivel) return <Vazio compacto titulo={SEM_VENDAS}>{relatorio.motivo}</Vazio>;
  if (!relatorio.por_meio.length) return <Vazio compacto titulo="Nenhuma venda no período" />;
  return (
    <Ranking
      rotulo="Vendas por forma de pagamento"
      itens={relatorio.por_meio
        .slice()
        .sort((a, b) => (num(b.valor) ?? 0) - (num(a.valor) ?? 0))
        .map((m) => ({ nome: MEIOS[m.meio] ?? m.meio, valor: num(m.valor) ?? 0, texto: moeda(m.valor), detalhe: plural(m.pagamentos, 'pagamento', 'pagamentos') }))}
    />
  );
}

/** Sem o Financeiro liberado neste ambiente: só o que Reservas sabe dizer de hoje, sem cifras inventadas. */
function SoReservas() {
  const hoje = hojeISO();
  const operacao = useConsulta(`reservas/operacao:${hoje}`, () => reservas.operacao(hoje));
  const ativas = operacao.dados?.filter((r) => statusBase(r) !== 'cancelada') ?? [];
  const pessoas = ativas.reduce((s, r) => s + r.pessoas, 0);
  return (
    <section class="indicadores indicadores--2" aria-label="Indicadores de hoje">
      <Indicador rotulo="Reservas de hoje" icone={<CalendarCheck aria-hidden="true" />} href="/admin/reservas" carregando={operacao.carregando} valor={operacao.dados ? inteiro(ativas.length) : '—'} rodape={operacao.dados ? plural(ativas.filter((r) => statusBase(r) === 'pendente').length, 'aguardando aprovação', 'aguardando aprovação') : operacao.erro?.message} />
      <Indicador rotulo="Pessoas previstas" icone={<Users aria-hidden="true" />} href="/admin/reservas" carregando={operacao.carregando} valor={operacao.dados ? inteiro(pessoas) : '—'} rodape={operacao.dados ? 'Reservas ativas de hoje' : undefined} />
    </section>
  );
}
