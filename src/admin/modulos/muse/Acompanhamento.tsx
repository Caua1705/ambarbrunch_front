// Central de acompanhamento (0067): o que a gerência acompanha — investigações, ocorrências, tarefas, decisões, projetos e
// objetivos —, com responsável, prazo, atraso e histórico. O Muse abre e atualiza pelo MCP; o dono vê, cria e muda a
// situação aqui. Nada nesta tela envia mensagem a ninguém. O radar mostra o dinheiro em jogo POR TIPO (nunca somado).
import { useState } from 'preact/hooks';
import { Plus } from 'lucide-preact';
import { acompanhamento, type Caso, type StatusCaso, type TipoCaso, type TipoImpacto } from '../../lib/api/muse';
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

export default function Acompanhamento() {
  const [tipo, setTipo] = useState<TipoCaso | ''>('');
  const [encerrados, setEncerrados] = useState(false);
  const [aberto, setAberto] = useState<number | null>(null);
  const [novo, setNovo] = useState(false);
  const q = { tipo: tipo || undefined, encerrados };
  const lista = useConsulta(`muse:casos?${JSON.stringify(q)}`, () => acompanhamento.listar(q));
  return (
    <div class="pilha">
      <Cartao
        titulo="Acompanhamento"
        descricao="O que o Muse e a gerência estão acompanhando. Nada aqui envia mensagem: avisos a pessoas só com a sua aprovação."
        acoes={<Botao variante="primario" icone={<Plus aria-hidden="true" />} onClick={() => setNovo(true)}>Novo item</Botao>}
        justo
      >
        <div class="linha" style="gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <Campo rotulo="Tipo">
            {(id) => (
              <select id={id} class="entrada" value={tipo} onChange={(e) => setTipo(e.currentTarget.value as TipoCaso | '')}>
                <option value="">Todos</option>
                {Object.entries(TIPOS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
              </select>
            )}
          </Campo>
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
        <span><strong>{caso.titulo}</strong> <span class="fraco">{TIPOS[caso.tipo]} · {STATUS[caso.status]}</span></span>
        <span class="linha" style="gap:6px;flex-wrap:wrap">
          {caso.prazo && <Etiqueta tom={caso.atrasado ? 'perigo' : 'neutro'}>{caso.atrasado ? 'Atrasado · ' : 'Prazo '}{dataCurta(caso.prazo)}</Etiqueta>}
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
  const [salvando, setSalvando] = useState(false);
  async function mudar(corpo: { status?: StatusCaso; nota?: string }) {
    setSalvando(true);
    try {
      await acompanhamento.alterar(id, corpo);
      setNota('');
      invalidar('muse:casos', 'muse:caso');
      avisar('Atualizado.', 'ok');
    } catch (e) {
      avisarErro(e);
    } finally {
      setSalvando(false);
    }
  }
  return (
    <Gaveta aberta aoFechar={aoFechar} titulo={det.dados?.caso.titulo ?? 'Item'} largura="media">
      <Dados consulta={det}>
        {(d) => (
          <div class="pilha">
            <p class="fraco">{TIPOS[d.caso.tipo]} · {STATUS[d.caso.status]}{d.caso.prazo ? ` · prazo ${dataCurta(d.caso.prazo)}` : ''}{d.caso.responsavel ? ` · ${d.caso.responsavel}` : ''}</p>
            <p style="white-space:pre-wrap">{d.caso.problema}</p>
            {d.caso.evidencias && <Aviso tom="info"><span style="white-space:pre-wrap">{d.caso.evidencias}</span></Aviso>}
            {d.caso.acao_sugerida && <p><strong>Ação sugerida:</strong> {d.caso.acao_sugerida}</p>}
            {d.caso.impacto_tipo && d.caso.impacto_valor && (
              <p><strong>{IMPACTOS[d.caso.impacto_tipo]}:</strong> {moeda(d.caso.impacto_valor)}{d.caso.impacto_base ? ` — ${d.caso.impacto_base}` : ''}</p>
            )}
            {d.filhos.length > 0 && (
              <div class="pilha pilha--p">
                <strong>Itens deste {TIPOS[d.caso.tipo].toLowerCase()}</strong>
                {d.filhos.map((f) => <span key={f.id}>{f.titulo} <span class="fraco">· {STATUS[f.status]}</span></span>)}
              </div>
            )}
            <div class="pilha pilha--p">
              <strong>Histórico</strong>
              {d.eventos.length ? d.eventos.map((e, i) => (
                <span key={i} class="pequeno"><span class="fraco">{dataHora(e.ocorreu_em)} · {e.autor.startsWith('usuario:') ? 'Você/equipe' : 'Muse'} · {e.tipo}</span> {e.texto}</span>
              )) : <span class="fraco">Sem eventos registrados.</span>}
            </div>
            <Campo rotulo="Nota" opcional>
              {(cid) => <textarea id={cid} class="entrada" rows={3} maxLength={1000} value={nota} onInput={(e) => setNota(e.currentTarget.value)} />}
            </Campo>
            <div class="linha" style="gap:8px;flex-wrap:wrap">
              <Botao disabled={!nota.trim() || salvando} onClick={() => mudar({ nota: nota.trim() })}>Registrar nota</Botao>
              {d.caso.status !== 'resolvido' && <Botao variante="primario" carregando={salvando} onClick={() => mudar({ status: 'resolvido', ...(nota.trim() ? { nota: nota.trim() } : {}) })}>Marcar como resolvido</Botao>}
              {d.caso.status !== 'descartado' && d.caso.status !== 'resolvido' && <Botao disabled={salvando} onClick={() => mudar({ status: 'descartado', ...(nota.trim() ? { nota: nota.trim() } : {}) })}>Descartar</Botao>}
              {(d.caso.status === 'resolvido' || d.caso.status === 'descartado') && <Botao disabled={salvando} onClick={() => mudar({ status: 'aberto' })}>Reabrir</Botao>}
            </div>
          </div>
        )}
      </Dados>
    </Gaveta>
  );
}

function Novo({ aoFechar }: { aoFechar: () => void }) {
  const [titulo, setTitulo] = useState('');
  const [problema, setProblema] = useState('');
  const [tipo, setTipo] = useState<TipoCaso>('tarefa');
  const [prazo, setPrazo] = useState('');
  const [salvando, setSalvando] = useState(false);
  async function salvar() {
    setSalvando(true);
    try {
      await acompanhamento.criar({ titulo: titulo.trim(), problema: problema.trim(), tipo, ...(prazo ? { prazo } : {}) });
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
        <Campo rotulo="Tipo">
          {(id) => (
            <select id={id} class="entrada" value={tipo} onChange={(e) => setTipo(e.currentTarget.value as TipoCaso)}>
              {Object.entries(TIPOS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
            </select>
          )}
        </Campo>
        <Campo rotulo="Título">{(id) => <input id={id} class="entrada" maxLength={200} value={titulo} onInput={(e) => setTitulo(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Descrição">{(id) => <textarea id={id} class="entrada" rows={4} maxLength={4000} value={problema} onInput={(e) => setProblema(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Prazo" opcional>{(id) => <input id={id} class="entrada" type="date" value={prazo} onInput={(e) => setPrazo(e.currentTarget.value)} />}</Campo>
      </div>
    </Gaveta>
  );
}
