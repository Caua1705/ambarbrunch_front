// Detalhamento opcional de qualquer despesa (0034): itens com base, acréscimos (comissão, bônus, extra) e descontos.
// Total do item = base + acréscimos − descontos; total = soma dos itens. Contas em CENTAVOS inteiros (sem erro de ponto
// flutuante). O backend confere de novo (soma = valor) e o banco também, no fim da transação.
import { Plus, Trash2, Minus } from 'lucide-preact';
import { paraDecimal, moeda } from '../../lib/formato';
import { Botao } from '../../ui/base';
import type { ItemDetalhe } from '../../lib/tipos/financeiro';
import { useCategorias, OpcoesCategoria, nomeCategoria } from './comum';

export interface AjusteForm { descricao: string; valor: string }
/** `id`: item que já existe (0050: volta ao backend para ser atualizado no lugar); `pago`: centavos já pagos a esta
 *  pessoa — não sai do detalhamento nem fica com total abaixo disso. */
export interface ItemForm { id?: string; pago?: number; descricao: string; base: string; observacao: string; acrescimos: AjusteForm[]; descontos: AjusteForm[];
  /** 0066/19/12: funcionário do item (id do cadastro). undefined = o formulário não mexe (o backend mantém); '' = nenhum. */
  pessoa?: string;
  /** 0056 (só conta semanal): desconto fixo na semana do último domingo do mês (folga). undefined = não mexe. */
  folga?: string;
  /** 0083 (19/12): categoria financeira DESTE item (código do cadastro, nunca texto livre). '' = a mesma da despesa;
   *  undefined = o formulário não mexe (backend antigo). Ex.: mercado R$ 250 = Insumos 170 + Alimentação 45 + Embalagens 35. */
  categoria?: string }
export type ModoTotal = 'automatico' | 'informado';

const brl = (v: string | number) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** "1.000,50" → 100050 centavos (null = vazio/inválido). */
export const centavos = (v: string): number | null => {
  const d = paraDecimal(v);
  return d === null || d === undefined ? null : Math.round(Number(d) * 100);
};
export const deCentavos = (c: number) => (c / 100).toFixed(2);

export function totalItem(i: ItemForm): number {
  const soma = (l: AjusteForm[]) => l.reduce((s, a) => s + (centavos(a.valor) ?? 0), 0);
  return (centavos(i.base) ?? 0) + soma(i.acrescimos) - soma(i.descontos);
}
export const totalItens = (itens: ItemForm[]) => itens.reduce((s, i) => s + totalItem(i), 0);

/** Itens vindos do backend → formulário. */
export function paraForm(itens: ItemDetalhe[] | undefined | null): ItemForm[] {
  return (itens ?? []).map((i) => ({
    id: i.id, pago: i.pago ? Math.round(Number(i.pago) * 100) : 0,
    descricao: i.descricao, base: brl(i.valor_base), observacao: i.observacao ?? '',
    acrescimos: (i.acrescimos ?? []).map((a) => ({ descricao: a.descricao, valor: brl(a.valor) })),
    descontos: (i.descontos ?? []).map((a) => ({ descricao: a.descricao, valor: brl(a.valor) })),
    ...(i.desconto_ultimo_domingo !== undefined ? { folga: i.desconto_ultimo_domingo ? brl(i.desconto_ultimo_domingo) : '' } : {}),
    // Backend antigo (sem o campo): undefined — o painel não manda e o vínculo fica como está.
    ...(i.funcionario_id !== undefined ? { pessoa: i.funcionario_id ?? '' } : {}),
    ...(i.categoria_codigo !== undefined ? { categoria: i.categoria_codigo ?? '' } : {}),
  }));
}

/** Formulário → corpo da API (só itens com descrição). Erro em texto quando algo está inválido. */
export function paraApi(itens: ItemForm[]): { itens: ItemDetalhe[]; erro: string | null } {
  const saida: ItemDetalhe[] = [];
  for (const [n, i] of itens.entries()) {
    if (!i.descricao.trim()) return { itens: [], erro: `Item ${n + 1}: informe a descrição.` };
    const base = centavos(i.base);
    if (base === null || base < 0) return { itens: [], erro: `${i.descricao}: valor base inválido.` };
    // 06/12: acréscimo e desconto sempre com o motivo (falta, comissão, adiantamento…), como o backend exige.
    if ([...i.acrescimos, ...i.descontos].some((a) => !a.descricao.trim())) return { itens: [], erro: `${i.descricao}: informe o motivo de cada acréscimo e desconto.` };
    const aj = (l: AjusteForm[]) => l.map((a) => ({ descricao: a.descricao.trim(), valor: deCentavos(centavos(a.valor) ?? 0) }));
    const acrescimos = aj(i.acrescimos);
    const descontos = aj(i.descontos);
    if ([...acrescimos, ...descontos].some((a) => Number(a.valor) <= 0)) return { itens: [], erro: `${i.descricao}: acréscimo e desconto maiores que zero.` };
    if (totalItem(i) < 0) return { itens: [], erro: `${i.descricao}: total negativo.` };
    if (i.pago && totalItem(i) < i.pago) return { itens: [], erro: `${i.descricao}: o total fica abaixo do que já foi pago para esta pessoa (${moeda(deCentavos(i.pago))}). Estorne o pagamento antes.` };
    let folga: { desconto_ultimo_domingo?: string | null } = {};
    if (i.folga !== undefined) {
      const f = i.folga.trim() ? centavos(i.folga) : 0;
      if (f === null || f < 0 || f > base) return { itens: [], erro: `${i.descricao}: a folga do último domingo vai de zero até o valor base.` };
      folga = { desconto_ultimo_domingo: f ? deCentavos(f) : null };
    }
    const pessoa = i.pessoa !== undefined ? { funcionario_id: i.pessoa || null } : {};
    const categoria = i.categoria !== undefined ? { categoria_codigo: i.categoria || null } : {};
    saida.push({ ...(i.id ? { id: i.id } : {}), descricao: i.descricao.trim(), valor_base: deCentavos(base), observacao: i.observacao.trim() || null, acrescimos, descontos, ...folga, ...pessoa, ...categoria });
  }
  return { itens: saida, erro: null };
}

/** 0083: total por categoria (item sem categoria = a da despesa), em centavos, maior primeiro. Soma exata = total. */
export function divisaoPorCategoria(itens: ItemForm[], principal: string): [string, number][] {
  const m = new Map<string, number>();
  for (const i of itens) {
    const c = i.categoria || principal;
    if (!c) continue;
    m.set(c, (m.get(c) ?? 0) + totalItem(i));
  }
  return [...m].filter(([, v]) => v !== 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Pessoa que pode ser escolhida num item (cadastro de Funcionários). */
export interface PessoaItem { id: string; nome: string; ativo: boolean }

/** Editor dos itens. `semAjustes`: só a base (itens-base de conta recorrente). `comFolga` (0056, conta semanal): o
 *  desconto fixo da semana com o último domingo do mês (ex.: folga da Sônia, − R$ 9,60). `pessoas` (19/12): folha,
 *  passagens e outras despesas de pessoal escolhem o funcionário de CADA item aqui mesmo (id do cadastro, nunca o nome
 *  escrito); sem a lista (sem permissão ou outra categoria), o campo não aparece e o vínculo fica como está. */
export function EditorItens({ itens, aoMudar, semAjustes = false, comFolga = false, pessoas, principal }: { itens: ItemForm[]; aoMudar: (i: ItemForm[]) => void; semAjustes?: boolean; comFolga?: boolean; pessoas?: PessoaItem[] | null;
  /** 0083: categoria da despesa — com ela, cada item escolhe a sua (ou fica na da despesa) e aparece a divisão. */
  principal?: string }) {
  const mudar = (n: number, parte: Partial<ItemForm>) => aoMudar(itens.map((i, k) => (k === n ? { ...i, ...parte } : i)));
  const cats = useCategorias();
  const comCategoria = principal !== undefined && !!cats.dados;
  const nome = (c: string) => nomeCategoria(cats.dados, c);
  const divisao = comCategoria ? divisaoPorCategoria(itens, principal) : [];
  const ajuste = (n: number, tipo: 'acrescimos' | 'descontos', k: number, parte: Partial<AjusteForm> | null) => {
    const lista = itens[n][tipo];
    mudar(n, { [tipo]: parte === null ? lista.filter((_, j) => j !== k) : lista.map((a, j) => (j === k ? { ...a, ...parte } : a)) });
  };
  return (
    <div class="pilha pilha--p fin-itens">
      {itens.map((i, n) => (
        <div key={n} class="fin-item">
          <div class="fin-item__linha">
            <input class="entrada" aria-label={`Descrição do item ${n + 1}`} placeholder="Descrição ou nome" maxLength={200} value={i.descricao} onInput={(e) => mudar(n, { descricao: e.currentTarget.value })} />
            <input class="entrada num fin-item__valor" aria-label={`Valor base de ${i.descricao || `item ${n + 1}`}`} inputMode="decimal" placeholder="0,00" value={i.base} onInput={(e) => mudar(n, { base: e.currentTarget.value })} />
            <Botao tamanho="p" variante="fantasma" so_icone aria-label={i.pago ? `${i.descricao} já recebeu: não sai do detalhamento` : `Remover ${i.descricao || `item ${n + 1}`}`} title={i.pago ? 'Já recebeu: não sai do detalhamento' : undefined} disabled={!!i.pago} icone={<Trash2 aria-hidden="true" />} onClick={() => aoMudar(itens.filter((_, k) => k !== n))} />
          </div>
          {!!i.pago && <span class="fraco fin-item__pago">Já recebeu {moeda(deCentavos(i.pago))}</span>}
          {pessoas && (
            <div class="fin-item__linha">
              <select class="selecao" aria-label={`Funcionário de ${i.descricao || `item ${n + 1}`}`} value={i.pessoa ?? ''} onChange={(e) => mudar(n, { pessoa: e.currentTarget.value })}>
                <option value="">Sem funcionário ligado</option>
                {pessoas.filter((p) => p.ativo || p.id === i.pessoa).map((p) => <option key={p.id} value={p.id}>{p.nome}{p.ativo ? '' : ' (inativo)'}</option>)}
                {i.pessoa && !pessoas.some((p) => p.id === i.pessoa) && <option value={i.pessoa}>Funcionário fora da lista</option>}
              </select>
            </div>
          )}
          {comCategoria && (
            <div class="fin-item__linha">
              <select class="selecao" aria-label={`Categoria de ${i.descricao || `item ${n + 1}`}`} value={i.categoria ?? ''} onChange={(e) => mudar(n, { categoria: e.currentTarget.value })}>
                <option value="">{principal ? `Mesma da despesa (${nome(principal)})` : 'Mesma da despesa'}</option>
                <OpcoesCategoria cats={cats.dados!} atual={i.categoria ? { codigo: i.categoria, nome: nome(i.categoria) } : null} />
              </select>
            </div>
          )}
          {comFolga && (
            <div class="fin-item__linha fin-item__ajuste">
              <span class="fraco" aria-hidden="true">−</span>
              <span class="fraco" style={{ flex: '1 1 auto' }}>Folga no último domingo do mês</span>
              <input class="entrada num fin-item__valor" aria-label={`Folga no último domingo do mês de ${i.descricao || `item ${n + 1}`}`} inputMode="decimal" placeholder="0,00" value={i.folga ?? ''} onInput={(e) => mudar(n, { folga: e.currentTarget.value })} />
              <span style={{ width: '32px' }} aria-hidden="true" />
            </div>
          )}
          {!semAjustes && (['acrescimos', 'descontos'] as const).map((tipo) => i[tipo].map((a, k) => (
            <div key={`${tipo}${k}`} class="fin-item__linha fin-item__ajuste">
              <span class="fraco" aria-hidden="true">{tipo === 'acrescimos' ? '+' : '−'}</span>
              <input class="entrada" aria-label={tipo === 'acrescimos' ? `Motivo do acréscimo de ${i.descricao || `item ${n + 1}`}` : `Motivo do desconto de ${i.descricao || `item ${n + 1}`}`} placeholder={tipo === 'acrescimos' ? 'Motivo: comissão, bônus, hora extra…' : 'Motivo: falta, adiantamento…'} maxLength={120} value={a.descricao} onInput={(e) => ajuste(n, tipo, k, { descricao: e.currentTarget.value })} />
              <input class="entrada num fin-item__valor" aria-label={tipo === 'acrescimos' ? `Valor do acréscimo de ${i.descricao || `item ${n + 1}`}` : `Valor do desconto de ${i.descricao || `item ${n + 1}`}`} inputMode="decimal" placeholder="0,00" value={a.valor} onInput={(e) => ajuste(n, tipo, k, { valor: e.currentTarget.value })} />
              <Botao tamanho="p" variante="fantasma" so_icone aria-label="Remover" icone={<Trash2 aria-hidden="true" />} onClick={() => ajuste(n, tipo, k, null)} />
            </div>
          )))}
          <div class="fin-item__linha fin-item__rodape">
            {!semAjustes && (
              <span class="linha" style={{ gap: '4px' }}>
                <Botao tamanho="p" variante="fantasma" icone={<Plus aria-hidden="true" />} onClick={() => mudar(n, { acrescimos: [...i.acrescimos, { descricao: '', valor: '' }] })}>Acréscimo</Botao>
                <Botao tamanho="p" variante="fantasma" icone={<Minus aria-hidden="true" />} onClick={() => mudar(n, { descontos: [...i.descontos, { descricao: '', valor: '' }] })}>Desconto</Botao>
              </span>
            )}
            <span class="num forte">{moeda(deCentavos(totalItem(i)))}</span>
          </div>
        </div>
      ))}
      <Botao tamanho="p" icone={<Plus aria-hidden="true" />} onClick={() => aoMudar([...itens, { descricao: '', base: '', observacao: '', acrescimos: [], descontos: [], ...(pessoas ? { pessoa: '' } : {}), ...(comCategoria ? { categoria: '' } : {}) }])}>Adicionar item</Botao>
      {divisao.length > 1 && (
        <div class="fin-divisao" role="status" aria-label="Divisão por categoria">
          <strong>Divisão por categoria</strong>
          <ul class="pilha pilha--p" style={{ margin: 0, paddingLeft: '1.1em' }}>
            {divisao.map(([c, v]) => <li key={c}><span>{nome(c)}</span> <span class="num">{moeda(deCentavos(v))}</span></li>)}
          </ul>
          <small class="fraco">Uma despesa só, um pagamento: os relatórios somam cada parte na sua categoria.</small>
        </div>
      )}
    </div>
  );
}

/** Caixa "Adicionar detalhamento" (recolhida por padrão) com o modo do total e a diferença. */
export function Detalhamento({ ativo, aoAtivar, itens, aoMudar, modo, aoMudarModo, valorInformado, pessoas, principal }: {
  ativo: boolean; aoAtivar: (v: boolean) => void; itens: ItemForm[]; aoMudar: (i: ItemForm[]) => void;
  modo: ModoTotal; aoMudarModo: (m: ModoTotal) => void; valorInformado: string; pessoas?: PessoaItem[] | null; principal?: string;
}) {
  const total = totalItens(itens);
  const informado = centavos(valorInformado);
  const diferenca = modo === 'informado' && informado !== null ? informado - total : 0;
  return (
    <div class="pilha pilha--p">
      <label class="linha" style={{ gap: '8px' }}>
        <input type="checkbox" checked={ativo} onChange={(e) => aoAtivar(e.currentTarget.checked)} /> Adicionar detalhamento
      </label>
      {ativo && (
        <>
          <EditorItens itens={itens} aoMudar={aoMudar} pessoas={pessoas} principal={principal} />
          <div class="linha linha--entre" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <label class="linha" style={{ gap: '6px' }}>
              <select class="selecao selecao--auto" aria-label="Como fica o total" value={modo} onChange={(e) => aoMudarModo(e.currentTarget.value as ModoTotal)}>
                <option value="automatico">Total automático (soma dos itens)</option>
                <option value="informado">Total informado (conferir)</option>
              </select>
            </label>
            <span>Soma dos itens (distribuído): <strong class="num">{moeda(deCentavos(total))}</strong>{modo === 'informado' && informado !== null && <> · Não distribuído: <strong class="num">{moeda(deCentavos(informado - total))}</strong></>}</span>
          </div>
          {diferenca !== 0 && <span class="campo__erro" role="alert">O valor informado difere da soma dos itens em {moeda(deCentavos(diferenca))}. Corrija antes de salvar.</span>}
        </>
      )}
    </div>
  );
}

/** Erro que impede salvar (null = ok). */
export function erroDetalhamento(ativo: boolean, itens: ItemForm[], modo: ModoTotal, valorInformado: string): string | null {
  if (!ativo || itens.length === 0) return null;
  const { erro } = paraApi(itens);
  if (erro) return erro;
  if (totalItens(itens) <= 0) return 'O total do detalhamento precisa ser maior que zero.';
  const informado = centavos(valorInformado);
  if (modo === 'informado' && informado !== totalItens(itens)) return 'O valor informado não bate com a soma dos itens.';
  return null;
}
