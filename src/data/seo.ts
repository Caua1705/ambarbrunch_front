// SEO local (2026-10-30): o que os buscadores leem do café — nome, endereço, horário e links — num lugar só, a partir
// dos dados oficiais de visita (src/data/visita.ts). Nunca inventar: o que não foi confirmado (telefone público,
// coordenadas, faixa de preço, link do Perfil da Empresa no Google) fica de fora até existir.
// O NOME tem de ser escrito igual ao do Perfil da Empresa no Google (Maps): NAP igual em todo lugar.
// O horário é o divulgado no site (visita.horarios) e pela Júlia; mudou lá, muda aqui e no Perfil da Empresa.
import { getImage } from 'astro:assets';
import { visita } from './visita';
import { imagem } from '../lib/media';
import type { Cardapio } from './cardapio';

export const SITE = `https://${visita.dominio}`;

export const seo = {
  // 2026-12-09 (finalização Âmbar × Roll, pedido do dono): marca comercial diurna “Roll Café”. NAP: publicar JUNTO com a troca do
  // nome no Perfil da Empresa no Google (conta externa, feita pelo dono) — até lá o Google diz “Âmbar” (pedido em 30/10/2026).
  nome: 'Roll Café',
  // continuidade da busca: os nomes anteriores (o domínio, o Instagram e o logo ainda dizem “âmbar café & brunch”)
  nomesAlternativos: ['Âmbar', 'Âmbar Café', 'Âmbar Brunch', 'Âmbar Café & Brunch'],
  /** Título e descrição da home: o que aparece no resultado do Google (com “cafeteria” e “brunch”, o que se busca). */
  titulo: 'Roll Café — cafeteria e brunch no Meireles, Fortaleza',
  // 2026-12-03: o que as pessoas buscam sem saber o nome — café da manhã, brunch, cinnamon rolls, jardim — em frases reais
  descricao: 'Cafeteria e brunch no Meireles, em Fortaleza: café da manhã, brunch e os cinnamon rolls da Roll, no salão ou no jardim. Terça a domingo, 07h30–18h.',
  endereco: {
    rua: visita.endereco,
    bairro: 'Meireles',
    cidade: 'Fortaleza',
    uf: 'CE',
    // CEP da Receita Federal (src/data/privacidade.ts, conferido em 29/10/2026)
    cep: '60160-130',
  },
  // mesmo horário de visita.horarios (“Terça a domingo, 07h30 às 18h”; segunda fechado)
  abre: '07:30',
  fecha: '18:00',
  cozinha: ['Brunch', 'Café da manhã', 'Cafeteria', 'Café', 'Cinnamon rolls'],
  /** Telefone público: o WhatsApp oficial (visita.whatsapp) — desde 08/12/2026 o número único da Roll Café. */
  telefone: '+55 85 95855-1280',
  /** O que existe de fato no café (data/ambientes.ts) — vale para “cafeteria com jardim”, sem inventar capacidade. */
  espacos: ['Jardim', 'Salão principal', 'Lounge', 'Sala privativa'],
  /** Página da reserva (uma ação do Google “Reservar” pode apontar para cá). */
  reservar: `${SITE}/reservar/`,
  // sameAs = o mesmo negócio em outro lugar: o Instagram do café (o da Roll, marca dos cinnamon rolls, fica de fora)
  perfis: [visita.instagram.url],
} as const;

// Segunda-feira fechado: fica fora da lista (schema.org: dia ausente = fechado).
const DIAS = ['Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/**
 * Dados estruturados (schema.org, JSON-LD) da home: o café como negócio local (CafeOrCoffeeShop) e o site.
 * `capa` e `logo`: URLs absolutas geradas no build (imagensSeo).
 */
export function dadosEstruturados({ capa, logo }: { capa?: string; logo?: string }) {
  const e = seo.endereco;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CafeOrCoffeeShop',
        '@id': `${SITE}/#cafe`,
        name: seo.nome,
        alternateName: seo.nomesAlternativos,
        description: seo.descricao,
        url: `${SITE}/`,
        image: capa,
        logo,
        address: {
          '@type': 'PostalAddress',
          streetAddress: e.rua,
          addressLocality: e.cidade,
          addressRegion: e.uf,
          postalCode: e.cep,
          addressCountry: 'BR',
        },
        areaServed: { '@type': 'City', name: `${e.cidade} - ${e.uf}` },
        openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: DIAS, opens: seo.abre, closes: seo.fecha }],
        servesCuisine: seo.cozinha,
        telephone: seo.telefone,
        hasMenu: `${SITE}/cardapio/`,
        amenityFeature: seo.espacos.map((name) => ({ '@type': 'LocationFeatureSpecification', name, value: true })),
        currenciesAccepted: 'BRL',
        acceptsReservations: true,
        potentialAction: {
          '@type': 'ReserveAction',
          target: { '@type': 'EntryPoint', urlTemplate: seo.reservar, inLanguage: 'pt-BR', actionPlatform: ['http://schema.org/DesktopWebPlatform', 'http://schema.org/MobileWebPlatform'] },
          result: { '@type': 'FoodEstablishmentReservation', name: 'Reserva de mesa' },
        },
        sameAs: seo.perfis,
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE}/#site`,
        name: seo.nome,
        alternateName: seo.nomesAlternativos,
        url: `${SITE}/`,
        inLanguage: 'pt-BR',
        publisher: { '@id': `${SITE}/#cafe` },
      },
    ],
  };
}

/** JSON-LD seguro dentro de <script>: “<” escapado, nada fecha a tag antes da hora. */
export const jsonLd = (dados: unknown) => JSON.stringify(dados).replace(/</g, '\\u003c');

/**
 * Imagens para buscadores e compartilhamento, geradas no build (URLs absolutas no domínio oficial): a capa (salão
 * principal recortado em 1200 × 630, para og:image e o JSON-LD) e o logo em 512 px. `undefined` se o arquivo faltar.
 */
export async function imagensSeo() {
  const salao = imagem('ambientes/salao-principal.webp');
  const logo = imagem('brand/logo-ambar.png');
  const abs = (src: string) => new URL(src, SITE).href;
  return {
    capa: salao && abs((await getImage({ src: salao, width: 1200, height: 630, fit: 'cover', position: 'center', format: 'jpg', quality: 80 })).src),
    logo: logo && abs((await getImage({ src: logo, width: 512, format: 'png' })).src),
  };
}

/** Dados estruturados do cardápio (/cardapio/): as seções e os preços do catálogo oficial, ligados ao café da home. */
export function menuEstruturado({ comer, beber }: Cardapio) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Menu',
    '@id': `${SITE}/cardapio/#cardapio`,
    name: 'Cardápio da Roll Café',
    url: `${SITE}/cardapio/`,
    inLanguage: 'pt-BR',
    provider: { '@id': `${SITE}/#cafe` },
    hasMenuSection: [...comer, ...beber].map((c) => ({
      '@type': 'MenuSection',
      name: c.nome,
      hasMenuItem: c.produtos.map((p) => ({
        '@type': 'MenuItem',
        name: p.nome,
        ...(p.descricao ? { description: p.descricao } : {}),
        offers: { '@type': 'Offer', price: (p.precoCentavos / 100).toFixed(2), priceCurrency: 'BRL' },
      })),
    })),
  };
}
