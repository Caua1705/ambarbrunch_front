// Correspondência (0066, 17/12/2026): os itens da folha e das passagens (contas recorrentes) ligados ao cadastro de
// Funcionários. Quem liga é uma pessoa: o painel só mostra, como dica, quem tem o nome de exibição IGUAL ao item — nunca
// liga sozinho, nem por nome parecido. As competências geradas daqui em diante copiam o vínculo; o histórico não muda.
// Embaixo, a conferência das passagens da semana com o ponto: só aponta divergências, nada é descontado.
import { useState } from 'preact/hooks';
import { equipe } from '../../lib/api/equipe';
import { invalidar, useConsulta } from '../../lib/consulta';
import { dataCurta, hojeISO, mesAno, moeda, somarDias, somarMeses } from '../../lib/formato';
import type { ConferenciaFolha, ItemCorrespondencia } from '../../lib/tipos/equipe';
import { Aviso, Botao, Campo, Cartao, Etiqueta } from '../../ui/base';
import { avisar, avisarErro, useConfirmacao } from '../../ui/camadas';
import { Dados, Vazio } from '../../ui/estados';
import type { PermissoesEquipe } from './comum';

/** Segunda-feira da semana de `iso`. */
function segundaDe(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  const dia = (d.getDay() + 6) % 7;
  return somarDias(iso, -dia);
}

export function Correspondencia({ perm }: { perm: PermissoesEquipe }) {
  const tela = useConsulta(perm.gerenciar ? 'equipe:correspondencia' : null, () => equipe.correspondencia());
  const [semana, setSemana] = useState(() => segundaDe(hojeISO()));
  const conf = useConsulta(`equipe:passagens?${semana}`, () => equipe.conferenciaPassagens(semana));
  return (
    <div class="pilha">
      {perm.gerenciar && (
        <Cartao titulo="Itens da folha e das passagens × funcionários" descricao="Escolha a pessoa de cada item. O sistema nunca liga sozinho: o nome igual aparece só como dica." justo>
          <Dados consulta={tela}>
            {(d) =>
              d.itens.length ? (
                <>
                  {d.sem_vinculo > 0 && <Aviso tom="atencao">{d.sem_vinculo} item(ns) ainda sem funcionário.</Aviso>}
                  <LigarSugestoes itens={d.itens} funcionarios={d.funcionarios} />
                  <ul class="lista" aria-label="Itens das contas recorrentes">
                    {d.itens.map((i) => <Linha key={`${i.recorrencia_id}-${i.ordem}`} item={i} funcionarios={d.funcionarios} />)}
                  </ul>
                </>
              ) : (
                <Vazio titulo="Nenhuma conta recorrente com itens">A folha e as passagens detalhadas por pessoa aparecem aqui.</Vazio>
              )
            }
          </Dados>
        </Cartao>
      )}
      {perm.salarios && <ConferenciaSalarios />}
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
                            <Etiqueta tom="atencao">{dataCurta(x.dia, { semana: true })}</Etiqueta> {x.texto}
                          </span>
                        ))
                      ) : (
                        <Etiqueta tom="ok">Sem divergência</Etiqueta>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Vazio titulo="Nenhuma regra de passagem cadastrada">Cadastre a regra de cada pessoa (tarifa, dias, folga) para conferir com o ponto.</Vazio>
            )
          }
        </Dados>
      </Cartao>
    </div>
  );
}

function Linha({ item, funcionarios }: { item: ItemCorrespondencia; funcionarios: { id: string; nome_exibicao: string; nome_completo: string; ativo: boolean }[] }) {
  const [escolha, setEscolha] = useState(item.funcionario_id ?? '');
  const [salvando, setSalvando] = useState(false);
  const mudou = (escolha || null) !== (item.funcionario_id ?? null);
  async function salvar() {
    setSalvando(true);
    try {
      await equipe.vincular({ recorrencia_id: item.recorrencia_id, ordem: item.ordem, funcionario_id: escolha || null });
      invalidar('equipe:correspondencia');
      avisar('Vínculo salvo. As próximas competências já saem com a pessoa.', 'ok');
    } catch (e) {
      avisarErro(e);
    } finally {
      setSalvando(false);
    }
  }
  return (
    <li class="lista__item">
      <div class="pilha pilha--p">
        <span>
          <strong>{item.descricao}</strong> <span class="fraco">{item.conta} · {moeda(item.valor_base)}</span>
        </span>
        {!item.funcionario_id && item.mesmo_nome.length > 0 && (
          <span class="fraco">Dica: mesmo nome de {item.mesmo_nome.map((id) => funcionarios.find((f) => f.id === id)?.nome_completo ?? '').join(', ')}. Confirme antes de ligar.</span>
        )}
      </div>
      <span class="linha">
        <Campo rotulo="Funcionário">
          {(id) => (
            <select id={id} class="entrada" value={escolha} onChange={(e) => setEscolha(e.currentTarget.value)}>
              <option value="">Sem vínculo</option>
              {funcionarios.map((f) => (
                <option key={f.id} value={f.id}>{f.nome_completo}{f.ativo ? '' : ' (inativo)'}</option>
              ))}
            </select>
          )}
        </Campo>
        <Botao tamanho="p" variante="primario" disabled={!mudou} carregando={salvando} onClick={salvar}>Salvar</Botao>
      </span>
    </li>
  );
}

/** Liga, de uma vez, só os itens sem vínculo que têm UM funcionário com o nome igual — depois de você conferir a lista.
 * Nome parecido ou mais de um candidato nunca entra: esses ficam para escolher um a um. */
function LigarSugestoes({ itens, funcionarios }: { itens: ItemCorrespondencia[]; funcionarios: { id: string; nome_completo: string }[] }) {
  const { confirmar, elemento } = useConfirmacao();
  const unicos = itens.filter((i) => !i.funcionario_id && i.mesmo_nome.length === 1);
  if (!unicos.length) return null;
  const nome = (id: string) => funcionarios.find((f) => f.id === id)?.nome_completo ?? '';
  const abrir = () => confirmar({
    titulo: `Ligar ${unicos.length} item(ns) pelo nome igual?`,
    texto: (
      <ul class="lista" aria-label="Vínculos a confirmar">
        {unicos.map((i) => <li key={`${i.recorrencia_id}-${i.ordem}`}>{i.descricao} <span class="fraco">({i.conta})</span> → <strong>{nome(i.mesmo_nome[0])}</strong></li>)}
      </ul>
    ),
    confirmar: 'Confirmar vínculos',
    sucesso: 'Vínculos salvos.',
    acao: async () => {
      for (const i of unicos) await equipe.vincular({ recorrencia_id: i.recorrencia_id, ordem: i.ordem, funcionario_id: i.mesmo_nome[0] });
      invalidar('equipe:correspondencia');
    },
  });
  return (
    <div class="linha">
      <Botao tamanho="p" onClick={abrir}>Conferir {unicos.length} sugestão(ões) de nome igual</Botao>
      {elemento}
    </div>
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
function ConferenciaSalarios() {
  const [mes, setMes] = useState(() => hojeISO().slice(0, 8) + '01');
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
      descricao="Compara o salário cadastrado de cada pessoa com o item dela na conta fixa da folha. Só aponta: mudar a folha é um toque seu."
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
            {d.itens_sem_vinculo.length > 0 && <Aviso tom="info">{d.itens_sem_vinculo.length} item(ns) da folha sem pessoa ligada (ligue no cartão acima).</Aviso>}
            <p class="fraco">{d.aviso}</p>
          </div>
        ) : <Vazio titulo="Ninguém para conferir">Cadastre o salário na ficha de cada pessoa (Funcionários → ficha → Salário).</Vazio>}
      </Dados>
      {elemento}
    </Cartao>
  );
}
