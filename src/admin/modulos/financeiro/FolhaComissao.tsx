// Comissão na folha (0099): decidir o vendedor do item em dúvida, conferir a prévia, somar à folha em aberto e desfazer.
// Só o Proprietário com permissão de lançar. Nada aqui paga. Quem calcula e recusa é o backend.
import { useState } from 'preact/hooks';
import { Check } from 'lucide-preact';
import { invalidar, useConsulta } from '../../lib/consulta';
import { financeiroEquipe, type Comissoes, type FiltroComissoes } from '../../lib/api/financeiroEquipe';
import { dataCurta, mesAno, moeda, plural } from '../../lib/formato';
import { Aviso, Botao, Campo, Cartao, Etiqueta } from '../../ui/base';
import { Dialogo, useConfirmacao } from '../../ui/camadas';
import { Dados, Esqueleto } from '../../ui/estados';
import { avisar, avisarFalha, usePermissao } from './comum';

/** Itens que a Eyemobile não diz de quem são. A escolha fica guardada e vale na conta; dá para desfazer. */
export function ItensEmDuvida({ c, filtro }: { c: Comissoes; filtro: FiltroComissoes }) {
  const lancar = usePermissao('financeiro.lancar');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const decididas = c.decididas ?? [];
  if (!c.a_confirmar.length && !decididas.length) return null;
  const decidir = async (chave: string, vendedor: string | null) => {
    setOcupado(chave);
    try {
      await financeiroEquipe.definirVendedor(filtro, chave, vendedor);
      invalidar('financeiro');
      avisar(vendedor ? `Item contado para ${vendedor}.` : 'Escolha desfeita.', 'ok');
    } catch (e) { avisarFalha(e); } finally { setOcupado(null); }
  };
  return (
    <Cartao titulo="Para confirmar" descricao="Duas pessoas lançaram o mesmo produto na mesma conta e um foi retirado: a Eyemobile não diz qual.">
      <ul class="lista">
        {c.a_confirmar.map((d, i) => (
          <li key={d.chave ?? i} class="lista__item" style={{ flexWrap: 'wrap' }}>
            <span class="lista__texto">{dataCurta(d.fechada_em)}, comanda {d.comanda ?? 'sem número'}: {d.produto} ({moeda(d.valor)}) pode ser de {d.pode_ser_de.join(' ou ')}.</span>
            {lancar && d.chave && <span class="lista__fim">{d.pode_ser_de.map((n) => (
              <Botao key={n} tamanho="p" disabled={ocupado !== null} aria-label={`${d.produto} da comanda ${d.comanda ?? 'sem número'} é de ${n}`} onClick={() => void decidir(d.chave!, n)}>{n}</Botao>
            ))}</span>}
          </li>
        ))}
        {decididas.map((d) => (
          <li key={d.chave} class="lista__item" style={{ flexWrap: 'wrap' }}>
            <span class="lista__texto">{dataCurta(d.fechada_em)}, comanda {d.comanda ?? 'sem número'}: {d.produto} ({moeda(d.valor)}) contado para {d.decidido_para}.</span>
            {lancar && <span class="lista__fim"><Botao tamanho="p" variante="fantasma" disabled={ocupado !== null} onClick={() => void decidir(d.chave!, null)}>Desfazer</Botao></span>}
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

export function LevarParaFolha({ filtro, aoFechar }: { filtro: FiltroComissoes; aoFechar: () => void }) {
  const [mes, setMes] = useState(filtro.de.slice(0, 7));
  const [fora, setFora] = useState<string[]>([]);
  const [aceito, setAceito] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const consulta = useConsulta(mes ? `financeiro/comissoes-previa?${mes}&${JSON.stringify(filtro)}` : null, () => financeiroEquipe.previaFolha(filtro, `${mes}-01`));
  const p = consulta.dados;
  const vao = (p?.pessoas ?? []).filter((x) => !x.impede && !fora.includes(x.funcionario_id));
  const duvidas = new Set(vao.flatMap((x) => x.a_confirmar.map((d) => d.chave))).size;
  const total = vao.reduce((s, x) => s + Math.round(Number(x.comissao) * 100), 0) / 100;
  const pode = !!p && !p.bloqueios.length && vao.length > 0 && (!duvidas || aceito);
  const enviar = async () => {
    if (ocupado) return;
    setOcupado(true);
    try {
      await financeiroEquipe.lancarNaFolha(filtro, `${mes}-01`, Object.fromEntries(vao.map((x) => [x.funcionario_id, x.comissao])), aceito);
      invalidar('financeiro');
      avisar('Comissão somada à folha. Nada foi pago.', 'ok');
      aoFechar();
    } catch (e) { avisarFalha(e); consulta.recarregar(); } finally { setOcupado(false); }
  };
  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Levar a comissão para a folha"
      acoes={<><Botao onClick={aoFechar} disabled={ocupado}>Cancelar</Botao><Botao variante="primario" icone={<Check aria-hidden="true" />} carregando={ocupado} disabled={!pode} onClick={() => void enviar()}>Somar à folha</Botao></>}>
      <div class="pilha">
        <Campo rotulo="Folha que recebe">{(id) => <input id={id} type="month" class="entrada" value={mes} onChange={(e) => { setMes(e.currentTarget.value); setFora([]); setAceito(false); }} />}</Campo>
        <p class="fraco">Vendas de {dataCurta(filtro.de)} a {dataCurta(filtro.ate)}, {filtro.percentual.replace('.', ',')}%, {filtro.consumo_interno === 'incluir' ? 'com' : 'sem'} o consumo interno. Nada é pago aqui.</p>
        <Dados consulta={consulta} recurso="A prévia" esqueleto={<Esqueleto linhas={4} />}>
          {(x) => (
            <>
              {x.bloqueios.map((b) => <Aviso key={b} tom="atencao">{b}</Aviso>)}
              <ul class="lista">{x.pessoas.map((q) => (
                <li key={q.funcionario_id} class="lista__item">
                  <label class="lista__texto">
                    <input type="checkbox" disabled={!!q.impede} checked={!q.impede && !fora.includes(q.funcionario_id)}
                      onChange={(e) => { const entra = e.currentTarget.checked; setFora((l) => (entra ? l.filter((i) => i !== q.funcionario_id) : [...l, q.funcionario_id])); }} />{' '}{q.nome}
                    {q.impede && <span class="sub">{q.impede}</span>}
                  </label>
                  <span class="num">{moeda(q.comissao)}</span>
                </li>
              ))}</ul>
              {duvidas > 0 && (
                <Aviso tom="atencao">
                  <label><input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.currentTarget.checked)} /> {plural(duvidas, 'item segue', 'itens seguem')} sem vendedor certo. Usar a conta como está.</label>
                </Aviso>
              )}
              <p><strong>Total na folha de {mesAno(`${mes}-01`).toLowerCase()}: {moeda(total)}</strong></p>
            </>
          )}
        </Dados>
      </div>
    </Dialogo>
  );
}

/** O que já foi para a folha por aqui (comissão e salário proporcional), com o desfazer. Some quando não há nada. */
export function LancadosNaFolha() {
  const lancar = usePermissao('financeiro.lancar');
  const consulta = useConsulta('financeiro/folha-lancamentos', () => financeiroEquipe.lancamentosDaFolha());
  const { confirmar, elemento } = useConfirmacao();
  if (!consulta.dados?.length) return consulta.erro ? <Aviso tom="atencao">Não foi possível ler o que já foi para a folha.</Aviso> : null;
  return (
    <Cartao titulo="Já na folha">
      <ul class="lista">{consulta.dados.map((x) => (
        <li key={x.id} class="lista__item" style={{ flexWrap: 'wrap' }}>
          <span class="lista__texto">{x.nome}: {x.descricao}
            {x.status === 'revertido' && <span class="sub fraco">Desfeito: {x.revertido_motivo}</span>}
            {x.aviso && <span class="sub"><Etiqueta tom="atencao">Conferir</Etiqueta> {x.aviso}</span>}
          </span>
          <span class="lista__fim"><span class="num">{x.tipo === 'comissao' ? '+' : '−'} {moeda(x.valor)}</span>
            {lancar && x.status === 'ativo' && <Botao tamanho="p" variante="fantasma" aria-label={`Desfazer ${x.descricao} de ${x.nome}`} onClick={() => confirmar({
              titulo: `Tirar ${moeda(x.valor)} de ${x.nome} da folha?`, texto: 'O valor sai da folha e o período fica livre para lançar de novo.', confirmar: 'Desfazer', perigo: true,
              motivo: { rotulo: 'Motivo', minimo: 5 }, acao: async (m) => { await financeiroEquipe.reverterDaFolha(x.id, m); invalidar('financeiro'); }, sucesso: 'Lançamento desfeito.',
            })}>Desfazer</Botao>}
          </span>
        </li>
      ))}</ul>
      {elemento}
    </Cartao>
  );
}
