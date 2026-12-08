# Links comerciais com UTM — Instagram, bio, Stories, Reels e campanhas (07/12/2026)

Os links abaixo são lidos em dois lugares:

- **GA4**: origem e mídia da visita, pelos `utm_*` da página de entrada. O site manda ao Google só o caminho e os `utm_*`.
- **Marketing do painel**: reservas por origem, gravadas pelo backend em `reservas_atribuicao` (0047). Vale só para a
  reserva feita no site.

A tabela "O que o Marketing mostra" segue a regra fixa de `app/modulos/reservas/atribuicao.py` (`classificar`).

## Regras de escrita

- Use sempre **minúsculas, sem acento e sem espaço**, com `_` no lugar do espaço. "Instagram" e "instagram" viram
  duas origens diferentes no GA4.
- `utm_source` diz **onde** o link estava: `instagram`, `facebook`, `google`, `whatsapp`.
- `utm_medium` diz **que tipo** de link era. Ele decide a coluna do Marketing:
  - orgânicos: `bio`, `stories`, `reels`, `post`;
  - anúncios: `paid_social`.
- `utm_campaign` é o tema e o mês, como `brunch_2026_12` ou `natal_2026`. Mantenha o mesmo nome em todas as peças da
  mesma ação.
- `utm_content` diferencia as peças, como `story_cardapio_1` ou `reels_lounge`.
- Prefira o link que leva **direto à página de reserva** (`/reservar/`) quando o objetivo é reservar.

## Links prontos

Base: `https://ambarbrunch.com`.

| Onde | Link | Marketing mostra |
| --- | --- | --- |
| Bio do Instagram (página inicial) | `https://ambarbrunch.com/?utm_source=instagram&utm_medium=bio&utm_campaign=perfil` | social |
| Bio, botão "Reservar" | `https://ambarbrunch.com/reservar/?utm_source=instagram&utm_medium=bio&utm_campaign=perfil&utm_content=reservar` | social |
| Bio, cardápio | `https://ambarbrunch.com/cardapio/?utm_source=instagram&utm_medium=bio&utm_campaign=perfil&utm_content=cardapio` | social |
| Stories, reserva (dezembro) | `https://ambarbrunch.com/reservar/?utm_source=instagram&utm_medium=stories&utm_campaign=reservas_2026_12&utm_content=story_reservar` | social |
| Stories, cardápio (dezembro) | `https://ambarbrunch.com/cardapio/?utm_source=instagram&utm_medium=stories&utm_campaign=reservas_2026_12&utm_content=story_cardapio` | social |
| Stories, eventos (dezembro) | `https://ambarbrunch.com/eventos/?utm_source=instagram&utm_medium=stories&utm_campaign=eventos_2026_12&utm_content=story_eventos` | social |
| Reels (dezembro), pelo Story ou figurinha que repete o Reels | `https://ambarbrunch.com/reservar/?utm_source=instagram&utm_medium=reels&utm_campaign=reservas_2026_12&utm_content=reels_reservar` | social |
| Facebook, post (dezembro) | `https://ambarbrunch.com/?utm_source=facebook&utm_medium=post&utm_campaign=reservas_2026_12` | social |
| Google, Perfil da Empresa (botão "Site") | `https://ambarbrunch.com/?utm_source=google&utm_medium=organic&utm_campaign=perfil_empresa` | busca orgânica |
| Google, Perfil da Empresa ("Reservar") | `https://ambarbrunch.com/reservar/?utm_source=google&utm_medium=organic&utm_campaign=perfil_empresa&utm_content=reservar` | busca orgânica |
| Google, Perfil da Empresa ("Cardápio") | `https://ambarbrunch.com/cardapio/?utm_source=google&utm_medium=organic&utm_campaign=perfil_empresa&utm_content=cardapio` | busca orgânica |

Bio e Perfil da Empresa são **fixos**: não mudam de mês. Nos Stories, Reels e posts, troque só o mês em
`utm_campaign` (por exemplo, `reservas_2027_01`). Para uma ação com tema próprio, use o tema no lugar de `reservas`,
como `natal_2026`. Mude `utm_content` para separar peças da mesma ação, por exemplo `story_reservar_2`.

O Reels não tem link clicável na legenda. Use a bio, um Story que repete o Reels ou a figurinha de link.

### Campanhas pagas na Meta (Gerenciador de Anúncios)

No anúncio, o campo **Parâmetros de URL** (em "Rastreamento") recebe a linha abaixo. A Meta troca cada `{{…}}` pelo
valor real:

```
utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&utm_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}
```

URL do site no anúncio: `https://ambarbrunch.com/reservar/`. Use `https://ambarbrunch.com/eventos/` em campanhas de
eventos.

O que cada parâmetro faz:

- `{{site_source_name}}` vira `ig`, `fb`, `msg` ou `an`.
- `utm_medium=paid_social` marca o anúncio como **pago** no Marketing, mesmo sem consentimento.
- Os ids de campanha, conjunto e anúncio vão para o backend (`campanha_id`, `conjunto_id` e `anuncio_id`), nunca para
  as ferramentas.

Escreva os **nomes** das campanhas e dos anúncios como `utm_campaign`: minúsculas, sem acento, com `_`. É o nome que
aparece no GA4.

Uma campanha "Clique para o WhatsApp" não passa pelo site. Ela não gera visita, `utm` nem reserva no site, e só aparece
nos relatórios da Meta e no atendimento.

## O que o Marketing mostra (regra fixa, na ordem)

1. Tem `gclid`, `gbraid`, `wbraid` ou `msclkid` (clique de anúncio do Google ou da Microsoft): **pago**.
2. Tem `fbclid` junto de `utm_medium` pago ou de id de anúncio: **pago**.
3. `utm_medium` é pago (`paid_social`, `cpc`, `ads`…): **pago**.
4. Tem id de anúncio: **pago**.
5. `utm_medium` é `email`: **email**.
6. `utm_medium` é `bio`, `stories`, `reels`, `post` ou `social`: **social**.
7. `utm_medium` é `organic` ou `seo`: **busca orgânica**.
8. Outro `utm_*`: **social**, se a fonte for instagram, facebook, ig ou fb sem `utm_medium`. Senão, **campanha**.
9. Só `fbclid`, sem UTM: **social** (07/12/2026). A Meta põe o `fbclid` também em link orgânico, então ele sozinho não
   prova anúncio.
10. Só o domínio de quem indicou: o Google vira **busca orgânica**, uma rede social vira **social** e outro domínio vira
    **referência**.
11. Nada disso: **direto**. Sem dado nenhum: **sem dado**. Origem nunca é inventada.

Ids de clique (`fbclid`, `gclid`…) só são guardados com o consentimento de **publicidade** dado no aviso. Sem ele, o
backend os descarta. A classificação também sai sem eles: por isso o `utm_medium` é o que garante a coluna certa.

## A conferir na 1ª semana

- O Instagram pode **acrescentar os próprios parâmetros** ao link da bio, como `utm_source=ig`, `utm_medium=social` e
  `utm_content=link_in_bio`. Se isso acontecer, o Marketing continua mostrando **social**, mas o `utm_content` pode
  trocar.
- Para conferir, clique uma vez no link da bio pelo app e veja a origem gravada na reserva de teste ou no Tempo real do
  GA4.

## Rapidex (delivery da Roll) não entra aqui

Estes links medem **o site do Âmbar e as reservas**. A loja do Rapidex é outro sistema, com outro domínio, e não usa
nada disto.

Conferido em 07/12/2026, no contrato do painel do Rapidex e no banco do Rapidex, só leitura:

- O Rapidex aceita um **Meta Pixel por loja** (`meta_pixel_id`). Ele manda o `Purchase` do pedido pago pelo navegador
  e, com um token, também pelo servidor (Conversions API, deduplicado por `event_id`). O pedido guarda só o `_fbp`.
- A loja **Roll está sem Pixel**.
- O Rapidex **não tem GA4** nem guarda `utm_*` no pedido.

Hoje, então, **nenhuma compra do Rapidex é medida**: nem no GA4, nem na Meta, nem no Marketing por origem. Um UTM no
link do Rapidex não chega a lugar nenhum nosso.

O site do Âmbar mede só o **clique** em "Pedir pelo WhatsApp da Roll" (`click_roll_whatsapp` / `Contact roll`). Isso é
intenção, não venda.

Para medir compras da Roll seria preciso:

- pôr um Pixel na loja Roll, de preferência um **conjunto de dados próprio da Roll**, para não misturar com as reservas
  do Âmbar;
- conferir se o aviso de cookies e a política do Rapidex cobrem o Pixel.

Isso é decisão do dono e depende do Rapidex, não deste site.

Pendência registrada à parte: [`PENDENCIAS-MEDICAO.md`](PENDENCIAS-MEDICAO.md) (pendência 1).
