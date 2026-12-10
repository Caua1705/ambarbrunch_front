// Contrato do catálogo: o que o build aceita e o que recusa. Sem navegador e sem API.
import fs from 'node:fs';
import sharp from 'sharp';
import { test, expect } from '@playwright/test';
import { assinaturaCatalogo, formatarPreco, temCentavos, validarCatalogo } from '../src/lib/cardapio/contrato';
import { FOTOS_PRODUTO, montarCardapio } from '../src/data/cardapio';

const item = (id: string, nome: string, preco_centavos: number, ordem = 1) => ({ id, nome, descricao: null, preco_centavos, disponivel: true, imagem: null, ordem });
const base = () => ({
  versao: 'teste', atualizado_em: null,
  categorias: [
    { id: 'cinnamon_rolls', nome: 'Cinnamon Rolls', observacao: null, ordem: 2, itens: [
      item('cinnamon_rolls.tradicional', 'Tradicional', 1800, 1), item('cinnamon_rolls.red_velvet', 'Red Velvet', 2500, 2), item('cinnamon_rolls.caramelo_salgado', 'Caramelo Salgado', 2300, 3),
    ] },
    { id: 'cafes', nome: 'Cafés', observacao: null, ordem: 1, itens: [item('cafes.cafe_coado', 'Café coado', 600)] },
  ],
  adicionais: [{ id: 'extras', nome: 'Extras', observacao: null, aplicavel_a: [], itens: [{ id: 'extras.chantilly', nome: 'Chantilly', preco_centavos: 400 }] }],
});

/**
 * Catálogo com um produto para cada foto do site (FOTOS_PRODUTO), além dos de base(). montarCardapio recusa foto órfã antes de olhar o resto,
 * então os testes dele precisam de um catálogo que cubra todas as fotos — senão a recusa esperada nunca é alcançada (os dois testes abaixo
 * falhavam desde 6/11 por isso: base() parou em 4 produtos e as fotos cobrem o cardápio inteiro). Deriva das fotos: acompanha o cardápio.
 */
const completo = () => {
  const b = base();
  for (const id of Object.keys(FOTOS_PRODUTO)) {
    const categoria = id.split('.')[0];
    let c = b.categorias.find((k) => k.id === categoria);
    if (!c) b.categorias.push(c = { id: categoria, nome: categoria, observacao: null, ordem: b.categorias.length + 1, itens: [] });
    if (!c.itens.some((i) => i.id === id)) c.itens.push(item(id, id, 1000, c.itens.length + 1));
  }
  return b;
};

test('aceita o formato do contrato e ordena por `ordem`', () => {
  expect(validarCatalogo(base()).categorias.map((c) => c.id)).toEqual(['cafes', 'cinnamon_rolls']);
});

const invalidos: [string, (b: ReturnType<typeof base>) => void][] = [
  ['preço em reais, com fração', (b) => { b.categorias[1].itens[0].preco_centavos = 6.5; }],
  ['preço zero', (b) => { b.categorias[1].itens[0].preco_centavos = 0; }],
  ['produto sem nome', (b) => { b.categorias[1].itens[0].nome = ' '; }],
  ['produto sem id', (b) => { (b.categorias[1].itens[0] as { id?: string }).id = undefined; }],
  ['id repetido', (b) => { b.categorias[1].itens[0].id = 'cinnamon_rolls.red_velvet'; }],
  ['categoria vazia', (b) => { b.categorias[1].itens = []; }],
  ['sem categorias', (b) => { b.categorias = []; }],
  ['sem versão', (b) => { b.versao = ''; }],
];
for (const [nome, estraga] of invalidos) {
  test(`recusa: ${nome}`, () => {
    const b = base();
    estraga(b);
    expect(() => validarCatalogo(b)).toThrow(/Catálogo inválido/);
  });
}

test('preço: sem centavos quando a lista toda é inteira; com centavos em toda a lista se algum tiver', () => {
  expect(formatarPreco(600)).toBe('R$ 6');
  expect(formatarPreco(1943)).toBe('R$ 19,43');
  expect(formatarPreco(2500, temCentavos([{ preco_centavos: 2500 }, { preco_centavos: 2415 }]))).toBe('R$ 25,00');
  expect(formatarPreco(2505)).toBe('R$ 25,05');
});

test('assinatura muda com o preço e ignora a data da leitura', () => {
  const a = validarCatalogo(base());
  const data = validarCatalogo({ ...base(), atualizado_em: '2026-11-05T17:00:00Z' });
  const b = base();
  b.categorias[1].itens[0].preco_centavos = 1200;
  expect(assinaturaCatalogo(data)).toBe(assinaturaCatalogo(a));
  expect(assinaturaCatalogo(validarCatalogo(b))).not.toBe(assinaturaCatalogo(a));
  // a foto não sai no PDF: aprovar a da Eyemobile no painel não pede PDF novo
  const comFoto = base();
  (comFoto.categorias[1].itens[0] as { imagem?: string | null }).imagem = 'https://api.ambarbrunch.com/cardapio/fotos/x/512.webp';
  expect(assinaturaCatalogo(validarCatalogo(comFoto))).toBe(assinaturaCatalogo(a));
});

test('categoria sem apresentação no site e foto de produto que saiu do catálogo derrubam o build', () => {
  // o catálogo que cobre todas as fotos monta: as duas recusas abaixo vêm só do que cada caso estraga
  expect(montarCardapio(validarCatalogo(completo())).comer.length).toBeGreaterThan(0);
  const comNova = completo();
  comNova.categorias.push({ id: 'nova', nome: 'Nova', observacao: null, ordem: 99, itens: [item('nova.x', 'X', 100)] });
  expect(() => montarCardapio(validarCatalogo(comNova))).toThrow(/Categoria sem apresentação no site: nova/);
  const semFoto = completo();
  const rolls = semFoto.categorias.find((c) => c.id === 'cinnamon_rolls')!;
  rolls.itens = rolls.itens.filter((i) => i.id !== 'cinnamon_rolls.tradicional');
  expect(() => montarCardapio(validarCatalogo(semFoto))).toThrow(/Foto de produto que não existe no catálogo: cinnamon_rolls\.tradicional\./);
});

test('adicionais sem categoria definida ficam em bebidas, sem prometer por produto', () => {
  const { adicionaisBebidas, beber } = montarCardapio(validarCatalogo(completo()));
  expect(adicionaisBebidas.map((a) => a.id)).toEqual(['extras']);
  expect(beber.flatMap((c) => c.adicionais)).toEqual([]);
});

test('imagens do cardápio: cada produto tem o par miniatura 320 × 320 e ampliada, da mesma base', async () => {
  for (const [id, f] of Object.entries(FOTOS_PRODUTO)) {
    expect(f.ampliada, id).toBe(f.src.replace('/miniaturas/', '/modal/'));
    const mini = await sharp(`src/assets/media/${f.src}`).metadata();
    expect([mini.width, mini.height, mini.format], id).toEqual([320, 320, 'webp']);
    const grande = await sharp(`src/assets/media/${f.ampliada}`).metadata();
    expect(grande.format, id).toBe('webp');
    expect(grande.width, id).toBeGreaterThanOrEqual(488);
    expect(fs.statSync(`src/assets/media/${f.src}`).size, id).toBeLessThan(40 * 1024);
  }
});
