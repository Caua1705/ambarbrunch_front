// Central de acompanhamento (0067): o que a gerência acompanha — investigações, ocorrências, tarefas, decisões, projetos e
// objetivos —, com setor, prioridade, responsável, prazo, dependências, andamento e histórico. O Muse abre e atualiza pelo
// MCP; o dono vê, cria e muda a situação aqui. Nada nesta tela envia mensagem a ninguém. O radar mostra o dinheiro em
// jogo POR TIPO (nunca somado).
//
// Andamento ≠ situação: "conclusão informada" (alguém disse que fez) não é "evidência verificada" (a prova foi conferida),
// que não é "resolvido" (a causa acabou). Item com evidência exigida só resolve depois da evidência verificada.
import { useState } from 'preact/hooks';
import { Plus, Users } from 'lucide-preact';
import { pedir } from '../../lib/api/cliente';
import { equipe } from '../../lib/api/equipe';
import AprovarOperacao from './Operacao';
import Contatos from './Contatos';
import {
  acompanhamento, operacoesMuse, type Andamento, type Caso, type CasoEntrada, type EtapaMensagem, type FuncaoResponsavel, type Prioridade,
  type Setor, type StatusCaso, type TipoCaso, type TipoImpacto,
} from '../../lib/api/muse';
import { invalidar, useConsulta } from '../../lib/consulta';
import { dataCurta, dataHora, moeda } from '../../lib/formato';
import { Aviso, Botao, Campo, Cartao, Etiqueta } from '../../ui/base';
import { avisar, avisarErro, Gaveta } from '../../ui/camadas';
import { Dados, Vazio } from '../../ui/estados';

const TIPOS: Record<TipoCaso, string> = {
  investigacao: 'Investigação', ocorrencia: 'Ocorrência', tarefa: 'Tarefa', decisao: 'Decisão', projeto: 'Projeto', objetivo: 'Objetivo',
};
const STATUS: Record<StatusCaso, string> = {
  aberto: 'Aberto', aguardando_resposta: 'Aguardando resposta', monitorando: 'Monitorando', resolvido: 'Resolvido', descartado: 'Descartado',
};
const IMPACTOS: Record<TipoImpacto, string> = {
  perda_comprovada: 'Perda comprovada', custo_incorrido: 'Custo incorrido', economia_potencial: 'Economia potencial',
  economia_realizada: 'Economia realizada', receita_potencial: 'Receita potencial', hipotese: 'Hipótese (sem prova)',
};
const SETORES: Record<Setor, string> = {
  compras: 'Compras', financeiro: 'Financeiro', estoque: 'Estoque', bar: 'Bar', cozinha: 'Cozinha', atendimento: 'Atendimento',
  salao: 'Salão', equipe: 'Equipe', marketing: 'Marketing', projetos: 'Projetos', administrativo: 'Administrativo', socios: 'Sócios',
};
const PRIORIDADES: Record<Prioridade, string> = { baixa: 'Baixa', normal: 'Normal', alta: 'Alta', urgente: 'Urgente' };
const ANDAMENTOS: Record<Andamento, string> = {
  nao_iniciado: 'Não iniciado', iniciado: 'Iniciado', conclusao_informada: 'Conclusão informada', evidencia_verificada: 'Evidência verificada',
};
const ETAPAS: Record<EtapaMensagem, string> = {
  proposta_criada: 'Proposta, aguardando você', aprovada: 'Aprovada (na fila da Júlia)', enviada: 'Enviada', entregue: 'Entregue',
  respondida: 'Respondida', recusada: 'Recusada', cancelada: 'Retirada pelo Muse', expirada: 'Venceu sem decisão', substituida: 'Substituída',
};
const EVENTOS: Record<string, string> = {
  criado: 'Criado', nota: 'Nota', status: 'Situação', evidencia: 'Evidência', prazo: 'Prazo', responsavel: 'Responsável', impacto: 'Impacto',
  vinculo: 'Vínculo', andamento: 'Andamento', resultado: 'Resultado', objetivo: 'Objetivo', campos: 'Alteração',
  proposta_criada: 'Mensagem proposta', mensagem_aprovada: 'Mensagem aprovada', mensagem_recusada: 'Mensagem recusada',
  mensagem_respondida: 'Resposta recebida (não conclui a tarefa)',
};
const FUNCOES: Record<FuncaoResponsavel, string> = { responsavel: 'Responsável', socio: 'Sócio', apoio: 'Apoio' };

const autor = (a: string) => (a.startsWith('usuario:') ? 'Você/equipe' : a === 'julia' ? 'Júlia' : a === 'muse' ? 'Muse' : a);

function Seletor<T extends string>({ rotulo, valor, opcoes, aoMudar, vazio }: { rotulo: string; valor: T | ''; opcoes: Record<T, string>; aoMudar: (v: T | '') => void; vazio?: string }) {
  return (
    <Campo rotulo={rotulo}>
      {(id) => (
        <select id={id} class="entrada" value={valor} onChange={(e) => aoMudar(e.currentTarget.value as T | '')}>
          {vazio !== undefined && <option value="">{vazio}</option>}
          {(Object.entries(opcoes) as [T, string][]).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
      )}
    </Campo>
  );
}

const SITUACAO_OP: Record<string, [string, 'atencao' | 'ok' | 'perigo' | 'neutro']> = {
  aguardando: ['Aguardando você', 'atencao'], executada: ['Feita', 'ok'], falhou: ['Falhou', 'perigo'],
  recusada: ['Recusada', 'neutro'], executando: ['Executando', 'atencao'],
};

/** Operações administrativas que o Muse propôs (0074): pendentes e as decididas nos últimos 3 dias. */
function PropostasMuse() {
  const [aberta, setAberta] = useState<string | null>(null);
  const lista = useConsulta('muse:operacoes', () => operacoesMuse.listar());
  const itens = lista.dados?.operacoes ?? [];
  if (!itens.length) return null;
  return (
    <Cartao titulo="Propostas do Muse" descricao="Lançamentos e alterações que o Muse preparou. Nada é gravado sem a sua aprovação.">
      <ul class="lista" aria-label="Propostas do Muse">
        {itens.map((o) => {
          const [rotulo, tom] = SITUACAO_OP[o.status] ?? [o.status, 'neutro'];
          return (
            <li key={o.operacao_id} class="lista__item">
              <div class="pilha pilha--p" style="flex:1">
                <span><strong>{o.titulo}</strong> <Etiqueta tom={tom}>{rotulo}</Etiqueta></span>
                <span class="fraco">{o.resumo.map((l) => `${l.campo}: ${l.valor}`).join(' · ')} · {dataHora(o.criada_em)}</span>
              </div>
              <Botao tamanho="p" onClick={() => setAberta(o.operacao_id)}>{o.status === 'aguardando' ? 'Revisar' : 'Ver'}</Botao>
            </li>
          );
        })}
      </ul>
      <Gaveta aberta={aberta !== null} aoFechar={() => { setAberta(null); invalidar('muse:operacoes'); }} titulo="Proposta do Muse">
        {aberta && <AprovarOperacao id={aberta} />}
      </Gaveta>
    </Cartao>
  );
}

export default function Acompanhamento() {
  const [tipo, setTipo] = useState<TipoCaso | ''>('');
  const [setor, setSetor] = useState<Setor | ''>('');
  const [encerrados, setEncerrados] = useState(false);
  const [aberto, setAberto] = useState<number | null>(null);
  const [novo, setNovo] = useState(false);
  const [responsaveis, setResponsaveis] = useState(false);
  const q = { tipo: tipo || undefined, setor: setor || undefined, encerrados };
  const lista = useConsulta(`muse:casos?${JSON.stringify(q)}`, () => acompanhamento.listar(q));
  return (
    <div class="pilha">
      <PropostasMuse />
      <Cartao
        titulo="Acompanhamento"
        descricao="O que o Muse e a gerência estão acompanhando. Nada aqui envia mensagem: avisos a pessoas só com a sua aprovação."
        acoes={
          <span class="linha" style="gap:8px;flex-wrap:wrap">
            <Botao icone={<Users aria-hidden="true" />} onClick={() => setResponsaveis(true)}>Responsáveis</Botao>
            <Botao variante="primario" icone={<Plus aria-hidden="true" />} onClick={() => setNovo(true)}>Novo item</Botao>
          </span>
        }
        justo
      >
        <div class="linha" style="gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <Seletor rotulo="Tipo" valor={tipo} opcoes={TIPOS} aoMudar={setTipo} vazio="Todos" />
          <Seletor rotulo="Setor" valor={setor} opcoes={SETORES} aoMudar={setSetor} vazio="Todos" />
          <label style="display:flex;gap:6px;align-items:center">
            <input type="checkbox" checked={encerrados} onChange={(e) => setEncerrados(e.currentTarget.checked)} /> Mostrar encerrados
          </label>
        </div>
        <Dados consulta={lista}>
          {(d) => (
            <>
              <RadarValor radar={d.radar} />
              {d.casos.length ? (
                <ul class="lista" aria-label="Itens acompanhados">
                  {d.casos.map((c) => <Linha key={c.id} caso={c} aoAbrir={() => setAberto(c.id)} />)}
                </ul>
              ) : (
                <Vazio titulo="Nada sendo acompanhado">O Muse registra aqui o que investigar e acompanhar.</Vazio>
              )}
            </>
          )}
        </Dados>
      </Cartao>
      {aberto != null && <Detalhe id={aberto} aoFechar={() => setAberto(null)} />}
      {novo && <Novo aoFechar={() => setNovo(false)} />}
      {responsaveis && <Responsaveis aoFechar={() => setResponsaveis(false)} />}
    </div>
  );
}

function RadarValor({ radar }: { radar: { por_tipo: Record<TipoImpacto, { abertos: { casos: number; valor: string } }> } }) {
  const linhas = (Object.keys(IMPACTOS) as TipoImpacto[]).filter((t) => radar.por_tipo[t].abertos.casos > 0);
  if (!linhas.length) return null;
  return (
    <div class="pilha pilha--p" style="margin-bottom:12px">
      <strong>Dinheiro em jogo (itens abertos)</strong>
      <span class="linha" style="flex-wrap:wrap;gap:6px">
        {linhas.map((t) => (
          <Etiqueta key={t} tom={t === 'perda_comprovada' ? 'perigo' : t === 'hipotese' ? 'neutro' : 'atencao'}>
            {IMPACTOS[t]}: {moeda(radar.por_tipo[t].abertos.valor)} ({radar.por_tipo[t].abertos.casos})
          </Etiqueta>
        ))}
      </span>
      <span class="fraco pequeno">Cada tipo é separado: não some perda, economia, receita e hipótese.</span>
    </div>
  );
}

function Linha({ caso, aoAbrir }: { caso: Caso; aoAbrir: () => void }) {
  return (
    <li class="lista__item">
      <div class="pilha pilha--p">
        <span><strong>{caso.titulo}</strong> <span class="fraco">{TIPOS[caso.tipo]} · {STATUS[caso.status]}{caso.setor ? ` · ${SETORES[caso.setor]}` : ''}</span></span>
        <span class="linha" style="gap:6px;flex-wrap:wrap">
          {(caso.prioridade === 'alta' || caso.prioridade === 'urgente') && <Etiqueta tom={caso.prioridade === 'urgente' ? 'perigo' : 'atencao'}>{PRIORIDADES[caso.prioridade]}</Etiqueta>}
          {caso.prazo && <Etiqueta tom={caso.atrasado ? 'perigo' : 'neutro'}>{caso.atrasado ? 'Atrasado · ' : 'Prazo '}{dataCurta(caso.prazo)}</Etiqueta>}
          {caso.andamento !== 'nao_iniciado' && <Etiqueta tom={caso.andamento === 'evidencia_verificada' ? 'ok' : 'info'}>{ANDAMENTOS[caso.andamento]}</Etiqueta>}
          {caso.dependencias_abertas > 0 && <Etiqueta tom="atencao">Depende de {caso.dependencias_abertas} item(ns)</Etiqueta>}
          {caso.progresso && <Etiqueta tom={caso.progresso.atingido ? 'ok' : 'info'}>{caso.progresso.percentual}% da meta</Etiqueta>}
          {caso.responsavel && <Etiqueta>{caso.responsavel}</Etiqueta>}
          {caso.impacto_tipo && caso.impacto_valor && <Etiqueta tom="atencao">{IMPACTOS[caso.impacto_tipo]} {moeda(caso.impacto_valor)}</Etiqueta>}
        </span>
      </div>
      <Botao tamanho="p" onClick={aoAbrir}>Abrir</Botao>
    </li>
  );
}

function Detalhe({ id, aoFechar }: { id: number; aoFechar: () => void }) {
  const det = useConsulta(`muse:caso:${id}`, () => acompanhamento.detalhe(id));
  const [nota, setNota] = useState('');
  const [evidencia, setEvidencia] = useState('');
  const [resultado, setResultado] = useState<string | null>(null);
  const [valorAtual, setValorAtual] = useState('');
  const [salvando, setSalvando] = useState(false);
  async function mudar(corpo: Parameters<typeof acompanhamento.alterar>[1], ok = 'Atualizado.') {
    setSalvando(true);
    try {
      await acompanhamento.alterar(id, corpo);
      setNota('');
      setEvidencia('');
      setValorAtual('');
      invalidar('muse:casos', 'muse:caso');
      avisar(ok, 'ok');
    } catch (e) {
      avisarErro(e);
    } finally {
      setSalvando(false);
    }
  }
  const comNota = () => (nota.trim() ? { nota: nota.trim() } : {});
  return (
    <Gaveta aberta aoFechar={aoFechar} titulo={det.dados?.caso.titulo ?? 'Item'} largura="media">
      <Dados consulta={det}>
        {(d) => {
          const c = d.caso;
          const encerrado = c.status === 'resolvido' || c.status === 'descartado';
          const exigeProva = !!c.evidencia_exigida?.trim() && c.andamento !== 'evidencia_verificada';
          return (
            <div class="pilha">
              <p class="fraco">
                {[TIPOS[c.tipo], STATUS[c.status], PRIORIDADES[c.prioridade], c.setor && SETORES[c.setor], c.prazo && `prazo ${dataCurta(c.prazo)}`,
                  c.responsavel, c.origem === 'muse' ? 'aberto pelo Muse' : c.origem === 'painel' ? 'aberto no painel' : `origem ${c.origem}`]
                  .filter(Boolean).join(' · ')}
              </p>
              <p style="white-space:pre-wrap">{c.problema}</p>
              {c.evidencias && <Aviso tom="info"><span style="white-space:pre-wrap">{c.evidencias}</span></Aviso>}
              {c.acao_sugerida && <p><strong>Ação sugerida:</strong> {c.acao_sugerida}</p>}
              {c.evidencia_exigida && <Aviso tom={exigeProva ? 'atencao' : 'ok'}><strong>Evidência exigida:</strong> {c.evidencia_exigida}</Aviso>}
              {c.impacto_tipo && c.impacto_valor && (
                <p><strong>{IMPACTOS[c.impacto_tipo]}:</strong> {moeda(c.impacto_valor)}{c.impacto_base ? ` — ${c.impacto_base}` : ''}</p>
              )}
              {(c.indicador || c.meta) && (
                <div class="pilha pilha--p">
                  <strong>Objetivo</strong>
                  <span>{c.indicador ?? 'Indicador não definido'} · base {c.linha_base ?? '—'} · meta {c.meta ?? '—'} · atual {c.valor_atual ?? '—'}
                    {c.progresso ? ` · ${c.progresso.percentual}%${c.progresso.atingido ? ' (atingida)' : ''}` : ''}</span>
                  {c.restricoes && <span class="fraco pequeno">Restrições: {c.restricoes}</span>}
                  {!encerrado && (
                    <span class="linha" style="gap:8px;align-items:flex-end">
                      <Campo rotulo="Valor atual" opcional>{(cid) => <input id={cid} class="entrada" inputMode="decimal" value={valorAtual} onInput={(e) => setValorAtual(e.currentTarget.value)} />}</Campo>
                      <Botao disabled={!valorAtual.trim() || salvando} onClick={() => mudar({ valor_atual: valorAtual.trim().replace(',', '.') })}>Atualizar</Botao>
                    </span>
                  )}
                </div>
              )}
              {d.dependencias.length > 0 && (
                <div class="pilha pilha--p">
                  <strong>Depende de</strong>
                  {d.dependencias.map((x) => <span key={x.id}>{x.titulo} <span class="fraco">· {STATUS[x.status]}</span></span>)}
                </div>
              )}
              {d.filhos.length > 0 && (
                <div class="pilha pilha--p">
                  <strong>Itens deste {TIPOS[c.tipo].toLowerCase()}</strong>
                  {d.filhos.map((f) => <span key={f.id}>{f.titulo} <span class="fraco">· {STATUS[f.status]}</span></span>)}
                </div>
              )}
              {d.responsaveis_do_setor.length > 0 && (
                <p class="pequeno"><span class="fraco">Responsáveis pelo setor:</span> {d.responsaveis_do_setor.map((r) => `${r.nome} (${FUNCOES[r.funcao].toLowerCase()})`).join(', ')}</p>
              )}
              {d.acoes.length > 0 && (
                <div class="pilha pilha--p">
                  <strong>Mensagens</strong>
                  {d.acoes.map((a) => (
                    <span key={a.id} class="pequeno">{dataHora(a.criada_em)} · {a.destino} · <Etiqueta tom={a.etapa === 'proposta_criada' ? 'atencao' : a.etapa === 'recusada' ? 'neutro' : 'info'}>{ETAPAS[a.etapa] ?? a.etapa}</Etiqueta>
                      {a.etapa === 'proposta_criada' && a.lote && <> · <a href={`/admin/aprovar-lote/${a.lote}`}>revisar</a></>}</span>
                  ))}
                </div>
              )}
              {!encerrado && (
                <div class="pilha pilha--p">
                  <strong>Andamento: {ANDAMENTOS[c.andamento]}</strong>
                  <span class="linha" style="gap:6px;flex-wrap:wrap">
                    {c.andamento === 'nao_iniciado' && <Botao tamanho="p" disabled={salvando} onClick={() => mudar({ andamento: 'iniciado', ...comNota() })}>Iniciado</Botao>}
                    {(c.andamento === 'nao_iniciado' || c.andamento === 'iniciado') && <Botao tamanho="p" disabled={salvando} onClick={() => mudar({ andamento: 'conclusao_informada', ...comNota() })}>Conclusão informada</Botao>}
                    {c.andamento !== 'evidencia_verificada' && <Botao tamanho="p" disabled={salvando} onClick={() => mudar({ andamento: 'evidencia_verificada', ...(evidencia.trim() ? { evidencia: evidencia.trim() } : {}) })}>Evidência verificada</Botao>}
                  </span>
                  <Campo rotulo="Evidência" opcional ajuda="O que comprova (foto recebida, nota anexada, conferência feita).">
                    {(cid, ds) => <input id={cid} class="entrada" maxLength={2000} aria-describedby={ds} value={evidencia} onInput={(e) => setEvidencia(e.currentTarget.value)} />}
                  </Campo>
                  <Botao disabled={!evidencia.trim() || salvando} onClick={() => mudar({ evidencia: evidencia.trim() }, 'Evidência registrada.')}>Registrar evidência</Botao>
                </div>
              )}
              <Campo rotulo="Resultado" opcional ajuda="O que mudou de fato (ex.: diferença zerou, conta renegociada).">
                {(cid, ds) => <textarea id={cid} class="entrada" rows={2} maxLength={4000} aria-describedby={ds} value={resultado ?? c.resultado ?? ''} onInput={(e) => setResultado(e.currentTarget.value)} />}
              </Campo>
              {resultado !== null && resultado !== c.resultado && <Botao disabled={salvando} onClick={() => mudar({ resultado: resultado.trim() }, 'Resultado registrado.').then(() => setResultado(null))}>Salvar resultado</Botao>}
              <div class="pilha pilha--p">
                <strong>Histórico</strong>
                {d.eventos.length ? d.eventos.map((e, i) => (
                  <span key={i} class="pequeno"><span class="fraco">{dataHora(e.ocorreu_em)} · {autor(e.autor)} · {EVENTOS[e.tipo] ?? e.tipo}</span> {e.texto}
                    {typeof e.dados?.solicitante === 'string' && <span class="fraco"> (pedido de {e.dados.solicitante})</span>}</span>
                )) : <span class="fraco">Sem eventos registrados.</span>}
              </div>
              <Campo rotulo="Nota" opcional>
                {(cid) => <textarea id={cid} class="entrada" rows={3} maxLength={1000} value={nota} onInput={(e) => setNota(e.currentTarget.value)} />}
              </Campo>
              {exigeProva && !encerrado && <span class="fraco pequeno">Para resolver, registre a evidência e marque “Evidência verificada”.</span>}
              <div class="linha" style="gap:8px;flex-wrap:wrap">
                <Botao disabled={!nota.trim() || salvando} onClick={() => mudar({ nota: nota.trim() })}>Registrar nota</Botao>
                {c.status !== 'resolvido' && <Botao variante="primario" carregando={salvando} disabled={exigeProva} onClick={() => mudar({ status: 'resolvido', ...comNota() })}>Marcar como resolvido</Botao>}
                {!encerrado && <Botao disabled={salvando} onClick={() => mudar({ status: 'descartado', ...comNota() })}>Descartar</Botao>}
                {encerrado && <Botao disabled={salvando} onClick={() => mudar({ status: 'aberto' })}>Reabrir</Botao>}
              </div>
            </div>
          );
        }}
      </Dados>
    </Gaveta>
  );
}

function Novo({ aoFechar }: { aoFechar: () => void }) {
  const [titulo, setTitulo] = useState('');
  const [problema, setProblema] = useState('');
  const [tipo, setTipo] = useState<TipoCaso>('tarefa');
  const [setor, setSetor] = useState<Setor | ''>('');
  const [prioridade, setPrioridade] = useState<Prioridade>('normal');
  const [prazo, setPrazo] = useState('');
  const [exigida, setExigida] = useState('');
  const [indicador, setIndicador] = useState('');
  const [base, setBase] = useState('');
  const [meta, setMeta] = useState('');
  const [salvando, setSalvando] = useState(false);
  const numero = (v: string) => v.trim().replace(',', '.');
  async function salvar() {
    setSalvando(true);
    try {
      const corpo: CasoEntrada = { titulo: titulo.trim(), problema: problema.trim(), tipo, prioridade };
      if (prazo) corpo.prazo = prazo;
      if (setor) corpo.setor = setor;
      if (exigida.trim()) corpo.evidencia_exigida = exigida.trim();
      if (tipo === 'objetivo') {
        if (indicador.trim()) corpo.indicador = indicador.trim();
        if (base.trim()) corpo.linha_base = numero(base);
        if (meta.trim()) corpo.meta = numero(meta);
      }
      await acompanhamento.criar(corpo);
      invalidar('muse:casos', 'muse:caso');
      avisar('Item criado.', 'ok');
      aoFechar();
    } catch (e) {
      avisarErro(e);
    } finally {
      setSalvando(false);
    }
  }
  const invalido = titulo.trim().length < 3 || !problema.trim();
  return (
    <Gaveta aberta aoFechar={aoFechar} titulo="Novo item"
      rodape={<Botao variante="primario" carregando={salvando} disabled={invalido} onClick={salvar}>Criar</Botao>}>
      <div class="pilha">
        <Seletor rotulo="Tipo" valor={tipo} opcoes={TIPOS} aoMudar={(v) => v && setTipo(v)} />
        <Campo rotulo="Título">{(id) => <input id={id} class="entrada" maxLength={200} value={titulo} onInput={(e) => setTitulo(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Descrição">{(id) => <textarea id={id} class="entrada" rows={4} maxLength={4000} value={problema} onInput={(e) => setProblema(e.currentTarget.value)} />}</Campo>
        <div class="linha" style="gap:8px;flex-wrap:wrap">
          <Seletor rotulo="Setor" valor={setor} opcoes={SETORES} aoMudar={setSetor} vazio="Sem setor" />
          <Seletor rotulo="Prioridade" valor={prioridade} opcoes={PRIORIDADES} aoMudar={(v) => v && setPrioridade(v)} />
          <Campo rotulo="Prazo" opcional>{(id) => <input id={id} class="entrada" type="date" value={prazo} onInput={(e) => setPrazo(e.currentTarget.value)} />}</Campo>
        </div>
        <Campo rotulo="Evidência exigida" opcional ajuda="Se preencher, o item só pode ser resolvido depois da evidência verificada.">
          {(id, ds) => <input id={id} class="entrada" maxLength={2000} aria-describedby={ds} value={exigida} onInput={(e) => setExigida(e.currentTarget.value)} />}
        </Campo>
        {tipo === 'objetivo' && (
          <>
            <Campo rotulo="Indicador" opcional>{(id) => <input id={id} class="entrada" maxLength={200} value={indicador} onInput={(e) => setIndicador(e.currentTarget.value)} />}</Campo>
            <div class="linha" style="gap:8px;flex-wrap:wrap">
              <Campo rotulo="Linha de base" opcional>{(id) => <input id={id} class="entrada" inputMode="decimal" value={base} onInput={(e) => setBase(e.currentTarget.value)} />}</Campo>
              <Campo rotulo="Meta" opcional>{(id) => <input id={id} class="entrada" inputMode="decimal" value={meta} onInput={(e) => setMeta(e.currentTarget.value)} />}</Campo>
            </div>
          </>
        )}
      </div>
    </Gaveta>
  );
}

// Responsáveis por setor e sócios (D4): reaproveita funcionários e usuários do painel; nada é ligado sozinho e estar aqui
// não habilita mensagem a ninguém.
function Responsaveis({ aoFechar }: { aoFechar: () => void }) {
  const lista = useConsulta('muse:responsaveis', () => acompanhamento.responsaveis());
  const pessoas = useConsulta('muse:responsaveis:pessoas', async () => {
    const [funcionarios, usuarios] = await Promise.all([
      equipe.funcionarios({ ativo: true, limite: 200 }),
      pedir<{ id: string; nome: string; ativo: boolean }[]>('usuarios'),
    ]);
    return [
      ...funcionarios.itens.map((f) => ({ valor: `funcionario:${f.id}`, rotulo: `${f.nome_exibicao} (${f.cargo})` })),
      ...usuarios.filter((u) => u.ativo).map((u) => ({ valor: `usuario:${u.id}`, rotulo: `${u.nome} (usuário do painel)` })),
    ];
  });
  const [setor, setSetor] = useState<Setor | ''>('');
  const [funcao, setFuncao] = useState<FuncaoResponsavel>('responsavel');
  const [pessoa, setPessoa] = useState('');
  const [salvando, setSalvando] = useState(false);
  async function agir(acao: () => Promise<unknown>, ok: string) {
    setSalvando(true);
    try {
      await acao();
      invalidar('muse:responsaveis', 'muse:caso');
      avisar(ok, 'ok');
      setPessoa('');
    } catch (e) {
      avisarErro(e);
    } finally {
      setSalvando(false);
    }
  }
  return (
    <Gaveta aberta aoFechar={aoFechar} titulo="Responsáveis e sócios" largura="media">
      <div class="pilha">
        <p class="fraco pequeno">Quem responde por cada setor e quem é sócio. O Muse usa para saber a quem atribuir um item. Estar aqui não envia nem libera mensagem.</p>
        <Dados consulta={lista}>
          {(d) => d.responsaveis.length ? (
            <ul class="lista" aria-label="Responsáveis cadastrados">
              {d.responsaveis.map((r) => (
                <li key={r.id} class="lista__item">
                  <span><strong>{SETORES[r.setor]}</strong> · {r.nome} <span class="fraco">({FUNCOES[r.funcao].toLowerCase()}{r.inativo ? ', inativo' : ''})</span></span>
                  <Botao tamanho="p" disabled={salvando} onClick={() => agir(() => acompanhamento.cancelarResponsavel(r.id), 'Removido.')}>Remover</Botao>
                </li>
              ))}
            </ul>
          ) : <Vazio titulo="Ninguém cadastrado">Escolha o setor e a pessoa abaixo.</Vazio>}
        </Dados>
        <div class="linha" style="gap:8px;flex-wrap:wrap;align-items:flex-end">
          <Seletor rotulo="Setor" valor={setor} opcoes={SETORES} aoMudar={setSetor} vazio="Escolha" />
          <Seletor rotulo="Função" valor={funcao} opcoes={FUNCOES} aoMudar={(v) => v && setFuncao(v)} />
          <Campo rotulo="Pessoa">
            {(id) => (
              <select id={id} class="entrada" value={pessoa} onChange={(e) => setPessoa(e.currentTarget.value)}>
                <option value="">Escolha</option>
                {(pessoas.dados ?? []).map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
              </select>
            )}
          </Campo>
          <Botao variante="primario" disabled={!setor || !pessoa || salvando}
            onClick={() => setor && agir(() => acompanhamento.definirResponsavel({ setor, funcao, pessoa }), 'Cadastrado.')}>Adicionar</Botao>
        </div>
        <hr />
        <Contatos setores={SETORES} />
      </div>
    </Gaveta>
  );
}
