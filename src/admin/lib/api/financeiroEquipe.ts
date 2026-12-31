// Comissão por vendedor e consumo interno por pessoa (29/12/2026). Só o Proprietário. 0099: a comissão conferida pode ir para a folha.
import { pedir, ErroApi } from './cliente';

export interface VendedorComissao {
  nome: string; operador_no_caixa: string; funcionario_id: string | null; comissao: string; conferir?: string;
  lancou: { valor_vendido: string; itens: number; taxa_servico: string };
  consumo_interno_incluido: { valor: string; comissao: string };
  consumo_interno_excluido?: { valor: string; comissao: string };
  fechou_no_caixa: { contas: number; valor: string };
  memoria?: { dia: string; comanda: string | null; produto: string; quantidade: string; valor: string; comissao: string; consumo_interno: boolean; fechado_por: string | null }[];
}
export interface ComparacaoComissoes {
  confere: boolean;
  pessoas: { funcionario_id: string; nome: string | null; confere: boolean; comissao: { aqui: string; painel: string | null; diferenca: string | null } }[];
}
/** `chave` só vem do backend com a 0099; sem ela não dá para escolher o vendedor. */
export interface ItemEmDuvida { chave?: string; comanda: string | null; fechada_em: string; produto: string; valor: string; pode_ser_de: string[] }
export interface PreviaFolha {
  folha_id: string; folha: string; mes: string; de: string; ate: string; total: string; bloqueios: string[]; aviso: string;
  pessoas: { funcionario_id: string; nome: string; valor_vendido: string; comissao: string; impede: string | null; a_confirmar: ItemEmDuvida[] }[];
}
export interface LancamentoFolha {
  id: string; tipo: 'comissao' | 'proporcional'; nome: string; folha: string; descricao: string; valor: string; de: string; ate: string;
  status: 'ativo' | 'revertido'; revertido_motivo: string | null; esta_na_folha: boolean; aviso?: string;
}
export interface Comissoes {
  disponivel: boolean; motivo?: string;
  regra: { confirmada: boolean; aviso: string };
  de: string; ate: string; percentual: string; periodo_incompleto: boolean;
  vendedores: VendedorComissao[]; outros_operadores?: VendedorComissao[];
  a_confirmar: ItemEmDuvida[];
  /** 0099: itens com o vendedor já escolhido por uma pessoa. */
  decididas?: (ItemEmDuvida & { decidido_para: string })[];
  total?: { valor_vendido: string; itens: number; comissao: string };
  comparacao?: ComparacaoComissoes | null;
}
export interface FiltroComissoes { de: string; ate: string; percentual: string; consumo_interno: 'incluir' | 'excluir' }

export interface PedidoConsumo { momento: string; dia: string; produto: string; quantidade: string; preco_cheio: string; valor: string; valor_devido: string; lancado_por: string | null }
export interface ComandaConsumo { sessao_id: string; comanda: string; situacao: 'aberta' | 'fechada'; primeiro_pedido: string; ultimo_pedido: string; valor: string; preco_cheio: string; valor_devido: string; pedidos?: PedidoConsumo[] }
export interface PessoaConsumo {
  nome: string; tipo: 'funcionario' | 'socio'; funcionario_id: string | null; comandas: ComandaConsumo[];
  acertos: { id: string; dia: string; valor: string; referente_ate: string; nota: string | null }[];
  resumo: {
    periodo: { preco_cheio: string; desconto: string; valor_devido: string; tem_desconto_de_15: boolean; comandas_abertas: number; comandas_fechadas: number; itens: number };
    total: { acertado: string; quitado_na_folha: string; falta_acertar: string };
  };
}
export interface ConsumoInterno {
  disponivel: boolean; motivo?: string; de: string; ate: string; historico_desde: string | null; gravado_ate: string | null;
  pessoas: PessoaConsumo[]; nao_identificado: { valor: string; grupos: { tipo: string; nome: string | null; valor: string; comandas: ComandaConsumo[] }[] } | null;
}

export interface PassagemAMais {
  funcionario_id: string; nome?: string; semana: string; valor: string; despesa_id: string | null; entra_na_semana: string | null;
  valor_da_semana: string | null; valor_depois: string | null; impedimento: string | null;
}

/** Backend ainda sem a rota (ou sem o resumo por pessoa): a tela explica em vez de mostrar erro. */
const SEM_ROTA = 'O sistema ainda não foi atualizado para mostrar isto.';
const semRota = (e: unknown) => e instanceof ErroApi && e.status === 404 && e.codigo === null;

export const financeiroEquipe = {
  /** Passagem paga além da regra e onde o desconto entraria. null = backend ainda sem a rota. */
  passagensAMais: async (): Promise<PassagemAMais[] | null> => {
    try {
      return (await pedir<{ itens: PassagemAMais[] }>('ponto/passagens-compensar')).itens;
    } catch (e) {
      if (semRota(e)) return null;
      throw e;
    }
  },
  compensarPassagem: (x: PassagemAMais) =>
    pedir<unknown>('ponto/passagens-compensar', { metodo: 'POST', corpo: { funcionario_id: x.funcionario_id, semana: x.semana, valor: x.valor, despesa_id: x.despesa_id } }),
  comissoes: async (f: FiltroComissoes): Promise<Comissoes> => {
    try {
      return await pedir<Comissoes>('financeiro/comissoes', { query: { ...f, detalhar: true } });
    } catch (e) {
      if (semRota(e)) return { disponivel: false, motivo: SEM_ROTA } as Comissoes;
      throw e;
    }
  },
  /** Os números lidos na Eyemobile × os daqui. Não guarda o que foi digitado. */
  compararComissoes: (f: FiltroComissoes, painel: { funcionario_id: string; comissao: string }[]) =>
    pedir<Comissoes>('financeiro/comissoes/comparar', { metodo: 'POST', corpo: { ...f, painel } }),
  definirVendedor: (f: FiltroComissoes, chave: string, vendedor: string | null) =>
    pedir<unknown>('financeiro/comissoes/vendedor', { metodo: 'POST', corpo: { chave, vendedor, de: f.de, ate: f.ate } }),
  previaFolha: (f: FiltroComissoes, mes: string) => pedir<PreviaFolha>('financeiro/comissoes/folha/previa', { metodo: 'POST', corpo: { ...f, mes } }),
  /** `esperado` = os valores da prévia: se as vendas mudaram, o backend recusa. */
  lancarNaFolha: (f: FiltroComissoes, mes: string, esperado: Record<string, string>, aceitarDuvidas: boolean) =>
    pedir<unknown>('financeiro/comissoes/folha', { metodo: 'POST', corpo: { ...f, mes, pessoas: Object.keys(esperado), esperado, aceitar_duvidas: aceitarDuvidas } }),
  lancamentosDaFolha: async (): Promise<LancamentoFolha[]> => {
    try {
      return (await pedir<{ itens: LancamentoFolha[] }>('financeiro/comissoes/folha/lancamentos')).itens;
    } catch (e) {
      if (semRota(e)) return [];
      throw e;
    }
  },
  reverterDaFolha: (id: string, motivo: string) => pedir<unknown>(`financeiro/comissoes/folha/lancamentos/${id}/reverter`, { metodo: 'POST', corpo: { motivo } }),
  consumo: async (de: string, ate: string): Promise<ConsumoInterno> => {
    const r = await pedir<ConsumoInterno>('consumo-interno', { query: { de, ate, detalhar: true } });
    return r.disponivel && r.pessoas.some((p) => !p.resumo) ? { ...r, disponivel: false, motivo: SEM_ROTA } : r;
  },
  registrarAcerto: (a: { pessoa: string; valor: string; dia: string; referente_ate: string; nota: string }) =>
    pedir<{ id: string }>('consumo-interno/acertos', { metodo: 'POST', corpo: a }),
  cancelarAcerto: (id: string) => pedir<void>(`consumo-interno/acertos/${id}/cancelar`, { metodo: 'POST' }),
};
