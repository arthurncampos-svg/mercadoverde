# Loja Laboratório

Site de teste para aprender como uma loja funciona: vitrine de produtos,
carrinho de compras e checkout. É um site **estático** (HTML + CSS + JS puro,
sem framework e sem build), feito para hospedar na **Cloudflare Pages**.

> ⚠️ **É um laboratório.** O pagamento é simulado — nenhum valor é cobrado,
> nenhum pedido é registrado em servidor nenhum. Não divulgue como loja real
> até ligar um provedor de pagamento de verdade (veja abaixo).

## Arquivos

| Arquivo        | O que é                                                              |
| -------------- | -------------------------------------------------------------------- |
| `index.html`   | A página: vitrine, painel do carrinho, checkout e confirmação        |
| `style.css`    | O visual (responsivo, mobile primeiro)                               |
| `produtos.js`  | **A lista de produtos** — é aqui que você edita nome, preço e texto  |
| `app.js`       | A lógica: carrinho, quantidades, total, checkout e pagamento         |
| `README.md`    | Este guia                                                            |

## Como testar no seu computador

**Jeito rápido:** abra o `index.html` com dois cliques no navegador.
Funciona porque não há build nem servidor envolvido.

**Jeito mais parecido com o site publicado** (servidor local simples).
Na pasta do projeto, rode um destes e abra o endereço que ele mostrar:

```bash
# Se tiver Python:
python -m http.server 8000
# depois abra http://localhost:8000

# Se tiver Node:
npx serve .
```

Teste o fluxo completo: adicionar produtos → abrir o carrinho → mudar
quantidades → finalizar compra → preencher nome e e-mail → pagar (simulado)
→ ver a confirmação com número de pedido. Repare que o carrinho **sobrevive
a fechar e reabrir a página** (fica salvo no `localStorage` do navegador).

## Como trocar os produtos

Abra o `produtos.js` e edite a lista `PRODUTOS`. Cada produto tem:

- `id` — identificador único, sem espaços (ex.: `"ebook-financas"`)
- `nome` — nome na vitrine
- `preco` — preço em reais com ponto nos centavos (`49.90` = R$ 49,90)
- `descricao` — uma frase curta

Para adicionar, copie um bloco `{ ... }` e cole abaixo separando com vírgula.
Para remover, apague o bloco. Salve e recarregue a página — pronto.

## Como publicar na Cloudflare Pages

### Opção A — upload direto da pasta (mais rápido para testar)

1. Entre em [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages**.
2. **Create** → aba **Pages** → **Upload assets**.
3. Dê um nome ao projeto (ex.: `loja-laboratorio`) — o endereço fica
   `loja-laboratorio.pages.dev`.
4. Arraste a pasta `loja-laboratorio` (ou o `.zip` dela) e clique em
   **Deploy site**.
5. Para atualizar depois: abra o projeto → **Create new deployment** e
   suba a pasta de novo.

### Opção B — via Git (melhor para evoluir o projeto)

1. Suba esta pasta para um repositório no GitHub.
2. Na Cloudflare: **Workers & Pages** → **Create** → **Pages** →
   **Connect to Git** e escolha o repositório.
3. Configuração de build: **nenhuma** — deixe o comando de build vazio e o
   diretório de saída como `/` (a raiz), porque o site já está pronto.
4. **Save and Deploy**. A partir daí, cada `git push` publica sozinho.

Depois, se quiser, dá para ligar um domínio ou subdomínio seu
(ex.: `loja.seudominio.com.br`) nas configurações do projeto em
**Custom domains**.

## Como ligar pagamento de verdade depois

Hoje o botão de pagar é **simulado**. No `app.js` existe uma constante
`LINK_PAGAMENTO` vazia — é o ponto único de integração. As opções reais
no Brasil, da mais simples para a mais completa:

1. **Link de pagamento (Mercado Pago)** — no painel do Mercado Pago você
   cria um link de cobrança (aceita Pix e cartão) e cola o endereço na
   constante `LINK_PAGAMENTO`. O botão passa a redirecionar o comprador
   para a página segura do Mercado Pago. Limitação: o link tem valor fixo,
   então funciona bem para **um produto por vez**, não para um carrinho
   com total variável.
2. **Pix via provedor** — provedores como Mercado Pago, Efí (Gerencianet)
   ou Asaas geram um QR Code Pix por pedido, no valor exato do carrinho.
   Isso já exige um pequeno backend (ex.: uma Cloudflare Worker) para criar
   a cobrança e receber a confirmação do pagamento via webhook.
3. **Stripe** — checkout hospedado da Stripe, também com backend para criar
   a sessão de pagamento. Bom para cartão; para Pix, o Mercado Pago costuma
   ser o caminho mais direto no Brasil.

> 🔒 **Regra de ouro:** nunca colete número de cartão no seu próprio site.
> Quem coleta e processa o cartão é o provedor, na página dele. Isso é
> exigência de segurança (PCI) e te livra de uma responsabilidade enorme.

Quando for ligar de verdade, o passo natural é: criar a conta no provedor,
gerar o link ou as chaves de API **no painel dele** (nunca cole chave
secreta em código de site estático — ela ficaria visível para qualquer
visitante) e, para carrinho com total variável, adicionar uma
Cloudflare Worker como backend mínimo.

## Limitações deste laboratório

- **Sem pagamento real** — checkout simulado, nenhum valor cobrado.
- **Sem registro de pedidos** — o número de pedido é fictício e some ao
  fechar a página; nenhum e-mail é enviado.
- **Sem estoque, sem frete, sem cupom** — o total é só a soma dos produtos.
- **Preços moram no navegador** — como tudo roda no cliente, uma pessoa
  técnica consegue adulterar o total exibido. Numa loja real, quem calcula
  e confere o valor é o servidor/provedor, nunca o navegador do comprador.
- **Sem confirmação automática** — não há webhook nem verificação de que
  um pagamento caiu; isso vem junto com o provedor + backend.

Mesmo assim, o esqueleto é o de uma loja de verdade: vitrine → carrinho →
checkout → provedor de pagamento. O laboratório serve para entender esse
fluxo e testar produtos/preços antes de investir na parte séria.
