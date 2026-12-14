// Eventos da comanda no NAVEGADOR, sem nenhum dado pessoal. Vão pela central de components/Medicao.astro
// (window.ambarMedir), que os entrega só às ferramentas que a pessoa aceitou (GA4, Clarity, Meta). Sem ferramenta ligada
// nesta página, ou sem consentimento, tudo aqui é nada. Nunca lança erro: medir não pode atrapalhar a reserva.
// Mapa completo dos eventos e o que nunca sai do site: docs/technical/MEDICAO.md.
// 2026-12-02: funil da comanda com nomes em inglês (begin_reservation → select_environment → select_datetime →
// reservation_error / reservation_confirmed). Os cliques fora da comanda são medidos em Medicao.astro.

type Valor = string | number | boolean;

type Central = (evento: string, params: Record<string, Valor>, aoEnviar?: () => void) => void;
const central = () => (window as unknown as { ambarMedir?: Central }).ambarMedir;
const semVazios = (params: Record<string, Valor | undefined>) => {
  const limpos: Record<string, Valor> = {};
  for (const [k, v] of Object.entries(params)) if (v !== undefined) limpos[k] = v;
  return limpos;
};

/** Envia um evento. Parâmetros só com categorias e números — nunca nome, telefone, e-mail, observação ou código. */
export function medir(evento: string, params: Record<string, Valor | undefined> = {}): void {
  try {
    const m = central();
    if (typeof m === 'function') m(evento, semVazios(params));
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

const MEDIDAS = 'ambar:conversoes';
const jaMedida = (codigo: string): boolean => {
  try {
    const lista = JSON.parse(sessionStorage.getItem(MEDIDAS) || '[]') as string[];
    if (lista.includes(codigo)) return true;
    sessionStorage.setItem(MEDIDAS, JSON.stringify([...lista, codigo].slice(-20)));
  } catch { /* sem armazenamento: mede (o backend já não duplica a reserva) */ }
  return false;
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

/** Data escolhida no calendário (antes do horário). */
export function medirData(r: { ambienteId: string; pessoas: number; data: string }, fuso: string): void {
  medir('select_date', { ambiente: r.ambienteId, pessoas: r.pessoas, dia_semana: diaSemana(r.data), antecedencia_dias: antecedencia(r.data, fuso) });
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
 * A conversão principal: reserva CONFIRMADA pela API do site (`reservation_confirmed`) — só depois da resposta de
 * sucesso do backend; a pendente de aprovação sai como `reservation_pending`, que não é conversão. Só o que
 * descreve a reserva em categorias — situação (confirmada ou pendente de aprovação), ambiente, pessoas, dia da semana,
 * horário e antecedência —, nada que identifique quem reservou.
 * Devolve uma promessa que se cumpre quando o GA4 confirma o envio (no máximo ~0,9 s; na hora, sem ferramenta aceita):
 * a comanda espera por ela antes de trocar de página, para a conversão não se perder na navegação.
 */
export function medirReserva(r: { codigo?: string; status: string; ambienteId: string; pessoas: number; data: string; hora: string; medicaoId?: string | null }, fuso: string): Promise<void> {
  // Uma conversão por reserva: a repetição do mesmo envio (mesma chave → o backend devolve a MESMA reserva) não mede de
  // novo. O código só serve de chave local na sessão; nunca vai às ferramentas.
  if (r.codigo && jaMedida(r.codigo)) return Promise.resolve();
  // 2026-12-07: só a reserva CONFIRMADA é conversão. A pendente (ambiente com aprovação da equipe) é pedido recebido:
  // vai como reservation_pending (GA4 e Clarity; nada à Meta). Situação desconhecida conta como pendente, nunca como
  // confirmada. A pendente aprovada depois pela equipe vira "confirmada" só no Marketing do painel (backend).
  const nome = r.status === 'confirmada' ? 'reservation_confirmed' : 'reservation_pending';
  const params = semVazios({
    situacao: r.status,
    ambiente: r.ambienteId,
    pessoas: r.pessoas,
    dia_semana: diaSemana(r.data),
    hora: r.hora,
    antecedencia_dias: antecedencia(r.data, fuso),
    secao: origemDaReserva(),
    // só a Meta usa (eventID do Schedule = event_id da Conversions API); a central não o passa ao GA4
    evento_id: nome === 'reservation_confirmed' && r.medicaoId && /^r[0-9a-f]{31}$/.test(r.medicaoId) ? r.medicaoId : undefined,
  });
  return new Promise((pronto) => {
    try {
      const m = central();
      if (typeof m === 'function') m(nome, params, () => pronto()); else pronto();
    } catch { pronto(); }
  });
}

/**
 * Autoatendimento (/reservar/gerenciar/, 13/12/2026): a reserva que JÁ existia foi alterada, cancelada ou teve a presença
 * confirmada pela própria pessoa. Eventos próprios — nunca reservation_confirmed (a conversão é só a reserva nova) e
 * nenhum vai à Meta. Só categorias: ambiente, pessoas, dia da semana e antecedência; nunca código, token ou telefone.
 */
export function medirGestaoReserva(
  evento: 'reservation_changed' | 'reservation_cancelled' | 'reservation_presence_confirmed',
  r: { ambienteId: string; pessoas: number; data: string },
  fuso: string,
): void {
  medir(evento, { ambiente: r.ambienteId, pessoas: r.pessoas, dia_semana: diaSemana(r.data), antecedencia_dias: antecedencia(r.data, fuso) });
}
