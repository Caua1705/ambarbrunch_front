// Conferências da folha e das passagens com o cadastro de Funcionários (0066, 17/12/2026). Desde 19/12 a pessoa de cada
// item (folha, passagens) se escolhe no próprio Financeiro — Ajustar itens e Contas recorrentes —, e estas duas conferências
// aparecem dentro da despesa (folha: salário × folha; passagens: semana × ponto). Só apontam: nada muda sozinho.
import { useState } from 'preact/hooks';
import { equipe } from '../../lib/api/equipe';
import { invalidar, useConsulta } from '../../lib/consulta';
import { dataCurta, mesAno, moeda, somarDias, somarMeses } from '../../lib/formato';
import type { ConferenciaFolha } from '../../lib/tipos/equipe';
import { Aviso, Botao, Cartao, Etiqueta } from '../../ui/base';
import { useConfirmacao } from '../../ui/camadas';
import { Dados, Vazio } from '../../ui/estados';

/** Segunda-feira da semana de `iso`. */
export function segundaDe(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  const dia = (d.getDay() + 6) % 7;
  return somarDias(iso, -dia);
}

/** Passagens da semana × entradas do ponto (dias previstos pela regra de cada pessoa). Nunca desconta. */
export function ConferenciaPassagens({ semanaInicial }: { semanaInicial: string }) {
  const [semana, setSemana] = useState(() => segundaDe(semanaInicial));
  const conf = useConsulta(`equipe:passagens?${semana}`, () => equipe.conferenciaPassagens(semana));
  return (
    <Cartao
      titulo="Passagens da semana × ponto"
      descricao="Dias previstos pela regra de cada pessoa comparados com as entradas do ponto. Só aponta: nenhum desconto é aplicado."
      acoes={
        <span class="linha">
          <Botao tamanho="p" onClick={() => setSemana(somarDias(semana, -7))}>Semana anterior</Botao>
          <Botao tamanho="p" onClick={() => setSemana(somarDias(semana, 7))}>Próxima</Botao>
        </span>
      }
      justo
    >
      <p class="fraco">Semana de {dataCurta(semana, { semana: true })} a {dataCurta(somarDias(semana, 6), { semana: true })}.</p>
      <Dados consulta={conf}>
        {(c) =>
          c.pessoas.length ? (
            <ul class="lista" aria-label="Conferência das passagens">
              {c.pessoas.map((p) => (
                <li key={p.funcionario_id} class="lista__item">
                  <div class="pilha pilha--p">
                    <span>
                      <strong>{p.nome}</strong> <span class="fraco">{p.dias_com_entrada} de {p.dias_previstos} dias com entrada</span>
                      {p.valor_previsto != null && <span class="fraco"> · previsto {moeda(p.valor_previsto)}</span>}
                    </span>
                    {p.divergencias.length ? (
                      p.divergencias.map((x) => (
                        <span key={`${x.dia}-${x.tipo}`} class="linha">
                          <Etiqueta tom={x.tipo === 'sem_como_verificar' ? 'neutro' : 'atencao'}>{dataCurta(x.dia, { semana: true })}</Etiqueta> {x.texto}
                        </span>
                      ))
                    ) : (
                      <Etiqueta tom="ok">Sem divergência</Etiqueta>
                    )}
                  </div>
                </li>
              ))}
              {!!c.sem_regra?.length && <li class="lista__item fraco" data-teste="sem-regra">Sem regra de passagem: {c.sem_regra.join(', ')}.</li>}
            </ul>
          ) : (
            <Vazio titulo="Nenhuma regra de passagem cadastrada">Cadastre a regra de cada pessoa (tarifa, dias, folga) para conferir com o ponto.</Vazio>
          )
        }
      </Dados>
    </Cartao>
  );
}

const SITUACAO_FOLHA: Record<ConferenciaFolha['pessoas'][number]['situacao'], { texto: string; tom: 'ok' | 'atencao' | 'info' | 'apagado' | 'neutro' }> = {
  igual: { texto: 'Igual à folha', tom: 'ok' },
  diferente: { texto: 'Diferente da folha', tom: 'atencao' },
  sem_vinculo: { texto: 'Sem item ligado na folha', tom: 'atencao' },
  sem_salario: { texto: 'Sem salário cadastrado', tom: 'info' },
  nao_mensal: { texto: 'Salário não mensal', tom: 'apagado' },
  sem_dados: { texto: 'Sem dados', tom: 'neutro' },
};

/** Salário cadastrado × item da folha (conta fixa e competência do mês). Só o Proprietário. Aplicar o salário muda a conta fixa
 * daquele mês em diante; competência já paga ou ajustada não muda. */
export function ConferenciaSalarios({ mesInicial }: { mesInicial: string }) {
  const [mes, setMes] = useState(() => mesInicial.slice(0, 8) + '01');
  const chave = `equipe:folha?${mes}`;
  const consulta = useConsulta(chave, () => equipe.conferenciaFolha(mes));
  const { confirmar, elemento } = useConfirmacao();
  const aplicar = (p: ConferenciaFolha['pessoas'][number], c: ConferenciaFolha['pessoas'][number]['contas'][number]) => confirmar({
    titulo: `Levar o salário de ${p.nome} à folha?`,
    texto: `${c.conta} · ${c.item}: de ${moeda(c.valor_base)} para ${moeda(p.salario?.valor)}, a partir de ${mesAno(mes)}. Meses já pagos ou ajustados não mudam.`,
    confirmar: 'Aplicar',
    sucesso: 'Conta fixa atualizada.',
    acao: async () => {
      await equipe.aplicarSalario({ funcionario_id: p.funcionario_id, recorrencia_id: c.recorrencia_id, ordem: c.ordem, a_partir_de: mes });
      invalidar(chave);
      invalidar('financeiro');
    },
  });
  return (
    <Cartao
      titulo="Salário × folha"
      descricao="Compara o salário cadastrado de cada pessoa com o item dela na conta fixa da folha. O salário cadastrado vai sozinho para a folha em aberto; aqui aparecem as que alguém ajustou à mão."
      acoes={
        <span class="linha">
          <Botao tamanho="p" onClick={() => setMes(somarMeses(mes, -1))}>Mês anterior</Botao>
          <Botao tamanho="p" onClick={() => setMes(somarMeses(mes, 1))}>Próximo</Botao>
        </span>
      }
      justo
    >
      <p class="fraco">Competência {mesAno(mes)}.</p>
      <Dados consulta={consulta}>
        {(d) => d.pessoas.length ? (
          <div class="pilha">
            <ul class="lista" aria-label="Salário × folha">
              {d.pessoas.map((p) => {
                const s = SITUACAO_FOLHA[p.situacao];
                return (
                  <li key={p.funcionario_id} class="lista__item">
                    <span class="pilha pilha--p">
                      <span><strong>{p.nome}</strong> <span class="fraco">{p.cargo}</span></span>
                      <span class="fraco num">
                        {p.salario ? `Salário ${moeda(p.salario.valor)} desde ${dataCurta(p.salario.vigente_de, { ano: true })}` : 'Sem salário'}
                        {p.proxima && ` · próximo: ${moeda(p.proxima.valor)} em ${dataCurta(p.proxima.vigente_de, { ano: true })}`}
                      </span>
                      {p.contas.map((c) => (
                        <span key={`${c.recorrencia_id}-${c.ordem}`} class="linha">
                          <span class="fraco num">{c.conta}: {moeda(c.valor_base)}{c.competencia ? ` · no mês ${moeda(c.competencia.total)}` : ''}</span>
                          {p.salario?.tipo === 'mensal' && Number(c.valor_base) !== Number(p.salario.valor) && <Botao tamanho="p" onClick={() => aplicar(p, c)}>Aplicar salário</Botao>}
                        </span>
                      ))}
                    </span>
                    <Etiqueta tom={s.tom}>{s.texto}</Etiqueta>
                  </li>
                );
              })}
            </ul>
            {d.itens_sem_vinculo.length > 0 && <Aviso tom="info">{d.itens_sem_vinculo.length} item(ns) da folha sem pessoa ligada (escolha a pessoa em Ajustar itens ou na conta recorrente).</Aviso>}
            <p class="fraco">{d.aviso}</p>
          </div>
        ) : <Vazio titulo="Ninguém para conferir">Cadastre o salário na ficha de cada pessoa (Funcionários → ficha → Salário).</Vazio>}
      </Dados>
      {elemento}
    </Cartao>
  );
}
