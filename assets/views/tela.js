import { render as base } from '../crud.js?v=20261225a';

const CONFIG = {
  "titulo": "Fornecedores",
  "tabela": "fornecedores",
  "modulo": "fornecedor",
  "singular": "fornecedor",
  "ordem": "razao_social",
  "filtros": [
    { "id": "codigo", "rotulo": "Código do fornecedor (CNPJ/CPF ou código)",
      "exemplo": "Ex.: 13406 ou 59.795.061", "tipo": "codigo",
      "campo": "codigo_fornecedor", "documento": "cnpj_cpf" },
    { "id": "descricao", "rotulo": "Descrição do fornecedor",
      "campos": ["razao_social", "nome_fantasia"] },
    { "id": "vendedor", "rotulo": "Nome do vendedor",
      "exemplo": "Ex.: Jobaldo", "tipo": "vendedor" }
  ],
  "cep": true,
  "contatos": true,
  "relatorioAvarias": true,
  "relatorioProdutosFornecedor": true,
  "painelLateral": {
    "titulo": "Fornecedor selecionado",
    "vendedor": true,
    "secoes": [
      { "titulo": "Prazos", "campos": [
        { "campo": "prazo_entrega", "rotulo": "Prazo de Entrega (Nota Compra)" },
        { "campo": "tipo_pagamento", "rotulo": "Tipo de pagamento (Nota Compra)" },
        { "campo": "prazo_pagamento_dias", "rotulo": "Prazo de pagamento (dias) (Nota Compra)" }
      ] },
      { "titulo": "Nota de Devolução", "campos": [
        { "campo": "aceita_nota_devolucao", "rotulo": "Aceita Nota de Devolução" },
        { "campo": "forma_pagamento_nota_devolucao", "rotulo": "Forma de Pagamento Nota de Devolução" },
        { "campo": "prazo_pagamento_nota_devolucao", "rotulo": "Prazo de pagamento Nota de Devolução" }
      ] },
      { "titulo": "Avarias", "campos": [
        { "campo": "paga_avarias", "rotulo": "Paga Avarias" },
        { "campo": "forma_pagamento_avarias", "rotulo": "Forma de Pagamento Das Avarias" },
        { "campo": "precisa_fotos_avarias", "rotulo": "Precisa de Fotos das Avarias" },
        { "campo": "nome_grupo_fotos_avarias", "rotulo": "Nome do Grupo Para Fotos das Avarias" }
      ] }
    ]
  },
  "colunas": [
    { "campo": "codigo_fornecedor", "rotulo": "Código", "classe": "mono" },
    { "campo": "razao_social", "rotulo": "Razão social" },
    { "campo": "cnpj_cpf", "rotulo": "CNPJ/CPF", "classe": "mono" },
    { "campo": "cidade", "rotulo": "Cidade" },
    { "campo": "whatsapp", "rotulo": "WhatsApp" },
    { "campo": "ativo", "rotulo": "Ativo" }
  ],
  "campos": [
    { "campo": "codigo_fornecedor", "rotulo": "Código do fornecedor" },
    { "campo": "razao_social", "rotulo": "Razão social", "obrigatorio": true },
    { "campo": "nome_fantasia", "rotulo": "Nome fantasia" },
    { "campo": "cnpj_cpf", "rotulo": "CNPJ/CPF" },
    { "campo": "inscricao_estadual", "rotulo": "Inscrição Estadual" },
    { "campo": "prazo_entrega", "rotulo": "Prazo de Entrega (Nota Compra)", "aba": "Prazos" },
    { "campo": "tipo_pagamento", "rotulo": "Tipo de pagamento (Nota Compra)", "tipo": "opcoes", "aba": "Prazos",
      "opcoes": [
        { "valor": "", "rotulo": "Selecione" },
        { "valor": "boleto", "rotulo": "Boleto" },
        { "valor": "pix", "rotulo": "Pix" },
        { "valor": "cartao", "rotulo": "Cartão" },
        { "valor": "transferencia", "rotulo": "Transferência" },
        { "valor": "dinheiro", "rotulo": "Dinheiro" },
        { "valor": "a_vista", "rotulo": "À vista" }
      ] },
    { "campo": "prazo_pagamento_dias", "rotulo": "Prazo de pagamento (dias) (Nota Compra)", "tipo": "numero", "aba": "Prazos" },
    { "campo": "aceita_nota_devolucao", "rotulo": "Aceita Nota de Devolução", "tipo": "opcoes", "aba": "Nota de Devolução",
      "opcoes": [
        { "valor": "", "rotulo": "Não Informado" },
        { "valor": "SIM", "rotulo": "SIM" },
        { "valor": "NÃO", "rotulo": "NÃO" }
      ] },
    { "campo": "forma_pagamento_nota_devolucao", "rotulo": "Forma de Pagamento Nota de Devolução", "aba": "Nota de Devolução" },
    { "campo": "prazo_pagamento_nota_devolucao", "rotulo": "Prazo de pagamento Nota de Devolução", "aba": "Nota de Devolução" },
    { "campo": "paga_avarias", "rotulo": "Paga Avarias", "tipo": "opcoes", "aba": "Avarias",
      "opcoes": [
        { "valor": "", "rotulo": "Não Informado" },
        { "valor": "SIM", "rotulo": "SIM" },
        { "valor": "NÃO", "rotulo": "NÃO" }
      ] },
    { "campo": "forma_pagamento_avarias", "rotulo": "Forma de Pagamento Das Avarias", "aba": "Avarias" },
    { "campo": "precisa_fotos_avarias", "rotulo": "Precisa de Fotos das Avarias", "tipo": "opcoes", "aba": "Avarias",
      "opcoes": [
        { "valor": "", "rotulo": "Não Informado" },
        { "valor": "SIM", "rotulo": "SIM" },
        { "valor": "NÃO", "rotulo": "NÃO" }
      ] },
    { "campo": "nome_grupo_fotos_avarias", "rotulo": "Nome do Grupo Para Fotos das Avarias", "aba": "Avarias",
      "mostrarSe": { "campo": "precisa_fotos_avarias", "valor": "SIM" } },
    { "campo": "observacoes", "rotulo": "Observações" },
    { "campo": "ativo", "rotulo": "Ativo", "tipo": "check" },

    { "campo": "cep", "rotulo": "CEP", "aba": "Localização" },
    { "campo": "nome_endereco", "rotulo": "Nome da rua / avenida", "aba": "Localização" },
    { "campo": "numero", "rotulo": "Número", "aba": "Localização" },
    { "campo": "apartamento", "rotulo": "Apartamento", "aba": "Localização" },
    { "campo": "bloco", "rotulo": "Bloco", "aba": "Localização" },
    { "campo": "bairro", "rotulo": "Nome bairro", "aba": "Localização" },
    { "campo": "complemento", "rotulo": "Complemento", "aba": "Localização" },
    { "campo": "sigla_pais", "rotulo": "Sigla país", "aba": "Localização" },
    { "campo": "codigo_ibge_pais", "rotulo": "Código IBGE país", "aba": "Localização" },
    { "campo": "pais", "rotulo": "Nome país", "aba": "Localização" },
    { "campo": "sigla_estado", "rotulo": "Sigla estado", "aba": "Localização" },
    { "campo": "codigo_ibge_estado", "rotulo": "Código IBGE estado", "aba": "Localização" },
    { "campo": "estado", "rotulo": "Nome estado", "aba": "Localização" },
    { "campo": "codigo_ibge_municipio", "rotulo": "Código IBGE município", "aba": "Localização" },
    { "campo": "cidade", "rotulo": "Nome município", "aba": "Localização" },
    { "campo": "latitude", "rotulo": "Latitude", "aba": "Localização" },
    { "campo": "longitude", "rotulo": "Longitude", "aba": "Localização" }
  ]
};

export function render(raiz, ctx) {
  return base(raiz, ctx, CONFIG);
}
