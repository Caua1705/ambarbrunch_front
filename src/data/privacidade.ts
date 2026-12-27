import { type Pendente } from '../lib/conteudo';
import { NUMERO } from './whatsapp';

// Política de privacidade (LGPD) das RESERVAS do Âmbar Café. O texto é do controlador, que o aprova como responsável
// pela empresa (decisão de 29/10/2026: sem parecer jurídico; o site não afirma validação jurídica).
// Só entra aqui o que o sistema de fato faz (backend do Âmbar conferido em 29/10/2026: avisos ao grupo da regra f41d12f —
// cancelamento não vai ao grupo —, tabelas, n8n e fornecedores). O Clube Âmbar não entra nesta política.
// - texto simples: fato do sistema ou dado conferido;
// - `revisar(texto, nota)`: proposta que já aparece no texto, com a nota “Validar: …” só no modo de revisão
//   (bases legais, dispensa de encarregado, transferência internacional);
// - `pendente(...)`: decisão que ainda não existe — nunca inventar.
// Decisões do controlador em 29/10/2026: canal de privacidade = WhatsApp oficial do Âmbar; nenhuma exclusão ou
// anonimização automática e nenhum prazo fixo — a guarda é descrita como o sistema realmente funciona.
// Enquanto `aprovada` for false, a página não se diz aprovada (ver src/pages/privacidade.astro). A `versao` é a mesma
// que o backend registra com `app.cli aprovar-privacidade --versao` e grava em cada aceite. Análise completa e o que
// o backend precisa implementar: docs/technical/PRIVACIDADE-REVISAO.md.

export interface Revisar { revisar: string; texto: string }
const revisar = (texto: string, nota: string): Revisar => ({ texto, revisar: nota });
export const isRevisar = (v: unknown): v is Revisar => typeof v === 'object' && v !== null && 'revisar' in v;

type Texto = string | Revisar | Pendente;
export interface Secao { id: string; titulo: string; itens: Texto[] }

export const privacidade = {
  // 2026-11-v1 aprovada pelo responsável pela GIARDIN CAFE BISTRO E BAR LTDA em 29/10/2026 (registro dele, não parecer
  // jurídico). 2026-12-v1 (origem da visita guardada com a reserva, backend 0047, src/lib/medicao/utm.ts) aprovada pelo
  // responsável em 06/12/2026 para publicação; no mesmo momento da publicação do site:
  // `app.cli aprovar-privacidade --unidade ambar_cafe --versao 2026-12-v1` (a versão que vai em cada aceite).
  // A seção de medição (abaixo) foi aprovada em 07/12/2026 (2026-12-v2): com os IDs na Vercel, ela substitui a de
  // cookies e a versão exibida passa a ser a dela.
  aprovada: true,
  versao: 'Versão 2026-12-v1' as string | Pendente,
  secoes: [
    {
      id: 'controlador', titulo: 'Quem é o responsável pelos seus dados',
      itens: [
        revisar('O responsável (controlador) pelos dados das reservas é a GIARDIN CAFE BISTRO E BAR LTDA, CNPJ 58.527.734/0001-03, que opera o Âmbar Café, na Rua Tavares Coutinho, 1580, Meireles, Fortaleza - CE, CEP 60160-130.',
          'razão social, CNPJ e endereço conferidos na base da Receita Federal (via BrasilAPI, 29/10/2026): a grafia registrada é GIARDIN, sem o I final, e o nome fantasia lá é GIARDIN CAFE — conferir com o contrato social'),
        'Esta política trata das reservas do Âmbar Café feitas por este site e das conversas com o Âmbar pelo WhatsApp.',
        revisar('Por ser agente de tratamento de pequeno porte, o Âmbar Café não indicou encarregado pelo tratamento de dados (Resolução CD/ANPD nº 2/2022, art. 11). Pedidos e dúvidas sobre os seus dados vão pelo canal de privacidade abaixo.',
          'a dispensa vale para microempresa (a Receita registra MICRO EMPRESA, optante do Simples) que não faça tratamento de alto risco e não integre grupo econômico com receita global acima do limite da LC 123/2006 (art. 3º, II e III)'),
        // 13/12/2026: número comercial único (data/whatsapp.ts). A resposta automática de recebimento era do número antigo:
        // não é prometida aqui até ser conferida no novo.
        `Canal de privacidade: o WhatsApp oficial do Âmbar Café, ${NUMERO.numero}. Escreva ali seus pedidos e dúvidas sobre os seus dados; a mensagem chega à equipe.`,
      ],
    },
    {
      id: 'reserva-dados', titulo: 'Dados da reserva',
      itens: [
        'Para registrar uma reserva pelo site, pedimos nome e telefone (WhatsApp); o e-mail, quando você informa; e, se você quiser, observações. Também guardamos o ambiente, a data, o horário e o número de pessoas.',
        'Guardamos o registro do seu aceite: data e hora, a versão deste texto e códigos derivados do endereço IP e do navegador. O IP e o navegador não ficam guardados em claro.',
        // 06/12/2026 (backend 0047, reservas_atribuicao): o que src/lib/medicao/utm.ts guarda na aba e manda com a reserva.
        revisar('Junto com a reserva, guardamos de onde veio a sua visita ao site: a página por onde você entrou, o site que indicou o nosso (só o domínio, sem o endereço completo), o momento da chegada e, se você veio por um link de campanha ou anúncio, os parâmetros desse link (utm_ e os códigos da campanha, do conjunto e do anúncio). O identificador de clique de anúncio (como gclid ou fbclid) só é enviado com a reserva se você aceitou a publicidade no aviso de cookies; sem esse aceite, ele não é enviado. Esses dados não vão ao Google, à Microsoft nem à Meta.',
          'atribuição de reservas a canais e campanhas, mudança de 06/12/2026: conferir e aprovar o texto (versão 2026-12-v1)'),
        'Escreva nas observações só o necessário para a sua visita (por exemplo, uma restrição alimentar ou cadeirinha).',
      ],
    },
    {
      id: 'reserva-uso', titulo: 'Para que usamos os dados da reserva',
      itens: [
        'Para registrar, confirmar, alterar ou cancelar a reserva e preparar o atendimento no café.',
        'Para falar com você sobre essa reserva.',
        'Para saber quais canais e campanhas trazem reservas, com a origem da visita guardada junto da reserva.',
        'Pelo WhatsApp oficial do Âmbar, você recebe mensagens só sobre a sua reserva: o aviso de que ela foi registrada e lembretes antes do horário. O lembrete da véspera traz os botões “confirmar presença” e “cancelar reserva”; o lembrete mais próximo leva a localização do café. Se responder a essas mensagens, a resposta fica registrada para a equipe atender.',
        'A equipe do café recebe, num grupo interno de WhatsApp, um aviso curto de cada reserva nova e, todo dia às 6h, a agenda das reservas do dia. Esses avisos levam primeiro nome, data, horário, ambiente, número de pessoas e, se houver, o começo das observações. Alterações e cancelamentos de reservas não geram aviso no grupo.',
        'O telefone não vai nesses avisos. A equipe só o vê no grupo quando a mensagem para você não puder ser entregue e for preciso falar com você diretamente, ou quando você escrever para o WhatsApp oficial do Âmbar: aí o aviso leva seu primeiro nome, seu telefone e o começo da sua mensagem, para a equipe responder.',
      ],
    },
    // 27/12/2026 (backend 0094, rapidex/conversas.py e muse/comercial.py): cópia das conversas do WhatsApp da loja.
    // Só o que o sistema faz: texto (sem foto nem áudio), 90 dias, só mensagens a partir desta versão.
    {
      id: 'whatsapp', titulo: 'Conversas pelo WhatsApp',
      itens: [
        'O atendimento pelo WhatsApp da loja funciona na plataforma Rapidex (pederapidex.com), que recebe e guarda as mensagens conforme a política de privacidade dela.',
        'O Âmbar guarda no próprio sistema uma cópia do texto dessas conversas: o que você escreveu, o que a equipe ou o atendimento automático respondeu, o dia e a hora, junto do seu nome e telefone. Fotos, áudios e documentos não são copiados; quando o atendimento automático transcreve um áudio, a transcrição entra como texto.',
        'Usamos essa cópia para não deixar você sem resposta, resolver reclamações e cuidar de pedidos de reserva, evento e encomenda.',
        'A direção do Âmbar usa um assistente de inteligência artificial que lê trechos dessas conversas, com o seu primeiro nome e só o final do seu telefone. Ele avisa quando alguém está esperando resposta. Ele não responde a você e não toma decisões sobre você.',
        'Conversar com a gente não autoriza o envio de promoções.',
      ],
    },
    {
      id: 'bases', titulo: 'Por que podemos usar esses dados',
      itens: [
        revisar('Registrar e gerir a reserva, preparar o atendimento, enviar as mensagens e os lembretes da reserva e avisar a equipe: são etapas do serviço que você pediu (Lei 13.709/2018, art. 7º, V).',
          'base proposta: procedimentos preliminares e execução de contrato a pedido do titular'),
        revisar('Se você informar uma alergia, uma restrição alimentar ou outra informação de saúde, ela é usada só para atender você com segurança (art. 11, II, “e”).',
          'dado sensível; base proposta: proteção da vida e da incolumidade física. Alternativa: consentimento específico e destacado (art. 11, I), que exigiria mudar o formulário'),
        revisar('O registro do seu aceite e as proteções contra uso abusivo do sistema servem para comprovar o aceite e manter o serviço seguro (art. 7º, VI e IX).',
          'bases propostas: exercício regular de direitos (prova do aceite) e legítimo interesse (segurança)'),
        revisar('Guardar de onde veio a visita serve para avaliarmos quais canais e campanhas do Âmbar trazem reservas (art. 7º, IX — legítimo interesse). O identificador de clique de anúncio só é usado com o seu consentimento para publicidade (art. 7º, I), que você pode retirar quando quiser.',
          'bases propostas (06/12/2026): legítimo interesse para a origem da visita — dado mínimo, sem perfil da pessoa e sem envio a terceiros (avaliação do art. 10); consentimento para o id de clique, como nas ferramentas de publicidade'),
        revisar('Quando você escreve para o WhatsApp oficial do Âmbar, usamos a mensagem para responder ao seu pedido (art. 7º, V, quando é sobre uma reserva; art. 7º, IX, nos demais casos).',
          'bases propostas: execução de contrato ou legítimo interesse, conforme o assunto'),
        revisar('Guardar a cópia das conversas por prazo curto e acompanhar se elas foram respondidas serve para atender você bem (art. 7º, IX — legítimo interesse).',
          'base proposta (27/12/2026): legítimo interesse, com prazo de 90 dias, trecho mínimo e sem uso para promoção'),
        revisar('A caixa marcada no formulário registra que você conhece esta política. Ela não é uma autorização para promoções.',
          'o formulário diz “Concordo com o uso dos meus dados para esta reserva”; vale como ciência. Outra redação seria mudança no formulário, fora desta etapa'),
      ],
    },
    {
      id: 'separados', titulo: 'O que a reserva não faz',
      itens: [
        'Os dados da reserva não são usados para enviar promoções ou novidades. Se o Âmbar passar a enviá-las, isso dependerá de uma autorização própria, separada da reserva (art. 7º, I), que você poderá retirar quando quiser.',
        'Reservar não inscreve você no Clube Âmbar. Depois da reserva, o site pode mostrar um convite para conhecer o Clube; ele é opcional e só abre a página do Clube, que não faz parte desta política.',
      ],
    },
    {
      id: 'compartilhamento', titulo: 'Com quem os dados são compartilhados',
      itens: [
        'Não vendemos nem cedemos seus dados. Eles são tratados, em nosso nome, por prestadores de serviço necessários para o sistema funcionar:',
        'Banco de dados: Supabase, com os dados guardados em São Paulo (Brasil).',
        revisar('Servidor do sistema de reservas e das automações (n8n): servidor virtual da Hostinger no Brasil.',
          'o bloco de IP do servidor está registrado no Brasil (RIPE, 29/10/2026); confirmar no painel da Hostinger a localização do datacenter'),
        'WhatsApp oficial para falar com você: WhatsApp Business Platform (Meta) e a plataforma de atendimento Rapidex.',
        'Assistente de inteligência artificial da direção: serviço de outra empresa, que pode tratar os trechos das conversas fora do Brasil.',
        'Aviso interno à equipe: Z-API, que envia os avisos ao grupo pelo WhatsApp da equipe.',
        'Site: Vercel, que hospeda as páginas e registra dados técnicos de acesso, como o endereço IP. O formulário de reserva envia os dados direto ao sistema do Âmbar, sem passar pela Vercel.',
        revisar('A Meta e a Vercel são empresas estrangeiras e podem tratar esses dados fora do Brasil (transferência internacional, art. 33 da lei).',
          'confirmar nos termos da Meta (WhatsApp Business) e da Vercel o mecanismo do art. 33 (cláusulas-padrão da ANPD, Res. CD/ANPD nº 19/2024); Supabase e Hostinger são estrangeiras com dados no Brasil — conferir acesso remoto e subprocessadores'),
        'Também podemos fornecer dados quando a lei ou uma autoridade competente exigir.',
      ],
    },
    {
      id: 'retencao', titulo: 'Por quanto tempo guardamos',
      itens: [
        'A cópia das conversas do WhatsApp é apagada 90 dias depois de cada mensagem, ou antes, se você pedir.',
        'Os dados das reservas não são apagados nem anonimizados automaticamente, e não há um prazo fixo de exclusão para eles.',
        'Guardamos o histórico das reservas e os dados de contato de quem reservou (nome, telefone, e-mail e observações) enquanto forem necessários para as finalidades descritas nesta política — registrar e atender as reservas e falar com você sobre elas — ou para cumprir uma obrigação legal.',
        'O registro do seu aceite fica guardado junto da reserva, para comprovar que você conheceu esta política.',
        'A origem da visita fica guardada junto da reserva, pelo mesmo tempo que ela.',
        'As mensagens trocadas pelo WhatsApp sobre a reserva ficam registradas no sistema para a equipe atender, e os avisos ao grupo da equipe ficam no histórico desse grupo.',
        revisar('Você pode pedir a eliminação dos seus dados pelo canal de privacidade. Atendemos o pedido nos casos previstos na lei, guardando apenas o que for necessário para cumprir uma obrigação legal ou exercer direitos (Lei 13.709/2018, arts. 16 e 18).',
          'decisão do controlador (29/10/2026): sem exclusão automática; eliminação a pedido do titular, quando a lei exigir'),
      ],
    },
    {
      id: 'direitos', titulo: 'Seus direitos',
      itens: [
        'Pela Lei Geral de Proteção de Dados (Lei 13.709/2018, art. 18), você pode pedir: confirmação de que tratamos seus dados e acesso a eles; correção de dados incompletos, inexatos ou desatualizados; anonimização, bloqueio ou eliminação de dados desnecessários ou excessivos; portabilidade; informação sobre com quem os dados são compartilhados; e revogação do consentimento, quando ele for a base do tratamento. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).',
        revisar('Faça o pedido pelo canal de privacidade indicado acima. Para proteger seus dados, podemos confirmar que o pedido é seu pelo telefone usado na reserva. Respondemos em até 15 dias.',
          'LGPD art. 19: resposta simplificada imediata e declaração completa em até 15 dias; o pequeno porte teria prazo em dobro (Res. 2/2022, art. 14), mas 15 dias é o compromisso mais simples e protetivo'),
      ],
    },
    {
      id: 'cookies', titulo: 'Cookies e armazenamento no navegador',
      itens: [
        'Este site não usa cookies de rastreamento nem ferramentas de publicidade.',
        'No seu navegador ficam só a escolha “pausar animações” e, durante a visita, de onde você chegou ao site — guardado na própria aba e apagado quando você a fecha. O que você digita na reserva não fica guardado no navegador.',
      ],
    },
  ] satisfies Secao[],
};

// Cookies, medição e publicidade COM CONSENTIMENTO (2026-12-03; a 1ª versão, só com o GA4, é de 30/10/2026 e nunca foi
// publicada). As ferramentas só entram no site com o ID na Vercel E esta seção aprovada pelo responsável
// (`aprovada: true`), e mesmo assim só carregam depois do “Aceitar” da pessoa (components/Medicao.astro e
// Consentimento.astro). Aprovada e com alguma ferramenta no site, esta seção substitui a “Cookies e armazenamento no
// navegador” acima (que diz, com razão, que hoje não há cookies de rastreamento) e a versão da política passa a ser a
// daqui — registrar no backend: `app.cli aprovar-privacidade --unidade ambar_cafe --versao "<versao>"`.
// Até a aprovação, o texto aparece só no build de revisão (/privacidade/, marcado como rascunho).
// O texto descreve SÓ as ferramentas ligadas (secaoMedicao recebe quais estão): nada de citar ferramenta que não roda.
// Fatos conferidos no código: nada antes do consentimento, medição e publicidade separadas, eventos sem dados pessoais,
// URLs sem parâmetros no GA4 (só utm_*), máscara do Clarity nos dados da reserva, Meta sem autoConfig, GPC respeitado.
export const medicao = {
  // 2026-12-v2 APROVADA pelo responsável em 07/12/2026 (com o acréscimo do resumo da reserva no último item), para
  // GA4, Clarity e Meta Pixel. Backend: `app.cli aprovar-privacidade --unidade ambar_cafe --versao 2026-12-v2`.
  aprovada: true,
  // v2 (06/12/2026): a origem da visita saiu daqui para "Dados da reserva" da política (que virou 2026-12-v1).
  // v4 (27/12/2026): seção "Conversas pelo WhatsApp" e o prazo da cópia (a v3 é o texto da Conversions API, não publicado).
  versao: 'Versão 2026-12-v4',
  // Conversions API da Meta (backend reservas/meta_capi.py, desligada): o servidor avisa a Meta da reserva confirmada.
  // Muda o que a política diz (a origem da visita "não vai à Meta"; o IP e o navegador não saem do sistema), por isso só
  // entra no site — e o backend só pode ligar AMBAR_META_CAPI_ATIVO — depois que o responsável aprovar este texto
  // (2026-12-v3): `aprovada: true` aqui e `app.cli aprovar-privacidade --unidade ambar_cafe --versao 2026-12-v3`.
  // Até lá o texto aparece só no build de revisão, com as notas.
  capi: { aprovada: false, versao: 'Versão 2026-12-v3' },
};

export interface FerramentasLigadas { ga4: boolean; clarity: boolean; meta: boolean; capi?: boolean }

/** Frase de "Dados da reserva" que deixa de ser verdade com a Conversions API (o _fbc leva o identificador do clique). */
const ORIGEM_SEM_META = 'Esses dados não vão ao Google, à Microsoft nem à Meta.';
const ORIGEM_COM_CAPI = 'Esses dados não vão ao Google nem à Microsoft. À Meta vai só o identificador de clique de anúncio, no aviso de reserva confirmada descrito em “Cookies, medição e publicidade”, e só se você aceitou a publicidade.';

/** As seções da política com a Conversions API ligada (ou na prévia de revisão). */
export function comConversionsApi(secoes: Secao[]): Secao[] {
  return secoes.map((s) => s.id !== 'reserva-dados' ? s : {
    ...s,
    itens: s.itens.map((i) => isRevisar(i) && i.texto.includes(ORIGEM_SEM_META)
      ? revisar(i.texto.replace(ORIGEM_SEM_META, ORIGEM_COM_CAPI), 'Conversions API da Meta (versão 2026-12-v3): conferir e aprovar')
      : i),
  });
}

/** Seção “Cookies…” com as ferramentas que estão no site (todas, na prévia do build de revisão). */
export function secaoMedicao(f: FerramentasLigadas): Secao {
  const analise = f.ga4 || f.clarity;
  const escolhas = [analise && 'medição', f.meta && 'publicidade'].filter(Boolean).join(' e ');
  const empresas = [f.ga4 && 'o Google', f.clarity && 'a Microsoft', f.meta && 'a Meta'].filter((x): x is string => !!x);
  const listaEmpresas = empresas.length > 1 ? `${empresas.slice(0, -1).join(', ')} e ${empresas[empresas.length - 1]}` : empresas[0] ?? '';
  const itens: Texto[] = [
    `Usamos cookies e ferramentas de outras empresas só com a sua permissão, pedida num aviso na primeira visita. ${analise && f.meta ? 'São duas escolhas separadas — medição e publicidade —, e você pode aceitar uma sem a outra.' : `A escolha é sobre ${escolhas}.`} Sem a sua permissão, nenhuma delas é carregada.`,
  ];
  if (f.ga4) itens.push('Medição — Google Analytics 4 (Google): conta as visitas e de onde as pessoas chegam (busca do Google, Google Maps, Instagram, campanhas), as páginas vistas, o aparelho, o navegador, a cidade aproximada, a rolagem e os toques nos botões (reservar, cardápio, WhatsApp, como chegar). Grava no seu navegador os cookies _ga e _ga_…, com um número aleatório, que vencem em até 13 meses. Os sinais de publicidade e de personalização de anúncios do Google ficam desligados.');
  if (f.clarity) itens.push('Medição — Microsoft Clarity (Microsoft): mapas de calor e gravações da navegação (movimentos, toques e rolagem), para encontrar o que atrapalha o uso do site, como um botão que não responde. O nome, o telefone, o e-mail e as observações da reserva ficam mascarados e não aparecem nas gravações. Grava os cookies _clck e _clsk, que vencem em até 1 ano.');
  if (f.meta) itens.push('Publicidade — Meta Pixel (Meta Platforms): mede quantas pessoas que viram um anúncio do Âmbar no Instagram ou no Facebook visitaram o site, falaram com a gente ou reservaram, e ajuda a mostrar os anúncios a quem tem mais interesse. Grava o cookie _fbp, que vence em até 90 dias. Se você estiver conectado ao Instagram ou ao Facebook neste navegador, a Meta pode associar a visita à sua conta, conforme a política de privacidade dela.');
  // fatos conferidos em giardini_back app/modulos/reservas/meta_capi.py + api_publica.py (10/12/2026): só status
  // "confirmada" na hora do pedido, só com consentimentoMedicao, IP/User-Agent da própria requisição (não guardados),
  // _fbp/_fbc validados, event_id = o do navegador, custom_data = categoria e ambiente
  if (f.meta && f.capi) itens.push(revisar('Publicidade — API de Conversões da Meta: se você aceitou a publicidade e a sua reserva feita pelo site foi confirmada na hora, o servidor do Âmbar também avisa a Meta dessa reserva, com o mesmo código do aviso enviado pelo navegador (para não contar duas vezes). Vão nesse aviso o endereço IP e o navegador usados no pedido, os cookies _fbp e _fbc (o _fbc guarda o identificador do clique no anúncio), o ambiente e a página da reserva — nunca nome, telefone, e-mail, observações ou o código da reserva. Sem o aceite de publicidade, nada é enviado.',
    'Conversions API (versão 2026-12-v3): mesma base legal do Pixel (consentimento, art. 7º, I); conferir e aprovar antes de ligar AMBAR_META_CAPI_ATIVO'));
  itens.push(
    'O que nunca enviamos a essas ferramentas: seu nome, telefone, e-mail, observações e o código da reserva. De uma reserva feita pelo site, elas recebem só a situação, o ambiente, o número de pessoas, o dia da semana, o horário e a antecedência — sem valores.' + (f.ga4 ? ' Ao Google, os endereços das páginas vão sem parâmetros, exceto os de campanha (utm_).' : ''),
    revisar('A base legal é o seu consentimento (Lei 13.709/2018, art. 7º, I), que você pode retirar quando quiser, tão facilmente quanto deu.',
      'consentimento livre, informado e inequívoco, separado por finalidade, como recomenda o Guia de Cookies da ANPD (2022); os cookies só são gravados depois do “Aceitar”'),
    revisar(`${listaEmpresas.charAt(0).toUpperCase()}${listaEmpresas.slice(1)} ${empresas.length > 1 ? 'são empresas estrangeiras e podem' : 'é uma empresa estrangeira e pode'} tratar esses dados fora do Brasil (transferência internacional, art. 33 da lei).`,
      'conferir nos termos de cada ferramenta (Google Ads Data Processing Terms, Microsoft Products and Services DPA, Meta Data Processing Terms) o mecanismo do art. 33 — cláusulas-padrão da ANPD, Res. CD/ANPD nº 19/2024'),
    'Para mudar ou retirar a sua escolha, use o botão logo abaixo ou “Preferências de cookies”, no rodapé de cada página. A escolha fica guardada só neste navegador por 12 meses; depois, perguntamos de novo. Se o seu navegador enviar o sinal Global Privacy Control, nada disso é carregado.',
    // A origem da visita que segue com a reserva está em "Dados da reserva" (06/12/2026); o aceite de publicidade daqui é
    // o que libera o envio do identificador de clique com ela.
    'As páginas do Clube Âmbar e o painel da equipe não são medidos.',
    // resumo da reserva = lib/reservas/confirmacao.ts (código, situação, ambiente, pessoas, data, hora) e a lista de
    // reservas já medidas (lib/medicao/eventos.ts), ambos no sessionStorage da aba
    'Ficam também só no seu navegador a escolha “pausar animações”, a sua escolha de cookies, durante a visita, de onde você chegou ao site (guardado na própria aba e apagado quando você a fecha) e, até você fechar a aba, o resumo da reserva que acabou de fazer (sem nome, telefone ou e-mail), para mostrar a confirmação. O que você digita na reserva não fica guardado no navegador.',
  );
  return { id: 'cookies', titulo: 'Cookies, medição e publicidade', itens };
}
