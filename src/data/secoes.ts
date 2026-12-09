// Títulos e subtítulos das seções da homepage — copies finais aprovadas (2026-10-17). Ordem = ordem da página.
// `linhas` = linhas do mega título (a 2ª vai para a direita, salvo `direita`); `sub` = subtítulo manuscrito (scribble).
// 2026-12-02: saíram “O Âmbar agora é brunch” e “Café + Roll”; Reações reais sobe para logo depois da abertura e entra
// Eventos e celebrações antes do rodapé.
export const secoes = {
  hero: { linhas: ['Café,', 'brunch', '& rolls'] },
  // título definitivo (2026-10-18): REAÇÕES REAIS — o id da âncora continua #quem-provou (links e testes)
  provou: { id: 'quem-provou', linhas: ['Reações', 'reais'], sub: 'Reviews reais de quem provou a Roll.' },
  // 2026-12-02: a variedade da casa em atalhos para as categorias do cardápio (âncoras de /cardapio/, data/cardapio.ts)
  mesa: {
    id: 'gastronomia', linhas: ['Para', 'sua mesa'], sub: 'do brunch ao café gelado',
    atalhos: [
      { texto: 'Brunchs', ancora: 'brunchs' }, { texto: 'Croissants', ancora: 'croissants' }, { texto: 'Sanduíches', ancora: 'sanduiches' },
      { texto: 'Bowls', ancora: 'bowls' }, { texto: 'Cheesecakes', ancora: 'cheesecakes' }, { texto: 'Cinnamon rolls', ancora: 'rolls' },
      { texto: 'Cafés', ancora: 'cafes' },
    ],
  },
  fornada: { id: 'roll', linhas: ['Direto da', 'fornada'], sub: 'Da massa à primeira mordida.' },
  lugar: { id: 'ambientes', linhas: ['Escolha', 'seu lugar'], sub: 'cada canto, um clima' },
  reserva: { id: 'reservar', linhas: ['Reserve', 'sua mesa'], sub: 'Seu próximo encontro começa aqui.' },
  // 2026-12-02: aniversários, confraternizações, chás de bebê, reuniões e eventos particulares → orçamento pelo WhatsApp
  eventos: { id: 'eventos', linhas: ['Eventos', 'na Roll Café'], sub: 'e celebrações do seu jeito' },
  // 2026-10-20: convite curto ao Clube Âmbar (a página completa é /clube/)
  clube: { id: 'clube', linhas: ['Clube', 'Âmbar'], sub: 'pra quem faz do Âmbar um hábito' },
} as const;
