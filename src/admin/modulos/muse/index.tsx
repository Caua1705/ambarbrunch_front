// Aprovação de mensagem proposta pelo Muse. O link chega pelo Muse, mas sozinho não aprova nada: a página exige login e
// o backend exige `muse.aprovar` (Proprietário). Três opções: Aprovar envio · Editar mensagem · Recusar. O que é aprovado
// é exatamente o que está na tela (a impressão digital vai junto); editar = o texto passa a ser do dono.
import { useEffect, useState } from 'preact/hooks';
import { Check, Pencil, X } from 'lucide-preact';
import { ErroApi } from '../../lib/api/cliente';
import { muse, type AcaoMuse, type Decisao } from '../../lib/api/muse';
import { dataHora } from '../../lib/formato';
import { Aviso, Botao, Campo, Cartao, Situacao } from '../../ui/base';

const LIMITE = 700;
const SITUACAO: Record<AcaoMuse['status'], string> = {
  aguardando: 'Aguardando sua decisão',
  aprovada: 'Aprovada — enviada à fila da Júlia',
  recusada: 'Recusada',
  cancelada: 'Retirada pelo Muse',
  expirada: 'Venceu sem decisão',
  substituida: 'Substituída por uma proposta nova',
};

function mensagemDeErro(e: unknown): string {
  if (!(e instanceof ErroApi)) return 'Não foi possível concluir. Tente de novo.';
  if (e.tipo === 'permissao') return 'Só o proprietário pode aprovar mensagens do Muse.';
  if (e.tipo === 'nao_encontrado') return 'Link inválido ou já substituído.';
  return e.message;
}

export default function AprovarMensagem({ token }: { token: string }) {
  const [acao, setAcao] = useState<AcaoMuse | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState<'aprovar' | 'recusar' | null>(null);
  const [feito, setFeito] = useState<Decisao | null>(null);

  const carregar = () =>
    muse.acao(token).then((a) => { setAcao(a); setTexto(a.conteudo); setErro(null); }).catch((e) => setErro(mensagemDeErro(e)));
  useEffect(() => { carregar(); }, [token]);

  if (erro && !acao) return <Aviso tom="perigo">{erro}</Aviso>;
  if (!acao) return <div class="carregando-modulo" aria-busy="true"><span class="esqueleto" style="height:220px" /></div>;

  const pendente = acao.status === 'aguardando' && !feito;
  const mudou = editando && texto.trim() !== acao.conteudo;
  const invalido = editando && (texto.trim().length < 5 || texto.length > LIMITE);

  const decidir = async (tipo: 'aprovar' | 'recusar') => {
    setEnviando(tipo);
    setErro(null);
    try {
      const r = tipo === 'aprovar'
        ? await muse.aprovar(token, acao.impressao, mudou ? texto.trim() : undefined)
        : await muse.recusar(token, acao.impressao);
      setFeito(r);
    } catch (e) {
      setErro(mensagemDeErro(e));
      if (e instanceof ErroApi && e.tipo === 'conflito') carregar();
    } finally {
      setEnviando(null);
    }
  };

  return (
    <div class="pilha" style="max-width:640px">
      <Cartao titulo="Mensagem proposta pelo Muse" descricao={<Situacao tom={pendente ? 'atencao' : feito?.status === 'aprovada' || acao.status === 'aprovada' ? 'ok' : 'neutro'}>
        {feito ? (feito.status === 'aprovada' ? SITUACAO.aprovada : SITUACAO.recusada) : SITUACAO[acao.status]}</Situacao>}>
        {/* Simples no celular: para quem, a mensagem e as 3 opções; o contexto vem miúdo embaixo. */}
        <p style="margin:0 0 8px"><span class="suave">Para</span> <strong>{acao.destino}</strong></p>
        {editando && pendente ? (
          <Campo rotulo="Mensagem" ajuda={`${texto.length}/${LIMITE} · sem links ou números de telefone`}>
            {(id, d) => <textarea id={id} class="entrada" rows={6} maxLength={LIMITE} aria-describedby={d} value={texto} onInput={(e) => setTexto(e.currentTarget.value)} />}
          </Campo>
        ) : (
          <blockquote style="white-space:pre-wrap;margin:0;padding:12px 14px;border-left:3px solid var(--borda-forte, #c9a36a);background:var(--fundo-suave, rgba(0,0,0,.03));border-radius:6px">{acao.conteudo}</blockquote>
        )}
        <p class="suave pequeno" style="margin:8px 0 12px">
          {[acao.resumo, acao.motivo, acao.caso && `Caso: ${acao.caso}`].filter(Boolean).join(' · ')}
          {' · '}{pendente ? `vale até ${dataHora(acao.expira_em)}` : `proposta em ${dataHora(acao.criada_em)}`}
        </p>
        {erro && <Aviso tom="perigo">{erro}</Aviso>}
        {feito?.status === 'aprovada' && (
          <Aviso tom="ok">
            {feito.editada ? 'Aprovada com o seu texto.' : 'Aprovada.'} A Júlia envia pelo WhatsApp
            {feito.sai_a_partir_de ? ` a partir de ${dataHora(feito.sai_a_partir_de)} (fora do horário de envio).` : ' em instantes.'}
          </Aviso>
        )}
        {feito?.status === 'recusada' && <Aviso tom="info">Recusada. Nada foi enviado.</Aviso>}
        {feito && <p class="pequeno"><a href="/admin/acompanhamento">Ver o acompanhamento do Muse</a></p>}
        {pendente && (
          <div class="acoes" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-top:4px">
            <Botao variante="primario" icone={<Check aria-hidden="true" />} carregando={enviando === 'aprovar'} disabled={!!enviando || invalido} onClick={() => decidir('aprovar')}>
              {mudou ? 'Aprovar com este texto' : 'Aprovar envio'}
            </Botao>
            {!editando && <Botao icone={<Pencil aria-hidden="true" />} disabled={!!enviando} onClick={() => setEditando(true)}>Editar mensagem</Botao>}
            <Botao variante="perigo" icone={<X aria-hidden="true" />} carregando={enviando === 'recusar'} disabled={!!enviando} onClick={() => decidir('recusar')}>Recusar</Botao>
          </div>
        )}
      </Cartao>
    </div>
  );
}
