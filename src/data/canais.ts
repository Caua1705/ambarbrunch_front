// Destinos comerciais do site num lugar só (2026-12-11): páginas, pedido no Rapidex, mapa e redes. Componentes nunca
// escrevem URL de canal à mão — importam daqui (e o WhatsApp, de data/whatsapp.ts).
import { visita } from './visita';

export const destinos = {
  inicio: '/',
  reservar: '/reservar/',
  /** direto na comanda (pula a capa e os ambientes) */
  formulario: '/reservar/#reservar',
  ambientes: '/reservar/#ambientes',
  cardapio: '/cardapio/',
  delivery: '/delivery/',
  eventos: '/eventos/',
  bio: '/bio/',
  visite: '/#visite',
  /** Catálogo online do Rapidex (delivery e retirada) — desde 14/12/2026 o site NÃO linka mais para ele (pedido só
   *  pelo WhatsApp); fica aqui só como referência para links de campanha. Antes (13/12) era o caminho secundário: o pedido principal vai
   *  ao WhatsApp do Âmbar conectado ao Rapidex (`whatsapp:delivery`, data/whatsapp.ts). O slug técnico “roll” continua enquanto este for o endereço válido do
   *  catálogo — a identidade pública é Âmbar Café. Links de campanha podem apontar direto para cá (sem passar pelo site).
   *  scripts/site.js acrescenta a origem da visita (utm_*) a todo link para este domínio (lib/medicao/utm.ts). */
  pedido: 'https://pederapidex.com/roll',
  mapa: visita.mapaUrl,
  instagram: visita.instagram.url,
} as const;

/** Menu principal — o mesmo no cabeçalho (desktop) e na folha do menu (celular). */
export const menuPrincipal = [
  { texto: 'Início', href: destinos.inicio, pagina: 'inicio' },
  { texto: 'Reservas', href: destinos.reservar, pagina: 'reservar' },
  { texto: 'Cardápio', href: destinos.cardapio, pagina: 'cardapio' },
  { texto: 'Delivery', href: destinos.delivery, pagina: 'delivery' },
  { texto: 'Eventos', href: destinos.eventos, pagina: 'eventos' },
  // Contato: o rodapé de cada página (endereço, horário, WhatsApp e Instagram)
  { texto: 'Contato', href: '#contato', pagina: 'contato' },
] as const;

export type PaginaSite = 'inicio' | 'reservar' | 'cardapio' | 'delivery' | 'eventos' | 'bio' | 'outra';

/**
 * Ação principal de cada página — UMA só, e ela mora no CABEÇALHO (components/v3/Cabecalho.astro), em qualquer largura.
 * Não existe botão flutuante na base da tela (2026-12-12, avaliação R1-02: o flutuante cobria texto, preço e o controle
 * dos vídeos). `curto` é o rótulo no celular estreito, onde logo + ação + menu dividem 320–480 px. `null` = nenhuma (bio).
 * Reservas: “Reservar agora” leva à comanda e some quando ela chega na tela (scripts/v3/acao.js).
 */
export const ctaFixo: Record<PaginaSite, { texto: string; curto: string; href: string; tipo: 'reserva' | 'orcamento' | 'pedido' } | null> = {
  inicio: { texto: 'Reservar mesa', curto: 'Reservar', href: destinos.reservar, tipo: 'reserva' },
  reservar: { texto: 'Reservar agora', curto: 'Reservar', href: '#reservar', tipo: 'reserva' },
  cardapio: { texto: 'Reservar mesa', curto: 'Reservar', href: destinos.reservar, tipo: 'reserva' },
  delivery: { texto: 'Fazer pedido', curto: 'Fazer pedido', href: 'whatsapp:delivery', tipo: 'pedido' },
  eventos: { texto: 'Solicitar orçamento', curto: 'Orçamento', href: 'whatsapp:evento', tipo: 'orcamento' },
  bio: null,
  outra: { texto: 'Reservar mesa', curto: 'Reservar', href: destinos.reservar, tipo: 'reserva' },
};
