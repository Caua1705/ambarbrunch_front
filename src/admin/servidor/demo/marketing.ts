// DEMONSTRAÇÃO — Marketing (/admin/marketing/*), com poucos contatos FICTÍCIOS (nomes e telefones inventados, 555…).
// Mesmas regras do backend que a tela exercita: Gerente vê telefone mascarado e nome abreviado, sem ficha; público para a
// Meta só com autorização de anúncios; exportação registrada; campanha de WhatsApp só com modelo oficial.
import { ErroDemo, GERENCIA, ADMIN, resposta, type Rota } from './roteador';
import type { Papel } from '../../lib/sessao';

type Marca = 'ambar' | 'roll';
interface C { tel: string; nome: string; marca: Marca; origens: string[]; compras: number; valor: number; ultima: string | null; historico?: boolean; pub?: boolean; wa?: boolean; inferido?: boolean; conflito?: boolean; reservas?: number }

const CONTATOS: C[] = [
  { tel: '+5585955550101', nome: 'Ana Demonstração', marca: 'ambar', origens: ['cadastro', 'reserva', 'eyemobile'], compras: 3, valor: 312.4, ultima: '2026-11-28', wa: true, reservas: 2 },
  { tel: '+5585955550102', nome: 'Bruno Exemplo', marca: 'ambar', origens: ['reserva'], compras: 0, valor: 0, ultima: null, reservas: 1 },
  { tel: '+5585955550103', nome: 'Carla Fictícia', marca: 'ambar', origens: ['historico_giardini'], compras: 0, valor: 0, ultima: null },
  { tel: '+5585955550201', nome: 'Diego Teste', marca: 'roll', origens: ['rapidex', 'whatsapp_antigo_roll'], compras: 2, valor: 148, ultima: '2026-12-01', pub: true, inferido: true, conflito: true },
  { tel: '+5585955550202', nome: 'Elisa Modelo', marca: 'roll', origens: ['whatsapp_antigo_roll'], compras: 0, valor: 0, ultima: null, historico: true, inferido: true },
  { tel: '+5585955550203', nome: 'Fábio Amostra', marca: 'roll', origens: ['rapidex'], compras: 1, valor: 62.5, ultima: '2026-11-20' },
];
const PUBLICOS: { id: number; nome: string; descricao: string | null; marca: Marca; filtros: Record<string, unknown>; criado_em: string; arquivado?: boolean }[] = [];
const EXPORTACOES: { id: number; publico_id: number; publico: string; marca: Marca; elegiveis: number; exportados: number; excluidos: Record<string, number>; gerado_em: string }[] = [];
const CAMPANHAS: Record<string, unknown>[] = [];
const MODELOS = ['ambar_retomada_conversa', 'ambar_confirmacao_reserva'];

const mascarar = (t: string) => `${t.slice(0, 5)} •••• ${t.slice(-4)}`;
const abreviar = (n: string) => { const p = n.split(' '); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : n; };
const veContato = (papel: Papel) => papel === 'admin';
const marcaDe = (q: URLSearchParams): Marca => { const m = q.get('marca'); if (m !== 'ambar' && m !== 'roll') throw new ErroDemo(422, 'regra_violada', 'Marca inválida.'); return m; };
const comprador = (c: C) => c.compras > 0 || !!c.historico;

function saida(c: C, ve: boolean) {
  return {
    chave: ve ? c.tel : null, telefone: ve ? c.tel : mascarar(c.tel), telefone_mascarado: mascarar(c.tel), nome: ve ? c.nome : abreviar(c.nome),
    marca: c.marca, classificacao: comprador(c) ? 'cliente_comprador' : 'cliente', comprador_por: c.compras ? 'compra_registrada' : c.historico ? 'historico' : null,
    origens: c.origens, compras: c.compras, valor_compras: c.valor.toFixed(2), primeira_compra: c.ultima, ultima_compra: c.ultima, recorrente: c.compras >= 2,
    reservas: c.reservas ?? 0, nono_digito_inferido: !!c.inferido, conflitos: c.conflito ? ['vinculo_por_nono_digito_inferido'] : [],
    permissoes: { whatsapp_marketing: !!c.wa, publicidade_personalizada: !!c.pub }, primeiro_registro: '2026-10-01T12:00:00Z', ultimo_registro: '2026-12-01T12:00:00Z',
  };
}

function filtrar(marca: Marca, f: Record<string, unknown>) {
  return CONTATOS.filter((c) => c.marca === marca
    && (!f.classificacao || (f.classificacao === 'cliente_comprador') === comprador(c))
    && (!f.origem || c.origens.includes(String(f.origem)))
    && (!f.recorrente || c.compras >= 2)
    && (!f.permissao || (f.permissao === 'publicidade' ? c.pub : f.permissao === 'whatsapp_marketing' ? c.wa : !c.pub && !c.wa)));
}
const tamanho = (marca: Marca, f: Record<string, unknown>) => {
  const l = filtrar(marca, f);
  return { contatos: l.length, compradores: l.filter(comprador).length, com_publicidade: l.filter((c) => c.pub).length, com_whatsapp_marketing: l.filter((c) => c.wa).length };
};

export const ROTAS_MARKETING: Rota[] = [
  ['GET', /^marketing\/visao-geral$/, GERENCIA, ({ query, papel }) => {
    const marca = marcaDe(query);
    const l = CONTATOS.filter((c) => c.marca === marca);
    const origens = new Map<string, number>();
    l.forEach((c) => c.origens.forEach((o) => origens.set(o, (origens.get(o) ?? 0) + 1)));
    const camp = { rascunho: 0, planejada: 0, ativa: 0, encerrada: 0, cancelada: 0 } as Record<string, number>;
    CAMPANHAS.filter((c) => c.marca === marca).forEach((c) => { camp[String(c.status)]++; });
    return {
      marca, contatos: l.length, compradores: l.filter(comprador).length, compradores_so_historico: l.filter((c) => c.historico && !c.compras).length,
      recorrentes: l.filter((c) => c.compras >= 2).length, com_whatsapp_marketing: l.filter((c) => c.wa).length, com_publicidade: l.filter((c) => c.pub).length,
      com_conflito: l.filter((c) => c.conflito).length, com_nono_digito_inferido: l.filter((c) => c.inferido).length,
      compras_registradas: l.reduce((s, c) => s + c.compras, 0), valor_registrado: l.reduce((s, c) => s + c.valor, 0).toFixed(2),
      pct_compradores: l.length ? Math.round((1000 * l.filter(comprador).length) / l.length) / 10 : null,
      por_origem: [...origens].sort((a, b) => b[1] - a[1]).map(([origem, contatos]) => ({ origem, contatos })),
      campanhas: camp, publicos: PUBLICOS.filter((p) => p.marca === marca && !p.arquivado).length, ultimas_exportacoes: [], ve_contato: veContato(papel),
    };
  }],
  ['GET', /^marketing\/reservas-origem$/, GERENCIA, ({ query }) => ({
    de: query.get('de'), ate: query.get('ate'), total: 3, por_origem: { pago: 2, sem_dado: 1 },
    itens: [
      { origem_sessao: 'pago', utm_source: 'instagram', utm_medium: 'paid_social', utm_campaign: 'brunch_demo', reservas: 2, confirmadas: 2, compareceram: 1, pessoas: 6 },
      { origem_sessao: 'sem_dado', utm_source: null, utm_medium: null, utm_campaign: null, reservas: 1, confirmadas: 1, compareceram: 0, pessoas: 2 },
    ],
  })],
  ['GET', /^marketing\/clientes$/, GERENCIA, ({ query, papel }) => {
    const marca = marcaDe(query);
    const ve = veContato(papel);
    const busca = (query.get('busca') ?? '').toLowerCase();
    let l = filtrar(marca, Object.fromEntries(query));
    if (busca) l = l.filter((c) => c.nome.toLowerCase().includes(busca) || (ve && c.tel.includes(busca.replace(/\D/g, '') || '§')));
    const lim = Number(query.get('limite') ?? 50), des = Number(query.get('deslocamento') ?? 0);
    return { marca, total: l.length, itens: l.slice(des, des + lim).map((c) => saida(c, ve)) };
  }],
  // como o backend: E.164 com ou sem o "+" (a ponte só repassa os dígitos)
  ['GET', /^marketing\/clientes\/\+?(\d{8,15})$/, ADMIN, ({ query, params }) => {
    const marca = marcaDe(query);
    const c = CONTATOS.find((x) => x.marca === marca && x.tel === `+${params[0]}`);
    if (!c) throw new ErroDemo(404, 'nao_encontrado', 'Contato não encontrado nesta marca.');
    return {
      ...saida(c, true),
      fontes: c.origens.filter((o) => o === 'rapidex' || o === 'whatsapp_antigo_roll').map((o) => ({ fonte: o, id_externo: `${o}-demo`, telefone_original: c.inferido ? c.tel.replace(/^(\+5585)9/, '$1') : c.tel, telefone_regra: c.inferido ? 'nono_digito_inferido' : 'validado', comprador_declarado: !!c.historico, evidencias: c.historico ? ['PAGO'] : null, origem_detalhe: null, criado_em: '2026-12-01T12:00:00Z', atualizado_em: '2026-12-01T12:00:00Z' })),
      cadastros: c.marca === 'ambar' ? [{ id: 'demo', nome: c.nome, origem_inicial: 'site', legado_origem: c.origens.includes('historico_giardini') ? 'giardini_site.clients' : null, criado_em: '2026-10-01T12:00:00Z' }] : [],
      compras_registradas: c.ultima ? [{ fonte: c.marca === 'roll' ? 'rapidex' : 'eyemobile', dia: c.ultima, canal: c.marca === 'roll' ? 'delivery' : 'salao', valor: (c.valor / c.compras).toFixed(2), situacao_pedido: 'concluido', situacao_pagamento: 'pago', fatura: true }] : [],
      permissoes_detalhe: {}, permissoes_historico: [],
    };
  }],
  ['GET', /^marketing\/publicos$/, GERENCIA, ({ query }) => {
    const marca = marcaDe(query);
    return PUBLICOS.filter((p) => p.marca === marca && !p.arquivado).map((p) => ({ ...p, criado_por: 'demo', atualizado_em: p.criado_em, ultima_exportacao: EXPORTACOES.filter((e) => e.publico_id === p.id)[0]?.gerado_em ?? null, ...tamanho(marca, p.filtros) }));
  }],
  ['POST', /^marketing\/publicos\/tamanho$/, GERENCIA, async ({ query, corpo }) => tamanho(marcaDe(query), await corpo())],
  ['POST', /^marketing\/publicos$/, ADMIN, async ({ corpo }) => {
    const b = await corpo<{ nome: string; marca: Marca; descricao?: string | null; filtros?: Record<string, unknown> }>();
    if (PUBLICOS.some((p) => p.marca === b.marca && !p.arquivado && p.nome.toLowerCase() === b.nome.trim().toLowerCase())) throw new ErroDemo(409, 'publico_nome_repetido', 'Já existe um público com esse nome nesta marca.');
    const p = { id: PUBLICOS.length + 1, nome: b.nome.trim(), descricao: b.descricao ?? null, marca: b.marca, filtros: b.filtros ?? {}, criado_em: new Date().toISOString() };
    PUBLICOS.unshift(p);
    return resposta(201, { ...p, criado_por: 'demo', atualizado_em: p.criado_em, ultima_exportacao: null, ...tamanho(p.marca, p.filtros) });
  }],
  ['POST', /^marketing\/publicos\/(\d+)\/arquivar$/, ADMIN, ({ params }) => {
    const p = PUBLICOS.find((x) => x.id === Number(params[0]));
    if (!p) throw new ErroDemo(404, 'nao_encontrado', 'Público não encontrado.');
    p.arquivado = true;
    return resposta(204, undefined);
  }],
  ['POST', /^marketing\/publicos\/(\d+)\/exportar-meta$/, ADMIN, async ({ params }) => {
    const p = PUBLICOS.find((x) => x.id === Number(params[0]) && !x.arquivado);
    if (!p) throw new ErroDemo(404, 'nao_encontrado', 'Público não encontrado.');
    const l = filtrar(p.marca, p.filtros);
    const ok = l.filter((c) => c.pub);
    EXPORTACOES.unshift({ id: EXPORTACOES.length + 1, publico_id: p.id, publico: p.nome, marca: p.marca, elegiveis: l.length, exportados: ok.length, excluidos: { sem_permissao_publicidade: l.length - ok.length }, gerado_em: new Date().toISOString() });
    const linhas = await Promise.all(ok.map(async (c) => {
      const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(c.tel.slice(1)));
      return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }));
    return new Response(`phone\n${linhas.map((x) => `${x}\n`).join('')}`, { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="publico-${p.id}-meta.csv"`, 'Cache-Control': 'no-store' } });
  }],
  ['GET', /^marketing\/exportacoes$/, GERENCIA, () => EXPORTACOES.map((e) => ({ ...e, destino: 'meta_csv', filtros: {}, arquivo_sha256: '0'.repeat(64), gerado_por: 'demo' }))],
  ['GET', /^marketing\/campanhas$/, GERENCIA, ({ query }) => CAMPANHAS.filter((c) => c.marca === marcaDe(query))],
  ['POST', /^marketing\/campanhas$/, ADMIN, async ({ corpo }) => {
    const b = await corpo();
    if (b.canal === 'whatsapp' && b.template_nome && !MODELOS.includes(String(b.template_nome))) throw new ErroDemo(422, 'template_nao_oficial', 'Use um modelo oficial aprovado do WhatsApp.');
    if (b.canal !== 'whatsapp' && b.template_nome) throw new ErroDemo(422, 'regra_violada', 'Modelo de WhatsApp só em campanha de WhatsApp.');
    if (b.inicio && b.fim && String(b.fim) < String(b.inicio)) throw new ErroDemo(422, 'regra_violada', 'O fim vem antes do início.');
    const publico = PUBLICOS.find((p) => p.id === b.publico_id);
    const c = { id: CAMPANHAS.length + 1, status: 'rascunho', resultados: {}, objetivo: null, conteudo: null, template_nome: null, investimento: null, inicio: null, fim: null, publico_id: null, ...b, publico: publico?.nome ?? null, criado_por: 'demo', criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString() };
    CAMPANHAS.unshift(c);
    return resposta(201, c);
  }],
  ['PATCH', /^marketing\/campanhas\/(\d+)$/, ADMIN, async ({ params, corpo }) => {
    const c = CAMPANHAS.find((x) => x.id === Number(params[0]));
    if (!c) throw new ErroDemo(404, 'nao_encontrado', 'Campanha não encontrada.');
    const b = await corpo();
    const ini = String(b.inicio ?? c.inicio ?? ''), fim = String(b.fim ?? c.fim ?? '');
    if (ini && fim && fim < ini) throw new ErroDemo(422, 'regra_violada', 'O fim vem antes do início.');
    Object.assign(c, b, { atualizado_em: new Date().toISOString() });
    return c;
  }],
];
