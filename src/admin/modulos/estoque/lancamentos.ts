// Números digitados na contagem até o servidor confirmar (30/12/2026). Cada um fica guardado neste aparelho enquanto não é
// salvo: cair a internet, recarregar ou fechar a aba não perde nada, e o envio recomeça sozinho. Vai junto há quanto tempo
// foi contado (o que se vendeu depois continua valendo) e o valor que a tela mostrava (outro aparelho que mudou o mesmo item
// vira pergunta, nunca troca em silêncio). `base: null` = não contado; "0" = contei e não tem.
import { useEffect, useReducer, useRef } from 'preact/hooks';
import { ErroApi } from '../../lib/api/cliente';
import { estoque } from '../../lib/api/estoque';

export interface Lancamento {
  base: string | null;
  /** O que o servidor tinha quando a pessoa começou a mexer. */
  visto: string | null;
  em: number;
  estado: 'pendente' | 'enviando' | 'erro' | 'conflito' | 'invalido';
  mensagem?: string;
  /** Conflito: o que o outro aparelho gravou. */
  outro?: string | null;
  /** Último valor enviado sem resposta: se for ele que está no servidor, não é outro aparelho. */
  tentado?: string | null;
}

const PREFIXO = 'estoque-contagem:';
const PASSAGEIROS = ['rede', 'tempo', 'indisponivel', 'servidor', 'limite'];
const igual = (a: string | null | undefined, b: string | null | undefined) => (a == null || b == null ? a == b : Number(a) === Number(b));

function ler(id: string): Map<string, Lancamento> {
  try {
    const l = JSON.parse(localStorage.getItem(PREFIXO + id) ?? '[]') as [string, Lancamento][];
    return new Map(l.map(([k, v]) => [k, { ...v, estado: v.estado === 'conflito' ? 'conflito' : 'pendente' }]));
  } catch {
    return new Map();
  }
}
function guardar(id: string, m: Map<string, Lancamento>) {
  try {
    const l = [...m].filter(([, v]) => v.estado !== 'invalido');
    if (l.length) localStorage.setItem(PREFIXO + id, JSON.stringify(l));
    else localStorage.removeItem(PREFIXO + id);
  } catch {
    /* sem armazenamento: vale só nesta tela */
  }
}

/** Tira os números guardados de contagens que não estão mais abertas; devolve quantos eram. */
export function descartarRascunhos(menos: string | null): number {
  let n = 0;
  try {
    for (const k of Object.keys(localStorage).filter((k) => k.startsWith(PREFIXO) && k !== PREFIXO + menos)) {
      n += ler(k.slice(PREFIXO.length)).size;
      localStorage.removeItem(k);
    }
  } catch {
    /* sem armazenamento */
  }
  return n;
}

/** `lido`: a contagem como veio do servidor; a cada leitura nova, ela volta a valer sobre o que foi salvo daqui. */
export function useLancamentos(id: string, lido: unknown, aoSalvar: () => void, aoEncerrar: () => void) {
  const mapa = useRef<Map<string, Lancamento>>(null as unknown as Map<string, Lancamento>);
  if (!mapa.current) mapa.current = ler(id);
  const m = mapa.current;
  const envios = useRef(new Map<string, Promise<void>>());
  /** O que este aparelho gravou: vale na tela até a próxima leitura, e nunca é confundido com "outro aparelho". */
  const meus = useRef(new Map<string, string | null>());
  const recentes = useRef(new Map<string, string | null>());
  const leitura = useRef(lido);
  if (leitura.current !== lido) {
    leitura.current = lido;
    recentes.current = new Map();
  }
  const [, forcar] = useReducer((n: number) => n + 1, 0);
  const mudou = () => {
    guardar(id, m);
    forcar(0);
  };

  /** A pessoa digitou. `base` undefined = não é um número. */
  function digitar(insumo: string, base: string | null | undefined, salvo: string | null) {
    const antes = m.get(insumo);
    const visto = antes ? antes.visto : salvo;
    if (base !== undefined && igual(base, visto) && antes?.estado !== 'enviando' && antes?.tentado === undefined) m.delete(insumo);
    else m.set(insumo, { ...antes, base: base ?? null, visto, em: Date.now(), estado: base === undefined ? 'invalido' : 'pendente', mensagem: base === undefined ? 'Número inválido' : undefined });
    mudou();
  }

  function enviar(insumo: string): Promise<void> {
    const emCurso = envios.current.get(insumo);
    if (emCurso) return emCurso;
    const p = tentar(insumo).finally(() => envios.current.delete(insumo));
    envios.current.set(insumo, p);
    return p;
  }

  async function tentar(insumo: string): Promise<void> {
    for (;;) {
      const l = m.get(insumo);
      if (!l || (l.estado !== 'pendente' && l.estado !== 'erro')) return;
      const { base, em, visto, tentado } = l;
      m.set(insumo, { ...l, estado: 'enviando', mensagem: undefined, tentado: base });
      mudou();
      try {
        const r = await estoque.contar(id, insumo, base, { visto, ha_segundos: Math.min(172_800, Math.max(0, Math.round((Date.now() - em) / 1000))) });
        meus.current.set(insumo, r.quantidade_contada);
        recentes.current.set(insumo, r.quantidade_contada);
        const agora = m.get(insumo);
        // Mudou enquanto enviava: o novo parte do que acabou de ser gravado.
        if (agora && agora.em !== em) m.set(insumo, { ...agora, visto: r.quantidade_contada, tentado: undefined });
        else m.delete(insumo);
        mudou();
        aoSalvar();
      } catch (e) {
        const agora = m.get(insumo) ?? l;
        const x = e instanceof ErroApi ? e : new ErroApi('servidor', 'Não salvou.');
        if (x.codigo === 'inventario_fechado' || x.codigo === 'inventario_cancelado') return aoEncerrar();
        if (x.codigo === 'contado_em_outro_aparelho') {
          const outro = (x.dados?.quantidade_contada ?? null) as string | null;
          if ((tentado !== undefined && igual(outro, tentado)) || (meus.current.has(insumo) && !igual(visto, outro) && igual(outro, meus.current.get(insumo)))) {
            // Era o meu envio anterior (que ficou sem resposta, ou que a tela ainda não tinha relido).
            m.set(insumo, { ...agora, visto: outro, estado: 'pendente', tentado: undefined });
            continue;
          }
          m.set(insumo, { ...agora, estado: 'conflito', outro, tentado: undefined });
        } else m.set(insumo, { ...agora, estado: agora.estado === 'invalido' ? 'invalido' : 'erro', mensagem: PASSAGEIROS.includes(x.tipo) ? 'Sem conexão: guardado aqui, tenta de novo sozinho' : x.message });
        return mudou();
      }
    }
  }

  const enviarTudo = async () => {
    await Promise.all([...m.keys()].map(enviar));
    return m.size;
  };

  /** Conflito: fica o meu número (sobrescreve sabendo o que havia) ou o do outro aparelho. */
  function resolver(insumo: string, meu: boolean) {
    const l = m.get(insumo);
    if (!l) return;
    if (meu) m.set(insumo, { ...l, visto: l.outro ?? null, outro: undefined, estado: 'pendente' });
    else m.delete(insumo);
    mudou();
    if (meu) void enviar(insumo);
    else aoSalvar();
  }

  // Ao voltar para a tela, ao voltar a internet e de tempos em tempos: o que ficou para trás segue.
  const todos = useRef(enviarTudo);
  todos.current = enviarTudo;
  useEffect(() => {
    void todos.current();
    const voltar = () => void todos.current();
    const relogio = window.setInterval(() => [...mapa.current].forEach(([k, l]) => l.estado === 'erro' && void enviar(k)), 15_000);
    window.addEventListener('online', voltar);
    return () => {
      clearInterval(relogio);
      window.removeEventListener('online', voltar);
    };
  }, []);

  const salvo = (insumo: string, doServidor: string | null) => (recentes.current.has(insumo) ? recentes.current.get(insumo)! : doServidor);
  return { salvo, de: (insumo: string) => m.get(insumo), digitar, enviar, enviarTudo, resolver, pendentes: m.size, limpar: () => { m.clear(); mudou(); } };
}
