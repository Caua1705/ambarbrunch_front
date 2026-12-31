// Estoque no tablet (22/12/2026): três registros da rotina, cada um numa tela só — Produção (o que foi feito, quanto rendeu
// e o que foi usado de verdade), Perda e Contagem. A conta é do tablet: quem fez é escolhido na lista da equipe. Sem custo e
// sem o saldo do sistema (a contagem é cega, para ninguém copiar o número); desfazer é da gerência, no painel.
// A produção vem com os ingredientes da receita (ou da última vez) × quantas receitas; quanto rendeu é informado à parte e
// nunca muda o que foi usado (0098). Cada envio tem uma chave: tocar duas vezes ou reenviar depois de uma queda de internet não grava em dobro.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ChefHat, ClipboardList, Plus, Search, Trash2, X } from 'lucide-preact';
import { useConsulta, invalidar } from '../../lib/consulta';
import { ErroApi, novaChave } from '../../lib/api/cliente';
import { estoqueTablet } from '../../lib/api/estoque';
import type { EstoqueOperacao, UnidadeBase } from '../../lib/tipos/estoque';
import { Aviso, Botao, Campo, Segmentado } from '../../ui/base';
import { avisar, useConfirmacao } from '../../ui/camadas';
import { Dados, Vazio } from '../../ui/estados';
import { numeroEm, paraBase, unidadeExibicao, unidadesDaBase } from '../estoque/comum';

type Aba = 'producao' | 'perda' | 'contagem';
type Item = EstoqueOperacao['insumos'][number];
const ABAS: { id: Aba; rotulo: string; Icone: typeof ChefHat }[] = [
  { id: 'producao', rotulo: 'Produção', Icone: ChefHat },
  { id: 'perda', rotulo: 'Perda', Icone: Trash2 },
  { id: 'contagem', rotulo: 'Contagem', Icone: ClipboardList },
];
const MOTIVOS = [['vencido', 'Venceu'], ['quebra', 'Quebrou ou estragou'], ['preparo', 'Sobra de preparo'], ['desperdicio', 'Preparado e jogado fora'], ['alimentacao_equipe', 'Comida da equipe'], ['uso_interno', 'Degustação ou teste'], ['outro', 'Outro']] as const;
const RASCUNHO = 'op-contagem-rascunho';
const horaFmt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', hour: '2-digit', minute: '2-digit' });
const quandoFmt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const comUnidade = (v: string | number, base: UnidadeBase) => {
  const u = unidadeExibicao(base, v);
  return `${numeroEm(v, u.fator)} ${u.rotulo}`;
};
/** O envio anterior chegou, mas a resposta se perdeu, e os números mudaram depois: já está registrado, não repete. */
const jaRegistrado = (e: unknown) => e instanceof ErroApi && e.codigo === 'chave_reutilizada';
const mensagem = (e: unknown) => (e instanceof ErroApi ? e.message : 'Não foi possível registrar. Tente de novo.');

export function EstoqueTablet() {
  const [aba, setAba] = useState<Aba>('producao');
  const [quem, setQuem] = useState('');
  const consulta = useConsulta('estoque/operacao', () => estoqueTablet.tela());
  const concluir = (texto: string) => {
    avisar(texto, 'ok');
    invalidar('estoque/operacao');
  };
  return (
    <section class="op-ponto op-estoque" aria-label="Estoque">
      <div class="op-ponto__abas" role="tablist" aria-label="Estoque">
        {ABAS.map(({ id, rotulo, Icone }) => (
          <button key={id} type="button" role="tab" id={`aba-${id}`} class="op-ponto__aba" aria-selected={aba === id} aria-controls="painel-estoque" onClick={() => setAba(id)}>
            <Icone aria-hidden="true" /> {rotulo}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="painel-estoque" aria-labelledby={`aba-${aba}`} class="op-ponto__painel">
        <Dados consulta={consulta} recurso="O estoque">
          {(d) => (
            <div class="op-estoque__corpo">
              <Campo rotulo="Quem está registrando">
                {(id) => (
                  <select id={id} class="selecao" value={quem} onChange={(e) => setQuem(e.currentTarget.value)}>
                    <option value="">Escolha o nome</option>
                    {d.equipe.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                )}
              </Campo>
              {aba === 'producao' && <Producao d={d} quem={quem} aoConcluir={concluir} />}
              {aba === 'perda' && <Perda d={d} quem={quem} aoConcluir={concluir} />}
              {aba === 'contagem' && <Contagem d={d} quem={quem} aoConcluir={concluir} />}
              <Hoje d={d} />
            </div>
          )}
        </Dados>
      </div>
    </section>
  );
}

/** Quantidade com a unidade ao lado (g/kg, ml/L; "un" fixo). */
function Quantidade({ rotulo, base, valor, fator, aoMudar }: { rotulo: string; base: UnidadeBase; valor: string; fator: 1 | 1000; aoMudar: (valor: string, fator: 1 | 1000) => void }) {
  const opcoes = unidadesDaBase(base);
  return (
    <span class="op-qtd">
      <input class="entrada num" inputMode="decimal" aria-label={rotulo} value={valor} onInput={(e) => aoMudar(e.currentTarget.value, fator)} />
      {opcoes.length === 1 ? <span class="op-qtd__un">un</span> : (
        <select class="selecao" aria-label={`Unidade de ${rotulo}`} value={String(fator)} onChange={(e) => aoMudar(valor, Number(e.currentTarget.value) as 1 | 1000)}>
          {opcoes.map((o) => <option key={o.valor} value={String(o.fator)}>{o.valor}</option>)}
        </select>
      )}
    </span>
  );
}

function EscolherInsumo({ rotulo, itens, valor, aoMudar }: { rotulo: string; itens: Item[]; valor: string; aoMudar: (id: string) => void }) {
  return (
    <select class="selecao" aria-label={rotulo} value={valor} onChange={(e) => aoMudar(e.currentTarget.value)}>
      <option value="">Escolha</option>
      {itens.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
    </select>
  );
}

interface LinhaUso { insumo_id: string; valor: string; fator: 1 | 1000; /** Quanto vai em 1 receita (base); null = a pessoa mexeu ou acrescentou. */ porReceita: number | null; nova?: boolean }
const VEZES = ['0.5', '1', '2', '3'];
const vezesTexto = (v: string) => (v === '0.5' ? '½×' : `${v}×`);
const semMilhar = (n: number) => numeroEm(Math.round(n * 100) / 100, 1).replace(/\./g, '');

/** Escolher, tocar em quantas receitas, dizer quanto rendeu. O rendimento nunca muda o que foi usado: render menos é
 *  divergência (fica registrada), não ingrediente a menos. */
function Producao({ d, quem, aoConcluir }: { d: EstoqueOperacao; quem: string; aoConcluir: (t: string) => void }) {
  const preparos = d.insumos.filter((i) => i.tipo === 'preparo' && i.controle_preparo === 'lote');
  const porId = useMemo(() => new Map(d.insumos.map((i) => [i.id, i])), [d.insumos]);
  const [preparo, setPreparo] = useState('');
  const [vezes, setVezes] = useState('1');
  const [outra, setOutra] = useState(false);
  const [rendeu, setRendeu] = useState<{ valor: string; fator: 1 | 1000 }>({ valor: '', fator: 1 });
  const [usos, setUsos] = useState<LinhaUso[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const chave = useRef(novaChave());
  const { confirmar, elemento } = useConfirmacao();
  const alvo = porId.get(preparo);
  const receita = d.receitas[preparo];
  const n = Number(vezes.replace(',', '.'));
  const multiplicador = n > 0 && n <= 100 ? n : null;
  const esperado = receita?.origem === 'receita' && receita.rendimento !== null && multiplicador ? Number(receita.rendimento) * multiplicador : null;

  // Sem previsão, a média dos lotes já feitos serve só de referência.
  const costuma = receita?.origem === 'receita' && !esperado && receita.rendimento_real && multiplicador ? Number(receita.rendimento_real.media) * multiplicador : null;

  const escolher = (id: string) => {
    const r = d.receitas[id];
    setPreparo(id);
    setVezes('1');
    setOutra(false);
    setRendeu({ valor: '', fator: 1 });
    setUsos(!id ? [] : r ? r.itens.map((x) => ({ insumo_id: x.insumo_id, valor: semMilhar(Number(x.quantidade)), fator: 1, porReceita: Number(x.quantidade) })) : [{ insumo_id: '', valor: '', fator: 1, porReceita: null, nova: true }]);
    setErro(null);
    chave.current = novaChave();
  };
  const mudarVezes = (v: string) => {
    setVezes(v);
    const k = Number(v.replace(',', '.'));
    // O que a pessoa corrigiu à mão fica como ela deixou.
    if (k > 0 && k <= 100) setUsos(usos.map((u) => (u.porReceita === null ? u : { ...u, valor: semMilhar(u.porReceita * k), fator: 1 })));
  };
  const mudar = (k: number, p: Partial<LinhaUso>) => setUsos(usos.map((u, i) => (i === k ? { ...u, ...p, porReceita: null } : u)));

  async function enviar(ciente = false): Promise<void> {
    const rende = paraBase(rendeu.valor, rendeu.fator);
    const usados = usos.filter((u) => u.insumo_id || u.valor.trim());
    const ingredientes = usados.map((u) => ({ insumo_id: u.insumo_id, quantidade: paraBase(u.valor, u.fator) }));
    if (!quem) return setErro('Escolha quem está registrando.');
    if (!alvo) return setErro('Escolha o que foi produzido.');
    if (receita && !multiplicador) return setErro('Informe quantas receitas foram feitas.');
    if (!rende || !(Number(rende) > 0)) return setErro('Informe quanto rendeu.');
    if (!ingredientes.length || ingredientes.some((i) => !i.insumo_id || !i.quantidade || !(Number(i.quantidade) > 0))) return setErro('Informe cada ingrediente usado e a quantidade.');
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      await estoqueTablet.produzir({
        preparo_id: preparo, ...(receita?.origem === 'receita' ? { receitas: String(multiplicador) } : {}), rendeu: rende,
        ingredientes: ingredientes as { insumo_id: string; quantidade: string }[], responsavel: quem, ...(ciente ? { ciente_repetida: true } : {}),
      }, chave.current);
      aoConcluir(`${alvo.nome}: produção registrada.`);
      escolher('');
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'producao_repetida') {
        confirmar({ titulo: 'É outra produção?', texto: 'Uma produção igual acabou de ser registrada. Confirme só se foi feita mais uma.', confirmar: 'Sim, foi mais uma', acao: async () => enviar(true) });
      } else {
        if (jaRegistrado(e)) invalidar('estoque/operacao');
        setErro(mensagem(e));
      }
    } finally {
      setEnviando(false);
    }
  }

  if (!preparos.length) return <Vazio titulo="Nenhuma produção cadastrada">A gerência cadastra em Estoque → Fichas técnicas → Produções.</Vazio>;
  return (
    <form class="op-estoque__form" onSubmit={(e) => { e.preventDefault(); void enviar(); }} noValidate>
      <Campo rotulo="O que foi produzido">{() => <EscolherInsumo rotulo="O que foi produzido" itens={preparos} valor={preparo} aoMudar={escolher} />}</Campo>
      {alvo && (
        <div class="op-estoque__par">
          {receita && (
            <Campo rotulo={receita.origem === 'receita' ? 'Quantas receitas' : 'Quantas vezes a última produção'}>
              {() => (
                <div class="op-vezes">
                  <Segmentado rotulo="Quantas receitas" valor={outra ? 'outra' : vezes} aoMudar={(v) => { setOutra(v === 'outra'); if (v !== 'outra') mudarVezes(v); }} opcoes={[...VEZES.map((v) => ({ valor: v, rotulo: vezesTexto(v) })), { valor: 'outra', rotulo: 'Outra' }]} />
                  {outra && <input class="entrada num" inputMode="decimal" aria-label="Número de receitas" value={vezes.replace('.', ',')} onInput={(e) => mudarVezes(e.currentTarget.value)} />}
                </div>
              )}
            </Campo>
          )}
          <Campo rotulo="Quanto rendeu de verdade" ajuda={esperado ? `Esperado: ${comUnidade(esperado, alvo.unidade_base)}` : costuma ? `Costuma render ${comUnidade(costuma, alvo.unidade_base)}` : undefined}>{() => <Quantidade rotulo="Quanto rendeu" base={alvo.unidade_base} valor={rendeu.valor} fator={rendeu.fator} aoMudar={(valor, fator) => setRendeu({ valor, fator })} />}</Campo>
        </div>
      )}
      {alvo && (
        <fieldset class="op-estoque__usos">
          <legend>O que foi usado</legend>
          {receita && <p class="fraco">Corrija só o que foi diferente. Se rendeu menos, não diminua aqui.</p>}
          {usos.map((u, k) => {
            const i = porId.get(u.insumo_id);
            return (
              <div class="op-estoque__uso" key={k}>
                {u.nova || !i ? <EscolherInsumo rotulo={`Ingrediente ${k + 1}`} itens={d.insumos.filter((x) => x.id !== preparo)} valor={u.insumo_id} aoMudar={(id) => mudar(k, { insumo_id: id, fator: 1 })} /> : <span class="op-estoque__nome">{i.nome}</span>}
                <Quantidade rotulo={`Quantidade de ${i?.nome ?? `ingrediente ${k + 1}`}`} base={i?.unidade_base ?? 'un'} valor={u.valor} fator={u.fator} aoMudar={(valor, fator) => mudar(k, { valor, fator })} />
                <Botao so_icone variante="fantasma" aria-label={`Tirar ${i?.nome ?? 'ingrediente'}`} icone={<X aria-hidden="true" />} onClick={() => setUsos(usos.filter((_, x) => x !== k))} />
              </div>
            );
          })}
          <Botao variante="fantasma" icone={<Plus aria-hidden="true" />} onClick={() => setUsos([...usos, { insumo_id: '', valor: '', fator: 1, porReceita: null, nova: true }])}>Outro ingrediente</Botao>
        </fieldset>
      )}
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
      {alvo && <Botao type="submit" variante="primario" bloco carregando={enviando}>Registrar produção</Botao>}
      {elemento}
    </form>
  );
}

function Perda({ d, quem, aoConcluir }: { d: EstoqueOperacao; quem: string; aoConcluir: (t: string) => void }) {
  const [insumo, setInsumo] = useState('');
  const [q, setQ] = useState<{ valor: string; fator: 1 | 1000 }>({ valor: '', fator: 1 });
  const [motivo, setMotivo] = useState('');
  const [obs, setObs] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const chave = useRef(novaChave());
  const alvo = d.insumos.find((i) => i.id === insumo);
  async function enviar(e: Event) {
    e.preventDefault();
    const quantidade = paraBase(q.valor, q.fator);
    if (!quem) return setErro('Escolha quem está registrando.');
    if (!alvo) return setErro('Escolha o item.');
    if (!quantidade || !(Number(quantidade) > 0)) return setErro('Informe a quantidade.');
    if (!motivo) return setErro('Escolha o motivo.');
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      await estoqueTablet.perder({ insumo_id: insumo, quantidade, motivo, responsavel: quem, ...(obs.trim() ? { observacao: obs.trim() } : {}) }, chave.current);
      aoConcluir(`${alvo.nome}: perda registrada.`);
      setInsumo(''); setQ({ valor: '', fator: 1 }); setMotivo(''); setObs('');
      chave.current = novaChave();
    } catch (x) {
      if (jaRegistrado(x)) invalidar('estoque/operacao');
      setErro(mensagem(x));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <form class="op-estoque__form" onSubmit={enviar} noValidate>
      <div class="op-estoque__par">
        <Campo rotulo="O que se perdeu">{() => <EscolherInsumo rotulo="O que se perdeu" itens={d.insumos} valor={insumo} aoMudar={(id) => { setInsumo(id); setQ({ valor: '', fator: 1 }); chave.current = novaChave(); }} />}</Campo>
        {alvo && <Campo rotulo="Quanto">{() => <Quantidade rotulo="Quanto se perdeu" base={alvo.unidade_base} valor={q.valor} fator={q.fator} aoMudar={(valor, fator) => setQ({ valor, fator })} />}</Campo>}
      </div>
      <div class="op-estoque__par">
        <Campo rotulo="Motivo">
          {(id) => (
            <select id={id} class="selecao" value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)}>
              <option value="">Escolha</option>
              {MOTIVOS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
            </select>
          )}
        </Campo>
        <Campo rotulo="Observação" opcional>{(id) => <input id={id} class="entrada" maxLength={120} value={obs} onInput={(e) => setObs(e.currentTarget.value)} />}</Campo>
      </div>
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
      <Botao type="submit" variante="primario" bloco carregando={enviando}>Registrar perda</Botao>
    </form>
  );
}

/** `em`: quando foi digitado; o que se vendeu depois continua valendo. */
type Valores = Record<string, { valor: string; fator: 1 | 1000; em?: number }>;
interface Rascunho { chave: string; valores: Valores }
function lerRascunho(): Rascunho {
  try {
    const r = JSON.parse(localStorage.getItem(RASCUNHO) ?? '{}') as Partial<Rascunho> | Valores;
    if ('chave' in r && 'valores' in r) return r as Rascunho;
    return { chave: novaChave(), valores: r as Valores };
  } catch {
    return { chave: novaChave(), valores: {} };
  }
}
const ANTIGO_MS = 6 * 3_600_000;

function Contagem({ d, quem, aoConcluir }: { d: EstoqueOperacao; quem: string; aoConcluir: (t: string) => void }) {
  const [area, setArea] = useState<'bar' | 'cozinha' | 'tudo'>('bar');
  const [busca, setBusca] = useState('');
  // O que foi digitado e a chave do envio sobrevivem a uma recarga: a contagem leva tempo, e reenviar não pode gravar em dobro.
  const [{ chave, valores }, setRascunho] = useState<Rascunho>(lerRascunho);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const limpar = () => setRascunho({ chave: novaChave(), valores: {} });
  useEffect(() => {
    try {
      localStorage.setItem(RASCUNHO, JSON.stringify({ chave, valores }));
    } catch {
      /* sem armazenamento: vale só nesta tela */
    }
  }, [chave, valores]);
  const t = busca.trim().toLowerCase();
  const visiveis = d.insumos.filter((i) => (t ? i.nome.toLowerCase().includes(t) : area === 'tudo' || !i.areas?.length || i.areas.includes(area)));
  const contados = d.insumos.filter((i) => valores[i.id]?.valor.trim());
  const maisAntigo = Math.min(...contados.map((i) => valores[i.id]!.em ?? Date.now()));
  const antigo = contados.length > 0 && Date.now() - maisAntigo > ANTIGO_MS;
  const enviar = async () => {
    const agora = Date.now();
    const itens = contados.map((i) => ({ i, ha_segundos: Math.min(86_400, Math.max(0, Math.round((agora - (valores[i.id]!.em ?? agora)) / 1000))), quantidade: paraBase(valores[i.id]!.valor, valores[i.id]!.fator) }));
    const ruim = itens.find((x) => x.quantidade === null);
    if (!quem) return setErro('Escolha quem está registrando.');
    if (ruim) return setErro(`Confira o número de ${ruim.i.nome}.`);
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      await estoqueTablet.contar({ responsavel: quem, itens: itens.map((x) => ({ insumo_id: x.i.id, quantidade: x.quantidade!, ha_segundos: x.ha_segundos })), ...(area !== 'tudo' && contados.every((i) => i.areas?.includes(area)) ? { area } : {}) }, chave);
      aoConcluir(`Contagem registrada: ${itens.length} ${itens.length === 1 ? 'item' : 'itens'}.`);
      limpar();
    } catch (e) {
      if (jaRegistrado(e)) {
        // Contar de novo é seguro (vale a contagem mais nova): só precisa de um envio novo.
        invalidar('estoque/operacao');
        setRascunho({ chave: novaChave(), valores });
        setErro('A contagem anterior já tinha sido registrada. Toque de novo para registrar os números que você mudou.');
      } else setErro(mensagem(e));
    } finally {
      setEnviando(false);
    }
  };
  return (
    <div class="op-estoque__form">
      <p class="fraco">Conte só o que está na prateleira. Item em branco não muda; se acabou, escreva 0.</p>
      {antigo && (
        <Aviso tom="atencao">
          Há números digitados {quandoFmt.format(new Date(maisAntigo))}. <Botao tamanho="p" onClick={limpar}>Começar do zero</Botao>
        </Aviso>
      )}
      <div class="op-estoque__filtro">
        <Segmentado rotulo="Área" valor={area} aoMudar={setArea} opcoes={[{ valor: 'bar', rotulo: 'Bar' }, { valor: 'cozinha', rotulo: 'Cozinha' }, { valor: 'tudo', rotulo: 'Tudo' }]} />
        <div class="entrada-grupo">
          <Search aria-hidden="true" />
          <input class="entrada" type="search" placeholder="Buscar" aria-label="Buscar item para contar" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
        </div>
      </div>
      <ul class="op-contagem" aria-label="Itens para contar">
        {visiveis.map((i) => (
          <li key={i.id}>
            <span>{i.nome}</span>
            <Quantidade rotulo={i.nome} base={i.unidade_base} valor={valores[i.id]?.valor ?? ''} fator={valores[i.id]?.fator ?? 1} aoMudar={(valor, fator) => setRascunho({ chave, valores: { ...valores, [i.id]: { valor, fator, em: Date.now() } } })} />
          </li>
        ))}
      </ul>
      {!visiveis.length && <Vazio compacto titulo="Nenhum item com esse nome" />}
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
      <Botao variante="primario" bloco disabled={!contados.length} carregando={enviando} onClick={() => void enviar()}>
        Registrar contagem{contados.length ? ` (${contados.length})` : ''}
      </Botao>
    </div>
  );
}

function Hoje({ d }: { d: EstoqueOperacao }) {
  if (!d.hoje.length) return null;
  const NOME = { producao: 'Produção', perda: 'Perda', contagem: 'Contagem' } as const;
  return (
    <section class="op-estoque__hoje" aria-label="Registrado hoje">
      <h2>Registrado hoje</h2>
      <ul>
        {d.hoje.map((h, k) => (
          <li key={k}>
            <span><strong>{NOME[h.tipo]}</strong> · {h.nome}{h.quantidade !== null && h.unidade_base ? ` · ${comUnidade(h.quantidade, h.unidade_base)}` : ''}</span>
            <span class="fraco">{horaFmt.format(new Date(h.em))}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
