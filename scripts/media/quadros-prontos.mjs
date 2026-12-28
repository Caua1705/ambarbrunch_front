// Tamanhos prontos dos quadros usados em página renderizada no servidor (/cardapio/). Nas páginas pré-geradas o build já grava
// os tamanhos; no servidor eles seriam convertidos no primeiro acesso, e o visitante veria o fundo liso por segundos.
// Uso, sempre que o quadro final mudar: node scripts/media/quadros-prontos.mjs cardapio
import fs from 'node:fs';
import sharp from 'sharp';
const id = process.argv[2];
if (!id) throw new Error('informe o nome do filme, ex.: cardapio');
const destino = 'src/assets/quadros';
fs.mkdirSync(destino, { recursive: true });
// larguras e qualidade iguais às de components/v4/Quadro.astro e Abertura.astro
for (const [lado, larguras] of [['retrato', [480, 720, 960, 1080]], ['paisagem', [960, 1280, 1600, 1920]]]) {
  for (const w of larguras) for (const formato of ['avif', 'webp']) {
    const nome = `${id}-${lado}-fim`;
    await sharp(`src/assets/media/v4/filmes/${nome}.webp`).resize(w).toFormat(formato, { quality: 66 }).toFile(`${destino}/${nome}-${w}.${formato}`);
  }
}
