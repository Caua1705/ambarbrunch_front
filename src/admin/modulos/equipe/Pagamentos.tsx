// Relação de pagamentos dos funcionários (Missão 3, 0075). Só o Proprietário.
// Não é uma segunda folha: só LÊ as contas a pagar do Financeiro (itens ligados a cada pessoa: salário, adiantamento,
// passagens, extras, com acréscimos e descontos), mostra previsto / confirmado / pago / a pagar, o fechamento semanal e a
// chave Pix mascarada. O CSV traz a chave completa para você pagar no banco (fica na auditoria). Nada aqui paga.
import { useState } from 'preact/hooks';
import { ChevronLeft, ChevronRight, Download, Link2 } from 'lucide-preact';
import { baixarPagamentos, equipe, type ItemPagamento, type PessoaPagamento } from '../../lib/api/equipe';
import { useConsulta } from '../../lib/consulta';
import { dataCurta, hojeISO, moeda } from '../../lib/formato';
import { Aviso, Botao, Cartao, Etiqueta, type Tom } from '../../ui/base';
import { avisarErro } from '../../ui/camadas';
import { Dados, Vazio } from '../../ui/estados';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function limites(mes: string): { de: string; ate: string } {
  const [a, m] = mes.split('-').map(Number);
  const fim = new Date(a, m, 0).getDate();
  return { de: `${mes}-01`, ate: `${mes}-${String(fim).padStart(2, '0')}` };
}

function mover(mes: string, passo: number): string {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(a, m - 1 + passo, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const SITUACAO: Record<NonNullable<ItemPagamento['situacao']>, { texto: string; tom: Tom }> = {
  pago: { texto: 'Pago', tom: 'ok' },
  pago_agrupado: { texto: 'Pago (agrupado)', tom: 'ok' },
  parcial: { texto: 'Parcial', tom: 'atencao' },
  pendente: { texto: 'A pagar', tom: 'info' },
  agrupado: { texto: 'Pagamento agrupado', tom: 'atencao' },
};

function Item({ i }: { i: ItemPagamento }) {
  const s = i.situacao ? SITUACAO[i.situacao] : null;
  return (
    <li class="lista__item">
      <span class="pilha pilha--p">
        <span><strong>{i.item}</strong> <span class="fraco">{i.conta} · {dataCurta(i.competencia, { ano: true })}{i.vencimento ? ` · vence ${dataCurta(i.vencimento)}` : ''}</span></span>
        {i.ajustes.length > 0 && (
          <span class="fraco">
            base {moeda(i.valor_base)}
            {i.ajustes.map((a) => ` ${a.tipo === 'acrescimo' ? '+' : '−'} ${a.descricao} ${moeda(a.valor)}`).join('')}
          </span>
        )}
      </span>
      <span class="linha">
        <span class="num">{moeda(i.previsto)}</span>
        {i.confirmado == null && <Etiqueta tom="neutro">Previsto</Etiqueta>}
        {s && <Etiqueta tom={s.tom}>{s.texto}</Etiqueta>}
      </span>
    </li>
  );
}

function Pessoa({ p }: { p: PessoaPagamento }) {
  return (
    <Cartao>
      <div class="pilha pilha--p">
        <div class="linha linha--entre">
          <span class="pilha pilha--p">
            <strong>{p.nome}</strong>
            <span class="fraco">
              {p.pix ? <>Pix <span class="num">{p.pix.chave}</span>{p.beneficiario ? ` · ${p.beneficiario}` : ''}</> : 'Sem chave Pix'}
            </span>
          </span>
          <span class="pilha pilha--p" style={{ textAlign: 'right' }}>
            {p.a_pagar === null ? <strong>A pagar: não identificado</strong> : <strong class="num">{moeda(p.a_pagar)}</strong>}
            <span class="fraco">{p.a_pagar === null ? `pagamento em grupo · certo até aqui ${moeda(p.a_pagar_conhecido ?? null)}` : 'a pagar'} · pago {moeda(p.pago)} de {moeda(p.previsto)}</span>
          </span>
        </div>
        {p.itens.length ? <ul class="lista">{p.itens.map((i) => <Item key={`${i.despesa_id}-${i.item}`} i={i} />)}</ul> : <p class="fraco">Sem conta no mês ligada a esta pessoa.</p>}
        {p.fechamentos_semana.length > 0 && (
          <p class="fraco">
            Fechamento semanal: {p.fechamentos_semana.map((s) => `${dataCurta(s.semana)} ${s.lancado ? 'lançado' : s.situacao === 'confirmado' ? 'confirmado' : 'em revisão'}`).join(' · ')}
          </p>
        )}
        {p.pendencias.length > 0 && <div class="linha">{p.pendencias.map((t) => <Etiqueta key={t} tom="atencao">{t}</Etiqueta>)}</div>}
      </div>
    </Cartao>
  );
}

export function Pagamentos() {
  const [mes, setMes] = useState(hojeISO().slice(0, 7));
  const { de, ate } = limites(mes);
  const relacao = useConsulta(`equipe:pagamentos/${mes}`, () => equipe.pagamentos(de, ate));
  const [baixando, setBaixando] = useState(false);
  const [a, m] = mes.split('-').map(Number);
  return (
    <div class="pilha">
      <div class="linha linha--entre">
        <div class="linha">
          <Botao tamanho="p" variante="fantasma" so_icone aria-label="Mês anterior" icone={<ChevronLeft aria-hidden="true" />} onClick={() => setMes(mover(mes, -1))} />
          <strong>{MESES[m - 1]} de {a}</strong>
          <Botao tamanho="p" variante="fantasma" so_icone aria-label="Próximo mês" icone={<ChevronRight aria-hidden="true" />} onClick={() => setMes(mover(mes, 1))} />
        </div>
        <Botao tamanho="p" icone={<Download aria-hidden="true" />} carregando={baixando}
          onClick={async () => { setBaixando(true); try { await baixarPagamentos(de, ate); } catch (e) { avisarErro(e); } finally { setBaixando(false); } }}>
          Baixar CSV (com chaves)
        </Botao>
      </div>
      <Dados consulta={relacao}>
        {(r) => (
          <div class="pilha">
            <Cartao>
              <dl class="definicoes">
                <dt>Previsto</dt><dd class="num">{moeda(r.total.previsto)}</dd>
                <dt>Já pago</dt><dd class="num">{moeda(r.total.pago)}</dd>
                <dt>A pagar</dt><dd class="num"><strong>{moeda(r.total.a_pagar)}</strong></dd>
              </dl>
              <p class="fraco">{r.aviso}</p>
            </Cartao>
            {(r.contas_agrupadas?.length ?? 0) > 0 && (
              <Cartao titulo="Pagas em grupo, só em parte" descricao="O pagamento não diz de quem foi: o que falta é da conta inteira.">
                <ul class="lista">{r.contas_agrupadas!.map((c) => (
                  <li key={c.despesa_id} class="lista__item">
                    <span class="pilha pilha--p"><strong>{c.conta}</strong><span class="fraco">{c.pessoas.join(', ')} · pago {moeda(c.pago)} de {moeda(c.valor)}</span></span>
                    <span class="num">falta {moeda(c.falta_pagar)}</span>
                  </li>
                ))}</ul>
              </Cartao>
            )}
            {r.pessoas.length ? r.pessoas.map((p) => <Pessoa key={p.funcionario_id} p={p} />)
              : <Vazio titulo="Nenhum pagamento ligado a funcionários neste mês">Escolha a pessoa de cada item da folha e das passagens no Financeiro (Ajustar itens ou Contas recorrentes).</Vazio>}
            {r.itens_sem_vinculo.length > 0 && (
              <Cartao>
                <div class="pilha pilha--p">
                  <Aviso tom="atencao">{r.itens_sem_vinculo.length} item(ns) de pessoal sem funcionário ligado: não entram na relação acima.</Aviso>
                  <ul class="lista">{r.itens_sem_vinculo.map((i) => <Item key={`${i.despesa_id}-${i.item}`} i={i} />)}</ul>
                  <div class="linha">
                    <a class="btn btn--p" href="/admin/financeiro?aba=recorrentes"><Link2 aria-hidden="true" /> Ligar a funcionários no Financeiro</a>
                  </div>
                </div>
              </Cartao>
            )}
          </div>
        )}
      </Dados>
    </div>
  );
}

/** 0079: na ficha (só Proprietário) — o que foi pago à pessoa nos últimos meses, lido do Financeiro. Sem ação aqui:
 * qualquer mudança é feita na despesa, no Financeiro. */
export function PagamentosFuncionario({ funcionarioId }: { funcionarioId: string }) {
  const consulta = useConsulta(`equipe:funcionario/${funcionarioId}/pagamentos`, () => equipe.pagamentosDoFuncionario(funcionarioId));
  return (
    <Dados consulta={consulta} compacto>
      {(r) => r.itens.length ? (
        <div class="pilha pilha--p">
          <ul class="lista" aria-label="Pagamentos ligados ao funcionário">
            {r.itens.slice(0, 30).map((i) => (
              <li key={`${i.despesa_id}-${i.descricao}`} class="lista__item">
                <span class="pilha pilha--p">
                  <span>{i.descricao}</span>
                  <span class="fraco">{i.categoria}{i.finalidade ? ` · ${FINALIDADE[i.finalidade] ?? i.finalidade}` : ''} · {dataCurta(i.competencia, { ano: true })}</span>
                </span>
                <span class="linha">
                  <span class="num">{moeda(i.valor)}</span>
                  <Etiqueta tom={i.pago_agrupado || Number(i.pago) >= Number(i.valor) ? 'ok' : 'info'}>{i.pago_agrupado ? 'Pago (agrupado)' : i.situacao === 'agrupado' ? 'Pagamento agrupado' : i.situacao === 'parcial' ? 'Parcial' : Number(i.pago) >= Number(i.valor) ? 'Pago' : 'A pagar'}</Etiqueta>
                </span>
              </li>
            ))}
          </ul>
          <p class="fraco">Últimos 6 meses · {moeda(r.total)} · pago {moeda(r.pago)}. Lançar ou corrigir: Financeiro.</p>
        </div>
      ) : <Vazio compacto titulo="Nenhum pagamento ligado nos últimos 6 meses" />}
    </Dados>
  );
}

const FINALIDADE: Record<string, string> = { salario: 'Salário', adiantamento: 'Adiantamento', passagem: 'Passagem', extra: 'Extra', comissao: 'Comissão', ajuste: 'Ajuste', alimentacao: 'Alimentação', outros: 'Outros' };
