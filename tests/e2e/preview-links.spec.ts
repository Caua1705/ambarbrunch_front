// Preview no WhatsApp: as tags saem no HTML inicial, sem JavaScript, com URL absoluta do domínio oficial, e as imagens são públicas,
// em 1200 × 630 e leves. Lê a resposta crua, como o robô, com o User-Agent dele.
import { test, expect } from '@playwright/test';
import sharp from 'sharp';
import manifesto from '../../src/data/cardapio-pdf.json' with { type: 'json' };
import { validarCatalogo, assinaturaCatalogo } from '../../src/lib/cardapio/contrato';
import { lerFonte } from '../../src/lib/cardapio/fonte';
const pdfConfere = (c: ReturnType<typeof validarCatalogo>) => assinaturaCatalogo(c) === manifesto.assinatura;

const ROBO = { 'User-Agent': 'WhatsApp/2.23.20.0 A' };
// 2026-12-14: títulos do refinamento final e artes -v3 (logo oficial sobre creme, sem Roll — scripts/gerar-previews.mjs)
const PAGINAS = [
  { rota: '/', titulo: 'Âmbar Café — Café, brunch e bons encontros', descricao: 'Cafeteria e brunch no Meireles, em Fortaleza: café da manhã, brunch e cinnamon rolls, no salão ou no jardim. Terça a domingo, 07h30–18h.', imagem: '/og/home-v3.jpg' },
  { rota: '/reservar/', titulo: 'Reserve sua mesa no Âmbar Café', descricao: 'Jardim, salão, lounge ou sala privativa: escolha seu lugar e reserve sua mesa.', imagem: '/og/reservar-v3.jpg' },
  { rota: '/cardapio/', titulo: 'Conheça o cardápio do Âmbar Café', descricao: 'Cafés, brunchs, croissants, sanduíches e cinnamon rolls. Confira o cardápio do Âmbar Café.', imagem: '/og/cardapio-v3.jpg' },
  { rota: '/eventos/', titulo: 'Confraternizações e eventos no Âmbar Café', descricao: 'Confraternizações, aniversários e encontros no Âmbar: quatro ambientes e menu especial. Peça seu orçamento.', imagem: '/og/eventos-v3.jpg' },
  // V3 (2026-12-12): o preview do delivery não cita mais o Rapidex (guia PAGINAS_E_CTAS: “sem explicar o Rapidex; entrega e
  // retirada em uma frase”) — texto novo em src/pages/delivery.astro; título, URL e arte são os mesmos
  { rota: '/delivery/', titulo: 'Peça suas delícias favoritas do Âmbar Café', descricao: 'O Âmbar, onde você estiver. Peça pelo WhatsApp, em casa ou para retirada.', imagem: '/og/delivery-v3.jpg' },
  { rota: '/bio/', titulo: 'Âmbar Café', descricao: 'Reservas, delivery, eventos e cardápio.', imagem: '/og/bio-v3.jpg' },
];

const meta = (html: string, nome: string) => {
  const m = new RegExp(`<meta[^>]*property="${nome}"[^>]*content="([^"]*)"`).exec(html);
  return m?.[1].replace(/&#38;|&amp;/g, '&');
};

for (const p of PAGINAS) {
  test(`${p.rota}: preview no HTML inicial, com imagem pública`, async ({ request }) => {
    const r = await request.get(p.rota, { headers: ROBO });
    expect(r.status()).toBe(200);
    const html = await r.text();
    expect(meta(html, 'og:title')).toBe(p.titulo);
    expect(meta(html, 'og:description')).toBe(p.descricao);
    expect(meta(html, 'og:url')).toBe(`https://ambarbrunch.com${p.rota}`);
    expect(meta(html, 'og:image')).toBe(`https://ambarbrunch.com${p.imagem}`);
    expect(meta(html, 'og:image:width')).toBe('1200');
    expect(meta(html, 'og:image:height')).toBe('630');
    expect(meta(html, 'og:image:type')).toBe('image/jpeg');
    // o robô lê só o começo da página
    expect(html.indexOf('og:image')).toBeLessThan(4_000);

    const imagem = await request.get(p.imagem, { headers: ROBO });
    expect(imagem.status()).toBe(200);
    expect(imagem.headers()['content-type']).toContain('image/jpeg');
    const corpo = await imagem.body();
    expect(corpo.length).toBeLessThan(300 * 1024);
    const { width, height } = await sharp(corpo).metadata();
    expect([width, height]).toEqual([1200, 630]);
  });
}

test('/cardapio: abre o PDF oficial em nova aba', async ({ page, request }) => {
  await page.goto('/cardapio/');
  await expect(page.getByRole('heading', { level: 1, name: 'Cardápio' })).toBeVisible();
  // sem PDF deste catálogo (aguarda aprovação do dono), o botão fica oculto — ver cardapio.spec.ts
  test.skip(!pdfConfere(validarCatalogo(await lerFonte())), 'PDF do catálogo vigente ainda não aprovado');
  const abrir = page.getByRole('link', { name: 'Abrir o PDF' }).first();
  await expect(abrir).toHaveAttribute('target', '_blank');
  const href = await abrir.getAttribute('href');
  await expect(page.getByRole('link', { name: 'Baixar em PDF' })).toHaveCount(0);
  const pdf = await request.get(href!);
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
});

test('robots.txt não bloqueia as páginas nem as imagens do preview', async ({ request }) => {
  const r = await request.get('/robots.txt');
  expect(r.status()).toBe(200);
  expect(await r.text()).not.toMatch(/Disallow: \/(cardapio|reservar|og)/);
});
