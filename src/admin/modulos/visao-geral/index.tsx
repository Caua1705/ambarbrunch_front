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
//  - Despesas (17/11): pela DATA REAL DO PAGAMENTO. Indicador e "por categoria": GET
//    /financeiro/relatorios/despesas-por-categoria?base=pagamentos; o gráfico distribui os MESMOS pagamentos por data com
//    GET /financeiro/lancamentos?grupo=despesas (só soma para desenhar; o total do indicador é o do backend). Compra
//    parcelada entra parcela a parcela. A competência (gerencial) continua no Resultado e em Relatórios.
//  - Resultado gerencial: GET /financeiro/relatorios/resultado?mes= — o backend apura por mês civil; em outro período o
//    indicador diz isso em vez de inventar um resultado.
//  - Produtos mais vendidos: GET /estoque/analises/produtos?consolidado=true — Eyemobile (presencial) + itens do Rapidex
//    (delivery e retirada), só vendas que faturam. 0056: o produto do Rapidex vinculado ao produto interno (Financeiro →
//    Produtos do Rapidex) soma numa linha só; sem vínculo, cada um fica com a sua fonte (nome parecido nunca junta). Sem eles, as vendas por forma de pagamento do próprio relatório de vendas.
//  - Receitas (finalização 08/12/2026): o que ENTROU = faturamento (Presencial + Delivery) + outras receitas pela data
//    do recebimento (faturamento.apurar → receitas_recebidas, a mesma conta da Júlia). Ticket médio continua comercial.
//    Gráfico Receitas × despesas usa a mesma conta.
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
import { Dados, Esqueleto, Falha, Vazio } from '../../ui/estados';
import { GraficoBarras, Legenda, Ranking } from '../../ui/graficos';
import type { Lancamento, NivelQualidade, RelatorioVendas } from '../../lib/tipos/financeiro';
import { statusBase } from '../reservas/comum';
import { temDelivery, valorGrupo } from '../financeiro/Faturamento';
import { OPCOES, MAX_DIAS, periodoDe, anterior, mesDoPeriodo, agrupamento, baldes, inicioBalde, janelaGrafico, dias, type TipoPeriodo, type Periodo } from './periodo';

const QUALIDADE: Record<NivelQualidade, { rotulo: string; tom: 'ok' | 'atencao' | 'perigo' | 'apagado' }> = {
  completo: { rotulo: 'Completo', tom: 'ok' },
  parcial: { rotulo: 'Parcial', tom: 'atencao' },
  estimado: { rotulo: 'Estimado', tom: 'atencao' },
  indisponivel: { rotulo: 'Indisponível', tom: 'apagado' },
};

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

/** Todos os PAGAMENTOS de despesa do período (data real do pagamento; parcela paga, nunca o valor cheio da compra),
 * página a página (o backend devolve até 200 por vez). */
async function despesasDoPeriodo(de: string, ate: string): Promise<{ itens: Lancamento[]; completo: boolean }> {
  const itens: Lancamento[] = [];
  for (let pagina = 0; pagina < 10; pagina++) {
    const r = await financeiro.lancamentos({ de, ate, grupo: 'despesas', limite: 200, deslocamento: pagina * 200 });
    itens.push(...r.itens);
    if (itens.length >= r.total || r.itens.length === 0) return { itens, completo: true };
  }
  return { itens, completo: false };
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
  const [pers, setPers] = useState(() => ({ de: lerParam('de') ?? periodoDe('30d').de, ate: lerParam('ate') ?? hoje }));
  const setTipo = (t: TipoPeriodo) => {
    setTipoEstado(t);
    gravarParams({ periodo: t === 'mes' ? null : t, de: t === 'personalizado' ? pers.de : null, ate: t === 'personalizado' ? pers.ate : null });
  };
  const persValido = pers.de <= pers.ate && pers.ate <= hoje && dias(pers.de, pers.ate) <= MAX_DIAS;
  const p = periodoDe(tipo === 'personalizado' && !persValido ? '30d' : tipo, pers);
  const ant = anterior(p);
  const mes = mesDoPeriodo(p);
  const janela = janelaGrafico(p);
  const agrupar = agrupamento(janela.de, janela.ate);

  const vendas = useConsulta(`financeiro/relatorios/vendas:${p.de}:${p.ate}`, () => financeiro.vendas(p.de, p.ate, 'dia'));
  const vendasAnt = useConsulta(`financeiro/relatorios/vendas:${ant.de}:${ant.ate}`, () => financeiro.vendas(ant.de, ant.ate, 'dia'));
  // 17/11: indicador Despesas, gráfico Receitas × despesas e Despesas por categoria pela DATA REAL DO PAGAMENTO (o que
  // saiu no período; compra parcelada só pelas parcelas pagas), como em Movimentações. A competência fica no Resultado.
  const categoriasPagas = useConsulta(`financeiro/relatorios/despesas-por-categoria:pagamentos:${p.de}:${p.ate}`, () => financeiro.porCategoria(p.de, p.ate, 'pagamentos'));
  const categoriasPagasAnt = useConsulta(`financeiro/relatorios/despesas-por-categoria:pagamentos:${ant.de}:${ant.ate}`, () => financeiro.porCategoria(ant.de, ant.ate, 'pagamentos'));
  const resultado = useConsulta(mes ? `financeiro/relatorios/resultado:${mes}` : null, () => financeiro.resultado(mes!));
  const vendasGrafico = useConsulta(`financeiro/relatorios/vendas:${janela.de}:${janela.ate}:${agrupar}`, () => financeiro.vendas(janela.de, janela.ate, agrupar));
  const despesasGrafico = useConsulta(`financeiro/lancamentos?grafico:${janela.de}:${janela.ate}`, () => despesasDoPeriodo(janela.de, janela.ate));
  const maisVendidos = useConsulta(produtos ? `estoque/analises/produtos:consolidado:${p.de}:${p.ate}` : null, () => estoque.produtos(p.de, p.ate, 'quantidade', true));

  const v = vendas.dados?.disponivel ? vendas.dados : null;
  const va = vendasAnt.dados?.disponivel ? vendasAnt.dados : null;
  const divergentes = v?.conferencia?.situacao === 'divergente' ? v.conferencia.dias_divergentes : [];
  const emConferencia = divergentes.length > 0 ? <Situacao tom="atencao">Em conferência</Situacao> : null;
  const [verConferencia, setVerConferencia] = useState(false);
  const res = resultado.dados;
  const naPeriodo = rotuloPeriodo(p);
  // 0045: com o delivery (Rapidex) na apuração, o indicador é o FATURAMENTO consolidado (Presencial + Delivery), da
  // mesma regra do Financeiro e da Júlia; sem ele, continua o Faturamento PDV de sempre.
  const cons = vendas.dados?.consolidado;
  const consAnt = vendasAnt.dados?.consolidado;
  const comDelivery = temDelivery(cons);
  // Só cai para "formas de pagamento" quando não há análise por produto. Erro de API aparece no cartão, com nova tentativa.
  const semProdutos = !produtos || maisVendidos.erro?.tipo === 'nao_implantado' || (maisVendidos.dados?.length === 0 && !!v?.por_meio.length);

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
        {cons?.receitas_recebidas && (comDelivery || num(cons.receitas_recebidas.outras)) ? (
          <Indicador
            rotulo="Receitas"
            carregando={vendas.carregando}
            valor={moeda(cons.receitas_recebidas.total)}
            rodape={rodape(
              !cons.totais.completo ? <Situacao tom="atencao">Parcial</Situacao> : emConferencia,
              <span>{origensReceitas(cons)}</span>,
              variacao(num(cons.receitas_recebidas.total), consAnt?.receitas_recebidas ? num(consAnt.receitas_recebidas.total) : null),
            )}
            href={vendas.erro ? undefined : '/admin/financeiro?aba=relatorios&relatorio=vendas'}
          />
        ) : comDelivery && cons ? (
          <Indicador
            rotulo="Faturamento"
            carregando={vendas.carregando}
            valor={moeda(cons.totais.faturamento)}
            rodape={rodape(
              !cons.totais.completo ? <Situacao tom="atencao">Parcial</Situacao> : emConferencia,
              <span>Presencial {valorGrupo(cons.totais.presencial)} · Delivery {valorGrupo(cons.totais.delivery)}</span>,
              variacao(num(cons.totais.faturamento), consAnt ? num(consAnt.totais.faturamento) : null),
            )}
            href={vendas.erro ? undefined : '/admin/financeiro?aba=relatorios&relatorio=vendas'}
          />
        ) : (
        <Indicador
          rotulo="Faturamento PDV"
          carregando={vendas.carregando}
          valor={v ? moeda(v.totais.faturamento_pdv ?? null) : '—'}
          rodape={
            vendas.erro ? <FalhaIndicador consulta={vendas} />
            : !v ? SEM_VENDAS
            : rodape(emConferencia, variacao(num(v.totais.faturamento_pdv), va ? num(va.totais.faturamento_pdv) : null))
          }
          href={vendas.erro ? undefined : '/admin/financeiro?aba=relatorios&relatorio=vendas'}
        />
        )}
        <Indicador
          rotulo="Despesas"
          carregando={categoriasPagas.carregando}
          valor={categoriasPagas.dados ? moeda(categoriasPagas.dados.total) : '—'}
          rodape={
            categoriasPagas.erro ? <FalhaIndicador consulta={categoriasPagas} />
            : categoriasPagas.dados ? rodape(variacao(num(categoriasPagas.dados.total), categoriasPagasAnt.dados ? num(categoriasPagasAnt.dados.total) : null, true))
            : null
          }
          href={categoriasPagas.erro ? undefined : '/admin/financeiro?tipo=despesas'}
        />
        <Indicador
          rotulo="Resultado gerencial"
          carregando={!!mes && resultado.carregando}
          valor={
            !mes ? '—'
            : res?.disponivel && res.resultado_gerencial !== null ? <span class={num(res.resultado_gerencial)! < 0 ? 'negativo' : 'positivo'}>{moeda(res.resultado_gerencial)}</span>
            : '—'
          }
          rodape={
            !mes ? <span>Apurado por mês. <button type="button" class="link" onClick={() => setTipo('mes')}>Ver este mês</button></span>
            : resultado.erro ? <FalhaIndicador consulta={resultado} />
            : res ? (res.disponivel ? <Situacao tom={QUALIDADE[res.qualidade.nivel].tom}>{QUALIDADE[res.qualidade.nivel].rotulo}</Situacao> : <Situacao tom="apagado">Indisponível</Situacao>)
            : null
          }
          href={mes && !resultado.erro ? `/admin/financeiro?aba=relatorios&relatorio=resultado&mes=${mes}` : undefined}
        />
        <Indicador
          rotulo="Ticket médio por venda"
          carregando={vendas.carregando}
          valor={v && v.totais.ticket_medio_venda != null ? moeda(v.totais.ticket_medio_venda) : '—'}
          rodape={vendas.erro ? <FalhaIndicador consulta={vendas} /> : !v ? SEM_VENDAS : v.totais.vendas ? rodape(emConferencia, variacao(num(v.totais.ticket_medio_venda), va ? num(va.totais.ticket_medio_venda) : null)) : 'Nenhuma venda no período'}
        />
      </section>

      <Cartao titulo="Receitas × despesas" descricao={`${agrupar === 'dia' ? 'Por dia' : agrupar === 'semana' ? 'Por semana' : 'Por mês'}${janela.ampliada ? ' · últimos 7 dias' : ''}`} acoes={<Legenda series={[{ nome: 'Receitas', cor: COR_RECEITA }, { nome: 'Despesas', cor: COR_DESPESA }]} />}>
        <Dados consulta={despesasGrafico} recurso="O gráfico" esqueleto={<Esqueleto linhas={6} altura={28} />} compacto>
          {(desp) =>
            vendasGrafico.erro && !vendasGrafico.dados ? <Falha erro={vendasGrafico.erro} aoTentar={vendasGrafico.recarregar} compacto recurso="O relatório de vendas" />
            : vendasGrafico.carregando ? <Esqueleto linhas={6} altura={28} />
            : <GraficoEvolucao de={janela.de} ate={janela.ate} agrupar={agrupar} vendas={vendasGrafico.dados ?? null} despesas={desp.itens} completo={desp.completo} />
          }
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

        <Cartao titulo="Despesas por categoria" descricao={`Pagas, ${naPeriodo}`} acoes={<a class="btn btn--p btn--fantasma" href="/admin/financeiro?tipo=despesas">Movimentações</a>}>
          <Dados consulta={categoriasPagas} recurso="O relatório de despesas" esqueleto={<Esqueleto linhas={5} />} compacto>
            {(c) =>
              c.itens.length ? (
                <Ranking
                  rotulo="Despesas por categoria"
                  cor={COR_DESPESA}
                  itens={c.itens
                    .slice()
                    .sort((a, b) => (num(b.valor) ?? 0) - (num(a.valor) ?? 0))
                    .slice(0, 6)
                    .map((x) => ({ nome: x.nome, valor: num(x.valor) ?? 0, texto: moeda(x.valor), detalhe: x.pct !== null ? `${decimal(x.pct, 1)}%` : undefined }))}
                />
              ) : (
                <Vazio compacto titulo="Nenhum pagamento de despesa no período" />
              )
            }
          </Dados>
        </Cartao>
      </div>
    </>
  );
}

function rotuloBalde(iso: string, agrupar: 'dia' | 'semana' | 'mes') {
  if (agrupar === 'mes') return mesCurto(iso);
  return iso.slice(8, 10) + '/' + iso.slice(5, 7);
}

/** "Presencial R$ x · Delivery R$ y · Outras R$ z": Delivery só com o Rapidex ligado; Outras só quando houve. */
function origensReceitas(cons: NonNullable<RelatorioVendas['consolidado']>) {
  const r = cons.receitas_recebidas!;
  const partes = [`Presencial ${valorGrupo(cons.totais.presencial)}`];
  if (temDelivery(cons)) partes.push(`Delivery ${valorGrupo(cons.totais.delivery)}`);
  if (num(r.outras)) partes.push(`Outras ${moeda(r.outras)}`);
  return partes.join(' · ');
}

function GraficoEvolucao({ de, ate, agrupar, vendas, despesas, completo }: { de: string; ate: string; agrupar: 'dia' | 'semana' | 'mes'; vendas: RelatorioVendas | null; despesas: Lancamento[]; completo: boolean }) {
  const eixo = baldes(de, ate, agrupar);
  const receita = new Map<string, number>();
  // 08/12/2026: a regra única — faturamento consolidado (Presencial + Delivery, com taxa), o mesmo do indicador.
  // Finalização 08/12/2026: as receitas RECEBIDAS (faturamento + outras pela data do recebimento), as do indicador.
  if (vendas?.consolidado) for (const pv of vendas.consolidado.periodos) receita.set(pv.inicio, num(pv.receitas_recebidas ?? pv.faturamento) ?? 0);
  else if (vendas?.disponivel) for (const pv of vendas.periodos) receita.set(pv.inicio, num(pv.faturamento_pdv) ?? 0);
  const gasto = new Map<string, number>();
  for (const d of despesas) {
    const b = inicioBalde(d.data, agrupar);
    gasto.set(b, (gasto.get(b) ?? 0) + (num(d.valor) ?? 0));
  }
  const semVendas = !vendas?.disponivel && !vendas?.consolidado;
  if (semVendas && gasto.size === 0) return <Vazio compacto titulo="Sem dados no período">Vendas sincronizadas e despesas pagas aparecem aqui.</Vazio>;
  return (
    <div class="pilha pilha--p">
      <GraficoBarras
        rotulo="Receitas e despesas no período"
        rotulos={eixo.map((b) => rotuloBalde(b, agrupar))}
        formatar={(x) => moeda(x)}
        altura={260}
        series={[
          // Dia sem linha no relatório de vendas: sem venda registrada (0); sem a loja ligada, sem dado (null).
          { nome: 'Receitas', cor: COR_RECEITA, valores: eixo.map((b) => (semVendas ? null : receita.get(b) ?? 0)) },
          { nome: 'Despesas', cor: COR_DESPESA, valores: eixo.map((b) => gasto.get(b) ?? 0) },
        ]}
      />
      {(semVendas || !completo) && (
        <span class="fraco">
          {semVendas ? 'Receita indisponível: as vendas da Eyemobile ainda não estão sincronizadas. ' : ''}
          {!completo ? 'Período com muitos pagamentos: o gráfico mostra os 2.000 mais recentes; o total do indicador é o oficial.' : ''}
        </span>
      )}
      <span class="fraco">Receitas: vendas da Eyemobile (com a taxa de serviço) e do Rapidex pela data da venda, mais outras receitas pela data do recebimento. Despesas pela data do pagamento: conta em aberto só entra quando é paga, e compra parcelada entra parcela a parcela.</span>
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
