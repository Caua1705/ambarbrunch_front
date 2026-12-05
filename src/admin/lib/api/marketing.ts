// Marketing — rotas /admin/marketing/* (app/modulos/marketing/api.py). Nada aqui dispara mensagem nem fala com a Meta:
// o CSV de público é gerado pelo backend por um ato manual (registrado) e baixado pelo navegador.
import { pedir, converterErro, ErroApi, unidadeDaPagina } from './cliente';
import type {
  CampanhaEntrada, CampanhaMarketing, ExportacaoPublico, FichaContato, FiltrosPublico, ListaContatos, Marca, OrdemClientes,
  PublicoMarketing, ReservasPorOrigem, TamanhoPublico, VisaoMarketing, Classificacao, OrigemContato, FiltroPermissao,
} from '../tipos/marketing';

export interface FiltroClientes {
  busca?: string;
  classificacao?: Classificacao;
  origem?: OrigemContato;
  recorrente?: boolean;
  sem_compra_desde?: string;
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
  visaoGeral: (marca: Marca) => pedir<VisaoMarketing>('marketing/visao-geral', { query: { marca } }),
  reservasOrigem: (de: string, ate: string) => pedir<ReservasPorOrigem>('marketing/reservas-origem', { query: { de, ate } }),
  clientes: (marca: Marca, f: FiltroClientes = {}) =>
    pedir<ListaContatos>('marketing/clientes', { query: { marca, ...f, recorrente: f.recorrente || undefined } }),
  // a ponte do painel só repassa caminho sem "+": vai só com os dígitos (o backend aceita os dois)
  ficha: (marca: Marca, telefone: string) => pedir<FichaContato>(`marketing/clientes/${telefone.replace(/\D/g, '')}`, { query: { marca } }),
  publicos: (marca: Marca) => pedir<PublicoMarketing[]>('marketing/publicos', { query: { marca } }),
  tamanho: (marca: Marca, filtros: FiltrosPublico) => pedir<TamanhoPublico>('marketing/publicos/tamanho', { metodo: 'POST', query: { marca }, corpo: limparFiltros(filtros) }),
  criarPublico: (p: { nome: string; marca: Marca; descricao?: string | null; filtros: FiltrosPublico }) =>
    pedir<PublicoMarketing>('marketing/publicos', { metodo: 'POST', corpo: { ...p, filtros: limparFiltros(p.filtros) } }),
  arquivarPublico: (id: number) => pedir<void>(`marketing/publicos/${id}/arquivar`, { metodo: 'POST' }),
  exportacoes: (publico_id?: number) => pedir<ExportacaoPublico[]>('marketing/exportacoes', { query: { publico_id } }),
  campanhas: (marca: Marca) => pedir<CampanhaMarketing[]>('marketing/campanhas', { query: { marca } }),
  criarCampanha: (c: CampanhaEntrada) => pedir<CampanhaMarketing>('marketing/campanhas', { metodo: 'POST', corpo: c }),
  alterarCampanha: (id: number, c: CampanhaEntrada) => pedir<CampanhaMarketing>(`marketing/campanhas/${id}`, { metodo: 'PATCH', corpo: c }),
};

/**
 * Gera o CSV do público para subir à mão no Gerenciador de Anúncios e o entrega ao navegador como arquivo. Só entram
 * contatos com permissão vigente de publicidade personalizada na marca (o backend filtra e registra a exportação).
 */
export async function baixarPublicoMeta(id: number): Promise<void> {
  const headers: Record<string, string> = { 'X-Painel': '1', Accept: 'text/csv' };
  const unidade = unidadeDaPagina();
  if (unidade) headers['X-Painel-Unidade'] = unidade;
  let res: Response;
  try {
    res = await fetch(`/admin/api/marketing/publicos/${id}/exportar-meta`, { method: 'POST', headers, credentials: 'same-origin' });
  } catch {
    throw new ErroApi('rede', 'Sem conexão. Confira a internet e tente de novo.');
  }
  if (!res.ok) throw await converterErro(res);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `publico-${id}-meta.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
