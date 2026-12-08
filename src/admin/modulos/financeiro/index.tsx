// Financeiro: Movimentações | Contas a pagar | Contas recorrentes | Pendências | Repasses (Conjunto → Âmbar e Roll, só
// com financeiro.ver_societario; Repasses fica por último; substitui os antigos Acertos). Movimentações (despesas, outras receitas e pagamentos: consultar e registrar), Contas a
// pagar (o que falta pagar, vencidas, parciais, pagas e as contas fixas) e Pendências (só despesa sem categoria e/ou
// sem pagador; Banco, Stone, Acertos e os documentos da Júlia ficam como conferências secundárias dentro dela).
// Relatórios saiu da navegação: os endereços antigos (?aba=relatorios, sino, Visão Geral) ainda abrem a mesma tela,
// sem aba — nada do backend foi apagado. Cadastros (categorias, fornecedores) ficam em Configurações → Financeiro. O painel executivo é a
// Visão Geral: aqui não há um segundo dashboard. Gerente e Proprietário; o que é só do Proprietário (participação,
// fechar e reabrir) segue as permissões que o backend manda.
import { useEffect, useState } from 'preact/hooks';
import type { ContextoPainel } from '../../lib/sessao';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { lerParam, gravarParams } from '../../lib/rotas';
import { Raiz } from '../../ui/camadas';
import { Abas } from '../../ui/base';
import { Esqueleto } from '../../ui/estados';
import { Movimentacoes } from './Movimentacoes';
import { ContasAPagar } from './Contas';
import { DetalheDespesa } from './DetalheDespesa';
import { useConfirmacao } from '../../ui/camadas';
import { Pendencias } from './Pendencias';
import { Relatorios } from './Relatorios';
import { Repasses } from './Repasses';
import { ValoresReceber } from './ValoresReceber';
import { ContasRecorrentes } from './ContasRecorrentes';
import { UsuarioFinanceiro, UnidadesFinanceiro, temPermissao } from './comum';
import '../../estilos/financeiro.css';

export type Aba = 'movimentacoes' | 'contas' | 'recorrentes' | 'pendencias' | 'repasses' | 'a-receber' | 'relatorios';
const ABAS: Aba[] = ['movimentacoes', 'contas', 'recorrentes', 'pendencias', 'repasses', 'a-receber', 'relatorios'];
/** Só com financeiro.ver_societario (dinheiro entre empresas e sócios). */
const SOCIETARIAS: Aba[] = ['repasses', 'a-receber'];

/** Cadastro que saiu do Financeiro: o endereço antigo leva à seção de Configurações que o mostra agora. */
const CADASTROS = ['categorias', 'fornecedores'];
export const hrefCadastro = (c: string) => `/admin/configuracoes?secao=financeiro&cadastro=${c}`;
/** Endereço antigo de um cadastro (antes em Relatórios e cadastros, hoje em Configurações), ou null. */
function cadastroAntigo(): string | null {
  const a = lerParam('aba');
  const relatorio = lerParam('relatorio');
  return a === 'categorias' ? 'categorias' : a === 'relatorios' && relatorio && CADASTROS.includes(relatorio) ? relatorio : null;
}

/**
 * Aba da URL, aceitando os endereços antigos (links salvos, sino, Estoque, a Visão Geral e o backend ainda mandam
 * alguns). Cada endereço antigo cai na aba nova que faz a mesma coisa, com o parâmetro que escolhe a parte; o que não
 * existe mais (um parâmetro de outra tela) é limpo para não confundir a tela nova.
 */
function abaDaUrl(): Aba {
  const a = lerParam('aba');
  const mudar = (extras: Record<string, string | null>) => gravarParams(extras);
  const vista = lerParam('vista');
  const relatorio = lerParam('relatorio');

  // ?tipo=a-pagar era o filtro A pagar de Movimentações: hoje é a aba Contas a pagar.
  if ((a === null || a === 'movimentacoes') && lerParam('tipo') === 'a-pagar') {
    mudar({ tipo: null });
    return 'contas';
  }
  if (a === null || a === 'resumo') return 'movimentacoes';
  // Os antigos Acertos (?aba=acertos ou Pendências → Acertos) viraram Repasses.
  if (a === 'acertos' || (a === 'pendencias' && vista === 'acertos')) {
    mudar({ aba: 'repasses', vista: null });
    return 'repasses';
  }
  if (a === 'lancamentos') {
    // ?aba=lancamentos&revisar=1 era a Revisão; &vista=banco, o extrato.
    if (lerParam('revisar') === '1') {
      mudar({ revisar: null, vista: null });
      return 'pendencias';
    }
    if (vista === 'banco') return 'pendencias';
    mudar({ vista: null });
    return 'movimentacoes';
  }
  if (a === 'contas' && (vista === 'recorrentes' || lerParam('situacao') === 'recorrentes')) {
    mudar({ tipo: null, vista: null, situacao: null, aba: 'recorrentes' });
    return 'recorrentes';
  }
  if (a === 'contas') {
    mudar({ tipo: null, vista: null });
    return 'contas';
  }
  if (a === 'contas-fixas' || a === 'configuracoes' || a === 'fixas') {
    mudar({ tipo: null, vista: null, aba: 'recorrentes' });
    return 'recorrentes';
  }
  if (a === 'revisao') {
    mudar({ vista: 'revisao' });
    return 'pendencias';
  }
  if (a === 'conciliacao') {
    // Sem parte escolhida, a antiga aba Conciliação abria no Banco.
    mudar({ vista: vista === 'stone' || vista === 'divergencias' ? vista : 'banco' });
    return 'pendencias';
  }
  if (a === 'taxas') {
    mudar({ vista: 'stone' });
    return 'pendencias';
  }
  if (a === 'vendas') {
    mudar({ relatorio: 'vendas' });
    return 'relatorios';
  }
  if (a === 'resultado') {
    // A antiga aba Resultado tinha sub-vistas (resultado, categorias, evolução, fechamento): viram itens de Relatórios.
    mudar({ relatorio: vista && ['categorias', 'evolucao', 'fechamento'].includes(vista) ? (vista === 'categorias' ? 'por-categoria' : vista) : relatorio ?? 'resultado', vista: null });
    return 'relatorios';
  }
  return (ABAS as string[]).includes(a) ? (a as Aba) : 'movimentacoes';
}

export default function Financeiro({ contexto }: { contexto: ContextoPainel }) {
  // A aba e os filtros vêm da URL, que o servidor não repassa à ilha: o conteúdo só é desenhado no navegador, depois da
  // hidratação (senão o HTML do servidor divergiria do da página aberta em ?aba=pendencias).
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    // Endereço antigo de cadastro: vai direto para Configurações, sem montar uma aba cujas consultas a troca de página
    // cancelaria (o WebKit registra esse cancelamento como erro no console).
    const cadastro = cadastroAntigo();
    if (cadastro) location.replace(hrefCadastro(cadastro));
    else setPronto(true);
  }, []);
  return pronto ? <Conteudo contexto={contexto} /> : <Raiz><Esqueleto linhas={6} altura={32} /></Raiz>;
}

function Conteudo({ contexto }: { contexto: ContextoPainel }) {
  const societario = temPermissao(contexto.usuario, 'financeiro.ver_societario');
  const [aba, setAba] = useState<Aba>(() => {
    const a = abaDaUrl();
    return SOCIETARIAS.includes(a) && !societario ? 'movimentacoes' : a;
  });
  useEffect(() => gravarParams({ aba: aba === 'movimentacoes' ? null : aba }), [aba]);

  // Contagens nas abas, só do que está em aberto: contas vencidas em Contas a pagar; em Pendências, as despesas sem
  // categoria e/ou sem pagador (backend antigo, sem a contagem: despesas em revisão + documentos, como antes).
  const resumo = useConsulta('financeiro/resumo', () => financeiro.resumo());
  const revisar = resumo.dados ? resumo.dados.pendencias?.total ?? resumo.dados.revisao.despesas + resumo.dados.revisao.documentos : null;
  const vencidas = resumo.dados ? resumo.dados.contas.vencidas.qtd : null;

  const ir = (a: Aba) => {
    gravarParams({ tipo: null, situacao: null, revisar: null, vista: null, despesa: null, mes: null, relatorio: null, filtro: null, agrupar: null });
    setAba(a);
    window.scrollTo({ top: 0 });
  };

  const abas: { id: Aba; rotulo: string; contagem?: number | null }[] = [
    { id: 'movimentacoes', rotulo: 'Movimentações' },
    { id: 'contas', rotulo: 'Contas a pagar', contagem: vencidas },
    { id: 'recorrentes', rotulo: 'Contas recorrentes' },
    { id: 'pendencias', rotulo: 'Pendências', contagem: revisar },
    ...(societario ? [{ id: 'repasses' as const, rotulo: 'Repasses' }, { id: 'a-receber' as const, rotulo: 'Valores a receber' }] : []),
  ];
  const [despesa, setDespesa] = useState<string | null>(null);
  const { confirmar, elemento: dialogo } = useConfirmacao();

  return (
    <UsuarioFinanceiro.Provider value={contexto.usuario}>
      <UnidadesFinanceiro.Provider value={{ unidade: contexto.unidade, unidades: contexto.unidades }}>
        <Raiz>
          <Abas<Aba> atual={aba} aoMudar={ir} abas={abas} />
          <div role="tabpanel" id={`painel-${aba}`} aria-labelledby={`aba-${aba}`} class="pilha fin-painel" style={{ gap: '20px' }}>
            {aba === 'movimentacoes' && <Movimentacoes contexto={contexto} />}
            {aba === 'contas' && <ContasAPagar contexto={contexto} abrirDespesa={setDespesa} />}
            {aba === 'pendencias' && <Pendencias contexto={contexto} />}
            {aba === 'recorrentes' && <ContasRecorrentes contexto={contexto} />}
            {aba === 'repasses' && societario && <Repasses confirmar={confirmar} />}
            {aba === 'a-receber' && societario && <ValoresReceber confirmar={confirmar} />}
            {aba === 'relatorios' && <Relatorios contexto={contexto} />}
          </div>
          {aba === 'contas' && <DetalheDespesa id={despesa} aoFechar={() => setDespesa(null)} confirmar={confirmar} />}
          {dialogo}
        </Raiz>
      </UnidadesFinanceiro.Provider>
    </UsuarioFinanceiro.Provider>
  );
}
