// Visão de hoje (19/12/2026, ordem do dono): só funcionário, cargo, horário previsto, entrada, saída e situação, numa
// lista só (dados reais do GET /painel). Sem alerta de revisão, sem contador e sem botão de revisar: marcações antigas não
// poluem a tela. A situação é objetiva e não vira falta: Trabalhando, Em intervalo, Encerrado, Marcação incompleta, Sem
// marcação (passou do horário previsto sem entrada — pode ser falta OU falha do tablet) e Previsto (ainda não começou).
// O histórico e a correção de cada pessoa ficam na ficha (Funcionários → ficha → Ponto).
import { UserPlus } from 'lucide-preact';
import type { Consulta } from '../../lib/consulta';
import type { LinhaEspelho, PainelEquipe, StatusDia } from '../../lib/tipos/equipe';
import { horaDe } from '../../lib/formato';
import { Botao, Cartao, Situacao, type Tom } from '../../ui/base';
import { Dados, Vazio } from '../../ui/estados';
import { Tabela, type Coluna } from '../../ui/tabela';
import type { PermissoesEquipe } from './comum';

type Estado = 'trabalhando' | 'intervalo' | 'incompleta' | 'sem_marcacao' | 'previsto' | 'encerrado' | 'folga' | 'sem_escala';

/** Status do backend → estado objetivo da tela de hoje (só agrupa o que o backend já decidiu; nada é inventado). */
const ESTADO: Record<StatusDia, Estado> = {
  trabalhando: 'trabalhando',
  em_intervalo: 'intervalo',
  pendente_revisao: 'incompleta',
  atrasado: 'sem_marcacao',
  ausente: 'sem_marcacao',
  aguardando: 'previsto',
  previsto: 'previsto',
  encerrada: 'encerrado',
  folga: 'folga',
  sem_escala: 'sem_escala',
};

const ROTULO: Record<Estado, string> = {
  trabalhando: 'Trabalhando',
  intervalo: 'Em intervalo',
  incompleta: 'Marcação incompleta',
  sem_marcacao: 'Sem marcação',
  previsto: 'Previsto',
  encerrado: 'Encerrado',
  folga: 'Folga',
  sem_escala: 'Sem escala',
};

const TOM: Record<Estado, Tom> = {
  trabalhando: 'ok', intervalo: 'info', incompleta: 'neutro', sem_marcacao: 'neutro', previsto: 'apagado', encerrado: 'apagado', folga: 'apagado', sem_escala: 'apagado',
};

/** Ordem na lista: quem está na casa, quem falta marcar, quem ainda vem e quem já saiu. */
const ORDEM: Estado[] = ['trabalhando', 'intervalo', 'incompleta', 'sem_marcacao', 'previsto', 'encerrado', 'folga', 'sem_escala'];
const estado = (l: LinhaEspelho): Estado => ESTADO[l.status] ?? 'previsto';

function pessoasDoDia(p: PainelEquipe): LinhaEspelho[] {
  const vistas = new Map<string, LinhaEspelho>();
  // `atrasados` repete quem já está em outra lista (chegou atrasado ou ainda não chegou): não entra de novo.
  for (const l of [...p.presentes, ...p.em_intervalo, ...p.pendencias, ...p.ausentes, ...p.ainda_nao_chegaram, ...p.jornada_encerrada]) {
    if (!vistas.has(l.funcionario_id)) vistas.set(l.funcionario_id, l);
  }
  const pos = (l: LinhaEspelho) => ORDEM.indexOf(estado(l));
  return [...vistas.values()].sort((a, b) => pos(a) - pos(b)
    || String(a.previsto.entrada ?? '').localeCompare(String(b.previsto.entrada ?? '')) || a.nome_exibicao.localeCompare(b.nome_exibicao, 'pt-BR'));
}

const previsto = (l: LinhaEspelho) => (l.previsto.entrada ? `${horaDe(l.previsto.entrada)}–${horaDe(l.previsto.saida)}` : '—');
const situacao = (l: LinhaEspelho) => <Situacao tom={TOM[estado(l)]}>{ROTULO[estado(l)]}</Situacao>;

export function Hoje({ consulta, perm, aoCadastrar }: { consulta: Consulta<PainelEquipe>; perm: PermissoesEquipe; aoCadastrar: () => void }) {
  const colunas: Coluna<LinhaEspelho>[] = [
    { id: 'nome', titulo: 'Funcionário', celula: (l) => <span class="principal-celula">{l.nome_exibicao}</span> },
    { id: 'cargo', titulo: 'Cargo', prioridade: 'media', celula: (l) => <span class="fraco">{l.cargo || '—'}</span> },
    { id: 'previsto', titulo: 'Previsto', prioridade: 'media', celula: (l) => <span class="num">{previsto(l)}</span> },
    { id: 'entrada', titulo: 'Entrada', celula: (l) => <span class="num">{horaDe(l.entrada)}</span> },
    { id: 'saida', titulo: 'Saída', celula: (l) => <span class="num">{horaDe(l.saida)}</span> },
    { id: 'situacao', titulo: 'Situação', celula: situacao },
  ];
  return (
    <Dados consulta={consulta} recurso="O módulo Funcionários">
      {(p) => {
        if (!p.indicadores.funcionarios_ativos) {
          return (
            <Cartao>
              <Vazio
                icone={<UserPlus aria-hidden="true" />}
                titulo="Nenhum funcionário cadastrado"
                acao={perm.gerenciar && <Botao variante="primario" onClick={aoCadastrar}>Cadastrar funcionário</Botao>}
              >
                Cadastre os funcionários para acompanhar entradas e saídas.
              </Vazio>
            </Cartao>
          );
        }
        const linhas = pessoasDoDia(p);
        const conta = (e: Estado) => linhas.filter((l) => estado(l) === e).length;
        const naCasa = conta('trabalhando') + conta('intervalo');
        const sairam = conta('encerrado');
        const resumo = [`${naCasa} trabalhando`, sairam ? `${sairam} ${sairam === 1 ? 'encerrou' : 'encerraram'}` : ''].filter(Boolean).join(' · ');
        return (
          <Cartao titulo="Hoje" descricao={resumo} justo>
            <Tabela
              rotulo="Funcionários de hoje"
              colunas={colunas}
              linhas={linhas}
              chave={(l) => l.funcionario_id}
              movel={(l) => (
                <div class="pilha pilha--p">
                  <div class="linha linha--entre"><strong>{l.nome_exibicao}</strong>{situacao(l)}</div>
                  <span class="fraco num">{l.cargo ? `${l.cargo} · ` : ''}Previsto {previsto(l)} · entrada {horaDe(l.entrada)} · saída {horaDe(l.saida)}</span>
                </div>
              )}
              vazio={<Vazio compacto titulo="Ninguém previsto para hoje" />}
            />
          </Cartao>
        );
      }}
    </Dados>
  );
}
