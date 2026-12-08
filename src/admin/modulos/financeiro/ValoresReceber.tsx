// Valores a receber e a pagar entre empresas e sócios (0053, 08/12/2026) — GET /admin/financeiro/a-receber e /aportes.
// Uma lista só, cada fonte uma vez: saldo dos repasses (Repasses), aportes reembolsáveis em aberto e reembolsos já
// decididos a sócios. Aporte não é receita nem despesa: fica aqui e nas Movimentações (Entre contas), nunca no
// faturamento, no resultado ou na despesa operacional. Devolução parcial ou integral abate o saldo do aporte.
import { useState } from 'preact/hooks';
import { Plus } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { moeda, plural, dataCurta } from '../../lib/formato';
import type { PedidoConfirmacao } from '../../ui/camadas';
import { Botao, Cartao, Etiqueta, Situacao } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import type { Aporte, ListaAportes, ValoresAReceber } from '../../lib/tipos/financeiro';
import { EMPRESA, atualizarFinanceiro } from './comum';
import { EMPRESAS, FormAporte, FormDevolucao, nomeParte } from './EntreEmpresas';
import { ArquivoLink } from './Repasses';

const ORIGEM: Record<string, string> = { repasse: 'Repasses', aporte: 'Aporte', reembolso_socio: 'Reembolso a sócio' };
const SITUACAO: Record<Aporte['situacao'], { texto: string; tom: 'ok' | 'info' | 'neutro' | 'atencao' | 'apagado' }> = {
  a_devolver: { texto: 'A devolver', tom: 'atencao' },
  parcial: { texto: 'Devolvido em parte', tom: 'info' },
  devolvido: { texto: 'Devolvido', tom: 'ok' },
  nao_reembolsavel: { texto: 'Não reembolsável', tom: 'neutro' },
  cancelado: { texto: 'Cancelado', tom: 'apagado' },
};

export function ValoresReceber({ confirmar }: { confirmar: (p: PedidoConfirmacao) => void }) {
  const dados = useConsulta('financeiro/a-receber', () => financeiro.aReceber());
  const aportes = useConsulta('financeiro/aportes', () => financeiro.aportes());
  const [novo, setNovo] = useState(false);
  const [devolver, setDevolver] = useState<Aporte | null>(null);
  return (
    <>
      <div class="barra-ferramentas">
        <p class="fraco" style={{ margin: 0 }}>O que cada empresa ou sócio ainda tem a receber e a pagar. Não é faturamento nem despesa.</p>
        <div class="barra-ferramentas__acoes">
          <Botao tamanho="p" variante="primario" icone={<Plus aria-hidden="true" />} onClick={() => setNovo(true)}>Novo aporte</Botao>
        </div>
      </div>
      <Dados consulta={dados} recurso="Os valores a receber" esqueleto={<Cartao><Esqueleto linhas={3} /></Cartao>}>
        {(r: ValoresAReceber) => (
          <>
            <div class="fin-repasses">
              {EMPRESAS.map((e) => {
                const x = r.empresas[e];
                const liq = Number(x.liquido);
                return (
                  <Cartao key={e} titulo={EMPRESA[e]}>
                    <p class="fin-saldo" style={{ marginBottom: '8px' }}>
                      <span class="fraco">{liq > 0 ? 'Líquido a receber' : liq < 0 ? 'Líquido a pagar' : 'Líquido'}</span><br />
                      <strong class="num">{moeda(Math.abs(liq))}</strong>
                    </p>
                    <table class="tabela tabela--compacta" aria-label={`Valores de ${EMPRESA[e]}`}>
                      <tbody>
                        <tr><td>A receber</td><td class="num">{moeda(x.a_receber)}</td></tr>
                        <tr><td>A pagar</td><td class="num">{moeda(x.a_pagar)}</td></tr>
                      </tbody>
                    </table>
                  </Cartao>
                );
              })}
            </div>
            <Cartao titulo="Em aberto" acoes={<Etiqueta>{plural(r.itens.length, 'item', 'itens')}</Etiqueta>}>
              {r.itens.length === 0 ? <Vazio compacto titulo="Nada em aberto" /> : (
                <div class="tabela-rolagem">
                  <table class="tabela" aria-label="Valores a receber em aberto">
                    <thead><tr><th>Quem recebe</th><th>Quem paga</th><th>Origem</th><th data-prioridade="media">Descrição</th><th class="num">Valor</th></tr></thead>
                    <tbody>
                      {r.itens.map((i, n) => (
                        <tr key={`${i.origem}-${i.id ?? n}`}>
                          <td><strong>{nomeParte(i.credor)}</strong></td>
                          <td>{nomeParte(i.devedor)}</td>
                          <td>{ORIGEM[i.origem] ?? i.origem}{i.vencimento && <span class="sub fraco">até {dataCurta(i.vencimento)}</span>}</td>
                          <td data-prioridade="media">{i.descricao}</td>
                          <td class="num forte">{moeda(i.valor)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Cartao>
          </>
        )}
      </Dados>
      <Dados consulta={aportes} recurso="Os aportes" esqueleto={<Cartao><Esqueleto linhas={3} /></Cartao>}>
        {(a: ListaAportes) => (
          <Cartao titulo="Aportes" descricao={`Aportado ${moeda(a.totais.aportado)} · reembolsável ${moeda(a.totais.reembolsavel)} · devolvido ${moeda(a.totais.devolvido)} · a devolver ${moeda(a.totais.a_devolver)}`}>
            {a.itens.length === 0 ? <Vazio compacto titulo="Nenhum aporte registrado">Use "Novo aporte" para registrar dinheiro posto por uma empresa ou por um sócio.</Vazio> : (
              <div class="tabela-rolagem">
                <table class="tabela" aria-label="Aportes">
                  <thead><tr><th>Data</th><th>De → Para</th><th data-prioridade="media">Descrição</th><th class="num">Valor</th><th class="num" data-prioridade="media">Devolvido</th><th>Situação</th><th /></tr></thead>
                  <tbody>
                    {a.itens.map((x) => (
                      <tr key={x.id} class={x.cancelado_em ? 'fraco' : undefined}>
                        <td>{dataCurta(x.data)}</td>
                        <td>{x.origem_tipo === 'empresa' ? EMPRESA[x.origem_empresa!] : `Sócio: ${x.origem_nome}`} → {EMPRESA[x.destino_empresa]}</td>
                        <td data-prioridade="media">{x.descricao}{x.arquivo_id && <span class="sub"><ArquivoLink id={x.arquivo_id} /></span>}</td>
                        <td class="num">{moeda(x.valor)}</td>
                        <td class="num" data-prioridade="media">{x.reembolsavel ? moeda(x.devolvido) : '—'}</td>
                        <td><Situacao tom={SITUACAO[x.situacao].tom}>{SITUACAO[x.situacao].texto}</Situacao>{x.vencimento && x.situacao !== 'devolvido' && <span class="sub fraco">até {dataCurta(x.vencimento)}</span>}</td>
                        <td class="num">
                          {!x.cancelado_em && x.reembolsavel && Number(x.saldo) > 0 && <Botao tamanho="p" variante="fantasma" onClick={() => setDevolver(x)}>Registrar devolução</Botao>}
                          {!x.cancelado_em && x.devolucoes.filter((d) => !d.cancelado_em).map((d) => (
                            <Botao key={d.id} tamanho="p" variante="fantasma" onClick={() => confirmar({
                              titulo: `Cancelar a devolução de ${moeda(d.valor)} (${dataCurta(d.data)})?`, confirmar: 'Cancelar devolução', perigo: true, motivo: { rotulo: 'Motivo' },
                              acao: async (m) => { await financeiro.cancelarDevolucao(d.id, m); atualizarFinanceiro(); }, sucesso: 'Devolução cancelada.',
                            })}>{`Desfazer ${moeda(d.valor)}`}</Botao>
                          ))}
                          {!x.cancelado_em && Number(x.devolvido) === 0 && (
                            <Botao tamanho="p" variante="fantasma" onClick={() => confirmar({
                              titulo: 'Cancelar este aporte?', texto: 'Sai dos valores a receber e das movimentações. Fica no histórico com o motivo.', confirmar: 'Cancelar aporte', perigo: true, motivo: { rotulo: 'Motivo' },
                              acao: async (m) => { await financeiro.cancelarAporte(x.id, m); atualizarFinanceiro(); }, sucesso: 'Aporte cancelado.',
                            })}>Cancelar</Botao>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Cartao>
        )}
      </Dados>
      <FormAporte aberto={novo} aoFechar={() => setNovo(false)} />
      <FormDevolucao aporte={devolver} aoFechar={() => setDevolver(null)} />
    </>
  );
}
