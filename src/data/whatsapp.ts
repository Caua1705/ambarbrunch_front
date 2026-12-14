// WhatsApp do Âmbar Café no site — ÚNICO lugar com o número e as mensagens (2026-12-11, nova experiência digital).
// Um link por contexto, sempre com a mensagem pré-preenchida daquele contexto (nunca a genérica em tudo).
// Nada aqui leva dado da pessoa: só o texto fixo de cada contexto.
//
// 13/12/2026 (decisão definitiva do dono): UM número comercial para tudo — (85) 95855-1280, o WhatsApp oficial do Âmbar
// Café conectado ao Rapidex. Pedidos, reservas, eventos, dúvidas e a ajuda com uma reserva existente vão para ele; o que
// muda é só a mensagem de cada contexto. O número antigo (85) 95855-0369 deixou de ser destino comercial do site.
// Nenhum componente tem número próprio: todos passam por linkWhatsApp() (components/WhatsApp.astro, rodapé, bio, menu,
// /delivery/, /eventos/, gerenciar reserva); dados estruturados (seo.ts) e política (privacidade.ts) leem NUMERO daqui.

export const NUMERO = {
  /** como aparece no site (rodapé, política) */
  numero: '(85) 95855-1280',
  /** wa.me */
  e164: '5585958551280',
  /** dados estruturados (schema.org telephone) */
  internacional: '+55 85 95855-1280',
} as const;

export type ContextoWhatsApp = 'geral' | 'reserva' | 'gerenciar' | 'evento' | 'menu60' | 'delivery' | 'cardapio';

export const mensagensWhatsApp: Record<ContextoWhatsApp, string> = {
  geral: 'Olá! Gostaria de informações sobre o Âmbar Café.',
  reserva: 'Olá! Gostaria de informações sobre reservas no Âmbar Café.',
  /** ajuda humana com uma reserva que já existe (página /reservar/gerenciar/) */
  gerenciar: 'Olá! Preciso de ajuda com uma reserva existente.',
  evento: 'Olá! Gostaria de informações sobre confraternizações no Âmbar Café.',
  /** “Consultar disponibilidade” do menu especial de confraternizações (/eventos/) */
  menu60: 'Olá! Gostaria de informações sobre o menu de confraternizações do Âmbar Café.',
  /** 14/12/2026 (dono): o pedido abre o atendimento do Rapidex com esta frase exata */
  delivery: 'Quero fazer um pedido',
  cardapio: 'Olá! Gostaria de informações sobre o cardápio presencial do Âmbar Café.',
};

/** Linha do número, registrada pela medição como `marca` (components/Medicao.astro). Número único desde 13/12/2026:
 *  sempre 'ambar' — o que separa pedido, reserva e evento nos relatórios é o contexto (data-wa), não o número. */
export const linhaWhatsApp = (_contexto: ContextoWhatsApp): 'ambar' => 'ambar';

/** https://wa.me/55…?text=… — o mesmo formato abre o app no Android e no iOS e o WhatsApp Web no computador. */
export const linkWhatsApp = (contexto: ContextoWhatsApp) =>
  `https://wa.me/${NUMERO.e164}?text=${encodeURIComponent(mensagensWhatsApp[contexto])}`;
