// WhatsApp oficial do Âmbar no site (2026-12-02, pedido do responsável): um link por contexto, sempre o número oficial
// (visita.whatsapp) e uma mensagem pré-preenchida que diz de onde a pessoa veio.
// As frases foram conferidas contra o roteamento do pré-atendimento (giardini_back, atendimento/conhecimento.py `ROTAS`):
//  - evento: “evento” cai na rota "evento" → o robô pergunta data/horário, pessoas e tipo e passa para a equipe;
//  - reserva: “dúvida sobre reservas” NÃO casa com a rota "reserva" (que só devolve o link do site — quem veio do site
//    pedindo ajuda voltaria para o mesmo lugar) nem com "consulta_reserva": a dúvida segue para a conversa;
//  - geral: conversa comum.
// Nada aqui leva dado da pessoa: só o texto fixo de cada contexto.
import { visita } from './visita';

export type ContextoWhatsApp = 'geral' | 'reserva' | 'evento';

export const mensagensWhatsApp: Record<ContextoWhatsApp, string> = {
  geral: 'Olá! Vim pelo site do Âmbar e gostaria de tirar uma dúvida.',
  reserva: 'Olá! Vim pelo site do Âmbar e tenho uma dúvida sobre reservas.',
  evento: 'Olá! Vim pelo site do Âmbar e gostaria de solicitar um orçamento para um evento.',
};

/** https://wa.me/5585958550369?text=… — o mesmo formato abre o app no Android e no iOS e o WhatsApp Web no computador. */
export const linkWhatsApp = (contexto: ContextoWhatsApp) => `${visita.whatsapp.url}?text=${encodeURIComponent(mensagensWhatsApp[contexto])}`;
