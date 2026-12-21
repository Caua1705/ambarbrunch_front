// Campos da reposição (0087) no cadastro do insumo: jeito de repor, validade, segurança, embalagem, fornecedor e entrega.
// Todos opcionais: o que ficar em branco vira pendência na tela Reposição, nunca um número inventado. As quantidades
// seguem a unidade escolhida no formulário e vão ao backend na unidade-base.
import { useState } from 'preact/hooks';
import { Campo } from '../../ui/base';
import { financeiro } from '../../lib/api/financeiro';
import { ErroApi } from '../../lib/api/cliente';
import type { InsumoCadastro, InsumoDetalhe, PerfilReposicao } from '../../lib/tipos/estoque';
import { EscolherFornecedor, type FornecedorEscolhido } from '../financeiro/Fornecedores';
import { numeroEm, paraBase } from './comum';

export const PERFIL: Record<PerfilReposicao, string> = {
  fresco: 'Fresco (pães e croissants)',
  frequente: 'Compra frequente (frutas, leite)',
  refrigerado: 'Refrigerado (carnes, queijos)',
  antecipado: 'Alerta antecipado (café em grãos)',
  minimo: 'Estoque mínimo (bebidas, mercearia)',
  periodico: 'Controle periódico (limpeza)',
};
const DIAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

export const temReposicao = (i: object) => 'perfil_reposicao' in i;

export interface FormReposicao {
  perfil: PerfilReposicao | '';
  seguranca: string;
  validade: string;
  dias: number[];
  frequencia: string;
  fornecedor: FornecedorEscolhido | null;
  embalagem: string;
  conteudo: string;
  minima: string;
}

const texto = (v: string | null | undefined, fator: 1 | 1000) => (v == null ? '' : numeroEm(v, fator).replace(/\./g, ''));

export function reposicaoInicial(i: InsumoDetalhe, fator: 1 | 1000): FormReposicao {
  return {
    perfil: i.perfil_reposicao ?? '',
    seguranca: texto(i.estoque_seguranca, fator),
    validade: i.validade_dias == null ? '' : String(i.validade_dias),
    dias: i.dias_entrega ?? [],
    frequencia: i.frequencia_entrega_dias == null ? '' : String(i.frequencia_entrega_dias),
    fornecedor: i.fornecedor_id ? { id: i.fornecedor_id, nome: i.fornecedor ?? 'Fornecedor' } : null,
    embalagem: i.unidade_compra ?? '',
    conteudo: texto(i.fator_compra, fator),
    minima: texto(i.compra_minima, fator),
  };
}

type AlteracaoReposicao = Pick<InsumoCadastro, 'estoque_seguranca' | 'perfil_reposicao' | 'validade_dias' | 'dias_entrega' | 'frequencia_entrega_dias' | 'fornecedor_id' | 'unidade_compra' | 'fator_compra' | 'compra_minima'>;

/** Formulário → PATCH (null limpa). Erro de digitação sai como ErroApi 'validacao'; fornecedor novo é cadastrado antes. */
export async function reposicaoParaApi(f: FormReposicao, fator: 1 | 1000): Promise<AlteracaoReposicao> {
  const q = (v: string, nome: string) => {
    if (!v.trim()) return null;
    const n = paraBase(v, fator);
    if (n === null || !(Number(n) > 0)) throw new ErroApi('validacao', `${nome}: quantidade inválida.`);
    return n;
  };
  const dias = (v: string, nome: string, maximo: number) => {
    if (!v.trim()) return null;
    const n = Number(v);
    if (!(Number.isInteger(n) && n >= 1 && n <= maximo)) throw new ErroApi('validacao', `${nome}: de 1 a ${maximo} dias.`);
    return n;
  };
  if (!!f.embalagem.trim() !== !!f.conteudo.trim()) throw new ErroApi('validacao', 'Embalagem de compra: informe o nome (ex.: caixa) e quanto vem nela.');
  const saida = {
    perfil_reposicao: f.perfil || null,
    estoque_seguranca: q(f.seguranca, 'Estoque de segurança'),
    validade_dias: dias(f.validade, 'Validade', 1825),
    dias_entrega: f.dias.length ? [...f.dias].sort() : null,
    frequencia_entrega_dias: dias(f.frequencia, 'Intervalo entre entregas', 180),
    unidade_compra: f.embalagem.trim() || null,
    fator_compra: q(f.conteudo, 'Conteúdo da embalagem'),
    compra_minima: q(f.minima, 'Compra mínima'),
  };
  const fornecedor_id = !f.fornecedor ? null : 'id' in f.fornecedor ? f.fornecedor.id : (await financeiro.criarFornecedor({ nome: f.fornecedor.novo })).id;
  return { ...saida, fornecedor_id };
}

export function CamposReposicao({ i, f, setF, rotuloU }: { i: InsumoDetalhe; f: FormReposicao; setF: (f: FormReposicao) => void; rotuloU: string }) {
  const [aberto] = useState(() => !!(i.perfil_reposicao || i.fornecedor_id || i.validade_dias || i.dias_entrega?.length || i.unidade_compra));
  const campo = (chave: 'seguranca' | 'validade' | 'frequencia' | 'conteudo' | 'minima', rotulo: string, ajuda?: string) => (
    <Campo rotulo={rotulo} opcional ajuda={ajuda}>{(id, d) => <input id={id} class="entrada num" inputMode="decimal" aria-describedby={d} value={f[chave]} onInput={(e) => setF({ ...f, [chave]: e.currentTarget.value })} />}</Campo>
  );
  return (
    <details class="inteiro" open={aberto}>
      <summary>Fornecedor, entrega e reposição</summary>
      <div class="grade-campos" style={{ marginTop: '12px' }}>
        <Campo rotulo="Jeito de repor">
          {(id) => (
            <select id={id} class="selecao" value={f.perfil} onChange={(e) => setF({ ...f, perfil: e.currentTarget.value as PerfilReposicao | '' })}>
              <option value="">{`Automático${i.perfil_sugerido ? `: ${PERFIL[i.perfil_sugerido]}` : ''}`}</option>
              {(Object.keys(PERFIL) as PerfilReposicao[]).map((p) => <option key={p} value={p}>{PERFIL[p]}</option>)}
            </select>
          )}
        </Campo>
        <Campo rotulo="Fornecedor" opcional>{(id, d) => <EscolherFornecedor id={id} descr={d} valor={f.fornecedor} aoEscolher={(v) => setF({ ...f, fornecedor: v })} />}</Campo>
        <fieldset class="inteiro reposicao-entrega">
          <legend>Dias em que o fornecedor entrega</legend>
          <div class="reposicao-dias">
            {DIAS.map((d, n) => (
              <label key={d} class="marcar"><input type="checkbox" checked={f.dias.includes(n + 1)} onChange={(e) => setF({ ...f, dias: e.currentTarget.checked ? [...f.dias, n + 1] : f.dias.filter((x) => x !== n + 1) })} /> {d}</label>
            ))}
          </div>
        </fieldset>
        {campo('frequencia', 'Intervalo entre entregas (dias)', 'Quando não há dia fixo.')}
        {campo('validade', 'Validade (dias)', 'Depois de chegar. Limita quanto comprar.')}
        {campo('seguranca', `Estoque de segurança (${rotuloU})`, 'Folga para atraso. Em branco, o sistema calcula.')}
        {campo('minima', `Compra mínima (${rotuloU})`)}
        <Campo rotulo="Embalagem de compra" opcional ajuda="Ex.: caixa, fardo, saco.">{(id, d) => <input id={id} class="entrada" maxLength={40} aria-describedby={d} value={f.embalagem} onInput={(e) => setF({ ...f, embalagem: e.currentTarget.value })} />}</Campo>
        {campo('conteudo', `Quanto vem na embalagem (${rotuloU})`)}
      </div>
    </details>
  );
}
