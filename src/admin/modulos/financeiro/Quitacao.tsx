// Valor definitivo (0097, 29/12/2026): a conta foi paga por um valor diferente do previsto e a pessoa confirma quanto ela
// valeu de verdade. Só o valor da conta muda: pagamentos, comprovantes, conciliações e a conta recorrente ficam como estão.
import { useState } from 'preact/hooks';
import { Info, Undo2 } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { ErroApi } from '../../lib/api/cliente';
import { moeda, dataCurta, dataHora, paraDecimal } from '../../lib/formato';
import type { PedidoConfirmacao } from '../../ui/camadas';
import { Aviso, Botao, Campo, Etiqueta } from '../../ui/base';
import { EntradaMoeda } from '../../ui/entradas';
import { Dados, Esqueleto } from '../../ui/estados';
import type { DespesaSaida, ParcelaSaida, PreviaQuitacao, TipoQuitacao } from '../../lib/tipos/financeiro';
import { atualizarFinanceiro, avisar } from './comum';

const cent = (v: string | null | undefined) => Math.round(Number(v ?? 0) * 100);
const dec = (c: number) => (c / 100).toFixed(2);
const brl = (v: string) => v.replace('.', ',');

const AJUDA: Record<TipoQuitacao, string> = {
  previsao_incorreta: 'A previsão estava errada: este é o valor certo.',
  desconto: 'Quem recebeu deu um desconto no pagamento.',
  abatimento: 'Parte foi abatida (item devolvido, falta, serviço não feito).',
  credito: 'Parte foi paga com um crédito que já tínhamos.',
  pagamento_excedente: 'Pagamos a mais. O crédito fica anotado para usar em outra conta.',
};

/** Parcela com algum pagamento e sem valor definitivo confirmado. Backend antigo não manda `quitacoes`: não oferece. */
export function podeQuitar(d: DespesaSaida, p: ParcelaSaida): boolean {
  return Array.isArray(d.quitacoes) && d.status !== 'cancelada' && p.situacao !== 'cancelada' && cent(p.valor_pago) > 0 && !d.quitacoes.some((q) => q.status === 'ativa');
}

export function DefinirValor({ parcelaId, aoTerminar }: { parcelaId: string; aoTerminar: () => void }) {
  const previa = useConsulta(`financeiro/quitacao:${parcelaId}`, () => financeiro.previaQuitacao(parcelaId));
  return (
    <Dados consulta={previa} recurso="A conta" esqueleto={<Esqueleto linhas={6} />}>
      {(p: PreviaQuitacao) => (p.bloqueio
        ? <div class="pilha"><Aviso tom="atencao">{p.bloqueio}</Aviso><div class="linha" style={{ justifyContent: 'flex-end' }}><Botao onClick={aoTerminar}>Voltar</Botao></div></div>
        : <Formulario p={p} aoTerminar={aoTerminar} />)}
    </Dados>
  );
}

function Formulario({ p, aoTerminar }: { p: PreviaQuitacao; aoTerminar: () => void }) {
  const [valor, setValor] = useState(cent(p.valor_pago) !== cent(p.valor_atual) ? brl(p.valor_pago) : '');
  // O pagamento veio menor no mesmo valor que a pessoa tinha recebido a mais: já sugere "crédito usado".
  const [tipo, setTipo] = useState<TipoQuitacao | ''>(() => (p.itens.some((i) => i.sugerido !== null
    && (p.pagos_a_mais ?? []).some((a) => a.item_id === i.id && cent(a.valor) === cent(i.previsto) - cent(i.sugerido))) ? 'credito' : ''));
  const [motivo, setMotivo] = useState('');
  const [credito, setCredito] = useState('');
  const [itens, setItens] = useState<Record<string, string>>(() => Object.fromEntries(p.itens.map((i) => [i.id, brl(i.sugerido ?? i.previsto)])));
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const novo = cent(paraDecimal(valor)), atual = cent(p.valor_atual), pago = cent(p.valor_pago);
  const diferenca = novo - atual;
  const tipos = diferenca > 0 ? p.tipos_a_mais : p.tipos_a_menos;
  const escolhido = tipos.some((t) => t.codigo === tipo) ? (tipo as TipoQuitacao) : '';
  const previstoItens = p.itens.reduce((s, i) => s + cent(i.previsto), 0);
  const somaItens = p.itens.reduce((s, i) => s + cent(paraDecimal(itens[i.id])), 0);
  const faltaItens = p.itens.length ? previstoItens + diferenca - somaItens : 0;

  const aMais = (p.pagos_a_mais ?? []).filter((a) => p.itens.some((i) => i.id === a.item_id && cent(paraDecimal(itens[i.id])) < cent(i.previsto)));

  async function salvar(e: Event) {
    e.preventDefault();
    if (novo <= 0 || novo < pago) return setErro(`O valor definitivo não pode ser menor que o já pago (${moeda(p.valor_pago)}).`);
    if (diferenca === 0) return setErro('Este já é o valor da conta: não há o que ajustar.');
    if (!escolhido) return setErro('Escolha o que explica a diferença.');
    if (faltaItens !== 0) return setErro(`Os itens não fecham com o valor definitivo: ${faltaItens > 0 ? 'faltam' : 'sobram'} ${moeda(dec(Math.abs(faltaItens)))}.`);
    if (motivo.trim().length < 5) return setErro('Explique o motivo (5 caracteres ou mais).');
    setEnviando(true);
    setErro(null);
    try {
      await financeiro.quitarConta(p.parcela_id, {
        tipo: escolhido, motivo: motivo.trim(), valor_definitivo: dec(novo), versao: p.versao,
        itens: p.itens.filter((i) => cent(paraDecimal(itens[i.id])) !== cent(i.previsto)).map((i) => ({ id: i.id, valor: dec(cent(paraDecimal(itens[i.id]))) })),
        ...(escolhido === 'credito' && credito ? { credito_origem_id: credito } : {}),
      });
      atualizarFinanceiro();
      avisar(novo === pago ? 'Valor definitivo confirmado: a conta está quitada.' : `Valor definitivo confirmado. Falta pagar ${moeda(dec(novo - pago))}.`, 'ok');
      aoTerminar();
    } catch (err) {
      const x = err instanceof ErroApi ? err : new ErroApi('servidor', 'Não foi possível salvar.');
      if (x.tipo === 'conflito') atualizarFinanceiro();
      setErro(x.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form class="pilha" onSubmit={salvar} noValidate aria-label="Definir valor definitivo">
      <h3 class="secao-titulo">Definir valor definitivo</h3>
      <p class="fraco">Use quando não falta pagar nada, ou quando o valor certo é outro. Se ainda falta pagar, deixe a conta como está. Os pagamentos, os comprovantes{p.recorrente ? ', a competência e as próximas contas desta recorrência' : ' e a competência'} não mudam.</p>
      {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro}</Aviso>}
      <div class="fin-valores">
        <div><span>Valor atual</span><strong class="num">{moeda(p.valor_atual)}</strong></div>
        <div><span>Já pago</span><strong class="num">{moeda(p.valor_pago)}</strong></div>
        <div><span>Diferença</span><strong class="num">{diferenca === 0 || !novo ? '—' : `${diferenca > 0 ? '+' : '−'} ${moeda(dec(Math.abs(diferenca)))}`}</strong></div>
        <div><span>Fica faltando</span><strong class="num">{moeda(dec(Math.max(novo - pago, 0)))}</strong></div>
      </div>
      <Campo rotulo="Valor definitivo">{(id, descr) => <EntradaMoeda id={id} descr={descr} valor={valor} aoMudar={setValor} />}</Campo>
      {p.itens.length > 0 && (
        <fieldset class="pilha pilha--p">
          <legend class="secao-titulo">Quanto ficou para cada item</legend>
          {p.divisao_sugerida && <p class="fraco">Preenchido com o que os pagamentos mostram. Confira antes de confirmar.</p>}
          <div class="grade-campos">
            {p.itens.map((i) => (
              <Campo key={i.id} rotulo={i.descricao} ajuda={`Previsto ${moeda(i.previsto)}${cent(i.pago_identificado) ? ` · pago ${moeda(i.pago_identificado)}` : ''}`}>
                {(id, descr) => <EntradaMoeda id={id} descr={descr} valor={itens[i.id]} aoMudar={(v) => setItens((x) => ({ ...x, [i.id]: v }))} />}
              </Campo>
            ))}
          </div>
          {faltaItens !== 0 && <p class="fraco" role="status">{faltaItens > 0 ? 'Faltam' : 'Sobram'} {moeda(dec(Math.abs(faltaItens)))} para os itens fecharem.</p>}
        </fieldset>
      )}
      <Campo rotulo="O que explica a diferença" ajuda={escolhido ? AJUDA[escolhido] : undefined}>
        {(id, descr) => (
          <select id={id} class="selecao" aria-describedby={descr} value={escolhido} onChange={(e) => setTipo(e.currentTarget.value as TipoQuitacao)}>
            <option value="">Escolha…</option>
            {tipos.map((t) => <option key={t.codigo} value={t.codigo}>{t.rotulo.charAt(0).toUpperCase() + t.rotulo.slice(1)}</option>)}
          </select>
        )}
      </Campo>
      {aMais.length > 0 && (
        <Aviso tom={escolhido === 'credito' ? 'info' : 'atencao'} icone={<Info aria-hidden="true" />}>
          {aMais.map((a) => `${a.nome} recebeu ${moeda(a.valor)} a mais na semana de ${dataCurta(a.semana)}.`).join(' ')}{' '}
          {escolhido === 'credito' ? 'Com “crédito usado”, a diferença abate esse valor e não é descontada de novo.' : 'Se o pagamento veio menor por isso, escolha “Crédito usado”. Senão, a próxima semana desconta de novo.'}
        </Aviso>
      )}
      {escolhido === 'credito' && p.creditos_abertos.length > 0 && (
        <Campo rotulo="Crédito usado" opcional>
          {(id) => (
            <select id={id} class="selecao" value={credito} onChange={(e) => setCredito(e.currentTarget.value)}>
              <option value="">Outro crédito</option>
              {p.creditos_abertos.map((c) => <option key={c.id} value={c.id}>{c.descricao} · {moeda(c.disponivel)}</option>)}
            </select>
          )}
        </Campo>
      )}
      <Campo rotulo="Motivo">{(id) => <input id={id} class="entrada" maxLength={300} value={motivo} onInput={(e) => setMotivo(e.currentTarget.value)} />}</Campo>
      <div class="linha" style={{ justifyContent: 'flex-end' }}>
        <Botao onClick={aoTerminar} disabled={enviando}>Voltar</Botao>
        <Botao variante="primario" type="submit" carregando={enviando}>{novo === pago && novo > 0 ? 'Confirmar e quitar' : 'Confirmar valor'}</Botao>
      </div>
    </form>
  );
}

/** O que já foi confirmado (e revertido) nesta conta, com o antes e o motivo. */
export function Quitacoes({ d, lancar, confirmar }: { d: DespesaSaida; lancar: boolean; confirmar: (p: PedidoConfirmacao) => void }) {
  if (!d.quitacoes?.length) return null;
  return (
    <section class="pilha pilha--p" aria-label="Valor definitivo">
      <h3 class="secao-titulo">Valor definitivo</h3>
      <ul class="lista">
        {d.quitacoes.map((q) => (
          <li key={q.id} class="linha linha--entre" style={{ gap: '8px', flexWrap: 'wrap', padding: '6px 0' }}>
            <span>
              <span class="num">{moeda(q.valor_antes)} → <strong>{moeda(q.valor_definitivo)}</strong></span> {q.status === 'revertida' && <Etiqueta>Revertido</Etiqueta>}
              <span class="sub">{q.tipo_rotulo} · “{q.motivo}” · {q.criado_por}, {dataHora(q.criado_em)}</span>
              {q.itens.map((i) => <span key={i.item_id} class="sub">{i.descricao}: {moeda(i.antes)} → {moeda(i.depois)}</span>)}
              {q.status === 'revertida' && <span class="sub">Revertido por {q.revertida_por}: “{q.revertida_motivo}”</span>}
            </span>
            {lancar && q.status === 'ativa' && (
              <Botao tamanho="p" variante="fantasma" icone={<Undo2 aria-hidden="true" />} onClick={() => confirmar({
                titulo: `Voltar a conta para ${moeda(q.valor_antes)}?`, texto: 'Os pagamentos continuam registrados. A diferença volta a aparecer na conta.', confirmar: 'Reverter', perigo: true, motivo: { rotulo: 'Motivo' },
                acao: async (motivo) => { await financeiro.reverterQuitacao(q.id, motivo ?? ''); atualizarFinanceiro(); avisar('Valor anterior de volta.', 'ok'); },
              })}>Reverter</Botao>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
