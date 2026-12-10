// Marketing — rotas /admin/marketing/* (app/modulos/marketing/api.py). Nada aqui dispara mensagem nem fala com a Meta:
// o CSV de público é gerado pelo backend por um ato manual (registrado) e baixado pelo navegador.
import { pedir, converterErro, ErroApi, unidadeDaPagina } from './cliente';
import type {
  CampanhaEntrada, CampanhaMarketing, ExportacaoPublico, FichaContato, FiltrosPublico, ListaContatos, Marca, OrdemClientes,
  PublicoMarketing, ReservasPorOrigem, PedidosPorOrigem, TamanhoPublico, VisaoMarketing, Classificacao, OrigemContato, FiltroPermissao,
  FiltroInteresse, CanalCompra, Interesse,
} from '../tipos/marketing';

/** Marca é só filtro: `null` = todas (o padrão). */
type FiltroMarca = Marca | null;
const m = (marca: FiltroMarca) => marca ?? undefined;

export interface FiltroClientes {
  busca?: string;
  classificacao?: Classificacao;
  origem?: OrigemContato;
  interesse?: FiltroInteresse;
  canal_compra?: CanalCompra;
  conversou_sem_comprar?: boolean;
  reservou?: boolean;
  evento?: boolean;
  recorrente?: boolean;
  sem_compra_desde?: string;
  novos_desde?: string;
  conflito?: boolean;
  permissao?: FiltroPermissao;
  ordem?: OrdemClientes;
  limite?: number;
  deslocamento?: number;
}

/** Só os filtros preenchidos (o backend recusa filtro desconhecido). */
export const limparFiltros = (f: FiltrosPublico): FiltrosPublico =>
  Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)) as FiltrosPublico;

export const marketing = {
  visaoGeral: (marca: FiltroMarca, de: string, ate: string) => pedir<VisaoMarketing>('marketing/visao-geral', { query: { marca: m(marca), de, ate } }),
  reservasOrigem: (de: string, ate: string) => pedir<ReservasPorOrigem>('marketing/reservas-origem', { query: { de, ate } }),
  pedidosOrigem: (de: string, ate: string) => pedir<PedidosPorOrigem>('marketing/pedidos-origem', { query: { de, ate } }),
  clientes: (marca: FiltroMarca, f: FiltroClientes = {}) =>
    pedir<ListaContatos>('marketing/clientes', { query: {
      marca: m(marca), ...f, recorrente: f.recorrente || undefined, conversou_sem_comprar: f.conversou_sem_comprar || undefined,
      reservou: f.reservou || undefined, evento: f.evento || undefined,
    } }),
  // a ponte do painel só repassa caminho sem "+": vai só com os dígitos (o backend aceita os dois)
  ficha: (telefone: string) => pedir<FichaContato>(`marketing/clientes/${telefone.replace(/\D/g, '')}`),
  corrigirInteresse: (telefone: string, c: { interesse: Interesse; acao: 'adicionado' | 'removido'; motivo?: string | null }) =>
    pedir<unknown>(`marketing/clientes/${telefone.replace(/\D/g, '')}/interesses`, { metodo: 'POST', corpo: c }),
  publicos: (marca: FiltroMarca = null) => pedir<PublicoMarketing[]>('marketing/publicos', { query: { marca: m(marca) } }),
  tamanho: (marca: FiltroMarca, filtros: FiltrosPublico) => pedir<TamanhoPublico>('marketing/publicos/tamanho', { metodo: 'POST', query: { marca: m(marca) }, corpo: limparFiltros(filtros) }),
  criarPublico: (p: { nome: string; marca: FiltroMarca; descricao?: string | null; filtros: FiltrosPublico }) =>
    pedir<PublicoMarketing>('marketing/publicos', { metodo: 'POST', corpo: { ...p, filtros: limparFiltros(p.filtros) } }),
  arquivarPublico: (id: number) => pedir<void>(`marketing/publicos/${id}/arquivar`, { metodo: 'POST' }),
  exportacoes: (publico_id?: number) => pedir<ExportacaoPublico[]>('marketing/exportacoes', { query: { publico_id } }),
  campanhas: (marca: FiltroMarca = null) => pedir<CampanhaMarketing[]>('marketing/campanhas', { query: { marca: m(marca) } }),
  criarCampanha: (c: CampanhaEntrada) => pedir<CampanhaMarketing>('marketing/campanhas', { metodo: 'POST', corpo: c }),
  alterarCampanha: (id: number, c: CampanhaEntrada) => pedir<CampanhaMarketing>(`marketing/campanhas/${id}`, { metodo: 'PATCH', corpo: c }),
};

/**
 * Gera o CSV do público para subir à mão no Gerenciador de Anúncios e o entrega ao navegador como arquivo. Só entram
 * contatos com permissão vigente de publicidade personalizada na marca (o backend filtra e registra a exportação).
 */
export async function baixarPublicoMeta(id: number, marca: Marca): Promise<void> {
  const headers: Record<string, string> = { 'X-Painel': '1', Accept: 'text/csv' };
  const unidade = unidadeDaPagina();
  if (unidade) headers['X-Painel-Unidade'] = unidade;
  let res: Response;
  try {
    // A marca do anúncio: o consentimento de publicidade é por marca (o backend recusa outra marca do público).
    res = await fetch(`/admin/api/marketing/publicos/${id}/exportar-meta?marca=${marca}`, { method: 'POST', headers, credentials: 'same-origin' });
  } catch {
    throw new ErroApi('rede', 'Sem conexão. Confira a internet e tente de novo.');
  }
  if (!res.ok) throw await converterErro(res);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `publico-${id}-${marca}-meta.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
