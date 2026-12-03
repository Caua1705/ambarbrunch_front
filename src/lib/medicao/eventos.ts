// Medição de audiência (GA4) no NAVEGADOR: eventos de conversão sem nenhum dado pessoal. Se a medição não estiver
// ligada nesta página (sem ID, política sem a seção aprovada, pessoa que recusou, Global Privacy Control), `gtag` não
// existe e tudo aqui é nada. Nunca lança erro: medir não pode atrapalhar a reserva.
// Quando a medição liga e o que nunca vai ao Google: src/components/Medicao.astro e docs/technical/SEO-LOCAL-GA4.md.
// 2026-12-02: funil da comanda com nomes em inglês (begin_reservation → select_environment → select_datetime →
// reservation_error / reservation_confirmed). Os cliques fora da comanda são medidos em Medicao.astro.

type Valor = string | number | boolean;

/** Envia um evento ao GA4. Parâmetros só com categorias e números — nunca nome, telefone, e-mail, observação ou código. */
export function medir(evento: string, params: Record<string, Valor | undefined> = {}): void {
  try {
    const g = (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag;
    if (typeof g !== 'function') return;
    const limpos: Record<string, Valor> = {};
    for (const [k, v] of Object.entries(params)) if (v !== undefined) limpos[k] = v;
    g('event', evento, limpos);
  } catch { /* medição nunca interfere no site */ }
}

/** Dias inteiros entre hoje (no fuso do café) e a data da visita (AAAA-MM-DD). */
function antecedencia(data: string, fuso: string): number | undefined {
  try {
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const d = (Date.parse(`${data}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / 86_400_000;
    return Number.isFinite(d) ? Math.round(d) : undefined;
  } catch {
    return undefined;
  }
}

const diaSemana = (data: string) => {
  const dia = Date.parse(`${data}T12:00:00Z`);
  return Number.isFinite(dia) ? ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'][new Date(dia).getUTCDay()] : undefined;
};

/** Seção do último “Reservar mesa” clicado (Medicao.astro), ou 'direto' (link, rolagem até a comanda). */
const origemDaReserva = () => {
  try { return (window as unknown as { __ambarOrigemReserva?: string }).__ambarOrigemReserva || 'direto'; } catch { return 'direto'; }
};

/** 1ª interação com a comanda nesta página (uma vez por carregamento; quem chama guarda o “já medido”). */
export function medirInicioReserva(ambienteId: string): void {
  medir('begin_reservation', { secao: origemDaReserva(), ambiente: ambienteId });
}

/** Ambiente escolhido NA comanda (o card de “Escolha seu lugar” é medido no clique, em Medicao.astro). */
export function medirAmbiente(ambienteId: string): void {
  medir('select_environment', { secao: 'reserva', ambiente: ambienteId });
}

/** Data e horário escolhidos (o horário só existe com a data). */
export function medirDataHora(r: { ambienteId: string; pessoas: number; data: string; hora: string }, fuso: string): void {
  medir('select_datetime', { ambiente: r.ambienteId, pessoas: r.pessoas, dia_semana: diaSemana(r.data), hora: r.hora, antecedencia_dias: antecedencia(r.data, fuso) });
}

/** Erro ou indisponibilidade que a pessoa viu na comanda. `tipo` é uma categoria; `codigo`, o código do backend (nunca texto livre). */
export function medirErroReserva(tipo: string, etapa: string, extra: { codigo?: string; campos?: string } = {}): void {
  medir('reservation_error', { tipo_erro: tipo, etapa, codigo: extra.codigo, campos: extra.campos });
}

/**
 * A conversão principal: reserva criada pela API do site — só depois da resposta de sucesso do backend. Só o que
 * descreve a reserva em categorias — situação (confirmada ou pendente de aprovação), ambiente, pessoas, dia da semana,
 * horário e antecedência —, nada que identifique quem reservou.
 */
export function medirReserva(r: { status: string; ambienteId: string; pessoas: number; data: string; hora: string }, fuso: string): void {
  medir('reservation_confirmed', {
    situacao: r.status,
    ambiente: r.ambienteId,
    pessoas: r.pessoas,
    dia_semana: diaSemana(r.data),
    hora: r.hora,
    antecedencia_dias: antecedencia(r.data, fuso),
    secao: origemDaReserva(),
  });
}
