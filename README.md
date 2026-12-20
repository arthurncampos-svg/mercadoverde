# Mercado Verde — Loja Laboratório (v2: com banco de dados)

Loja de teste para aprender como uma loja funciona: vitrine, carrinho,
**cadastro e login de usuários**, checkout que **grava o pedido num banco
de dados** e um **usuário admin** que enxerga todos os pedidos.

> ⚠️ **É um laboratório.** O pagamento continua simulado — nenhum valor é
> cobrado. Mas cadastro, login e pedidos agora são de verdade, guardados
> no banco. Não divulgue como loja real até ligar um provedor de
> pagamento (veja o final deste guia).

## Como funciona (arquitetura em linguagem simples)

```
navegador  ──►  Cloudflare Worker  ──►  banco D1 (SQLite)
(página)        (src/worker.js)         (tabelas: usuarios,
                                         sessoes, pedidos)
```

- A **página** (index.html + app.js) mostra a vitrine e o carrinho, e
  conversa com o servidor por rotas `/api/...`.
- A **Worker** é o servidor: confere senha, cria sessão, recalcula o
  total do pedido (não confia no valor que o navegador manda) e grava
  no banco. Ela também serve os arquivos da página.
- O **D1** é o banco SQLite da Cloudflare, gratuito no plano free.
- **Senha**: guardada só como hash PBKDF2 com salt — nunca em texto puro.
- **Sessão**: cookie `HttpOnly` com token aleatório; no banco fica só o
  hash do token, válido por 7 dias. "Sair" apaga a sessão do banco.

## Arquivos

| Arquivo          | O que é                                                        |
| ---------------- | -------------------------------------------------------------- |
| `index.html`     | A página: vitrine, carrinho, conta, checkout, pedidos          |
| `style.css`      | O visual (responsivo, mobile primeiro)                         |
| `produtos.js`    | Produtos da **vitrine** (nome, preço, descrição)               |
| `app.js`         | Lógica no navegador: carrinho, login, pedidos                  |
| `src/worker.js`  | **O servidor**: API de cadastro/login/pedidos                  |
| `src/catalogo.js`| Preços **oficiais** no servidor (cópia de produtos.js!)        |
| `schema.sql`     | Criação das tabelas do banco                                   |
| `wrangler.toml`  | Configuração da Worker + ligação com o banco D1                |
| `README.md`      | Este guia                                                      |

> 💡 Ao trocar produtos/preços, edite **produtos.js E src/catalogo.js**
> (a vitrine e o servidor precisam concordar).

## Passo a passo para colocar no ar

Você precisa do Node instalado e da ferramenta da Cloudflare, o
**wrangler** (não precisa instalar global: `npx wrangler` baixa e roda).

### 1. Criar o banco D1

```bash
npx wrangler login                 # abre o navegador para autorizar
npx wrangler d1 create mercadoverde
```

O comando mostra um `database_id`. **Cole esse id no `wrangler.toml`**,
na linha `database_id = "COLE_AQUI_O_DATABASE_ID_DO_D1"`, substituindo o
texto entre aspas. (Também dá para criar pelo painel:
dash.cloudflare.com → Storage & Databases → D1.)

### 2. Criar as tabelas

```bash
npx wrangler d1 execute mercadoverde --remote --file=schema.sql
```

### 3. Criar o segredo de setup e o usuário admin

O admin é criado **uma única vez**, protegido por um segredo que só você
conhece. Invente uma frase longa e aleatória (ex.: gerada num gerenciador
de senhas) e cadastre como segredo da Worker — ele **nunca** vai para o
GitHub:

```bash
npx wrangler secret put SETUP_TOKEN   # cole o segredo quando pedir
```

Depois de publicar (passo 4), crie o admin chamando a rota de setup uma
vez (troque os valores pelos seus; use uma senha forte, só sua):

```bash
curl -X POST https://mercadoverde.arthur-ncampos.workers.dev/api/setup-admin \
  -H "Content-Type: application/json" \
  -d '{"token":"SEU_SEGREDO","nome":"Arthur","email":"seu@email.com","senha":"SUA_SENHA_FORTE"}'
```

Se responder `{"usuario":{...,"papel":"admin"}}`, deu certo. A partir daí
a rota se recusa a criar outro admin, mesmo com o token certo. Depois
disso você pode apagar o segredo: `npx wrangler secret delete SETUP_TOKEN`.

### 4. Publicar

Se o repositório já está conectado na Cloudflare (deploy automático a
cada push), basta commitar e dar push — incluindo o `wrangler.toml` com
o `database_id` preenchido (o id do banco não é segredo). Senão:

```bash
npx wrangler deploy
```

### 5. Testar

1. Abra o site, clique em **Entrar → Cadastre-se**, crie uma conta de
   cliente e faça um pedido de teste.
2. Em **Meus pedidos** (topo), o pedido aparece com número real.
3. Saia, entre com a conta **admin** e clique em **Pedidos (admin)**:
   todos os pedidos, com comprador, itens, total e data.

## Testar no seu computador (sem publicar)

```bash
npx wrangler d1 execute mercadoverde --local --file=schema.sql
# crie um arquivo .dev.vars com:  SETUP_TOKEN=segredo-de-teste-local
npx wrangler dev
```

Abra o endereço que ele mostrar (geralmente http://localhost:8787).
O banco local é separado do banco de verdade. O `.dev.vars` está no
`.gitignore` — segredo local também não vai para o GitHub.

## Como trocar os produtos

Edite a lista em `produtos.js` (vitrine) **e** os preços em
`src/catalogo.js` (servidor, em centavos: `4990` = R$ 49,90). Salve,
faça push e pronto.

## Como ligar pagamento de verdade depois

Hoje o botão de pagar é **simulado** (mas o pedido já grava no banco).
No `app.js` existe a constante `LINK_PAGAMENTO` vazia. Opções no Brasil:

1. **Link de pagamento (Mercado Pago)** — valor fixo, um produto por vez.
2. **Pix via provedor** (Mercado Pago, Efí, Asaas) — QR Code por pedido,
   no valor exato; a Worker que já existe é o backend para isso, e o
   webhook do provedor confirma o pagamento e muda o status do pedido.
3. **Stripe** — checkout hospedado; bom para cartão.

> 🔒 **Regra de ouro:** nunca colete número de cartão no seu próprio site,
> e nunca cole chave secreta em código que vai para o GitHub — segredo
> mora em `wrangler secret` ou no painel da Cloudflare.

## Limitações honestas deste laboratório

- **Sem pagamento real** — checkout simulado, nenhum valor cobrado.
- **Sem verificação de e-mail** — qualquer pessoa cadastra qualquer e-mail.
- **Sem recuperação de senha** — esqueceu, só mexendo no banco na mão.
- **Sem limite de tentativas (rate limit)** no login — numa loja real,
  isso é obrigatório contra força bruta.
- **Sem estoque, frete ou cupom** — o total é a soma dos produtos.
- **Produtos duplicados** em produtos.js e src/catalogo.js (manual).

Mesmo assim, o esqueleto agora é o de uma loja de verdade:
vitrine → conta → carrinho → pedido gravado → admin enxergando tudo.
O próximo degrau natural é o pagamento via Pix com webhook.
