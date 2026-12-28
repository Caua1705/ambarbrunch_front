// V4 “A luz da casa” (2026-12-27): textos e mídias que só existem no novo desenho. O que já tinha dono continua nele:
// destinos (canais.ts), WhatsApp (whatsapp.ts), ambientes e capacidades (ambientes.ts), menu de eventos (eventos.ts).
// Só fatos da casa: nada de preço, prêmio, sabor ou benefício escrito aqui.
import { ambientes, listaAmbientes } from './ambientes';

export const manifesto = {
  titulo: 'Uma casa cor de terra, com jardim, livros e um piano no andar de cima.',
  texto: 'O dia começa às 07h30 e a mesa é sua até as 18h, de terça a domingo.',
};

/** Índice da cozinha (home): cada linha leva à categoria do cardápio; as fotos são da casa. */
export const cozinha = {
  titulo: 'O que sai da cozinha',
  principal: { foto: 'v4/fotos/croissant-luz.webp', alt: 'Croissant recheado com presunto e queijo, com pistache por cima, num prato claro sobre veludo verde cortado pelo sol' },
  itens: [
    { nome: 'Croissants', ancora: 'croissants', foto: 'v4/fotos/croissant-luz.webp', alt: 'Croissant recheado, com pistache por cima, na luz da janela' },
    { nome: 'Brunchs', ancora: 'brunchs', foto: 'v4/fotos/brunch-ovos.webp', alt: 'Prato de brunch com ovos, servido em mesa de madeira' },
    { nome: 'Sanduíches', ancora: 'sanduiches', foto: 'v4/fotos/tostado.webp', alt: 'Sanduíche tostado com folhas verdes, sobre papel, num prato azulado' },
    { nome: 'Bowls', ancora: 'bowls', foto: 'v4/fotos/bowl.webp', alt: 'Bowl servido na mesa do café' },
    { nome: 'Cheesecakes', ancora: 'cheesecakes', foto: 'v4/fotos/cheesecake.webp', alt: 'Fatia de cheesecake com cobertura de biscoito' },
    { nome: 'Cinnamon rolls', ancora: 'rolls', foto: 'v4/fotos/rolls-caramelo.webp', alt: 'Bandeja de cinnamon rolls com cobertura de caramelo e biscoito' },
    { nome: 'Cafés', ancora: 'cafes', foto: 'v4/fotos/graos.webp', alt: 'Grãos de café torrados, de perto' },
  ],
};

/** Os quatro ambientes, na ordem de quem entra. Fotos do acervo da casa (Drive “Conteúdos Âmbar”). */
const fotos: Record<string, { foto: string; alt: string; ponto?: string }> = {
  jardim: { foto: 'v4/fotos/jardim-copa.webp', alt: 'Jardim do Âmbar com mesas e cadeiras de madeira sob a copa verde e o telhado de barro', ponto: '38% 60%' },
  salao: { foto: 'v4/fotos/salao-jardim.webp', alt: 'Salão de parede terracota com duas poltronas e janelas abertas para o jardim', ponto: '46% 60%' },
  lounge: { foto: ambientes.lounge.foto, alt: ambientes.lounge.alt },
  privativa: { foto: 'v4/fotos/privativa.webp', alt: 'Sala privativa com sofá em L, quadros de paisagem e piano de madeira', ponto: '70% 60%' },
};
export const lugares = listaAmbientes.map((a) => ({ ...a, ...fotos[a.id] }));

export const historia = {
  titulo: 'Já fomos Giardini.',
  texto: 'Mudou o nome. Ficaram o jardim, os livros e o piano.',
  foto: { src: 'v4/fotos/livros.webp', alt: 'Estante de livros na entrada do salão claro, com mesas e o sofá de veludo verde ao fundo' },
};

/** Aberturas em tela cheia (components/v4/Abertura.astro). `prazo`: quanto se espera o filme começar antes de abrir a página. */
export const aberturas = {
  home: { prazo: 1800, alt: 'Croissant com mel num prato escuro e uma xícara de café sobre a mesa de madeira; ao lado, o nome Âmbar escrito em mel' },
  reservas: { prazo: 1400, alt: 'Mesa para dois posta diante da parede terracota, com dois cafés, um croissant e um cartão do Âmbar, na luz da tarde' },
  delivery: { prazo: 1400, alt: 'Pedido pronto no balcão: sacola de papel lacrada com o nome Âmbar, copo de café, caixa e croissant' },
  eventos: { prazo: 1400, alt: 'Mesa longa posta para um grupo, vista de cima: caminho de linho, pratos, croissants, cafés e plantas' },
} as const;
export type IdAbertura = keyof typeof aberturas;
/** Quando vale o filme deitado. A mesma condição escolhe o vídeo, o último quadro e a composição da capa. */
export const LADO = '(min-width: 640px) and (min-aspect-ratio: 1/1)';

/** Filmes que tocam dentro da página, sem tela cheia. */
export const filmes = {
  leite: { retrato: 'cafe', paisagem: 'cafe', alt: 'Leite vaporizado desenhando uma folha no café, visto de cima, numa mesa cor de vinho com o nome Âmbar' },
} as const;
export type IdFilme = keyof typeof filmes;
