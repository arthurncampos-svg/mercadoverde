// ============================================================
// Loja Laboratório — lógica da loja (vitrine, carrinho, checkout)
// Sem framework e sem build: é só abrir o index.html.
// Os produtos ficam em produtos.js.
// ============================================================

// ------------------------------------------------------------
// PAGAMENTO REAL (integração futura) — ponto único
// ------------------------------------------------------------
// Hoje a loja roda em MODO SIMULADO: o botão de pagar apenas
// confirma o pedido na tela, sem cobrar nada.
//
// Para cobrar de verdade depois, o caminho mais simples no
// Brasil é um LINK DE PAGAMENTO de um provedor (ex.: Mercado
// Pago ou Stripe): você cria o link no painel do provedor e
// cola o endereço aqui. Com a constante preenchida, o botão
// "Pagar" passa a redirecionar o comprador para a página
// segura do provedor, onde ele paga com Pix ou cartão.
//
// IMPORTANTE: nunca colete número de cartão neste site.
// Quem coleta e processa o cartão é o provedor de pagamento,
// na página dele. Veja o README.md para as opções.
const LINK_PAGAMENTO = ""; // ex.: "https://link.mercadopago.com.br/sualoja"

// ------------------------------------------------------------
// Estado do carrinho
// ------------------------------------------------------------
// O carrinho é um objeto { idDoProduto: quantidade }.
// Ele é salvo no localStorage do navegador, então continua
// lá se a pessoa fechar e reabrir a página.
const CHAVE_CARRINHO = "loja-laboratorio-carrinho";
let carrinho = carregarCarrinho();

function carregarCarrinho() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_CARRINHO)) || {};
  } catch {
    return {}; // se algo estiver corrompido, começa vazio
  }
}

function salvarCarrinho() {
  localStorage.setItem(CHAVE_CARRINHO, JSON.stringify(carrinho));
}

// ------------------------------------------------------------
// Utilidades
// ------------------------------------------------------------

// Formata um número como preço em reais: 49.9 -> "R$ 49,90"
const formatarPreco = (valor) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Busca um produto pelo id na lista de produtos.js
const buscarProduto = (id) => PRODUTOS.find((p) => p.id === id);

// Soma total do carrinho em reais
function totalCarrinho() {
  return Object.entries(carrinho).reduce((soma, [id, quantidade]) => {
    const produto = buscarProduto(id);
    return produto ? soma + produto.preco * quantidade : soma;
  }, 0);
}

// Quantidade total de itens (para o contador no topo)
function quantidadeTotal() {
  return Object.values(carrinho).reduce((soma, q) => soma + q, 0);
}

// ------------------------------------------------------------
// Vitrine: monta um card para cada produto de produtos.js
// ------------------------------------------------------------
function montarVitrine() {
  const vitrine = document.getElementById("vitrine");
  vitrine.innerHTML = "";

  for (const produto of PRODUTOS) {
    const card = document.createElement("article");
    card.className = "card";
    card.innerHTML = `
      <h3></h3>
      <p class="descricao"></p>
      <p class="preco">${formatarPreco(produto.preco)}</p>
      <button class="botao-primario" type="button">Adicionar ao carrinho</button>
    `;
    // textContent (em vez de innerHTML) para nome/descrição:
    // assim, mesmo que o texto tenha < ou >, ele aparece como texto.
    card.querySelector("h3").textContent = produto.nome;
    card.querySelector(".descricao").textContent = produto.descricao;
    card.querySelector("button").addEventListener("click", () => {
      adicionarAoCarrinho(produto.id);
      abrirCarrinho(); // mostra o painel para a pessoa ver que entrou
    });
    vitrine.appendChild(card);
  }
}

// ------------------------------------------------------------
// Carrinho: adicionar, mudar quantidade, remover, desenhar
// ------------------------------------------------------------
function adicionarAoCarrinho(id) {
  carrinho[id] = (carrinho[id] || 0) + 1;
  salvarCarrinho();
  desenharCarrinho();
}

function mudarQuantidade(id, delta) {
  carrinho[id] = (carrinho[id] || 0) + delta;
  if (carrinho[id] <= 0) delete carrinho[id]; // zero = sai do carrinho
  salvarCarrinho();
  desenharCarrinho();
}

function removerDoCarrinho(id) {
  delete carrinho[id];
  salvarCarrinho();
  desenharCarrinho();
}

function desenharCarrinho() {
  const lista = document.getElementById("lista-carrinho");
  const vazio = quantidadeTotal() === 0;

  document.getElementById("contador-carrinho").textContent = quantidadeTotal();
  document.getElementById("carrinho-vazio").hidden = !vazio;
  document.getElementById("carrinho-rodape").hidden = vazio;
  document.getElementById("total-carrinho").textContent =
    formatarPreco(totalCarrinho());

  lista.innerHTML = "";
  for (const [id, quantidade] of Object.entries(carrinho)) {
    const produto = buscarProduto(id);
    if (!produto) continue; // produto saiu do catálogo: ignora

    const item = document.createElement("li");
    item.className = "item-carrinho";
    item.innerHTML = `
      <div class="item-cabecalho">
        <span class="item-nome"></span>
        <span class="item-subtotal">${formatarPreco(produto.preco * quantidade)}</span>
      </div>
      <div class="item-preco-unitario">${formatarPreco(produto.preco)} cada</div>
      <div class="item-controles">
        <button class="botao-quantidade" type="button" data-acao="menos"
                aria-label="Diminuir quantidade de ${produto.nome}">−</button>
        <span aria-label="Quantidade">${quantidade}</span>
        <button class="botao-quantidade" type="button" data-acao="mais"
                aria-label="Aumentar quantidade de ${produto.nome}">+</button>
        <button class="botao-remover" type="button">Remover</button>
      </div>
    `;
    item.querySelector(".item-nome").textContent = produto.nome;
    item.querySelector('[data-acao="menos"]')
      .addEventListener("click", () => mudarQuantidade(id, -1));
    item.querySelector('[data-acao="mais"]')
      .addEventListener("click", () => mudarQuantidade(id, +1));
    item.querySelector(".botao-remover")
      .addEventListener("click", () => removerDoCarrinho(id));
    lista.appendChild(item);
  }
}

// ------------------------------------------------------------
// Painel do carrinho: abrir e fechar
// ------------------------------------------------------------
function abrirCarrinho() {
  document.getElementById("painel-carrinho").hidden = false;
  document.getElementById("fundo-carrinho").hidden = false;
  document.getElementById("botao-carrinho").setAttribute("aria-expanded", "true");
  document.getElementById("botao-fechar-carrinho").focus();
}

function fecharCarrinho() {
  document.getElementById("painel-carrinho").hidden = true;
  document.getElementById("fundo-carrinho").hidden = true;
  document.getElementById("botao-carrinho").setAttribute("aria-expanded", "false");
  document.getElementById("botao-carrinho").focus();
}

// ------------------------------------------------------------
// Checkout: resumo + dados do comprador + pagamento
// ------------------------------------------------------------
function mostrarCheckout() {
  fecharCarrinho();

  // Monta o resumo a partir do carrinho atual
  const resumo = document.getElementById("resumo-itens");
  resumo.innerHTML = "";
  for (const [id, quantidade] of Object.entries(carrinho)) {
    const produto = buscarProduto(id);
    if (!produto) continue;
    const linha = document.createElement("li");
    const nome = document.createElement("span");
    nome.textContent = `${produto.nome} × ${quantidade}`;
    const valor = document.createElement("span");
    valor.textContent = formatarPreco(produto.preco * quantidade);
    linha.append(nome, valor);
    resumo.appendChild(linha);
  }
  document.getElementById("resumo-total").textContent =
    formatarPreco(totalCarrinho());

  // Se houver link de pagamento real, o botão muda de papel
  if (LINK_PAGAMENTO) {
    document.getElementById("botao-pagar").textContent = "Pagar";
    document.getElementById("nota-pagamento").textContent =
      "Você será redirecionado para a página segura do provedor de pagamento.";
  }

  document.getElementById("confirmacao").hidden = true;
  const checkout = document.getElementById("checkout");
  checkout.hidden = false;
  checkout.scrollIntoView({ behavior: "smooth" });
  document.getElementById("campo-nome").focus();
}

function finalizarPedido(evento) {
  evento.preventDefault(); // impede o envio normal do formulário

  const nome = document.getElementById("campo-nome").value.trim();
  const email = document.getElementById("campo-email").value.trim();
  const erro = document.getElementById("erro-checkout");

  // Validação simples (o navegador também valida type="email")
  if (!nome || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    erro.textContent = "Preencha seu nome e um e-mail válido para continuar.";
    erro.hidden = false;
    return;
  }
  erro.hidden = true;

  // --- Pagamento real: redireciona para o provedor ---
  if (LINK_PAGAMENTO) {
    window.location.href = LINK_PAGAMENTO;
    return;
  }

  // --- Pagamento simulado (modo laboratório) ---
  // Gera um número de pedido fictício, mostra a confirmação
  // e limpa o carrinho. Nenhum dado sai do navegador.
  const numeroPedido =
    "LAB-" + Math.random().toString(36).slice(2, 8).toUpperCase();
  const total = formatarPreco(totalCarrinho());

  document.getElementById("confirmacao-texto").textContent =
    `Obrigado, ${nome}! Pedido ${numeroPedido} no valor de ${total} ` +
    `confirmado (pagamento simulado — nenhum valor foi cobrado). ` +
    `Numa loja real, o comprovante iria para ${email}.`;

  carrinho = {};
  salvarCarrinho();
  desenharCarrinho();

  document.getElementById("checkout").hidden = true;
  const confirmacao = document.getElementById("confirmacao");
  confirmacao.hidden = false;
  confirmacao.scrollIntoView({ behavior: "smooth" });
}

// ------------------------------------------------------------
// Liga os botões e desenha a tela inicial
// ------------------------------------------------------------
document.getElementById("botao-carrinho")
  .addEventListener("click", abrirCarrinho);
document.getElementById("botao-fechar-carrinho")
  .addEventListener("click", fecharCarrinho);
document.getElementById("fundo-carrinho")
  .addEventListener("click", fecharCarrinho);
document.addEventListener("keydown", (evento) => {
  if (evento.key === "Escape") fecharCarrinho();
});
document.getElementById("botao-finalizar")
  .addEventListener("click", mostrarCheckout);
document.getElementById("form-checkout")
  .addEventListener("submit", finalizarPedido);
document.getElementById("botao-voltar").addEventListener("click", () => {
  document.getElementById("checkout").hidden = true;
});
document.getElementById("botao-continuar").addEventListener("click", () => {
  document.getElementById("confirmacao").hidden = true;
  window.scrollTo({ top: 0, behavior: "smooth" });
});

montarVitrine();
desenharCarrinho();
