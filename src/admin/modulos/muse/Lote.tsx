// Revisão de um lote de mensagens do Muse (D6): as perguntas de uma mesma investigação numa tela só. Cada mensagem tem
// destinatário, texto, impressão digital, validade e decisão PRÓPRIOS — aprovar uma não aprova as outras nem autoriza
// mensagens futuras. Só o Proprietário (`muse.aprovar`); o backend confere tudo de novo a cada clique.
import { useEffect, useState } from 'preact/hooks';
import { Check, Pencil, X } from 'lucide-preact';
import { ErroApi } from '../../lib/api/cliente';
import { muse, type AcaoMuse, type Decisao } from '../../lib/api/muse';
import { dataHora } from '../../lib/formato';
import { Aviso, Botao, Campo, Cartao, Situacao } from '../../ui/base';

const LIMITE = 700;

function mensagemDeErro(e: unknown): string {
  if (!(e instanceof ErroApi)) return 'Não foi possível concluir. Tente de novo.';
  if (e.tipo === 'permissao') return 'Só o proprietário pode aprovar mensagens do Muse.';
  if (e.tipo === 'nao_encontrado') return 'Lote inexistente.';
  return e.message;
}

export default function LoteMensagens({ lote }: { lote: string }) {
  const [itens, setItens] = useState<AcaoMuse[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const carregar = () => muse.lote(lote).then((r) => { setItens(r.propostas); setErro(null); }).catch((e) => setErro(mensagemDeErro(e)));
  useEffect(() => { carregar(); }, [lote]);

  if (erro && !itens) return <Aviso tom="perigo">{erro}</Aviso>;
  if (!itens) return <div class="carregando-modulo" aria-busy="true"><span class="esqueleto" style="height:220px" /></div>;
  const pendentes = itens.filter((i) => i.status === 'aguardando').length;
  return (
    <div class="pilha" style="max-width:680px">
      <Cartao titulo="Mensagens propostas pelo Muse" descricao={`${itens.length} mensagem(ns) desta investigação · ${pendentes} aguardando você. Decida uma por uma.`}>
        <p class="fraco pequeno" style="margin:0">Aprovar uma mensagem não aprova as outras nem libera mensagens futuras.</p>
      </Cartao>
      {itens.map((a) => <Item key={a.acao_id} acao={a} aoMudar={carregar} />)}
      <p class="pequeno"><a href="/admin/acompanhamento">Ver o acompanhamento do Muse</a></p>
    </div>
  );
}

function Item({ acao, aoMudar }: { acao: AcaoMuse; aoMudar: () => void }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(acao.conteudo);
  const [enviando, setEnviando] = useState<'aprovar' | 'recusar' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<Decisao | null>(null);
  const pendente = acao.status === 'aguardando' && !feito;
  const mudou = editando && texto.trim() !== acao.conteudo;
  const invalido = editando && (texto.trim().length < 5 || texto.length > LIMITE);
  const situacao = feito?.status ?? acao.status;

  const decidir = async (tipo: 'aprovar' | 'recusar') => {
    setEnviando(tipo);
    setErro(null);
    try {
      setFeito(tipo === 'aprovar'
        ? await muse.aprovarPorId(acao.acao_id, acao.impressao, mudou ? texto.trim() : undefined)
        : await muse.recusarPorId(acao.acao_id, acao.impressao));
    } catch (e) {
      setErro(mensagemDeErro(e));
      if (e instanceof ErroApi && e.tipo === 'conflito') aoMudar();
    } finally {
      setEnviando(null);
    }
  };

  return (
    <Cartao titulo={acao.destino} descricao={<Situacao tom={pendente ? 'atencao' : situacao === 'aprovada' ? 'ok' : 'neutro'}>
      {pendente ? 'Aguardando sua decisão' : situacao === 'aprovada' ? 'Aprovada — vai para a fila da Júlia' : situacao === 'recusada' ? 'Recusada' : situacao}</Situacao>}>
      {editando && pendente ? (
        <Campo rotulo="Mensagem" ajuda={`${texto.length}/${LIMITE} · sem links ou números de telefone`}>
          {(id, d) => <textarea id={id} class="entrada" rows={5} maxLength={LIMITE} aria-describedby={d} value={texto} onInput={(e) => setTexto(e.currentTarget.value)} />}
        </Campo>
      ) : (
        <blockquote style="white-space:pre-wrap;margin:0;padding:12px 14px;border-left:3px solid var(--borda-forte, #c9a36a);background:var(--fundo-suave, rgba(0,0,0,.03));border-radius:6px">{feito?.editada ? texto.trim() : acao.conteudo}</blockquote>
      )}
      <p class="suave pequeno" style="margin:8px 0 12px">
        {[acao.resumo, acao.motivo, acao.caso && `Caso: ${acao.caso}`].filter(Boolean).join(' · ')}
        {' · '}{pendente ? `vale até ${dataHora(acao.expira_em)}` : `proposta em ${dataHora(acao.criada_em)}`}
      </p>
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
      {feito?.status === 'aprovada' && feito.sai_a_partir_de && <Aviso tom="info">Sai a partir de {dataHora(feito.sai_a_partir_de)} (fora do horário de envio).</Aviso>}
      {pendente && (
        <div class="acoes" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">
          <Botao variante="primario" icone={<Check aria-hidden="true" />} carregando={enviando === 'aprovar'} disabled={!!enviando || invalido} onClick={() => decidir('aprovar')}>
            {mudou ? 'Aprovar com este texto' : 'Aprovar envio'}
          </Botao>
          {!editando && <Botao icone={<Pencil aria-hidden="true" />} disabled={!!enviando} onClick={() => setEditando(true)}>Editar mensagem</Botao>}
          <Botao variante="perigo" icone={<X aria-hidden="true" />} carregando={enviando === 'recusar'} disabled={!!enviando} onClick={() => decidir('recusar')}>Recusar</Botao>
        </div>
      )}
    </Cartao>
  );
}
