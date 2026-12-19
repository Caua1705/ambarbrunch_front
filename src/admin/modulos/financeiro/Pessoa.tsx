// 0079 (19/12/2026): a despesa de UMA pessoa da equipe aponta o funcionário do cadastro (sem digitar o nome de novo) e a
// finalidade (salário, adiantamento, passagem...). Campo contextual: aparece sozinho nas categorias de pessoal (Folha,
// Passagens, Extras, Alimentação de funcionários) e, nas outras, só por "Ligar a um funcionário". Nunca obrigatório:
// despesa coletiva fica sem pessoa; folha/passagens de várias pessoas ligam cada ITEM (detalhamento). Quem não pode ler
// a lista de funcionários não vê o campo.
import { useState } from 'preact/hooks';
import { UserRound } from 'lucide-preact';
import type { FinalidadePessoal } from '../../lib/tipos/financeiro';
import { useFuncionariosAtivos } from '../equipe/comum';
import { equipe } from '../../lib/api/equipe';
import { useConsulta } from '../../lib/consulta';
import type { ItemForm, PessoaItem } from './Detalhamento';
import { Botao, Campo } from '../../ui/base';

export const FINALIDADES: { v: FinalidadePessoal; r: string }[] = [
  { v: 'salario', r: 'Salário' },
  { v: 'adiantamento', r: 'Adiantamento' },
  { v: 'passagem', r: 'Passagem' },
  { v: 'extra', r: 'Extra' },
  { v: 'comissao', r: 'Comissão' },
  { v: 'ajuste', r: 'Ajuste' },
  { v: 'alimentacao', r: 'Alimentação' },
  { v: 'outros', r: 'Outros pagamentos' },
];
export const rotuloFinalidade = (f?: FinalidadePessoal | null) => FINALIDADES.find((x) => x.v === f)?.r ?? null;

/** Finalidade que a categoria já diz (Folha fica em aberto: salário, adiantamento ou comissão). */
const PELA_CATEGORIA: Record<string, FinalidadePessoal> = { passagens: 'passagem', diarias_extras: 'extra', beneficios: 'alimentacao' };
export const CATEGORIAS_PESSOAIS = new Set(['folha', 'passagens', 'diarias_extras', 'beneficios']);

export function CampoFuncionario({ categoria, funcionario, finalidade, aoMudar }: {
  categoria: string;
  funcionario: string;
  finalidade: FinalidadePessoal | '';
  aoMudar: (funcionario: string, finalidade: FinalidadePessoal | '') => void;
}) {
  const lista = useFuncionariosAtivos();
  const [aberto, setAberto] = useState(false);
  if (lista.erro) return null;
  const contextual = CATEGORIAS_PESSOAIS.has(categoria) || !!funcionario || aberto;
  if (!contextual) {
    return (
      <div class="linha">
        <Botao tamanho="p" variante="fantasma" icone={<UserRound aria-hidden="true" />} onClick={() => setAberto(true)}>Ligar a um funcionário</Botao>
      </div>
    );
  }
  const pessoas = lista.dados?.itens ?? [];
  return (
    <div class="grade-campos">
      <Campo rotulo="Funcionário" opcional ajuda="Só quando o pagamento é de uma pessoa. Despesa da equipe toda fica sem.">
        {(id, d) => (
          <select id={id} class="selecao" aria-describedby={d} value={funcionario}
            onChange={(e) => { const f = e.currentTarget.value; aoMudar(f, f ? (finalidade || PELA_CATEGORIA[categoria] || '') : ''); }}>
            <option value="">Nenhum</option>
            {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome_exibicao}{p.cargo ? ` · ${p.cargo}` : ''}</option>)}
          </select>
        )}
      </Campo>
      {funcionario && (
        <Campo rotulo="Finalidade" opcional>
          {(id, d) => (
            <select id={id} class="selecao" aria-describedby={d} value={finalidade} onChange={(e) => aoMudar(funcionario, e.currentTarget.value as FinalidadePessoal | '')}>
              <option value="">Não informada</option>
              {FINALIDADES.map((f) => <option key={f.v} value={f.v}>{f.r}</option>)}
            </select>
          )}
        </Campo>
      )}
    </div>
  );
}

/** 19/12: pessoas para o funcionário de CADA item (Ajustar itens, conta fixa, detalhamento novo). Aparece nas categorias de
 *  pessoal ou quando algum item já tem pessoa; inclui inativos (o histórico continua ligado a quem saiu). Sem permissão
 *  para ler a equipe: null (o campo some e o vínculo fica como está). */
export function usePessoasDosItens(categoria: string, itens: ItemForm[]): PessoaItem[] | null {
  const lista = useConsulta('equipe:funcionarios:todos', () => equipe.funcionarios({ limite: 200 }));
  if (lista.erro || !lista.dados) return null;
  if (!CATEGORIAS_PESSOAIS.has(categoria) && !itens.some((i) => i.pessoa)) return null;
  return lista.dados.itens.map((p) => ({ id: p.id, nome: `${p.nome_exibicao}${p.cargo ? ` · ${p.cargo}` : ''}`, ativo: p.ativo }));
}
