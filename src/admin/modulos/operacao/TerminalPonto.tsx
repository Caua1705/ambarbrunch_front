// Seção Ponto do Modo Operação: "Registrar ponto" (o terminal facial, autenticado pela conta logada — sem código de tablet)
// e "Checklists" — da manhã, da tarde (13h) e de fechamento, a mesma tela para os três (sem rosto: a pessoa toca no próprio
// nome). Sem escolha na URL (?checklist=), abre o do horário. Quem bate o ponto é sempre o rosto identificado no
// backend, nunca a conta do tablet.
// Sem reconhecimento facial liberado, sem câmera ou sem internet, a tela diz que nada foi registrado e mostra o caminho do
// gestor (registro pelo painel, com horário, motivo e auditoria).
// Lembrete discreto (17/12/2026): uma faixa com QUANTAS saídas ainda não foram marcadas, sem nomes; nada é enviado.
import { useEffect, useState } from 'preact/hooks';
import { ClipboardCheck, ScanFace } from 'lucide-preact';
import { terminal } from '../../lib/api/operacao';
import { useConsulta } from '../../lib/consulta';
import { lerParam, gravarParams } from '../../lib/rotas';
import { Botao, Segmentado } from '../../ui/base';
import { TIPOS_CHECKLIST, tipoPelaHora, type TipoChecklist } from '../../lib/tipos/abertura';
import { Esqueleto, Vazio } from '../../ui/estados';
import { RegistrarPonto } from './RegistrarPonto';
import { Abertura } from './Abertura';
import { Contingencia } from './comum-ponto';

type Aba = 'registrar' | 'abertura';

export function TerminalPonto({ apiUrl }: { apiUrl: string | null }) {
  const [aba, setAba] = useState<Aba>(() => (lerParam('ponto') === 'abertura' ? 'abertura' : 'registrar'));
  const [tipo, setTipo] = useState<TipoChecklist>(() => {
    const lido = lerParam('checklist');
    return TIPOS_CHECKLIST.some((t) => t.valor === lido) ? (lido as TipoChecklist) : tipoPelaHora();
  });
  useEffect(() => gravarParams({ ponto: aba === 'abertura' ? 'abertura' : null, checklist: aba === 'abertura' ? tipo : null }), [aba, tipo]);
  // Configuração do terminal (relógio do servidor, biometria liberada): relida a cada 5 min.
  const config = useConsulta('ponto:terminal', () => terminal.configuracao(), { intervalo: 5 * 60_000 });
  const desligado = config.erro?.codigo === 'ponto_desativado';
  const lembrete = useConsulta(config.dados ? 'ponto:lembretes' : null, () => terminal.lembretes(), { intervalo: 2 * 60_000 });
  const saidas = lembrete.dados?.saidas_pendentes ?? 0;

  return (
    <section class="op-ponto" aria-label="Ponto">
      <div class="op-ponto__abas" role="tablist" aria-label="Ponto">
        <button type="button" role="tab" id="aba-registrar" class="op-ponto__aba" aria-selected={aba === 'registrar'} aria-controls="painel-ponto" onClick={() => setAba('registrar')}>
          <ScanFace aria-hidden="true" /> Registrar ponto
        </button>
        <button type="button" role="tab" id="aba-abertura" class="op-ponto__aba" aria-selected={aba === 'abertura'} aria-controls="painel-ponto" onClick={() => setAba('abertura')}>
          <ClipboardCheck aria-hidden="true" /> Checklists
        </button>
      </div>
      <div role="tabpanel" id="painel-ponto" aria-labelledby={`aba-${aba}`} class="op-ponto__painel">
        {desligado ? (
          <Vazio titulo="Controle de ponto desligado">O ponto e o checklist ficam disponíveis quando o módulo for ativado no sistema do Âmbar.</Vazio>
        ) : aba === 'abertura' ? (
          <div class="pilha">
            <Segmentado<TipoChecklist> rotulo="Qual checklist" valor={tipo} aoMudar={setTipo} opcoes={TIPOS_CHECKLIST} />
            <Abertura key={tipo} tipo={tipo} apiUrl={apiUrl} />
          </div>
        ) : config.dados ? (
          <>
            {aba === 'registrar' && saidas > 0 && (
              <p class="op-ponto__lembrete" role="status">
                {saidas === 1 ? 'Há 1 saída ainda não marcada hoje.' : `Há ${saidas} saídas ainda não marcadas hoje.`} Quem já terminou o turno, registre a saída.
              </p>
            )}
            <RegistrarPonto config={config.dados} apiUrl={apiUrl} aoRecarregar={() => { config.recarregar(); lembrete.recarregar(); }} />
          </>
        ) : config.erro ? (
          <div class="op-terminal">
            <div class="op-terminal__cartao op-terminal__cartao--atencao" role="alert">
              <h2>Não foi possível abrir o ponto</h2>
              <p>{config.erro.message} <strong>Nenhum ponto foi registrado.</strong></p>
              <Botao onClick={config.recarregar}>Tentar de novo</Botao>
            </div>
            <Contingencia />
          </div>
        ) : (
          <Esqueleto linhas={3} altura={64} />
        )}
      </div>
    </section>
  );
}
