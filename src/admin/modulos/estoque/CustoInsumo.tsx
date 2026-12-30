// Custo do insumo (0098): "paguei tanto por tanto" — vale na hora, contado ou não, sem mexer na quantidade nem no Financeiro.
// A conta por kg/L/un é do backend. O histórico (de onde veio cada valor) só abre quando alguém pede. Produção da casa não
// tem custo digitado: vem da receita e dos lotes.
import { useRef, useState } from 'preact/hooks';
import { estoque } from '../../lib/api/estoque';
import { ErroApi, novaChave } from '../../lib/api/cliente';
import { custoBase, dataCurta } from '../../lib/formato';
import { Aviso, Botao, Campo } from '../../ui/base';
import { avisar } from '../../ui/camadas';
import type { InsumoDetalhe, OrigemCusto, UnidadeBase, UnidadeCusto } from '../../lib/tipos/estoque';
import { atualizarEstoque, quantidadeDigitada } from './comum';

export const ORIGEM_CUSTO: Record<OrigemCusto, string> = { compra: 'compra', nota_historica: 'nota antiga', manual: 'informado à mão', producao: 'produção' };
const UNIDADES: Record<UnidadeBase, [UnidadeCusto, string][]> = { g: [['kg', 'kg'], ['g', 'g']], ml: [['l', 'L'], ['ml', 'ml']], un: [['un', 'un'], ['dz', 'dúzia']] };

export function CustoInsumo({ i, podeEditar }: { i: InsumoDetalhe; podeEditar: boolean }) {
  const [aberto, setAberto] = useState(false);
  const historico = i.custos ?? [];
  if (i.tipo === 'preparo' || i.custos === undefined) return null;
  return (
    <section class="pilha pilha--p" aria-label="Custo">
      {aberto ? <Informar i={i} aoTerminar={() => setAberto(false)} /> : podeEditar && <Botao tamanho="p" style={{ alignSelf: 'flex-start' }} onClick={() => setAberto(true)}>Atualizar custo</Botao>}
      {historico.length > 0 && (
        <details class="mais-opcoes">
          <summary>Histórico de custos</summary>
          <ul class="movimentos" aria-label="Histórico de custos">
            {historico.map((h, k) => (
              <li key={k} class="movimento">
                <span class="movimento__texto">
                  <strong>{custoBase(h.custo_unitario, i.unidade_base)}</strong>
                  <span class="fraco">{[dataCurta(h.valido_em.slice(0, 10), { ano: true }), ORIGEM_CUSTO[h.origem], h.descricao, h.observacao, h.por].filter(Boolean).join(' · ')}</span>
                </span>
                {!h.aplicado && <span class="movimento__qtd fraco">havia um mais recente</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function Informar({ i, aoTerminar }: { i: InsumoDetalhe; aoTerminar: () => void }) {
  const unidades = UNIDADES[i.unidade_base];
  const [f, setF] = useState({ preco: '', quantidade: '1', unidade: unidades[0][0] });
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const chave = useRef(novaChave());
  async function salvar(e: Event) {
    e.preventDefault();
    const preco = quantidadeDigitada(f.preco);
    const q = quantidadeDigitada(f.quantidade);
    if (!preco || !(Number(preco) > 0)) return setErro('Informe quanto custou.');
    if (!q || !(Number(q) > 0)) return setErro('Informe a quantidade comprada.');
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      await estoque.informarCusto(i.id, { preco, quantidade: q, unidade: f.unidade }, chave.current);
      avisar('Custo atualizado.', 'ok');
      atualizarEstoque();
      aoTerminar();
    } catch (x) {
      setErro(x instanceof ErroApi ? x.message : 'Não foi possível salvar o custo.');
    } finally {
      setEnviando(false);
    }
  }
  return (
    <form class="custo-form" onSubmit={salvar} noValidate>
      <Campo rotulo="Custou (R$)">{(id) => <input id={id} class="entrada num" inputMode="decimal" value={f.preco} onInput={(e) => setF({ ...f, preco: e.currentTarget.value })} data-autofoco />}</Campo>
      <Campo rotulo="Por quanto">{(id) => <input id={id} class="entrada num" inputMode="decimal" value={f.quantidade} onInput={(e) => setF({ ...f, quantidade: e.currentTarget.value })} />}</Campo>
      <Campo rotulo="Medida">
        {(id) => (
          <select id={id} class="selecao" value={f.unidade} onChange={(e) => setF({ ...f, unidade: e.currentTarget.value as UnidadeCusto })}>
            {unidades.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </select>
        )}
      </Campo>
      <p class="fraco custo-form__inteiro">Caixa ou pacote: some o conteúdo (12 caixas de 1 L = 12 L). A quantidade em estoque não muda.</p>
      {erro && <div class="custo-form__inteiro"><Aviso tom="perigo">{erro}</Aviso></div>}
      <div class="linha custo-form__inteiro" style={{ justifyContent: 'flex-end' }}>
        <Botao tamanho="p" onClick={aoTerminar}>Voltar</Botao>
        <Botao tamanho="p" type="submit" variante="primario" carregando={enviando}>Salvar custo</Botao>
      </div>
    </form>
  );
}
