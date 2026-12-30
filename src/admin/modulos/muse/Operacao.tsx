// Operação administrativa proposta pelo Muse (0074, Missão 3): lançar despesa, corrigir, compra, estoque, evento, escala…
// O link chega pelo Muse, mas sozinho não faz nada: a página exige login e o backend exige `muse.aprovar` E a permissão da
// tela original. O que é aprovado é exatamente o resumo desta tela (a impressão digital vai junto); para mudar um dado,
// peça ao Muse uma proposta nova. Ao aprovar, o backend executa a MESMA rota do painel em seu nome.
import { useEffect, useState } from 'preact/hooks';
import { Check, Paperclip, X } from 'lucide-preact';
import { ErroApi } from '../../lib/api/cliente';
import { financeiro } from '../../lib/api/financeiro';
import { operacoesMuse, type DecisaoOperacao, type OperacaoMuse, type SituacaoOperacao } from '../../lib/api/muse';
import { dataHora } from '../../lib/formato';
import { Aviso, Botao, Cartao, Situacao } from '../../ui/base';

const SITUACAO: Record<SituacaoOperacao, string> = {
  aguardando: 'Aguardando sua decisão',
  executando: 'Executando…',
  executada: 'Feito',
  falhou: 'Falhou — confira no módulo antes de pedir de novo',
  recusada: 'Recusada',
  cancelada: 'Retirada pelo Muse',
  expirada: 'Venceu sem decisão',
  substituida: 'Substituída por uma proposta nova',
};

const ONDE: Record<string, string> = {
  despesa: '/admin/financeiro',
  corrigir_despesa: '/admin/financeiro',
  fornecedor: '/admin/financeiro',
  compra: '/admin/estoque',
  saida_estoque: '/admin/estoque',
  contagem_estoque: '/admin/estoque',
  evento_novo: '/admin/eventos',
  evento_alterar: '/admin/eventos',
  escala_excecao: '/admin/equipe',
  ajuste_jornada: '/admin/equipe',
};

function mensagemDeErro(e: unknown): string {
  if (!(e instanceof ErroApi)) return 'Não foi possível concluir. Tente de novo.';
  if (e.tipo === 'permissao') return 'Você não tem permissão para aprovar esta operação.';
  if (e.tipo === 'nao_encontrado') return 'Link inválido ou já substituído.';
  return e.message;
}

export default function AprovarOperacao({ token, id }: { token?: string; id?: string }) {
  const alvo = token ? { token } : { id };
  const [op, setOp] = useState<OperacaoMuse | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<'aprovar' | 'recusar' | 'anexo' | null>(null);
  const [feito, setFeito] = useState<DecisaoOperacao | null>(null);
  const [ciente, setCiente] = useState(false);
  const [anexo, setAnexo] = useState<{ id: string; nome: string } | null>(null);

  const carregar = () =>
    (token ? operacoesMuse.porToken(token) : operacoesMuse.porId(id ?? ''))
      .then((o) => { setOp(o); setErro(null); })
      .catch((e) => setErro(mensagemDeErro(e)));
  useEffect(() => { carregar(); }, [token, id]);

  if (erro && !op) return <Aviso tom="perigo">{erro}</Aviso>;
  if (!op) return <div class="carregando-modulo" aria-busy="true"><span class="esqueleto" style="height:220px" /></div>;

  const pendente = op.status === 'aguardando' && !feito;
  // Chave Pix: aprovar não lança nada, só libera a leitura na conversa com a Muse (uma vez, 10 minutos).
  const pix = op.tipo === 'pix';
  const temDuplicidade = op.avisos.some((a) => a.startsWith('Já existe despesa'));

  const anexar = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setEnviando('anexo');
    setErro(null);
    try {
      const r = await financeiro.enviarArquivo(arquivo, 'comprovante');
      setAnexo({ id: r.id, nome: arquivo.name });
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(null);
    }
  };

  const decidir = async (tipo: 'aprovar' | 'recusar') => {
    setEnviando(tipo);
    setErro(null);
    try {
      const r = tipo === 'aprovar'
        ? await operacoesMuse.aprovar(alvo, { impressao: op.impressao, ...(ciente ? { ciente_duplicidade: true } : {}), ...(anexo ? { arquivo_id: anexo.id } : {}) })
        : await operacoesMuse.recusar(alvo, op.impressao);
      setFeito(r);
    } catch (e) {
      setErro(mensagemDeErro(e));
      carregar();
    } finally {
      setEnviando(null);
    }
  };

  const status = feito ? (feito.status === 'executada' ? 'executada' : 'recusada') : op.status;
  return (
    <div class="pilha" style="max-width:640px">
      <Cartao titulo={op.titulo} descricao={<Situacao tom={status === 'aguardando' ? 'atencao' : status === 'executada' ? 'ok' : status === 'falhou' ? 'perigo' : 'neutro'}>{SITUACAO[status]}</Situacao>}>
        <p class="suave pequeno" style="margin:0 0 8px">Proposta do Muse · {op.motivo}{op.caso ? ` · Caso: ${op.caso}` : ''}</p>
        <dl style="display:grid;grid-template-columns:minmax(110px,max-content) 1fr;gap:6px 12px;margin:0 0 12px">
          {op.resumo.map((l, i) => (
            <>
              <dt key={`c${i}`} class="suave">{l.campo}</dt>
              <dd key={`v${i}`} style="margin:0;white-space:pre-wrap"><strong>{l.valor}</strong></dd>
            </>
          ))}
        </dl>
        {op.avisos.map((a) => <Aviso key={a} tom="info">{a}</Aviso>)}
        {pendente && temDuplicidade && (
          <label class="pequeno" style="display:flex;gap:8px;align-items:center;margin:8px 0">
            <input type="checkbox" checked={ciente} onChange={(e) => setCiente(e.currentTarget.checked)} />
            É outro gasto (não é o mesmo já registrado)
          </label>
        )}
        {pendente && op.aceita_documento && !op.arquivo_id && (
          <div style="margin:8px 0">
            <label class="btn btn--fantasma" style="display:inline-flex;gap:6px;align-items:center;cursor:pointer">
              <Paperclip aria-hidden="true" size={16} /> {anexo ? `Anexado: ${anexo.nome}` : 'Anexar nota ou comprovante (opcional)'}
              <input type="file" accept="image/*,application/pdf" style="display:none" disabled={!!enviando} onChange={(e) => anexar(e.currentTarget.files?.[0])} />
            </label>
          </div>
        )}
        {op.arquivo_id && <p class="pequeno suave">Documento enviado pelo Muse junto da proposta.</p>}
        {op.erro && pendente && <Aviso tom="atencao">Última tentativa recusada pela regra do sistema: {op.erro}</Aviso>}
        {erro && <Aviso tom="perigo">{erro}</Aviso>}
        {feito?.status === 'executada' && pix && (
          <Aviso tom="ok">Liberado. Volte à conversa com a Muse e diga que aprovou: as chaves aparecem uma vez, em até 10 minutos.</Aviso>
        )}
        {feito?.status === 'executada' && !pix && (
          <Aviso tom="ok">Feito, pela mesma tela do painel e em seu nome. <a href={ONDE[op.tipo] ?? '/admin'}>Abrir o módulo</a></Aviso>
        )}
        {feito?.status === 'recusada' && <Aviso tom="info">Recusada. Nada foi gravado.</Aviso>}
        {!pendente && !feito && !pix && op.resultado && <p class="pequeno suave">Resultado: {Object.entries(op.resultado).map(([k, v]) => `${k}: ${String(v)}`).join(' · ')}</p>}
        <p class="suave pequeno" style="margin:8px 0">
          {pendente ? `Vale até ${dataHora(op.expira_em)}` : `Proposta em ${dataHora(op.criada_em)}`} · impressão {op.impressao.slice(0, 12)}
        </p>
        {pendente && !op.pode_aprovar && <Aviso tom="atencao">Sua conta não tem a permissão desta operação ({op.permissao_exigida}).</Aviso>}
        {pendente && (
          <div class="acoes" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-top:4px">
            <Botao variante="primario" icone={<Check aria-hidden="true" />} carregando={enviando === 'aprovar'} disabled={!!enviando || !op.pode_aprovar} onClick={() => decidir('aprovar')}>
              {pix ? 'Liberar as chaves' : 'Aprovar e lançar'}
            </Botao>
            <Botao variante="perigo" icone={<X aria-hidden="true" />} carregando={enviando === 'recusar'} disabled={!!enviando} onClick={() => decidir('recusar')}>Recusar</Botao>
          </div>
        )}
        {(feito || !pendente) && <p class="pequeno"><a href="/admin/acompanhamento">Ver as propostas do Muse</a></p>}
      </Cartao>
    </div>
  );
}
