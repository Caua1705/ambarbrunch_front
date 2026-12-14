// Cliente HTTP da API de reservas do Âmbar (contrato.ts).
// Só é usado com PUBLIC_RESERVAS_MODO=api e PUBLIC_RESERVAS_API_URL definidos no build.
import { ErroReserva, type ReservasApi, type ReservaConfig, type Disponibilidade, type ReservaCriada, type ReservaGerenciada, type AlteracaoReserva } from './contrato';
import { ehSegunda, MSG_SEGUNDA } from './datas';

const TEMPO_LIMITE = 12_000;

/** Erros de tipo do FastAPI/pydantic chegam em inglês: viram texto em português. Os do backend (regras) já vêm em português. */
const MSG_PYDANTIC: Record<string, string> = {
  string_too_long: 'Texto longo demais.',
  string_too_short: 'Preencha este campo.',
  missing: 'Campo obrigatório.',
  value_error: 'Valor inválido.',
  int_parsing: 'Valor inválido.',
};
/** O backend aceita camelCase e snake_case; o formulário usa os nomes curtos. */
const CAMPO_DO_FORMULARIO: Record<string, string> = { consentimentoPrivacidade: 'consentimento', consentimento_privacidade: 'consentimento', ambiente_id: 'ambienteId' };

async function pedir<T>(base: string, caminho: string, init: RequestInit = {}, sinal?: AbortSignal): Promise<T> {
  // Tempo-limite sem AbortSignal.any/timeout (ausentes no Safari/iOS anterior a 17.4/16 e no Chrome anterior a 116):
  // um controlador só, abortado pelo relógio ou pelo sinal de quem chamou.
  const ctrl = new AbortController();
  let esgotou = false;
  const relogio = setTimeout(() => { esgotou = true; ctrl.abort(); }, TEMPO_LIMITE);
  const repassar = () => ctrl.abort();
  if (sinal?.aborted) ctrl.abort(); else sinal?.addEventListener('abort', repassar, { once: true });
  let res: Response;
  try {
    res = await fetch(new URL(caminho, base), { ...init, signal: ctrl.signal, headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers } });
  } catch (e) {
    if (sinal?.aborted) throw e instanceof Error && e.name === 'AbortError' ? e : new DOMException('cancelado', 'AbortError');
    if (esgotou) throw new ErroReserva('tempo', 'O sistema de reservas demorou a responder.');
    throw new ErroReserva('rede', 'Sem conexão com o sistema de reservas.');
  } finally {
    clearTimeout(relogio);
    sinal?.removeEventListener('abort', repassar);
  }
  if (res.ok) return res.json() as Promise<T>;
  const corpo = await res.json().catch(() => ({})) as { detail?: unknown; mensagem?: string; campos?: Record<string, string>; codigo?: string };
  // FastAPI devolve 422 com `detail: [{ loc: [...], msg, type }]` — mapeado para campos do formulário.
  const campos: Record<string, string> = { ...(corpo.campos ?? {}) };
  if (Array.isArray(corpo.detail)) for (const d of corpo.detail as { loc?: unknown[]; msg?: string; type?: string }[]) {
    const original = String(d.loc?.at(-1) ?? '');
    if (!original) continue;
    const campo = CAMPO_DO_FORMULARIO[original] ?? original;
    const traduzida = d.type && MSG_PYDANTIC[d.type];
    campos[campo] = traduzida ? (campo === 'email' ? 'Confira o e-mail.' : traduzida) : d.msg ?? 'Valor inválido.';
  }
  const msg = corpo.mensagem ?? (typeof corpo.detail === 'string' ? corpo.detail : undefined);
  const codigo = corpo.codigo;
  if (res.status === 401) throw new ErroReserva('validacao', msg ?? 'Acesso expirado. Informe o código e o telefone de novo.', {}, codigo ?? 'acesso_expirado');
  if (res.status === 404) throw new ErroReserva('validacao', msg ?? 'Reserva não encontrada.', {}, codigo ?? 'nao_encontrado');
  if (res.status === 409) throw new ErroReserva('conflito', msg ?? 'Este horário acabou de ser reservado. Escolha outro.', {}, codigo);
  if (codigo === 'idempotencia_conflito') throw new ErroReserva('validacao', 'Os dados mudaram desde a última tentativa. Confira e confirme de novo.', {}, codigo);
  // Sem mensagem geral (ex.: ambiente ou pessoas recusados em /disponibilidade): a do primeiro campo.
  if (res.status === 422 || res.status === 400) throw new ErroReserva('validacao', msg ?? Object.values(campos)[0] ?? 'Confira os dados da reserva.', campos, codigo);
  if (res.status === 429) throw new ErroReserva('limite', msg ?? 'Muitas tentativas seguidas. Tente de novo em alguns minutos.', {}, codigo);
  // Reservas fechadas pela unidade (aceita_reservas desligado): estado da comanda, não erro técnico.
  if (res.status === 503 && codigo === 'reservas_indisponiveis') throw new ErroReserva('fechado', 'As reservas pelo site estão fechadas no momento.', {}, codigo);
  // Recusa de acesso (rotas públicas não a usam hoje; um bloqueio na frente da API, sim): a mensagem do servidor, sem
  // sugerir que repetir resolve.
  if (res.status === 403) throw new ErroReserva('servidor', msg ?? 'O sistema de reservas recusou o pedido. Fale com a equipe pelo WhatsApp.', {}, codigo);
  if (res.status === 503) throw new ErroReserva('indisponivel', 'O sistema de reservas está indisponível no momento.', {}, codigo);
  throw new ErroReserva('servidor', 'Não foi possível concluir. Tente de novo em instantes.', {}, codigo);
}

export function criarApiHttp(base: string): ReservasApi {
  return {
    modo: 'api',
    config: () => pedir<ReservaConfig>(base, 'reservas/config'),
    disponibilidade: (q, sinal) => pedir<Disponibilidade>(base, `reservas/disponibilidade?${new URLSearchParams({ data: q.data, pessoas: String(q.pessoas), ambiente: q.ambienteId })}`, {}, sinal),
    // Última trava do site: segunda-feira (o café fecha) não chega à API por nenhum caminho da comanda.
    criar: (r, chave) => (ehSegunda(r.data)
      ? Promise.reject(new ErroReserva('validacao', MSG_SEGUNDA, { data: MSG_SEGUNDA }, 'segunda_fechado'))
      : pedir<ReservaCriada>(base, 'reservas', { method: 'POST', body: JSON.stringify(r), headers: { 'Idempotency-Key': chave } })),
  };
}

/** Autoatendimento (backend 13/12/2026): abrir a reserva (link privado do WhatsApp, código enviado ao telefone ou código
 *  da reserva + telefone), consultar horários sem contar a própria reserva, alterar a MESMA reserva, cancelar e confirmar
 *  presença. O token de sessão (30 min) vale só para aquela reserva e fica só na memória da página. */
export function criarGerenciarHttp(base: string) {
  const comToken = (token: string): RequestInit => ({ headers: { 'X-Reserva-Token': token } });
  return {
    /** link privado do botão “Gerenciar minha reserva” (WhatsApp) → a reserva com o token de sessão. 401 acesso_expirado. */
    link: (token: string) =>
      pedir<ReservaGerenciada>(base, 'reservas/gerenciar/link', { method: 'POST', body: JSON.stringify({ token }) }),
    /** pede o código pelo WhatsApp: a resposta é SEMPRE a mesma (não revela se há reserva). 429; 503 verificacao_indisponivel. */
    pedirCodigo: (telefone: string) =>
      pedir<{ mensagem: string }>(base, 'reservas/gerenciar/codigo', { method: 'POST', body: JSON.stringify({ telefone }) }),
    /** confere o código: as reservas em aberto do telefone, cada uma com o próprio token (lista vazia é possível). */
    verificar: (telefone: string, codigo: string) =>
      pedir<{ reservas: ReservaGerenciada[] }>(base, 'reservas/gerenciar/verificar', { method: 'POST', body: JSON.stringify({ telefone, codigo }) }),
    confirmarPresenca: (token: string) => pedir<ReservaGerenciada>(base, 'reservas/gerenciar/confirmar-presenca', { method: 'POST', ...comToken(token) }),
    acessar: (codigo: string, telefone: string) =>
      pedir<ReservaGerenciada>(base, 'reservas/gerenciar/acesso', { method: 'POST', body: JSON.stringify({ codigo, telefone }) }),
    disponibilidade: (token: string, q: { data: string; pessoas: number; ambienteId: string }, sinal?: AbortSignal) =>
      pedir<Disponibilidade>(base, `reservas/gerenciar/disponibilidade?${new URLSearchParams({ data: q.data, pessoas: String(q.pessoas), ambiente: q.ambienteId })}`, comToken(token), sinal),
    alterar: (token: string, a: AlteracaoReserva) => (a.data && ehSegunda(a.data)
      ? Promise.reject(new ErroReserva('validacao', MSG_SEGUNDA, { data: MSG_SEGUNDA }, 'segunda_fechado'))
      : pedir<ReservaGerenciada>(base, 'reservas/gerenciar', { method: 'PATCH', body: JSON.stringify(a), ...comToken(token) })),
    cancelar: (token: string) => pedir<ReservaGerenciada>(base, 'reservas/gerenciar/cancelar', { method: 'POST', ...comToken(token) }),
  };
}
