// WhatsApp do Âmbar Café no site — ÚNICO lugar com números e mensagens (2026-12-11, nova experiência digital).
// Um link por contexto, sempre com a mensagem pré-preenchida daquele contexto (nunca a genérica em tudo).
// Nada aqui leva dado da pessoa: só o texto fixo de cada contexto.
//
// Números hoje (dono, 10/12/2026):
//  - `ambar`  (85) 95855-0369: o número original do Âmbar — atendimento, reservas, eventos e cardápio presencial;
//  - `rapidex` (85) 95855-1280: o número conectado ao Rapidex (pedidos do delivery).
// A migração para UM número comercial “Âmbar Café” no Rapidex está em andamento. A troca definitiva só acontece depois
// de confirmado que o Rapidex está pronto e que as confirmações e os lembretes de reserva saem pelo número escolhido.
// Para trocar: preencher NUMERO_UNICO com 'ambar' ou 'rapidex' (ou mudar o número em NUMEROS). Nenhum componente tem
// número próprio: todos passam por linkWhatsApp() (components/WhatsApp.astro, rodapé, bio).
//
// Frases conferidas contra o roteamento do pré-atendimento (giardini_back, atendimento/conhecimento.py `ROTAS`):
// “eventos e confraternizações” cai na rota "evento" (o robô pergunta data, pessoas e tipo e passa para a equipe);
// “dúvida sobre reservas” não casa com a rota "reserva" (que só devolveria o link do site) e segue para a conversa.

export const NUMEROS = {
  ambar: { numero: '(85) 95855-0369', e164: '5585958550369' },
  rapidex: { numero: '(85) 95855-1280', e164: '5585958551280' },
} as const;
export type LinhaWhatsApp = keyof typeof NUMEROS;

/** null = cada contexto no número de hoje. Com o número único confirmado: 'ambar' ou 'rapidex' — vale para todos. */
export const NUMERO_UNICO: LinhaWhatsApp | null = null;

export type ContextoWhatsApp = 'geral' | 'reserva' | 'evento' | 'delivery' | 'cardapio';

export const mensagensWhatsApp: Record<ContextoWhatsApp, string> = {
  geral: 'Olá! Gostaria de informações sobre o Âmbar Café.',
  reserva: 'Olá! Gostaria de tirar uma dúvida sobre reservas de mesa.',
  evento: 'Olá! Gostaria de informações sobre eventos e confraternizações no Âmbar Café.',
  delivery: 'Olá! Gostaria de fazer um pedido no Âmbar Café.',
  cardapio: 'Olá! Gostaria de informações sobre o cardápio presencial do Âmbar Café.',
};

/** Número de cada contexto enquanto não há número único: o delivery fica com o do Rapidex, onde os pedidos são atendidos. */
const LINHA: Record<ContextoWhatsApp, LinhaWhatsApp> = { geral: 'ambar', reserva: 'ambar', evento: 'ambar', cardapio: 'ambar', delivery: 'rapidex' };

/** Linha (número) usada por um contexto — a medição a registra como `marca` (components/Medicao.astro). */
export const linhaWhatsApp = (contexto: ContextoWhatsApp): LinhaWhatsApp => NUMERO_UNICO ?? LINHA[contexto];

/** Número do atendimento geral, para exibir (rodapé, Visite). */
export const numeroPrincipal = NUMEROS[linhaWhatsApp('geral')];

/** https://wa.me/55…?text=… — o mesmo formato abre o app no Android e no iOS e o WhatsApp Web no computador. */
export const linkWhatsApp = (contexto: ContextoWhatsApp) =>
  `https://wa.me/${NUMEROS[linhaWhatsApp(contexto)].e164}?text=${encodeURIComponent(mensagensWhatsApp[contexto])}`;
