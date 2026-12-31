// 0060: ressarcimento de despesa compartilhada, na gaveta da despesa. Quem dividiu a despesa com a gente (ex.: a
// operação da noite) devolve a parte dela: o pagamento original fica inteiro (é o que saiu) e o ressarcimento é a
// ENTRADA ligada à despesa. Não é receita (fora do faturamento e de Outras Receitas). Custo próprio = valor − ressarcido.
// Recebido abate o caixa na data em que entrou; a receber só abate a competência. Cancelar marca (nada é apagado).
import { useState } from 'preact/hooks';
import { Check, HandCoins, Info, X } from 'lucide-preact';
import { financeiro } from '../../lib/api/financeiro';
import { ErroApi } from '../../lib/api/cliente';
import { moeda, dataCurta, paraDecimal, hojeISO } from '../../lib/formato';
import type { PedidoConfirmacao } from '../../ui/camadas';
import { Botao, Campo, Aviso, Segmentado, Situacao } from '../../ui/base';
import { EntradaMoeda, EnvioArquivo } from '../../ui/entradas';
import type { DespesaSaida, DocumentoRevisao, FormaRessarcimento, RessarcimentoDespesa } from '../../lib/tipos/financeiro';
import { useConsulta } from '../../lib/consulta';
import { atualizarFinanceiro, avisar, usePermissao, useContasPagadoras, rotuloConta, AVISO_ARQUIVO_REPETIDO } from './comum';

export const FORMAS_RESSARCIMENTO: { valor: FormaRessarcimento; rotulo: string }[] = [
  { valor: 'pix', rotulo: 'Pix' },
  { valor: 'transferencia', rotulo: 'Transferência' },
  { valor: 'dinheiro', rotulo: 'Dinheiro' },
  { valor: 'boleto', rotulo: 'Boleto' },
  { valor: 'outro', rotulo: 'Outro' },
];

const rotuloForma = (f: string | null) => FORMAS_RESSARCIMENTO.find((x) => x.valor === f)?.rotulo ?? f ?? '';

export function RessarcimentosDaDespesa({ d, confirmar }: { d: DespesaSaida; confirmar: (p: PedidoConfirmacao) => void }) {
  const lancar = usePermissao('financeiro.lancar');
  const [form, setForm] = useState<null | 'novo' | RessarcimentoDespesa>(null);
  const r = d.ressarcimentos;
  if (!r) return null;
  const vivos = r.itens.filter((i) => i.situacao !== 'cancelado');
  const pode = lancar && d.status !== 'cancelada';
  const cabe = Number(r.resumo.custo_proprio) > 0;
  if (r.itens.length === 0 && !pode) return null;

  return (
    <section class="pilha pilha--p" aria-label="Ressarcimento">
      <div class="linha linha--entre">
        <h3 class="secao-titulo">Ressarcimento</h3>
        {pode && !form && cabe && (
          <Botao tamanho="p" variante="fantasma" icone={<HandCoins aria-hidden="true" />} onClick={() => setForm('novo')}>
            Registrar ressarcimento
          </Botao>
        )}
      </div>
      {r.itens.length === 0 && !form && (
        <p class="fraco" style={{ margin: 0 }}>
          Despesa dividida com alguém de fora (ex.: a operação da noite)? Registre a parte que foi devolvida: o pagamento continua inteiro e o custo
          próprio passa a ser só a nossa parte. Não entra como receita.
        </p>
      )}
      {vivos.length > 0 && (
        <div class="fin-valores" aria-live="polite">
          <div><span>Pago</span><strong class="num">{moeda(r.resumo.pago)}</strong></div>
          <div><span>Ressarcido</span><strong class="num">{moeda(r.resumo.ressarcido)}</strong></div>
          {Number(r.resumo.a_receber) > 0 && <div><span>A receber</span><strong class="num">{moeda(r.resumo.a_receber)}</strong></div>}
          <div><span>Custo próprio</span><strong class="num">{moeda(r.resumo.custo_proprio)}</strong></div>
        </div>
      )}
      {r.itens.map((i) => (
        <div key={i.id} class="linha linha--entre fin-pagamento">
          <span>
            {i.situacao === 'cancelado' ? <s>{moeda(i.valor)}</s> : <span class="num forte">{moeda(i.valor)}</span>} de {i.origem}
            {i.situacao === 'recebido' && (
              <span class="fraco"> · recebido em {dataCurta(i.recebido_em!)} na conta {rotuloConta(i.conta)} · {rotuloForma(i.forma)}{i.arquivo_id ? ' · com comprovante' : ''}</span>
            )}
            {i.situacao === 'a_receber' && <> {' '}<Situacao tom="atencao">A receber</Situacao></>}
            {i.situacao === 'cancelado' && <span class="fraco"> · cancelado{i.cancelado_motivo ? `: ${i.cancelado_motivo}` : ''}</span>}
            {i.observacao && <span class="fraco"> · {i.observacao}</span>}
          </span>
          {pode && i.situacao !== 'cancelado' && (
            <span class="linha">
              {i.situacao === 'a_receber' && !form && (
                <Botao tamanho="p" icone={<Check aria-hidden="true" />} onClick={() => setForm(i)}>Recebido</Botao>
              )}
              <Botao
                tamanho="p"
                variante="fantasma"
                icone={<X aria-hidden="true" />}
                onClick={() => confirmar({
                  titulo: `Cancelar o ressarcimento de ${moeda(i.valor)}?`,
                  texto: i.comprovante_id
                    ? 'O custo próprio volta a ser o valor inteiro da despesa. O comprovante volta para a Revisão de documentos.'
                    : 'O custo próprio volta a ser o valor inteiro da despesa. O registro fica no histórico, marcado como cancelado.',
                  confirmar: 'Cancelar ressarcimento',
                  perigo: true,
                  motivo: { rotulo: 'Motivo' },
                  acao: async (m) => { await financeiro.cancelarRessarcimento(i.id, m, i.versao); atualizarFinanceiro(); },
                  sucesso: 'Ressarcimento cancelado.',
                })}
              >
                Cancelar
              </Botao>
            </span>
          )}
        </div>
      ))}
      {form && <FormRessarcimento d={d} receber={form === 'novo' ? null : form} aoTerminar={() => setForm(null)} />}
    </section>
  );
}

/** Novo ressarcimento (recebido ou a receber) ou "Recebido" de um que estava a receber. */
function FormRessarcimento({ d, receber, aoTerminar }: { d: DespesaSaida; receber: RessarcimentoDespesa | null; aoTerminar: () => void }) {
  const contas = useContasPagadoras();
  const resumo = d.ressarcimentos!.resumo;
  const disponivel = Number(resumo.custo_proprio);
  const [valor, setValor] = useState('');
  const [origem, setOrigem] = useState('');
  const [situacao, setSituacao] = useState<'recebido' | 'a_receber'>('recebido');
  const [data, setData] = useState(hojeISO());
  const [conta, setConta] = useState('');
  const [forma, setForma] = useState<FormaRessarcimento>('pix');
  const [ident, setIdent] = useState('');
  const [observacao, setObservacao] = useState('');
  const [arquivo, setArquivo] = useState<{ id: string; nome: string; jaExistia: boolean } | null>(null);
  const [enviandoArq, setEnviandoArq] = useState(false);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [enviando, setEnviando] = useState(false);
  const recebido = receber !== null || situacao === 'recebido';

  async function anexar(f: File) {
    setEnviandoArq(true);
    try {
      const r = await financeiro.enviarArquivo(f, 'comprovante');
      setArquivo({ id: r.id, nome: f.name, jaExistia: r.ja_existia });
    } catch (e) {
      setErro(e instanceof ErroApi ? e : new ErroApi('servidor', 'Não foi possível enviar o comprovante.'));
    } finally {
      setEnviandoArq(false);
    }
  }

  async function enviar(e: Event) {
    e.preventDefault();
    const v = paraDecimal(valor);
    if (!receber) {
      if (!v || Number(v) <= 0) return setErro(new ErroApi('validacao', 'Informe o valor devolvido.', 0, null, { valor: 'Informe o valor.' }));
      if (Number(v) > disponivel) return setErro(new ErroApi('validacao', `O ressarcimento passa do custo próprio que resta (${moeda(disponivel.toFixed(2))}).`, 0, null, { valor: 'Acima do que resta.' }));
      if (!origem.trim()) return setErro(new ErroApi('validacao', 'Diga quem devolveu.', 0, null, { origem: 'Diga quem devolveu.' }));
    }
    if (recebido && !conta) return setErro(new ErroApi('validacao', 'Diga em que conta o dinheiro entrou.', 0, null, { conta_id: 'Escolha a conta.' }));
    setEnviando(true);
    setErro(null);
    try {
      if (receber) {
        await financeiro.receberRessarcimento(receber.id, {
          recebido_em: data, conta_id: conta, forma, identificador_transacao: ident.trim() || null, arquivo_id: arquivo?.id ?? null, versao: receber.versao,
        });
      } else {
        await financeiro.registrarRessarcimento(d.id, {
          valor: v!, origem: origem.trim(), observacao: observacao.trim() || null,
          ...(recebido
            ? { recebido_em: data, conta_id: conta, forma, identificador_transacao: ident.trim() || null, arquivo_id: arquivo?.id ?? null }
            : {}),
        });
      }
      atualizarFinanceiro();
      avisar(receber ? 'Ressarcimento recebido.' : 'Ressarcimento registrado.', 'ok');
      aoTerminar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e : new ErroApi('servidor', 'Não foi possível registrar o ressarcimento.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form class="pilha fin-destaque" onSubmit={enviar} noValidate aria-label={receber ? 'Marcar ressarcimento como recebido' : 'Registrar ressarcimento'}>
      <strong>{receber ? `Recebido: ${moeda(receber.valor)} de ${receber.origem}` : 'Registrar ressarcimento'}</strong>
      {!receber && (
        <p class="fraco" style={{ margin: 0 }}>
          A parte que quem dividiu a despesa devolveu. O pagamento de {moeda(resumo.pago)} fica como está; o custo próprio cai. Não é receita.
        </p>
      )}
      {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro.message}</Aviso>}
      <div class="grade-campos">
        {!receber && (
          <>
            <Campo rotulo="Valor devolvido" erro={erro?.campos.valor} ajuda={`Até ${moeda(disponivel.toFixed(2))}.`}>
              {(id, ds) => <EntradaMoeda id={id} descr={ds} valor={valor} aoMudar={setValor} invalido={!!erro?.campos.valor} autofoco />}
            </Campo>
            <Campo rotulo="Quem devolveu" erro={erro?.campos.origem} ajuda="Ex.: Operação da noite.">
              {(id, ds) => <input id={id} class="entrada" aria-describedby={ds} value={origem} maxLength={120} onInput={(e) => setOrigem(e.currentTarget.value)} />}
            </Campo>
          </>
        )}
      </div>
      {!receber && (
        <Segmentado<'recebido' | 'a_receber'>
          rotulo="Situação do ressarcimento"
          valor={situacao}
          aoMudar={setSituacao}
          opcoes={[{ valor: 'recebido', rotulo: 'Já recebido' }, { valor: 'a_receber', rotulo: 'A receber' }]}
        />
      )}
      {recebido ? (
        <>
          <div class="grade-campos">
            <Campo rotulo="Data em que entrou" erro={erro?.campos.recebido_em}>
              {(id, ds) => <input id={id} type="date" class="entrada" max={hojeISO()} aria-describedby={ds} value={data} onChange={(e) => setData(e.currentTarget.value)} />}
            </Campo>
            <Campo rotulo="Conta que recebeu" erro={erro?.campos.conta_id}>
              {(id, ds) => (
                <select id={id} class="selecao" aria-describedby={ds} value={conta} onChange={(e) => setConta(e.currentTarget.value)}>
                  <option value="">Escolha…</option>
                  {(contas.dados?.itens ?? []).map((c) => <option key={c.id} value={c.id}>{rotuloConta(c)}</option>)}
                </select>
              )}
            </Campo>
            <Campo rotulo="Forma">
              {(id) => (
                <select id={id} class="selecao" value={forma} onChange={(e) => setForma(e.currentTarget.value as FormaRessarcimento)}>
                  {FORMAS_RESSARCIMENTO.map((f) => <option key={f.valor} value={f.valor}>{f.rotulo}</option>)}
                </select>
              )}
            </Campo>
            <Campo rotulo="Identificador da transação" opcional ajuda="Código do Pix (E2E). Impede registrar a mesma entrada duas vezes.">
              {(id, ds) => <input id={id} class="entrada" autocomplete="off" aria-describedby={ds} value={ident} maxLength={120} onInput={(e) => setIdent(e.currentTarget.value)} />}
            </Campo>
          </div>
          <div class="campo">
            <span class="campo__rotulo">Comprovante <em>(opcional)</em></span>
            {arquivo ? (
              <>
                <div class="linha linha--entre aviso"><span>{arquivo.nome}</span><Botao tamanho="p" variante="fantasma" onClick={() => setArquivo(null)}>Remover</Botao></div>
                {arquivo.jaExistia && <Aviso tom="atencao" icone={<Info aria-hidden="true" />}>{AVISO_ARQUIVO_REPETIDO}</Aviso>}
              </>
            ) : (
              <EnvioArquivo aceitar="image/*,application/pdf" titulo={enviandoArq ? 'Enviando…' : 'Anexar comprovante'} detalhe="Foto ou PDF" desativado={enviandoArq} aoEscolher={anexar} />
            )}
          </div>
        </>
      ) : (
        <p class="fraco" style={{ margin: 0 }}>A receber: abate o custo da competência agora, mas não o caixa. Quando o dinheiro entrar, marque como recebido.</p>
      )}
      {!receber && (
        <Campo rotulo="Observação" opcional>
          {(id) => <input id={id} class="entrada" value={observacao} maxLength={500} onInput={(e) => setObservacao(e.currentTarget.value)} />}
        </Campo>
      )}
      <div class="linha" style={{ justifyContent: 'flex-end' }}>
        <Botao variante="fantasma" onClick={aoTerminar} disabled={enviando}>Voltar</Botao>
        <Botao variante="primario" type="submit" icone={<Check aria-hidden="true" />} carregando={enviando} disabled={enviandoArq}>
          {receber ? 'Marcar recebido' : 'Registrar'}
        </Botao>
      </div>
    </form>
  );
}

/** Revisão (0060): o comprovante é a ENTRADA de quem dividiu uma despesa já paga (ex.: "Segue parcela da noite do
 * Jurídico"). Escolhe a despesa e a conta que recebeu; valor, data, forma e E2E vêm da leitura do documento. */
export function RessarcimentoDoDocumento({ doc, ocupado, setOcupado, aoResolver, tratarErro }: {
  doc: DocumentoRevisao;
  ocupado: string | null;
  setOcupado: (v: string | null) => void;
  aoResolver: () => void;
  tratarErro: (e: unknown) => ErroApi;
}) {
  const x = doc.extraido;
  const [aberto, setAberto] = useState(false);
  const [despesa, setDespesa] = useState<string | null>(null);
  const [conta, setConta] = useState('');
  const [origem, setOrigem] = useState(x.pagador_nome ?? '');
  const [erro, setErro] = useState<ErroApi | null>(null);
  const contas = useContasPagadoras();
  const candidatas = useConsulta(aberto ? `financeiro/ressarcir:${doc.id}:${x.valor ?? ''}:${x.data ?? ''}` : null, () => financeiro.despesasParaRessarcir(x.valor ?? null, x.data ?? null));
  if (NAO_PAGAM_RESSARCIMENTO.includes(doc.tipo_documento)) return null;

  async function registrar() {
    if (!despesa) return setErro(new ErroApi('validacao', 'Escolha a despesa ressarcida.'));
    if (!conta) return setErro(new ErroApi('validacao', 'Diga em que conta o dinheiro entrou.'));
    setOcupado('ressarcimento');
    setErro(null);
    try {
      await financeiro.resolverDocumento(doc.id, { acao: 'ressarcimento', despesa_id: despesa, conta_id: conta, origem: origem.trim() || undefined, ...(doc.versao != null ? { versao: doc.versao } : {}) });
      atualizarFinanceiro();
      avisar('Ressarcimento registrado na despesa. Não entra como receita.', 'ok');
      aoResolver();
    } catch (e) {
      setErro(tratarErro(e));
    } finally {
      setOcupado(null);
    }
  }

  if (!aberto) {
    return (
      <div class="linha">
        <Botao tamanho="p" variante="fantasma" icone={<HandCoins aria-hidden="true" />} disabled={!!ocupado} onClick={() => setAberto(true)}>
          É ressarcimento de uma despesa (dinheiro que entrou)
        </Botao>
      </div>
    );
  }
  return (
    <section class="pilha pilha--p fin-destaque" aria-label="Ressarcimento de despesa">
      <strong>Ressarcimento de despesa</strong>
      <p class="fraco" style={{ margin: 0 }}>
        Alguém devolveu a parte dele de uma despesa que nós pagamos. O pagamento fica inteiro; a despesa passa a contar só o custo próprio. Não é receita.
      </p>
      {!x.data && <Aviso tom="atencao" icone={<Info aria-hidden="true" />}>Sem a data do recebimento: use “Corrigir leitura” antes.</Aviso>}
      {erro && <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>{erro.message}</Aviso>}
      {candidatas.carregando ? <p class="fraco">Procurando despesas…</p> : candidatas.erro && !candidatas.dados ? (
        <Aviso tom="perigo" icone={<Info aria-hidden="true" />}>As despesas não carregaram. {candidatas.erro.message} <Botao tamanho="p" onClick={candidatas.recarregar}>Tentar de novo</Botao></Aviso>
      ) : (candidatas.dados ?? []).length === 0 ? (
        <p class="fraco">Nenhuma despesa paga nos últimos 90 dias cabe {moeda(x.valor ?? null)}.</p>
      ) : (
        <div role="radiogroup" aria-label="Despesa ressarcida" class="pilha pilha--p">
          {(candidatas.dados ?? []).map((c) => (
            <label key={c.despesa_id} class={`fin-candidata${despesa === c.despesa_id ? ' fin-candidata--sel' : ''}`}>
              <input type="radio" name={`ress-${doc.id}`} checked={despesa === c.despesa_id} onChange={() => setDespesa(c.despesa_id)} />
              <span class="pilha pilha--p" style={{ flex: 1, minWidth: 0 }}>
                <span class="linha linha--entre"><strong>{c.descricao}</strong><span class="num forte">{moeda(c.valor)}</span></span>
                <span class="fraco">{dataCurta(c.competencia, { ano: true })}{Number(c.ressarcido) > 0 ? ` · já ressarcido ${moeda(c.ressarcido)}` : ''} · cabe até {moeda(c.disponivel)}</span>
              </span>
            </label>
          ))}
        </div>
      )}
      <div class="grade-campos">
        <Campo rotulo="Conta que recebeu">
          {(id) => (
            <select id={id} class="selecao" value={conta} onChange={(e) => setConta(e.currentTarget.value)}>
              <option value="">Escolha…</option>
              {(contas.dados?.itens ?? []).map((c) => <option key={c.id} value={c.id}>{rotuloConta(c)}</option>)}
            </select>
          )}
        </Campo>
        <Campo rotulo="Quem devolveu" ajuda="Ex.: Operação da noite.">
          {(id, ds) => <input id={id} class="entrada" aria-describedby={ds} value={origem} maxLength={120} onInput={(e) => setOrigem(e.currentTarget.value)} />}
        </Campo>
      </div>
      <div class="linha" style={{ justifyContent: 'flex-end' }}>
        <Botao variante="fantasma" disabled={!!ocupado} onClick={() => setAberto(false)}>Voltar</Botao>
        <Botao variante="primario" icone={<Check aria-hidden="true" />} disabled={!!ocupado || !despesa || !conta || !x.data} carregando={ocupado === 'ressarcimento'} onClick={registrar}>
          Registrar ressarcimento
        </Botao>
      </div>
    </section>
  );
}

const NAO_PAGAM_RESSARCIMENTO = ['boleto', 'nota_compra'];
