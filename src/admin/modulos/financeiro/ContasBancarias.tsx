// Configurações → Contas bancárias (21/12): tudo o que é INFRAESTRUTURA do extrato — não há aba de conciliação no
// Financeiro. Três partes (?parte=): as contas (integração, última sincronização, dias cobertos, histórico e falhas), o
// extrato do mês (Banco.tsx, com a conferência de cada movimentação) e Cartão e Pix (Recebiveis.tsx). O que pede uma
// decisão aparece em Financeiro → Pendências; a situação de cada pagamento, em Movimentações. O extrato só confere: nunca
// cria receita ou despesa sozinho. Rotas: GET /contas-bancarias/estado, /extratos*, /conciliacao/*.
import { useEffect, useState } from 'preact/hooks';
import { ChevronRight, Landmark, Upload } from 'lucide-preact';
import type { ContextoPainel } from '../../lib/sessao';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { dataCurta, dataHora, plural } from '../../lib/formato';
import { lerParam, gravarParams } from '../../lib/rotas';
import { useConfirmacao } from '../../ui/camadas';
import { Botao, Cartao, Segmentado, Situacao, type Tom } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import type { EstadoContasBancarias } from '../../lib/tipos/financeiro';
import { UsuarioFinanceiro, UnidadesFinanceiro, temPermissao } from './comum';
import { Banco } from './Banco';
import { Recebiveis } from './Recebiveis';
import { ImportarExtrato } from './ImportarExtrato';
import '../../estilos/financeiro.css';

type Parte = 'contas' | 'extrato' | 'recebiveis';
const PARTES: { valor: Parte; rotulo: string }[] = [
  { valor: 'contas', rotulo: 'Contas' },
  { valor: 'extrato', rotulo: 'Extrato' },
  { valor: 'recebiveis', rotulo: 'Cartão e Pix' },
];
type Conta = EstadoContasBancarias['contas'][number];

const FORMATO: Record<string, string> = { ofx: 'arquivo OFX', csv: 'arquivo CSV', api_stone: 'integração Stone' };
const STATUS: Record<string, { rotulo: string; tom: Tom }> = {
  processada: { rotulo: 'Lido', tom: 'ok' },
  aguardando_mapeamento: { rotulo: 'Faltam as colunas', tom: 'atencao' },
  recusada: { rotulo: 'Recusado', tom: 'perigo' },
  ok: { rotulo: 'Lido', tom: 'ok' },
  erro: { rotulo: 'Falhou', tom: 'perigo' },
  abandonada: { rotulo: 'Interrompida', tom: 'atencao' },
  executando: { rotulo: 'Lendo', tom: 'info' },
};

function integracao(c: Conta): { rotulo: string; tom: Tom } {
  if (c.integracao.tipo === 'arquivo') return { rotulo: 'Extrato por arquivo', tom: 'neutro' };
  switch (c.integracao.estado) {
    case 'ativa': return { rotulo: 'Stone conectada', tom: 'ok' };
    case 'falhando': return { rotulo: 'Stone com falha', tom: 'perigo' };
    case 'aguardando': return { rotulo: 'Stone: aguardando a primeira leitura', tom: 'info' };
    default: return { rotulo: 'Stone desligada · extrato por arquivo', tom: 'neutro' };
  }
}

export function ContasBancarias({ contexto }: { contexto: ContextoPainel }) {
  const [parte, setParte] = useState<Parte>(() => PARTES.find((p) => p.valor === lerParam('parte'))?.valor ?? 'contas');
  const [importar, setImportar] = useState(false);
  const [importacao, setImportacao] = useState<string | null>(null);
  const { confirmar, elemento: dialogo } = useConfirmacao();
  const aoImportar = () => setImportar(true);
  useEffect(() => gravarParams({ parte: parte === 'contas' ? null : parte }), [parte]);
  useEffect(() => () => gravarParams({ parte: null, mes: null }), []);
  return (
    <UsuarioFinanceiro.Provider value={contexto.usuario}>
      <UnidadesFinanceiro.Provider value={{ unidade: contexto.unidade, unidades: contexto.unidades }}>
        <Segmentado<Parte> rotulo="Contas bancárias" valor={parte} aoMudar={setParte} opcoes={PARTES} />
        {parte === 'contas' && <Contas aoImportar={aoImportar} configurar={temPermissao(contexto.usuario, 'financeiro.configurar')} />}
        {parte === 'extrato' && <Banco importacao={importacao} aoLimparImportacao={() => setImportacao(null)} aoImportar={aoImportar} confirmar={confirmar} />}
        {parte === 'recebiveis' && <Recebiveis lancar={temPermissao(contexto.usuario, 'financeiro.lancar')} aoImportar={aoImportar} />}
        <ImportarExtrato aberta={importar} aoFechar={() => setImportar(false)} aoVerDiferencas={(id) => { setImportar(false); setImportacao(id); setParte('extrato'); }} />
        {dialogo}
      </UnidadesFinanceiro.Provider>
    </UsuarioFinanceiro.Provider>
  );
}

function Contas({ aoImportar, configurar }: { aoImportar: () => void; configurar: boolean }) {
  const consulta = useConsulta('financeiro/contas-bancarias/estado', () => financeiro.estadoContasBancarias());
  const [todo, setTodo] = useState(false);
  return (
    <Dados consulta={consulta} recurso="As contas bancárias" esqueleto={<Cartao><Esqueleto linhas={5} /></Cartao>}>
      {(d) => {
        const ativas = d.contas.filter((c) => c.status === 'ativa');
        const historico = todo ? d.historico : d.historico.slice(0, 8);
        return (
          <>
            <Cartao
              titulo="Contas conectadas"
              descricao="O extrato confere os pagamentos; não cria receita nem despesa sozinho."
              acoes={ativas.length > 0 ? <Botao tamanho="p" icone={<Upload aria-hidden="true" />} onClick={aoImportar}>Importar extrato</Botao> : undefined}
              justo
            >
              {ativas.length ? (
                <ul class="lista" aria-label="Contas bancárias">
                  {ativas.map((c) => {
                    const i = integracao(c);
                    return (
                      <li key={c.id} class="lista__item" style={{ flexWrap: 'wrap' }}>
                        <span class="lista__texto">
                          <strong>{c.apelido}</strong>
                          <span>{c.instituicao}{c.agencia ? ` · ag. ${c.agencia}` : ''}{c.conta ? ` · conta ${c.conta}` : ''}</span>
                          <span>{c.ultima_sincronizacao ? `Última sincronização: ${dataHora(c.ultima_sincronizacao)}${c.ultimo_formato ? ` (${FORMATO[c.ultimo_formato] ?? c.ultimo_formato})` : ''}` : 'Nenhum extrato lido ainda'}</span>
                          <span>{c.cobertura.length ? `Dias cobertos: ${c.cobertura.map((p) => `${dataCurta(p.de, { ano: true })} a ${dataCurta(p.ate, { ano: true })}`).join(' · ')}` : 'Nenhum dia coberto: os pagamentos desta conta não são cobrados por falta de saída'}</span>
                          {c.integracao.ultimo_erro && <span class="fin-extrato--atencao">Última falha: {c.integracao.ultimo_erro}</span>}
                        </span>
                        <span class="lista__fim" style={{ flexDirection: 'column', alignItems: 'flex-end' }}>
                          <Situacao tom={i.tom}>{i.rotulo}</Situacao>
                          {c.saidas_pendentes > 0 && <a class="link" href="/admin/financeiro?aba=pendencias">{plural(c.saidas_pendentes, 'saída para conferir', 'saídas para conferir')}</a>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <Vazio compacto icone={<Landmark aria-hidden="true" />} titulo="Nenhuma conta bancária cadastrada" acao={<Botao tamanho="p" variante="primario" onClick={aoImportar}>Cadastrar e importar</Botao>}>
                  Cadastre a conta (só banco, apelido e os últimos dígitos) e importe o OFX ou CSV.
                </Vazio>
              )}
              {configurar && (
                <a class="lista__item" href="/admin/configuracoes?secao=financeiro&cadastro=contas">
                  <span class="lista__texto"><strong>Contas e pagadores</strong><span>De quem é cada conta (ÂMBAR, ROLL ou ÂMBARXROLL) e a conta padrão</span></span>
                  <span class="lista__fim"><ChevronRight aria-hidden="true" /></span>
                </a>
              )}
            </Cartao>
            <Cartao titulo="Histórico de sincronizações" justo>
              {historico.length ? (
                <ul class="lista" aria-label="Histórico de sincronizações">
                  {historico.map((h) => {
                    const s = STATUS[h.status] ?? { rotulo: h.status.replace(/_/g, ' '), tom: 'neutro' as Tom };
                    return (
                      <li key={`${h.via}:${h.id}`} class="lista__item">
                        <span class="lista__texto">
                          <strong>{h.conta}</strong>
                          <span>
                            {dataHora(h.em)} · {FORMATO[h.formato] ?? h.formato}
                            {h.cobertura_de && h.cobertura_ate ? ` · ${dataCurta(h.cobertura_de)} a ${dataCurta(h.cobertura_ate)}` : ''}
                            {h.novos !== null ? ` · ${plural(h.novos, 'movimentação nova', 'movimentações novas')}` : ''}
                            {h.ja_existentes ? ` · ${plural(h.ja_existentes, 'já conhecida', 'já conhecidas')}` : ''}
                            {h.conflitos ? ` · ${plural(h.conflitos, 'a conferir', 'a conferir')}` : ''}
                          </span>
                          {h.erro && <span class="fin-extrato--atencao">{h.erro}</span>}
                        </span>
                        <span class="lista__fim"><Situacao tom={s.tom}>{s.rotulo}</Situacao></span>
                      </li>
                    );
                  })}
                </ul>
              ) : <Vazio compacto titulo="Nenhuma sincronização">Os extratos importados e as leituras automáticas aparecem aqui, com as falhas.</Vazio>}
              {!todo && d.historico.length > historico.length && <p class="cartao__rodape"><Botao tamanho="p" variante="fantasma" onClick={() => setTodo(true)}>Ver mais</Botao></p>}
            </Cartao>
          </>
        );
      }}
    </Dados>
  );
}
