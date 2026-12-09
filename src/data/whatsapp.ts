// WhatsApp oficial do Âmbar no site (2026-12-02, pedido do responsável): um link por contexto, sempre o número oficial
// (visita.whatsapp) e uma mensagem pré-preenchida que diz de onde a pessoa veio. Exceção: o contexto "roll" (2026-12-03)
// usa o WhatsApp oficial da Roll (roll.whatsapp), com a mensagem definida pelo responsável.
// As frases foram conferidas contra o roteamento do pré-atendimento (giardini_back, atendimento/conhecimento.py `ROTAS`):
//  - evento: “evento” cai na rota "evento" → o robô pergunta data/horário, pessoas e tipo e passa para a equipe;
//  - reserva: “dúvida sobre reservas” NÃO casa com a rota "reserva" (que só devolve o link do site — quem veio do site
//    pedindo ajuda voltaria para o mesmo lugar) nem com "consulta_reserva": a dúvida segue para a conversa;
//  - geral: conversa comum.
// Nada aqui leva dado da pessoa: só o texto fixo de cada contexto.
import { visita } from './visita';
import { roll } from './roll';

export type ContextoWhatsApp = 'geral' | 'reserva' | 'evento' | 'roll';

export const mensagensWhatsApp: Record<ContextoWhatsApp, string> = {
  geral: 'Olá! Vim pelo site do Âmbar Café e gostaria de tirar uma dúvida.',
  reserva: 'Olá! Vim pelo site do Âmbar Café e tenho uma dúvida sobre reservas.',
  evento: 'Olá! Vim pelo site do Âmbar Café e gostaria de solicitar um orçamento para um evento.',
  roll: 'Olá! Gostaria de conhecer os sabores disponíveis da Roll e fazer um pedido.',
};

/** de quem é o número de cada contexto: o do Âmbar ou o da Roll (a medição separa os dois, components/Medicao.astro) */
export const marcaWhatsApp = (contexto: ContextoWhatsApp) => (contexto === 'roll' ? 'roll' : 'ambar');

/** https://wa.me/5585958550369?text=… — o mesmo formato abre o app no Android e no iOS e o WhatsApp Web no computador. */
export const linkWhatsApp = (contexto: ContextoWhatsApp) => `${marcaWhatsApp(contexto) === 'roll' ? roll.whatsapp.url : visita.whatsapp.url}?text=${encodeURIComponent(mensagensWhatsApp[contexto])}`;
