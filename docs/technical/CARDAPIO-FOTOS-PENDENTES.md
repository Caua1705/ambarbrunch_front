# Cardápio: imagens que faltam

Catálogo 2026-11-08.1: 57 produtos, 53 com imagem e 4 sem. Sem imagem, a linha mantém o ícone da categoria e o modal mostra só nome, descrição e preço.

| Categoria | Produtos | Com imagem | Faltam |
|---|---|---:|---:|
| Croissants | 5 | 5 | 0 |
| Brunchs | 4 | 4 | 0 |
| Sanduíches | 4 | 4 | 0 |
| Bowls | 4 | 4 | 0 |
| Cheesecakes | 7 | 7 | 0 |
| Cinnamon Rolls | 5 | 5 | 0 |
| Cafés | 11 | 11 | 0 |
| Sucos | 6 | 6 | 0 |
| Cafés gelados | 6 | 6 | 0 |
| Outras bebidas | 6 | 2 | 4 |

## Pendentes: refrigerantes

| Produto | id no catálogo |
|---|---|
| Coca-Cola | `outras_bebidas.coca_cola` |
| Coca-Cola Zero | `outras_bebidas.coca_cola_zero` |
| Guaraná | `outras_bebidas.guarana` |
| Guaraná Zero | `outras_bebidas.guarana_zero` |

O catálogo só traz o nome: não informa marca do Guaraná, volume nem embalagem. As imagens geradas por IA têm rótulos deformados ou não confiáveis e **não devem ser publicadas**. Em 6/11/2026 não foi
encontrado banco oficial da Coca-Cola Brasil nem da Ambev com autorização de uso comercial, e imagens de bancos de terceiros têm licenças próprias. O caminho é uma destas opções:

- foto real das latas vendidas no Âmbar, tirada pela casa;
- arte oficial com autorização por escrito do fabricante ou do distribuidor.

## Como trocar ou acrescentar uma imagem

Cada produto usa um par com o mesmo nome, saído da mesma imagem-base:

- `src/assets/media/cardapio/modal/<categoria>/<produto>.webp`: imagem ampliada, de preferência 1200 × 900 px (4:3), com o produto inteiro e centralizado;
- `src/assets/media/cardapio/miniaturas/<categoria>/<produto>.webp`: recorte quadrado de 320 × 320 px.

Depois, acrescentar o id em `FOTOS_PRODUTO` (`src/data/cardapio.ts`), com `real` ou `ilustrativa`. O build gera AVIF e WebP nos tamanhos da página. Nunca ampliar um arquivo pequeno: use uma imagem maior.

## Imagens de origem

| Origem | Quantidade | Onde |
|---|---:|---|
| `rolls_cardapio_ambar_webp.zip`, enviado pelo responsável em 12/11/2026 (1000 × 1000, roll inteiro em fundo branco) | 1 | `cinnamon-rolls/tradicional.webp` |
| Imagens de IA (ChatGPT, 1254 × 1254) enviadas pelo responsável em 9/12/2026, para os sabores do catálogo 2026-12-09.1 | 4 | `cinnamon-rolls/` (Red Velvet, Caramelo Salgado, Pistache e Geleia de Frutas Vermelhas, Box 4 Sabores) |
| `Ambar_Fotos_Finais_Home_e_11_Pendentes_2026-11-06.zip` (IA), revisado item a item | 7 | brunchs, sanduíches, Expresso duplo e Retinol |
| Recriada por IA em 6/11/2026, a partir da descrição oficial, revisada item a item | 41 | demais produtos |
| Recriada por IA em 8/11/2026, quando o Antioxidant virou Vitalidade (beterraba, cenoura e laranja) | 1 | `sucos/vitalidade.webp` (id `sucos.antioxidant`) |

Imagem gerada por IA fica sempre como `ilustrativa`: não é foto do produto servido. Em 9/12/2026 os Cinnamon Rolls passaram aos sabores da Eyemobile: Red Velvet, Caramelo Salgado, Pistache e Geleia de Frutas Vermelhas e Box 4 Sabores ganharam as imagens de IA enviadas pelo responsável (modal 1000 × 1000 e miniatura 320, a mesma imagem reduzida, sem recorte); saíram os arquivos de Mood Cheesecake, Kinder Bueno e Biscoff. O Tradicional segue com a imagem do zip de 12/11. As fotos originais da Roll seguem em `roll/`.

As 42 recriadas substituíram arquivos sem resolução para o modal: faixas de 768 × 260 px, recortes de 320 px e arquivos de 200 a 440 px. Os copos de Cafés gelados foram recriados a partir da arte do PDF do dono,
que tem cerca de 200 px por copo.

## A confirmar com a casa

- **Cheesecakes:** seis deles aparecem em fatia, como o ícone da categoria no PDF oficial. Desde o catálogo 2026-11-08.1 nenhum nome diz “(fatia)”: se algum for vendido de outro jeito, a imagem precisa mudar.
- **Maçã com Crumble:** a imagem mostra uma fatia de maçã com crumble, sem camada de cheesecake (a descrição oficial é “Geleia de maçã caramelizada e crumble crocante.”).
- **Água e Água com gás:** garrafas genéricas, sem rótulo: não mostram a marca vendida.
- **Copos de Cafés gelados:** a marca impressa foi reproduzida pelo gerador de imagem. Comparar com o logo oficial.
- **Cinnamon Rolls:** as imagens de 9/12 são de IA: conferir com a casa se coberturas e confeitos batem com o que é servido (os confeitos do Caramelo Salgado parecem de Natal).
