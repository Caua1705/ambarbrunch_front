// Cadastro de vários insumos de uma vez (Missão 3): uma linha por insumo — "Nome; unidade; mínimo" (unidade g, ml ou un;
// mínimo opcional, na mesma unidade). "Conferir" mostra a prévia do backend (novo, já existe, parece outro, repetido,
// inválido) sem gravar; "Cadastrar" cria os novos numa transação só. O que parece outro insumo só entra se marcado. Saldo
// inicial não entra aqui: a contagem é pelo "Contar estoque".
import { useState } from 'preact/hooks';
import { estoque } from '../../lib/api/estoque';
import { ErroApi } from '../../lib/api/cliente';
import { invalidar } from '../../lib/consulta';
import type { UnidadeBase } from '../../lib/tipos/estoque';
import { Aviso, Botao, Etiqueta, type Tom } from '../../ui/base';
import { avisar, Dialogo } from '../../ui/camadas';

type Linha = Awaited<ReturnType<typeof estoque.insumosLote>>['linhas'][number];
const ROTULO: Record<Linha['situacao'], { texto: string; tom: Tom }> = {
  novo: { texto: 'Novo', tom: 'ok' },
  criado: { texto: 'Cadastrado', tom: 'ok' },
  semelhante: { texto: 'Parece outro', tom: 'atencao' },
  ja_existe: { texto: 'Já existe', tom: 'apagado' },
  repetido_na_lista: { texto: 'Repetido na lista', tom: 'apagado' },
  invalido: { texto: 'Inválido', tom: 'perigo' },
};

function ler(texto: string) {
  const erros: string[] = [];
  const itens = texto.split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
    const [nome, unidade, minimo] = l.split(/[;\t]/).map((x) => x.trim());
    const u = (unidade || '').toLowerCase().replace(/^(gr|grama|gramas)$/, 'g').replace(/^(un|und|unidade|unidades)$/, 'un');
    if (!nome || !['g', 'ml', 'un'].includes(u)) erros.push(`Linha ${i + 1}: use "Nome; g|ml|un; mínimo"`);
    const m = (minimo || '').replace(/\./g, '').replace(',', '.');
    return { nome, unidade_base: u as UnidadeBase, estoque_minimo: m && /^\d+(\.\d+)?$/.test(m) ? m : null };
  });
  return { itens, erros };
}

export function CadastroEmLote({ aoFechar }: { aoFechar: () => void }) {
  const [texto, setTexto] = useState('');
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [cientes, setCientes] = useState<Set<number>>(new Set());
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const lido = ler(texto);
  const enviar = async (confirmar: boolean) => {
    if (lido.erros.length) return setErro(lido.erros.slice(0, 3).join(' · '));
    if (!lido.itens.length) return setErro('Escreva pelo menos um insumo.');
    setEnviando(true);
    setErro(null);
    try {
      const r = await estoque.insumosLote(lido.itens.map((x, i) => ({ ...x, ciente_semelhante: cientes.has(i + 1) })), confirmar);
      setLinhas(r.linhas);
      if (confirmar) {
        invalidar('estoque/insumos');
        avisar(`${r.criados} insumo(s) cadastrado(s).`, 'ok');
      }
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível conferir.');
    } finally {
      setEnviando(false);
    }
  };
  const criados = linhas?.some((l) => l.situacao === 'criado');
  return (
    <Dialogo aberto aoFechar={() => !enviando && aoFechar()} titulo="Cadastrar vários insumos"
      acoes={criados ? <Botao variante="primario" onClick={aoFechar}>Fechar</Botao> : (
        <>
          <Botao onClick={() => enviar(false)} carregando={enviando && !linhas}>Conferir</Botao>
          <Botao variante="primario" disabled={!linhas || enviando} onClick={() => enviar(true)}>Cadastrar</Botao>
        </>
      )}>
      <p class="fraco">Um por linha: <code>Nome; unidade; mínimo</code> — unidade g, ml ou un; o mínimo é opcional. Ex.: <code>Leite integral; ml; 6000</code></p>
      <textarea class="area" rows={8} value={texto} disabled={!!criados} onInput={(e) => { setTexto(e.currentTarget.value); setLinhas(null); }} aria-label="Insumos, um por linha" data-autofoco />
      {linhas && (
        <ul class="lista" aria-label="Prévia">
          {linhas.map((l) => (
            <li key={l.linha} class="lista__item">
              <span class="pilha pilha--p">
                <span><strong>{l.nome}</strong> <span class="fraco">{l.unidade_base}</span></span>
                {l.mensagem && <span class="fraco">{l.mensagem}</span>}
                {l.situacao === 'semelhante' && (
                  <label class="linha fraco">
                    <input type="checkbox" checked={cientes.has(l.linha)} onChange={(e) => {
                      const n = new Set(cientes);
                      if (e.currentTarget.checked) n.add(l.linha); else n.delete(l.linha);
                      setCientes(n);
                    }} />
                    É outro insumo (parecido com {l.semelhantes?.map((s) => s.nome).join(', ')})
                  </label>
                )}
              </span>
              <Etiqueta tom={ROTULO[l.situacao].tom}>{ROTULO[l.situacao].texto}</Etiqueta>
            </li>
          ))}
        </ul>
      )}
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
    </Dialogo>
  );
}
