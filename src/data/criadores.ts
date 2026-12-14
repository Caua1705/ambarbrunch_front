// 2026-12-12: o carrossel volta na /delivery/ como “Quem prova, entende.” (marca única Âmbar Café; a Roll deixou de
// ser operação à parte, mas os vídeos são da época dela e seguem como estão — falas originais, nada sintetizado).
// “Reações reais” (antes “Provou, conta”) — vídeos de criadores sobre a Roll (NUNCA apresentados como avaliação do Âmbar Brunch).
// Cortes contínuos, falas originais, sem palavrão e sem quadros de outro story (docs/content/INFLUENCIADORES.md).
// Todos autorizados pelo responsável do projeto em 2026-10-17. O card não mostra @ nem nome (o que o criador gravou no
// vídeo fica).
// Ordem (2026-12-12, curadoria da V3 — docs/design/v3/MIDIA.md): no celular o carrossel abre no 2º card (um vizinho
// de cada lado) e, em tela larga, no 3º (dois de cada lado — scripts/v3/vitrine.js). Por isso o 2º e o 3º são os dois
// verticais de melhor definição, com fala clara para a câmera e legenda: @_magall e @larizgomes. O pistache de
// @dailysocass (que abria desde 2026-10-18) é um story gravado da tela, 398×654, com quadros repetidos de origem —
// continua no carrossel, mais adiante. Regra que não muda: o do elevador é das mesmas meninas do pistache, e os dois
// NUNCA ficam lado a lado, nem na volta do laço (último → primeiro) — tests/e2e/provas.spec.ts confere.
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

/**
 * Os cinco autorizados, na ORDEM DE PRODUÇÃO: elevador · magall (abre no celular) · lariz (abre em tela larga) ·
 * pistache · grupo. Elevador (1º) e pistache (4º) ficam separados, também na volta do laço (grupo → elevador).
 */
export const criadores: { videos: VideoCriador[] } = {
  videos: [
    { id: 'IF-02a', arquivo: 'criador-elevador-abrindo', poster: 'criadores/criador-elevador-abrindo.webp', tag: 'taste test', descricao: 'criadora abrindo a caixa de cinnamon rolls no elevador', formato: 'vertical', audio: true, autorizado: true },
    { id: 'IF-06b', arquivo: 'criador-magall-viciado', poster: 'criadores/criador-magall-viciado.webp', tag: 'viciado', descricao: 'criador falando para a câmera ao lado de uma caixa de cinnamon rolls', autor: '@_magall', quando: 'set/2026', formato: 'vertical', audio: true, autorizado: true },
    { id: 'IV-05', arquivo: 'roll-criadora-larizgomes', poster: 'roll/poster-criadora-larizgomes.webp', tag: 'provou a Roll', descricao: 'criadora provando um cinnamon roll de pistache da Roll', autor: '@larizgomes', quando: 'set/2026', formato: 'vertical', audio: true, autorizado: true },
    // IF-05a (@dailysocass, pistache) voltou em 2026-10-18 a pedido do responsável, com a legenda e o “@roll.ofc” que a
    // criadora gravou no story; um trecho da fala tem o áudio silenciado (scripts/encode-influenciadores.mjs).
    // IF-06a (@_magall, close da caixa só com música) saiu na mesma rodada.
    { id: 'IF-05a', arquivo: 'criadora-dailysocass-pistache', poster: 'criadores/criadora-dailysocass-pistache.webp', tag: 'pistache', descricao: 'criadora em casa comendo um cinnamon roll de pistache da Roll', autor: '@dailysocass', formato: 'vertical', audio: true, autorizado: true },
    // horizontal: o vídeo do grupo estava dentro de um story vertical; recortado só na janela do vídeo, sem zoom.
    { id: 'IF-04a', arquivo: 'criadores-grupo-expectativa', poster: 'criadores/criadores-grupo-expectativa.webp', tag: 'primeira caixa', descricao: 'quatro amigos abrindo uma caixa de cinnamon rolls numa cozinha', formato: 'horizontal', audio: true, legendaOriginal: ['@roll.ofc', 'a gente tava tão ansioso', 'pra issoooooo 😍😍😍😍'], autorizado: true },
  ],
};

/**
 * Cortes novos do acervo (2026-12-12, curadoria da V3 — scripts/video-v3.mjs traz os arquivos de revisao/provas) — SÓ NA
 * PRÉVIA até o responsável confirmar a autorização de cada pessoa. Quatro vieram SEM faixa de voz no download (o
 * Instagram entrega o reel mudo quando a música é de catálogo): ficam mudos, sem botão de som e sem fala inventada.
 * O de @larizgomes (mirtilo) é um trecho NOVO do reel de 04/09 e tem a voz dela — a criadora autorizou outro trecho, não
 * este; a fala ainda precisa ser ouvida por alguém e ganhar legenda antes de qualquer uso público.
 */
const provasRevisao: VideoCriador[] = [
  { id: 'IG-DggP2Duu-S0', arquivo: 'revisao/v3/provas/prova-magall-0312', poster: 'revisao/v3/provas/prova-magall-0312.webp', tag: 'provou', descricao: 'criador provando os sanduíches de ragù e de brie com blueberry no Âmbar Café (reel de 03/12)', autor: '@_magall', quando: 'dez/2026', formato: 'vertical', audio: false, autorizado: false },
  { id: 'IG-DgDh66QiYVZ', arquivo: 'revisao/v3/provas/prova-ragu', poster: 'revisao/v3/provas/prova-ragu.webp', tag: 'provou', descricao: 'cliente dando a primeira mordida no sanduíche de ragù', formato: 'vertical', audio: false, autorizado: false },
  { id: 'IG-DgktlWWxh6d', arquivo: 'revisao/v3/provas/prova-steak', poster: 'revisao/v3/provas/prova-steak.webp', tag: 'provou', descricao: 'cliente provando o sanduíche de steak', formato: 'vertical', audio: false, autorizado: false },
  { id: 'IG-DgsYvA0iGv7', arquivo: 'revisao/v3/provas/prova-croissant', poster: 'revisao/v3/provas/prova-croissant.webp', tag: 'provou', descricao: 'cliente no sofá do lounge tomando um café gelado e mordendo um croissant', quando: 'dez/2026', formato: 'vertical', audio: false, autorizado: false },
  { id: 'IG-Dc4TZTRtHO9', arquivo: 'revisao/v3/provas/prova-mirtilo', poster: 'revisao/v3/provas/prova-mirtilo.webp', tag: 'provou', descricao: 'criadora provando um cinnamon roll com cobertura de mirtilo e contando o que achou', autor: '@larizgomes', quando: 'set/2026', formato: 'vertical', audio: true, autorizado: false },
];

/**
 * Ordem da PRÉVIA com as dez peças (5 autorizadas + 5 pendentes): quem abre tem fala e legenda nas duas larguras
 * (magall no 2º, larizgomes no 3º); nenhum vídeo mudo abre nem encosta em outro mudo (mudos no 1º, 4º, 6º e 8º); os dois
 * cortes de um mesmo criador ficam afastados (magall 2 e 6, larizgomes 3 e 7) e pistache (5) × elevador (9) seguem
 * separados, também na volta do laço (grupo → ragù).
 */
const ORDEM_REVISAO = ['IG-DgDh66QiYVZ', 'IF-06b', 'IV-05', 'IG-DgktlWWxh6d', 'IF-05a', 'IG-DggP2Duu-S0', 'IG-Dc4TZTRtHO9', 'IG-DgsYvA0iGv7', 'IF-02a', 'IF-04a'];

/**
 * Carrossel “Quem prova, entende.” (/delivery/). Produção: os autorizados, na ordem acima. Prévia: a ordem de revisão,
 * quando as dez peças existem nesta máquina; faltando alguma, os autorizados na ordem de produção e, depois, o que houver.
 */
export function provasVisiveis(): VideoCriador[] {
  const visivel = (v: VideoCriador) => podeMostrar(v.autorizado) && !!video(v.arquivo);
  const autorizados = criadores.videos.filter(visivel);
  const todos = [...autorizados, ...provasRevisao.filter(visivel)];
  if (todos.length !== ORDEM_REVISAO.length) return todos;
  const ordenados = ORDEM_REVISAO.map((id) => todos.find((v) => v.id === id)).filter((v): v is VideoCriador => !!v);
  return ordenados.length === todos.length ? ordenados : todos;
}
