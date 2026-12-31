// Visão Geral: o painel executivo. Responde "quanto vendemos, quanto gastamos, estamos positivos e o que mais pesou?"
// com UM filtro de período para tudo. Pendências não moram aqui: ficam no sino do topo (layout/avisos.ts).
//
// Fontes (todas oficiais do backend; nada é recalculado aqui):
//  - Faturamento PDV: GET /financeiro/relatorios/vendas (view v_vendas_dia — a venda da
//    Eyemobile, uma vez só; o repasse da Stone é recebimento, não receita). Faturamento PDV é o MESMO total da Eyemobile
//    (com a taxa de serviço); a receita líquida (sem a taxa) aparece com esse nome, nunca como se fossem o mesmo número
//    (divergência de 14/11/2026: Eyemobile R$ 1.318,90 × "Receita" R$ 1.199,00 = taxa de serviço de 10%).
//  - Conferência Eyemobile × banco (`conferencia` no mesmo relatório): dia que não bateu deixa os números de vendas
//    "Em conferência" em vez de confirmados. 08/12/2026: sem faixa amarela fixa; uma linha discreta abre o detalhe (dia,
//    Eyemobile × sistema, diferença e motivo). Consumo de funcionário/cortesia (forma que não totaliza) já fica fora do
//    faturamento no backend (0055) e não gera divergência.
//  - Receitas, Despesas, Resultado, gráfico Receitas × despesas e Despesas por categoria (18/12/2026): UMA chamada,
//    GET /financeiro/relatorios/painel?regime=realizado (financeiro/regimes.py, a estrutura única do backend). Decisão
//    definitiva do dono (18/12/2026): a Visão Geral é a visão GERENCIAL dos gastos realizados — só o valor efetivamente
//    PAGO de cada despesa, somado no mês de COMPETÊNCIA dela, qualquer que seja a data do pagamento (folha de novembro paga
//    em dezembro fica em novembro; folha de dezembro em aberto não aparece; aluguel de dezembro pago em janeiro entra em
//    dezembro quando for pago; parcial pelo pago; estorno sai). Nada previsto, nada proporcional, sem seletor de regime:
//    a DRE por competência (reconhece o não pago) e o fluxo de caixa ficam no Financeiro, e contas a pagar também.
//    Resultado = Receitas − Despesas, exatamente os dois números da tela (backend `resultado_simples`; nenhuma outra
//    base). Despesas aparecem por grupo (Pessoal, Estoque, Fixo, Operacional, Marketing, Investimentos, Financeiro),
//    com as categorias sempre à mostra (sem clique). Sem parágrafos explicativos: a regra fica numa dica discreta. Nada aqui soma ou
//    recalcula: baldes, grupos e comparação vêm prontos.
//  - Produtos mais vendidos: GET /estoque/analises/produtos?consolidado=true — Eyemobile (presencial) + itens do Rapidex
//    (delivery e retirada), só vendas que faturam. 0056: o produto do Rapidex vinculado ao produto interno (Financeiro →
//    Produtos do Rapidex) soma numa linha só; sem vínculo, cada um fica com a sua fonte (nome parecido nunca junta). Sem eles, as vendas por forma de pagamento do próprio relatório de vendas.
//  - Receitas: faturamento (Presencial + Delivery, com as taxas) + outras receitas pela competência (as mesmas da DRE).
//  - Ticket médio (31/12/2026): faturamento ÷ vendas, Presencial + Delivery, sem outras receitas; vem do mesmo painel. Antes
//    era só o Presencial e não batia com a Júlia e a Muse (dezembro: 83,73 × 81,97).
//
// Estados: sem a loja do PDV ligada, o backend responde `disponivel: false` e a tela mostra "—", nunca zero, sem faixa de
// aviso. Falha de API é outra coisa: fica no próprio indicador ou cartão, com "Tentar de novo", e nunca vira "sem vendas".
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CalendarCheck, Info, Users } from 'lucide-preact';
import type { ContextoPainel } from '../../lib/sessao';
import { pode, type Modulo } from '../../lib/permissoes';
import { invalidar, useConsulta, type Consulta } from '../../lib/consulta';
import { reservas } from '../../lib/api/reservas';
import { financeiro } from '../../lib/api/financeiro';
import { estoque } from '../../lib/api/estoque';
import { moeda, num, hojeISO, dataLonga, dataCurta, inteiro, plural, relativo, mesAno, mesCurto, decimal } from '../../lib/formato';
import { lerParam, gravarParams } from '../../lib/rotas';
import { Raiz, Dialogo, avisarErro } from '../../ui/camadas';
import { Indicador, Cartao, Segmentado, Variacao, Situacao, Aviso, Botao } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import { GraficoBarras, Legenda, Ranking, GruposDespesas } from '../../ui/graficos';
import { GRUPO_RELATORIO, ORDEM_GRUPO_RELATORIO } from '../financeiro/comum';
import type { ComandasAbertas as Comandas, PainelFinanceiro, RelatorioVendas } from '../../lib/tipos/financeiro';
import { statusBase } from '../reservas/comum';
import { useFuncionariosAtivos } from '../equipe/comum';
import { OPCOES, MAX_DIAS, periodoDe, anterior, mesDoPeriodo, agrupamento, janelaGrafico, dias, type TipoPeriodo, type Periodo } from './periodo';

/** Visão gerencial (18/12/2026): o pago, na competência. DRE e fluxo de caixa ficam no Financeiro. */
const REGIME = 'realizado' as const;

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
  // 18/12/2026: receitas, despesas, resultado, gráfico e categorias saem de UMA chamada (financeiro/regimes.py), no
  // pago por competência. O painel não soma nem recalcula nada.
  const painel = useConsulta(
    `financeiro/relatorios/painel:${REGIME}:${p.de}:${p.ate}:${janela.ampliada ? '-' : agrupar}:${ant.de}:${ant.ate}`,
    () => financeiro.painel({ de: p.de, ate: p.ate, regime: REGIME, agrupar: janela.ampliada ? undefined : agrupar, anterior_de: ant.de, anterior_ate: ant.ate }),
  );
  const painelJanela = useConsulta(
    janela.ampliada ? `financeiro/relatorios/painel:${REGIME}:${janela.de}:${janela.ate}:${agrupar}` : null,
    () => financeiro.painel({ de: janela.de, ate: janela.ate, regime: REGIME, agrupar }),
  );
  const grafico = janela.ampliada ? painelJanela : painel;
  const maisVendidos = useConsulta(produtos ? `estoque/analises/produtos:consolidado:${p.de}:${p.ate}` : null, () => estoque.produtos(p.de, p.ate, 'quantidade', true));

  const v = vendas.dados?.disponivel ? vendas.dados : null;
  const divergentes = v?.conferencia?.situacao === 'divergente' ? v.conferencia.dias_divergentes : [];
  const emConferencia = divergentes.length > 0 ? <Situacao tom="atencao">Em conferência</Situacao> : null;
  const [verConferencia, setVerConferencia] = useState(false);
  const naPeriodo = rotuloPeriodo(p);
  const fin = painel.dados;
  const rec = fin?.receitas;
  const desp = fin?.despesas;
  const res = fin?.resultado;
  // Backend anterior a 31/12 não manda o ticket: cai no do relatório de vendas (só Presencial).
  const ticket = rec && 'ticket_medio' in rec ? rec.ticket_medio : v?.totais.ticket_medio_venda;
  const aPagar = fin?.a_pagar_do_periodo && num(fin.a_pagar_do_periodo.valor) ? fin.a_pagar_do_periodo : null;
  // Só cai para "formas de pagamento" quando não há análise por produto. Erro de API aparece no cartão, com nova tentativa.
  const semProdutos = !produtos || maisVendidos.erro?.tipo === 'nao_implantado' || (maisVendidos.dados?.length === 0 && !!v?.por_meio.length);
  const linkResultado = mes ? `/admin/financeiro?aba=relatorios&relatorio=resultado&mes=${mes}` : '/admin/financeiro?aba=relatorios&relatorio=resultado';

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
      {p.ate === hoje && <ComandasAbertas />}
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
          rotulo="Receitas"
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
          rotulo="Despesas"
          carregando={painel.carregando}
          valor={desp ? moeda(desp.total) : '—'}
          rodape={
            painel.erro ? <FalhaIndicador consulta={painel} />
            : desp ? rodape(variacao(num(desp.total), fin?.anterior ? num(fin.anterior.despesas) : null, true))
            : null
          }
          href={painel.erro ? undefined : '/admin/financeiro?tipo=despesas'}
        />
        <Indicador
          rotulo="Resultado"
          carregando={painel.carregando}
          valor={res && res.valor !== null ? <span class={num(res.valor)! < 0 ? 'negativo' : 'positivo'}>{moeda(res.valor)}</span> : '—'}
          rodape={
            painel.erro ? <FalhaIndicador consulta={painel} />
            : res ? rodape(aPagar && <span>Ainda há {moeda(aPagar.valor)} a pagar do período</span>, <VariacaoResultado atual={num(res.valor)} anterior={fin?.anterior && fin.anterior.resultado_tipo === res.tipo ? num(fin.anterior.resultado) : null} />)
            : null
          }
          href={painel.erro ? undefined : linkResultado}
        />
        <Indicador
          rotulo="Ticket médio por venda"
          carregando={painel.carregando}
          valor={ticket != null ? moeda(ticket) : '—'}
          rodape={
            painel.erro ? <FalhaIndicador consulta={painel} />
            : rec && !rec.disponivel ? SEM_VENDAS
            : rec && !rec.vendas ? 'Nenhuma venda no período'
            : rec ? rodape(
                emConferencia,
                rec.ticket_presencial != null && rec.ticket_delivery != null ? <span>Presencial {moeda(rec.ticket_presencial)} · Delivery {moeda(rec.ticket_delivery)}</span> : null,
                variacao(num(ticket), fin?.anterior ? num(fin.anterior.ticket_medio) : null),
              )
            : null
          }
        />
      </section>

      <Cartao titulo="Receitas × despesas" descricao={<>{agrupar === 'dia' ? 'Por dia' : agrupar === 'semana' ? 'Por semana' : 'Por mês'}{janela.ampliada ? ' · últimos 7 dias' : ''} <Dica texto={REGRA_GRAFICO} /></>} acoes={<Legenda series={[{ nome: 'Receitas', cor: COR_RECEITA }, { nome: 'Despesas', cor: COR_DESPESA }]} />}>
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
                      .map((x) => ({ nome: x.historico ? `${x.produto} (sabor anterior)` : x.produto, valor: num(x.quantidade) ?? 0, texto: `${decimal(x.quantidade, 0)} un.`, detalhe: x.fonte === 'rapidex' ? `${moeda(x.receita_liquida)} · Delivery` : x.fonte === 'consolidado' ? `${moeda(x.receita_liquida)} · Presencial + Delivery` : moeda(x.receita_liquida) }))}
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

        <Cartao titulo="Despesas por grupo" descricao={`${naPeriodo[0].toUpperCase()}${naPeriodo.slice(1)}`} acoes={<a class="btn btn--p btn--fantasma" href="/admin/financeiro?tipo=despesas">Movimentações</a>}>
          <Dados consulta={painel} recurso="O relatório de despesas" esqueleto={<Esqueleto linhas={5} />} compacto>
            {(f) =>
              f.despesas.itens.length ? (
                <GruposDespesas itens={f.despesas.itens} rotulos={GRUPO_RELATORIO} ordem={ORDEM_GRUPO_RELATORIO} formatar={moeda} cor={COR_DESPESA} />
              ) : (
                <Vazio compacto titulo="Nenhuma despesa paga no período" />
              )
            }
          </Dados>
        </Cartao>
      </div>
    </>
  );
}

/** Comandas ainda na mesa: uma linha discreta, só quando há alguma; o detalhe abre num diálogo. Fora do faturamento. */
function ComandasAbertas() {
  const c = useConsulta('financeiro/relatorios/comandas-abertas', () => financeiro.comandasAbertas(), { intervalo: 60_000 });
  const [aberto, setAberto] = useState(false);
  const [marcando, setMarcando] = useState<string | null>(null);
  const equipe = useFuncionariosAtivos();
  const d = c.dados;
  if (!d?.disponivel || !d.quantidade) return null;
  const deClientes = d.de_clientes ?? d.quantidade;
  const marcar = async (numero: string, interna: boolean, pessoa: Parameters<typeof financeiro.marcarComanda>[2] = {}) => {
    setMarcando(numero);
    try {
      await financeiro.marcarComanda(numero, interna, pessoa);
      invalidar('financeiro/relatorios/comandas-abertas');
    } catch (e) {
      avisarErro(e);
    } finally {
      setMarcando(null);
    }
  };
  // De quem é a da casa: só o que alguém escolhe aqui confirma; nome escrito no pedido é indício, nunca certeza.
  const quem = (x: (Comandas & { disponivel: true })['comandas'][number]) => (
    <label class="suave pequeno">De quem?{' '}
      <select class="selecao" aria-label={`Comanda ${x.comanda}: de quem é`} disabled={!!marcando} value=""
        onChange={(e) => { const v = e.currentTarget.value; if (v) void marcar(x.comanda, true, v === 'socio' ? { pessoa_tipo: 'socio' } : { pessoa_tipo: 'funcionario', funcionario_id: v }); }}>
        <option value="">{x.pessoa ? 'Trocar…' : 'Escolha…'}</option>
        <option value="socio">Sócio</option>
        {(equipe.dados?.itens ?? []).map((f) => <option key={f.id} value={f.id}>{f.nome_exibicao}</option>)}
      </select>
    </label>
  );
  const linha = (x: (Comandas & { disponivel: true })['comandas'][number]) => (
    <li key={x.comanda} class="linha linha--entre">
      <div>
        <strong>Comanda {x.comanda}</strong>{x.descricao ? ` (${x.descricao})` : ''}: {moeda(x.valor)} · desde {x.aberta_desde} ({x.minutos < 60 ? `${x.minutos} min` : `${Math.floor(x.minutos / 60)} h ${String(x.minutos % 60).padStart(2, '0')}`})
        <div class="suave pequeno">{x.itens.map((i) => `${decimal(i.quantidade, 2)} ${i.produto}`).join(', ')}{x.atendente ? ` · ${x.atendente}` : ''}</div>
        {x.possivel_interna && x.pessoa && <div class="pequeno">{x.pessoa.situacao === 'confirmada' ? 'De' : 'Talvez de'} {x.pessoa.nome ?? 'um sócio'}{x.pessoa.situacao === 'indicio' ? ' (nome no pedido, a confirmar)' : ''}</div>}
        {x.possivel_interna && x.marcacao !== undefined && quem(x)}
      </div>
      {x.marcacao !== undefined && <Botao tamanho="p" variante="fantasma" disabled={!!marcando} carregando={marcando === x.comanda} aria-label={`Comanda ${x.comanda}: ${x.possivel_interna ? 'é de cliente' : 'é da equipe ou de sócio'}`} onClick={() => void marcar(x.comanda, !x.possivel_interna)}>{x.possivel_interna ? 'É de cliente' : 'É da equipe'}</Botao>}
    </li>
  );
  const estilo = { listStyle: 'none', padding: 0, margin: 0 };
  const deCliente = d.comandas.filter((x) => !x.possivel_interna);
  const internas = d.comandas.filter((x) => x.possivel_interna);
  return (
    <>
      <p class="suave pequeno" style={{ margin: 0 }}>
        {deClientes ? <>{plural(deClientes, 'comanda aberta', 'comandas abertas')} agora, {moeda(d.valor_clientes ?? d.valor)} ainda fora do faturamento.</> : 'Nenhuma comanda de cliente aberta agora; só da equipe ou dos sócios.'}{' '}
        <button type="button" class="link" onClick={() => setAberto(true)}>Ver comandas</button>
      </p>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} titulo="Comandas abertas" acoes={<Botao onClick={() => setAberto(false)}>Fechar</Botao>}>
        {deCliente.length > 0 && <ul class="pilha pilha--p" style={estilo} aria-label="Comandas abertas">{deCliente.map(linha)}</ul>}
        {internas.length > 0 && (
          <>
            <h3 style={{ margin: deCliente.length ? '16px 0 8px' : '0 0 8px' }}>Equipe e sócios</h3>
            <ul class="pilha pilha--p" style={estilo} aria-label="Comandas da equipe e dos sócios">{internas.map(linha)}</ul>
          </>
        )}
        <p class="suave pequeno">{d.aviso} Lido às {d.lido_as}.</p>
      </Dialogo>
    </>
  );
}

/** Variação do Resultado: em % só quando o atual e o anterior têm o mesmo sinal (de prejuízo para lucro, % não diz
 *  nada: −R$ 100 → +R$ 50 não é "+150%"). Com troca de sinal ou anterior zero, a diferença em reais. */
function VariacaoResultado({ atual, anterior }: { atual: number | null; anterior: number | null }) {
  if (atual === null || anterior === null) return null;
  if (anterior !== 0 && atual !== 0 && Math.sign(atual) === Math.sign(anterior)) return <Variacao atual={atual} anterior={anterior} />;
  const d = atual - anterior;
  if (Math.abs(d) < 0.005) return null;
  const Icone = d > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span class={`variacao ${d > 0 ? 'variacao--alta' : 'variacao--baixa'}`}>
      <Icone size={13} aria-hidden="true" />
      <span class="sr">{d > 0 ? 'alta de' : 'queda de'}</span>
      {moeda(Math.abs(d))}
    </span>
  );
}

/** Regra do gráfico numa dica discreta (sem parágrafo embaixo do gráfico). */
const REGRA_GRAFICO = 'Vendas pela data da venda. Despesas: só o valor já pago, no mês a que cada despesa se refere. Contas em aberto ficam em Contas a pagar.';

function Dica({ texto }: { texto: string }) {
  return (
    <span class="dica-info" tabIndex={0} role="img" aria-label={texto} title={texto}>
      <Info aria-hidden="true" />
    </span>
  );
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
