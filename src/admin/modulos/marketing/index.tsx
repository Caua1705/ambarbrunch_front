// Marketing em quatro abas, por marca (Âmbar × Roll, nunca misturadas): Visão Geral, Clientes, Públicos e Campanhas.
// Tudo vem do backend (app/modulos/marketing): números reais, sem estimativa. "% da base que já comprou" é isso — não é
// conversão de campanha. Sem `marketing.ver_contato` o backend já manda telefone mascarado e nome abreviado; a ficha
// individual nem abre. Compra não é consentimento: público para a Meta só leva quem autorizou publicidade personalizada
// na marca (o backend filtra e registra cada exportação). Nada aqui dispara mensagem ou fala com a Meta.
// A aba e a marca vivem na URL (?aba=visao|clientes|publicos|campanhas&marca=ambar|roll).
import { useEffect, useState } from 'preact/hooks';
import { Download, Megaphone, Search, ShoppingBag, Users, UserCheck, Repeat, ShieldCheck } from 'lucide-preact';
import type { ContextoPainel, Usuario } from '../../lib/sessao';
import { pode } from '../../lib/permissoes';
import { useConsulta, invalidar } from '../../lib/consulta';
import { marketing, baixarPublicoMeta, type FiltroClientes } from '../../lib/api/marketing';
import { moeda, inteiro, plural, dataCurta, dataHora, decimal, hojeISO, somarDias } from '../../lib/formato';
import { lerParam, gravarParams } from '../../lib/rotas';
import { Raiz, Gaveta, useConfirmacao, avisar, avisarErro } from '../../ui/camadas';
import { Abas, Botao, Cartao, Indicador, Segmentado, Situacao, Aviso, Campo } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import { Tabela, type Coluna } from '../../ui/tabela';
import { Ranking } from '../../ui/graficos';
import type {
  CampanhaEntrada, CampanhaMarketing, CanalCampanha, Classificacao, ContatoMarketing, FiltrosPublico, Marca, OrdemClientes, OrigemContato,
  PublicoMarketing, StatusCampanha,
} from '../../lib/tipos/marketing';

type Aba = 'visao' | 'clientes' | 'publicos' | 'campanhas';
const ABAS: Aba[] = ['visao', 'clientes', 'publicos', 'campanhas'];
export const MARCAS: { valor: Marca; rotulo: string }[] = [{ valor: 'ambar', rotulo: 'Âmbar' }, { valor: 'roll', rotulo: 'Roll' }];
export const ORIGEM: Record<OrigemContato, string> = {
  cadastro: 'Cadastro do Âmbar', historico_giardini: 'Histórico Giardini', reserva: 'Reserva', eyemobile: 'Venda no salão (Eyemobile)',
  rapidex: 'Rapidex', whatsapp_antigo_roll: 'WhatsApp antigo da Roll',
};
const CLASSE: Record<Classificacao, string> = { cliente: 'Cliente', cliente_comprador: 'Cliente Comprador' };
const CANAL: Record<CanalCampanha, string> = { whatsapp: 'WhatsApp', meta_ads: 'Meta Ads', instagram: 'Instagram', google_ads: 'Google Ads', email: 'E-mail', presencial: 'Presencial', outro: 'Outro' };
const STATUS: Record<StatusCampanha, { rotulo: string; tom: 'neutro' | 'info' | 'ok' | 'apagado' | 'atencao' }> = {
  rascunho: { rotulo: 'Rascunho', tom: 'neutro' }, planejada: { rotulo: 'Planejada', tom: 'info' }, ativa: { rotulo: 'Ativa', tom: 'ok' },
  encerrada: { rotulo: 'Encerrada', tom: 'apagado' }, cancelada: { rotulo: 'Cancelada', tom: 'atencao' },
};

export interface PermissoesMarketing { verContato: boolean; exportar: boolean; campanhas: boolean }
export function permissoesMarketing(u: Usuario): PermissoesMarketing {
  const lista = Array.isArray(u.permissoes) ? u.permissoes : null;
  const tem = (p: string, reserva: boolean) => (lista ? lista.includes(p) : reserva);
  return {
    verContato: tem('marketing.ver_contato', pode(u.papel, 'marketing.ver_contato')),
    exportar: tem('marketing.exportar', pode(u.papel, 'marketing.exportar')),
    campanhas: tem('marketing.campanhas', pode(u.papel, 'marketing.campanhas')),
  };
}

export default function Marketing({ contexto }: { contexto: ContextoPainel }) {
  const perm = permissoesMarketing(contexto.usuario);
  const [aba, setAba] = useState<Aba | null>(null);
  const [marca, setMarca] = useState<Marca>('ambar');
  useEffect(() => {
    const a = lerParam('aba') as Aba | null;
    setAba(a && ABAS.includes(a) ? a : 'visao');
    if (lerParam('marca') === 'roll') setMarca('roll');
  }, []);
  useEffect(() => { if (aba) gravarParams({ aba: aba === 'visao' ? null : aba, marca: marca === 'ambar' ? null : marca }); }, [aba, marca]);
  if (!aba) return <Esqueleto linhas={6} altura={28} />;
  return (
    <Raiz>
      <div class="filtros">
        <Segmentado<Marca> rotulo="Marca" valor={marca} aoMudar={setMarca} opcoes={MARCAS} />
      </div>
      <Abas<Aba> atual={aba} aoMudar={setAba} abas={[{ id: 'visao', rotulo: 'Visão Geral' }, { id: 'clientes', rotulo: 'Clientes' }, { id: 'publicos', rotulo: 'Públicos' }, { id: 'campanhas', rotulo: 'Campanhas' }]} />
      {aba === 'visao' && <VisaoGeral marca={marca} />}
      {aba === 'clientes' && <Clientes marca={marca} perm={perm} />}
      {aba === 'publicos' && <Publicos marca={marca} perm={perm} />}
      {aba === 'campanhas' && <Campanhas marca={marca} perm={perm} />}
    </Raiz>
  );
}

// ---- Visão Geral ---------------------------------------------------------------------------------------------------

function VisaoGeral({ marca }: { marca: Marca }) {
  const consulta = useConsulta(`marketing/visao-geral:${marca}`, () => marketing.visaoGeral(marca));
  const ate = hojeISO();
  const de = somarDias(ate, -29);
  const origem = useConsulta(marca === 'ambar' ? `marketing/reservas-origem:${de}:${ate}` : null, () => marketing.reservasOrigem(de, ate));
  return (
    <Dados consulta={consulta} recurso="A visão geral do Marketing" esqueleto={<Esqueleto linhas={6} altura={28} />}>
      {(v) => (
        <>
          <section class="indicadores" aria-label="Base de clientes">
            <Indicador rotulo="Contatos" medio icone={<Users aria-hidden="true" />} valor={inteiro(v.contatos)} rodape={`${plural(v.com_conflito, 'com conflito', 'com conflito')} · ${plural(v.com_nono_digito_inferido, 'com 9º dígito inferido', 'com 9º dígito inferido')}`} />
            <Indicador rotulo="Clientes Compradores" medio icone={<UserCheck aria-hidden="true" />} valor={inteiro(v.compradores)}
              rodape={<>{v.pct_compradores !== null ? `${decimal(v.pct_compradores)}% da base já comprou` : 'Base vazia'}{v.compradores_so_historico ? ` · ${inteiro(v.compradores_so_historico)} só pela base histórica` : ''}</>} />
            <Indicador rotulo="Recorrentes" medio icone={<Repeat aria-hidden="true" />} valor={inteiro(v.recorrentes)} rodape="Duas ou mais compras registradas" />
            <Indicador rotulo="Compras registradas" medio icone={<ShoppingBag aria-hidden="true" />} valor={moeda(v.valor_registrado)} rodape={plural(v.compras_registradas, 'compra identificada', 'compras identificadas')} />
            <Indicador rotulo="Com autorização" medio icone={<ShieldCheck aria-hidden="true" />} valor={inteiro(v.com_whatsapp_marketing)} rodape={`WhatsApp de marketing · ${inteiro(v.com_publicidade)} para anúncios`} />
          </section>
          <p class="fraco">“% da base que já comprou” não é conversão de campanha. Compras e valores vêm só dos pedidos e vendas registrados com telefone; a base histórica classifica, mas não cria valor nem data.</p>
          <div class="colunas-iguais">
            <Cartao titulo="De onde vêm os contatos" descricao="Um contato pode ter várias origens">
              {v.por_origem.length ? (
                <Ranking rotulo="Contatos por origem" itens={v.por_origem.map((o) => ({ nome: ORIGEM[o.origem] ?? o.origem, valor: o.contatos, texto: inteiro(o.contatos) }))} />
              ) : <Vazio compacto titulo="Nenhum contato nesta marca" />}
            </Cartao>
            <Cartao titulo="Campanhas e públicos">
              <ul class="lista">
                {(Object.keys(STATUS) as StatusCampanha[]).map((s) => (
                  <li key={s} class="lista__item"><span class="lista__texto"><strong>{STATUS[s].rotulo}</strong></span><span class="lista__fim num">{inteiro(v.campanhas[s] ?? 0)}</span></li>
                ))}
                <li class="lista__item"><span class="lista__texto"><strong>Públicos salvos</strong></span><span class="lista__fim num">{inteiro(v.publicos)}</span></li>
              </ul>
            </Cartao>
          </div>
          {marca === 'ambar' && (
            <Cartao titulo="Reservas do site por origem" descricao="Últimos 30 dias · como o site informou (sem dado = sem atribuição)">
              <Dados consulta={origem} recurso="As reservas por origem" esqueleto={<Esqueleto linhas={4} />} compacto>
                {(r) => r.total ? (
                  <Tabela rotulo="Reservas do site por origem" linhas={r.itens} chave={(i) => `${i.origem_sessao}:${i.utm_source}:${i.utm_medium}:${i.utm_campaign}`}
                    ordemInicial={{ coluna: 'reservas', desc: true }}
                    colunas={[
                      { id: 'origem', titulo: 'Origem', celula: (i) => (i.origem_sessao === 'sem_dado' ? <Situacao tom="apagado">sem dado</Situacao> : i.origem_sessao) },
                      { id: 'campanha', titulo: 'Campanha', celula: (i) => [i.utm_source, i.utm_medium, i.utm_campaign].filter(Boolean).join(' · ') || '—' },
                      { id: 'reservas', titulo: 'Reservas', numero: true, ordenar: (i) => i.reservas, celula: (i) => <span class="num">{inteiro(i.reservas)}</span> },
                      { id: 'confirmadas', titulo: 'Confirmadas', numero: true, prioridade: 'media', celula: (i) => <span class="num">{inteiro(i.confirmadas)}</span> },
                      { id: 'compareceram', titulo: 'Compareceram', numero: true, prioridade: 'media', celula: (i) => <span class="num">{inteiro(i.compareceram)}</span> },
                      { id: 'pessoas', titulo: 'Pessoas', numero: true, prioridade: 'baixa', celula: (i) => <span class="num">{inteiro(i.pessoas)}</span> },
                    ]} />
                ) : <Vazio compacto titulo="Nenhuma reserva do site no período" />}
              </Dados>
            </Cartao>
          )}
        </>
      )}
    </Dados>
  );
}

// ---- Clientes -------------------------------------------------------------------------------------------------------

const POR_PAGINA = 50;

function Clientes({ marca, perm }: { marca: Marca; perm: PermissoesMarketing }) {
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [classe, setClasse] = useState<Classificacao | ''>('');
  const [origem, setOrigem] = useState<OrigemContato | ''>('');
  const [ordem, setOrdem] = useState<OrdemClientes>('recente');
  const [pagina, setPagina] = useState(0);
  const [aberto, setAberto] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => { setTermo(busca.trim()); setPagina(0); }, 350); return () => clearTimeout(t); }, [busca]);
  useEffect(() => setPagina(0), [marca, classe, origem, ordem]);
  const f: FiltroClientes = { busca: termo || undefined, classificacao: classe || undefined, origem: origem || undefined, ordem, limite: POR_PAGINA, deslocamento: pagina * POR_PAGINA };
  const consulta = useConsulta(`marketing/clientes:${marca}:${JSON.stringify(f)}`, () => marketing.clientes(marca, f));
  const colunas: Coluna<ContatoMarketing>[] = [
    { id: 'nome', titulo: 'Contato', celula: (c) => <span><strong>{c.nome ?? 'Sem nome'}</strong><br /><span class="fraco num">{c.telefone}</span></span> },
    { id: 'classe', titulo: 'Classe', celula: (c) => <Situacao tom={c.classificacao === 'cliente_comprador' ? 'ok' : 'neutro'}>{CLASSE[c.classificacao]}{c.comprador_por === 'historico' ? ' (histórico)' : ''}</Situacao> },
    { id: 'compras', titulo: 'Compras', numero: true, prioridade: 'media', celula: (c) => <span class="num">{inteiro(c.compras)}</span> },
    { id: 'valor', titulo: 'Valor', numero: true, prioridade: 'media', celula: (c) => <span class="num">{c.compras ? moeda(c.valor_compras) : '—'}</span> },
    { id: 'ultima', titulo: 'Última compra', prioridade: 'baixa', celula: (c) => (c.ultima_compra ? dataCurta(c.ultima_compra, { ano: true }) : '—') },
    { id: 'origens', titulo: 'Origens', prioridade: 'baixa', celula: (c) => c.origens.map((o) => ORIGEM[o] ?? o).join(', ') },
    { id: 'sinais', titulo: 'Sinais', prioridade: 'baixa', celula: (c) => (
      <>{c.conflitos.length > 0 && <Situacao tom="atencao">Conferir identidade</Situacao>} {c.nono_digito_inferido && <Situacao tom="apagado">9º dígito inferido</Situacao>}</>
    ) },
  ];
  return (
    <>
      <div class="filtros">
        <label class="busca"><Search aria-hidden="true" /><input class="entrada" type="search" aria-label="Buscar por nome ou telefone" placeholder={perm.verContato ? 'Nome ou telefone' : 'Nome'} value={busca} onInput={(e) => setBusca(e.currentTarget.value)} /></label>
        <select class="selecao" aria-label="Classe" value={classe} onChange={(e) => setClasse(e.currentTarget.value as Classificacao | '')}>
          <option value="">Todas as classes</option><option value="cliente_comprador">Cliente Comprador</option><option value="cliente">Cliente</option>
        </select>
        <select class="selecao" aria-label="Origem" value={origem} onChange={(e) => setOrigem(e.currentTarget.value as OrigemContato | '')}>
          <option value="">Todas as origens</option>
          {(Object.keys(ORIGEM) as OrigemContato[]).map((o) => <option key={o} value={o}>{ORIGEM[o]}</option>)}
        </select>
        <select class="selecao" aria-label="Ordenar por" value={ordem} onChange={(e) => setOrdem(e.currentTarget.value as OrdemClientes)}>
          <option value="recente">Atividade mais recente</option><option value="ultima_compra">Última compra</option><option value="compras">Mais compras</option>
          <option value="valor">Maior valor</option><option value="nome">Nome</option><option value="primeiro_registro">Mais antigos</option>
        </select>
      </div>
      {!perm.verContato && <p class="fraco">Telefones mascarados e nomes abreviados: seu perfil não abre o contato completo.</p>}
      <Dados consulta={consulta} recurso="A lista de clientes" esqueleto={<Esqueleto linhas={8} altura={28} />}>
        {(l) => (
          <Cartao titulo={plural(l.total, 'contato', 'contatos')} justo>
            <Tabela rotulo="Clientes" colunas={colunas} linhas={l.itens} chave={(c) => c.chave ?? c.telefone_mascarado + (c.nome ?? '')} porPagina={POR_PAGINA}
              aoAbrir={perm.verContato ? (c) => c.chave && setAberto(c.chave) : undefined}
              vazio={<Vazio compacto titulo="Nenhum contato com esses filtros" />} />
            {l.total > POR_PAGINA && (
              <div class="paginacao" aria-label="Páginas">
                <Botao disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)}>Anterior</Botao>
                <span class="fraco">{inteiro(pagina * POR_PAGINA + 1)}–{inteiro(Math.min(l.total, (pagina + 1) * POR_PAGINA))} de {inteiro(l.total)}</span>
                <Botao disabled={(pagina + 1) * POR_PAGINA >= l.total} onClick={() => setPagina((p) => p + 1)}>Próxima</Botao>
              </div>
            )}
          </Cartao>
        )}
      </Dados>
      {perm.verContato && <Ficha marca={marca} telefone={aberto} aoFechar={() => setAberto(null)} />}
    </>
  );
}

function Ficha({ marca, telefone, aoFechar }: { marca: Marca; telefone: string | null; aoFechar: () => void }) {
  const consulta = useConsulta(telefone ? `marketing/ficha:${marca}:${telefone}` : null, () => marketing.ficha(marca, telefone!));
  return (
    <Gaveta aberta={!!telefone} aoFechar={aoFechar} titulo={consulta.dados?.nome ?? 'Contato'} subtitulo={telefone ?? undefined} largura="media">
      <Dados consulta={consulta} recurso="A ficha do contato" esqueleto={<Esqueleto linhas={8} />}>
        {(c) => (
          <div class="pilha" data-clarity-mask="true">
            <p><Situacao tom={c.classificacao === 'cliente_comprador' ? 'ok' : 'neutro'}>{CLASSE[c.classificacao]}</Situacao> {c.comprador_por === 'historico' && <span class="fraco">pela base histórica (sem valor nem data)</span>}</p>
            {c.conflitos.length > 0 && <Aviso tom="atencao">Conferir identidade: {c.conflitos.map((x) => (x === 'varios_cadastros' ? 'há mais de um cadastro com este telefone' : 'o vínculo depende do 9º dígito inferido')).join('; ')}. Nada foi unificado automaticamente.</Aviso>}
            <dl class="dados">
              <div><dt>Compras registradas</dt><dd>{inteiro(c.compras)} · {moeda(c.valor_compras)}</dd></div>
              <div><dt>Primeira / última</dt><dd>{c.primeira_compra ? dataCurta(c.primeira_compra, { ano: true }) : '—'} / {c.ultima_compra ? dataCurta(c.ultima_compra, { ano: true }) : '—'}</dd></div>
              <div><dt>Reservas</dt><dd>{inteiro(c.reservas)}</dd></div>
              <div><dt>WhatsApp de marketing</dt><dd>{c.permissoes.whatsapp_marketing ? 'Autorizado' : 'Sem autorização'}</dd></div>
              <div><dt>Anúncios personalizados</dt><dd>{c.permissoes.publicidade_personalizada ? 'Autorizado' : 'Sem autorização'}</dd></div>
            </dl>
            <h3 class="subtitulo">Origens e evidências</h3>
            <ul class="lista">
              {c.fontes.map((f) => (
                <li key={`${f.fonte}:${f.id_externo}`} class="lista__item"><span class="lista__texto"><strong>{ORIGEM[f.fonte as OrigemContato] ?? f.fonte}</strong>
                  <span>Telefone original {f.telefone_original ?? '—'}{f.telefone_regra === 'nono_digito_inferido' ? ' (9º dígito inferido)' : ''}{f.evidencias?.length ? ` · ${f.evidencias.join(', ')}` : ''}</span></span></li>
              ))}
              {c.cadastros.map((k) => (
                <li key={k.id} class="lista__item"><span class="lista__texto"><strong>{k.legado_origem ? 'Histórico Giardini' : 'Cadastro do Âmbar'}</strong><span>{k.nome ?? 'Sem nome'} · desde {dataCurta(k.criado_em.slice(0, 10), { ano: true })}</span></span></li>
              ))}
            </ul>
            {c.compras_registradas.length > 0 && (
              <>
                <h3 class="subtitulo">Compras</h3>
                <ul class="lista">
                  {c.compras_registradas.map((x, i) => (
                    <li key={i} class="lista__item"><span class="lista__texto"><strong>{dataCurta(x.dia, { ano: true })}</strong><span>{x.fonte === 'rapidex' ? 'Rapidex' : 'Salão'} · {x.canal}{x.fatura ? '' : ' · não conta como compra'}</span></span><span class="lista__fim num">{moeda(x.valor)}</span></li>
                  ))}
                </ul>
              </>
            )}
            {c.permissoes_historico.length > 0 && (
              <>
                <h3 class="subtitulo">Histórico de autorizações</h3>
                <ul class="lista">
                  {c.permissoes_historico.map((h) => (
                    <li key={h.id} class="lista__item"><span class="lista__texto"><strong>{h.acao === 'concedida' ? 'Concedida' : 'Revogada'} · {h.canal} ({h.finalidade})</strong><span>{dataHora(h.registrado_em)} · {h.origem}{h.texto_versao ? ` · texto ${h.texto_versao}` : ''}</span></span></li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </Dados>
    </Gaveta>
  );
}

// ---- Públicos -------------------------------------------------------------------------------------------------------

function Publicos({ marca, perm }: { marca: Marca; perm: PermissoesMarketing }) {
  const consulta = useConsulta(`marketing/publicos:${marca}`, () => marketing.publicos(marca));
  const historico = useConsulta('marketing/exportacoes', () => marketing.exportacoes());
  const { confirmar, elemento } = useConfirmacao();
  const [novo, setNovo] = useState(false);
  const exportar = (p: PublicoMarketing) => confirmar({
    titulo: `Gerar o arquivo de “${p.nome}” para a Meta?`,
    texto: `Só entram os ${inteiro(p.com_publicidade)} contatos que autorizaram anúncios personalizados (de ${inteiro(p.contatos)} do público), sem repetição, com o telefone em SHA-256. A exportação fica registrada; o arquivo não é guardado. Suba-o à mão no Gerenciador de Anúncios.`,
    confirmar: 'Gerar e baixar',
    acao: async () => { await baixarPublicoMeta(p.id); invalidar('marketing'); },
    sucesso: 'Arquivo gerado.',
  });
  const arquivar = (p: PublicoMarketing) => confirmar({
    titulo: `Arquivar “${p.nome}”?`, texto: 'O público sai da lista; o histórico de exportações continua.', confirmar: 'Arquivar', perigo: true,
    acao: async () => { await marketing.arquivarPublico(p.id); invalidar('marketing'); }, sucesso: 'Público arquivado.',
  });
  return (
    <>
      {perm.campanhas && <div class="acoes-topo"><Botao variante="primario" onClick={() => setNovo(true)}>Novo público</Botao></div>}
      <Dados consulta={consulta} recurso="Os públicos" esqueleto={<Esqueleto linhas={5} altura={28} />}>
        {(lista) => lista.length ? (
          <Cartao titulo="Públicos salvos" descricao="Tamanho calculado agora, com a base de hoje" justo>
            <Tabela rotulo="Públicos" linhas={lista} chave={(p) => String(p.id)} colunas={[
              { id: 'nome', titulo: 'Público', celula: (p) => <span><strong>{p.nome}</strong>{p.descricao && <><br /><span class="fraco">{p.descricao}</span></>}</span> },
              { id: 'contatos', titulo: 'Contatos', numero: true, ordenar: (p) => p.contatos, celula: (p) => <span class="num">{inteiro(p.contatos)}</span> },
              { id: 'publicidade', titulo: 'Autorizaram anúncios', numero: true, celula: (p) => <span class="num">{inteiro(p.com_publicidade)}</span> },
              { id: 'whatsapp', titulo: 'WhatsApp marketing', numero: true, prioridade: 'media', celula: (p) => <span class="num">{inteiro(p.com_whatsapp_marketing)}</span> },
              { id: 'ultima', titulo: 'Última exportação', prioridade: 'baixa', celula: (p) => (p.ultima_exportacao ? dataHora(p.ultima_exportacao) : '—') },
              { id: 'acoes', titulo: 'Ações', celula: (p) => (
                <span class="acoes-linha">
                  {perm.exportar && <Botao tamanho="p" icone={<Download aria-hidden="true" />} disabled={!p.com_publicidade} title={p.com_publicidade ? undefined : 'Ninguém deste público autorizou anúncios personalizados'} onClick={() => exportar(p)}>CSV Meta</Botao>}
                  {perm.campanhas && <Botao tamanho="p" onClick={() => arquivar(p)}>Arquivar</Botao>}
                </span>
              ) },
            ]} />
          </Cartao>
        ) : <Cartao><Vazio icone={<Users aria-hidden="true" />} titulo="Nenhum público salvo">Um público é um filtro da base da marca (classe, origem, recorrência, autorização…) guardado com nome.</Vazio></Cartao>}
      </Dados>
      <Cartao titulo="Exportações registradas" descricao="Quem gerou, quando, quantos saíram e quantos ficaram fora por falta de autorização">
        <Dados consulta={historico} recurso="O histórico de exportações" esqueleto={<Esqueleto linhas={3} />} compacto>
          {(h) => {
            const daMarca = h.filter((e) => e.marca === marca);
            return daMarca.length ? (
              <ul class="lista">
                {daMarca.map((e) => (
                  <li key={e.id} class="lista__item"><span class="lista__texto"><strong>{e.publico}</strong><span>{dataHora(e.gerado_em)} · {plural(e.exportados, 'contato exportado', 'contatos exportados')} de {inteiro(e.elegiveis)} · {inteiro(e.excluidos.sem_permissao_publicidade ?? 0)} sem autorização</span></span></li>
                ))}
              </ul>
            ) : <Vazio compacto titulo="Nenhuma exportação nesta marca" />;
          }}
        </Dados>
      </Cartao>
      {perm.campanhas && <NovoPublico marca={marca} aberto={novo} aoFechar={() => setNovo(false)} />}
      {elemento}
    </>
  );
}

function NovoPublico({ marca, aberto, aoFechar }: { marca: Marca; aberto: boolean; aoFechar: () => void }) {
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [filtros, setFiltros] = useState<FiltrosPublico>({});
  const [enviando, setEnviando] = useState(false);
  const chave = JSON.stringify(filtros);
  const tamanho = useConsulta(aberto ? `marketing/tamanho:${marca}:${chave}` : null, () => marketing.tamanho(marca, filtros));
  const mudar = (k: keyof FiltrosPublico, v: unknown) => setFiltros((f) => ({ ...f, [k]: v === '' ? undefined : v }));
  const salvar = async () => {
    setEnviando(true);
    try {
      await marketing.criarPublico({ nome: nome.trim(), marca, descricao: descricao.trim() || null, filtros });
      invalidar('marketing');
      avisar('Público salvo.', 'ok');
      setNome(''); setDescricao(''); setFiltros({});
      aoFechar();
    } catch (e) { avisarErro(e); } finally { setEnviando(false); }
  };
  return (
    <Gaveta aberta={aberto} aoFechar={aoFechar} titulo="Novo público" subtitulo={MARCAS.find((m) => m.valor === marca)?.rotulo}
      rodape={<><Botao onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={enviando} disabled={!nome.trim()} onClick={salvar}>Salvar público</Botao></>}>
      <div class="pilha">
        <Campo rotulo="Nome">{(id) => <input id={id} class="entrada" maxLength={80} value={nome} onInput={(e) => setNome(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Descrição" opcional>{(id) => <input id={id} class="entrada" maxLength={300} value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Classe">{(id) => (
          <select id={id} class="selecao" value={filtros.classificacao ?? ''} onChange={(e) => mudar('classificacao', e.currentTarget.value)}>
            <option value="">Todas</option><option value="cliente_comprador">Cliente Comprador</option><option value="cliente">Cliente</option>
          </select>
        )}</Campo>
        <Campo rotulo="Origem">{(id) => (
          <select id={id} class="selecao" value={filtros.origem ?? ''} onChange={(e) => mudar('origem', e.currentTarget.value)}>
            <option value="">Todas</option>{(Object.keys(ORIGEM) as OrigemContato[]).map((o) => <option key={o} value={o}>{ORIGEM[o]}</option>)}
          </select>
        )}</Campo>
        <Campo rotulo="Autorização">{(id) => (
          <select id={id} class="selecao" value={filtros.permissao ?? ''} onChange={(e) => mudar('permissao', e.currentTarget.value)}>
            <option value="">Qualquer</option><option value="publicidade">Autorizou anúncios</option><option value="whatsapp_marketing">Autorizou WhatsApp de marketing</option><option value="sem_permissao">Sem autorização</option>
          </select>
        )}</Campo>
        <Campo rotulo="Sem comprar desde" opcional>{(id) => <input id={id} class="entrada" type="date" max={hojeISO()} value={filtros.sem_compra_desde ?? ''} onChange={(e) => mudar('sem_compra_desde', e.currentTarget.value)} />}</Campo>
        <label class="opcao"><input type="checkbox" checked={!!filtros.recorrente} onChange={(e) => mudar('recorrente', e.currentTarget.checked || undefined)} /> Só recorrentes (2+ compras)</label>
        <Dados consulta={tamanho} recurso="O tamanho do público" esqueleto={<Esqueleto linhas={1} />} compacto>
          {(t) => <p aria-live="polite"><strong>{plural(t.contatos, 'contato', 'contatos')}</strong> · {inteiro(t.compradores)} compradores · {inteiro(t.com_publicidade)} autorizaram anúncios · {inteiro(t.com_whatsapp_marketing)} WhatsApp de marketing</p>}
        </Dados>
        <p class="fraco">Compra não é autorização: só quem autorizou anúncios personalizados nesta marca entra no arquivo para a Meta.</p>
      </div>
    </Gaveta>
  );
}

// ---- Campanhas ------------------------------------------------------------------------------------------------------

function Campanhas({ marca, perm }: { marca: Marca; perm: PermissoesMarketing }) {
  const consulta = useConsulta(`marketing/campanhas:${marca}`, () => marketing.campanhas(marca));
  const [editando, setEditando] = useState<CampanhaMarketing | 'nova' | null>(null);
  return (
    <>
      {perm.campanhas && <div class="acoes-topo"><Botao variante="primario" onClick={() => setEditando('nova')}>Nova campanha</Botao></div>}
      <p class="fraco">Registro e planejamento: nenhuma mensagem sai daqui. No WhatsApp, só modelos oficiais aprovados; resultados entram com a fonte (informado, Gerenciador de Anúncios, GA4 ou sistema).</p>
      <Dados consulta={consulta} recurso="As campanhas" esqueleto={<Esqueleto linhas={5} altura={28} />}>
        {(lista) => lista.length ? (
          <Cartao justo>
            <Tabela rotulo="Campanhas" linhas={lista} chave={(c) => String(c.id)} aoAbrir={perm.campanhas ? (c) => setEditando(c) : undefined} colunas={[
              { id: 'nome', titulo: 'Campanha', celula: (c) => <span><strong>{c.nome}</strong>{c.objetivo && <><br /><span class="fraco">{c.objetivo}</span></>}</span> },
              { id: 'canal', titulo: 'Canal', celula: (c) => CANAL[c.canal] },
              { id: 'status', titulo: 'Situação', celula: (c) => <Situacao tom={STATUS[c.status].tom}>{STATUS[c.status].rotulo}</Situacao> },
              { id: 'periodo', titulo: 'Período', prioridade: 'media', celula: (c) => (c.inicio ? `${dataCurta(c.inicio)}${c.fim ? ` a ${dataCurta(c.fim)}` : ''}` : '—') },
              { id: 'publico', titulo: 'Público', prioridade: 'baixa', celula: (c) => c.publico ?? '—' },
              { id: 'investimento', titulo: 'Investimento', numero: true, prioridade: 'media', celula: (c) => <span class="num">{c.investimento !== null ? moeda(c.investimento) : '—'}</span> },
              { id: 'resultados', titulo: 'Resultados', prioridade: 'baixa', celula: (c) => Object.entries(c.resultados).map(([k, r]) => `${k}: ${r!.valor} (${r!.fonte})`).join(' · ') || '—' },
            ]} />
          </Cartao>
        ) : <Cartao><Vazio icone={<Megaphone aria-hidden="true" />} titulo="Nenhuma campanha registrada" /></Cartao>}
      </Dados>
      {perm.campanhas && editando && <EditarCampanha marca={marca} campanha={editando === 'nova' ? null : editando} aoFechar={() => setEditando(null)} />}
    </>
  );
}

function EditarCampanha({ marca, campanha, aoFechar }: { marca: Marca; campanha: CampanhaMarketing | null; aoFechar: () => void }) {
  const [c, setC] = useState<CampanhaEntrada>(() => campanha
    ? { nome: campanha.nome, canal: campanha.canal, status: campanha.status, objetivo: campanha.objetivo, conteudo: campanha.conteudo, template_nome: campanha.template_nome, investimento: campanha.investimento, inicio: campanha.inicio, fim: campanha.fim, publico_id: campanha.publico_id }
    : { nome: '', canal: 'meta_ads', status: 'rascunho' });
  const publicos = useConsulta(`marketing/publicos:${marca}`, () => marketing.publicos(marca));
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const mudar = (k: keyof CampanhaEntrada, v: unknown) => setC((x) => ({ ...x, [k]: v === '' ? null : v }));
  const salvar = async () => {
    setEnviando(true);
    setErros({});
    try {
      if (campanha) await marketing.alterarCampanha(campanha.id, c);
      else await marketing.criarCampanha({ ...c, marca });
      invalidar('marketing');
      avisar(campanha ? 'Campanha atualizada.' : 'Campanha registrada.', 'ok');
      aoFechar();
    } catch (e) {
      const campos = (e as { campos?: Record<string, string> }).campos;
      if (campos && Object.keys(campos).length) setErros(campos);
      avisarErro(e);
    } finally { setEnviando(false); }
  };
  return (
    <Gaveta aberta aoFechar={aoFechar} titulo={campanha ? campanha.nome : 'Nova campanha'} subtitulo={MARCAS.find((m) => m.valor === marca)?.rotulo}
      rodape={<><Botao onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={enviando} disabled={!c.nome?.trim()} onClick={salvar}>Salvar</Botao></>}>
      <div class="pilha">
        <Campo rotulo="Nome" erro={erros.nome}>{(id) => <input id={id} class="entrada" maxLength={120} value={c.nome ?? ''} onInput={(e) => mudar('nome', e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Canal">{(id) => (
          <select id={id} class="selecao" value={c.canal} disabled={!!campanha} onChange={(e) => mudar('canal', e.currentTarget.value)}>
            {(Object.keys(CANAL) as CanalCampanha[]).map((k) => <option key={k} value={k}>{CANAL[k]}</option>)}
          </select>
        )}</Campo>
        <Campo rotulo="Situação">{(id) => (
          <select id={id} class="selecao" value={c.status} onChange={(e) => mudar('status', e.currentTarget.value)}>
            {(Object.keys(STATUS) as StatusCampanha[]).map((k) => <option key={k} value={k}>{STATUS[k].rotulo}</option>)}
          </select>
        )}</Campo>
        <Campo rotulo="Público" opcional>{(id) => (
          <select id={id} class="selecao" value={c.publico_id ?? ''} onChange={(e) => mudar('publico_id', e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
            <option value="">Sem público salvo</option>{(publicos.dados ?? []).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        )}</Campo>
        <Campo rotulo="Objetivo" opcional>{(id) => <input id={id} class="entrada" maxLength={300} value={c.objetivo ?? ''} onInput={(e) => mudar('objetivo', e.currentTarget.value)} />}</Campo>
        <Campo rotulo="Conteúdo" opcional>{(id) => <textarea id={id} class="area" maxLength={2000} value={c.conteudo ?? ''} onInput={(e) => mudar('conteudo', e.currentTarget.value)} />}</Campo>
        {c.canal === 'whatsapp' && (
          <Campo rotulo="Modelo oficial do WhatsApp" opcional erro={erros.template_nome} ajuda="Nome do modelo aprovado pela Meta; o backend recusa modelo que não esteja na lista oficial.">
            {(id, descr) => <input id={id} class="entrada" aria-describedby={descr} value={c.template_nome ?? ''} onInput={(e) => mudar('template_nome', e.currentTarget.value)} />}
          </Campo>
        )}
        <Campo rotulo="Investimento (R$)" opcional erro={erros.investimento}>{(id) => <input id={id} class="entrada" inputMode="decimal" value={c.investimento ?? ''} onInput={(e) => mudar('investimento', e.currentTarget.value.replace(',', '.'))} />}</Campo>
        <div class="duas-colunas">
          <Campo rotulo="Início" opcional>{(id) => <input id={id} class="entrada" type="date" value={c.inicio ?? ''} onChange={(e) => mudar('inicio', e.currentTarget.value)} />}</Campo>
          <Campo rotulo="Fim" opcional erro={erros.fim}>{(id) => <input id={id} class="entrada" type="date" min={c.inicio ?? undefined} value={c.fim ?? ''} onChange={(e) => mudar('fim', e.currentTarget.value)} />}</Campo>
        </div>
      </div>
    </Gaveta>
  );
}
