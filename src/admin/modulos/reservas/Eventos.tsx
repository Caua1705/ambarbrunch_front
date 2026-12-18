// Pedidos de evento (Reservas → Eventos, Missão 2 — 17/12/2026), sobre as rotas de sempre (atendimento/eventos; 0023, 0070,
// 0073). O comercial continua manual no WhatsApp Business: aqui a gerência acompanha cada pedido — status, responsável,
// valor estimado, próxima ação e prazo, motivo da perda — e registra o que chegou fora do sistema. Nenhuma mensagem sai daqui.
// Conversão = fechados ÷ (fechados + perdidos), contada pelo backend sobre todos os pedidos da unidade.
import { useState } from 'preact/hooks';
import { Plus } from 'lucide-preact';
import { atendimento } from '../../lib/api/atendimento-clube';
import { ErroApi } from '../../lib/api/cliente';
import { invalidar, useConsulta } from '../../lib/consulta';
import { dataCurta, hojeISO, inteiro, moeda, paraDecimal, pct } from '../../lib/formato';
import type { CanalEvento, EventoAlteracao, EventoAtendimento, OpcoesEventos, StatusEvento, TipoEvento } from '../../lib/tipos/atendimento-clube';
import { Aviso, Botao, Campo, Cartao, Etiqueta, type Tom } from '../../ui/base';
import { avisar, Dialogo, Gaveta } from '../../ui/camadas';
import { Dados, Vazio } from '../../ui/estados';

type Filtro = 'abertos' | 'fechado' | 'perdido' | 'todos';
const TOM_STATUS: Record<StatusEvento, Tom> = {
  novo_interesse: 'info', aguardando_contato: 'atencao', em_negociacao: 'info', proposta_enviada: 'marca', fechado: 'ok', perdido: 'apagado',
};
const CANAL: Record<CanalEvento, string> = { whatsapp: 'WhatsApp', instagram: 'Instagram', site: 'Site', telefone: 'Telefone', presencial: 'Presencial', outro: 'Outro' };

const atrasado = (e: EventoAtendimento) => e.aberta && !!e.proxima_acao_em && e.proxima_acao_em < hojeISO();

export function Eventos() {
  const [filtro, setFiltro] = useState<Filtro>('abertos');
  const [aberto, setAberto] = useState<number | null>(null);
  const [novo, setNovo] = useState(false);
  const opcoes = useConsulta('atendimento/eventos/opcoes', () => atendimento.opcoesEventos());
  const lista = useConsulta(`atendimento/eventos?${filtro}`, () => atendimento.eventos(
    filtro === 'abertos' ? { abertas: true, limite: 200 } : filtro === 'todos' ? { limite: 200 } : { status: [filtro], limite: 200 }));
  return (
    <div class="pilha">
      <Cartao
        titulo="Pedidos de evento"
        descricao="Acompanhamento comercial: quem cuida, valor, próxima ação e prazo. O contato com o cliente continua pelo WhatsApp Business."
        acoes={opcoes.dados?.pode_mudar_status ? <Botao tamanho="p" variante="primario" icone={<Plus aria-hidden="true" />} onClick={() => setNovo(true)}>Novo pedido</Botao> : undefined}
        justo
      >
        <div class="linha" role="group" aria-label="Filtro">
          {(['abertos', 'fechado', 'perdido', 'todos'] as Filtro[]).map((f) => (
            <Botao key={f} tamanho="p" variante={filtro === f ? 'primario' : 'secundario'} aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
              {{ abertos: 'Em andamento', fechado: 'Fechados', perdido: 'Perdidos', todos: 'Todos' }[f]}
            </Botao>
          ))}
        </div>
        <Dados consulta={lista}>
          {(l) => {
            const fechados = l.por_status.fechado ?? 0;
            const perdidos = l.por_status.perdido ?? 0;
            const emAndamento = (['novo_interesse', 'aguardando_contato', 'em_negociacao', 'proposta_enviada'] as StatusEvento[]).reduce((s, k) => s + (l.por_status[k] ?? 0), 0);
            const atrasados = l.itens.filter(atrasado).length;
            const valorAberto = l.itens.filter((e) => e.aberta && e.valor_estimado).reduce((s, e) => s + Number(e.valor_estimado), 0);
            return (
              <div class="pilha">
                <div class="linha" aria-label="Indicadores">
                  <Etiqueta tom="info">{inteiro(emAndamento)} em andamento</Etiqueta>
                  <Etiqueta tom="ok">{inteiro(fechados)} fechado(s)</Etiqueta>
                  <Etiqueta tom="apagado">{inteiro(perdidos)} perdido(s)</Etiqueta>
                  {fechados + perdidos > 0 && <Etiqueta tom="marca">Conversão {pct(fechados / (fechados + perdidos), { fracao: true, casas: 0 })}</Etiqueta>}
                  {filtro === 'abertos' && atrasados > 0 && <Etiqueta tom="perigo">{atrasados} com prazo vencido</Etiqueta>}
                  {filtro === 'abertos' && valorAberto > 0 && <Etiqueta>Estimado em aberto {moeda(valorAberto)}</Etiqueta>}
                </div>
                {l.itens.length ? (
                  <ul class="lista" aria-label="Pedidos de evento">
                    {l.itens.map((e) => (
                      <li key={e.id} class="lista__item">
                        <span class="pilha pilha--p">
                          <span><strong>{e.nome_contato ?? 'Sem nome'}</strong> <span class="fraco">{CANAL[e.canal]}</span></span>
                          <span class="fraco">{e.resumo ?? 'Sem dados do evento'}</span>
                          <span class="fraco">
                            {e.responsavel_nome ? `Com ${e.responsavel_nome}` : 'Sem responsável'}
                            {e.valor_estimado ? ` · ${moeda(e.valor_estimado)}` : ''}
                            {e.proxima_acao ? ` · ${e.proxima_acao}` : ''}
                            {e.proxima_acao_em ? ` até ${dataCurta(e.proxima_acao_em, { semana: true })}` : ''}
                            {e.motivo_perda ? ` · perdido: ${e.motivo_perda}` : ''}
                          </span>
                        </span>
                        <span class="linha">
                          {atrasado(e) && <Etiqueta tom="perigo">Prazo vencido</Etiqueta>}
                          <Etiqueta tom={TOM_STATUS[e.status]}>{e.status_rotulo}</Etiqueta>
                          <Botao tamanho="p" onClick={() => setAberto(e.id)}>Abrir</Botao>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : <Vazio compacto titulo="Nenhum pedido aqui" />}
                {l.total > l.itens.length && <p class="fraco">Mostrando {l.itens.length} de {l.total}.</p>}
              </div>
            );
          }}
        </Dados>
      </Cartao>
      {aberto != null && opcoes.dados && <FichaEvento id={aberto} opcoes={opcoes.dados} aoFechar={() => setAberto(null)} />}
      {novo && opcoes.dados && <NovoPedido opcoes={opcoes.dados} aoFechar={() => setNovo(false)} aoCriar={(id) => { setNovo(false); setAberto(id); }} />}
    </div>
  );
}

function FichaEvento({ id, opcoes, aoFechar }: { id: number; opcoes: OpcoesEventos; aoFechar: () => void }) {
  const consulta = useConsulta(`atendimento/eventos/${id}`, () => atendimento.evento(id));
  return (
    <Gaveta aberta aoFechar={aoFechar} largura="larga" titulo={consulta.dados?.nome_contato ?? 'Pedido de evento'} subtitulo={consulta.dados?.status_rotulo}>
      <Dados consulta={consulta}>{(e) => <FormEvento key={e.atualizado_em} e={e} opcoes={opcoes} />}</Dados>
    </Gaveta>
  );
}

function FormEvento({ e, opcoes }: { e: EventoAtendimento; opcoes: OpcoesEventos }) {
  const gerencia = opcoes.pode_mudar_status;
  const [status, setStatus] = useState<StatusEvento>(e.status);
  const [responsavel, setResponsavel] = useState(e.responsavel_id ?? '');
  const [valor, setValor] = useState(e.valor_estimado ? e.valor_estimado.replace('.', ',') : '');
  const [acao, setAcao] = useState(e.proxima_acao ?? '');
  const [prazo, setPrazo] = useState(e.proxima_acao_em ?? '');
  const [perda, setPerda] = useState(e.motivo_perda ?? '');
  const [tipo, setTipo] = useState<TipoEvento | ''>(e.tipo ?? '');
  const [data, setData] = useState(e.data_pretendida ?? '');
  const [horario, setHorario] = useState(e.horario ?? '');
  const [convidados, setConvidados] = useState(e.convidados ? String(e.convidados) : '');
  const [ambiente, setAmbiente] = useState(e.ambiente_codigo ?? '');
  const [necessidades, setNecessidades] = useState(e.necessidades ?? '');
  const [observacoes, setObservacoes] = useState(e.observacoes ?? '');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async () => {
    const v = valor.trim() ? paraDecimal(valor) : null;
    if (valor.trim() && v == null) return setErro('Valor inválido (ex.: 1.250,00).');
    if (status === 'perdido' && !perda.trim()) return setErro('Diga o motivo da perda.');
    const n = convidados.trim() ? Number(convidados) : null;
    if (n != null && (!Number.isInteger(n) || n < 1)) return setErro('Convidados: número inteiro.');
    const m: EventoAlteracao = {};
    const mudou = <K extends keyof EventoAlteracao>(k: K, novo: EventoAlteracao[K], atual: unknown) => { if ((novo ?? null) !== (atual ?? null)) m[k] = novo; };
    mudou('tipo', (tipo || null) as TipoEvento | null, e.tipo);
    mudou('data_pretendida', data || null, e.data_pretendida);
    mudou('horario', horario.trim() || null, e.horario);
    mudou('convidados', n, e.convidados);
    mudou('ambiente_codigo', ambiente || null, e.ambiente_codigo);
    mudou('necessidades', necessidades.trim() || null, e.necessidades);
    mudou('observacoes', observacoes.trim() || null, e.observacoes);
    if (gerencia) {
      mudou('status', status, e.status);
      mudou('responsavel_id', responsavel || null, e.responsavel_id);
      if ((v == null ? null : Number(v)) !== (e.valor_estimado == null ? null : Number(e.valor_estimado))) m.valor_estimado = v;
      mudou('proxima_acao', acao.trim() || null, e.proxima_acao);
      mudou('proxima_acao_em', prazo || null, e.proxima_acao_em);
      if (status === 'perdido') mudou('motivo_perda', perda.trim() || null, e.motivo_perda);
    }
    if (!Object.keys(m).length) return setErro('Nada mudou.');
    setSalvando(true);
    setErro(null);
    try {
      await atendimento.alterarEvento(e.id, m);
      invalidar('atendimento/eventos');
      avisar('Pedido atualizado.', 'ok');
    } catch (x) {
      setErro(x instanceof ErroApi ? x.message : 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div class="pilha">
      {e.faltando.length > 0 && <Aviso tom="info">Falta saber: {e.faltando.join(', ')}.</Aviso>}
      <p class="fraco">Registrado em {dataCurta(e.criado_em, { ano: true })} · {CANAL[e.canal]} · {e.origem === 'assistente' ? 'pelo assistente' : 'pela equipe'}</p>
      {gerencia && (
        <>
          <h3 class="secao-titulo">Comercial</h3>
          <div class="form-grade">
            <Campo rotulo="Status">
              {(id) => (
                <select id={id} class="selecao" value={status} onChange={(x) => setStatus(x.currentTarget.value as StatusEvento)}>
                  {opcoes.status.map((s) => <option key={s.codigo} value={s.codigo}>{s.rotulo}</option>)}
                </select>
              )}
            </Campo>
            <Campo rotulo="Responsável">
              {(id) => (
                <select id={id} class="selecao" value={responsavel} onChange={(x) => setResponsavel(x.currentTarget.value)}>
                  <option value="">Ninguém</option>
                  {opcoes.responsaveis.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
                </select>
              )}
            </Campo>
            <Campo rotulo="Valor estimado (R$)" opcional>{(id) => <input id={id} class="entrada num" inputMode="decimal" value={valor} onInput={(x) => setValor(x.currentTarget.value)} />}</Campo>
            <Campo rotulo="Próxima ação" opcional>{(id) => <input id={id} class="entrada" maxLength={300} placeholder="Ex.: enviar proposta" value={acao} onInput={(x) => setAcao(x.currentTarget.value)} />}</Campo>
            <Campo rotulo="Prazo da próxima ação" opcional>{(id) => <input id={id} class="entrada" type="date" value={prazo} onInput={(x) => setPrazo(x.currentTarget.value)} />}</Campo>
            {status === 'perdido' && <Campo rotulo="Motivo da perda">{(id) => <input id={id} class="entrada" maxLength={300} value={perda} onInput={(x) => setPerda(x.currentTarget.value)} />}</Campo>}
          </div>
        </>
      )}
      <h3 class="secao-titulo">O evento</h3>
      <div class="form-grade">
        <Campo rotulo="Tipo" opcional>
          {(id) => (
            <select id={id} class="selecao" value={tipo} onChange={(x) => setTipo(x.currentTarget.value as TipoEvento | '')}>
              <option value="">—</option>
              {opcoes.tipos.map((t) => <option key={t.codigo} value={t.codigo}>{t.rotulo}</option>)}
            </select>
          )}
        </Campo>
        <Campo rotulo="Data pretendida" opcional>{(id) => <input id={id} class="entrada" type="date" value={data} onInput={(x) => setData(x.currentTarget.value)} />}</Campo>
        <Campo rotulo="Horário" opcional>{(id) => <input id={id} class="entrada" maxLength={80} value={horario} onInput={(x) => setHorario(x.currentTarget.value)} />}</Campo>
        <Campo rotulo="Convidados" opcional>{(id) => <input id={id} class="entrada num" inputMode="numeric" value={convidados} onInput={(x) => setConvidados(x.currentTarget.value)} />}</Campo>
        <Campo rotulo="Ambiente" opcional>
          {(id) => (
            <select id={id} class="selecao" value={ambiente} onChange={(x) => setAmbiente(x.currentTarget.value)}>
              <option value="">—</option>
              {opcoes.espacos.map((a) => <option key={a.codigo} value={a.codigo}>{a.nome}</option>)}
            </select>
          )}
        </Campo>
      </div>
      <Campo rotulo="Necessidades" opcional>{(id) => <textarea id={id} class="entrada" rows={2} maxLength={500} value={necessidades} onInput={(x) => setNecessidades(x.currentTarget.value)} />}</Campo>
      <Campo rotulo="Observações" opcional>{(id) => <textarea id={id} class="entrada" rows={2} maxLength={1000} value={observacoes} onInput={(x) => setObservacoes(x.currentTarget.value)} />}</Campo>
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
      <div class="linha"><Botao variante="primario" onClick={salvar} carregando={salvando}>Salvar</Botao></div>
    </div>
  );
}

function NovoPedido({ opcoes, aoFechar, aoCriar }: { opcoes: OpcoesEventos; aoFechar: () => void; aoCriar: (id: number) => void }) {
  const [nome, setNome] = useState('');
  const [canal, setCanal] = useState<CanalEvento>('whatsapp');
  const [tipo, setTipo] = useState<TipoEvento | ''>('');
  const [data, setData] = useState('');
  const [convidados, setConvidados] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const criar = async () => {
    if (nome.trim().length < 2) return setErro('Nome de quem pediu.');
    const n = convidados.trim() ? Number(convidados) : null;
    if (n != null && (!Number.isInteger(n) || n < 1)) return setErro('Convidados: número inteiro.');
    setEnviando(true);
    setErro(null);
    try {
      const e = await atendimento.registrarEventoSemConversa({
        contato_nome: nome.trim(), canal, tipo: tipo || null, data_pretendida: data || null, convidados: n, responsavel_id: responsavel || null,
      });
      invalidar('atendimento/eventos');
      avisar('Pedido registrado.', 'ok');
      aoCriar(e.id);
    } catch (x) {
      setErro(x instanceof ErroApi ? x.message : 'Não foi possível registrar.');
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Dialogo aberto aoFechar={() => !enviando && aoFechar()} titulo="Pedido de evento que chegou fora do sistema"
      acoes={<><Botao onClick={aoFechar} disabled={enviando}>Voltar</Botao><Botao variante="primario" onClick={criar} carregando={enviando}>Registrar</Botao></>}>
      <div class="form-grade">
        <Campo rotulo="Quem pediu">{(id) => <input id={id} class="entrada" maxLength={120} value={nome} onInput={(x) => setNome(x.currentTarget.value)} data-autofoco />}</Campo>
        <Campo rotulo="Por onde">
          {(id) => (
            <select id={id} class="selecao" value={canal} onChange={(x) => setCanal(x.currentTarget.value as CanalEvento)}>
              {opcoes.canais.map((c) => <option key={c} value={c}>{CANAL[c]}</option>)}
            </select>
          )}
        </Campo>
        <Campo rotulo="Tipo" opcional>
          {(id) => (
            <select id={id} class="selecao" value={tipo} onChange={(x) => setTipo(x.currentTarget.value as TipoEvento | '')}>
              <option value="">—</option>
              {opcoes.tipos.map((t) => <option key={t.codigo} value={t.codigo}>{t.rotulo}</option>)}
            </select>
          )}
        </Campo>
        <Campo rotulo="Data pretendida" opcional>{(id) => <input id={id} class="entrada" type="date" value={data} onInput={(x) => setData(x.currentTarget.value)} />}</Campo>
        <Campo rotulo="Convidados" opcional>{(id) => <input id={id} class="entrada num" inputMode="numeric" value={convidados} onInput={(x) => setConvidados(x.currentTarget.value)} />}</Campo>
        <Campo rotulo="Responsável" opcional>
          {(id) => (
            <select id={id} class="selecao" value={responsavel} onChange={(x) => setResponsavel(x.currentTarget.value)}>
              <option value="">Ninguém</option>
              {opcoes.responsaveis.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
            </select>
          )}
        </Campo>
      </div>
      <p class="fraco">Não envia mensagem a ninguém: só registra para acompanhar.</p>
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
    </Dialogo>
  );
}
