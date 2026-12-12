// 2026-12-12: o carrossel volta na /delivery/ como “Quem prova, entende.” (marca única Âmbar Café; a Roll deixou de
// ser operação à parte, mas os vídeos são da época dela e seguem como estão — falas originais, nada sintetizado).
// “Reações reais” (antes “Provou, conta”) — vídeos de criadores sobre a Roll (NUNCA apresentados como avaliação do Âmbar Brunch).
// Cortes contínuos, falas originais, sem palavrão e sem quadros de outro story (docs/content/INFLUENCIADORES.md).
// Todos autorizados pelo responsável do projeto em 2026-10-17. O card não mostra @ nem nome (o que o criador gravou no
// vídeo fica). Ordem (2026-10-18): o carrossel abre no 2º card, com um vizinho de cada lado — e o 2º é o pistache de
// @dailysocass, o primeiro vídeo no centro de quem chega na seção. O do elevador é das mesmas meninas: os dois NUNCA ficam
// lado a lado, nem na volta do laço (último → primeiro) — posições 2 e 4 de 5, com outro criador entre eles dos dois lados
// (tests/e2e/carrossel.spec.ts confere).
// Legendas: .vtt ao lado do vídeo (public/media/video), revisadas a partir de três transcrições automáticas.

import { podeMostrar } from '../lib/conteudo';
import { video } from '../lib/media';

export interface VideoCriador {
  id: string;
  arquivo: string;                 // public/media/video/<arquivo>.web.mp4 (ver lib/media.ts → video())
  poster: string;                  // src/assets/media/…
  tag: string;
  descricao: string;               // rótulo acessível do vídeo
  autor?: string;                  // @ visível no próprio vídeo ou nos metadados
  quando?: string;
  formato: 'vertical' | 'horizontal';
  audio: boolean;                  // tem a voz do criador (botão de som); falso = arquivo sem faixa de áudio
  /** texto que os criadores escreveram no story FORA da janela do vídeo (sai no recorte; volta como texto do card) */
  legendaOriginal?: string[];
  autorizado: boolean;
}

export const criadores: { videos: VideoCriador[] } = {
  videos: [
    { id: 'IF-06b', arquivo: 'criador-magall-viciado', poster: 'criadores/criador-magall-viciado.webp', tag: 'viciado', descricao: 'criador falando para a câmera ao lado da caixa da Roll', autor: '@_magall', quando: 'set/2026', formato: 'vertical', audio: true, autorizado: true },
    // IF-05a (@dailysocass, pistache) voltou em 2026-10-18 a pedido do responsável, com a legenda e o “@roll.ofc” que a
    // criadora gravou no story; um trecho da fala tem o áudio silenciado (scripts/encode-influenciadores.mjs).
    // IF-06a (@_magall, close da caixa só com música) saiu na mesma rodada.
    { id: 'IF-05a', arquivo: 'criadora-dailysocass-pistache', poster: 'criadores/criadora-dailysocass-pistache.webp', tag: 'pistache', descricao: 'criadora em casa comendo um cinnamon roll de pistache da Roll', autor: '@dailysocass', formato: 'vertical', audio: true, autorizado: true },
    { id: 'IV-05', arquivo: 'roll-criadora-larizgomes', poster: 'roll/poster-criadora-larizgomes.webp', tag: 'provou a Roll', descricao: 'criadora provando um cinnamon roll de pistache da Roll', autor: '@larizgomes', quando: 'set/2026', formato: 'vertical', audio: true, autorizado: true },
    { id: 'IF-02a', arquivo: 'criador-elevador-abrindo', poster: 'criadores/criador-elevador-abrindo.webp', tag: 'taste test', descricao: 'criadora abrindo a caixa de cinnamon rolls no elevador', formato: 'vertical', audio: true, autorizado: true },
    // horizontal: o vídeo do grupo estava dentro de um story vertical; recortado só na janela do vídeo, sem zoom
    { id: 'IF-04a', arquivo: 'criadores-grupo-expectativa', poster: 'criadores/criadores-grupo-expectativa.webp', tag: 'primeira caixa', descricao: 'quatro amigos abrindo a caixa da Roll numa cozinha', formato: 'horizontal', audio: true, legendaOriginal: ['@roll.ofc', 'a gente tava tão ansioso', 'pra issoooooo 😍😍😍😍'], autorizado: true },
  ],
};

/**
 * Cortes novos do acervo (2026-12-12, scripts/provas-video.mjs) — SÓ NA PRÉVIA até o responsável confirmar a autorização
 * de cada pessoa. Os três vieram SEM faixa de áudio no download (o Instagram entrega o reel mudo quando a música é de
 * catálogo): ficam mudos, sem botão de som e sem fala inventada.
 */
const provasRevisao: VideoCriador[] = [
  { id: 'IG-DggP2Duu-S0', arquivo: 'revisao/criadores/prova-magall-2026', poster: 'revisao/criadores/prova-magall-2026.webp', tag: 'provou', descricao: 'criador provando um sanduíche no Âmbar Café (reel de 03/12)', autor: '@_magall', quando: 'dez/2026', formato: 'vertical', audio: false, autorizado: false },
  { id: 'IG-DgDh66QiYVZ', arquivo: 'revisao/criadores/prova-ragu', poster: 'revisao/criadores/prova-ragu.webp', tag: 'provou', descricao: 'cliente dando a primeira mordida no sanduíche de ragù', formato: 'vertical', audio: false, autorizado: false },
  { id: 'IG-DgktlWWxh6d', arquivo: 'revisao/criadores/prova-sanduiche', poster: 'revisao/criadores/prova-sanduiche.webp', tag: 'provou', descricao: 'cliente provando o sanduíche de steak', formato: 'vertical', audio: false, autorizado: false },
];

/**
 * Ordem do carrossel “Quem prova, entende.” (/delivery/): os autorizados primeiro (com voz), depois os da prévia.
 * Regra mantida: pistache (@dailysocass) e elevador (mesmas meninas) nunca lado a lado, nem na volta do laço — o
 * pistache fica em 2º (o central de quem chega) e o elevador em 4º, com outros entre eles dos dois lados.
 */
export function provasVisiveis(): VideoCriador[] {
  const autorizados = criadores.videos.filter((v) => podeMostrar(v.autorizado) && video(v.arquivo));
  const extras = provasRevisao.filter((v) => podeMostrar(v.autorizado) && video(v.arquivo));
  return [...autorizados, ...extras];
}
