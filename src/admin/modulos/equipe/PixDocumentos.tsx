// Chave Pix e documentos restritos na ficha do funcionário (Missão 3, 0075). Só o Proprietário.
// - Pix: guardada cifrada no servidor; aqui só a máscara. "Mostrar" pede a chave completa (fica na auditoria) e some sozinha
//   em 30 s. Trocar = nova vigência; nada é apagado (cancelar só marca, com motivo). Nada aqui paga.
// - Documentos (atestados, declarações): o arquivo vai para o armazenamento privado e só abre por esta tela. Período e
//   situação administrativa; sem diagnóstico. Não muda ponto, falta nem salário sozinho.
import { useEffect, useState } from 'preact/hooks';
import { Check, Eye, FileText, Plus, Trash2 } from 'lucide-preact';
import { equipe, type ChavePix, type DocumentoRestrito } from '../../lib/api/equipe';
import { financeiro } from '../../lib/api/financeiro';
import { ErroApi } from '../../lib/api/cliente';
import { invalidar, useConsulta } from '../../lib/consulta';
import { dataCurta, hojeISO } from '../../lib/formato';
import { Aviso, Botao, Campo, Etiqueta } from '../../ui/base';
import { avisar, avisarErro, Dialogo, useConfirmacao } from '../../ui/camadas';
import { Dados, Vazio } from '../../ui/estados';

const TIPOS_PIX: { id: ChavePix['tipo']; rotulo: string; exemplo: string }[] = [
  { id: 'cpf', rotulo: 'CPF', exemplo: '000.000.000-00' },
  { id: 'telefone', rotulo: 'Telefone', exemplo: '(85) 90000-0000' },
  { id: 'email', rotulo: 'E-mail', exemplo: 'nome@exemplo.com' },
  { id: 'aleatoria', rotulo: 'Chave aleatória', exemplo: '8-4-4-4-12' },
  { id: 'cnpj', rotulo: 'CNPJ', exemplo: '00.000.000/0000-00' },
];

function SituacaoPix({ item, atual }: { item: ChavePix; atual: ChavePix | null }) {
  if (item.cancelado_em) return <Etiqueta tom="apagado">Cancelada</Etiqueta>;
  if (atual?.id === item.id) return <Etiqueta tom="ok">Vigente</Etiqueta>;
  if (item.futura) return <Etiqueta tom="info">Programada</Etiqueta>;
  return <Etiqueta>Anterior</Etiqueta>;
}

function Revelada({ id }: { id: string }) {
  const [chave, setChave] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  useEffect(() => {
    if (!chave) return;
    const t = setTimeout(() => setChave(null), 30_000);
    return () => clearTimeout(t);
  }, [chave]);
  if (chave) {
    return (
      <span class="linha">
        <code class="num">{chave}</code>
        <Botao tamanho="p" variante="fantasma" onClick={() => navigator.clipboard?.writeText(chave).then(() => avisar('Chave copiada.', 'ok'))}>Copiar</Botao>
      </span>
    );
  }
  return (
    <Botao tamanho="p" variante="fantasma" icone={<Eye aria-hidden="true" />} carregando={carregando}
      onClick={async () => {
        setCarregando(true);
        try { setChave((await equipe.revelarPix(id)).chave); } catch (e) { avisarErro(e); } finally { setCarregando(false); }
      }}>
      Mostrar
    </Botao>
  );
}

export function PixFuncionario({ funcionarioId, nome }: { funcionarioId: string; nome: string }) {
  const lista = useConsulta(`equipe:pix/${funcionarioId}`, () => equipe.pix(funcionarioId));
  const [novo, setNovo] = useState(false);
  const { confirmar, elemento } = useConfirmacao();
  const cancelar = (p: ChavePix) => confirmar({
    titulo: 'Cancelar esta chave Pix?',
    texto: `${p.tipo_rotulo} ${p.chave}. Fica no histórico como cancelada.`,
    confirmar: 'Cancelar chave',
    perigo: true,
    motivo: { rotulo: 'Motivo', minimo: 3 },
    sucesso: 'Chave cancelada.',
    acao: async (motivo) => { await equipe.cancelarPix(p.id, motivo); invalidar(`equipe:pix/${funcionarioId}`); invalidar('equipe:pagamentos'); },
  });
  return (
    <div class="pilha pilha--p">
      <Dados consulta={lista} compacto>
        {(d) => d.itens.length ? (
          <ul class="lista" aria-label="Chaves Pix">
            {d.itens.map((p) => (
              <li key={p.id} class="lista__item">
                <span class="pilha pilha--p">
                  <span><strong class="num">{p.chave}</strong> <span class="fraco">{p.tipo_rotulo} · {p.beneficiario}</span></span>
                  <span class="fraco">a partir de {dataCurta(p.vigente_de, { ano: true })}{p.observacao ? ` · ${p.observacao}` : ''}{p.cancelado_motivo ? ` · cancelada: ${p.cancelado_motivo}` : ''}</span>
                </span>
                <span class="linha">
                  <SituacaoPix item={p} atual={d.atual} />
                  {!p.cancelado_em && <Revelada id={p.id} />}
                  {!p.cancelado_em && <Botao tamanho="p" variante="fantasma" so_icone aria-label="Cancelar chave" icone={<Trash2 aria-hidden="true" />} onClick={() => cancelar(p)} />}
                </span>
              </li>
            ))}
          </ul>
        ) : <Vazio compacto titulo="Sem chave Pix">Cadastre a chave para a relação de pagamentos.</Vazio>}
      </Dados>
      <div class="linha">
        <Botao tamanho="p" icone={<Plus aria-hidden="true" />} onClick={() => setNovo(true)}>Cadastrar ou trocar chave</Botao>
      </div>
      <p class="fraco">Guardada cifrada. Só você vê a chave completa, e cada vez fica registrado. O sistema não faz pagamentos.</p>
      {novo && <NovaChave funcionarioId={funcionarioId} nome={nome} aoFechar={() => setNovo(false)} />}
      {elemento}
    </div>
  );
}

function NovaChave({ funcionarioId, nome, aoFechar }: { funcionarioId: string; nome: string; aoFechar: () => void }) {
  const [tipo, setTipo] = useState<ChavePix['tipo']>('cpf');
  const [chave, setChave] = useState('');
  const [beneficiario, setBeneficiario] = useState(nome);
  const [vigente_de, setVigencia] = useState(hojeISO());
  const [observacao, setObs] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const exemplo = TIPOS_PIX.find((t) => t.id === tipo)?.exemplo;
  const salvar = async () => {
    if (chave.trim().length < 3) return setErro('Informe a chave.');
    if (beneficiario.trim().length < 2) return setErro('Informe o titular da chave.');
    setEnviando(true);
    setErro(null);
    try {
      const r = await equipe.registrarPix(funcionarioId, { tipo, chave: chave.trim(), beneficiario: beneficiario.trim(), vigente_de, observacao: observacao.trim() || null });
      invalidar(`equipe:pix/${funcionarioId}`);
      invalidar('equipe:pagamentos');
      avisar(r.aviso ?? 'Chave Pix registrada.', r.aviso ? 'info' : 'ok');
      aoFechar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar.');
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Dialogo aberto aoFechar={() => !enviando && aoFechar()} titulo="Chave Pix"
      acoes={<><Botao onClick={aoFechar} disabled={enviando}>Voltar</Botao><Botao variante="primario" onClick={salvar} carregando={enviando}>Salvar</Botao></>}>
      <div class="form-grade">
        <Campo rotulo="Tipo">
          {(id) => (
            <select id={id} class="selecao" value={tipo} onChange={(e) => setTipo(e.currentTarget.value as ChavePix['tipo'])}>
              {TIPOS_PIX.map((t) => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
            </select>
          )}
        </Campo>
        <Campo rotulo="Chave" ajuda={exemplo}>{(id, d) => <input id={id} aria-describedby={d} class="entrada" autoComplete="off" maxLength={120} value={chave} onInput={(e) => setChave(e.currentTarget.value)} data-autofoco />}</Campo>
        <Campo rotulo="Titular (beneficiário)">{(id) => <input id={id} class="entrada" maxLength={160} value={beneficiario} onInput={(e) => setBeneficiario(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Vale a partir de">{(id) => <input id={id} class="entrada" type="date" value={vigente_de} onInput={(e) => setVigencia(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Observação" opcional>{(id) => <input id={id} class="entrada" maxLength={300} value={observacao} onInput={(e) => setObs(e.currentTarget.value)} />}</Campo>
      </div>
      <p class="fraco">A chave anterior continua no histórico e vale até a data acima.</p>
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
    </Dialogo>
  );
}

// --- documentos ---------------------------------------------------------------------------------------------------------

const TIPOS_DOC: { id: DocumentoRestrito['tipo']; rotulo: string }[] = [
  { id: 'atestado', rotulo: 'Atestado' },
  { id: 'declaracao', rotulo: 'Declaração' },
  { id: 'outro', rotulo: 'Outro documento' },
];

function periodo(d: DocumentoRestrito) {
  if (!d.inicio) return 'sem período';
  if (!d.fim || d.fim === d.inicio) return dataCurta(d.inicio, { ano: true });
  return `${dataCurta(d.inicio)} a ${dataCurta(d.fim, { ano: true })}`;
}

export function DocumentosFuncionario({ funcionarioId }: { funcionarioId: string }) {
  const lista = useConsulta(`equipe:documentos/${funcionarioId}`, () => equipe.documentos(funcionarioId));
  const [novo, setNovo] = useState(false);
  const { confirmar, elemento } = useConfirmacao();
  const recarregar = () => invalidar(`equipe:documentos/${funcionarioId}`);
  const abrir = async (d: DocumentoRestrito) => {
    try { window.open((await equipe.linkDocumento(d.id)).url, '_blank', 'noopener'); } catch (e) { avisarErro(e); }
  };
  const conferir = async (d: DocumentoRestrito) => {
    try { await equipe.conferirDocumento(d.id); recarregar(); avisar('Documento conferido.', 'ok'); } catch (e) { avisarErro(e); }
  };
  const cancelar = (d: DocumentoRestrito) => confirmar({
    titulo: 'Cancelar este documento?',
    texto: `${d.tipo_rotulo} · ${periodo(d)}. Fica no histórico como cancelado; o arquivo não é apagado.`,
    confirmar: 'Cancelar documento',
    perigo: true,
    motivo: { rotulo: 'Motivo', minimo: 3 },
    sucesso: 'Documento cancelado.',
    acao: async (motivo) => { await equipe.cancelarDocumento(d.id, motivo); recarregar(); },
  });
  return (
    <div class="pilha pilha--p">
      <Dados consulta={lista} compacto>
        {(r) => r.itens.length ? (
          <ul class="lista" aria-label="Documentos">
            {r.itens.map((d) => (
              <li key={d.id} class="lista__item">
                <span class="pilha pilha--p">
                  <span><strong>{d.tipo_rotulo}</strong> <span class="fraco">{periodo(d)}</span></span>
                  {(d.observacao || d.cancelado_motivo) && <span class="fraco">{d.observacao}{d.cancelado_motivo ? ` · cancelado: ${d.cancelado_motivo}` : ''}</span>}
                </span>
                <span class="linha">
                  {d.cancelado_em ? <Etiqueta tom="apagado">Cancelado</Etiqueta> : d.situacao === 'conferido' ? <Etiqueta tom="ok">Conferido</Etiqueta> : <Etiqueta tom="atencao">Recebido</Etiqueta>}
                  {d.arquivo_id && <Botao tamanho="p" variante="fantasma" icone={<FileText aria-hidden="true" />} onClick={() => abrir(d)}>Abrir</Botao>}
                  {!d.cancelado_em && d.situacao === 'recebido' && <Botao tamanho="p" variante="fantasma" icone={<Check aria-hidden="true" />} onClick={() => conferir(d)}>Conferir</Botao>}
                  {!d.cancelado_em && <Botao tamanho="p" variante="fantasma" so_icone aria-label="Cancelar documento" icone={<Trash2 aria-hidden="true" />} onClick={() => cancelar(d)} />}
                </span>
              </li>
            ))}
          </ul>
        ) : <Vazio compacto titulo="Nenhum documento">Atestados e declarações entregues ficam aqui, só para você.</Vazio>}
      </Dados>
      <div class="linha">
        <Botao tamanho="p" icone={<Plus aria-hidden="true" />} onClick={() => setNovo(true)}>Registrar documento</Botao>
      </div>
      <p class="fraco">Só você abre. Não registre diagnóstico na observação. Registrar não muda o ponto: a justificativa do dia continua na revisão do ponto.</p>
      {novo && <NovoDocumento funcionarioId={funcionarioId} aoFechar={() => setNovo(false)} />}
      {elemento}
    </div>
  );
}

function NovoDocumento({ funcionarioId, aoFechar }: { funcionarioId: string; aoFechar: () => void }) {
  const [tipo, setTipo] = useState<DocumentoRestrito['tipo']>('atestado');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [inicio, setInicio] = useState(hojeISO());
  const [fim, setFim] = useState('');
  const [observacao, setObs] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const salvar = async () => {
    if (tipo === 'atestado' && !arquivo) return setErro('Anexe a foto ou o PDF do atestado.');
    setEnviando(true);
    setErro(null);
    try {
      const arquivo_id = arquivo ? (await financeiro.enviarArquivo(arquivo, 'documento')).id : null;
      await equipe.registrarDocumento(funcionarioId, { tipo, arquivo_id, inicio: inicio || null, fim: fim || null, observacao: observacao.trim() || null });
      invalidar(`equipe:documentos/${funcionarioId}`);
      avisar('Documento registrado.', 'ok');
      aoFechar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar.');
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Dialogo aberto aoFechar={() => !enviando && aoFechar()} titulo="Registrar documento"
      acoes={<><Botao onClick={aoFechar} disabled={enviando}>Voltar</Botao><Botao variante="primario" onClick={salvar} carregando={enviando}>Salvar</Botao></>}>
      <div class="form-grade">
        <Campo rotulo="Tipo">
          {(id) => (
            <select id={id} class="selecao" value={tipo} onChange={(e) => setTipo(e.currentTarget.value as DocumentoRestrito['tipo'])}>
              {TIPOS_DOC.map((t) => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
            </select>
          )}
        </Campo>
        <Campo rotulo="Arquivo (foto ou PDF)" opcional={tipo !== 'atestado'}>
          {(id) => <input id={id} class="entrada" type="file" accept="image/*,application/pdf" onChange={(e) => setArquivo(e.currentTarget.files?.[0] ?? null)} />}
        </Campo>
        <Campo rotulo="De">{(id) => <input id={id} class="entrada" type="date" value={inicio} onInput={(e) => setInicio(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Até" opcional>{(id) => <input id={id} class="entrada" type="date" value={fim} min={inicio} onInput={(e) => setFim(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Observação administrativa" opcional>{(id) => <input id={id} class="entrada" maxLength={300} value={observacao} onInput={(e) => setObs(e.currentTarget.value)} />}</Campo>
      </div>
      {erro && <Aviso tom="perigo">{erro}</Aviso>}
    </Dialogo>
  );
}
