// Salário e passagem na ficha do funcionário (Missão 2, 17/12/2026), sobre as rotas da 0066/0072:
// - Salário (só o Proprietário): valor e tipo a partir de uma data. Mudança = nova vigência; nada é sobrescrito, cancelar só
//   marca. O cadastro é a única fonte (23/12): folha e passagens em aberto acompanham; paga ou ajustada à mão não muda.
// - Passagem (gerência): tarifa do dia, de domingo e, se quiser, um valor por dia da semana; dias previstos; folga fixa no
//   último domingo do mês. Vale a partir de uma data. A conferência com o ponto e o fechamento ficam na aba Fechamento.
import { useState } from 'preact/hooks';
import { Plus, Trash2 } from 'lucide-preact';
import { equipe } from '../../lib/api/equipe';
import { ErroApi } from '../../lib/api/cliente';
import { invalidar, useConsulta } from '../../lib/consulta';
import { dataCurta, hojeISO, moeda } from '../../lib/formato';
import type { RegraPassagem, Remuneracao } from '../../lib/tipos/equipe';
import { Aviso, Botao, Campo, Etiqueta } from '../../ui/base';
import { avisar, Dialogo, useConfirmacao } from '../../ui/camadas';
import { Dados, Vazio } from '../../ui/estados';

const DIAS = [
  { n: 1, curto: 'seg' }, { n: 2, curto: 'ter' }, { n: 3, curto: 'qua' }, { n: 4, curto: 'qui' },
  { n: 5, curto: 'sex' }, { n: 6, curto: 'sáb' }, { n: 7, curto: 'dom' },
];
const TIPO: Record<Remuneracao['tipo'], string> = { mensal: 'por mês', diaria: 'por dia', hora: 'por hora' };

/** "10,80" ou "10.80" → "10.80"; vazio → null. */
function valorDecimal(texto: string): string | null {
  const limpo = texto.trim().replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (!limpo) return null;
  return /^\d+(\.\d{1,2})?$/.test(limpo) ? limpo : 'invalido';
}

/** A vigente hoje é a de maior "vale a partir de" até hoje, sem cancelamento. */
function vigente<T extends { vigente_de: string; cancelado_em: string | null }>(itens: T[], hoje: string): T | undefined {
  return itens.filter((i) => !i.cancelado_em && i.vigente_de <= hoje).sort((a, b) => b.vigente_de.localeCompare(a.vigente_de))[0];
}

function Situacao({ item, atual, hoje }: { item: { id: string; vigente_de: string; cancelado_em: string | null }; atual?: { id: string }; hoje: string }) {
  if (item.cancelado_em) return <Etiqueta tom="apagado">Cancelada</Etiqueta>;
  if (atual?.id === item.id) return <Etiqueta tom="ok">Vigente</Etiqueta>;
  if (item.vigente_de > hoje) return <Etiqueta tom="info">Programada</Etiqueta>;
  return <Etiqueta>Anterior</Etiqueta>;
}

// --- salário ------------------------------------------------------------------------------------------------------------

export function SalarioFuncionario({ funcionarioId }: { funcionarioId: string }) {
  const lista = useConsulta(`equipe:remuneracoes/${funcionarioId}`, () => equipe.remuneracoes(funcionarioId));
  const [novo, setNovo] = useState(false);
  const { confirmar, elemento } = useConfirmacao();
  const hoje = hojeISO();
  const cancelar = (r: Remuneracao) => confirmar({
    titulo: 'Cancelar esta vigência?',
    texto: `${moeda(r.valor)} ${TIPO[r.tipo]} a partir de ${dataCurta(r.vigente_de, { ano: true })}. O registro fica no histórico como cancelado.`,
    confirmar: 'Cancelar vigência',
    perigo: true,
    sucesso: 'Vigência cancelada.',
    acao: async () => { await equipe.cancelarRemuneracao(r.id); invalidar(`equipe:remuneracoes/${funcionarioId}`); invalidar('financeiro'); },
  });
  return (
    <div class="pilha pilha--p">
      <Dados consulta={lista} compacto>
        {(d) => {
          const atual = vigente(d.itens, hoje);
          return d.itens.length ? (
            <ul class="lista" aria-label="Histórico salarial">
              {d.itens.map((r) => (
                <li key={r.id} class="lista__item">
                  <span class="pilha pilha--p">
                    <span><strong class="num">{moeda(r.valor)}</strong> <span class="fraco">{TIPO[r.tipo]} · a partir de {dataCurta(r.vigente_de, { ano: true })}</span></span>
                    {r.observacao && <span class="fraco">{r.observacao}</span>}
                  </span>
                  <span class="linha">
                    <Situacao item={r} atual={atual} hoje={hoje} />
                    {!r.cancelado_em && <Botao tamanho="p" variante="fantasma" so_icone aria-label="Cancelar vigência" icone={<Trash2 aria-hidden="true" />} onClick={() => cancelar(r)} />}
                  </span>
                </li>
              ))}
            </ul>
          ) : <Vazio compacto titulo="Sem salário cadastrado">Cadastre o valor combinado e desde quando vale.</Vazio>;
        }}
      </Dados>
      <div class="linha">
        <Botao tamanho="p" icone={<Plus aria-hidden="true" />} onClick={() => setNovo(true)}>Novo salário ou reajuste</Botao>
      </div>
      <p class="fraco">O salário mensal vai sozinho para a conta da folha, a partir da vigência. Folha já paga ou ajustada à mão não muda.</p>
      {novo && <NovoSalario funcionarioId={funcionarioId} aoFechar={() => setNovo(false)} />}
      {elemento}
    </div>
  );
}

function NovoSalario({ funcionarioId, aoFechar }: { funcionarioId: string; aoFechar: () => void }) {
  const [vigente_de, setVigencia] = useState(hojeISO().slice(0, 8) + '01');
  const [tipo, setTipo] = useState<Remuneracao['tipo']>('mensal');
  const [valor, setValor] = useState('');
  const [observacao, setObs] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const v = valorDecimal(valor);
  const salvar = async () => {
    if (!v || v === 'invalido' || Number(v) <= 0) return setErro('Informe o valor (ex.: 1.650,00).');
    setEnviando(true);
    setErro(null);
    try {
      await equipe.registrarRemuneracao(funcionarioId, { vigente_de, tipo, valor: v, observacao: observacao.trim() || null });
      invalidar(`equipe:remuneracoes/${funcionarioId}`);
      invalidar('financeiro');
      avisar('Salário registrado.', 'ok');
      aoFechar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar.');
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Dialogo aberto aoFechar={() => !enviando && aoFechar()} titulo="Novo salário ou reajuste"
      acoes={<><Botao onClick={aoFechar} disabled={enviando}>Voltar</Botao><Botao variante="primario" onClick={salvar} carregando={enviando}>Salvar</Botao></>}>
      <div class="form-grade">
        <Campo rotulo="Valor (R$)">{(id) => <input id={id} class="entrada num" inputMode="decimal" value={valor} onInput={(e) => setValor(e.currentTarget.value)} data-autofoco />}</Campo>
        <Campo rotulo="Tipo">
          {(id) => (
            <select id={id} class="selecao" value={tipo} onChange={(e) => setTipo(e.currentTarget.value as Remuneracao['tipo'])}>
              <option value="mensal">Mensal</option><option value="diaria">Diária</option><option value="hora">Por hora</option>
            </select>
          )}
        </Campo>
        <Campo rotulo="Vale a partir de">{(id) => <input id={id} class="entrada" type="date" value={vigente_de} onInput={(e) => setVigencia(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Observação" opcional>{(id) => <input id={id} class="entrada" maxLength={300} value={observacao} onInput={(e) => setObs(e.currentTarget.value)} />}</Campo>
      </div>
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
    </Dialogo>
  );
}

// --- passagem -----------------------------------------------------------------------------------------------------------

function textoRegra(r: RegraPassagem): string {
  const dias = DIAS.filter((d) => r.dias_semana.includes(d.n)).map((d) => {
    const proprio = r.tarifas_dia?.[String(d.n)];
    return proprio ? `${d.curto} ${moeda(proprio)}` : d.curto;
  });
  const partes = [`${moeda(r.tarifa_dia)} por dia`, dias.join(', ')];
  if (r.tarifa_domingo && !r.tarifas_dia?.['7']) partes.push(`domingo ${moeda(r.tarifa_domingo)}`);
  if (r.folga_ultimo_domingo) partes.push('folga no último domingo do mês');
  return partes.join(' · ');
}

export function PassagemFuncionario({ funcionarioId, podeEditar }: { funcionarioId: string; podeEditar: boolean }) {
  const lista = useConsulta(`equipe:passagens/${funcionarioId}`, () => equipe.regrasPassagem(funcionarioId));
  const [novo, setNovo] = useState(false);
  const { confirmar, elemento } = useConfirmacao();
  const hoje = hojeISO();
  const cancelar = (r: RegraPassagem) => confirmar({
    titulo: 'Cancelar esta regra de passagem?',
    texto: `${textoRegra(r)}, a partir de ${dataCurta(r.vigente_de, { ano: true })}. Fica no histórico como cancelada.`,
    confirmar: 'Cancelar regra',
    perigo: true,
    sucesso: 'Regra cancelada.',
    acao: async () => { await equipe.cancelarRegraPassagem(r.id); invalidar(`equipe:passagens/${funcionarioId}`); invalidar('equipe:fechamento'); invalidar('financeiro'); },
  });
  return (
    <div class="pilha pilha--p">
      <Dados consulta={lista} compacto>
        {(d) => {
          const atual = vigente(d.itens, hoje);
          return d.itens.length ? (
            <ul class="lista" aria-label="Regras de passagem">
              {d.itens.map((r) => (
                <li key={r.id} class="lista__item">
                  <span class="pilha pilha--p">
                    <span>{textoRegra(r)}</span>
                    <span class="fraco">a partir de {dataCurta(r.vigente_de, { ano: true })}{r.observacao ? ` · ${r.observacao}` : ''}</span>
                  </span>
                  <span class="linha">
                    <Situacao item={r} atual={atual} hoje={hoje} />
                    {podeEditar && !r.cancelado_em && <Botao tamanho="p" variante="fantasma" so_icone aria-label="Cancelar regra" icone={<Trash2 aria-hidden="true" />} onClick={() => cancelar(r)} />}
                  </span>
                </li>
              ))}
            </ul>
          ) : <Vazio compacto titulo="Sem regra de passagem">Sem regra, a pessoa não entra na conferência nem no fechamento das passagens.</Vazio>;
        }}
      </Dados>
      {podeEditar && <div class="linha"><Botao tamanho="p" icone={<Plus aria-hidden="true" />} onClick={() => setNovo(true)}>Nova regra de passagem</Botao></div>}
      {novo && <NovaRegra funcionarioId={funcionarioId} aoFechar={() => setNovo(false)} />}
      {elemento}
    </div>
  );
}

function NovaRegra({ funcionarioId, aoFechar }: { funcionarioId: string; aoFechar: () => void }) {
  const [vigente_de, setVigencia] = useState(hojeISO());
  const [tarifa, setTarifa] = useState('');
  const [domingo, setDomingo] = useState('');
  const [dias, setDias] = useState<number[]>([2, 3, 4, 5, 6, 7]);
  const [porDia, setPorDia] = useState<Record<string, string>>({});
  const [variaPorDia, setVaria] = useState(false);
  const [folga, setFolga] = useState(false);
  const [observacao, setObs] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const alternar = (n: number) => setDias(dias.includes(n) ? dias.filter((d) => d !== n) : [...dias, n].sort());
  const salvar = async () => {
    const t = valorDecimal(tarifa);
    const dom = valorDecimal(domingo);
    if (!t || t === 'invalido') return setErro('Informe o valor do dia (ex.: 10,80).');
    if (dom === 'invalido') return setErro('Valor de domingo inválido.');
    if (!dias.length) return setErro('Marque os dias em que a pessoa vem.');
    const tarifas: Record<string, string> = {};
    if (variaPorDia) {
      for (const [k, txt] of Object.entries(porDia)) {
        const v = valorDecimal(txt);
        if (v === 'invalido') return setErro('Algum valor por dia está inválido.');
        if (v && dias.includes(Number(k))) tarifas[k] = v;
      }
    }
    setEnviando(true);
    setErro(null);
    try {
      await equipe.registrarRegraPassagem(funcionarioId, {
        vigente_de, tarifa_dia: t, tarifa_domingo: dom, dias_semana: dias,
        folga_ultimo_domingo: folga && dias.includes(7), tarifas_dia: Object.keys(tarifas).length ? tarifas : null,
        observacao: observacao.trim() || null,
      });
      invalidar(`equipe:passagens/${funcionarioId}`);
      invalidar('equipe:fechamento'); invalidar('financeiro');
      avisar('Regra de passagem salva.', 'ok');
      aoFechar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar.');
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Dialogo aberto aoFechar={() => !enviando && aoFechar()} titulo="Nova regra de passagem"
      acoes={<><Botao onClick={aoFechar} disabled={enviando}>Voltar</Botao><Botao variante="primario" onClick={salvar} carregando={enviando}>Salvar</Botao></>}>
      <div class="form-grade">
        <Campo rotulo="Valor por dia (R$)">{(id) => <input id={id} class="entrada num" inputMode="decimal" value={tarifa} onInput={(e) => setTarifa(e.currentTarget.value)} data-autofoco />}</Campo>
        <Campo rotulo="Domingo (R$)" opcional ajuda="Vazio = o valor do dia">{(id, d) => <input id={id} class="entrada num" inputMode="decimal" aria-describedby={d} value={domingo} onInput={(e) => setDomingo(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Vale a partir de">{(id) => <input id={id} class="entrada" type="date" value={vigente_de} onInput={(e) => setVigencia(e.currentTarget.value)} />}</Campo>
      </div>
      <fieldset class="pilha pilha--p">
        <legend>Dias em que vem</legend>
        <div class="linha" role="group" aria-label="Dias da semana">
          {DIAS.map((d) => (
            <label key={d.n} class="marcar"><input type="checkbox" checked={dias.includes(d.n)} onChange={() => alternar(d.n)} /> <span>{d.curto}</span></label>
          ))}
        </div>
      </fieldset>
      <label class="marcar"><input type="checkbox" checked={variaPorDia} onChange={(e) => setVaria(e.currentTarget.checked)} /> <span>Algum dia tem valor diferente</span></label>
      {variaPorDia && (
        <div class="form-grade">
          {DIAS.filter((d) => dias.includes(d.n)).map((d) => (
            <Campo key={d.n} rotulo={`${d.curto} (R$)`} opcional>
              {(id) => <input id={id} class="entrada num" inputMode="decimal" value={porDia[String(d.n)] ?? ''} onInput={(e) => setPorDia({ ...porDia, [String(d.n)]: e.currentTarget.value })} />}
            </Campo>
          ))}
        </div>
      )}
      {dias.includes(7) && (
        <label class="marcar"><input type="checkbox" checked={folga} onChange={(e) => setFolga(e.currentTarget.checked)} /> <span>Folga fixa no último domingo do mês (sem passagem nesse dia)</span></label>
      )}
      <Campo rotulo="Observação" opcional>{(id) => <input id={id} class="entrada" maxLength={300} value={observacao} onInput={(e) => setObs(e.currentTarget.value)} />}</Campo>
      <p class="fraco">A regra nova vale a partir da data; semanas anteriores continuam na regra antiga.</p>
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
    </Dialogo>
  );
}
