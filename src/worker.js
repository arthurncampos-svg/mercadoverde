// ============================================================
// Mercado Verde — Worker (o "servidor" da loja)
// ============================================================
// Arquitetura em uma frase:
//   navegador -> esta Worker -> banco D1 (SQLite)
//
// - Rotas /api/* são respondidas aqui (cadastro, login,
//   pedidos). O resto são os arquivos estáticos da raiz,
//   servidos pela própria Cloudflare (ver wrangler.toml).
// - Senhas: hash PBKDF2 com salt aleatório (Web Crypto).
//   Nunca guardamos a senha em texto puro.
// - Sessão: token aleatório num cookie HttpOnly; no banco
//   fica só o hash do token, com prazo de validade.
// - Pedidos: o total é RECALCULADO aqui a partir de
//   src/catalogo.js. O valor que o navegador manda é ignorado.

import { CATALOGO } from "./catalogo.js";

const ITERACOES_PBKDF2 = 100_000; // custo do hash da senha
const DURACAO_SESSAO_SEGUNDOS = 7 * 24 * 60 * 60; // 7 dias
const NOME_COOKIE = "sessao";

// ------------------------------------------------------------
// Utilidades de resposta
// ------------------------------------------------------------
function json(dados, status = 200, cabecalhosExtras = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cabecalhosExtras },
  });
}
const erro = (mensagem, status) => json({ erro: mensagem }, status);

// ------------------------------------------------------------
// Criptografia (Web Crypto, já vem na Worker)
// ------------------------------------------------------------
const codificador = new TextEncoder();

function bytesParaHex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function hexParaBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  return bytes;
}

// Hash da senha com PBKDF2 + salt aleatório por usuário.
// Formato guardado: pbkdf2$<iteracoes>$<saltHex>$<hashHex>
async function gerarHashSenha(senha) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const chave = await crypto.subtle.importKey("raw", codificador.encode(senha), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERACOES_PBKDF2 },
    chave, 256,
  );
  return `pbkdf2$${ITERACOES_PBKDF2}$${bytesParaHex(salt)}$${bytesParaHex(new Uint8Array(bits))}`;
}

// Compara dois textos sem vazar pelo tempo de resposta
// onde eles diferem (comparação em tempo constante).
function iguaisEmTempoConstante(a, b) {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

async function conferirSenha(senha, guardado) {
  const partes = String(guardado).split("$");
  if (partes.length !== 4 || partes[0] !== "pbkdf2") return false;
  const iteracoes = parseInt(partes[1], 10);
  const salt = hexParaBytes(partes[2]);
  const chave = await crypto.subtle.importKey("raw", codificador.encode(senha), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: iteracoes },
    chave, 256,
  );
  return iguaisEmTempoConstante(bytesParaHex(new Uint8Array(bits)), partes[3]);
}

async function hashTexto(texto) {
  const resumo = await crypto.subtle.digest("SHA-256", codificador.encode(texto));
  return bytesParaHex(new Uint8Array(resumo));
}

// ------------------------------------------------------------
// Sessões (cookie HttpOnly + hash do token no banco)
// ------------------------------------------------------------
async function criarSessao(env, usuarioId) {
  const token = bytesParaHex(crypto.getRandomValues(new Uint8Array(32)));
  const expira = new Date(Date.now() + DURACAO_SESSAO_SEGUNDOS * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO sessoes (token_hash, usuario_id, expira_em) VALUES (?, ?, ?)",
  ).bind(await hashTexto(token), usuarioId, expira).run();
  return token;
}

function cabecalhoCookieSessao(token) {
  // HttpOnly: JavaScript da página não lê o cookie (protege de XSS).
  // Secure: só viaja em HTTPS. SameSite=Lax: não vai em POST de outro site.
  return `${NOME_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${DURACAO_SESSAO_SEGUNDOS}`;
}
const cabecalhoApagarCookie =
  `${NOME_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;

function tokenDoPedido(request) {
  const cookies = request.headers.get("Cookie") || "";
  for (const parte of cookies.split(";")) {
    const [nome, ...resto] = parte.trim().split("=");
    if (nome === NOME_COOKIE) return resto.join("=");
  }
  return null;
}

// Devolve o usuário logado (ou null). Também apaga sessão vencida.
async function usuarioDaSessao(env, request) {
  const token = tokenDoPedido(request);
  if (!token) return null;
  const tokenHash = await hashTexto(token);
  const linha = await env.DB.prepare(
    `SELECT u.id, u.nome, u.email, u.papel, s.expira_em
       FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.token_hash = ?`,
  ).bind(tokenHash).first();
  if (!linha) return null;
  if (new Date(linha.expira_em) <= new Date()) {
    await env.DB.prepare("DELETE FROM sessoes WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return { id: linha.id, nome: linha.nome, email: linha.email, papel: linha.papel };
}

// ------------------------------------------------------------
// Validação simples dos dados recebidos
// ------------------------------------------------------------
const emailValido = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

async function lerJson(request) {
  try { return await request.json(); } catch { return null; }
}

function validarCadastro(dados) {
  if (!dados) return "Dados inválidos.";
  const nome = String(dados.nome || "").trim();
  const email = String(dados.email || "").trim().toLowerCase();
  const senha = String(dados.senha || "");
  if (nome.length < 2) return "Informe seu nome.";
  if (!emailValido(email)) return "Informe um e-mail válido.";
  if (senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  return null;
}

// ------------------------------------------------------------
// Rotas da API
// ------------------------------------------------------------
async function cadastrar(env, request, papel = "cliente") {
  const dados = await lerJson(request);
  const problema = validarCadastro(dados);
  if (problema) return erro(problema, 400);

  const nome = String(dados.nome).trim();
  const email = String(dados.email).trim().toLowerCase();
  const senhaHash = await gerarHashSenha(String(dados.senha));

  try {
    const resultado = await env.DB.prepare(
      "INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)",
    ).bind(nome, email, senhaHash, papel).run();
    const id = resultado.meta.last_row_id;
    const token = await criarSessao(env, id);
    return json(
      { usuario: { id, nome, email, papel } },
      201,
      { "Set-Cookie": cabecalhoCookieSessao(token) },
    );
  } catch (e) {
    // A coluna email é UNIQUE: duplicado cai aqui.
    if (String(e.message || e).includes("UNIQUE")) {
      return erro("Este e-mail já está cadastrado. Faça login.", 409);
    }
    throw e;
  }
}

async function login(env, request) {
  const dados = await lerJson(request);
  const email = String(dados?.email || "").trim().toLowerCase();
  const senha = String(dados?.senha || "");
  const usuario = await env.DB.prepare(
    "SELECT id, nome, email, papel, senha_hash FROM usuarios WHERE email = ?",
  ).bind(email).first();

  // Mesma mensagem para e-mail inexistente e senha errada:
  // não entregamos qual dos dois falhou.
  if (!usuario || !(await conferirSenha(senha, usuario.senha_hash))) {
    return erro("E-mail ou senha incorretos.", 401);
  }
  const token = await criarSessao(env, usuario.id);
  return json(
    { usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, papel: usuario.papel } },
    200,
    { "Set-Cookie": cabecalhoCookieSessao(token) },
  );
}

async function logout(env, request) {
  const token = tokenDoPedido(request);
  if (token) {
    await env.DB.prepare("DELETE FROM sessoes WHERE token_hash = ?")
      .bind(await hashTexto(token)).run();
  }
  return json({ ok: true }, 200, { "Set-Cookie": cabecalhoApagarCookie });
}

// Criação do PRIMEIRO admin, uma única vez.
// Protegida pelo segredo SETUP_TOKEN (variável de ambiente da
// Worker, nunca commitada). Se já existir um admin, recusa —
// ou seja, mesmo que o token vaze depois, ele não cria outro.
async function setupAdmin(env, request) {
  if (!env.SETUP_TOKEN) return erro("SETUP_TOKEN não configurado na Worker.", 500);
  const dados = await lerJson(request);
  const token = String(dados?.token || "");
  if (!iguaisEmTempoConstante(token, env.SETUP_TOKEN)) {
    return erro("Token de setup incorreto.", 403);
  }
  const existente = await env.DB.prepare(
    "SELECT id FROM usuarios WHERE papel = 'admin' LIMIT 1",
  ).first();
  if (existente) return erro("Já existe um usuário admin. Setup desativado.", 409);
  return cadastrar(env, new Request(request.url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dados),
  }), "admin");
}

async function criarPedido(env, request) {
  const usuario = await usuarioDaSessao(env, request);
  if (!usuario) return erro("Faça login para finalizar a compra.", 401);

  const dados = await lerJson(request);
  const itensPedidos = Array.isArray(dados?.itens) ? dados.itens : [];
  if (itensPedidos.length === 0) return erro("Carrinho vazio.", 400);

  // Recalcula tudo no servidor a partir do catálogo oficial.
  // Qualquer "total" enviado pelo navegador é simplesmente ignorado.
  const itens = [];
  let totalCentavos = 0;
  for (const item of itensPedidos) {
    const produto = CATALOGO[item?.id];
    const quantidade = Number(item?.quantidade);
    if (!produto) return erro(`Produto desconhecido: ${item?.id}`, 400);
    if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 99) {
      return erro("Quantidade inválida.", 400);
    }
    itens.push({
      id: item.id,
      nome: produto.nome,
      precoCentavos: produto.precoCentavos,
      quantidade,
    });
    totalCentavos += produto.precoCentavos * quantidade;
  }

  const resultado = await env.DB.prepare(
    "INSERT INTO pedidos (usuario_id, itens_json, total_centavos, status) VALUES (?, ?, ?, 'pagamento-simulado')",
  ).bind(usuario.id, JSON.stringify(itens), totalCentavos).run();

  return json({
    pedido: {
      id: resultado.meta.last_row_id,
      itens,
      totalCentavos,
      status: "pagamento-simulado",
    },
  }, 201);
}

function formatarPedido(linha, comComprador = false) {
  const pedido = {
    id: linha.id,
    itens: JSON.parse(linha.itens_json),
    totalCentavos: linha.total_centavos,
    status: linha.status,
    criadoEm: linha.criado_em,
  };
  if (comComprador) {
    pedido.comprador = { nome: linha.comprador_nome, email: linha.comprador_email };
  }
  return pedido;
}

async function meusPedidos(env, request) {
  const usuario = await usuarioDaSessao(env, request);
  if (!usuario) return erro("Faça login para ver seus pedidos.", 401);
  const { results } = await env.DB.prepare(
    "SELECT * FROM pedidos WHERE usuario_id = ? ORDER BY id DESC",
  ).bind(usuario.id).all();
  return json({ pedidos: results.map((l) => formatarPedido(l)) });
}

async function pedidosAdmin(env, request) {
  const usuario = await usuarioDaSessao(env, request);
  if (!usuario) return erro("Faça login para continuar.", 401);
  if (usuario.papel !== "admin") return erro("Acesso restrito ao administrador.", 403);
  const { results } = await env.DB.prepare(
    `SELECT p.*, u.nome AS comprador_nome, u.email AS comprador_email
       FROM pedidos p JOIN usuarios u ON u.id = p.usuario_id
      ORDER BY p.id DESC`,
  ).all();
  return json({ pedidos: results.map((l) => formatarPedido(l, true)) });
}

// ------------------------------------------------------------
// Entrada da Worker
// ------------------------------------------------------------
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (!url.pathname.startsWith("/api/")) {
      // Arquivos estáticos (index.html, app.js etc.)
      return env.ASSETS.fetch(request);
    }

    try {
      const rota = `${request.method} ${url.pathname}`;
      switch (rota) {
        case "POST /api/cadastro": return cadastrar(env, request);
        case "POST /api/login": return login(env, request);
        case "POST /api/logout": return logout(env, request);
        case "POST /api/setup-admin": return setupAdmin(env, request);
        case "GET /api/eu": {
          const usuario = await usuarioDaSessao(env, request);
          return usuario ? json({ usuario }) : erro("Não logado.", 401);
        }
        case "POST /api/pedidos": return criarPedido(env, request);
        case "GET /api/meus-pedidos": return meusPedidos(env, request);
        case "GET /api/admin/pedidos": return pedidosAdmin(env, request);
        default: return erro("Rota não encontrada.", 404);
      }
    } catch (e) {
      console.error(e);
      return erro("Erro interno. Tente de novo.", 500);
    }
  },
};
