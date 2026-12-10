// DEMONSTRAÇÃO — Marketing (/admin/marketing/*), com poucos contatos FICTÍCIOS (nomes e telefones inventados, 555…).
// Mesmas regras do backend que a tela exercita: base única (marca é filtro opcional); Gerente vê telefone mascarado e
// nome abreviado, sem ficha; interesse separado de classificação e de resultado; público para a Meta sempre de UMA marca
// e só com autorização de anúncios nela; exportação registrada; campanha de WhatsApp só com modelo oficial.
import { ErroDemo, GERENCIA, ADMIN, resposta, type Rota } from './roteador';
import type { Papel } from '../../lib/sessao';

type Marca = 'ambar' | 'roll';
type Interesse = 'delivery' | 'reservas' | 'eventos' | 'atendimento_geral';
interface C {
  tel: string; nome: string; marcas: Marca[]; origens: string[]; compras: number; valor: number; ultima: string | null; canais?: string[];
  historico?: boolean; pub?: Marca[]; wa?: boolean; inferido?: boolean; conflito?: boolean; reservas?: number; conversou?: boolean; interesses?: Interesse[];
}

const CONTATOS: C[] = [
  { tel: '+5585955550101', nome: 'Ana Demonstração', marcas: ['ambar'], origens: ['cadastro', 'reserva', 'eyemobile'], compras: 3, valor: 312.4, ultima: '2026-11-28', canais: ['presencial'], wa: true, reservas: 2, interesses: ['reservas'] },
  { tel: '+5585955550102', nome: 'Bruno Exemplo', marcas: ['ambar'], origens: ['reserva', 'whatsapp'], compras: 0, valor: 0, ultima: null, reservas: 1, conversou: true, interesses: ['eventos', 'reservas'] },
  { tel: '+5585955550103', nome: 'Carla Fictícia', marcas: ['ambar'], origens: ['historico_giardini'], compras: 0, valor: 0, ultima: null },
  { tel: '+5585955550201', nome: 'Diego Teste', marcas: ['ambar', 'roll'], origens: ['rapidex', 'whatsapp_antigo_roll', 'cadastro'], compras: 2, valor: 148, ultima: '2026-12-01', canais: ['delivery'], pub: ['roll'], inferido: true, conflito: true, interesses: ['delivery'] },
  { tel: '+5585955550202', nome: 'Elisa Modelo', marcas: ['roll'], origens: ['whatsapp_antigo_roll'], compras: 0, valor: 0, ultima: null, historico: true, inferido: true },
  { tel: '+5585955550203', nome: 'Fábio Amostra', marcas: ['roll'], origens: ['rapidex'], compras: 1, valor: 62.5, ultima: '2026-11-20', canais: ['retirada'], interesses: ['delivery'] },
];
const MANUAIS: { tel: string; interesse: Interesse; acao: 'adicionado' | 'removido'; em: string }[] = [];
const PUBLICOS: { id: number; nome: string; descricao: string | null; marca: Marca | null; filtros: Record<string, unknown>; criado_em: string; arquivado?: boolean }[] = [];
const EXPORTACOES: { id: number; publico_id: number; publico: string; marca: Marca; elegiveis: number; exportados: number; excluidos: Record<string, number>; gerado_em: string }[] = [];
const CAMPANHAS: Record<string, unknown>[] = [];
const MODELOS = ['ambar_retomada_conversa', 'ambar_confirmacao_reserva'];
const OBJETIVOS = ['vendas_delivery', 'reservas', 'eventos', 'remarketing', 'reconhecimento', 'outro'];

const mascarar = (t: string) => `${t.slice(0, 5)} •••• ${t.slice(-4)}`;
const abreviar = (n: string) => { const p = n.split(' '); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : n; };
const veContato = (papel: Papel) => papel === 'admin';
/** Marca opcional (sem ela = todas); valor fora da lista é recusado, como no backend. */
const marcaDe = (q: URLSearchParams): Marca | null => {
  const m = q.get('marca');
  if (m === null || m === '') return null;
  if (m !== 'ambar' && m !== 'roll') throw new ErroDemo(422, 'regra_violada', 'Marca inválida.');
  return m;
};
const comprador = (c: C) => c.compras > 0 || !!c.historico;
function interesses(c: C): Interesse[] {
  const s = new Set<Interesse>(c.interesses ?? []);
  const ultimo = new Map<Interesse, string>();
  [...MANUAIS].reverse().filter((x) => x.tel === c.tel).forEach((x) => ultimo.set(x.interesse, x.acao));
  ultimo.forEach((acao, i) => (acao === 'adicionado' ? s.add(i) : s.delete(i)));
  return [...s].sort();
}
const publicidade = (c: C, marca: Marca | null) => (marca ? (c.pub ?? []).includes(marca) : (c.pub ?? []).length > 0);

function saida(c: C, ve: boolean) {
  return {
    chave: ve ? c.tel : null, telefone: ve ? c.tel : mascarar(c.tel), telefone_mascarado: mascarar(c.tel), nome: ve ? c.nome : abreviar(c.nome),
    marcas: c.marcas, marca: c.marcas.length === 1 ? c.marcas[0] : null,
    classificacao: comprador(c) ? 'cliente_comprador' : 'cliente', comprador_por: c.compras ? 'compra_registrada' : c.historico ? 'historico' : null,
    origens: c.origens, interesses: interesses(c), canais_compra: c.canais ?? [], conversou: !!c.conversou, eventos: interesses(c).includes('eventos') ? 1 : 0,
    resultados: { pedidos_pagos: (c.canais ?? []).some((x) => x !== 'presencial') ? c.compras : 0, reservas_confirmadas: c.reservas ?? 0, eventos_fechados: 0 },
    compras: c.compras, valor_compras: c.valor.toFixed(2), primeira_compra: c.ultima, ultima_compra: c.ultima, recorrente: c.compras >= 2,
    reservas: c.reservas ?? 0, nono_digito_inferido: !!c.inferido, conflitos: c.conflito ? ['vinculo_por_nono_digito_inferido'] : [],
    permissoes: { whatsapp_marketing: !!c.wa, publicidade_personalizada: (c.pub ?? []).length > 0 }, primeiro_registro: '2026-10-01T12:00:00Z', ultimo_registro: '2026-12-01T12:00:00Z',
  };
}

function filtrar(marca: Marca | null, f: Record<string, unknown>) {
  const sim = (v: unknown) => v === true || v === 'true';
  return CONTATOS.filter((c) => (!marca || c.marcas.includes(marca))
    && (!f.classificacao || (f.classificacao === 'cliente_comprador') === comprador(c))
    && (!f.origem || c.origens.includes(String(f.origem)))
    && (!f.interesse || (f.interesse === 'nao_identificado' ? interesses(c).length === 0 : interesses(c).includes(f.interesse as Interesse)))
    && (!f.canal_compra || (c.canais ?? []).includes(String(f.canal_compra)))
    && (!sim(f.conversou_sem_comprar) || (!!c.conversou && !comprador(c)))
    && (!sim(f.reservou) || (c.reservas ?? 0) > 0)
    && (!sim(f.evento) || interesses(c).includes('eventos'))
    && (!sim(f.recorrente) || c.compras >= 2)
    && (!f.permissao || (f.permissao === 'publicidade' ? publicidade(c, marca) : f.permissao === 'whatsapp_marketing' ? c.wa : !publicidade(c, marca) && !c.wa)));
}
const tamanho = (marca: Marca | null, f: Record<string, unknown>) => {
  const l = filtrar(marca, f);
  return { contatos: l.length, compradores: l.filter(comprador).length, com_publicidade: l.filter((c) => publicidade(c, marca)).length, com_whatsapp_marketing: l.filter((c) => c.wa).length };
};
const indicadores = (c: Record<string, unknown>) => ({ custo_por_resultado: null, roas: null, limitacoes: c.investimento ? ['receita atribuída não informada: sem ROAS'] : ['investimento não informado'] });

export const ROTAS_MARKETING: Rota[] = [
  ['GET', /^marketing\/visao-geral$/, GERENCIA, ({ query, papel }) => {
    const marca = marcaDe(query);
    const l = filtrar(marca, {});
    const contar = (lista: string[][]) => { const m = new Map<string, number>(); lista.forEach((xs) => xs.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1))); return [...m].sort((a, b) => b[1] - a[1]); };
    const camp = { rascunho: 0, planejada: 0, ativa: 0, encerrada: 0, cancelada: 0 } as Record<string, number>;
    CAMPANHAS.filter((c) => !marca || c.marca === marca || c.marca === null).forEach((c) => { camp[String(c.status)]++; });
    const ate = query.get('ate') ?? '2026-12-07', de = query.get('de') ?? '2026-11-08';
    const presencial = { faturamento: '1000.00', vendas: 8, ticket_medio: '125.00', disponivel: true, configurado: true, dias_faltando: [] };
    const delivery = { faturamento: null, vendas: null, ticket_medio: null, disponivel: false, configurado: false, dias_faltando: [] };
    return {
      marca, de, ate, contatos: l.length, compradores: l.filter(comprador).length, nao_compradores: l.filter((c) => !comprador(c)).length,
      compradores_so_historico: l.filter((c) => c.historico && !c.compras).length, recorrentes: l.filter((c) => c.compras >= 2).length,
      conversaram_sem_comprar: l.filter((c) => c.conversou && !comprador(c)).length,
      com_whatsapp_marketing: l.filter((c) => c.wa).length, com_publicidade: l.filter((c) => publicidade(c, marca)).length,
      com_conflito: l.filter((c) => c.conflito).length, com_nono_digito_inferido: l.filter((c) => c.inferido).length,
      interesse_nao_identificado: l.filter((c) => interesses(c).length === 0).length, novos_no_periodo: 0,
      compras_registradas: l.reduce((s, c) => s + c.compras, 0), valor_registrado: l.reduce((s, c) => s + c.valor, 0).toFixed(2),
      pct_compradores: l.length ? Math.round((1000 * l.filter(comprador).length) / l.length) / 10 : null,
      por_origem: contar(l.map((c) => c.origens)).map(([origem, contatos]) => ({ origem, contatos })),
      por_interesse: contar(l.map(interesses)).map(([interesse, contatos]) => ({ interesse, contatos })),
      resultados_periodo: { reservas: { confirmadas: 3, compareceram: 1, total: 4 }, eventos: { fechados: 0, novos: 1 } },
      faturamento: {
        disponivel: true, completo: true,
        totais: { faturamento: '1000.00', vendas: 8, ticket_medio: '125.00', completo: true, faturamento_confirmado: '1000.00', presencial, delivery },
        canais: { salao: { faturamento: '1000.00', vendas: 8, ticket_medio: '125.00' } },
        fontes: [
          { fonte: 'eyemobile', nome: 'Eyemobile (Presencial)', grupo: 'presencial', configurada: true, em_escopo: true, situacao: 'atualizada', texto: 'atualizada', ultimo_sucesso_em: null, falhas_seguidas: 0 },
          { fonte: 'rapidex', nome: 'Rapidex (Delivery)', grupo: 'delivery', configurada: false, em_escopo: false, situacao: 'nao_configurada', texto: 'integração não configurada', ultimo_sucesso_em: null, falhas_seguidas: 0 },
        ],
      },
      campanhas: camp, publicos: PUBLICOS.filter((p) => !p.arquivado && (!marca || !p.marca || p.marca === marca)).length, ultimas_exportacoes: [], ve_contato: veContato(papel),
    };
  }],
  ['GET', /^marketing\/pedidos-origem$/, GERENCIA, ({ query }) => ({
    de: query.get('de'), ate: query.get('ate'), total: 4, por_origem: { pago: 2, site_ambar: 1, sem_dado: 1 },
    itens: [
      { origem: 'pago', utm_source: 'instagram', utm_medium: 'paid_social', utm_campaign: 'rolls_demo', pedidos: 2, faturado: '100.00' },
      { origem: 'site_ambar', utm_source: 'ambarbrunch.com', utm_medium: 'referral', utm_campaign: null, pedidos: 1, faturado: '30.00' },
      { origem: 'sem_dado', utm_source: null, utm_medium: null, utm_campaign: null, pedidos: 1, faturado: '20.00' },
    ],
  })],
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
  ['POST', /^marketing\/clientes\/\+?(\d{8,15})\/interesses$/, ADMIN, async ({ params, corpo }) => {
    const b = await corpo<{ interesse: Interesse; acao: 'adicionado' | 'removido' }>();
    if (!['delivery', 'reservas', 'eventos', 'atendimento_geral'].includes(b.interesse)) throw new ErroDemo(422, 'regra_violada', 'Interesse inválido.');
    MANUAIS.unshift({ tel: `+${params[0]}`, interesse: b.interesse, acao: b.acao, em: new Date().toISOString() });
    return resposta(201, { telefone: `+${params[0]}`, ...b });
  }],
  ['GET', /^marketing\/clientes\/\+?(\d{8,15})$/, ADMIN, ({ query, params }) => {
    const marca = marcaDe(query);
    const c = CONTATOS.find((x) => x.tel === `+${params[0]}` && (!marca || x.marcas.includes(marca)));
    if (!c) throw new ErroDemo(404, 'nao_encontrado', 'Contato não encontrado.');
    const presencial = (c.canais ?? []).includes('presencial');
    return {
      ...saida(c, true),
      fontes: c.origens.filter((o) => o === 'rapidex' || o === 'whatsapp_antigo_roll').map((o) => ({ fonte: o, id_externo: `${o}-demo`, marca: 'roll', telefone_original: c.inferido ? c.tel.replace(/^(\+5585)9/, '$1') : c.tel, telefone_regra: c.inferido ? 'nono_digito_inferido' : 'validado', comprador_declarado: !!c.historico, evidencias: c.historico ? ['PAGO'] : null, origem_detalhe: null, criado_em: '2026-12-01T12:00:00Z', atualizado_em: '2026-12-01T12:00:00Z' })),
      cadastros: c.marcas.includes('ambar') ? [{ id: 'demo', nome: c.nome, origem_inicial: 'site', legado_origem: c.origens.includes('historico_giardini') ? 'giardini_site.clients' : null, criado_em: '2026-10-01T12:00:00Z' }] : [],
      compras_registradas: c.ultima ? [{ fonte: presencial ? 'eyemobile' : 'rapidex', marca: presencial ? 'ambar' : 'roll', dia: c.ultima, canal: (c.canais ?? ['salao'])[0], valor: (c.valor / c.compras).toFixed(2), situacao_pedido: 'concluido', situacao_pagamento: 'pago', fatura: true }] : [],
      reservas_registradas: c.reservas ? [{ codigo: 'AMB-DEMO', marca: 'ambar', data: '2026-11-28', hora: '10:00:00', pessoas: 2, status: 'confirmada', comparecimento: null }] : [],
      eventos_registrados: [],
      interesses_historico: MANUAIS.filter((x) => x.tel === c.tel).map((x) => ({ interesse: x.interesse, acao: x.acao, origem: 'manual', marca: null, evidencia: {}, motivo: null, registrado_por: 'demo', registrado_em: x.em })),
      permissoes_detalhe: {}, permissoes_historico: [],
    };
  }],
  ['GET', /^marketing\/publicos$/, GERENCIA, ({ query }) => {
    const marca = marcaDe(query);
    return PUBLICOS.filter((p) => !p.arquivado && (!marca || !p.marca || p.marca === marca)).map((p) => ({ ...p, criado_por: 'demo', atualizado_em: p.criado_em, ultima_exportacao: EXPORTACOES.filter((e) => e.publico_id === p.id)[0]?.gerado_em ?? null, ...tamanho(p.marca, p.filtros) }));
  }],
  ['POST', /^marketing\/publicos\/tamanho$/, GERENCIA, async ({ query, corpo }) => tamanho(marcaDe(query), await corpo())],
  ['POST', /^marketing\/publicos$/, ADMIN, async ({ corpo }) => {
    const b = await corpo<{ nome: string; marca?: Marca | null; descricao?: string | null; filtros?: Record<string, unknown> }>();
    const marca = b.marca ?? null;
    if (PUBLICOS.some((p) => p.marca === marca && !p.arquivado && p.nome.toLowerCase() === b.nome.trim().toLowerCase())) throw new ErroDemo(409, 'publico_nome_repetido', 'Já existe um público com esse nome.');
    const p = { id: PUBLICOS.length + 1, nome: b.nome.trim(), descricao: b.descricao ?? null, marca, filtros: b.filtros ?? {}, criado_em: new Date().toISOString() };
    PUBLICOS.unshift(p);
    return resposta(201, { ...p, criado_por: 'demo', atualizado_em: p.criado_em, ultima_exportacao: null, ...tamanho(p.marca, p.filtros) });
  }],
  ['POST', /^marketing\/publicos\/(\d+)\/arquivar$/, ADMIN, ({ params }) => {
    const p = PUBLICOS.find((x) => x.id === Number(params[0]));
    if (!p) throw new ErroDemo(404, 'nao_encontrado', 'Público não encontrado.');
    p.arquivado = true;
    return resposta(204, undefined);
  }],
  ['POST', /^marketing\/publicos\/(\d+)\/exportar-meta$/, ADMIN, async ({ params, query }) => {
    const p = PUBLICOS.find((x) => x.id === Number(params[0]) && !x.arquivado);
    if (!p) throw new ErroDemo(404, 'nao_encontrado', 'Público não encontrado.');
    const pedida = marcaDe(query);
    const marca = p.marca ?? pedida;
    if (!marca) throw new ErroDemo(422, 'marca_obrigatoria', 'Escolha a marca do anúncio.');
    if (p.marca && pedida && pedida !== p.marca) throw new ErroDemo(422, 'regra_violada', 'O público é de outra marca.');
    const l = filtrar(marca, p.filtros);
    const ok = l.filter((c) => publicidade(c, marca));
    EXPORTACOES.unshift({ id: EXPORTACOES.length + 1, publico_id: p.id, publico: p.nome, marca, elegiveis: l.length, exportados: ok.length, excluidos: { sem_permissao_publicidade: l.length - ok.length }, gerado_em: new Date().toISOString() });
    const linhas = await Promise.all(ok.map(async (c) => {
      const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(c.tel.slice(1)));
      return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }));
    return new Response(`phone\n${linhas.map((x) => `${x}\n`).join('')}`, { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="publico-${p.id}-meta.csv"`, 'Cache-Control': 'no-store' } });
  }],
  ['GET', /^marketing\/exportacoes$/, GERENCIA, () => EXPORTACOES.map((e) => ({ ...e, destino: 'meta_csv', filtros: {}, arquivo_sha256: '0'.repeat(64), gerado_por: 'demo' }))],
  ['GET', /^marketing\/campanhas$/, GERENCIA, ({ query }) => { const m = marcaDe(query); return CAMPANHAS.filter((c) => !m || c.marca === m || c.marca === null); }],
  ['POST', /^marketing\/campanhas$/, ADMIN, async ({ corpo }) => {
    const b = await corpo();
    if (b.canal === 'whatsapp' && b.template_nome && !MODELOS.includes(String(b.template_nome))) throw new ErroDemo(422, 'template_nao_oficial', 'Use um modelo oficial aprovado do WhatsApp.');
    if (b.canal !== 'whatsapp' && b.template_nome) throw new ErroDemo(422, 'regra_violada', 'Modelo de WhatsApp só em campanha de WhatsApp.');
    if (b.inicio && b.fim && String(b.fim) < String(b.inicio)) throw new ErroDemo(422, 'regra_violada', 'O fim vem antes do início.');
    if (b.tipo_objetivo && !OBJETIVOS.includes(String(b.tipo_objetivo))) throw new ErroDemo(422, 'regra_violada', 'Objetivo inválido.');
    const publico = PUBLICOS.find((p) => p.id === b.publico_id);
    if (publico && publico.marca && publico.marca !== (b.marca ?? null)) throw new ErroDemo(422, 'regra_violada', 'O público é de outra marca.');
    const c: Record<string, unknown> = { id: CAMPANHAS.length + 1, marca: null, status: 'rascunho', resultados: {}, objetivo: null, tipo_objetivo: null, conteudo: null, template_nome: null, orcamento: null, investimento: null, inicio: null, fim: null, publico_id: null, ...b, publico: publico?.nome ?? null, criado_por: 'demo', criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString() };
    c.indicadores = indicadores(c);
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
    c.indicadores = indicadores(c);
    return c;
  }],
];
