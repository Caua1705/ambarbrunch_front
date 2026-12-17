// FIN-14 (17/12/2026): corrigir o pagador de UM pagamento pelo painel — o mesmo PUT /pagador de sempre (sem segunda
// estrutura), aberto do detalhe da despesa e da linha de Movimentações. Só o Proprietário (financeiro.configurar)
// corrige um pagador já definido, inclusive a empresa do lote histórico; com motivo, histórico (anterior, novo,
// motivo, quem, quando) e "Desfazer a última troca". Nada além do pagador muda: valor, competência, categoria,
// responsável e comprovantes ficam como estão. Pagamento conciliado no extrato ou mês com apuração conferida/fechada:
// o backend recusa (409 pagador_travado) e a mensagem diz o que fazer.
import { useState } from 'preact/hooks';
import { Check, Undo2 } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { ErroApi } from '../../lib/api/cliente';
import { dataHora } from '../../lib/formato';
import { Dialogo } from '../../ui/camadas';
import { Botao, Campo, Aviso } from '../../ui/base';
import type { PagadorPagamento } from '../../lib/tipos/financeiro';
import { useContasPagadoras, rotuloConta, atualizarFinanceiro, avisar, PARTE, LADOS } from './comum';

/** Lado da conta que corresponde à empresa do histórico (ambarxroll = conta conjunta). */
const LADO_DA_EMPRESA: Record<string, string> = { ambar: 'ambar', roll: 'roll', ambarxroll: 'conjunta' };

/** "Cauã · ÂMBAR", "Roll (histórico, conta não identificada)" ou "Não identificado". */
export function rotuloPagador(x: PagadorPagamento | null | undefined): string {
  if (!x) return 'Não identificado';
  if (x.conta) return rotuloConta(x.conta);
  if (x.empresa_historica) return `${PARTE[LADO_DA_EMPRESA[x.empresa_historica]] ?? x.empresa_historica_nome} (histórico, conta não identificada)`;
  return 'Não identificado';
}

function mensagem(e: unknown): string {
  const x = e instanceof ErroApi ? e : null;
  if (x?.codigo === 'conflito_versao') return 'O pagador mudou desde que você abriu. Feche e abra de novo.';
  if (x?.codigo === 'motivo_obrigatorio') return 'Diga o motivo da correção.';
  return x?.message ?? 'Não foi possível salvar.';
}

export function CorrigirPagador({ pagamentoId, titulo, aoFechar }: { pagamentoId: string; titulo?: string; aoFechar: () => void }) {
  const info = useConsulta(`financeiro/pagador:${pagamentoId}`, () => financeiro.pagador(pagamentoId));
  const trocas = useConsulta(`financeiro/pagador-historico:${pagamentoId}`, () => financeiro.historicoPagador(pagamentoId));
  const contas = useContasPagadoras();
  const [conta, setConta] = useState('');
  const [motivo, setMotivo] = useState('');
  const [desfazendo, setDesfazendo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const x = info.dados;
  const correcao = !!(x?.conta || x?.empresa_historica);
  const ladoHistorico = x?.empresa_historica ? LADO_DA_EMPRESA[x.empresa_historica] : null;
  // A empresa do histórico vem primeiro (as contas dela), depois as outras — nunca escolhida sozinha.
  const lados = ladoHistorico ? [ladoHistorico, ...LADOS.filter((l) => l !== ladoHistorico)] : [...LADOS];

  async function salvar() {
    if (!x) return;
    if (!desfazendo && !conta) { setErro('Escolha a conta que pagou.'); return; }
    if ((correcao || desfazendo) && motivo.trim().length < 3) { setErro('Diga o motivo da correção.'); return; }
    setSalvando(true);
    setErro(null);
    try {
      if (desfazendo) await financeiro.reverterPagador(pagamentoId, x.versao ?? 0, motivo.trim());
      else await financeiro.definirPagador(pagamentoId, conta, x.versao, motivo.trim() || null);
      atualizarFinanceiro();
      avisar(desfazendo ? 'Troca desfeita.' : 'Pagador corrigido.', 'ok');
      aoFechar();
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialogo
      aberto
      aoFechar={aoFechar}
      titulo={titulo ? `Pagador — ${titulo}` : 'Corrigir o pagador'}
      acoes={
        <>
          <Botao onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao variante="primario" carregando={salvando} icone={desfazendo ? <Undo2 aria-hidden="true" /> : <Check aria-hidden="true" />} onClick={salvar} disabled={!x}>
            {desfazendo ? 'Desfazer a troca' : 'Salvar'}
          </Botao>
        </>
      }
    >
      {!x ? <p class="fraco">Carregando…</p> : (
        <div class="pilha">
          <p class="campo__valor" style={{ margin: 0 }}>
            Hoje: <strong>{rotuloPagador(x)}</strong>{x.metodo === 'automatico' ? ' (lido do comprovante)' : ''}
          </p>
          {!desfazendo && (
            <Campo rotulo="Conta que pagou" ajuda={ladoHistorico ? 'O histórico só diz a empresa: escolha a conta se souber qual foi. Nada muda sozinho.' : undefined}>
              {(id, d) => (
                <select id={id} class="selecao" aria-describedby={d} value={conta} onChange={(e) => setConta(e.currentTarget.value)}>
                  <option value="">Escolha a conta</option>
                  {lados.map((l) => {
                    const doLado = (contas.dados?.itens ?? []).filter((c) => c.parte === l && c.id !== x.conta?.id);
                    return doLado.length
                      ? <optgroup key={l} label={`${PARTE[l]}${l === ladoHistorico ? ' — empresa do histórico' : ''}`}>{doLado.map((c) => <option key={c.id} value={c.id}>{rotuloConta(c)}{c.conta ? ` ${c.conta}` : ''}</option>)}</optgroup>
                      : null;
                  })}
                </select>
              )}
            </Campo>
          )}
          {(correcao || desfazendo) && (
            <Campo rotulo="Motivo" ajuda="Fica no histórico do pagamento, com o seu nome e a data.">
              {(id, d) => <textarea id={id} class="entrada" rows={2} maxLength={500} aria-describedby={d} value={motivo} onInput={(e) => setMotivo(e.currentTarget.value)} />}
            </Campo>
          )}
          {x.ultima_troca && (
            <label class="bloco-linha">
              <input type="checkbox" checked={desfazendo} onChange={(e) => { setDesfazendo(e.currentTarget.checked); setErro(null); }} />
              {' '}Desfazer a última troca ({x.ultima_troca.antes} → {x.ultima_troca.depois})
            </label>
          )}
          <p class="fraco" style={{ margin: 0 }}>Muda só o pagador. Valor, data, competência, categoria, responsável e comprovantes ficam como estão.</p>
          {erro && <Aviso tom="perigo">{erro}</Aviso>}
          {(trocas.dados?.itens.length ?? 0) > 0 && (
            <details>
              <summary>Histórico de trocas ({trocas.dados!.itens.length})</summary>
              <ul class="lista-simples">
                {trocas.dados!.itens.map((t) => (
                  <li key={t.id}>
                    <span class="fraco">{dataHora(t.quando)}{t.por ? ` · ${t.por}` : ''}</span>
                    <br />
                    {t.acao === 'pagador_revertido' ? 'Desfeita: ' : ''}{t.antes} → <strong>{t.depois}</strong>
                    {t.motivo ? <> — <em>{t.motivo}</em></> : null}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </Dialogo>
  );
}
