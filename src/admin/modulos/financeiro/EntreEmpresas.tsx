// Dinheiro entre empresas e sócios (0053, 08/12/2026): formulários e peças comuns de Repasses, Valores a receber e
// Movimentações → Entre contas. O painel só registra o que a pessoa informa; os saldos vêm prontos do backend.
//  - Baixa de repasse (pagamento parcial ou integral, com comprovante e as contas) e ajuste manual. Ajuste ligado a um
//    pagamento SUBSTITUI o cálculo automático daquele pagamento (o backend recusa um segundo ajuste no mesmo pagamento).
//  - Aporte (de uma empresa ou de um sócio para uma empresa), reembolsável ou não; devolução parcial ou integral.
//  - Transferência entre contas cadastradas (ex.: Mercado Pago → Stone): não é receita, despesa nem obrigação.
import { useLayoutEffect, useState } from 'preact/hooks';
import { Check, Info } from 'lucide-preact';
import { financeiro } from '../../lib/api/financeiro';
import { ErroApi } from '../../lib/api/cliente';
import { hojeISO, paraDecimal, moeda } from '../../lib/formato';
import type { Aporte, ContaPagadora, EmpresaPagadora, LancamentoRepasseEntrada } from '../../lib/tipos/financeiro';
import { Gaveta } from '../../ui/camadas';
import { Aviso, Botao, Campo, Segmentado } from '../../ui/base';
import { EntradaMoeda, EnvioArquivo } from '../../ui/entradas';
import { EMPRESA, atualizarFinanceiro, avisar, rotuloConta, useContasPagadoras } from './comum';

/** Decimal do backend ("1234.50") no formato do campo de moeda ("1.234,50"). */
const paraCampo = (v: string | null | undefined) => (v ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');

export const EMPRESAS: EmpresaPagadora[] = ['ambar', 'roll', 'ambarxroll'];
const PARTE_DA_EMPRESA: Record<EmpresaPagadora, string> = { ambar: 'ambar', roll: 'roll', ambarxroll: 'conjunta' };
/** Credor/devedor como o backend manda: empresa, ou "socio:<nome>". */
export const nomeParte = (p: string | null | undefined) => (!p ? '—' : p.startsWith('socio:') ? p.slice(6) : EMPRESA[p] ?? p);

function contasDa(contas: ContaPagadora[], empresa: EmpresaPagadora | null | undefined) {
  return empresa ? contas.filter((c) => c.status === 'ativa' && c.parte === PARTE_DA_EMPRESA[empresa]) : contas.filter((c) => c.status === 'ativa');
}

function SelecaoConta({ rotulo, valor, aoMudar, contas, ajuda }: { rotulo: string; valor: string; aoMudar: (v: string) => void; contas: ContaPagadora[]; ajuda?: string }) {
  return (
    <Campo rotulo={rotulo} opcional ajuda={ajuda}>
      {(id, d) => (
        <select id={id} class="selecao" aria-describedby={d} value={valor} onChange={(e) => aoMudar(e.currentTarget.value)}>
          <option value="">Não informada</option>
          {contas.map((c) => <option key={c.id} value={c.id}>{rotuloConta(c)}{c.conta ? ` (${c.conta})` : ''}</option>)}
        </select>
      )}
    </Campo>
  );
}

function SelecaoEmpresa({ rotulo, valor, aoMudar, exceto }: { rotulo: string; valor: EmpresaPagadora; aoMudar: (v: EmpresaPagadora) => void; exceto?: EmpresaPagadora | null }) {
  return (
    <Campo rotulo={rotulo}>
      {(id, d) => (
        <select id={id} class="selecao" aria-describedby={d} value={valor} onChange={(e) => aoMudar(e.currentTarget.value as EmpresaPagadora)}>
          {EMPRESAS.filter((e) => e !== exceto).map((e) => <option key={e} value={e}>{EMPRESA[e]}</option>)}
        </select>
      )}
    </Campo>
  );
}

/** Comprovante opcional (foto ou PDF), enviado antes do registro. */
function Comprovante({ arquivo, setArquivo, aoErro }: { arquivo: { id: string; nome: string } | null; setArquivo: (a: { id: string; nome: string } | null) => void; aoErro: (e: ErroApi) => void }) {
  const [enviando, setEnviando] = useState(false);
  async function anexar(f: File) {
    setEnviando(true);
    try {
      const r = await financeiro.enviarArquivo(f, 'comprovante');
      setArquivo({ id: r.id, nome: f.name });
    } catch (e) {
      aoErro(e instanceof ErroApi ? e : new ErroApi('servidor', 'Não foi possível enviar o comprovante.'));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div class="campo">
      <span class="campo__rotulo">Comprovante <em>(opcional)</em></span>
      {arquivo ? (
        <div class="linha linha--entre aviso"><span>{arquivo.nome}</span><Botao tamanho="p" variante="fantasma" onClick={() => setArquivo(null)}>Remover</Botao></div>
      ) : (
        <EnvioArquivo aceitar="image/*,application/pdf" titulo={enviando ? 'Enviando…' : 'Anexar comprovante'} detalhe="Foto ou PDF" desativado={enviando} aoEscolher={anexar} />
      )}
    </div>
  );
}

/** Estado e envio comuns de um formulário de gaveta. */
function useFormulario(aberto: boolean) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [arquivo, setArquivo] = useState<{ id: string; nome: string } | null>(null);
  useLayoutEffect(() => {
    if (!aberto) return;
    setErro(null);
    setErros({});
    setArquivo(null);
  }, [aberto]);
  async function enviar(validar: () => Record<string, string>, acao: () => Promise<unknown>, sucesso: string, aoFechar: () => void) {
    const es = validar();
    setErros(es);
    if (Object.keys(es).length) return;
    setEnviando(true);
    try {
      await acao();
      avisar(sucesso, 'ok');
      atualizarFinanceiro();
      aoFechar();
    } catch (err) {
      const x = err instanceof ErroApi ? err : new ErroApi('servidor', 'Não foi possível salvar.');
      setErros(x.campos);
      setErro(x);
    } finally {
      setEnviando(false);
    }
  }
  return { enviando, erro, setErro, erros, arquivo, setArquivo, enviar };
}

function Rodape({ form, enviando, aoFechar, rotulo }: { form: string; enviando: boolean; aoFechar: () => void; rotulo: string }) {
  return (
    <>
      <Botao onClick={aoFechar} disabled={enviando}>Cancelar</Botao>
      <Botao variante="primario" type="submit" form={form} carregando={enviando} icone={<Check aria-hidden="true" />}>{rotulo}</Botao>
    </>
  );
}

// --- baixa e ajuste de repasse ------------------------------------------------------------------------------------

export interface InicialLancamento {
  tipo: 'pagamento' | 'ajuste';
  devedor: EmpresaPagadora;
  credor: EmpresaPagadora;
  valor?: string;
  descricao?: string;
  /** Ajuste do cálculo de UM pagamento (substitui o automático). */
  pagamento?: { id: string; descricao: string; automatico: string } | null;
}

export function FormLancamento({ inicial, aoFechar }: { inicial: InicialLancamento | null; aoFechar: () => void }) {
  const aberto = !!inicial;
  const contas = useContasPagadoras();
  const f = useFormulario(aberto);
  const [tipo, setTipo] = useState<'pagamento' | 'ajuste'>('pagamento');
  const [devedor, setDevedor] = useState<EmpresaPagadora>('roll');
  const [credor, setCredor] = useState<EmpresaPagadora>('ambar');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(hojeISO());
  const [descricao, setDescricao] = useState('');
  const [origem, setOrigem] = useState('');
  const [destino, setDestino] = useState('');
  useLayoutEffect(() => {
    if (!inicial) return;
    setTipo(inicial.tipo);
    setDevedor(inicial.devedor);
    setCredor(inicial.credor);
    setValor(paraCampo(inicial.valor));
    setData(hojeISO());
    setDescricao(inicial.descricao ?? '');
    setOrigem('');
    setDestino('');
  }, [inicial]);
  const todas = contas.dados?.itens ?? [];
  const pagamento = inicial?.pagamento ?? null;
  const trocar = (d: EmpresaPagadora, c: EmpresaPagadora) => { setDevedor(d); setCredor(c); setOrigem(''); setDestino(''); };

  const enviar = (e: Event) => {
    e.preventDefault();
    const v = paraDecimal(valor);
    f.enviar(() => {
      const es: Record<string, string> = {};
      if (v === null || Number(v) < 0 || (Number(v) === 0 && !pagamento)) es.valor = 'Informe o valor.';
      if (descricao.trim().length < 2) es.descricao = 'Descreva (ex.: Pix da ROLL para o ÂMBAR).';
      if (devedor === credor) es.credor = 'Escolha duas empresas diferentes.';
      return es;
    }, () => {
      const corpo: LancamentoRepasseEntrada = {
        tipo, devedor, credor, valor: v!, data, descricao: descricao.trim(), arquivo_id: f.arquivo?.id ?? null,
        pagamento_id: tipo === 'ajuste' ? pagamento?.id ?? null : null,
        conta_origem_id: tipo === 'pagamento' ? origem || null : null, conta_destino_id: tipo === 'pagamento' ? destino || null : null,
      };
      return financeiro.registrarLancamentoRepasse(corpo);
    }, tipo === 'pagamento' ? 'Pagamento do repasse registrado.' : 'Ajuste registrado.', aoFechar);
  };

  return (
    <Gaveta aberta={aberto} aoFechar={aoFechar}
      titulo={tipo === 'pagamento' ? 'Registrar pagamento de repasse' : pagamento ? 'Ajustar o repasse deste pagamento' : 'Ajuste manual de repasse'}
      subtitulo={pagamento ? `${pagamento.descricao} · automático ${moeda(pagamento.automatico)}` : 'Entre ÂMBAR, ROLL e ÂMBARXROLL'}
      rodape={<Rodape form="form-lancamento-repasse" enviando={f.enviando} aoFechar={aoFechar} rotulo={tipo === 'pagamento' ? 'Registrar pagamento' : 'Registrar ajuste'} />}>
      <form id="form-lancamento-repasse" class="pilha" onSubmit={enviar} noValidate>
        {!pagamento && (
          <Segmentado<'pagamento' | 'ajuste'> rotulo="O que registrar" valor={tipo} aoMudar={setTipo}
            opcoes={[{ valor: 'pagamento', rotulo: 'Pagamento (baixa)' }, { valor: 'ajuste', rotulo: 'Ajuste manual' }]} />
        )}
        <Aviso tom="info" icone={<Info aria-hidden="true" />}>
          {tipo === 'pagamento'
            ? 'Dinheiro que o devedor já passou ao credor: abate o saldo (pode ser parcial).'
            : pagamento
              ? 'O valor informado SUBSTITUI o cálculo automático deste pagamento (não soma por cima). Use 0 para "não gera repasse".'
              : 'Valor que o devedor passa a dever ao credor por decisão de vocês (ex.: algo fora das despesas).'}
        </Aviso>
        {f.erro && <Aviso tom="perigo">{f.erro.message}</Aviso>}
        <div class="grade-campos">
          <SelecaoEmpresa rotulo={tipo === 'pagamento' ? 'Quem pagou (devedor)' : 'Quem deve'} valor={devedor} aoMudar={(d) => trocar(d, d === credor ? EMPRESAS.find((x) => x !== d)! : credor)} />
          <SelecaoEmpresa rotulo={tipo === 'pagamento' ? 'Quem recebeu (credor)' : 'A quem deve'} valor={credor} aoMudar={(c) => trocar(devedor, c)} exceto={devedor} />
          <Campo rotulo="Valor" erro={f.erros.valor}>
            {(id, d) => <EntradaMoeda id={id} descr={d} valor={valor} aoMudar={setValor} invalido={!!f.erros.valor} />}
          </Campo>
          <Campo rotulo="Data" erro={f.erros.data}>
            {(id, d) => <input id={id} type="date" class="entrada" aria-describedby={d} value={data} onChange={(e) => setData(e.currentTarget.value)} />}
          </Campo>
          <Campo rotulo="Descrição" class="inteiro" erro={f.erros.descricao}>
            {(id, d) => <input id={id} class="entrada" maxLength={300} aria-describedby={d} value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} data-autofoco />}
          </Campo>
          {tipo === 'pagamento' && (
            <>
              <SelecaoConta rotulo="Conta de origem" valor={origem} aoMudar={setOrigem} contas={contasDa(todas, devedor)} />
              <SelecaoConta rotulo="Conta de destino" valor={destino} aoMudar={setDestino} contas={contasDa(todas, credor)} />
            </>
          )}
        </div>
        <Comprovante arquivo={f.arquivo} setArquivo={f.setArquivo} aoErro={f.setErro} />
      </form>
    </Gaveta>
  );
}

// --- aportes --------------------------------------------------------------------------------------------------------

export function FormAporte({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const contas = useContasPagadoras();
  const f = useFormulario(aberto);
  const [origemTipo, setOrigemTipo] = useState<'empresa' | 'socio'>('empresa');
  const [origemEmpresa, setOrigemEmpresa] = useState<EmpresaPagadora>('ambar');
  const [origemConta, setOrigemConta] = useState('');
  const [origemNome, setOrigemNome] = useState('');
  const [destino, setDestino] = useState<EmpresaPagadora>('ambarxroll');
  const [destinoConta, setDestinoConta] = useState('');
  const [reembolsavel, setReembolsavel] = useState<'sim' | 'nao'>('sim');
  const [vencimento, setVencimento] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(hojeISO());
  const [descricao, setDescricao] = useState('');
  useLayoutEffect(() => {
    if (!aberto) return;
    setOrigemTipo('empresa'); setOrigemEmpresa('ambar'); setOrigemConta(''); setOrigemNome(''); setDestino('ambarxroll');
    setDestinoConta(''); setReembolsavel('sim'); setVencimento(''); setValor(''); setData(hojeISO()); setDescricao('');
  }, [aberto]);
  const todas = contas.dados?.itens ?? [];
  const pessoais = todas.filter((c) => c.status === 'ativa' && c.natureza === 'pessoal');

  const enviar = (e: Event) => {
    e.preventDefault();
    const v = paraDecimal(valor);
    f.enviar(() => {
      const es: Record<string, string> = {};
      if (!v || Number(v) <= 0) es.valor = 'Informe o valor.';
      if (descricao.trim().length < 2) es.descricao = 'Descreva o aporte.';
      if (origemTipo === 'empresa' && origemEmpresa === destino) es.destino_empresa = 'A origem e o destino são a mesma empresa.';
      if (origemTipo === 'socio' && !origemConta && origemNome.trim().length < 2) es.origem_nome = 'Escolha a conta do sócio ou escreva o nome.';
      return es;
    }, () => financeiro.criarAporte({
      data, valor: v!, origem_tipo: origemTipo, origem_empresa: origemTipo === 'empresa' ? origemEmpresa : null,
      origem_conta_id: origemConta || null, origem_nome: origemTipo === 'socio' ? origemNome.trim() || null : null,
      destino_empresa: destino, destino_conta_id: destinoConta || null, reembolsavel: reembolsavel === 'sim',
      vencimento: reembolsavel === 'sim' ? vencimento || null : null, descricao: descricao.trim(), arquivo_id: f.arquivo?.id ?? null,
    }), 'Aporte registrado.', aoFechar);
  };

  return (
    <Gaveta aberta={aberto} aoFechar={aoFechar} titulo="Novo aporte" subtitulo="Dinheiro posto numa empresa: não é receita nem despesa"
      rodape={<Rodape form="form-aporte" enviando={f.enviando} aoFechar={aoFechar} rotulo="Registrar aporte" />}>
      <form id="form-aporte" class="pilha" onSubmit={enviar} noValidate>
        {f.erro && <Aviso tom="perigo">{f.erro.message}</Aviso>}
        <Segmentado<'empresa' | 'socio'> rotulo="Quem aportou" valor={origemTipo} aoMudar={(t) => { setOrigemTipo(t); setOrigemConta(''); }}
          opcoes={[{ valor: 'empresa', rotulo: 'Uma empresa' }, { valor: 'socio', rotulo: 'Um sócio' }]} />
        <div class="grade-campos">
          {origemTipo === 'empresa' ? (
            <>
              <SelecaoEmpresa rotulo="Empresa de origem" valor={origemEmpresa} aoMudar={(x) => { setOrigemEmpresa(x); setOrigemConta(''); }} />
              <SelecaoConta rotulo="Conta de origem" valor={origemConta} aoMudar={setOrigemConta} contas={contasDa(todas, origemEmpresa)} />
            </>
          ) : (
            <>
              <SelecaoConta rotulo="Conta pessoal do sócio" valor={origemConta} aoMudar={setOrigemConta} contas={pessoais} />
              <Campo rotulo="Nome do sócio" opcional={!!origemConta} erro={f.erros.origem_nome} ajuda="Se a conta não estiver cadastrada.">
                {(id, d) => <input id={id} class="entrada" maxLength={120} aria-describedby={d} value={origemNome} onInput={(e) => setOrigemNome(e.currentTarget.value)} />}
              </Campo>
            </>
          )}
          <SelecaoEmpresa rotulo="Empresa que recebeu" valor={destino} aoMudar={(x) => { setDestino(x); setDestinoConta(''); }} exceto={origemTipo === 'empresa' ? origemEmpresa : null} />
          <SelecaoConta rotulo="Conta que recebeu" valor={destinoConta} aoMudar={setDestinoConta} contas={contasDa(todas, destino)} />
          <Campo rotulo="Valor" erro={f.erros.valor}>
            {(id, d) => <EntradaMoeda id={id} descr={d} valor={valor} aoMudar={setValor} invalido={!!f.erros.valor} />}
          </Campo>
          <Campo rotulo="Data" erro={f.erros.data}>
            {(id, d) => <input id={id} type="date" class="entrada" aria-describedby={d} value={data} onChange={(e) => setData(e.currentTarget.value)} />}
          </Campo>
          <Campo rotulo="Descrição" class="inteiro" erro={f.erros.descricao || f.erros.destino_empresa}>
            {(id, d) => <input id={id} class="entrada" maxLength={300} aria-describedby={d} value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} />}
          </Campo>
        </div>
        <Segmentado<'sim' | 'nao'> rotulo="Será devolvido?" valor={reembolsavel} aoMudar={setReembolsavel}
          opcoes={[{ valor: 'sim', rotulo: 'Reembolsável' }, { valor: 'nao', rotulo: 'Não reembolsável' }]} />
        {reembolsavel === 'sim' ? (
          <Campo rotulo="Devolver até" opcional>
            {(id, d) => <input id={id} type="date" class="entrada" aria-describedby={d} value={vencimento} onChange={(e) => setVencimento(e.currentTarget.value)} />}
          </Campo>
        ) : <p class="fraco" style={{ margin: 0 }}>Fica registrado como capital: não gera valor a receber.</p>}
        <Comprovante arquivo={f.arquivo} setArquivo={f.setArquivo} aoErro={f.setErro} />
      </form>
    </Gaveta>
  );
}

export function FormDevolucao({ aporte, aoFechar }: { aporte: Aporte | null; aoFechar: () => void }) {
  const aberto = !!aporte;
  const contas = useContasPagadoras();
  const f = useFormulario(aberto);
  const [valor, setValor] = useState('');
  const [data, setData] = useState(hojeISO());
  const [descricao, setDescricao] = useState('');
  const [origem, setOrigem] = useState('');
  const [destino, setDestino] = useState('');
  useLayoutEffect(() => {
    if (!aporte) return;
    setValor(paraCampo(aporte.saldo)); setData(hojeISO()); setDescricao(''); setOrigem(''); setDestino('');
  }, [aporte]);
  const todas = contas.dados?.itens ?? [];
  const enviar = (e: Event) => {
    e.preventDefault();
    const v = paraDecimal(valor);
    f.enviar(() => {
      const es: Record<string, string> = {};
      if (!v || Number(v) <= 0) es.valor = 'Informe o valor.';
      else if (aporte && Number(v) > Number(aporte.saldo) + 0.004) es.valor = `Falta devolver só ${moeda(aporte.saldo)}.`;
      return es;
    }, () => financeiro.registrarDevolucao(aporte!.id, {
      valor: v!, data, descricao: descricao.trim() || null, conta_origem_id: origem || null, conta_destino_id: destino || null, arquivo_id: f.arquivo?.id ?? null,
    }), 'Devolução registrada.', aoFechar);
  };
  return (
    <Gaveta aberta={aberto} aoFechar={aoFechar} titulo="Registrar devolução"
      subtitulo={aporte ? `${aporte.descricao} · falta ${moeda(aporte.saldo)}` : ''}
      rodape={<Rodape form="form-devolucao" enviando={f.enviando} aoFechar={aoFechar} rotulo="Registrar devolução" />}>
      <form id="form-devolucao" class="pilha" onSubmit={enviar} noValidate>
        {f.erro && <Aviso tom="perigo">{f.erro.message}</Aviso>}
        <div class="grade-campos">
          <Campo rotulo="Valor devolvido" erro={f.erros.valor} ajuda="Parcial ou integral.">
            {(id, d) => <EntradaMoeda id={id} descr={d} valor={valor} aoMudar={setValor} invalido={!!f.erros.valor} />}
          </Campo>
          <Campo rotulo="Data">
            {(id, d) => <input id={id} type="date" class="entrada" aria-describedby={d} value={data} onChange={(e) => setData(e.currentTarget.value)} />}
          </Campo>
          <SelecaoConta rotulo="Saiu da conta" valor={origem} aoMudar={setOrigem} contas={contasDa(todas, aporte?.destino_empresa)} />
          <SelecaoConta rotulo="Entrou na conta" valor={destino} aoMudar={setDestino} contas={aporte?.origem_empresa ? contasDa(todas, aporte.origem_empresa) : todas.filter((c) => c.natureza === 'pessoal')} />
          <Campo rotulo="Observação" opcional class="inteiro">
            {(id, d) => <input id={id} class="entrada" maxLength={300} aria-describedby={d} value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} />}
          </Campo>
        </div>
        <Comprovante arquivo={f.arquivo} setArquivo={f.setArquivo} aoErro={f.setErro} />
      </form>
    </Gaveta>
  );
}

// --- transferência interna ------------------------------------------------------------------------------------------

export function FormTransferencia({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const contas = useContasPagadoras();
  const f = useFormulario(aberto);
  const [origem, setOrigem] = useState('');
  const [destino, setDestino] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(hojeISO());
  const [descricao, setDescricao] = useState('');
  const [referencia, setReferencia] = useState('');
  useLayoutEffect(() => {
    if (!aberto) return;
    setOrigem(''); setDestino(''); setValor(''); setData(hojeISO()); setDescricao(''); setReferencia('');
  }, [aberto]);
  const todas = (contas.dados?.itens ?? []).filter((c) => c.status === 'ativa');
  const co = todas.find((c) => c.id === origem);
  const cd = todas.find((c) => c.id === destino);
  const enviar = (e: Event) => {
    e.preventDefault();
    const v = paraDecimal(valor);
    f.enviar(() => {
      const es: Record<string, string> = {};
      if (!origem) es.conta_origem_id = 'Escolha a conta de origem.';
      if (!destino) es.conta_destino_id = 'Escolha a conta de destino.';
      if (origem && origem === destino) es.conta_destino_id = 'Escolha duas contas diferentes.';
      if (!v || Number(v) <= 0) es.valor = 'Informe o valor.';
      if (descricao.trim().length < 2) es.descricao = 'Descreva (ex.: Mercado Pago → Stone).';
      return es;
    }, () => financeiro.criarTransferencia({
      data, valor: v!, conta_origem_id: origem, conta_destino_id: destino, descricao: descricao.trim(),
      referencia: referencia.trim() || null, arquivo_id: f.arquivo?.id ?? null,
    }), 'Transferência registrada.', aoFechar);
  };
  const conta = (rotulo: string, valorSel: string, set: (v: string) => void, erro?: string) => (
    <Campo rotulo={rotulo} erro={erro}>
      {(id, d) => (
        <select id={id} class="selecao" aria-describedby={d} value={valorSel} onChange={(e) => set(e.currentTarget.value)}>
          <option value="">Escolha…</option>
          {todas.map((c) => <option key={c.id} value={c.id}>{rotuloConta(c)}{c.conta ? ` (${c.conta})` : ''}</option>)}
        </select>
      )}
    </Campo>
  );
  return (
    <Gaveta aberta={aberto} aoFechar={aoFechar} titulo="Transferência entre contas" subtitulo="Não é receita, despesa nem valor a receber"
      rodape={<Rodape form="form-transferencia" enviando={f.enviando} aoFechar={aoFechar} rotulo="Registrar transferência" />}>
      <form id="form-transferencia" class="pilha" onSubmit={enviar} noValidate>
        <Aviso tom="info" icone={<Info aria-hidden="true" />}>Ex.: o saldo do Mercado Pago (vendas do Rapidex) enviado para a Stone. A venda já entrou no faturamento: a transferência só mostra onde o dinheiro está. Não cria repasse.</Aviso>
        {f.erro && <Aviso tom="perigo">{f.erro.message}</Aviso>}
        <div class="grade-campos">
          {conta('Saiu da conta', origem, setOrigem, f.erros.conta_origem_id)}
          {conta('Entrou na conta', destino, setDestino, f.erros.conta_destino_id)}
          <Campo rotulo="Valor" erro={f.erros.valor}>
            {(id, d) => <EntradaMoeda id={id} descr={d} valor={valor} aoMudar={setValor} invalido={!!f.erros.valor} />}
          </Campo>
          <Campo rotulo="Data">
            {(id, d) => <input id={id} type="date" class="entrada" aria-describedby={d} value={data} onChange={(e) => setData(e.currentTarget.value)} />}
          </Campo>
          <Campo rotulo="Descrição" class="inteiro" erro={f.erros.descricao}>
            {(id, d) => <input id={id} class="entrada" maxLength={300} aria-describedby={d} value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} />}
          </Campo>
          <Campo rotulo="Identificador (Pix/TED)" opcional class="inteiro" ajuda="Evita registrar a mesma transferência duas vezes.">
            {(id, d) => <input id={id} class="entrada" maxLength={120} aria-describedby={d} value={referencia} onInput={(e) => setReferencia(e.currentTarget.value)} />}
          </Campo>
        </div>
        {co && cd && co.parte !== cd.parte && <Aviso tom="atencao">As contas são de empresas diferentes. Fica registrado como transferência; se for repasse ou aporte, registre por lá.</Aviso>}
        <Comprovante arquivo={f.arquivo} setArquivo={f.setArquivo} aoErro={f.setErro} />
      </form>
    </Gaveta>
  );
}
