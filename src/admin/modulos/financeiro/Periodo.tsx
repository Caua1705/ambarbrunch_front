// Filtro de período do Financeiro (0056): o MESMO em Movimentações e em Contas a pagar — Hoje, 7 dias, 30 dias, Este
// mês, Mês anterior, Todo o período e Personalizado (data inicial e final). Movimentações tem ainda "Sem data".
// Cada tela decide a data que o período filtra (Movimentações: a do lançamento; Contas a pagar: o vencimento).
import { hojeISO, inicioMes, fimMes, somarMeses, somarDias } from '../../lib/formato';

export type Periodo = 'prox7' | 'prox30' | 'hoje' | '7d' | '30d' | 'mes' | 'anterior' | 'todo' | 'personalizado' | 'sem_data';

/** Intervalo fechado do período. "Todo o período" e "Sem data" caem no mês atual (use `filtroPeriodo` para a consulta). */
export function intervaloPeriodo(p: Periodo, de: string, ate: string): [string, string] {
  const hoje = hojeISO();
  if (p === 'hoje') return [hoje, hoje];
  if (p === 'prox7') return [hoje, somarDias(hoje, 7)];
  if (p === 'prox30') return [hoje, somarDias(hoje, 30)];
  if (p === '7d') return [somarDias(hoje, -6), hoje];
  if (p === '30d') return [somarDias(hoje, -29), hoje];
  if (p === 'mes') return [inicioMes(hoje), fimMes(hoje)];
  if (p === 'anterior') {
    const a = somarMeses(inicioMes(hoje), -1);
    return [a, fimMes(a)];
  }
  return [de || inicioMes(hoje), ate || hoje];
}

/** O que vai na consulta: "Todo o período" e "Sem data" não filtram por data. */
export function filtroPeriodo(p: Periodo, de: string, ate: string): { de?: string; ate?: string } {
  if (p === 'todo' || p === 'sem_data') return {};
  const [d1, d2] = intervaloPeriodo(p, de, ate);
  return { de: d1, ate: d2 };
}

export function FiltroPeriodo({ valor, aoMudar, de, ate, setDe, setAte, semData = false, futuro = false, rotulo = 'Período' }: {
  valor: Periodo; aoMudar: (p: Periodo) => void; de: string; ate: string; setDe: (v: string) => void; setAte: (v: string) => void;
  semData?: boolean; /** Contas a pagar: oferece os próximos dias e diz que os outros são para trás. */ futuro?: boolean; rotulo?: string;
}) {
  const [d1, d2] = intervaloPeriodo(valor, de, ate);
  return (
    <>
      <select class="selecao selecao--auto" aria-label={rotulo} value={valor} onChange={(e) => {
        const novo = e.currentTarget.value as Periodo;
        // Personalizado começa no intervalo que estava na tela (a pessoa só ajusta).
        if (novo === 'personalizado' && valor !== 'personalizado') { setDe(d1); setAte(d2); }
        aoMudar(novo);
      }}>
        <option value="hoje">Hoje</option>
        {futuro && <option value="prox7">Próximos 7 dias</option>}
        {futuro && <option value="prox30">Próximos 30 dias</option>}
        <option value="7d">{futuro ? 'Últimos 7 dias' : '7 dias'}</option>
        <option value="30d">{futuro ? 'Últimos 30 dias' : '30 dias'}</option>
        <option value="mes">Este mês</option>
        <option value="anterior">Mês anterior</option>
        <option value="todo">Todo o período</option>
        {semData && <option value="sem_data">Sem data</option>}
        <option value="personalizado">Personalizado</option>
      </select>
      {valor === 'personalizado' && (
        <>
          <input type="date" class="entrada entrada--data" aria-label="Data inicial" value={de || d1} onChange={(e) => setDe(e.currentTarget.value)} />
          <input type="date" class="entrada entrada--data" aria-label="Data final" value={ate || d2} onChange={(e) => setAte(e.currentTarget.value)} />
        </>
      )}
    </>
  );
}
