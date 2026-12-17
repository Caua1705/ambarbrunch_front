// Correspondência (0066, 17/12/2026): os itens da folha e das passagens (contas recorrentes) ligados ao cadastro de
// Funcionários. Quem liga é uma pessoa: o painel só mostra, como dica, quem tem o nome de exibição IGUAL ao item — nunca
// liga sozinho, nem por nome parecido. As competências geradas daqui em diante copiam o vínculo; o histórico não muda.
// Embaixo, a conferência das passagens da semana com o ponto: só aponta divergências, nada é descontado.
import { useState } from 'preact/hooks';
import { equipe } from '../../lib/api/equipe';
import { invalidar, useConsulta } from '../../lib/consulta';
import { dataCurta, hojeISO, moeda, somarDias } from '../../lib/formato';
import type { ItemCorrespondencia } from '../../lib/tipos/equipe';
import { Aviso, Botao, Campo, Cartao, Etiqueta } from '../../ui/base';
import { avisar, avisarErro } from '../../ui/camadas';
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
