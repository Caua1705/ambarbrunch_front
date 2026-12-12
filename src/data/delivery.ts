// Delivery do Âmbar Café (2026-12-11): a página /delivery/ se monta a partir daqui, sem redesenho a cada mudança.
//  - Nova categoria no Rapidex → um item a mais em `categorias` (com foto REAL do produto, em src/assets/media/delivery/).
//    `visivel: false` tira da página sem apagar.
//  - Lançamento ou campanha → um item em `destaques`, com data de fim; some sozinho depois dela.
// Nunca entram aqui preço, sabor, estoque ou horário: o catálogo oficial é o do Rapidex, e todo botão leva direto à loja
// (destinos.pedido). Só anunciar categoria que o Rapidex já vende.
import type { IdComposicao } from './videos';

export interface CategoriaDelivery {
  /** vai para a medição (utm_content=delivery_<id>) e para o id do card */
  id: string;
  nome: string;
  /** uma frase sobre o produto, sem preço, sabor do dia ou disponibilidade */
  texto: string;
  /** foto real, dentro de src/assets/media */
  foto: { src: string; alt: string };
  /** loop curto do produto (data/videos.ts, 2026-12-12); sem ele, fica a foto */
  video?: IdComposicao;
  visivel: boolean;
}

export interface DestaqueDelivery {
  id: string;
  /** etiqueta curta: “Novidade”, “Dezembro”… */
  selo: string;
  titulo: string;
  texto: string;
  foto: { src: string; alt: string };
  /** último dia no ar (AAAA-MM-DD, horário de Fortaleza) */
  ate: string;
}

export const categorias: CategoriaDelivery[] = [
  {
    id: 'sanduiches',
    nome: 'Sanduíches',
    texto: 'Tostados na hora, recheios da casa.',
    foto: { src: 'delivery/sanduiche-brie-blueberry.webp', alt: 'Sanduíche de brie e blueberry cortado ao meio, com mel por cima' },
    video: 'dlvSanduiches',
    visivel: true,
  },
  {
    id: 'cinnamon-rolls',
    nome: 'Cinnamon rolls',
    texto: 'Fermentação lenta, canela e glacê por cima.',
    foto: { src: 'delivery/rolls-red-velvet.webp', alt: 'Cinnamon rolls de red velvet com cobertura e gotas de chocolate branco' },
    video: 'dlvRolls',
    visivel: true,
  },
];

/** Destaques de lançamento ou campanha. Vazio fora de campanha: a seção nem aparece. */
export const destaques: DestaqueDelivery[] = [];

const hojeEmFortaleza = (hoje: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(hoje);

export const categoriasVisiveis = () => categorias.filter((c) => c.visivel);
export const destaquesVigentes = (hoje = new Date()) => destaques.filter((d) => hojeEmFortaleza(hoje) <= d.ate);

/** Nomes das categorias em lista corrida (“Sanduíches e cinnamon rolls”), para textos e SEO. */
export function categoriasEmTexto(): string {
  const nomes = categoriasVisiveis().map((c, i) => (i ? c.nome.toLowerCase() : c.nome));
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : (nomes[0] ?? '');
}
