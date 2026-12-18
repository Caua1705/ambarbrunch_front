// Conciliação de despesas (Missão 3): só as SAÍDAS do extrato importado (OFX/CSV) contra o Financeiro. Os números vêm
// do backend (GET /conciliacao/despesas) e nada muda pela consulta. "Conferir" abre a mesma movimentação da conciliação,
// onde a pessoa confirma, vincula, classifica (transferência, estorno, tarifa), registra a despesa ou desfaz.
// Do outro lado, os pagamentos registrados sem saída no extrato do dia (só quando o extrato do dia foi importado).
import { useState } from 'preact/hooks';
import { CircleCheck, Landmark } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { financeiro, type GrupoSaida, type SaidaExtrato } from '../../lib/api/financeiro';
import { dataCurta, fimMes, hojeISO, mesAno, moeda } from '../../lib/formato';
import type { PedidoConfirmacao } from '../../ui/camadas';
import { Aviso, Botao, Cartao, Situacao, type Tom } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import { Movimento } from './Movimento';

const ORDEM: { grupo: GrupoSaida; tom: Tom; abrir: boolean }[] = [
  { grupo: 'sem_lancamento', tom: 'perigo', abrir: true },
  { grupo: 'revisao', tom: 'atencao', abrir: true },
  { grupo: 'sugerida', tom: 'info', abrir: true },
  { grupo: 'parcial', tom: 'atencao', abrir: false },
  { grupo: 'transferencia', tom: 'neutro', abrir: false },
  { grupo: 'estorno', tom: 'neutro', abrir: false },
  { grupo: 'conciliado', tom: 'ok', abrir: false },
  { grupo: 'duplicado', tom: 'apagado', abrir: false },
];

export function ConciliacaoDespesas({ mes, confirmar, aoImportar }: { mes: string; confirmar: (p: PedidoConfirmacao) => void; aoImportar: () => void }) {
  const de = `${mes}-01`;
  const ate = fimMes(de) > hojeISO() ? hojeISO() : fimMes(de);
  const consulta = useConsulta(`financeiro/conciliacao-despesas:${de}:${ate}`, () => financeiro.conciliacaoDespesas(de, ate));
  const [aberto, setAberto] = useState<string | null>(null);
  return (
    <>
      <Dados consulta={consulta} recurso="A conciliação de despesas" esqueleto={<Cartao><Esqueleto linhas={4} /></Cartao>}>
        {(r) => (
          <div class="pilha">
            <Cartao titulo={`Saídas do extrato · ${mesAno(de)}`} justo>
              <div class="fin-valores fin-valores--4">
                <div><span>Analisadas</span><strong class="num">{r.analisadas.quantidade}</strong><small>{moeda(r.analisadas.valor)}</small></div>
                <div><span>Conciliadas</span><strong class="num">{r.totais.conciliado.quantidade}</strong><small>{moeda(r.totais.conciliado.valor)}</small></div>
                <div><span>Saídas sem lançamento</span><strong class={`num${r.totais.sem_lancamento.quantidade ? ' a-conferir' : ''}`}>{r.totais.sem_lancamento.quantidade}</strong><small>{moeda(r.totais.sem_lancamento.valor)}</small></div>
                <div><span>Despesas sem saída no extrato</span><strong class={`num${r.resumo_pagamentos_sem_movimento.quantidade ? ' a-conferir' : ''}`}>{r.resumo_pagamentos_sem_movimento.quantidade}</strong><small>{moeda(r.resumo_pagamentos_sem_movimento.valor)}</small></div>
              </div>
              <div class="fin-valores fin-valores--4">
                <div><span>Sugeridas</span><strong class="num">{r.totais.sugerida.quantidade}</strong></div>
                <div><span>Em revisão</span><strong class="num">{r.totais.revisao.quantidade}</strong></div>
                <div><span>Transferências</span><strong class="num">{r.totais.transferencia.quantidade}</strong></div>
                <div><span>Estornos</span><strong class="num">{r.totais.estorno.quantidade}</strong></div>
              </div>
              <p class="cartao__rodape fraco">
                {r.extratos.length
                  ? `Extrato importado: ${r.extratos.map((e) => `${e.conta} (${dataCurta(e.de)} a ${dataCurta(e.ate)})`).join(' · ')}. `
                  : 'Nenhum extrato importado neste mês. '}
                {r.aviso}
              </p>
            </Cartao>
            {!r.extratos.length && (
              <Vazio compacto icone={<Landmark aria-hidden="true" />} titulo="Importe o extrato do mês" acao={<Botao tamanho="p" variante="primario" onClick={aoImportar}>Importar extrato (OFX ou CSV)</Botao>}>
                A conciliação compara as saídas do extrato com as despesas registradas. A conexão automática com o banco não está disponível.
              </Vazio>
            )}
            {ORDEM.filter((o) => r.totais[o.grupo].quantidade > 0).map((o) => (
              <details key={o.grupo} class="fin-detalhes" open={o.abrir}>
                <summary><Situacao tom={o.tom}>{r.totais[o.grupo].rotulo}</Situacao> <span class="num">{r.totais[o.grupo].quantidade} · {moeda(r.totais[o.grupo].valor)}</span></summary>
                <ul class="lista">
                  {r.itens[o.grupo].map((s) => <Saida key={s.movimento_id} s={s} aoAbrir={() => setAberto(s.movimento_id)} />)}
                </ul>
                {r.itens[o.grupo].length < r.totais[o.grupo].quantidade && <p class="fraco">Mostrando {r.itens[o.grupo].length} de {r.totais[o.grupo].quantidade}. As demais estão em Banco.</p>}
              </details>
            ))}
            <Cartao titulo="Despesas pagas sem saída no extrato" descricao="Pagas por uma conta cujo extrato do dia foi importado, sem nenhuma saída vinculada" justo>
              {r.pagamentos_sem_movimento.length ? (
                <ul class="lista">
                  {r.pagamentos_sem_movimento.map((p) => (
                    <li key={p.pagamento_id} class="lista__item">
                      <span class="pilha pilha--p">
                        <strong>{p.descricao}</strong>
                        <span class="fraco">{dataCurta(p.pago_em)} · {p.forma}{p.fornecedor ? ` · ${p.fornecedor}` : ''}{p.conta ? ` · ${p.conta}` : ''}</span>
                      </span>
                      <span class="num forte">{moeda(p.valor)}</span>
                    </li>
                  ))}
                </ul>
              ) : <Vazio compacto icone={<CircleCheck aria-hidden="true" />} titulo="Nenhuma">Toda despesa paga em dia coberto pelo extrato tem a saída correspondente.</Vazio>}
              {r.pagamentos_sem_extrato.quantidade > 0 && (
                <Aviso tom="info">{r.pagamentos_sem_extrato.quantidade} pagamento(s) ({moeda(r.pagamentos_sem_extrato.valor)}) sem extrato importado para o dia ou sem conta pagadora: não dá para afirmar se saíram do banco.</Aviso>
              )}
            </Cartao>
          </div>
        )}
      </Dados>
      <Movimento id={aberto} aoFechar={() => setAberto(null)} confirmar={confirmar} />
    </>
  );
}

function Saida({ s, aoAbrir }: { s: SaidaExtrato; aoAbrir: () => void }) {
  return (
    <li class="lista__item">
      <span class="pilha pilha--p">
        <span><span class="num">{dataCurta(s.data)}</span> <strong>{s.descricao ?? 'Sem descrição'}</strong></span>
        <span class="fraco">
          {s.conta}
          {s.sugestao ? ` · sugestão: ${s.sugestao.descricao ?? s.sugestao.tipo} ${moeda(s.sugestao.valor)}${s.sugestao.alertas.length ? ' (confira)' : ''}` : ''}
        </span>
      </span>
      <span class="linha">
        <span class="num forte">− {moeda(s.valor)}</span>
        <Botao tamanho="p" onClick={aoAbrir}>Conferir</Botao>
      </span>
    </li>
  );
}
