// Faturamento consolidado (backend 0045): Presencial (Eyemobile) + Delivery (Rapidex Roll, com retirada). Os números vêm
// prontos do backend (financeiro/faturamento.apurar — a MESMA regra da Visão Geral e da Júlia); aqui só se formata.
// Fonte com falha ou sem sincronizar nunca vira zero: o grupo mostra "—" (ou "parcial", com o valor já conhecido) e a
// situação da fonte aparece ao lado. Grupo sem fonte configurada: "—" e "integração não configurada".
import { Bike, ShoppingBag, Store, Receipt } from 'lucide-preact';
import { moeda, inteiro, plural, dataCurta, relativo } from '../../lib/formato';
import { Indicador, Situacao, Aviso, type Tom } from '../../ui/base';
import type { BlocoFaturamento, FaturamentoConsolidado, FonteFaturamento, SituacaoFonte } from '../../lib/tipos/financeiro';

export const TOM_FONTE: Record<SituacaoFonte, Tom> = {
  atualizada: 'ok', desatualizada: 'atencao', indisponivel: 'perigo', nunca_sincronizada: 'apagado', nao_configurada: 'apagado',
};
const NOME_CANAL = { salao: 'Salão', delivery: 'Delivery', retirada: 'Retirada' } as const;

/** O delivery (Rapidex) faz parte da apuração? Sem ele, o painel continua só com o PDV, como antes. */
export const temDelivery = (c: FaturamentoConsolidado | undefined | null) => !!c?.fontes.some((f) => f.grupo === 'delivery' && f.em_escopo);

/** Valor de um grupo: o confirmado; parcial (com o conhecido) quando falta dia; "—" fora de escopo ou sem nada. */
export function valorGrupo(b: BlocoFaturamento | undefined) {
  if (!b || !b.configurado) return '—';
  if (b.faturamento !== null) return moeda(b.faturamento);
  return b.faturamento_conhecido !== undefined ? moeda(b.faturamento_conhecido) : '—';
}

function rodapeGrupo(b: BlocoFaturamento | undefined, fonte: FonteFaturamento | undefined) {
  if (!b || !b.configurado || !fonte?.em_escopo) return <Situacao tom="apagado">{fonte?.texto ?? 'integração não configurada'}</Situacao>;
  const faltam = b.dias_faltando.length;
  return (
    <>
      {b.faturamento === null && <Situacao tom="atencao">Parcial</Situacao>}{' '}
      {faltam ? `${plural(faltam, 'dia', 'dias')} sem dado completo · ` : ''}
      {b.vendas !== null ? plural(b.vendas, 'venda', 'vendas') : ''}
      {fonte.situacao !== 'atualizada' && <> · <Situacao tom={TOM_FONTE[fonte.situacao]}>{fonte.texto}</Situacao></>}
    </>
  );
}

/** Linha com a situação de cada fonte (Eyemobile, Rapidex). */
export function SituacaoFontes({ fontes }: { fontes: FonteFaturamento[] }) {
  return (
    <p class="fraco" data-situacao-fontes>
      {fontes.map((f, i) => (
        <span key={f.fonte}>
          {i > 0 && ' · '}
          {f.nome} ({f.grupo === 'presencial' ? 'Presencial' : 'Delivery'}): <Situacao tom={TOM_FONTE[f.situacao]}>{f.texto}</Situacao>
          {f.ultimo_sucesso_em && f.situacao !== 'nao_configurada' ? ` — última ${relativo(f.ultimo_sucesso_em)}` : ''}
        </span>
      ))}
    </p>
  );
}

/** Bloco do Financeiro → Vendas: total, Presencial, Delivery, ticket e canais. */
export function FaturamentoConsolidadoBloco({ c }: { c: FaturamentoConsolidado }) {
  const t = c.totais;
  const fonte = (g: 'presencial' | 'delivery') => c.fontes.find((f) => f.grupo === g);
  const canais = Object.entries(c.canais) as [keyof typeof NOME_CANAL, { faturamento: string; vendas: number; ticket_medio: string | null }][];
  return (
    <>
      <SituacaoFontes fontes={c.fontes} />
      {c.faltando.length > 0 && (
        <Aviso tom="atencao">
          <strong>Faturamento parcial.</strong> Sem dado completo de {c.faltando.map((f) => `${f.nome} em ${f.dias.length > 3 ? plural(f.dias.length, 'dia', 'dias') : f.dias.map((d) => dataCurta(d)).join(', ')}`).join('; ')}. O total mostra só o que já se sabe — não é o fechamento do período.
        </Aviso>
      )}
      <section class="indicadores" aria-label="Faturamento do período">
        <Indicador
          rotulo={c.canal === 'todos' ? 'Faturamento' : c.canal === 'presencial' ? 'Faturamento presencial' : 'Faturamento delivery'}
          medio icone={<ShoppingBag aria-hidden="true" />}
          valor={moeda(t.faturamento)}
          rodape={<>{!t.completo && <Situacao tom="atencao">Parcial</Situacao>} {plural(t.vendas, 'venda', 'vendas')}</>}
        />
        {c.canal !== 'delivery' && (
          <Indicador rotulo="Presencial" medio icone={<Store aria-hidden="true" />} valor={valorGrupo(t.presencial)} rodape={rodapeGrupo(t.presencial, fonte('presencial'))} />
        )}
        {c.canal !== 'presencial' && (
          <Indicador rotulo="Delivery" medio icone={<Bike aria-hidden="true" />} valor={valorGrupo(t.delivery)} rodape={rodapeGrupo(t.delivery, fonte('delivery'))} />
        )}
        <Indicador rotulo="Ticket médio" medio icone={<Receipt aria-hidden="true" />} valor={moeda(t.ticket_medio)} rodape={`Faturamento ÷ ${plural(t.vendas, 'venda', 'vendas')}`} />
      </section>
      {canais.length > 1 && (
        <ul class="lista" aria-label="Faturamento por canal">
          {canais.map(([canal, v]) => (
            <li key={canal} class="lista__item">
              <span class="lista__texto"><strong>{NOME_CANAL[canal]}</strong><span>{plural(v.vendas, 'venda', 'vendas')} · ticket {moeda(v.ticket_medio)}</span></span>
              <span class="lista__fim" style={{ color: 'var(--texto)' }}><span class="num forte">{moeda(v.faturamento)}</span></span>
            </li>
          ))}
        </ul>
      )}
      {c.canal === 'todos' && c.outras_receitas && c.outras_receitas.qtd > 0 && (
        <p class="fraco">Outras receitas operacionais no período: {moeda(c.outras_receitas.valor)} ({inteiro(c.outras_receitas.qtd)}) — fora do faturamento, somadas só na receita consolidada ({moeda(c.receita_consolidada ?? null)}).</p>
      )}
      <p class="fraco">{c.definicoes.faturamento}</p>
    </>
  );
}
