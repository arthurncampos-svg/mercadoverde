// ============================================================
// Catálogo do SERVIDOR (preços oficiais)
// ============================================================
// ATENÇÃO: esta é uma cópia dos preços de produtos.js (a
// vitrine). Ao trocar produtos/preços, atualize os DOIS
// arquivos. Por que duplicar? Porque o navegador do visitante
// pode adulterar qualquer valor que ele envia — então quem
// calcula o total do pedido é o servidor, usando esta lista.
// Preços em CENTAVOS (inteiro) para não ter erro de arredondamento.

export const CATALOGO = {
  "produto-exemplo-1": { nome: "Produto de exemplo 1", precoCentavos: 4990 },
  "produto-exemplo-2": { nome: "Produto de exemplo 2", precoCentavos: 8990 },
  "produto-exemplo-3": { nome: "Produto de exemplo 3", precoCentavos: 14990 },
};
