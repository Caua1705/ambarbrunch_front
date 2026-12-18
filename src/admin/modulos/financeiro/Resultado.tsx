// Resultado: resultado gerencial do mês (DRE com a qualidade dos dados), despesas por categoria, evolução e o fechamento
// do mês (checklist assistido + conciliação por conta + apuração, em FechamentoMes.tsx). Só para quem tem
// financeiro.ver_societario (Proprietário): a participação da Roll (Participacao.tsx) — oficial com regra aprovada, senão
// a SIMULAÇÃO nas quatro bases.
// Rotas: /relatorios/resultado, /despesas-por-categoria, /evolucao; /fechamento/{mes}; /conciliacao/meses/*;
// /apuracoes/{mes} (conferir, fechar, reabrir) e /apuracoes/{mes}/participacao (409 regra_nao_aprovada = simulação).
import { useEffect, useState } from 'preact/hooks';
import { AlertTriangle, Info } from 'lucide-preact';
import type { ContextoPainel } from '../../lib/sessao';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { moeda, num, pct, mesAno, mesCurto, hojeISO, somarMeses, fimMes, plural } from '../../lib/formato';
import { lerParam, gravarParams } from '../../lib/rotas';
import { Cartao, Aviso, Variacao, Segmentado, Situacao } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import { GraficoLinhas, Legenda, BarraParte } from '../../ui/graficos';
import type { ResultadoMes, DespesasPorCategoria, MesEvolucao } from '../../lib/tipos/financeiro';
import { FechamentoMes } from './FechamentoMes';
import { Participacao } from './Participacao';
import { SeloQualidade, MotivosQualidade, QUALIDADE, GRUPO, GRUPO_RELATORIO, ORDEM_GRUPO_RELATORIO, temPermissao } from './comum';

/** Os relatórios do mês que moram na aba Relatórios (a navegação lateral escolhe qual). */
export type VistaResultado = 'resultado' | 'por-categoria' | 'evolucao' | 'fechamento';

/** Mês anterior ao atual: o padrão (o mês corrente ainda está em andamento). */
const mesPadrao = () => somarMeses(hojeISO(), -1).slice(0, 7);

export function Resultado({ contexto, vista }: { contexto: ContextoPainel; vista: VistaResultado }) {
  const societario = temPermissao(contexto.usuario, 'financeiro.ver_societario');
  const [mes, setMes] = useState(lerParam('mes') ?? mesPadrao());
  useEffect(() => gravarParams({ mes: mes === mesPadrao() ? null : mes }), [mes]);
  return (
    <>
      {vista !== 'evolucao' && (
        <div class="barra-ferramentas">
          <label class="campo-inline" for="mes-relatorio">
            Mês
            <input id="mes-relatorio" type="month" class="entrada entrada--data" value={mes} max={hojeISO().slice(0, 7)} onChange={(e) => e.currentTarget.value && setMes(e.currentTarget.value)} />
          </label>
        </div>
      )}
      {vista === 'resultado' && (
        <>
          <ResultadoDoMes mes={mes} />
          {societario && <Participacao mes={mes} />}
        </>
      )}
      {vista === 'por-categoria' && <Categorias mes={mes} />}
      {vista === 'evolucao' && <Evolucao />}
      {vista === 'fechamento' && <FechamentoMes mes={mes} contexto={contexto} />}
    </>
  );
}

function Linha({ rotulo, valor, sub, forte, recuo, negativo, nota }: { rotulo: string; valor: string | null | undefined; sub?: string; forte?: boolean; recuo?: boolean; negativo?: boolean; nota?: string }) {
  return (
    <div class={`fin-dre__linha${forte ? ' fin-dre__linha--forte' : ''}${recuo ? ' fin-dre__linha--recuo' : ''}`}>
      <span>
        {rotulo}
        {nota && <span class="fraco"> · {nota}</span>}
      </span>
      <span class="num">
        {valor === null || valor === undefined ? '—' : `${negativo && num(valor) ? '− ' : ''}${moeda(valor)}`}
        {sub && <span class="fraco"> {sub}</span>}
      </span>
    </div>
  );
}

function ResultadoDoMes({ mes }: { mes: string }) {
  const r = useConsulta(`financeiro/resultado:${mes}`, () => financeiro.resultado(mes));
  return (
    <Dados consulta={r} recurso="O resultado do mês" esqueleto={<Esqueleto linhas={10} />}>
      {(x: ResultadoMes) => {
        if (!x.disponivel) {
          return (
            <Cartao titulo={`Resultado de ${mesAno(x.mes).toLowerCase()}`} acoes={<SeloQualidade q={x.qualidade.nivel} />}>
              <Vazio compacto titulo="Ainda não dá para calcular este mês">Faltam dados para um resultado confiável.</Vazio>
              <MotivosQualidade q={x.qualidade} />
            </Cartao>
          );
        }
        const pctR = (v: string | null) => (v === null ? undefined : `(${pct(v)})`);
        return (
          <div class="duas-colunas">
            <Cartao titulo={`Resultado gerencial · ${mesAno(x.mes)}`} descricao="Gerencial: não substitui a contabilidade" acoes={<SeloQualidade q={x.qualidade.nivel} />}>
              <div class="fin-dre">
                <Linha rotulo="Faturamento bruto" valor={x.receita.faturamento_bruto} nota={plural(x.receita.vendas, 'venda', 'vendas')} />
                <Linha rotulo="Descontos e devoluções" valor={num(x.receita.descontos) === null && num(x.receita.devolucoes) === null ? null : String((num(x.receita.descontos) ?? 0) + (num(x.receita.devolucoes) ?? 0))} recuo negativo />
                {num(x.receita.delivery ?? null) ? <Linha rotulo="Delivery (Rapidex)" valor={x.receita.delivery!} recuo /> : null}
                <Linha rotulo="Outras receitas" valor={x.receita.outras_receitas} recuo />
                {Number(x.receita.entradas_fora_da_receita ?? 0) > 0 && <Linha rotulo="Entradas fora da receita" valor={x.receita.entradas_fora_da_receita!} recuo nota="empréstimo, aporte, transferência: não somam" />}
                <Linha rotulo="Receita líquida" valor={x.receita.receita_liquida} forte />
                <Linha rotulo="Custo das mercadorias (CMV)" valor={x.cmv.valor} negativo nota={x.cmv.fonte === 'por_inventario' ? 'por inventário' : x.cmv.fonte === 'teorico' ? 'teórico, pelas fichas' : 'indisponível'} />
                <Linha rotulo="Margem bruta" valor={x.margem_bruta} sub={pctR(x.margem_bruta_pct)} forte />
                <Linha rotulo="Pessoal" valor={x.despesas_operacionais.pessoal} recuo negativo />
                <Linha rotulo="Ocupação" valor={x.despesas_operacionais.ocupacao} recuo negativo />
                <Linha rotulo="Operacional" valor={x.despesas_operacionais.operacional} recuo negativo />
                <Linha rotulo="Marketing" valor={x.despesas_operacionais.marketing} recuo negativo />
                <Linha rotulo="Taxas de cartão (estimadas)" valor={x.taxas_cartao_estimadas.valor} recuo negativo />
                <Linha rotulo="Resultado operacional" valor={x.resultado_operacional} sub={pctR(x.resultado_operacional_pct)} forte />
                <Linha rotulo="Impostos" valor={x.impostos} recuo negativo />
                <Linha rotulo="Despesas financeiras" valor={x.financeiro} recuo negativo />
                <div class="fin-dre__total">
                  <span>Resultado gerencial</span>
                  <span class="num">{moeda(x.resultado_gerencial)} {x.resultado_gerencial_pct !== null && <span class="fraco">({pct(x.resultado_gerencial_pct)})</span>}</span>
                </div>
                {/* 18/12/2026: sem CMV (ou outro dado), o resultado com o que se sabe, rotulado, e o que falta. Não é lucro. */}
                {x.resultado_parcial && x.resultado_parcial.tipo === 'parcial' && x.resultado_parcial.valor !== null && (
                  <div class="fin-dre__total">
                    <span>{x.resultado_parcial.rotulo} <Situacao tom="atencao">Parcial</Situacao></span>
                    <span class="num">{moeda(x.resultado_parcial.valor)} {x.resultado_parcial.pct != null && <span class="fraco">({pct(x.resultado_parcial.pct)})</span>}</span>
                  </div>
                )}
              </div>
              {x.resultado_parcial && x.resultado_parcial.faltam.length > 0 && (
                <div class="fraco" style={{ marginTop: '8px' }}>
                  Falta para o resultado completo:
                  <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>{x.resultado_parcial.faltam.map((f) => <li key={f.codigo}>{f.texto}</li>)}</ul>
                </div>
              )}
              <details class="fin-detalhes">
                <summary>Fora do resultado</summary>
                <div class="fin-dre">
                  <Linha rotulo="Investimentos (obras, equipamentos)" valor={x.fora_do_resultado.investimento} />
                  {x.fora_do_resultado.retirada !== undefined && <Linha rotulo="Retiradas de sócios" valor={x.fora_do_resultado.retirada} />}
                  <Linha rotulo="Repasse da taxa de serviço" valor={x.fora_do_resultado.repasse} />
                  <Linha rotulo="Compras de estoque no mês" valor={x.compras_estoque_no_mes} nota="informativo" />
                  <Linha rotulo="Taxa de serviço (fora da receita)" valor={x.receita.taxa_servico_fora_da_receita} />
                </div>
              </details>
              {x.observacao && <p class="fraco" style={{ marginTop: '12px' }}>{x.observacao}</p>}
            </Cartao>

            <div class="pilha">
              <Cartao titulo="Comparação com o mês anterior">
                <dl class="definicoes">
                  <dt>Receita líquida</dt>
                  <dd class="num">{moeda(x.receita.receita_liquida)} <Variacao atual={num(x.receita.receita_liquida)} anterior={num(x.mes_anterior.receita_liquida)} /><span class="sub fraco" style={{ display: 'block' }}>{mesAno(x.mes_anterior.mes).split(' ')[0]}: {moeda(x.mes_anterior.receita_liquida)}</span></dd>
                  <dt>Resultado gerencial</dt>
                  <dd class="num">{moeda(x.resultado_gerencial)} <Variacao atual={num(x.resultado_gerencial)} anterior={num(x.mes_anterior.resultado_gerencial)} /><span class="sub fraco" style={{ display: 'block' }}>{mesAno(x.mes_anterior.mes).split(' ')[0]}: {moeda(x.mes_anterior.resultado_gerencial)} ({QUALIDADE[x.mes_anterior.qualidade].rotulo.toLowerCase()})</span></dd>
                </dl>
              </Cartao>
              <Cartao titulo="Qualidade do número" acoes={<SeloQualidade q={x.qualidade.nivel} />}>
                <p class="suave">{QUALIDADE[x.qualidade.nivel].explicacao}</p>
                <MotivosQualidade q={x.qualidade} />
              </Cartao>
              <Cartao titulo="Custo das mercadorias (CMV)">
                {x.cmv.fonte === 'indisponivel' ? (
                  <>
                    <Aviso tom="atencao" icone={<AlertTriangle aria-hidden="true" />}>O CMV deste mês não pode ser calculado ainda.</Aviso>
                    <ul class="fraco" style={{ margin: '8px 0 0', paddingLeft: '18px' }}>{x.cmv.motivos_indisponivel.map((m) => <li key={m.codigo}>{m.texto}</li>)}</ul>
                  </>
                ) : (
                  <dl class="definicoes">
                    <dt>Usado no resultado</dt>
                    <dd class="num forte">{moeda(x.cmv.valor)} <span class="fraco">({x.cmv.fonte === 'por_inventario' ? 'inventário' : 'teórico'})</span></dd>
                    <dt>Pelo inventário</dt>
                    <dd class="num">{moeda(x.cmv.alternativas.por_inventario)}</dd>
                    <dt>Teórico (fichas)</dt>
                    <dd class="num">{moeda(x.cmv.alternativas.teorico)}{x.cmv.teorico_incompleto ? <span class="fraco"> · fichas incompletas</span> : null}</dd>
                  </dl>
                )}
                <div class="fin-destaque" style={{ marginTop: '12px' }}>
                  <span class="fraco">Compras de estoque no mês: <strong class="num">{moeda(x.cmv.indicadores.compras_estoque_mes)}</strong>{x.cmv.indicadores.compras_estoque_sobre_receita_pct !== null ? ` (${pct(x.cmv.indicadores.compras_estoque_sobre_receita_pct)} da receita)` : ''}.</span>
                  <span class="fraco" style={{ display: 'block', marginTop: '4px' }}><Info size={12} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px' }} /> {x.cmv.indicadores.aviso || 'Compras do mês divididas pela receita NÃO são CMV: o estoque pode ter sobrado ou faltado.'}</span>
                </div>
              </Cartao>
            </div>
          </div>
        );
      }}
    </Dados>
  );
}

function Categorias({ mes }: { mes: string }) {
  const de = `${mes}-01`;
  const ate = fimMes(de);
  // 18/12/2026: padrão = COMPETÊNCIA (a base do Resultado e da Visão Geral; folha de novembro paga em dezembro é de
  // novembro). O que foi PAGO no mês (data real do pagamento, parcela a parcela, como Movimentações) fica a um clique.
  const [base, setBase] = useState<'pagamentos' | 'competencia'>(() => (lerParam('base') === 'pagamentos' ? 'pagamentos' : 'competencia'));
  useEffect(() => gravarParams({ base: base === 'competencia' ? null : base }), [base]);
  const r = useConsulta(`financeiro/por-categoria:${base}:${mes}`, () => financeiro.porCategoria(de, ate, base === 'pagamentos' ? 'pagamentos' : undefined));
  return (
    <Cartao
      titulo={`Despesas por categoria · ${mesAno(de)}`}
      descricao={base === 'pagamentos' ? 'Pagas no mês, na data do pagamento (compra parcelada: só as parcelas pagas)' : 'Competência do mês (gerencial, a base do Resultado), com o rateio das compras'}
      acoes={<Segmentado<'pagamentos' | 'competencia'> rotulo="Base do relatório" valor={base} aoMudar={setBase} opcoes={[{ valor: 'competencia', rotulo: 'Competência' }, { valor: 'pagamentos', rotulo: 'Pagas' }]} />}
    >
      <Dados consulta={r} recurso="O relatório por categoria" esqueleto={<Esqueleto linhas={8} />}>
        {(x: DespesasPorCategoria) => {
          if (!x.itens.length) return <Vazio compacto titulo={base === 'pagamentos' ? 'Nenhum pagamento de despesa no mês' : 'Nenhuma despesa confirmada no mês'} />;
          const total = num(x.total) ?? 0;
          // 0077: agrupado como o dono lê (Equipe, Estoque, Estrutura, Operação…), grupos com mais valor primeiro; o
          // backend anterior não manda `grupo_relatorio` e o agrupamento contábil antigo continua valendo.
          const chave = (i: DespesasPorCategoria['itens'][number]) => i.grupo_relatorio ?? i.grupo;
          const rotulo = (g: string) => (x.itens.some((i) => i.grupo_relatorio) ? GRUPO_RELATORIO[g] : GRUPO[g]) ?? g;
          const somaDe = (g: string) => x.itens.filter((i) => chave(i) === g).reduce((s, i) => s + Number(i.valor), 0);
          const grupos = [...new Set(x.itens.map(chave))].sort((a, b) => somaDe(b) - somaDe(a) || ORDEM_GRUPO_RELATORIO.indexOf(a) - ORDEM_GRUPO_RELATORIO.indexOf(b));
          return (
            <div class="pilha">
              <div class="linha linha--entre"><span class="suave">Total</span><strong class="num" style={{ fontSize: '18px' }}>{moeda(x.total)}</strong></div>
              {grupos.map((g) => {
                const itens = x.itens.filter((i) => chave(i) === g).sort((a, b) => Number(b.valor) - Number(a.valor));
                const soma = itens.reduce((s, i) => s + Number(i.valor), 0);
                return (
                  <section key={g} class="pilha pilha--p">
                    <div class="linha linha--entre"><h3 class="secao-titulo">{rotulo(g)}</h3><span class="num fraco">{moeda(soma)}</span></div>
                    {itens.map((i) => (
                      <div key={i.categoria} class="fin-categoria">
                        <div class="linha linha--entre">
                          <span>{i.nome} <span class="fraco">· {plural(i.despesas, 'lançamento', 'lançamentos')}</span></span>
                          <span class="num">{moeda(i.valor)} <span class="fraco">{pct(i.pct)}</span></span>
                        </div>
                        <BarraParte valor={Number(i.valor)} total={total} cor={i.grupo === 'compras_estoque' ? 'var(--grafico-2)' : 'var(--grafico-1)'} />
                      </div>
                    ))}
                  </section>
                );
              })}
            </div>
          );
        }}
      </Dados>
    </Cartao>
  );
}

function Evolucao() {
  const r = useConsulta('financeiro/evolucao:12', () => financeiro.evolucao(12));
  return (
    <Cartao titulo="Evolução mensal" descricao="Últimos 12 meses">
      <Dados consulta={r} recurso="A evolução" esqueleto={<Esqueleto linhas={8} altura={24} />}>
        {(ms: MesEvolucao[]) => !ms.some((m) => num(m.receita_liquida) !== null || num(m.despesas_operacionais ?? null) !== null || num(m.resultado_gerencial ?? null) !== null) ? (
          // Nenhum mês com número: sem gráfico vazio e sem tratar a falta de dado como zero.
          <Vazio compacto titulo="Ainda não há meses com dados suficientes">A evolução aparece quando houver vendas da Eyemobile ou despesas confirmadas em algum mês.</Vazio>
        ) : (
          <div class="pilha">
            <GraficoLinhas
              rotulo="Receita líquida, despesas operacionais e resultado gerencial por mês"
              rotulos={ms.map((m) => mesCurto(m.mes))}
              formatar={(v) => moeda(v)}
              series={[
                { nome: 'Receita líquida', cor: 'var(--receita)', valores: ms.map((m) => num(m.receita_liquida)) },
                { nome: 'Despesas operacionais', cor: 'var(--despesa)', valores: ms.map((m) => num(m.despesas_operacionais ?? null)) },
                { nome: 'Resultado gerencial', cor: 'var(--grafico-2)', valores: ms.map((m) => num(m.resultado_gerencial ?? null)), tracejada: true },
              ]}
            />
            <Legenda series={[{ nome: 'Receita líquida', cor: 'var(--receita)' }, { nome: 'Despesas operacionais', cor: 'var(--despesa)' }, { nome: 'Resultado gerencial', cor: 'var(--grafico-2)', tracejada: true }]} />
            <details class="fin-detalhes">
              <summary>Ver os números</summary>
              <div class="tabela-rolagem">
                <table class="tabela" aria-label="Evolução mensal">
                  <thead><tr><th>Mês</th><th class="num">Receita</th><th class="num" data-prioridade="media">CMV</th><th class="num" data-prioridade="baixa">Despesas</th><th class="num">Resultado</th><th>Qualidade</th></tr></thead>
                  <tbody>
                    {[...ms].reverse().map((m) => (
                      <tr key={m.mes}>
                        <td>{mesAno(m.mes)}</td>
                        <td class="num">{moeda(m.receita_liquida)}</td>
                        <td class="num" data-prioridade="media">{moeda(m.cmv)}</td>
                        <td class="num" data-prioridade="baixa">{moeda(m.despesas_operacionais ?? null)}</td>
                        <td class="num forte">{moeda(m.resultado_gerencial ?? null)}</td>
                        <td><SeloQualidade q={m.qualidade} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        )}
      </Dados>
    </Cartao>
  );
}
