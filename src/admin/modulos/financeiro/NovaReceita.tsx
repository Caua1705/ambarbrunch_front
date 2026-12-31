// Outra receita (fora do PDV): locação do espaço, evento faturado à parte, serviço. Venda de balcão entra sozinha pela
// Eyemobile. Também abre uma receita lançada para CORRIGIR (com motivo e versão) ou marcar como recebida.
// POST /admin/financeiro/outras-receitas com Idempotency-Key (reenviar o mesmo formulário não lança em dobro);
// PATCH /admin/financeiro/outras-receitas/{id}. Valor igual a uma venda do PDV no mesmo dia, ou a uma receita já
// lançada (ou a um pedido do Rapidex), volta 409 (possivel_venda_pdv / possivel_pedido_rapidex / receita_parecida): a tela mostra o aviso e só grava se a pessoa confirmar
// que é outro dinheiro. Empréstimo, aporte e transferência ficam registrados, mas fora do faturamento.
// 0055 (08/12/2026): recebimento em partes (sinal + restante de um evento) na própria receita — uma receita só, com o
// saldo e o histórico dos recebimentos (POST …/recebimentos, cancelar com motivo). A competência continua a do evento.
// 0056: vencimento do que falta receber (a receita entra no período do vencimento). Sinal lançado como se fosse a receita
// inteira (ex.: 292,50 de um evento de 585,00): corrigir o valor para o total com "manter o recebido" guarda o sinal
// como recebimento e deixa o restante a receber — na MESMA receita, sem lançar outra.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Check, Info, AlertTriangle } from 'lucide-preact';
import { financeiro } from '../../lib/api/financeiro';
import { ErroApi, novaChave } from '../../lib/api/cliente';
import { useConsulta } from '../../lib/consulta';
import { hojeISO, paraDecimal, moeda, num, dataCurta } from '../../lib/formato';
import type { OutraReceitaSaida, RecebimentoReceita } from '../../lib/tipos/financeiro';
import { Gaveta, useConfirmacao } from '../../ui/camadas';
import { Botao, Campo, Aviso, Segmentado } from '../../ui/base';
import { EntradaMoeda } from '../../ui/entradas';
import { atualizarFinanceiro, avisar } from './comum';

const DUPLICIDADE = ['possivel_venda_pdv', 'possivel_pedido_rapidex', 'receita_parecida'];

export function NovaReceita({ aberta, aoFechar, editar }: { aberta: boolean; aoFechar: () => void; editar?: OutraReceitaSaida | null }) {
  const opcoes = useConsulta(aberta ? 'financeiro/outras-receitas/opcoes' : null, () => financeiro.opcoesReceita());
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [competencia, setCompetencia] = useState(''); // 0033: opcional
  const [categoria, setCategoria] = useState('outra_operacional');
  const [operacao, setOperacao] = useState<'' | 'ambar' | 'roll' | 'ambarxroll'>('');
  const [recebida, setRecebida] = useState<'sim' | 'nao'>('sim');
  const [recebidoEm, setRecebidoEm] = useState(hojeISO());
  const [vencimento, setVencimento] = useState('');
  const [manter, setManter] = useState(true);
  const [forma, setForma] = useState('');
  const [origem, setOrigem] = useState('');
  const [observacao, setObservacao] = useState('');
  const [motivo, setMotivo] = useState('');
  const [ciente, setCiente] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const chave = useRef(novaChave());
  // Receita aberta, atualizada a cada recebimento (a versão muda: a correção usa sempre a de agora).
  const [atual, setAtual] = useState<OutraReceitaSaida | null>(null);

  // Antes de a gaveta aparecer (layout effect): com useEffect, o que se digitasse logo ao abrir era apagado em seguida.
  useLayoutEffect(() => {
    if (!aberta) return;
    const r = editar;
    setAtual(r ?? null);
    setDescricao(r?.descricao ?? '');
    setValor(r ? r.valor : '');
    setCompetencia(r?.competencia ?? '');
    setCategoria(r?.categoria ?? 'outra_operacional');
    setOperacao(r?.operacao ?? '');
    setRecebida(r && !r.recebido_em ? 'nao' : 'sim');
    setRecebidoEm(r?.recebido_em ?? r?.competencia ?? hojeISO());
    setVencimento(r?.vencimento ?? '');
    setManter(true);
    setForma(r?.forma_recebimento ?? '');
    setOrigem(r?.origem ?? '');
    setObservacao(r?.observacao ?? '');
    setMotivo('');
    setCiente(false);
    setErro(null);
    setErros({});
    chave.current = novaChave();
  }, [aberta, editar]);

  const cat = opcoes.dados?.categorias.find((c) => c.codigo === categoria);
  const vivos = (atual?.recebimentos ?? []).filter((x) => !x.cancelado_em);
  const duplicidade = !!erro?.codigo && DUPLICIDADE.includes(erro.codigo);
  // Receita já recebida (inteira, sem parciais) cujo valor sobe: o recebido foi só uma parte (sinal)?
  const novoValor = num(paraDecimal(valor) ?? '') ?? 0;
  const sinal = !!editar && !!editar.recebido_em && !vivos.length && recebida === 'sim' && novoValor > (num(editar.valor) ?? 0);
  const manterRecebido = sinal && manter;
  const mostraVencimento = recebida === 'nao' || vivos.length > 0 || manterRecebido;

  async function enviar(e: Event) {
    e.preventDefault();
    const v = paraDecimal(valor);
    const es: Record<string, string> = {};
    if (!descricao.trim()) es.descricao = 'Descreva a receita (ex.: Locação do salão em 12/11).';
    if (!v || Number(v) <= 0) es.valor = 'Informe o valor.';
    if (recebida === 'sim' && !recebidoEm && !vivos.length) es.recebido_em = 'Informe quando foi recebida.';
    if (editar && motivo.trim().length < 3) es.motivo = 'Diga por que está corrigindo.';
    if (duplicidade && !ciente) es.ciente = 'Confirme que é outro dinheiro, ou cancele.';
    setErros(es);
    if (Object.keys(es).length) return;
    setEnviando(true);
    try {
      const campos = {
        descricao: descricao.trim(), valor: v!, competencia: competencia || null, categoria, operacao: operacao || null,
        recebido_em: recebida === 'sim' ? recebidoEm : null,
        vencimento: mostraVencimento ? vencimento || null : null,
        forma_recebimento: forma || null, origem: origem.trim() || null, observacao: observacao.trim() || null,
        ciente_duplicidade: duplicidade && ciente,
      };
      if (editar) {
        const { recebido_em, ...resto } = campos;
        await financeiro.alterarOutraReceita(editar.id, {
          ...resto, versao: atual?.versao ?? editar.versao ?? 1, motivo: motivo.trim(),
          // Com recebimentos registrados a data é a deles: a correção não mexe nela. Mantendo o recebido, o backend
          // guarda o que entrou como recebimento e o restante fica a receber.
          ...(manterRecebido ? { manter_recebido: true } : vivos.length ? {} : recebido_em ? { recebido_em } : { marcar_pendente: true }),
        });
        avisar(manterRecebido ? `Receita corrigida: ${moeda(editar.valor)} recebidos, ${moeda((novoValor - (num(editar.valor) ?? 0)).toFixed(2))} a receber.` : 'Receita corrigida.', 'ok');
      } else {
        await financeiro.criarOutraReceita(campos, chave.current);
        avisar(recebida === 'sim' ? 'Receita lançada.' : 'Receita lançada como a receber.', 'ok');
      }
      atualizarFinanceiro();
      aoFechar();
    } catch (err) {
      const x = err instanceof ErroApi ? err : new ErroApi('servidor', 'Não foi possível salvar.');
      setErros(x.campos);
      setErro(x);
      setCiente(false);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Gaveta
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={editar ? 'Corrigir receita' : 'Outra receita'}
      subtitulo={editar ? `${moeda(editar.valor)} · lançada por ${editar.criado_por ?? '—'}` : 'Fora do PDV'}
      rodape={
        <>
          <Botao onClick={aoFechar} disabled={enviando}>Cancelar</Botao>
          <Botao variante="primario" type="submit" form="form-nova-receita" carregando={enviando} icone={<Check aria-hidden="true" />}>{editar ? 'Salvar correção' : 'Lançar receita'}</Botao>
        </>
      }
    >
      <form id="form-nova-receita" class="pilha" onSubmit={enviar} noValidate>
        {!editar && <Aviso tom="info" icone={<Info aria-hidden="true" />}>Só o que não passa pela Eyemobile nem pelo Rapidex (ex.: locação do espaço, evento faturado à parte). Venda do PDV e pedido do delivery entram sozinhos: não lance aqui.</Aviso>}
        {erro && (
          <Aviso tom={duplicidade ? 'atencao' : 'perigo'} icone={<AlertTriangle aria-hidden="true" />}>
            {erro.message}
            {duplicidade && (
              <label style={{ display: 'flex', gap: '8px', marginTop: '8px', alignItems: 'center' }}>
                <input type="checkbox" checked={ciente} onChange={(e) => setCiente(e.currentTarget.checked)} />
                <span>É outro dinheiro: registrar mesmo assim</span>
              </label>
            )}
          </Aviso>
        )}
        {opcoes.erro && !opcoes.dados && (
          <Aviso tom="perigo" icone={<AlertTriangle aria-hidden="true" />}>As categorias não carregaram. {opcoes.erro.message} <Botao tamanho="p" onClick={opcoes.recarregar}>Tentar de novo</Botao></Aviso>
        )}
        {erros.ciente && <p class="campo__erro" role="alert">{erros.ciente}</p>}
        <Campo rotulo="Descrição" erro={erros.descricao}>
          {(id, d) => <input id={id} class="entrada" maxLength={300} aria-describedby={d} aria-invalid={!!erros.descricao || undefined} value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} data-autofoco />}
        </Campo>
        <div class="grade-campos">
          <Campo rotulo="Valor" erro={erros.valor}>
            {(id, d) => <EntradaMoeda id={id} descr={d} valor={valor} aoMudar={setValor} invalido={!!erros.valor} />}
          </Campo>
          <Campo rotulo="Data (opcional)" erro={erros.competencia} ajuda="Dia a que a receita pertence (competência). Pode ser informada depois.">
            {(id, d) => <input id={id} type="date" class="entrada" aria-describedby={d} value={competencia} onChange={(e) => setCompetencia(e.currentTarget.value)} />}
          </Campo>
          <Campo rotulo="Empresa responsável" ajuda="De quem é a receita (eventos e reservas da operação conjunta: ÂMBARXROLL).">
            {(id, d) => (
              <select id={id} class="selecao" aria-describedby={d} value={operacao} onChange={(e) => setOperacao(e.currentTarget.value as '' | 'ambar' | 'roll' | 'ambarxroll')}>
                <option value="">Não identificada</option><option value="ambar">ÂMBAR</option><option value="roll">ROLL</option><option value="ambarxroll">ÂMBARXROLL</option>
              </select>
            )}
          </Campo>
          <Campo rotulo="Categoria" class="inteiro" erro={erros.categoria} ajuda={cat && !cat.operacional ? 'Fica registrada, mas não entra no faturamento nem no resultado.' : 'Entra na receita do mês.'}>
            {(id, d) => (
              <select id={id} class="selecao" aria-describedby={d} value={categoria} onChange={(e) => setCategoria(e.currentTarget.value)}>
                {!opcoes.dados && <option value={categoria}>{opcoes.erro ? 'Não foi possível carregar' : 'Carregando…'}</option>}
                <optgroup label="Receita (entra no faturamento)">
                  {(opcoes.dados?.categorias ?? []).filter((c) => c.operacional).map((c) => <option key={c.codigo} value={c.codigo}>{c.nome}</option>)}
                </optgroup>
                <optgroup label="Fora do faturamento">
                  {(opcoes.dados?.categorias ?? []).filter((c) => !c.operacional).map((c) => <option key={c.codigo} value={c.codigo}>{c.nome}</option>)}
                </optgroup>
              </select>
            )}
          </Campo>
        </div>
        {sinal && (
          <label class="marcar">
            <input type="checkbox" checked={manter} onChange={(e) => setManter(e.currentTarget.checked)} />
            <span>Os {moeda(editar!.valor)} já recebidos foram só uma parte <span class="fraco">(sinal): mantém o recebido em {dataCurta(editar!.recebido_em!)} e deixa {moeda((novoValor - (num(editar!.valor) ?? 0)).toFixed(2))} a receber, na mesma receita.</span></span>
          </label>
        )}
        {vivos.length ? (
          <p class="suave pequeno" style={{ margin: 0 }}>Recebimento em partes: registre ou desfaça em “Recebimentos”, abaixo.</p>
        ) : (
          <Segmentado<'sim' | 'nao'>
            rotulo="Situação do recebimento"
            valor={recebida}
            aoMudar={setRecebida}
            opcoes={[{ valor: 'sim', rotulo: 'Recebida' }, { valor: 'nao', rotulo: 'A receber' }]}
          />
        )}
        <div class="grade-campos">
          {recebida === 'sim' && !vivos.length && (
            <Campo rotulo={manterRecebido ? 'Recebido (parte) em' : 'Recebida em'} erro={erros.recebido_em}>
              {(id, d) => <input id={id} type="date" class="entrada" aria-describedby={d} value={recebidoEm} disabled={manterRecebido} onChange={(e) => setRecebidoEm(e.currentTarget.value)} />}
            </Campo>
          )}
          {mostraVencimento && (
            <Campo rotulo="Vencimento do restante" opcional erro={erros.vencimento} ajuda="Quando o que falta deve entrar. A receita aparece a receber nesse período.">
              {(id, d) => <input id={id} type="date" class="entrada" aria-describedby={d} value={vencimento} onChange={(e) => setVencimento(e.currentTarget.value)} />}
            </Campo>
          )}
          <Campo rotulo="Forma de recebimento" opcional erro={erros.forma_recebimento}>
            {(id, d) => (
              <select id={id} class="selecao" aria-describedby={d} value={forma} onChange={(e) => setForma(e.currentTarget.value)}>
                <option value="">—</option>
                {(opcoes.dados?.formas ?? []).map((f) => <option key={f.codigo} value={f.codigo}>{f.nome}</option>)}
              </select>
            )}
          </Campo>
          <Campo rotulo="Origem" opcional class="inteiro" ajuda="De quem ou de onde veio (ex.: empresa do evento)." erro={erros.origem}>
            {(id, d) => <input id={id} class="entrada" maxLength={120} aria-describedby={d} value={origem} onInput={(e) => setOrigem(e.currentTarget.value)} />}
          </Campo>
          <Campo rotulo="Observação" opcional class="inteiro" erro={erros.observacao}>
            {(id, d) => <textarea id={id} class="entrada" rows={2} maxLength={500} aria-describedby={d} value={observacao} onInput={(e) => setObservacao(e.currentTarget.value)} />}
          </Campo>
          {editar && (
            <Campo rotulo="Motivo da correção" class="inteiro" erro={erros.motivo} ajuda="Fica no histórico, com quem corrigiu.">
              {(id, d) => <input id={id} class="entrada" maxLength={300} aria-describedby={d} aria-invalid={!!erros.motivo || undefined} value={motivo} onInput={(e) => setMotivo(e.currentTarget.value)} />}
            </Campo>
          )}
        </div>
      </form>
      {atual && atual.status === 'confirmada' && atual.saldo !== undefined && (
        <Recebimentos receita={atual} formas={opcoes.dados?.formas ?? []} aoMudar={(r) => { setAtual(r); atualizarFinanceiro(); }} />
      )}
    </Gaveta>
  );
}

/** Recebimentos da receita (0055): o recebido, o saldo, o histórico (cancelado fica riscado, com o motivo) e o registro
 * de mais um recebimento — o restante de um evento, por exemplo. Nunca cria outra receita. */
function Recebimentos({ receita, formas, aoMudar }: { receita: OutraReceitaSaida; formas: { codigo: string; nome: string }[]; aoMudar: (r: OutraReceitaSaida) => void }) {
  const saldo = num(receita.saldo ?? '0') ?? 0;
  const [valor, setValor] = useState('');
  const [data, setData] = useState(hojeISO());
  const [forma, setForma] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const { confirmar, elemento } = useConfirmacao();
  const nomeForma = (c: string | null) => formas.find((f) => f.codigo === c)?.nome ?? c ?? '';

  async function registrar() {
    const v = paraDecimal(valor || String(receita.saldo ?? ''));
    if (!v || Number(v) <= 0) return setErro('Informe o valor recebido.');
    if (Number(v) > saldo) return setErro(`O valor passa do que falta receber (${moeda(receita.saldo ?? '0')}).`);
    if (!data) return setErro('Informe a data do recebimento.');
    setErro(null);
    setEnviando(true);
    try {
      const r = await financeiro.registrarRecebimento(receita.id, { versao: receita.versao ?? 1, valor: v, recebido_em: data, forma_recebimento: forma || null });
      setValor('');
      avisar(num(r.saldo ?? '0') ? `Recebimento registrado. Falta ${moeda(r.saldo ?? '0')}.` : 'Recebimento registrado. Receita quitada.', 'ok');
      aoMudar(r);
    } catch (err) {
      setErro(err instanceof ErroApi ? err.message : 'Não foi possível registrar. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  const desfazer = (x: RecebimentoReceita) => confirmar({
    titulo: 'Desfazer este recebimento?',
    texto: `${moeda(x.valor)} de ${dataCurta(x.recebido_em, { ano: true })}. O valor volta para “a receber” e o registro fica no histórico com o motivo.`,
    confirmar: 'Desfazer recebimento', perigo: true,
    motivo: { rotulo: 'Motivo' },
    acao: async (m) => aoMudar(await financeiro.cancelarRecebimento(receita.id, x.id, m)),
    sucesso: 'Recebimento desfeito.',
  });

  return (
    <section class="pilha pilha--p" style={{ marginTop: '16px' }} aria-label="Recebimentos">
      <h3 class="secao-titulo">Recebimentos</h3>
      <p style={{ margin: 0 }}>Recebido {moeda(receita.recebido ?? '0')} de {moeda(receita.valor)} · <strong>falta {moeda(receita.saldo ?? '0')}</strong></p>
      {(receita.recebimentos ?? []).length > 0 && (
        <ul class="pilha pilha--p" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {(receita.recebimentos ?? []).map((x) => (
            <li key={x.id} class="linha" style={{ justifyContent: 'space-between', gap: '8px' }}>
              <span style={x.cancelado_em ? { textDecoration: 'line-through', opacity: 0.6 } : undefined}>
                {dataCurta(x.recebido_em, { ano: true })} · <span class="num">{moeda(x.valor)}</span>{x.forma_recebimento ? ` · ${nomeForma(x.forma_recebimento)}` : ''}
                {x.cancelado_em && <span class="suave pequeno"> (desfeito: {x.cancelado_motivo})</span>}
              </span>
              {!x.cancelado_em && <Botao tamanho="p" variante="fantasma" onClick={() => desfazer(x)}>Desfazer</Botao>}
            </li>
          ))}
        </ul>
      )}
      {saldo > 0 && (
        <div class="grade-campos">
          <Campo rotulo="Valor recebido" ajuda={`Vazio = o que falta (${moeda(receita.saldo ?? '0')}).`}>
            {(id, d) => <EntradaMoeda id={id} descr={d} valor={valor} aoMudar={setValor} invalido={!!erro} />}
          </Campo>
          <Campo rotulo="Recebido em">
            {(id, d) => <input id={id} type="date" class="entrada" aria-describedby={d} value={data} onChange={(e) => setData(e.currentTarget.value)} />}
          </Campo>
          <Campo rotulo="Forma" opcional>
            {(id, d) => (
              <select id={id} class="selecao" aria-describedby={d} value={forma} onChange={(e) => setForma(e.currentTarget.value)}>
                <option value="">—</option>
                {formas.map((f) => <option key={f.codigo} value={f.codigo}>{f.nome}</option>)}
              </select>
            )}
          </Campo>
          <div class="inteiro">
            {erro && <p class="campo__erro" role="alert">{erro}</p>}
            <Botao onClick={registrar} carregando={enviando}>Registrar recebimento</Botao>
          </div>
        </div>
      )}
      {elemento}
    </section>
  );
}
