// Fechamento semanal (0072, Missão 2 — 17/12/2026): ponto + passagens por pessoa numa semana (segunda a domingo).
// - Dia previsto sem marcação fica PENDENTE (não é falta); marcação incompleta conta como presença.
// - Quem decide cada dia é a gerência (presente, falta, falta justificada, folga, extra, outro com motivo).
// - Valores separados: previsto (regra), calculado (ponto), revisado (decisões + ajuste) e pago (item da conta da semana).
// - Confirmar congela os valores. A diferença vai como desconto/acréscimo no item da pessoa na conta da semana SEGUINTE
//   (passagem é paga adiantada), só quando alguém toca em "Lançar diferença". Nada é descontado sozinho.
// Sem valores (quem não vê o Financeiro), a tela mostra só o ponto e as decisões.
import { useState } from 'preact/hooks';
import { CalendarCheck, Download } from 'lucide-preact';
import { baixarFechamento, equipe } from '../../lib/api/equipe';
import { ErroApi } from '../../lib/api/cliente';
import { invalidar, useConsulta } from '../../lib/consulta';
import { dataCurta, hojeISO, horaDe, moeda, num, paraDecimal, somarDias } from '../../lib/formato';
import type { DecisaoDia, DiaFechamento, FechamentoSemana, PessoaFechamento } from '../../lib/tipos/equipe';
import { Aviso, Botao, Campo, Cartao, Etiqueta, type Tom } from '../../ui/base';
import { avisar, avisarErro, Gaveta, useConfirmacao } from '../../ui/camadas';
import { Dados, Vazio } from '../../ui/estados';
import { minutos, type PermissoesEquipe } from './comum';

const SITUACAO: Record<DiaFechamento['situacao'], { texto: string; tom: Tom }> = {
  presente: { texto: 'Presente', tom: 'ok' },
  incompleta: { texto: 'Marcação incompleta', tom: 'atencao' },
  sem_marcacao: { texto: 'Sem marcação — decidir', tom: 'perigo' },
  folga_escala: { texto: 'Folga na escala', tom: 'apagado' },
  extra: { texto: 'Veio fora da regra — decidir', tom: 'info' },
  futuro: { texto: 'Ainda não aconteceu', tom: 'apagado' },
  nao_previsto: { texto: 'Fora da regra', tom: 'apagado' },
};

/** Opções de decisão do dia; "auto" = segue o que o ponto mostra. */
const OPCOES: { id: string; texto: string; decisao: DecisaoDia | null }[] = [
  { id: 'auto', texto: 'Seguir o ponto', decisao: null },
  { id: 'presente', texto: 'Presente (conta passagem)', decisao: { conta: true, motivo: 'presente' } },
  { id: 'falta', texto: 'Falta (sem passagem)', decisao: { conta: false, motivo: 'falta' } },
  { id: 'falta_justificada', texto: 'Falta justificada (sem passagem)', decisao: { conta: false, motivo: 'falta_justificada' } },
  { id: 'folga', texto: 'Folga (sem passagem)', decisao: { conta: false, motivo: 'folga' } },
  { id: 'extra', texto: 'Dia extra (conta passagem)', decisao: { conta: true, motivo: 'extra' } },
  { id: 'outro_sim', texto: 'Outro motivo — conta passagem', decisao: { conta: true, motivo: 'outro' } },
  { id: 'outro_nao', texto: 'Outro motivo — sem passagem', decisao: { conta: false, motivo: 'outro' } },
];

function idDaDecisao(d: DecisaoDia | null | undefined): string {
  if (!d) return 'auto';
  if (d.motivo === 'outro') return d.conta ? 'outro_sim' : 'outro_nao';
  return d.motivo;
}

/** Segunda-feira da semana de `iso`. */
export function segundaDe(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return somarDias(iso, -((d.getDay() + 6) % 7));
}

function situacaoPessoa(p: PessoaFechamento): { texto: string; tom: Tom } {
  const f = p.fechamento;
  if (f?.lancado_em) return { texto: 'Lançado', tom: 'ok' };
  if (f?.situacao === 'confirmado') return { texto: 'Confirmado', tom: 'ok' };
  if (p.dias_pendentes) return { texto: `${p.dias_pendentes} dia(s) a decidir`, tom: 'atencao' };
  if (f) return { texto: 'Em revisão', tom: 'info' };
  return { texto: 'A revisar', tom: 'neutro' };
}

export function Fechamento({ perm }: { perm: PermissoesEquipe }) {
  const [semana, setSemana] = useState(() => somarDias(segundaDe(hojeISO()), -7));
  const [aberta, setAberta] = useState<string | null>(null);
  const [baixando, setBaixando] = useState(false);
  const chave = `equipe:fechamento?${semana}`;
  const consulta = useConsulta(chave, () => equipe.fechamentoSemana(semana));
  const exportar = async () => {
    setBaixando(true);
    try {
      await baixarFechamento(semana);
    } catch (e) {
      avisarErro(e);
    } finally {
      setBaixando(false);
    }
  };
  const pessoa = consulta.dados?.pessoas.find((p) => p.funcionario_id === aberta);
  return (
    <div class="pilha">
      <Cartao
        titulo="Fechamento semanal"
        descricao="Ponto e passagens de cada pessoa na semana. Dia sem marcação fica pendente: quem decide é você. Nada é descontado sozinho."
        acoes={
          <span class="linha">
            <Botao tamanho="p" onClick={() => setSemana(somarDias(semana, -7))}>Semana anterior</Botao>
            <Botao tamanho="p" onClick={() => setSemana(somarDias(semana, 7))}>Próxima</Botao>
            <Botao tamanho="p" icone={<Download aria-hidden="true" />} onClick={exportar} carregando={baixando}>Planilha</Botao>
          </span>
        }
        justo
      >
        <p class="fraco">Semana de {dataCurta(semana, { semana: true })} a {dataCurta(somarDias(semana, 6), { semana: true, ano: true })}.</p>
        <Dados consulta={consulta}>
          {(d) => <Resumo d={d} perm={perm} aoAbrir={setAberta} />}
        </Dados>
      </Cartao>
      {pessoa && consulta.dados && (
        <Revisao key={`${pessoa.funcionario_id}-${pessoa.fechamento?.versao ?? 0}`} semana={semana} pessoa={pessoa} perm={perm} chave={chave} aoFechar={() => setAberta(null)} />
      )}
    </div>
  );
}

function Resumo({ d, perm, aoAbrir }: { d: FechamentoSemana; perm: PermissoesEquipe; aoAbrir: (id: string) => void }) {
  if (!d.pessoas.length) return <Vazio titulo="Ninguém com ponto nesta semana">Cadastre os dias e horários de cada pessoa para o fechamento aparecer aqui.</Vazio>;
  const r = d.resumo;
  return (
    <div class="pilha">
      <div class="linha" role="list" aria-label="Resumo da semana">
        <Etiqueta tom={r.confirmados === r.com_regra && r.com_regra ? 'ok' : 'neutro'}>{r.confirmados} de {r.com_regra} confirmados</Etiqueta>
        {r.dias_pendentes > 0 && <Etiqueta tom="atencao">{r.dias_pendentes} dia(s) a decidir</Etiqueta>}
        {r.atrasos > 0 && <Etiqueta tom="info">{r.atrasos} atraso(s)</Etiqueta>}
        {r.jornadas_incompletas > 0 && <Etiqueta tom="info">{r.jornadas_incompletas} marcação(ões) incompleta(s)</Etiqueta>}
      </div>
      {d.totais && (
        <dl class="definicoes">
          <dt>Previsto (regras)</dt><dd class="num">{moeda(d.totais.previsto)}</dd>
          <dt>Calculado (ponto)</dt><dd class="num">{moeda(d.totais.calculado)}</dd>
          <dt>Revisado</dt><dd class="num">{moeda(d.totais.revisado)}</dd>
          <dt>Pago na conta da semana</dt><dd class="num">{moeda(d.totais.pago)}</dd>
        </dl>
      )}
      {d.regra_sem_item && d.regra_sem_item.length > 0 && (
        <Aviso tom="atencao">Com regra de passagem mas sem item na conta das passagens: {d.regra_sem_item.join(', ')}. Escolha a pessoa do item em Financeiro → Contas recorrentes → Passagens.</Aviso>
      )}
      {d.contas?.some((c) => !c.despesa_id) && <Aviso tom="info">A conta de passagens desta semana ainda não foi gerada: o “pago” fica vazio.</Aviso>}
      <ul class="lista" aria-label="Pessoas">
        {d.pessoas.map((p) => {
          const s = situacaoPessoa(p);
          return (
            <li key={p.funcionario_id} class="lista__item">
              <span class="pilha pilha--p">
                <span><strong>{p.nome}</strong> <span class="fraco">{p.cargo}</span></span>
                <span class="fraco">
                  {p.ponto.dias_trabalhados} de {p.ponto.dias_previstos} dias · {minutos(p.ponto.trabalhado_min)} de {minutos(p.ponto.previsto_min)}
                  {p.ponto.atrasos > 0 && ` · ${p.ponto.atrasos} atraso(s)`}
                  {p.ponto.jornadas_incompletas > 0 && ` · ${p.ponto.jornadas_incompletas} incompleta(s)`}
                </span>
                {perm.valores && p.passagem && (
                  <span class="fraco num">
                    Passagem: previsto {moeda(p.passagem.previsto)} · revisado {moeda(p.passagem.revisado)}
                    {num(p.passagem.diferenca) ? ` · diferença ${moeda(p.passagem.diferenca)}` : ''}
                    {p.passagem.pago != null ? ` · pago ${moeda(p.passagem.pago)}` : ''}
                  </span>
                )}
                {!p.tem_regra && <span class="fraco">Sem regra de passagem.</span>}
              </span>
              <span class="linha">
                <Etiqueta tom={s.tom}>{s.texto}</Etiqueta>
                <Botao tamanho="p" onClick={() => aoAbrir(p.funcionario_id)}>{perm.gerenciar ? 'Revisar' : 'Ver'}</Botao>
              </span>
            </li>
          );
        })}
      </ul>
      <p class="fraco">{d.aviso}</p>
    </div>
  );
}

function Revisao({ semana, pessoa, perm, chave, aoFechar }: { semana: string; pessoa: PessoaFechamento; perm: PermissoesEquipe; chave: string; aoFechar: () => void }) {
  const f = pessoa.fechamento;
  const confirmado = f?.situacao === 'confirmado';
  const editavel = perm.gerenciar && !confirmado;
  const [decisoes, setDecisoes] = useState<Record<string, DecisaoDia>>(() => ({ ...(f?.decisoes ?? {}) }));
  const [ajuste, setAjuste] = useState(f?.ajuste_valor ? String(f.ajuste_valor).replace('.', ',') : '');
  const [ajusteMotivo, setAjusteMotivo] = useState(f?.ajuste_motivo ?? '');
  const [obs, setObs] = useState(f?.observacao ?? '');
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const { confirmar, elemento } = useConfirmacao();
  const terminou = somarDias(semana, 6) < hojeISO();

  const escolher = (dia: string, id: string) => {
    const op = OPCOES.find((o) => o.id === id)!;
    const novo = { ...decisoes };
    if (op.decisao) novo[dia] = { ...op.decisao, obs: decisoes[dia]?.obs ?? null };
    else delete novo[dia];
    setDecisoes(novo);
  };

  const salvar = async (): Promise<number | null> => {
    const valor = ajuste.trim() ? paraDecimal(ajuste) : null;
    if (ajuste.trim() && valor == null) throw new ErroApi('validacao', 'Ajuste inválido (ex.: -5,00 ou 3,20).');
    const r = await equipe.revisarFechamento(semana, pessoa.funcionario_id, {
      decisoes, ajuste_valor: valor, ajuste_motivo: ajusteMotivo.trim() || null, observacao: obs.trim() || null, versao: f?.versao ?? null,
    });
    return r.versao;
  };

  const executar = async (qual: 'salvar' | 'confirmar') => {
    setEnviando(qual);
    setErro(null);
    try {
      const versao = editavel ? await salvar() : f?.versao ?? null;
      if (qual === 'confirmar') {
        await equipe.confirmarFechamento(semana, pessoa.funcionario_id, versao);
        avisar('Semana confirmada. Os valores ficaram congelados.', 'ok');
      } else {
        avisar('Revisão salva.', 'ok');
      }
      invalidar(chave);
      if (qual === 'confirmar') aoFechar();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar.');
    } finally {
      setEnviando(null);
    }
  };

  const reabrir = () => confirmar({
    titulo: 'Reabrir esta semana?',
    texto: 'Os valores voltam a ser recalculados pelo ponto e pelas decisões.',
    confirmar: 'Reabrir',
    motivo: { rotulo: 'Motivo', minimo: 3 },
    sucesso: 'Semana reaberta.',
    acao: async (motivo) => { await equipe.reabrirFechamento(semana, pessoa.funcionario_id, motivo); invalidar(chave); },
  });
  const lancado = () => { invalidar(chave); invalidar('financeiro'); avisar('Diferença lançada na conta da semana seguinte.', 'ok'); };
  const lancar = () => confirmar({
    titulo: 'Lançar a diferença na próxima conta de passagens?',
    texto: `${moeda(pessoa.passagem?.diferenca)} no item de ${pessoa.nome} da conta da semana seguinte (desconto se negativo, acréscimo se positivo). Fica registrado com o motivo e a semana.`,
    confirmar: 'Lançar',
    acao: async () => {
      try {
        await equipe.lancarFechamento(semana, pessoa.funcionario_id);
        lancado();
      } catch (e) {
        if (!(e instanceof ErroApi && e.codigo === 'ajuste_manual_existente')) throw e;
        // Já há ajuste à mão: pode ser a mesma diferença. Só lança se a pessoa disser que é outra (depois de fechar esta pergunta).
        const texto = e.message;
        setTimeout(() => confirmar({
          titulo: 'Já existe um ajuste feito à mão', texto, confirmar: 'É outra diferença: lançar', perigo: true,
          acao: async () => { await equipe.lancarFechamento(semana, pessoa.funcionario_id, true); lancado(); },
        }), 0);
      }
    },
  });

  const pass = pessoa.passagem;
  const diferenca = num(pass?.diferenca) ?? 0;
  return (
    <Gaveta aberta aoFechar={aoFechar} largura="larga" titulo={pessoa.nome} subtitulo={`Semana de ${dataCurta(semana)} a ${dataCurta(somarDias(semana, 6))}`}>
      <div class="pilha">
        {confirmado && <Aviso tom="ok">Semana confirmada{f?.lancado_em ? ' e diferença lançada' : ''}. Para mudar, reabra.</Aviso>}
        <ul class="lista" aria-label="Dias da semana">
          {pessoa.dias.map((d) => {
            const s = SITUACAO[d.situacao];
            const atual = decisoes[d.data];
            const escolha = idDaDecisao(atual);
            return (
              <li key={d.data} class="lista__item">
                <span class="pilha pilha--p">
                  <span><strong>{dataCurta(d.data, { semana: true })}</strong> <Etiqueta tom={s.tom}>{s.texto}</Etiqueta></span>
                  <span class="fraco">
                    {d.entrada ? `${horaDe(d.entrada)} às ${d.saida ? horaDe(d.saida) : '—'} · ${minutos(d.trabalhado_min)}` : 'Sem entrada'}
                    {d.atraso_min > 0 && ` · atraso ${minutos(d.atraso_min)}`}
                    {d.passagem_prevista ? ' · passagem prevista' : ''}
                    {perm.valores && d.tarifa ? ` · ${moeda(d.tarifa)}` : ''}
                  </span>
                  {atual?.motivo === 'outro' && (
                    <input class="entrada" aria-label={`Motivo de ${dataCurta(d.data)}`} placeholder="Motivo" maxLength={200} disabled={!editavel}
                      value={atual.obs ?? ''} onInput={(e) => setDecisoes({ ...decisoes, [d.data]: { ...atual, obs: e.currentTarget.value } })} />
                  )}
                </span>
                {d.situacao !== 'futuro' && (
                  <span class="linha">
                    <Etiqueta tom={d.conta_final ? 'ok' : 'apagado'}>{d.conta_final ? 'Conta' : 'Não conta'}</Etiqueta>
                    {editavel && (
                      <select class="selecao" aria-label={`Decisão de ${dataCurta(d.data)}`} value={escolha} onChange={(e) => escolher(d.data, e.currentTarget.value)}>
                        {OPCOES.map((o) => <option key={o.id} value={o.id}>{o.id === 'auto' ? `Seguir o ponto (${d.conta_automatico ? 'conta' : 'não conta'})` : o.texto}</option>)}
                      </select>
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ul>

        {perm.valores && pass && (
          <dl class="definicoes">
            <dt>Previsto pela regra</dt><dd class="num">{moeda(pass.previsto)}</dd>
            <dt>Calculado pelo ponto</dt><dd class="num">{moeda(pass.calculado)}</dd>
            <dt>Revisado</dt><dd class="num">{moeda(pass.revisado)}</dd>
            <dt>Pago (item na conta da semana)</dt><dd class="num">{pass.pago != null ? moeda(pass.pago) : '—'}</dd>
            <dt>Diferença a lançar</dt><dd class="num">{moeda(pass.diferenca)}</dd>
          </dl>
        )}
        {perm.valores && pass?.divergencias.map((x) => <Aviso key={x.tipo} tom="atencao">{x.texto}</Aviso>)}

        {perm.valores && (
          <div class="form-grade">
            <Campo rotulo="Ajuste manual (R$)" opcional ajuda="Negativo desconta, positivo acrescenta">
              {(id, descr) => <input id={id} class="entrada num" inputMode="decimal" aria-describedby={descr} disabled={!editavel} value={ajuste} onInput={(e) => setAjuste(e.currentTarget.value)} />}
            </Campo>
            <Campo rotulo="Motivo do ajuste" opcional>
              {(id) => <input id={id} class="entrada" maxLength={200} disabled={!editavel} value={ajusteMotivo} onInput={(e) => setAjusteMotivo(e.currentTarget.value)} />}
            </Campo>
          </div>
        )}
        <Campo rotulo="Observação" opcional>
          {(id) => <textarea id={id} class="entrada" rows={2} maxLength={500} disabled={!editavel} value={obs} onInput={(e) => setObs(e.currentTarget.value)} />}
        </Campo>
        {erro && <Aviso tom="perigo">{erro}</Aviso>}

        {perm.gerenciar && (
          <div class="linha">
            {editavel && <Botao onClick={() => executar('salvar')} carregando={enviando === 'salvar'} disabled={!!enviando}>Salvar revisão</Botao>}
            {editavel && (
              <Botao variante="primario" icone={<CalendarCheck aria-hidden="true" />} onClick={() => executar('confirmar')} carregando={enviando === 'confirmar'} disabled={!!enviando || !terminou}>
                Salvar e confirmar
              </Botao>
            )}
            {confirmado && !f?.lancado_em && <Botao onClick={reabrir}>Reabrir</Botao>}
            {confirmado && !f?.lancado_em && perm.valores && diferenca !== 0 && <Botao variante="primario" onClick={lancar}>Lançar diferença</Botao>}
          </div>
        )}
        {editavel && !terminou && <p class="fraco">A semana ainda não terminou: dá para revisar, mas confirmar só depois de domingo.</p>}
      </div>
      {elemento}
    </Gaveta>
  );
}
