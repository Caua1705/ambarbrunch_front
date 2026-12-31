// Planejamento (0093, 25/12/2026): o que vai sair e entrar nos próximos dias e o dinheiro da gaveta.
// Previsão = contas em aberto e fixas que vão nascer + estimativa de compras × cenários de venda. O saldo é só o que a
// pessoa digitar (não fica guardado): o sistema não lê o banco. Caixa físico é separado do banco e não cria despesa.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { useConsulta, invalidar } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { moeda, dataCurta, hojeISO, paraDecimal, plural, somarDias } from '../../lib/formato';
import { Aviso, Botao, Campo, Cartao, Etiqueta, Segmentado } from '../../ui/base';
import { Dialogo, useConfirmacao } from '../../ui/camadas';
import { EntradaMoeda } from '../../ui/entradas';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import type { CaixaFisico, CartaoDivergente, CentralPagamentos, ConferenciaCartoes, PrevisaoCaixa } from '../../lib/tipos/financeiro';
import { avisar, avisarFalha, usePermissao } from './comum';

type Vista = 'previsao' | 'caixa' | 'cartoes';
const CENARIO = { conservador: 'Conservador', provavel: 'Provável', otimista: 'Otimista' } as const;
const QUANDO = { vencida: 'Vencida', hoje: 'Hoje', proxima: '' } as const;

export function Planejamento() {
  const [vista, setVista] = useState<Vista>('previsao');
  return (
    <>
      <div class="barra-ferramentas">
        <Segmentado<Vista> rotulo="Parte do planejamento" valor={vista} aoMudar={setVista}
          opcoes={[{ valor: 'previsao', rotulo: 'Próximos dias' }, { valor: 'caixa', rotulo: 'Caixa físico' }, { valor: 'cartoes', rotulo: 'Cartões' }]} />
      </div>
      {vista === 'previsao' ? <Previsao /> : vista === 'caixa' ? <Caixa /> : <Cartoes />}
    </>
  );
}

function Previsao() {
  const [dias, setDias] = useState<'7' | '15' | '30' | '60'>('7');
  const [texto, setTexto] = useState('');
  const saldo = paraDecimal(texto);
  const previsao = useConsulta(`financeiro/previsao?${dias}&${saldo ?? ''}`, () => financeiro.previsao(Number(dias), saldo));
  const central = useConsulta(`financeiro/central-pagamentos?${dias}`, () => financeiro.centralPagamentos(Number(dias)));
  return (
    <>
      <div class="barra-ferramentas">
        <Segmentado<'7' | '15' | '30' | '60'> rotulo="Quantos dias" valor={dias} aoMudar={setDias}
          opcoes={[{ valor: '7', rotulo: '7 dias' }, { valor: '15', rotulo: '15 dias' }, { valor: '30', rotulo: '30 dias' }, { valor: '60', rotulo: '60 dias' }]} />
        <Campo rotulo="Saldo de hoje" opcional ajuda="Só para esta conta. Não fica guardado.">
          {(id, descr) => <EntradaMoeda id={id} descr={descr} valor={texto} aoMudar={setTexto} />}
        </Campo>
      </div>
      <Dados consulta={previsao} recurso="A previsão" esqueleto={<Cartao><Esqueleto linhas={5} /></Cartao>}>
        {(p: PrevisaoCaixa) => (
          <Cartao titulo={`De ${dataCurta(p.de)} a ${dataCurta(p.ate)}`}>
            <div class="tabela-rolagem">
              <table class="tabela" aria-label="Previsão de caixa">
                <thead><tr><th></th>{p.resultado ? Object.values(CENARIO).map((c) => <th key={c} class="num">{c}</th>) : <th class="num">Valor</th>}</tr></thead>
                <tbody>
                  <Linha p={p} rotulo="Vendas (cenário)" valor={(c) => (p.resultado && c ? moeda(p.resultado[c].vendas) : 'Sem histórico')} />
                  <Linha p={p} rotulo="A receber" valor={() => moeda(p.a_receber.total)} />
                  <Linha p={p} rotulo="Contas a pagar" valor={() => `− ${moeda(p.contas_a_pagar.total)}`} />
                  {Number(p.contas_provaveis?.total ?? 0) > 0 && <Linha p={p} rotulo="Contas prováveis (ninguém cadastrou)" valor={() => `− ${moeda(p.contas_provaveis!.total)}`} />}
                  <Linha p={p} rotulo="Compras do dia a dia (estimativa)" valor={() => `− ${moeda(p.compras_estimadas.total)}`} />
                  {p.resultado && <Linha p={p} forte rotulo="Sobra ou falta" valor={(c) => moeda(p.resultado![c!].sobra_ou_falta)} />}
                  {p.resultado && p.saldo_informado !== null && <Linha p={p} forte rotulo="Saldo no fim" valor={(c) => moeda(p.resultado![c!].saldo_no_fim)} />}
                </tbody>
              </table>
            </div>
            {(p.contas_provaveis?.itens.length ?? 0) > 0 && (
              <details class="pilha pilha--p"><summary>De onde vêm as contas prováveis</summary>
                <ul class="fin-lista-simples">{p.contas_provaveis!.itens.map((x, i) => <li key={i}>{x.descricao}: {moeda(x.valor)}, por volta de {dataCurta(x.vencimento)} ({x.base})</li>)}</ul>
              </details>
            )}
            {(p.conferir?.length ?? 0) > 0 && <Aviso tom="atencao"><ul class="fin-lista-simples">{p.conferir!.map((x) => <li key={x}>{x}</li>)}</ul></Aviso>}
            <ul class="fin-lista-simples fraco">{p.limites.map((l) => <li key={l}>{l}</li>)}</ul>
          </Cartao>
        )}
      </Dados>
      <Dados consulta={central} recurso="As contas a pagar" esqueleto={<Cartao><Esqueleto linhas={4} /></Cartao>}>
        {(c: CentralPagamentos) => (
          <Cartao titulo="O que pagar" descricao={`Necessário: ${moeda(c.totais.necessario)}${Number(c.totais.vencida) ? ` · vencido: ${moeda(c.totais.vencida)}` : ''}`}>
            {c.contas.length === 0 ? <Vazio compacto titulo="Nada a pagar neste período" /> : (
              <div class="tabela-rolagem">
                <table class="tabela" aria-label="O que pagar">
                  <thead><tr><th>Conta</th><th>Vencimento</th><th>Falta saber</th><th class="num">Falta pagar</th></tr></thead>
                  <tbody>
                    {c.contas.map((x) => (
                      <tr key={`${x.despesa_id}-${x.vencimento}`}>
                        <td>{x.descricao}<span class="sub fraco">{[x.favorecido, x.forma_habitual, x.parcela && `parcela ${x.parcela}`, x.situacao === 'parcial' && `já pago ${moeda(x.pago)}`].filter(Boolean).join(' · ')}</span>
                          {x.pessoas.map((p) => <span key={p.nome} class="sub fraco">{p.nome}: {moeda(p.total)}{p.motivos.length > 0 && ` (${p.motivos.join('; ')})`}</span>)}
                        </td>
                        <td>{dataCurta(x.vencimento)} {x.quando !== 'proxima' && <Etiqueta tom={x.quando === 'vencida' ? 'perigo' : 'atencao'}>{QUANDO[x.quando]}</Etiqueta>}</td>
                        <td>{x.faltando.length ? x.faltando.join('; ') : <span class="fraco">Nada</span>}</td>
                        <td class="num forte">{moeda(x.saldo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Cartao>
        )}
      </Dados>
    </>
  );
}

type Cenario = keyof typeof CENARIO;
function Linha({ p, rotulo, valor, forte }: { p: PrevisaoCaixa; rotulo: string; valor: (c: Cenario | null) => string; forte?: boolean }) {
  const colunas: (Cenario | null)[] = p.resultado ? (Object.keys(CENARIO) as Cenario[]) : [null];
  return <tr><td>{forte ? <strong>{rotulo}</strong> : rotulo}</td>{colunas.map((c) => <td key={c ?? 'v'} class={forte ? 'num forte' : 'num'}>{valor(c)}</td>)}</tr>;
}

const MOVIMENTOS = [
  { valor: 'suprimento', rotulo: 'Colocar dinheiro (suprimento)' }, { valor: 'sangria', rotulo: 'Retirar dinheiro (sangria ou retirada do dono)' },
  { valor: 'deposito', rotulo: 'Depósito no banco' }, { valor: 'devolucao', rotulo: 'Devolução a cliente' }, { valor: 'fora_do_caixa', rotulo: 'Pagamento em dinheiro que não saiu da gaveta' },
] as const;

function Caixa() {
  const caixa = useConsulta('financeiro/caixa-fisico', () => financeiro.caixaFisico());
  const podeLancar = usePermissao('financeiro.lancar');
  const [form, setForm] = useState<'contagem' | 'movimento' | null>(null);
  const { confirmar, elemento } = useConfirmacao();
  const desfazer = (tipo: 'contagem' | 'movimento', id: string, nome: string) => confirmar({
    titulo: `Cancelar ${nome}?`, texto: 'O registro fica no histórico como cancelado e o saldo é refeito.', confirmar: 'Cancelar registro', perigo: true, motivo: { rotulo: 'Motivo', minimo: 3, maximo: 200 },
    acao: async (motivo) => { await financeiro.cancelarCaixa(tipo, id, motivo); invalidar('financeiro/caixa-fisico'); }, sucesso: 'Registro cancelado.',
  });
  return (
    <>
      {podeLancar && (
        <div class="barra-ferramentas"><div class="barra-ferramentas__acoes">
          <Botao tamanho="p" onClick={() => setForm('movimento')}>Registrar movimento</Botao>
          <Botao tamanho="p" variante="primario" onClick={() => setForm('contagem')}>Contar o dinheiro</Botao>
        </div></div>
      )}
      <Dados consulta={caixa} recurso="O caixa físico" esqueleto={<Cartao><Esqueleto linhas={4} /></Cartao>}>
        {(c: CaixaFisico) => (
          <>
            <Cartao titulo="Deveria haver na gaveta">
              {c.saldo_esperado === null ? <Vazio compacto titulo="Falta a primeira contagem">Conte o dinheiro da gaveta para começar.</Vazio> : (
                <p class="fin-saldo"><strong class="num">{moeda(c.saldo_esperado)}</strong></p>
              )}
              <p class="fraco">{c.aviso}</p>
              {c.desde_a_contagem.length > 0 && (
                <table class="tabela tabela--compacta" aria-label="Movimento desde a última contagem"><tbody>
                  {c.desde_a_contagem.map((x, i) => (
                    <tr key={x.id ?? i}><td>{dataCurta(x.dia)}</td><td>{x.descricao}{x.fora_do_caixa && <span class="sub fraco">não saiu da gaveta ({x.fora_do_caixa})</span>}</td>
                      <td class="num">{x.sinal === 0 ? moeda(x.valor) : `${x.sinal < 0 ? '−' : '+'} ${moeda(x.valor)}`}</td>
                      {podeLancar && <td>{x.origem === 'movimento' && x.id && <Botao tamanho="p" variante="fantasma" aria-label={`Cancelar ${x.descricao}`} onClick={() => desfazer('movimento', x.id!, `“${x.descricao}”`)}>Cancelar</Botao>}</td>}</tr>
                  ))}
                </tbody></table>
              )}
              {(c.conferir?.length ?? 0) > 0 && <Aviso tom="atencao"><ul class="fin-lista-simples">{c.conferir!.map((x) => <li key={x.movimento_id}>{x.texto}</li>)}</ul></Aviso>}
              {c.lancadas_depois_da_contagem.length > 0 && (
                <Aviso tom="atencao">{plural(c.lancadas_depois_da_contagem.length, 'despesa em dinheiro foi lançada', 'despesas em dinheiro foram lançadas')} depois da contagem do dia: pode explicar uma diferença.</Aviso>
              )}
            </Cartao>
            {c.divergencias.length > 0 && (
              <Aviso tom="atencao">
                <ul class="fin-lista-simples">{c.divergencias.map((d) => (
                  <li key={`${d.tipo}-${d.dia}-${d.momento ?? ''}`}>{dataCurta(d.dia)}: {d.tipo === 'sem_fechamento' ? 'dia sem contagem de fechamento' : `diferença de ${moeda(d.diferenca ?? '0')} na contagem (${d.momento})`}</li>
                ))}</ul>
              </Aviso>
            )}
            {c.turnos.length > 0 && (
              <Cartao titulo="Vendas por turno" descricao="Somado pelas vendas. Abertura e fechamento do turno só existem na Eyemobile.">
                <div class="tabela-rolagem"><table class="tabela" aria-label="Vendas por turno">
                  <thead><tr><th>Dia</th><th class="num">Vendas</th><th class="num">Dinheiro</th><th class="num">Cartão</th><th class="num">Outros</th></tr></thead>
                  <tbody>{c.turnos.map((t) => (
                    <tr key={t.turno}><td>{dataCurta(t.dia)}</td><td class="num">{t.vendas}</td><td class="num forte">{moeda(t.dinheiro)}</td><td class="num">{moeda(t.cartao)}</td><td class="num">{moeda(t.outros)}</td></tr>
                  ))}</tbody>
                </table></div>
              </Cartao>
            )}
            {c.contagens.length > 0 && (
              <Cartao titulo="Contagens">
                <div class="tabela-rolagem"><table class="tabela" aria-label="Contagens do caixa">
                  <thead><tr><th>Dia</th><th>Quem contou</th><th class="num">Esperado</th><th class="num">Contado</th><th class="num">Diferença</th>{podeLancar && <th><span class="sr">Ações</span></th>}</tr></thead>
                  <tbody>{c.contagens.map((x) => (
                    <tr key={x.id}><td>{dataCurta(x.dia)} ({x.momento})</td><td>{x.responsavel}{x.observacao && <span class="sub fraco">{x.observacao}</span>}{x.cedulas && <span class="sub fraco">{Object.entries(x.cedulas).filter(([, n]) => n > 0).map(([v, n]) => `${n} × ${moeda(v)}`).join(', ')}</span>}</td>
                      <td class="num">{moeda(x.valor_esperado)}</td><td class="num">{moeda(x.valor_contado)}</td><td class="num forte">{moeda(x.diferenca)}</td>
                      {podeLancar && <td><Botao tamanho="p" variante="fantasma" aria-label={`Cancelar contagem de ${dataCurta(x.dia)} (${x.momento})`} onClick={() => desfazer('contagem', x.id, `a contagem de ${dataCurta(x.dia)}`)}>Cancelar</Botao></td>}</tr>
                  ))}</tbody>
                </table></div>
              </Cartao>
            )}
          </>
        )}
      </Dados>
      {form && <Formulario tipo={form} comCedulas={caixa.dados?.conferir !== undefined} aoFechar={() => setForm(null)} />}
      {elemento}
      {caixa.dados?.conferir !== undefined && <HistoricoDoCaixa />}
    </>
  );
}

// Cédulas e moedas em circulação (o backend recusa outras). Em centavos.
const CEDULAS = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 25, 10, 5];

function Formulario({ tipo, comCedulas, aoFechar }: { tipo: 'contagem' | 'movimento'; /** Backend com a 0097. */ comCedulas: boolean; aoFechar: () => void }) {
  const [cedulas, setCedulas] = useState<Record<number, string>>({});
  const [dia, setDia] = useState(hojeISO());
  const [valor, setValor] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [texto, setTexto] = useState('');
  const [momento, setMomento] = useState<'abertura' | 'fechamento'>('fechamento');
  const [mov, setMov] = useState<(typeof MOVIMENTOS)[number]['valor']>('sangria');
  const [salvando, setSalvando] = useState(false);
  const [chave] = useState(() => `painel-${crypto.randomUUID()}`);
  const contagem = tipo === 'contagem';
  const contadas = CEDULAS.flatMap((c) => (/^\d+$/.test(cedulas[c] ?? '') ? [[c, Number(cedulas[c])] as const] : []));
  const porCedula = contagem && contadas.length > 0;
  const v = porCedula ? (contadas.reduce((s, [c, n]) => s + c * n, 0) / 100).toFixed(2) : paraDecimal(valor);
  const valido = v !== null && (contagem || Number(v) > 0) && responsavel.trim().length >= 2 && (contagem || texto.trim().length >= 3);
  const salvar = async () => {
    if (!valido || v === null) return;
    setSalvando(true);
    try {
      if (contagem) {
        const r = await financeiro.contarCaixa({ dia, momento, valor_contado: v, responsavel, observacao: texto.trim() || null, ...(porCedula ? { cedulas: Object.fromEntries(contadas.map(([c, n]) => [(c / 100).toFixed(2), n])) } : {}) });
        avisar(r.diferenca === null || Number(r.diferenca) === 0 ? 'Contagem registrada.' : `Contagem registrada. Diferença: ${moeda(r.diferenca)}.`, 'ok');
      } else {
        const r = await financeiro.moverCaixa({ dia, tipo: mov, valor: v, descricao: texto, responsavel, chave });
        avisar(r.aviso ?? 'Movimento registrado.', 'ok');
      }
      invalidar('financeiro/caixa-fisico');
      aoFechar();
    } catch (e) { avisarFalha(e); } finally { setSalvando(false); }
  };
  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={contagem ? 'Contar o dinheiro' : 'Registrar movimento'}
      acoes={<><Botao onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={salvando} disabled={!valido} onClick={() => void salvar()}>Registrar</Botao></>}>
      <div class="pilha">
        <Campo rotulo="Dia">{(id) => <input id={id} type="date" class="entrada" value={dia} max={hojeISO()} onChange={(e) => setDia(e.currentTarget.value)} />}</Campo>
        {contagem ? (
          <Campo rotulo="Quando contou">{(id) => (
            <select id={id} class="selecao" value={momento} onChange={(e) => setMomento(e.currentTarget.value as typeof momento)}>
              <option value="abertura">Antes de abrir</option><option value="fechamento">Depois de fechar</option>
            </select>)}</Campo>
        ) : (
          <Campo rotulo="O que aconteceu">{(id) => (
            <select id={id} class="selecao" value={mov} onChange={(e) => setMov(e.currentTarget.value as typeof mov)}>
              {MOVIMENTOS.map((m) => <option key={m.valor} value={m.valor}>{m.rotulo}</option>)}
            </select>)}</Campo>
        )}
        {contagem && comCedulas && (
          <details class="pilha pilha--p"><summary>Contar por cédula e moeda</summary>
            <div class="grade-campos">{CEDULAS.map((c) => (
              <Campo key={c} rotulo={moeda((c / 100).toFixed(2))}>{(id) => <input id={id} class="entrada num" inputMode="numeric" maxLength={5} value={cedulas[c] ?? ''} onInput={(e) => { const t = e.currentTarget.value.replace(/\D/g, ''); setCedulas((x) => ({ ...x, [c]: t })); }} />}</Campo>
            ))}</div>
          </details>
        )}
        {porCedula ? <p>Total contado: <strong class="num">{moeda(v)}</strong></p>
          : <Campo rotulo={contagem ? 'Total contado' : 'Valor'}>{(id, descr) => <EntradaMoeda id={id} descr={descr} valor={valor} aoMudar={setValor} />}</Campo>}
        <Campo rotulo={contagem ? 'Quem contou' : 'Quem mexeu no dinheiro'}>{(id) => <input id={id} class="entrada" maxLength={80} value={responsavel} onInput={(e) => setResponsavel(e.currentTarget.value)} />}</Campo>
        <Campo rotulo={contagem ? 'Observação' : 'Motivo'} opcional={contagem}>{(id) => <input id={id} class="entrada" maxLength={200} value={texto} onInput={(e) => setTexto(e.currentTarget.value)} />}</Campo>
        {!contagem && <p class="fraco">Compra paga em dinheiro é despesa: registre em Movimentações, não aqui.</p>}
      </div>
    </Dialogo>
  );
}

// 0096: o arquivo da adquirente contra as vendas. Só confere: não cria receita, despesa nem pagamento.
const DIVERGENCIA = {
  cobrada_sem_venda: 'Cobrada na máquina, sem venda', valor_diferente: 'Valor diferente da venda',
  devolvida_com_venda_valida: 'Devolvida ao cliente, venda continua valendo', devolucao_parcial: 'Devolvida em parte ao cliente', venda_sem_cobranca: 'Venda que não está no arquivo',
} as const;

function Cartoes() {
  const consulta = useConsulta('financeiro/cartoes', () => financeiro.cartoes());
  const podeLancar = usePermissao('financeiro.lancar');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const enviar = async () => {
    if (!arquivo) return;
    setEnviando(true);
    try {
      const r = await financeiro.enviarCartoes(arquivo);
      avisar(r.ja_existia ? 'Este arquivo já tinha sido enviado.' : 'Arquivo conferido.', 'ok');
      setArquivo(null);
      invalidar('financeiro/cartoes');
    } catch (e) { avisarFalha(e); } finally { setEnviando(false); }
  };
  return (
    <>
      {podeLancar && (
        <Cartao titulo="Enviar arquivo" descricao="Stone: arquivo de conciliação (XML). Mercado Pago: Dinheiro em conta e Liberações (CSV).">
          <div class="pilha">
            <Campo rotulo="Arquivo">{(id) => <input id={id} class="entrada" type="file" accept=".xml,.gz,.csv,text/csv,text/xml" onChange={(e) => setArquivo(e.currentTarget.files?.[0] ?? null)} />}</Campo>
            <div><Botao variante="primario" carregando={enviando} disabled={!arquivo} onClick={() => void enviar()}>Enviar e conferir</Botao></div>
          </div>
        </Cartao>
      )}
      <Dados consulta={consulta} recurso="A conferência dos cartões" esqueleto={<Cartao><Esqueleto linhas={4} /></Cartao>}>
        {(c: ConferenciaCartoes) => (
          <>
            <Adquirente nome="Stone" x={c.stone} periodo={`De ${dataCurta(c.de)} a ${dataCurta(c.ate)}`}>
              {c.stone.dias_sem_arquivo.length > 0 && c.stone.situacao !== 'sem_arquivo' && <Aviso tom="atencao">{plural(c.stone.dias_sem_arquivo.length, 'dia ainda sem arquivo', 'dias ainda sem arquivo')}.</Aviso>}
              {(Object.keys(DIVERGENCIA) as (keyof typeof DIVERGENCIA)[]).map((k) => (c.stone.divergencias[k]?.length ?? 0) > 0 && <Divergentes key={k} titulo={DIVERGENCIA[k]} linhas={c.stone.divergencias[k]!} />)}
            </Adquirente>
            <Adquirente nome="Mercado Pago" x={c.mercado_pago} periodo={`De ${dataCurta(c.de)} a ${dataCurta(c.ate)}`}>
              {c.mercado_pago.sem_pedido_correspondente.length > 0 && <p class="fraco">{plural(c.mercado_pago.sem_pedido_correspondente.length, 'cobrança sem pedido correspondente', 'cobranças sem pedido correspondente')}.</p>}
            </Adquirente>
            <p class="fraco">{c.regra}</p>
          </>
        )}
      </Dados>
    </>
  );
}

function Adquirente({ nome, x, periodo, children }: { nome: string; x: ConferenciaCartoes['stone'] | ConferenciaCartoes['mercado_pago']; periodo: string; children?: ComponentChildren }) {
  const aReceber = x.a_receber_a_vista.reduce((s, d) => s + Number(d.valor), 0);
  if (x.situacao === 'sem_arquivo') return <Cartao titulo={nome}><Vazio compacto titulo="Nenhum arquivo neste período" /></Cartao>;
  return (
    <Cartao titulo={nome} descricao={periodo}>
      <table class="tabela tabela--compacta" aria-label={`Resumo ${nome}`}><tbody>
        <tr><td>Cobrado ({plural(x.cobrancas, 'cobrança', 'cobranças')})</td><td class="num">{moeda(x.bruto)}</td></tr>
        <tr><td>Taxa{x.taxa_percentual !== null && ` (${x.taxa_percentual.replace('.', ',')}%)`}</td><td class="num">− {moeda(x.taxa)}</td></tr>
        <tr><td>A receber (vendas à vista)</td><td class="num">{moeda(String(aReceber.toFixed(2)))}</td></tr>
      </tbody></table>
      {x.avisos.map((a) => <Aviso key={a} tom="atencao">{a}</Aviso>)}
      {children}
    </Cartao>
  );
}

function Divergentes({ titulo, linhas }: { titulo: string; linhas: CartaoDivergente[] }) {
  return (
    <div class="tabela-rolagem"><table class="tabela" aria-label={titulo}>
      <caption>{titulo}</caption>
      <thead><tr><th>Dia</th><th>Comanda</th><th>NSU</th><th class="num">Na máquina</th><th class="num">Na venda</th></tr></thead>
      <tbody>{linhas.map((l) => (
        <tr key={l.nsu}><td>{dataCurta(l.dia)}</td><td>{l.comanda ?? 'sem comanda'}</td><td>{l.nsu}</td><td class="num">{l.bruto ? moeda(l.bruto) : 'não consta'}</td><td class="num">{l.na_venda ? moeda(l.na_venda) : l.devolvido ? `devolvido ${moeda(l.devolvido)}` : 'não consta'}</td></tr>
      ))}</tbody>
    </table></div>
  );
}

/** Tudo o que foi registrado na gaveta, inclusive o cancelado. Só carrega quando a pessoa abre. */
function HistoricoDoCaixa() {
  const [aberto, setAberto] = useState(false);
  const [de, setDe] = useState(somarDias(hojeISO(), -29));
  const [ate, setAte] = useState(hojeISO());
  const valido = !!de && !!ate && de <= ate;
  const h = useConsulta(aberto && valido ? `financeiro/caixa-fisico/historico?${de}&${ate}` : null, () => financeiro.historicoCaixa(de, ate));
  const linhas = h.dados ? [
    ...h.dados.contagens.map((x) => ({ id: x.id, dia: x.dia, texto: `Contagem (${x.momento}) por ${x.responsavel}`, extra: x.diferenca !== null && Number(x.diferenca) !== 0 ? `diferença de ${moeda(x.diferenca)}` : '', valor: x.valor_contado, cancelado: x.cancelada_em && `Cancelada${x.cancelada_por_nome ? ` por ${x.cancelada_por_nome}` : ''}: ${x.cancelada_motivo ?? 'sem motivo'}` })),
    ...h.dados.movimentos.map((x) => ({ id: x.id, dia: x.dia, texto: `${x.tipo_nome}: ${x.descricao}`, extra: x.registrado_por_nome ? `por ${x.registrado_por_nome}` : '', valor: x.valor, cancelado: x.cancelado_em && `Cancelado${x.cancelado_por_nome ? ` por ${x.cancelado_por_nome}` : ''}: ${x.cancelado_motivo ?? 'sem motivo'}` })),
  ].sort((a, b) => b.dia.localeCompare(a.dia)) : [];
  return (
    <Cartao titulo="Histórico do caixa" acoes={<Botao tamanho="p" onClick={() => setAberto((x) => !x)}>{aberto ? 'Esconder' : 'Ver histórico'}</Botao>}>
      {aberto && (
        <>
          <div class="barra-ferramentas">
            <Campo rotulo="De">{(id) => <input id={id} type="date" class="entrada" value={de} onChange={(e) => setDe(e.currentTarget.value)} />}</Campo>
            <Campo rotulo="Até">{(id) => <input id={id} type="date" class="entrada" value={ate} onChange={(e) => setAte(e.currentTarget.value)} />}</Campo>
          </div>
          {!valido ? <Aviso tom="atencao">Confira o período: a data inicial é depois da final ou falta uma data.</Aviso> : <Dados consulta={h} recurso="O histórico do caixa" esqueleto={<Esqueleto linhas={4} />}>
            {() => (linhas.length === 0 ? <Vazio compacto titulo="Nada registrado no período" /> : (
              <ul class="lista">{linhas.map((x) => (
                <li key={x.id} class="lista__item"><span>{dataCurta(x.dia)} · {x.texto}{x.extra && <span class="sub fraco">{x.extra}</span>}{x.cancelado && <span class="sub">{x.cancelado}</span>}</span><span class="num">{moeda(x.valor)}</span></li>
              ))}</ul>
            ))}
          </Dados>}
        </>
      )}
    </Cartao>
  );
}
