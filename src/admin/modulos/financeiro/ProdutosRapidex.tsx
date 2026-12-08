// Produtos vendidos no Rapidex (0053, 08/12/2026) — GET /admin/financeiro/relatorios/produtos-rapidex?de=&ate=.
// Itens dos pedidos que FATURAM (o mesmo conjunto do faturamento consolidado). O preço do item já inclui os adicionais:
// eles aparecem só como contagem. A conciliação mostra por que a soma dos itens não é igual ao faturado (desconto,
// cashback, taxa de entrega, estorno e pedidos antigos sem itens). Só leitura.
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { moeda, dataCurta } from '../../lib/formato';
import { Gaveta } from '../../ui/camadas';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import type { ProdutosRapidex as Relatorio } from '../../lib/tipos/financeiro';

export function ProdutosRapidex({ periodo, aoFechar }: { periodo: [string, string] | null; aoFechar: () => void }) {
  const [de, ate] = periodo ?? ['', ''];
  const dados = useConsulta(periodo ? `financeiro/produtos-rapidex?${de}&${ate}` : null, () => financeiro.produtosRapidex(de, ate));
  return (
    <Gaveta aberta={!!periodo} aoFechar={aoFechar} largura="larga" titulo="Produtos vendidos no Rapidex"
      subtitulo={periodo ? `${dataCurta(de, { ano: true })} a ${dataCurta(ate, { ano: true })} · pedidos pagos e concluídos` : ''}>
      <Dados consulta={dados} recurso="Os produtos do Rapidex" esqueleto={<Esqueleto linhas={6} />}>
        {(r: Relatorio) => r.pedidos === 0 ? <Vazio compacto titulo="Nenhum pedido faturado no período" /> : (
          <div class="pilha">
            <div class="tabela-rolagem">
              <table class="tabela" aria-label="Produtos vendidos no Rapidex">
                <thead><tr><th>Produto</th><th class="num">Qtd.</th><th class="num" data-prioridade="media">Pedidos</th><th class="num" data-prioridade="media">Preço médio</th><th class="num">Valor dos itens</th><th class="num" data-prioridade="media">%</th></tr></thead>
                <tbody>
                  {r.produtos.map((p) => (
                    <tr key={p.chave}>
                      <td>{p.nome}{p.codigo && <span class="sub fraco">{p.codigo}</span>}</td>
                      <td class="num">{Number(p.quantidade).toLocaleString('pt-BR')}</td>
                      <td class="num" data-prioridade="media">{p.pedidos}</td>
                      <td class="num" data-prioridade="media">{p.preco_medio ? moeda(p.preco_medio) : '—'}</td>
                      <td class="num forte">{moeda(p.valor)}</td>
                      <td class="num" data-prioridade="media">{p.participacao ? `${Number(p.participacao).toLocaleString('pt-BR')}%` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {r.adicionais.length > 0 && (
              <section>
                <h3 class="secao-titulo">Adicionais (já incluídos no preço dos itens; não somam de novo)</h3>
                <ul class="fin-lista-simples">
                  {r.adicionais.map((a) => <li key={`${a.grupo}-${a.nome}`}>{a.nome}{a.grupo ? ` (${a.grupo})` : ''}: {Number(a.quantidade).toLocaleString('pt-BR')}</li>)}
                </ul>
              </section>
            )}
            <section>
              <h3 class="secao-titulo">Dos itens ao faturamento</h3>
              <table class="tabela tabela--compacta" aria-label="Conciliação dos itens com o faturamento">
                <tbody>
                  <tr><td>Soma dos itens ({r.pedidos - r.conciliacao.sem_itens.pedidos} pedidos)</td><td class="num">{moeda(r.conciliacao.soma_itens)}</td></tr>
                  <tr><td>Descontos e cupons</td><td class="num">− {moeda(r.conciliacao.descontos)}</td></tr>
                  <tr><td>Cashback usado</td><td class="num">− {moeda(r.conciliacao.cashback)}</td></tr>
                  <tr><td>Taxa de entrega</td><td class="num">+ {moeda(r.conciliacao.taxa_entrega)}</td></tr>
                  <tr><td>Estornado</td><td class="num">− {moeda(r.conciliacao.estornado)}</td></tr>
                  {Number(r.conciliacao.outros) !== 0 && <tr><td>Outros (taxa de serviço, arredondamentos)</td><td class="num">{Number(r.conciliacao.outros) > 0 ? '+' : '−'} {moeda(Math.abs(Number(r.conciliacao.outros)))}</td></tr>}
                  {r.conciliacao.sem_itens.pedidos > 0 && <tr><td>Pedidos sem itens no registro ({r.conciliacao.sem_itens.pedidos})</td><td class="num">+ {moeda(r.conciliacao.sem_itens.faturado)}</td></tr>}
                  <tr><td><strong>Faturado no Rapidex</strong></td><td class="num forte">{moeda(r.conciliacao.faturado)}</td></tr>
                </tbody>
              </table>
            </section>
          </div>
        )}
      </Dados>
    </Gaveta>
  );
}
