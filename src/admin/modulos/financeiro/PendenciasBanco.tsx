// O que o banco e as possíveis duplicidades pedem de uma pessoa, dentro da lista de Pendências (21/12: não há mais tela
// separada). Uma linha por problema; resolvido, some. Tudo vem de GET /pendencias/banco: a detecção é do backend.
//  - Saída sem lançamento, com mais de uma opção, a confirmar ou conferida em parte: abre a movimentação (Movimento.tsx).
//  - Pagamento sem saída: só quando o extrato daquela conta cobre aquele dia. Abre a despesa.
//  - Possível duplicidade: "Não é duplicidade" (com motivo) tira o par; "Cancelar a lançada à mão" é só do Proprietário.
//    O registro automático nunca é cancelado por aqui, e nada é cancelado sozinho.
import { useState } from 'preact/hooks';
import type { ContextoPainel } from '../../lib/sessao';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { dataCurta, dataHora, moeda } from '../../lib/formato';
import type { ParDuplicidade, PendenciasBanco as Dado, TipoPendenciaBanco } from '../../lib/tipos/financeiro';
import { Botao, Cartao, Etiqueta, Situacao, type Tom } from '../../ui/base';
import { useConfirmacao } from '../../ui/camadas';
import { DetalheDespesa } from './DetalheDespesa';
import { Movimento } from './Movimento';
import { ORIGEM, atualizarFinanceiro, temPermissao } from './comum';

const TIPO: Record<TipoPendenciaBanco, { rotulo: string; tom: Tom; acao: string }> = {
  saida_sem_lancamento: { rotulo: 'Saída sem lançamento', tom: 'perigo', acao: 'Resolver' },
  saida_a_decidir: { rotulo: 'Precisa de decisão', tom: 'atencao', acao: 'Decidir' },
  saida_a_confirmar: { rotulo: 'Vínculo a confirmar', tom: 'info', acao: 'Confirmar' },
  saida_em_parte: { rotulo: 'Conferida em parte', tom: 'atencao', acao: 'Resolver' },
  pagamento_sem_saida: { rotulo: 'Pagamento sem saída no banco', tom: 'atencao', acao: 'Abrir despesa' },
};
const MOTIVO_PAR: Record<string, string> = {
  mesmo_identificador: 'mesmo identificador da transação',
  mesmo_comprovante: 'mesmo comprovante',
  mesmo_funcionario: 'mesmo funcionário',
  mesmo_fornecedor: 'mesmo fornecedor',
  descricao_parecida: 'descrição parecida',
  mesma_categoria: 'mesma categoria',
};
const PRIMEIRAS = 10;

/** A mesma consulta para a lista e para a contagem da aba (uma chamada só). */
export function usePendenciasBanco(ativa: boolean) {
  return useConsulta(ativa ? 'financeiro/pendencias/banco' : null, () => financeiro.pendenciasBanco());
}

export function PendenciasBanco({ contexto }: { contexto: ContextoPainel }) {
  const consulta = usePendenciasBanco(true);
  const [movimento, setMovimento] = useState<string | null>(null);
  const [despesa, setDespesa] = useState<string | null>(null);
  const [todas, setTodas] = useState(false);
  const { confirmar, elemento } = useConfirmacao();
  const d = consulta.dados;
  if (!d) {
    return consulta.erro ? (
      <p class="fraco" role="status">Não foi possível conferir o banco e as duplicidades. <button type="button" class="link" onClick={consulta.recarregar}>Tentar de novo</button></p>
    ) : null;
  }
  const visiveis = todas ? d.itens : d.itens.slice(0, PRIMEIRAS);
  const total = Object.values(d.contagem).reduce((t, n) => t + (n ?? 0), 0);
  const abrir = (i: Dado['itens'][number]) => (i.movimento_id ? setMovimento(i.movimento_id) : setDespesa(i.despesa_id));
  return (
    <>
      {d.itens.length > 0 && (
        <Cartao titulo="Extrato × lançamentos" descricao={`De ${dataCurta(d.de)} a ${dataCurta(d.ate)}, só nos dias que o extrato importado cobre`} justo>
          <ul class="lista" aria-label="Pendências do extrato">
            {visiveis.map((i) => (
              <li key={i.chave} class="lista__item" style={{ flexWrap: 'wrap' }}>
                <span class="lista__texto">
                  <strong>{i.descricao ?? 'Sem descrição'}</strong>
                  <span>
                    {dataCurta(i.data)}{i.conta ? ` · ${i.conta}` : ''}
                    {i.tipo === 'saida_em_parte' ? ` · falta ${moeda(i.falta)}` : ''}
                    {i.sugestao ? ` · sugestão: ${i.sugestao}` : ''}
                  </span>
                  <Situacao tom={TIPO[i.tipo].tom}>{TIPO[i.tipo].rotulo}</Situacao>
                </span>
                <span class="lista__fim">
                  <span class="num forte">{moeda(i.valor)}</span>
                  <Botao tamanho="p" onClick={() => abrir(i)}>{TIPO[i.tipo].acao}</Botao>
                </span>
              </li>
            ))}
          </ul>
          {(d.itens.length > visiveis.length || total > d.itens.length) && (
            <p class="cartao__rodape">
              {visiveis.length} de {total}.{' '}
              {d.itens.length > visiveis.length && <button type="button" class="link" onClick={() => setTodas(true)}>Ver {d.itens.length === total ? 'todas' : d.itens.length}</button>}
            </p>
          )}
        </Cartao>
      )}
      {d.duplicidades.length > 0 && <Duplicidades pares={d.duplicidades} dono={temPermissao(contexto.usuario, 'financeiro.configurar')} confirmar={confirmar} abrir={setDespesa} />}
      <Movimento id={movimento} aoFechar={() => setMovimento(null)} confirmar={confirmar} />
      <DetalheDespesa id={despesa} aoFechar={() => setDespesa(null)} confirmar={confirmar} />
      {elemento}
    </>
  );
}

function Duplicidades({ pares, dono, confirmar, abrir }: { pares: ParDuplicidade[]; dono: boolean; confirmar: ReturnType<typeof useConfirmacao>['confirmar']; abrir: (id: string) => void }) {
  const descartar = (p: ParDuplicidade) => confirmar({
    titulo: 'Não é duplicidade?',
    texto: `${p.manual} e ${p.automatica} (${moeda(p.valor)}) ficam as duas. O par sai desta lista.`,
    confirmar: 'Manter as duas',
    motivo: { rotulo: 'Por quê?', minimo: 3, maximo: 200 },
    sucesso: 'Par marcado como não duplicado.',
    acao: async (motivo) => { await financeiro.descartarDuplicidade({ despesa_id: p.manual_id, par_id: p.automatica_id, motivo }); atualizarFinanceiro(); },
  });
  const cancelar = (p: ParDuplicidade) => confirmar({
    titulo: 'Cancelar o lançamento à mão?',
    texto: `“${p.manual}” (${moeda(p.valor)}, pago em ${dataCurta(p.manual_pago_em)}) tem o pagamento estornado e é cancelada. Fica “${p.automatica}” (${ORIGEM[p.automatica_origem] ?? p.automatica_origem}). Tudo vai para o histórico.`,
    confirmar: 'Cancelar a lançada à mão',
    perigo: true,
    motivo: { rotulo: 'Motivo', minimo: 3, maximo: 200 },
    sucesso: 'Lançamento repetido cancelado.',
    acao: async (motivo) => { await financeiro.cancelarDuplicada({ despesa_id: p.manual_id, par_id: p.automatica_id, versao: p.manual_versao, motivo }); atualizarFinanceiro(); },
  });
  return (
    <Cartao titulo="Possíveis duplicidades" descricao="Confira o comprovante antes de decidir: nada é cancelado sozinho." justo>
      <ul class="lista" aria-label="Pares possivelmente duplicados">
        {pares.map((p) => (
          <li key={`${p.automatica_id}-${p.manual_id}`} class="lista__item" style={{ flexWrap: 'wrap' }}>
            <span class="pilha pilha--p">
              <span><span class="num forte">{moeda(p.valor)}</span> {p.motivo && <Situacao tom={p.nivel === 'forte' ? 'perigo' : 'atencao'}>{p.nivel === 'forte' ? 'Forte' : 'Possível'}: {MOTIVO_PAR[p.motivo] ?? p.motivo}</Situacao>}</span>
              <span><Etiqueta tom="info">{ORIGEM[p.automatica_origem] ?? p.automatica_origem}</Etiqueta> <button type="button" class="link" onClick={() => abrir(p.automatica_id)}>{p.automatica}</button> <span class="fraco">· pago {dataCurta(p.automatica_pago_em)}{p.automatica_comprovante ? ' · com comprovante' : ''}</span></span>
              <span><Etiqueta>À mão</Etiqueta> <button type="button" class="link" onClick={() => abrir(p.manual_id)}>{p.manual}</button> <span class="fraco">· pago {dataCurta(p.manual_pago_em)}{p.manual_comprovante ? ' · com comprovante' : ''} · lançada {dataHora(p.manual_lancada_em)}</span></span>
            </span>
            <span class="linha">
              <Botao tamanho="p" onClick={() => descartar(p)}>Não é duplicidade</Botao>
              {dono && <Botao tamanho="p" variante="perigo" onClick={() => cancelar(p)}>Cancelar a lançada à mão</Botao>}
            </span>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
