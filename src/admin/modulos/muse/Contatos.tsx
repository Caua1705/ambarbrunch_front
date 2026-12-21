// Sócios, responsáveis e prestadores (0085): quem responde por cada assunto e NÃO é da equipe. Cadastro separado dos
// funcionários, sem login nem permissão no painel. "Pode receber mensagens" só permite que o Muse PROPONHA: cada mensagem
// continua dependendo da aprovação do dono.
import { useState } from 'preact/hooks';
import { Plus } from 'lucide-preact';
import {
  acompanhamento, type Contato, type ContatoEntrada, type EmpresaContato, type GrupoWhatsapp, type PapelContato, type Setor,
} from '../../lib/api/muse';
import { invalidar, useConsulta } from '../../lib/consulta';
import { Botao, Campo, Etiqueta } from '../../ui/base';
import { avisar, avisarErro, useConfirmacao } from '../../ui/camadas';
import { Dados, Vazio } from '../../ui/estados';

const EMPRESAS: Record<EmpresaContato, string> = { ambar: 'Âmbar', roll: 'Roll', ambarxroll: 'ÂmbarxRoll', outra: 'Outra' };
const PAPEIS: Record<PapelContato, string> = { socio: 'Sócio', responsavel: 'Responsável', prestador: 'Prestador' };
const GRUPOS: Record<GrupoWhatsapp, string> = { financeiro: 'Financeiro', operacoes: 'Operações', adm: 'ADM' };
const NOVO: ContatoEntrada = {
  nome: '', telefone: null, empresa: 'ambar', papel: 'socio', areas: [], responsabilidade: '', grupos: [], recebe_julia: false, usuario_id: null,
};

function Marcas<T extends string>({ rotulo, opcoes, valor, aoMudar }: { rotulo: string; opcoes: Record<T, string>; valor: T[]; aoMudar: (v: T[]) => void }) {
  return (
    <fieldset style="border:0;padding:0;margin:0">
      <legend class="pequeno">{rotulo}</legend>
      <div class="linha" style="gap:12px;flex-wrap:wrap">
        {(Object.entries(opcoes) as [T, string][]).map(([v, r]) => (
          <label key={v} style="display:flex;gap:6px;align-items:center;min-height:32px">
            <input type="checkbox" checked={valor.includes(v)}
              onChange={(e) => aoMudar(e.currentTarget.checked ? [...valor, v] : valor.filter((x) => x !== v))} /> {r}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function Contatos({ setores }: { setores: Record<Setor, string> }) {
  const lista = useConsulta('muse:contatos', () => acompanhamento.contatos());
  const [edicao, setEdicao] = useState<{ original: Contato | null; dados: ContatoEntrada } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const { confirmar, elemento } = useConfirmacao();
  const mudar = (parte: Partial<ContatoEntrada>) => setEdicao((e) => e && { ...e, dados: { ...e.dados, ...parte } });

  async function salvar() {
    if (!edicao) return;
    setSalvando(true);
    try {
      const { original, dados } = edicao;
      const corpo = { ...dados, nome: dados.nome.trim(), telefone: dados.telefone?.trim() || null };
      if (original) await acompanhamento.alterarContato(original.id, { ...corpo, versao: original.versao });
      else await acompanhamento.criarContato(corpo);
      invalidar('muse:contatos');
      avisar('Cadastro salvo.', 'ok');
      setEdicao(null);
    } catch (e) {
      avisarErro(e);
    } finally {
      setSalvando(false);
    }
  }

  const editar = ({ id: _id, usuario: _u, versao: _v, ...dados }: Contato, original: Contato) => setEdicao({ original, dados });

  return (
    <section class="pilha" aria-label="Sócios e responsáveis fora da equipe">
      <div class="linha" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
        <strong>Sócios e responsáveis fora da equipe</strong>
        {!edicao && <Botao tamanho="p" icone={<Plus aria-hidden="true" />} onClick={() => setEdicao({ original: null, dados: NOVO })}>Cadastrar pessoa</Botao>}
      </div>
      <p class="fraco pequeno">O cadastro não cria acesso ao painel. Mensagem da Júlia só sai com a sua aprovação, uma a uma.</p>
      {edicao ? (
        <form class="pilha" onSubmit={(e) => { e.preventDefault(); void salvar(); }}>
          <Campo rotulo="Nome">{(id) => <input id={id} class="entrada" required minLength={2} maxLength={120} value={edicao.dados.nome} onInput={(e) => mudar({ nome: e.currentTarget.value })} />}</Campo>
          <Campo rotulo="Telefone (WhatsApp)" opcional>{(id) => <input id={id} class="entrada" inputMode="tel" autoComplete="off" maxLength={40} value={edicao.dados.telefone ?? ''} onInput={(e) => mudar({ telefone: e.currentTarget.value })} />}</Campo>
          <div class="linha" style="gap:8px;flex-wrap:wrap">
            <Campo rotulo="Papel">{(id) => (
              <select id={id} class="entrada" value={edicao.dados.papel} onChange={(e) => mudar({ papel: e.currentTarget.value as PapelContato })}>
                {Object.entries(PAPEIS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
              </select>
            )}</Campo>
            <Campo rotulo="Empresa">{(id) => (
              <select id={id} class="entrada" value={edicao.dados.empresa} onChange={(e) => mudar({ empresa: e.currentTarget.value as EmpresaContato })}>
                {Object.entries(EMPRESAS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
              </select>
            )}</Campo>
          </div>
          <Marcas rotulo="Áreas" opcoes={setores} valor={edicao.dados.areas} aoMudar={(areas) => mudar({ areas })} />
          <Campo rotulo="Responsável por" opcional ajuda="Ex.: contas e bancos, obras, contrato do aluguel.">{(id) => <input id={id} class="entrada" maxLength={500} value={edicao.dados.responsabilidade} onInput={(e) => mudar({ responsabilidade: e.currentTarget.value })} />}</Campo>
          <Marcas rotulo="Participa dos grupos" opcoes={GRUPOS} valor={edicao.dados.grupos} aoMudar={(grupos) => mudar({ grupos })} />
          <label style="display:flex;gap:6px;align-items:center;min-height:40px">
            <input type="checkbox" checked={edicao.dados.recebe_julia} onChange={(e) => mudar({ recebe_julia: e.currentTarget.checked })} /> Pode receber mensagens da Júlia
          </label>
          <div class="linha" style="gap:8px">
            <Botao type="submit" variante="primario" carregando={salvando}>Salvar</Botao>
            <Botao onClick={() => setEdicao(null)} disabled={salvando}>Cancelar</Botao>
          </div>
        </form>
      ) : (
        <Dados consulta={lista}>
          {(d) => d.contatos.length ? (
            <ul class="lista" aria-label="Sócios e responsáveis cadastrados">
              {d.contatos.map((c) => (
                <li key={c.id} class="lista__item">
                  <div class="pilha pilha--p" style="flex:1">
                    <span><strong>{c.nome}</strong> <Etiqueta>{PAPEIS[c.papel]}</Etiqueta>{c.recebe_julia && <> <Etiqueta tom="ok">Recebe mensagens</Etiqueta></>}</span>
                    <span class="fraco pequeno">
                      {[EMPRESAS[c.empresa], c.areas.map((a) => setores[a]).join(', '), c.responsabilidade, c.telefone ? '' : 'sem telefone'].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                  <Botao tamanho="p" onClick={() => editar(c, c)}>Editar</Botao>
                  <Botao tamanho="p" onClick={() => confirmar({
                    titulo: `Remover ${c.nome}?`, texto: 'A pessoa sai da lista e deixa de receber mensagens. O histórico das mensagens continua.', confirmar: 'Remover', perigo: true,
                    sucesso: 'Removido.', acao: async () => { await acompanhamento.cancelarContato(c.id); invalidar('muse:contatos'); },
                  })}>Remover</Botao>
                </li>
              ))}
            </ul>
          ) : <Vazio titulo="Ninguém cadastrado">Cadastre os sócios e quem responde por cada área.</Vazio>}
        </Dados>
      )}
      {elemento}
    </section>
  );
}
