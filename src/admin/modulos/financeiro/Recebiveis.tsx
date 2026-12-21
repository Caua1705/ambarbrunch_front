// Stone e recebíveis (0029), em Configurações → Contas bancárias → Cartão e Pix: quatro números do backend
// (GET /conciliacao/repasses → resumo): vendido, líquido ESTIMADO pela taxa contratada, recebido e confirmado, diferença a
// conferir (o que ainda está no prazo não conta). Estimativa sempre marcada; sem taxa cadastrada, nada é estimado.
import { useEffect, useState } from 'preact/hooks';
import { Landmark } from 'lucide-preact';
import { useConsulta } from '../../lib/consulta';
import { financeiro } from '../../lib/api/financeiro';
import { moeda, hojeISO, fimMes, num, mesAno } from '../../lib/formato';
import { lerParam, gravarParams } from '../../lib/rotas';
import { Botao, Cartao } from '../../ui/base';
import { Dados, Esqueleto, Vazio } from '../../ui/estados';
import { MEIO } from './comum';
import { Taxas } from './ContasFixas';

export function Recebiveis({ lancar, aoImportar }: { lancar: boolean; aoImportar: () => void }) {
  const [mes, setMes] = useState(() => (/^\d{4}-\d{2}$/.test(lerParam('mes') ?? '') ? lerParam('mes')! : hojeISO().slice(0, 7)));
  useEffect(() => gravarParams({ mes: mes === hojeISO().slice(0, 7) ? null : mes }), [mes]);
  const de = `${mes}-01`;
  const ate = fimMes(de) > hojeISO() ? hojeISO() : fimMes(de);
  const repasses = useConsulta(`financeiro/repasses:${de}:${ate}`, () => financeiro.repasses(de, ate));
  const [verTaxas, setVerTaxas] = useState(false);
  // Sem conta bancária cadastrada, "recebido" não é zero: é desconhecido.
  const estado = useConsulta(`financeiro/conciliacao-mes:${mes}`, () => financeiro.conciliacaoMes(mes));
  const semConta = estado.dados?.estado === 'sem_contas';
  return (
    <>
      <div class="barra-ferramentas">
        <label class="campo-inline" for="mes-recebiveis">
          Mês
          <input id="mes-recebiveis" type="month" class="entrada entrada--data" value={mes} max={hojeISO().slice(0, 7)} onChange={(e) => e.currentTarget.value && setMes(e.currentTarget.value)} />
        </label>
      </div>
      <Cartao titulo={`Cartão e Pix · ${mesAno(de)}`} justo>
        <Dados consulta={repasses} recurso="Os recebíveis" compacto esqueleto={<div class="cartao__corpo"><Esqueleto linhas={2} /></div>}>
          {(x) => {
            const r = x.resumo;
            if (!r) return <p class="cartao__corpo fraco">Backend sem o resumo de recebíveis (0029).</p>;
            const dif = r.diferenca_a_conferir === null ? null : num(r.diferenca_a_conferir) ?? 0;
            return (
              <>
                <div class="fin-valores fin-valores--4">
                  <div><span>Vendido (Eyemobile)</span><strong class="num">{moeda(r.vendido)}</strong></div>
                  <div><span>Líquido estimado</span><strong class="num">{r.liquido_estimado === null ? '—' : moeda(r.liquido_estimado)}</strong><small>estimativa</small></div>
                  <div><span>Recebido e confirmado</span><strong class="num">{semConta ? '—' : moeda(r.recebido_confirmado)}</strong>{semConta && <small>sem conta bancária</small>}</div>
                  <div>
                    <span>Diferença a conferir</span>
                    <strong class={`num${dif !== null && Math.abs(dif) >= 0.01 ? ' a-conferir' : ''}`}>{dif === null || semConta ? '—' : moeda(r.diferenca_a_conferir)}</strong>
                    {Number(r.ainda_no_prazo) > 0 && <small>{moeda(r.ainda_no_prazo)} ainda no prazo</small>}
                  </div>
                </div>
                {r.meios_sem_taxa.length > 0 && (
                  <p class="cartao__rodape">Sem taxa cadastrada para {r.meios_sem_taxa.map((m) => MEIO[m as keyof typeof MEIO] ?? m).join(', ')}: o líquido não é estimado.</p>
                )}
                <details class="fin-detalhes cartao__rodape">
                  <summary>Por modalidade</summary>
                  <ul class="fin-lista-simples">
                    {(['credito', 'debito', 'pix'] as const).map((m) => (
                      <li key={m}>{MEIO[m] ?? m}: vendido <strong class="num">{moeda(r.por_meio[m].vendido)}</strong> · líquido estimado <strong class="num">{r.por_meio[m].liquido_estimado === null ? '—' : moeda(r.por_meio[m].liquido_estimado)}</strong></li>
                    ))}
                  </ul>
                  <p class="fraco">{r.aviso}</p>
                </details>
              </>
            );
          }}
        </Dados>
      </Cartao>
      {semConta && (
        <Vazio compacto icone={<Landmark aria-hidden="true" />} titulo="Nenhuma conta bancária cadastrada" acao={<Botao tamanho="p" variante="primario" onClick={aoImportar}>Cadastrar conta bancária</Botao>}>
          O “recebido” vem do extrato (opcional). Cadastre a conta e importe o OFX ou CSV quando quiser conferir.
        </Vazio>
      )}
      <div>
        <Botao tamanho="p" variante="fantasma" aria-expanded={verTaxas} aria-controls="taxas-contratadas" onClick={() => setVerTaxas(!verTaxas)}>
          {verTaxas ? 'Esconder as taxas contratadas' : 'Taxas contratadas'}
        </Botao>
      </div>
      {verTaxas && (
        <div id="taxas-contratadas">
          <Taxas lancar={lancar} />
        </div>
      )}
    </>
  );
}
