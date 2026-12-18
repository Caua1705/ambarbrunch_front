// Revisão em lote (Missão 2 — 17/12/2026), em Pendências:
// - Competências: as despesas antigas sem competência com a sugestão do sistema, a regra, a confiança e as evidências
//   (pagamento, forma, comprovante, fornecedor, data do lançamento). Nada é aplicado sozinho: só o que o Proprietário marcar
//   (pode trocar a data). Cada aplicação vira um lote na auditoria e pode ser desfeita inteira.
// - Possíveis duplicidades: registro automático (Júlia, extrato, compra) × lançamento à mão com o mesmo valor e pagamentos a
//   até 1 dia. "Não é duplicidade" tira o par da lista (com motivo); "Cancelar a lançada à mão" (Proprietário) estorna o
//   pagamento dela e a cancela, com motivo. O registro automático nunca é cancelado por aqui.
import { useMemo, useState } from 'preact/hooks';
import { Undo2 } from 'lucide-preact';
import type { ContextoPainel } from '../../lib/sessao';
import { invalidar, useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { dataCurta, dataHora, moeda } from '../../lib/formato';
import type { ParDuplicidade, PropostaCompetencia } from '../../lib/tipos/financeiro';
import { Aviso, Botao, Cartao, Etiqueta } from '../../ui/base';
import { avisar, useConfirmacao } from '../../ui/camadas';
import { Dados, Vazio } from '../../ui/estados';
import { atualizarFinanceiro, temPermissao } from './comum';

const CONFIANCA: Record<PropostaCompetencia['confianca'], { texto: string; tom: 'ok' | 'info' | 'apagado' }> = {
  alta: { texto: 'Confiança alta', tom: 'ok' },
  media: { texto: 'Confiança média', tom: 'info' },
  nenhuma: { texto: 'Sem sugestão', tom: 'apagado' },
};
const ORIGEM: Record<string, string> = { julia: 'Júlia', extrato: 'Extrato', compra: 'Compra', painel: 'Painel', recorrencia: 'Conta fixa' };

export function RevisaoCompetencias({ contexto }: { contexto: ContextoPainel }) {
  const dono = temPermissao(contexto.usuario, 'financeiro.configurar');
  const consulta = useConsulta('financeiro/competencias/propostas', () => financeiro.propostasCompetencia());
  const lotes = useConsulta(dono ? 'financeiro/competencias/lotes' : null, () => financeiro.lotesCompetencia());
  const [marcadas, setMarcadas] = useState<Record<string, string>>({});
  const { confirmar, elemento } = useConfirmacao();
  const itens = consulta.dados?.itens ?? [];
  const escolhidas = useMemo(() => itens.filter((i) => marcadas[i.despesa_id]), [itens, marcadas]);

  const marcar = (i: PropostaCompetencia, sim: boolean) => {
    const novo = { ...marcadas };
    if (sim) novo[i.despesa_id] = marcadas[i.despesa_id] || i.competencia_proposta || '';
    else delete novo[i.despesa_id];
    setMarcadas(novo);
  };
  const marcarConfiaveis = () => {
    const novo = { ...marcadas };
    for (const i of itens) if (i.confianca === 'alta' && i.competencia_proposta) novo[i.despesa_id] = i.competencia_proposta;
    setMarcadas(novo);
  };
  const recarregar = () => {
    invalidar('financeiro/competencias');
    invalidar('financeiro/pendencias');
    atualizarFinanceiro();
  };
  const aplicar = () => {
    const semData = escolhidas.filter((i) => !marcadas[i.despesa_id]);
    if (semData.length) {
      avisar(`Escolha a competência de: ${semData.map((i) => i.descricao).join(', ')}.`, 'erro');
      return;
    }
    confirmar({
      titulo: `Aplicar a competência em ${escolhidas.length} despesa(s)?`,
      texto: 'Só as marcadas mudam. Fica registrado como um lote que você pode desfazer inteiro.',
      confirmar: 'Aplicar',
      sucesso: 'Competências aplicadas.',
      acao: async () => {
        const r = await financeiro.aplicarCompetencias(escolhidas.map((i) => ({ despesa_id: i.despesa_id, versao: i.versao, competencia: marcadas[i.despesa_id] })));
        setMarcadas({});
        recarregar();
        if (r.conflitos.length || r.ja_aplicadas.length) avisar(`${r.aplicadas.length} aplicada(s); ${r.conflitos.length + r.ja_aplicadas.length} mudaram antes e ficaram como estavam.`, 'info');
      },
    });
  };
  const desfazer = (lote: string, quantidade: number) => confirmar({
    titulo: 'Desfazer este lote?',
    texto: `${quantidade} despesa(s) voltam a ficar sem competência (as que ninguém mexeu depois).`,
    confirmar: 'Desfazer',
    perigo: true,
    sucesso: 'Lote desfeito.',
    acao: async () => { await financeiro.desfazerLoteCompetencia(lote); recarregar(); },
  });

  return (
    <div class="pilha">
      <Cartao
        titulo="Competências em lote"
        descricao="Despesas antigas sem competência, com a sugestão e o motivo. Nada muda até você marcar e aplicar."
        acoes={dono && itens.some((i) => i.confianca === 'alta') ? <Botao tamanho="p" onClick={marcarConfiaveis}>Marcar as de confiança alta</Botao> : undefined}
        justo
      >
        <Dados consulta={consulta}>
          {(d) => d.itens.length ? (
            <ul class="lista" aria-label="Despesas sem competência">
              {d.itens.map((i) => {
                const c = CONFIANCA[i.confianca];
                const marcada = i.despesa_id in marcadas;
                return (
                  <li key={i.despesa_id} class="lista__item">
                    <span class="pilha pilha--p">
                      <span><strong>{i.descricao}</strong> <span class="num forte">{moeda(i.valor)}</span></span>
                      <span class="fraco">
                        {i.pago_em ? `Pago em ${dataCurta(i.pago_em, { ano: true })}` : 'Sem pagamento'}
                        {i.formas ? ` (${i.formas})` : ''}
                        {i.lancada_em ? ` · lançada em ${dataCurta(i.lancada_em, { ano: true })}` : ''}
                        {` · ${ORIGEM[i.origem] ?? i.origem}`}
                        {i.fornecedor ? ` · ${i.fornecedor}` : ''}
                        {i.tem_comprovante ? ' · com comprovante' : ''}
                      </span>
                      <span class="linha">
                        <Etiqueta tom={c.tom}>{c.texto}</Etiqueta>
                        <span class="fraco">{i.competencia_proposta ? `Sugestão: ${dataCurta(i.competencia_proposta, { ano: true })} — ` : ''}{i.motivo}</span>
                      </span>
                    </span>
                    {dono && (
                      <span class="linha">
                        <label class="marcar"><input type="checkbox" checked={marcada} onChange={(e) => marcar(i, e.currentTarget.checked)} /> <span>Aplicar</span></label>
                        {marcada && (
                          <input class="entrada" type="date" aria-label={`Competência de ${i.descricao}`} value={marcadas[i.despesa_id]}
                            onInput={(e) => setMarcadas({ ...marcadas, [i.despesa_id]: e.currentTarget.value })} />
                        )}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : <Vazio compacto titulo="Nenhuma despesa sem competência" />}
        </Dados>
        {dono && escolhidas.length > 0 && (
          <div class="linha">
            <Botao variante="primario" onClick={aplicar}>Aplicar em {escolhidas.length} marcada(s)</Botao>
            <Botao variante="fantasma" onClick={() => setMarcadas({})}>Desmarcar</Botao>
          </div>
        )}
        {!dono && <Aviso tom="info">Só o Proprietário aplica competências em despesas antigas.</Aviso>}
      </Cartao>
      {dono && (
        <Cartao titulo="Lotes aplicados" descricao="Desfazer volta para “sem competência” o que o lote gravou e ninguém mexeu depois." justo>
          <Dados consulta={lotes} compacto>
            {(l) => l.itens.length ? (
              <ul class="lista" aria-label="Lotes">
                {l.itens.map((x) => (
                  <li key={x.lote} class="lista__item">
                    <span>{dataHora(x.em)} · {x.quantidade} despesa(s){x.desfeitas ? ` · ${x.desfeitas} desfeita(s)` : ''}</span>
                    {x.desfeitas < x.quantidade && <Botao tamanho="p" icone={<Undo2 aria-hidden="true" />} onClick={() => desfazer(x.lote, x.quantidade - x.desfeitas)}>Desfazer</Botao>}
                  </li>
                ))}
              </ul>
            ) : <Vazio compacto titulo="Nenhum lote aplicado pelo painel" />}
          </Dados>
        </Cartao>
      )}
      {elemento}
    </div>
  );
}

export function Duplicidades({ contexto }: { contexto: ContextoPainel }) {
  const dono = temPermissao(contexto.usuario, 'financeiro.configurar');
  const consulta = useConsulta('financeiro/duplicidades', () => financeiro.duplicidades());
  const { confirmar, elemento } = useConfirmacao();
  const recarregar = () => {
    invalidar('financeiro/duplicidades');
    atualizarFinanceiro();
  };
  const descartar = (p: ParDuplicidade) => confirmar({
    titulo: 'Não é duplicidade?',
    texto: `${p.manual} e ${p.automatica} (${moeda(p.valor)}) ficam as duas. O par sai desta lista.`,
    confirmar: 'Manter as duas',
    motivo: { rotulo: 'Por quê?', minimo: 3, maximo: 200 },
    sucesso: 'Par marcado como não duplicado.',
    acao: async (motivo) => { await financeiro.descartarDuplicidade({ despesa_id: p.manual_id, par_id: p.automatica_id, motivo }); recarregar(); },
  });
  const cancelar = (p: ParDuplicidade) => confirmar({
    titulo: 'Cancelar o lançamento à mão?',
    texto: `“${p.manual}” (${moeda(p.valor)}, pago em ${dataCurta(p.manual_pago_em)}) tem o pagamento estornado e é cancelada. Fica “${p.automatica}” (${ORIGEM[p.automatica_origem] ?? p.automatica_origem}). Tudo vai para o histórico.`,
    confirmar: 'Cancelar a lançada à mão',
    perigo: true,
    motivo: { rotulo: 'Motivo', minimo: 3, maximo: 200 },
    sucesso: 'Lançamento repetido cancelado.',
    acao: async (motivo) => { await financeiro.cancelarDuplicada({ despesa_id: p.manual_id, par_id: p.automatica_id, versao: p.manual_versao, motivo }); recarregar(); },
  });
  return (
    <Cartao titulo="Possíveis duplicidades" descricao="Mesmo valor, pagamentos a até 1 dia: um registro automático e um lançamento à mão. Confira o comprovante antes de decidir." justo>
      <Dados consulta={consulta}>
        {(d) => d.itens.length ? (
          <ul class="lista" aria-label="Pares possivelmente duplicados">
            {d.itens.map((p) => (
              <li key={`${p.automatica_id}-${p.manual_id}`} class="lista__item">
                <span class="pilha pilha--p">
                  <span class="num forte">{moeda(p.valor)}</span>
                  <span><Etiqueta tom="info">{ORIGEM[p.automatica_origem] ?? p.automatica_origem}</Etiqueta> {p.automatica} <span class="fraco">· pago {dataCurta(p.automatica_pago_em)}{p.automatica_comprovante ? ' · com comprovante' : ''}</span></span>
                  <span><Etiqueta>À mão</Etiqueta> {p.manual} <span class="fraco">· pago {dataCurta(p.manual_pago_em)}{p.manual_comprovante ? ' · com comprovante' : ''} · lançada {dataHora(p.manual_lancada_em)}</span></span>
                </span>
                <span class="linha">
                  <Botao tamanho="p" onClick={() => descartar(p)}>Não é duplicidade</Botao>
                  {dono && <Botao tamanho="p" variante="perigo" onClick={() => cancelar(p)}>Cancelar a lançada à mão</Botao>}
                </span>
              </li>
            ))}
          </ul>
        ) : <Vazio compacto titulo="Nenhuma possível duplicidade" />}
      </Dados>
      {elemento}
    </Cartao>
  );
}
