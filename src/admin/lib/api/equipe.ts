// Equipe e Ponto: /admin/api/ponto/* → /admin/ponto/* do backend.
import { converterErro, ErroApi, novaChave, pedir, unidadeDaPagina, montarQuery } from './cliente';
import type {
  AjusteEntrada,
  ConferenciaPassagens,
  ConferenciaFolha,
  DecisaoDia,
  FechamentoSemana,
  RegraPassagem,
  RegraPassagemEntrada,
  Remuneracao,
  Correspondencia,
  Ajuste,
  Dispositivo,
  Escala,
  EscalaEntrada,
  EstadoBiometria,
  ExcecaoEntrada,
  Funcionario,
  FuncionarioEntrada,
  Jornada,
  JornadaDetalhe,
  LinhaEspelho,
  LinhaProgramacao,
  Marcacao,
  Pagina,
  PainelEquipe,
  PrevisaoEntrada,
  RegistroAuditoria,
  ResultadoFacial,
  SessaoFacial,
  StatusDia,
  TipoBatida,
  VersaoEntrada,
} from '../tipos/equipe';

const P = 'ponto';
const TEMPO_ENVIO = 30_000;

/** 0075: chave Pix (só máscara; a completa só por `revelarPix`, auditado). */
export interface ChavePix {
  id: string;
  tipo: 'cpf' | 'cnpj' | 'telefone' | 'email' | 'aleatoria';
  tipo_rotulo: string;
  chave: string;
  beneficiario: string;
  vigente_de: string;
  observacao: string | null;
  criado_em: string;
  cancelado_em: string | null;
  cancelado_motivo: string | null;
  futura: boolean;
}
export interface DocumentoRestrito {
  id: string;
  tipo: 'atestado' | 'declaracao' | 'outro';
  tipo_rotulo: string;
  arquivo_id: string | null;
  inicio: string | null;
  fim: string | null;
  situacao: 'recebido' | 'conferido';
  observacao: string | null;
  criado_em: string;
  cancelado_em: string | null;
  cancelado_motivo: string | null;
}
export interface ItemPagamento {
  despesa_id: string;
  conta: string;
  categoria: string;
  competencia: string;
  vencimento: string | null;
  item: string;
  valor_base: string;
  acrescimos: string;
  descontos: string;
  ajustes: { tipo: 'acrescimo' | 'desconto'; descricao: string; valor: string }[];
  previsto: string;
  confirmado: string | null;
  pago: string;
  saldo: string | null;
  situacao: 'pago' | 'parcial' | 'pendente' | 'pago_agrupado' | 'agrupado' | null;
}
export interface PessoaPagamento {
  funcionario_id: string;
  nome: string;
  cargo: string | null;
  ativo: boolean;
  beneficiario: string | null;
  pix: { id: string; tipo: ChavePix['tipo']; chave: string } | null;
  salario_vigente: { tipo: string; valor: string } | null;
  itens: ItemPagamento[];
  fechamentos_semana: { semana: string; situacao: string; lancado: boolean }[];
  previsto: string;
  confirmado: string;
  pago: string;
  /** null = pagamento em grupo: não dá para saber quanto falta para a pessoa (nunca é zero). */
  a_pagar: string | null;
  a_pagar_conhecido?: string;
  pendencias: string[];
}
export interface RelacaoPagamentos {
  de: string;
  ate: string;
  pessoas: PessoaPagamento[];
  total: { previsto: string; confirmado: string; pago: string; a_pagar: string };
  itens_sem_vinculo: ItemPagamento[];
  /** 29/12: contas pagas em parte por uma transferência só. */
  contas_agrupadas?: { despesa_id: string; conta: string; valor: string; pago: string; falta_pagar: string; pessoas: string[] }[];
  aviso: string;
}

export interface PagamentosDaPessoa {
  itens: { despesa_id: string; descricao: string; competencia: string; categoria: string; finalidade: string | null; valor: string; pago: string; origem: 'despesa' | 'item'; situacao?: ItemPagamento['situacao']; pago_agrupado?: boolean }[];
  total: string;
  pago: string;
}

export const equipe = {
  pix: (funcionarioId: string) => pedir<{ atual: ChavePix | null; itens: ChavePix[] }>(`${P}/funcionarios/${funcionarioId}/pix`),
  registrarPix: (funcionarioId: string, corpo: { tipo: ChavePix['tipo']; chave: string; beneficiario: string; vigente_de: string; observacao: string | null }) =>
    pedir<{ id: string; chave: string; aviso: string | null }>(`${P}/funcionarios/${funcionarioId}/pix`, { metodo: 'POST', corpo }),
  cancelarPix: (id: string, motivo: string) => pedir<void>(`${P}/pix/${id}/cancelar`, { metodo: 'POST', corpo: { motivo } }),
  revelarPix: (id: string) => pedir<{ chave: string }>(`${P}/pix/${id}/revelar`, { metodo: 'POST' }),
  pagamentos: (de: string, ate: string) => pedir<RelacaoPagamentos>(`${P}/pagamentos`, { query: { de, ate } }),
  /** 0079: o que foi pago à pessoa (despesas ligadas e itens de folha/passagens), só leitura. Só Proprietário. */
  pagamentosDoFuncionario: (funcionarioId: string, meses = 6) => pedir<PagamentosDaPessoa>(`${P}/funcionarios/${funcionarioId}/pagamentos`, { query: { meses } }),
  documentos: (funcionarioId: string) => pedir<{ itens: DocumentoRestrito[] }>(`${P}/funcionarios/${funcionarioId}/documentos`),
  registrarDocumento: (funcionarioId: string, corpo: { tipo: DocumentoRestrito['tipo']; arquivo_id: string | null; inicio: string | null; fim: string | null; observacao: string | null }) =>
    pedir<{ id: string }>(`${P}/funcionarios/${funcionarioId}/documentos`, { metodo: 'POST', corpo }),
  conferirDocumento: (id: string) => pedir<void>(`${P}/documentos/${id}/conferir`, { metodo: 'POST' }),
  cancelarDocumento: (id: string, motivo: string) => pedir<void>(`${P}/documentos/${id}/cancelar`, { metodo: 'POST', corpo: { motivo } }),
  linkDocumento: (id: string) => pedir<{ url: string; mime: string }>(`${P}/documentos/${id}/arquivo`),
  painel: (data?: string) => pedir<PainelEquipe>(`${P}/painel`, { query: { data } }),

  funcionarios: (q: { ativo?: boolean; busca?: string; limite?: number; deslocamento?: number } = {}) => pedir<Pagina<Funcionario>>(`${P}/funcionarios`, { query: q }),
  funcionario: (id: string) => pedir<Funcionario>(`${P}/funcionarios/${id}`),
  /** 0066: itens da folha/passagens × cadastro de Funcionários (ligado só por uma pessoa). */
  correspondencia: () => pedir<Correspondencia>(`${P}/correspondencia`),
  vincular: (corpo: { recorrencia_id: string; ordem: number; funcionario_id: string | null }) => pedir<{ ok: boolean }>(`${P}/correspondencia`, { metodo: 'POST', corpo }),
  conferenciaPassagens: (semana: string) => pedir<ConferenciaPassagens>(`${P}/passagens/conferencia`, { query: { semana } }),
  /** Salário com vigência (só o Proprietário — o backend confere financeiro.configurar). */
  remuneracoes: (funcionarioId: string) => pedir<{ itens: Remuneracao[] }>(`${P}/funcionarios/${funcionarioId}/remuneracoes`),
  registrarRemuneracao: (funcionarioId: string, corpo: { vigente_de: string; tipo: string; valor: string; observacao?: string | null }) =>
    pedir<{ id: string }>(`${P}/funcionarios/${funcionarioId}/remuneracoes`, { metodo: 'POST', corpo }),
  cancelarRemuneracao: (id: string) => pedir<void>(`${P}/remuneracoes/${id}`, { metodo: 'DELETE' }),
  /** Regra de passagem com vigência (gerência). */
  regrasPassagem: (funcionarioId: string) => pedir<{ itens: RegraPassagem[] }>(`${P}/funcionarios/${funcionarioId}/passagens`),
  registrarRegraPassagem: (funcionarioId: string, corpo: RegraPassagemEntrada) =>
    pedir<{ id: string }>(`${P}/funcionarios/${funcionarioId}/passagens`, { metodo: 'POST', corpo }),
  cancelarRegraPassagem: (id: string) => pedir<void>(`${P}/passagens/${id}`, { metodo: 'DELETE' }),
  /** 0072: fechamento semanal (ponto + passagens por pessoa). */
  fechamentoSemana: (semana: string) => pedir<FechamentoSemana>(`${P}/fechamento-semana`, { query: { semana } }),
  revisarFechamento: (semana: string, funcionarioId: string, corpo: { decisoes: Record<string, DecisaoDia>; ajuste_valor: string | null; ajuste_motivo: string | null; observacao: string | null; versao: number | null }) =>
    pedir<{ id: string; versao: number }>(`${P}/fechamento-semana/${semana}/${funcionarioId}`, { metodo: 'PUT', corpo }),
  confirmarFechamento: (semana: string, funcionarioId: string, versao: number | null) =>
    pedir<{ situacao: string; diferenca: string | null }>(`${P}/fechamento-semana/${semana}/${funcionarioId}/confirmar`, { metodo: 'POST', corpo: { versao } }),
  reabrirFechamento: (semana: string, funcionarioId: string, motivo: string) =>
    pedir<void>(`${P}/fechamento-semana/${semana}/${funcionarioId}/reabrir`, { metodo: 'POST', corpo: { motivo } }),
  /** `ciente`: a pessoa viu o ajuste feito à mão (409 ajuste_manual_existente) e a diferença é outra. */
  lancarFechamento: (semana: string, funcionarioId: string, ciente = false) =>
    pedir<{ despesa_id: string; competencia: string; valor: string }>(`${P}/fechamento-semana/${semana}/${funcionarioId}/lancar`, { metodo: 'POST', query: { ciente_ajuste_manual: ciente || undefined } }),
  /** Salário × folha (só o Proprietário). */
  conferenciaFolha: (mes: string) => pedir<ConferenciaFolha>(`${P}/folha/conferencia`, { query: { mes } }),
  aplicarSalario: (corpo: { funcionario_id: string; recorrencia_id: string; ordem: number; a_partir_de: string }) =>
    pedir<{ valor_previsto: string }>(`${P}/folha/aplicar-salario`, { metodo: 'POST', corpo }),
  criarFuncionario: (corpo: FuncionarioEntrada) => pedir<Funcionario>(`${P}/funcionarios`, { metodo: 'POST', corpo }),
  alterarFuncionario: (id: string, corpo: FuncionarioEntrada) => pedir<Funcionario>(`${P}/funcionarios/${id}`, { metodo: 'PATCH', corpo }),
  inativar: (id: string, motivo: string, data_desligamento?: string) => pedir<Funcionario>(`${P}/funcionarios/${id}/inativar`, { metodo: 'POST', corpo: { motivo, ...(data_desligamento ? { data_desligamento } : {}) } }),
  ativar: (id: string) => pedir<Funcionario>(`${P}/funcionarios/${id}/ativar`, { metodo: 'POST' }),
  historico: (id: string) => pedir<Pagina<RegistroAuditoria>>(`${P}/funcionarios/${id}/historico`),

  escalas: () => pedir<Escala[]>(`${P}/escalas`),
  criarEscala: (corpo: EscalaEntrada) => pedir<Escala>(`${P}/escalas`, { metodo: 'POST', corpo }),
  alterarEscala: (id: string, corpo: Partial<Pick<Escala, 'nome' | 'descricao' | 'valida_ate' | 'ativa'>>) => pedir<Escala>(`${P}/escalas/${id}`, { metodo: 'PATCH', corpo }),
  novaVersao: (id: string, corpo: VersaoEntrada) => pedir<Escala>(`${P}/escalas/${id}/versoes`, { metodo: 'POST', corpo }),
  atribuir: (escalaId: string, funcionario_id: string, vigente_de: string) => pedir(`${P}/escalas/${escalaId}/atribuicoes`, { metodo: 'POST', corpo: { funcionario_id, vigente_de } }),
  /** Desfaz atribuição que ainda não começou: sem `escala_id`, volta à anterior; com ela, troca pela certa na mesma data. */
  cancelarAtribuicao: (escalaId: string, atribuicaoId: string, escala_id?: string) => pedir(`${P}/escalas/${escalaId}/atribuicoes/${atribuicaoId}/cancelar`, { metodo: 'POST', ...(escala_id ? { corpo: { escala_id } } : {}) }),
  criarExcecao: (funcionarioId: string, corpo: ExcecaoEntrada) => pedir(`${P}/funcionarios/${funcionarioId}/excecoes`, { metodo: 'POST', corpo }),
  cancelarExcecao: (funcionarioId: string, excecaoId: string) => pedir<void>(`${P}/funcionarios/${funcionarioId}/excecoes/${excecaoId}/cancelar`, { metodo: 'POST' }),
  programacao: (de: string, ate: string) => pedir<LinhaProgramacao[]>(`${P}/programacao`, { query: { de, ate } }),

  dispositivos: () => pedir<Dispositivo[]>(`${P}/dispositivos`),
  criarDispositivo: (nome: string) => pedir<Dispositivo>(`${P}/dispositivos`, { metodo: 'POST', corpo: { nome } }),
  trocarCredencial: (id: string) => pedir<Dispositivo>(`${P}/dispositivos/${id}/trocar-credencial`, { metodo: 'POST' }),
  revogarDispositivo: (id: string, motivo: string) => pedir<Dispositivo>(`${P}/dispositivos/${id}/revogar`, { metodo: 'POST', corpo: { motivo } }),

  biometria: (id: string) => pedir<EstadoBiometria>(`${P}/funcionarios/${id}/biometria`),
  iniciarCadastroFacial: (id: string) => pedir<SessaoFacial>(`${P}/funcionarios/${id}/biometria/cadastro`, { metodo: 'POST' }),
  iniciarTesteFacial: (id: string) => pedir<SessaoFacial>(`${P}/funcionarios/${id}/biometria/teste`, { metodo: 'POST' }),
  confirmarBiometria: (id: string) => pedir<EstadoBiometria>(`${P}/funcionarios/${id}/biometria/confirmar`, { metodo: 'POST' }),
  revogarBiometria: (id: string, motivo: string) => pedir<EstadoBiometria>(`${P}/funcionarios/${id}/biometria/revogar`, { metodo: 'POST', corpo: { motivo } }),

  marcacoes: (q: { de: string; ate: string; funcionario_id?: string; limite?: number }) => pedir<Pagina<Marcacao>>(`${P}/marcacoes`, { query: q }),
  jornadas: (q: { de: string; ate: string; funcionario_id?: string }) => pedir<Pagina<Jornada>>(`${P}/jornadas`, { query: q }),
  jornada: (id: string) => pedir<JornadaDetalhe>(`${P}/jornadas/${id}`),
  corrigirPrevisao: (id: string, corpo: PrevisaoEntrada) => pedir<Jornada>(`${P}/jornadas/${id}/previsao`, { metodo: 'POST', corpo }),
  espelho: (q: { de: string; ate: string; funcionario_id?: string; status?: StatusDia; somente_a_conferir?: boolean; somente_atrasos?: boolean; limite?: number; deslocamento?: number }) => pedir<Pagina<LinhaEspelho>>(`${P}/relatorios/espelho`, { query: q }),
  ajustes: (q: { de: string; ate: string; funcionario_id?: string; limite?: number }) => pedir<Pagina<Ajuste>>(`${P}/ajustes`, { query: q }),
  auditoria: (q: { entidade?: string; funcionario_id?: string; limite?: number; deslocamento?: number }) => pedir<Pagina<RegistroAuditoria>>(`${P}/auditoria`, { query: q }),

  registrarAssistida: (corpo: { funcionario_id: string; justificativa: string; tipo?: TipoBatida | null }, chave: string) => pedir<Marcacao>(`${P}/marcacoes/assistidas`, { metodo: 'POST', corpo, idempotencia: chave }),
  ajustar: (corpo: AjusteEntrada, chave: string) => pedir<{ ajuste: Ajuste; jornada: Jornada; repetido: boolean }>(`${P}/ajustes`, { metodo: 'POST', corpo, idempotencia: chave }),
};

/**
 * Envio dos quadros do cadastro facial. Com `captura_token`, vão direto à API: não passam pelo servidor do painel nem têm o
 * limite de 4,5 MB da Vercel. Esse token vale só para esta sessão. Sem ele, vão pela ponte.
 */
export async function enviarCapturaFacial(sessao: SessaoFacial, formulario: FormData, apiUrl: string | null): Promise<ResultadoFacial> {
  if (!sessao.captura_token || !apiUrl) return pedir<ResultadoFacial>(`${P}/biometria/sessoes/${sessao.sessao_id}/captura`, { metodo: 'POST', formulario });
  let res: Response;
  try {
    res = await fetch(`${apiUrl}/admin/ponto/biometria/sessoes/${sessao.sessao_id}/captura-direta`, {
      method: 'POST',
      headers: { Accept: 'application/json', Authorization: `Bearer ${sessao.captura_token}` },
      body: formulario,
      credentials: 'omit',
      signal: AbortSignal.timeout(TEMPO_ENVIO),
    });
  } catch {
    throw new ErroApi('rede', 'Sem conexão. Confira a internet e tente de novo.');
  }
  if (res.ok) return (await res.json()) as ResultadoFacial;
  throw await converterErro(res);
}

/** CSV do fechamento semanal (0072). */
export async function baixarFechamento(semana: string) {
  const unidade = unidadeDaPagina();
  const res = await fetch(`/admin/api/${P}/fechamento-semana/exportar${montarQuery({ semana })}`, {
    headers: unidade ? { 'X-Painel-Unidade': unidade } : {},
    credentials: 'same-origin',
  }).catch(() => {
    throw new ErroApi('rede', 'Sem conexão. Confira a internet e tente de novo.');
  });
  if (!res.ok) throw await converterErro(res);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `fechamento-semana-${semana}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** CSV do relatório: baixado pela ponte e salvo pelo navegador. */
export async function baixarRelatorio(relatorio: 'espelho' | 'resumo' | 'correcoes', de: string, ate: string, funcionario_id?: string) {
  const unidade = unidadeDaPagina();
  const res = await fetch(`/admin/api/${P}/relatorios/exportar${montarQuery({ relatorio, de, ate, funcionario_id })}`, {
    headers: unidade ? { 'X-Painel-Unidade': unidade } : {},
    credentials: 'same-origin',
  }).catch(() => {
    throw new ErroApi('rede', 'Sem conexão. Confira a internet e tente de novo.');
  });
  if (!res.ok) throw await converterErro(res);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `ponto-${relatorio}-${de}-${ate}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** 0075: relação de pagamentos em CSV, com a chave Pix completa (auditado no backend). */
export async function baixarPagamentos(de: string, ate: string) {
  const unidade = unidadeDaPagina();
  const res = await fetch(`/admin/api/${P}/pagamentos.csv${montarQuery({ de, ate })}`, {
    headers: unidade ? { 'X-Painel-Unidade': unidade } : {},
    credentials: 'same-origin',
  }).catch(() => {
    throw new ErroApi('rede', 'Sem conexão. Confira a internet e tente de novo.');
  });
  if (!res.ok) throw await converterErro(res);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `pagamentos-${de}-${ate}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export { novaChave };
