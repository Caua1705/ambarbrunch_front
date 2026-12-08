# Pendências de medição (registradas em 07/12/2026)

Duas lacunas **conhecidas e aceitas** na ativação de GA4, Clarity e Meta Pixel. Uma não depende da outra. Nenhuma
foi resolvida em 07/12, e as duas aguardam decisão do dono.

---

## Pendência 1: compras do Rapidex (delivery da Roll) não são medidas

**Situação hoje.** Conferido em 07/12 no contrato do painel do Rapidex, no banco do Rapidex (só leitura) e no
Gerenciador de Eventos da Meta:

- O Rapidex aceita **um Meta Pixel por loja** (`meta_pixel_id`). Com ele, manda o `Purchase` do pedido pago pelo
  navegador e, com um token, também pelo servidor (Conversions API, deduplicado por `event_id`; o pedido guarda o
  `_fbp`).
- A loja **Roll está sem Pixel**.
- O Rapidex **não tem GA4** e **não guarda `utm_*`** no pedido.
- Na conta de anúncios do Âmbar aparecem os conjuntos de dados “Rapidex” e “Rapidex Marketing”. Eles são do próprio
  Rapidex, e **nada indica** que recebam as compras da Roll. Não presumir.

**Consequência.** Nenhuma venda da Roll aparece no GA4, na Meta ou no Marketing por origem. O site do Âmbar mede só o
**clique** em “Pedir pelo WhatsApp da Roll” (`click_roll_whatsapp` no GA4, `Contact` com `content_category: roll`
na Meta). Isso é intenção de compra, não venda.

**Para resolver, o dono decide:**

1. Criar um **conjunto de dados próprio da Roll** na Meta, sem reaproveitar o `1493865532724280` das reservas.
2. Cadastrar esse ID como `meta_pixel_id` da loja Roll no Rapidex. Opcionalmente, cadastrar também o token da CAPI.
3. Conferir se o aviso de cookies e a política de privacidade **do Rapidex** cobrem o Pixel na loja. O aviso do site
   do Âmbar não vale lá.
4. Validar com um pedido de teste: `Purchase` com valor e `event_id`, uma vez só.

Origem (UTM) do pedido e GA4 no Rapidex dependem de o Rapidex passar a suportar isso. Hoje ele não suporta.

---

## Pendência 2: reserva pendente que a equipe confirma depois não vira conversão no GA4/Meta

**Situação hoje.**

- O site mede o que a API responde **na hora**:
  - confirmada → `reservation_confirmed` no GA4 e `Schedule` na Meta;
  - pendente → só `reservation_pending` no GA4, que **não** é evento-chave, e nada à Meta.
- Quando a equipe aprova a pendente no painel, o navegador da pessoa já foi embora. Nada é enviado ao GA4 nem à Meta.
- **Onde a aprovação aparece:** no **Marketing do painel**. Ele conta “confirmadas” pelo status atual da reserva no
  backend (`relatorios.v_reservas_origem_dia`), com a origem gravada em `reservas_atribuicao`.
- Hoje **nenhum ambiente exige aprovação** (`/reservas/config`; `exige_aprovacao = false` nos quatro). O caso só
  acontece se isso mudar.

**Consequência.** Se a aprovação for ligada em algum ambiente, as reservas desse ambiente ficam subcontadas no GA4 e na
Meta. O número certo de confirmadas é o do Marketing do painel.

**Opções futuras, nenhuma feita:**

- **Meta:** enviar pela Conversions API, pelo backend, o `Schedule` no momento da aprovação. Isso exige:
  - o token da CAPI, só no servidor;
  - o consentimento de publicidade gravado com a reserva (o site já envia `consentimentoMedicao`);
  - um `event_id` estável;
  - não mandar telefone nem e-mail com hash sem revisar a política.
- **GA4:** enviar `reservation_confirmed` pelo Measurement Protocol no momento da aprovação. Exige guardar o
  `client_id` do GA4 com a reserva, o que é um dado novo a declarar na política.
- **Sem mudança técnica:** ler as pendentes aprovadas só no Marketing do painel. Esta é a recomendação enquanto nenhum
  ambiente exigir aprovação.
