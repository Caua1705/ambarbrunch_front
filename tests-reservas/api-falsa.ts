// API de reservas FALSA para os testes, no formato real do backend (giardini_back app/modulos/reservas, camelCase):
//  - GET /reservas/config: janela de 60 dias a partir de hoje (Fortaleza); os dias antes da abertura (09/11/2026) e os
//    dias fechados por evento saem em ambientes[].datasFechadas — exatamente como o backend faz com AMBAR_RESERVAS_ABERTURA.
//  - GET /reservas/disponibilidade: grade 07:00–16:00 de 30 em 30 min; vazia antes da abertura e nos dias fechados.
//  - POST /reservas: 201 (confirmada ou pendente), ou 409 horario_esgotado, ou 422 de data/e-mail/consentimento, ou 429
//    (com Retry-After e a mensagem do backend), ou 500 {codigo: erro_interno, request_id}, conforme o cenário.
//    A mesma Idempotency-Key devolve a mesma reserva, como o backend (servico.py).
//  - Reservas fechadas pela unidade: 503 {codigo: "reservas_indisponiveis"} em todas as rotas.
import type { Page, Route } from '@playwright/test';

/** event_id do Schedule que o backend devolve na confirmada (formato real: "r" + 31 hex). */
export const MEDICAO_ID = 'r0123456789abcdef0123456789abcde';

export const API = 'http://reservas-api.teste.invalid';
export const SITE = 'http://127.0.0.1:4423';
export const ABERTURA = '2026-11-09';
/** 09/11 (abertura no backend) é segunda-feira, dia em que o café fecha: a primeira data reservável pelo site é 10/11. */
export const PRIMEIRA_RESERVAVEL = '2026-11-10';
/** "Agora" dos testes: 28/10/2026 às 10h em Fortaleza (UTC−3). */
export const AGORA = new Date('2026-10-28T10:00:00-03:00');
export const DIA_EVENTO = '2026-11-14';
export const DIA_LOTADO = '2026-11-12';
export const DIA_PARCIAL = '2026-11-13';

const CORS = { 'access-control-allow-origin': SITE, 'access-control-allow-headers': 'content-type, idempotency-key, accept, x-reserva-token', 'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS' };

export function somarDias(iso: string, n: number) {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n, 12)).toISOString().slice(0, 10);
}

const HORAS = Array.from({ length: 19 }, (_, i) => `${String(7 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`); // 07:00 … 16:00

export interface Cenario {
  fechada?: boolean;
  configFalha?: boolean;
  /** resposta do POST */
  envio?: 'ok' | 'pendente' | 'esgotado' | 'prazo' | 'abertura' | 'erro' | 'fechada' | 'limite' | 'email' | 'consentimento' | 'existente';
  /** atraso do POST (ms), para o teste de clique duplo */
  atrasoEnvio?: number;
  hoje?: string;
  /** abertura configurada NA API (padrão: ABERTURA). Outra data simula um backend mal configurado: o site tem de
   *  continuar sem oferecer nada antes de 09/11. */
  aberturaApi?: string;
  /** autoatendimento (13/12/2026): verificação pelo telefone ligada na config (`gerenciarPorTelefone`) */
  gerenciarPorTelefone?: boolean;
  /** /gerenciar/codigo: 'ok' (202 genérico) ou 'indisponivel' (503 verificacao_indisponivel) */
  verificacao?: 'ok' | 'indisponivel';
  /** quantas reservas em aberto o telefone 85987654321 tem (/gerenciar/verificar) */
  reservasDoTelefone?: number;
}

export interface Registro {
  configs: number;
  disponibilidades: { data: string; pessoas: string; ambiente: string }[];
  envios: { corpo: Record<string, unknown>; chave: string | null }[];
  alteracoes: Record<string, unknown>[];
  cancelamentos: number;
  presencas: number;
  links: string[];
  codigosPedidos: string[];
}

export async function apiFalsa(page: Page, c: Cenario = {}) {
  const hoje = c.hoje ?? '2026-10-28';
  const abertura = c.aberturaApi ?? ABERTURA;
  const reg: Registro = { configs: 0, disponibilidades: [], envios: [], alteracoes: [], cancelamentos: 0, presencas: 0, links: [], codigosPedidos: [] };
  /** chave de idempotência → código: a mesma chave devolve a mesma reserva */
  const criadas = new Map<string, string>();
  const gerenciada = { codigo: 'AMB-7Q2K', status: 'confirmada', ambienteId: 'jardim', ambienteNome: 'Jardim externo', data: PRIMEIRA_RESERVAVEL, hora: '09:00:00', pessoas: 2, nome: 'Maria Teste' };
  const fechadas = Array.from({ length: 61 }, (_, i) => somarDias(hoje, i)).filter((d) => d < abertura || d === DIA_EVENTO);
  const ambiente = (id: string, nome: string, cap: number, min = 1) => ({ id, nome, capacidadeMax: cap, pessoasMin: min, pessoasMax: cap, datasFechadas: fechadas });
  const json = (r: Route, status: number, body: unknown) => r.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
  const fechado = (r: Route) => json(r, 503, { detail: 'Reservas online indisponíveis no momento.', codigo: 'reservas_indisponiveis' });

  await page.route(`${API}/**`, async (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    if (url.pathname === '/reservas/config') {
      reg.configs++;
      if (c.fechada) return fechado(r);
      if (c.configFalha) return json(r, 500, { detail: 'erro' });
      return json(r, 200, {
        ambientes: [ambiente('jardim', 'Jardim externo', 20), ambiente('salao', 'Salão principal', 30), ambiente('lounge', 'Lounge', 15), ambiente('privativa', 'Sala privativa', 20, 6)],
        pessoas: { min: 1, max: 30 },
        antecedencia: { diasMax: 60, horasMin: 2 },
        exigeEmail: false,
        fusoHorario: 'America/Fortaleza',
        privacidadeVersao: '2026-11-v1',
        ...(c.gerenciarPorTelefone ? { gerenciarPorTelefone: true } : {}),
      });
    }
    if (url.pathname === '/reservas/disponibilidade') {
      if (c.fechada) return fechado(r);
      const q = { data: url.searchParams.get('data')!, pessoas: url.searchParams.get('pessoas')!, ambiente: url.searchParams.get('ambiente')! };
      reg.disponibilidades.push(q);
      const semGrade = q.data < abertura || q.data === DIA_EVENTO;
      const horarios = semGrade ? [] : HORAS.map((hora, i) => ({
        hora,
        disponivel: q.data === DIA_LOTADO && q.ambiente === 'jardim' ? false : q.data === DIA_PARCIAL ? i % 3 !== 0 : true,
      }));
      return json(r, 200, { data: q.data, horarios });
    }
    if (url.pathname === '/reservas' && req.method() === 'POST') {
      const corpo = req.postDataJSON() as Record<string, unknown>;
      reg.envios.push({ corpo, chave: req.headers()['idempotency-key'] ?? null });
      if (c.atrasoEnvio) await new Promise((ok) => setTimeout(ok, c.atrasoEnvio));
      const envio = c.envio ?? 'ok';
      if (envio === 'fechada') return fechado(r);
      // backend 13/12/2026: telefone com reserva em aberto → 409 reserva_existente, até a pessoa escolher criarOutra
      if (envio === 'existente' && !corpo.criarOutra) return json(r, 409, { detail: 'Este telefone já tem uma reserva em aberto. Você pode alterar a reserva existente ou confirmar que quer fazer outra.', codigo: 'reserva_existente' });
      if (envio === 'esgotado') return json(r, 409, { detail: 'Este horário acabou de esgotar. Escolha outro.', codigo: 'horario_esgotado' });
      if (envio === 'prazo') return json(r, 422, { detail: [{ loc: ['body', 'data'], msg: 'Data ou horário fora do prazo de reserva online.', type: 'regra_violada' }], codigo: 'regra_violada' });
      // conferir_abertura do backend (servico.py): data antes de AMBAR_RESERVAS_ABERTURA, em qualquer caminho
      if (envio === 'abertura') return json(r, 422, { detail: [{ loc: ['body', 'data'], msg: 'Reservas a partir de 09/11/2026.', type: 'antes_da_abertura' }], codigo: 'antes_da_abertura' });
      if (envio === 'erro') return json(r, 500, { detail: 'Erro interno. Informe o código da requisição ao suporte.', codigo: 'erro_interno', request_id: 'teste' });
      if (envio === 'limite') return r.fulfill({ status: 429, headers: { ...CORS, 'retry-after': '600' }, contentType: 'application/json', body: JSON.stringify({ detail: 'Muitas tentativas. Tente de novo em alguns minutos.', codigo: 'limite_excedido' }) });
      if (envio === 'email') return json(r, 422, { detail: [{ loc: ['body', 'email'], msg: 'value is not a valid email address: The part after the @-sign is not valid.', type: 'value_error' }] });
      if (envio === 'consentimento') return json(r, 422, { detail: [{ loc: ['body', 'consentimentoPrivacidade'], msg: 'É preciso aceitar a política de privacidade para reservar.', type: 'regra_violada' }], codigo: 'regra_violada' });
      const chave = req.headers()['idempotency-key'] ?? '';
      const codigo = criadas.get(chave) ?? (criadas.size ? `AMB-${criadas.size + 1}X9P` : 'AMB-7Q2K');
      criadas.set(chave, codigo);
      return json(r, 201, { codigo, status: envio === 'pendente' ? 'pendente' : 'confirmada', ambienteId: corpo.ambienteId, pessoas: corpo.pessoas, data: corpo.data, hora: corpo.hora, duracaoMin: 180, clube: { convite: envio === 'pendente', url: envio === 'pendente' ? '/clube/' : null }, medicaoId: envio === 'pendente' ? null : MEDICAO_ID });
    }
    // autoatendimento (backend 13/12/2026): código AMB-7Q2K + telefone 85987654321; link privado `link-ok`; código
    // de verificação 123456 (qualquer outro: 401 codigo_invalido)
    if (url.pathname.startsWith('/reservas/gerenciar')) {
      const token = req.headers()['x-reserva-token'];
      if (url.pathname === '/reservas/gerenciar/link') {
        const b = req.postDataJSON() as { token: string };
        reg.links.push(b.token);
        if (b.token !== 'link-ok') return json(r, 401, { detail: 'Acesso expirado.', codigo: 'acesso_expirado' });
        return json(r, 200, { ...gerenciada, token: 'tok-teste' });
      }
      if (url.pathname === '/reservas/gerenciar/codigo') {
        const b = req.postDataJSON() as { telefone: string };
        reg.codigosPedidos.push(b.telefone);
        if (c.verificacao === 'indisponivel') return json(r, 503, { detail: 'Verificação indisponível.', codigo: 'verificacao_indisponivel' });
        return json(r, 202, { mensagem: 'Se houver reserva em aberto para esse número, enviaremos um código pelo WhatsApp.' });
      }
      if (url.pathname === '/reservas/gerenciar/verificar') {
        const b = req.postDataJSON() as { telefone: string; codigo: string };
        if (b.codigo !== '123456') return json(r, 401, { detail: 'Código inválido.', codigo: 'codigo_invalido' });
        const n = b.telefone.replace(/\D/g, '') === '85987654321' ? (c.reservasDoTelefone ?? 1) : 0;
        const outra = { ...gerenciada, codigo: 'AMB-9Z8Y', data: somarDias(PRIMEIRA_RESERVAVEL, 7), ambienteId: 'salao', ambienteNome: 'Salão principal', pessoas: 4 };
        return json(r, 200, { reservas: [{ ...gerenciada, token: 'tok-teste' }, { ...outra, token: 'tok-outra' }].slice(0, n) });
      }
      if (url.pathname === '/reservas/gerenciar/acesso') {
        const b = req.postDataJSON() as { codigo: string; telefone: string };
        if (b.codigo !== gerenciada.codigo || b.telefone.replace(/\D/g, '') !== '85987654321') return json(r, 404, { detail: 'Não encontramos uma reserva em aberto com esse código e telefone. Confira o código recebido no WhatsApp.', codigo: 'nao_encontrado' });
        return json(r, 200, { ...gerenciada, token: 'tok-teste' });
      }
      if (token !== 'tok-teste') return json(r, 401, { detail: 'Acesso expirado. Informe o código e o telefone de novo.', codigo: 'acesso_expirado' });
      if (url.pathname === '/reservas/gerenciar/disponibilidade') {
        const data = url.searchParams.get('data')!;
        return json(r, 200, { data, horarios: HORAS.map((hora) => ({ hora, disponivel: hora !== '12:00' })) });
      }
      if (url.pathname === '/reservas/gerenciar' && req.method() === 'PATCH') {
        const b = req.postDataJSON() as Record<string, unknown>;
        reg.alteracoes.push(b);
        Object.assign(gerenciada, b.hora ? { hora: `${b.hora}:00` } : {}, b.data ? { data: b.data } : {}, b.pessoas ? { pessoas: b.pessoas } : {});
        return json(r, 200, gerenciada);
      }
      if (url.pathname === '/reservas/gerenciar/cancelar') { reg.cancelamentos++; gerenciada.status = 'cancelada'; return json(r, 200, gerenciada); }
      if (url.pathname === '/reservas/gerenciar/confirmar-presenca') { reg.presencas++; gerenciada.status = 'reconfirmada'; return json(r, 200, { ...gerenciada, podeConfirmarPresenca: false }); }
    }
    return json(r, 404, { detail: 'Not Found' });
  });
  return reg;
}

/** Data e hora fixas no navegador (timers continuam reais). O "hoje" do calendário vem do fuso de Fortaleza. */
export async function relogio(page: Page, quando: Date = AGORA) {
  await page.clock.setFixedTime(quando);
}
