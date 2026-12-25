// Tela genérica de cadastro: lista, filtro, abas, formulário e exclusão.
import { sb, listar, criar, atualizar, excluir } from './api.js?v=20261218a';
import * as ui from './ui.js?v=20261218a';

const rotuloDe = (listas, de, id) => {
  if (!de || !id) return '—';
  const itens = listas[de.tabela] || [];
  const achado = itens.find((x) => x.id === id);
  return achado ? achado[de.rotulo] : '—';
};

const UFS = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará',
  DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão',
  MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará',
  PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima',
  SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
};

export async function render(raiz, ctx, cfg) {
  ctx.setTitulo(cfg.titulo);

  const podeCriar = ctx.pode(cfg.modulo, 'cadastrar');
  const podeEditar = ctx.pode(cfg.modulo, 'editar');
  const podeExcluir = ctx.pode(cfg.modulo, 'excluir');

  const listas = {};
  for (const campo of cfg.campos) {
    if (campo.de && !listas[campo.de.tabela]) {
      listas[campo.de.tabela] = await listar(campo.de.tabela, { ordem: campo.de.rotulo });
    }
  }

  const dados = await listar(cfg.tabela, { select: cfg.select || '*', ordem: cfg.ordem });

  if ((cfg.filtros || []).some((f) => f.tipo === 'vendedor')) {
    listar('fornecedor_contatos', { select: 'fornecedor_id,nome,cargo', ordem: 'nome' })
      .then((contatos) => {
        for (const c of contatos) {
          if (!String(c.cargo || '').toLowerCase().includes('vendedor')) continue;
          const atual = nomesVendedores.get(c.fornecedor_id) || [];
          atual.push(c.nome || '');
          nomesVendedores.set(c.fornecedor_id, atual);
        }
        vendedoresCarregados = true;
        const campo = raiz.querySelector('#filtro-vendedor');
        if (campo?.value.trim()) campo.dispatchEvent(new Event('input'));
      }).catch(() => { vendedoresCarregados = true; });
  }

  // ---------------------------------------------------------- painel lateral
  // cfg.painelLateral: { titulo, secoes: [{ titulo, campos: [{ campo, rotulo }] }],
  //                      vendedor: true } — clicar numa linha mostra os dados
  // do registro no quadradinho à esquerda da lista (modelo Produtos por
  // Estabelecimento). Vendedor vem de fornecedor_contatos (cargo VENDEDOR).
  const painelCfg = cfg.painelLateral || null;
  let selecionadoId = null;
  let painelToken = 0;
  const cacheVendedores = new Map();
  const nomesVendedores = new Map();
  let vendedoresCarregados = false;
  const relatorioAvarias = !!cfg.relatorioAvarias;
  let fornecedorSelecionado = null;
  let avariasAtuais = [];
  let relatorioToken = 0;
  const cacheAvarias = new Map();
  let nomesLojas = null;
  const relatorioProdutosFornecedor = !!cfg.relatorioProdutosFornecedor;
  const podeEditarProdutos = ctx.pode('cotacao', 'editar')
    || ctx.pode('produtos', 'editar');
  let produtosFornecedorAtuais = [];
  let precoTabeladoAtual = [];
  let produtosFornecedorToken = 0;
  const cacheProdutosFornecedor = new Map();
  let subabaProdutosFornecedor = 'produtos';
  let filtroCodigoProdutoFornecedor = '';
  let filtroDescricaoProdutoFornecedor = '';
  let filtroPrecoTabelado = '';

  const normalizarTexto = (t) => String(t || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function valorPainel(campo, registro) {
    const bruto = registro[campo];
    if (bruto === null || bruto === undefined || String(bruto).trim() === '') return null;
    const def = cfg.campos.find((c) => c.campo === campo);
    if (def?.opcoes) {
      const opcao = def.opcoes.find((o) => o.valor === bruto);
      if (opcao && opcao.valor !== '') return opcao.rotulo;
    }
    return String(bruto);
  }

  function formatarTelefone(bruto) {
    let digitos = String(bruto || '').replace(/\D/g, '');
    if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith('55')) {
      digitos = digitos.slice(2);
    }
    if (digitos.length === 11) return `${digitos.slice(0, 2)} ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
    if (digitos.length === 10) return `${digitos.slice(0, 2)} ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
    return String(bruto || '').trim();
  }

  function htmlPainelVazio() {
    return `<div class="painel-vazio">
      <div class="painel-vazio-icone">☰</div>
      <h3>${ui.esc(painelCfg.titulo || 'Detalhes')}</h3>
      <p>Clique em um ${ui.esc(cfg.singular || 'registro')} da lista para ver aqui
        prazos, nota de devolução, avarias e o vendedor.</p>
    </div>`;
  }

  function htmlPainel(registro) {
    const secoes = (painelCfg.secoes || []).map((secao) => `
      <section class="painel-secao">
        <h4>${ui.esc(secao.titulo)}</h4>
        ${secao.campos.map((c) => {
          const valor = valorPainel(c.campo, registro);
          return `<div class="painel-item">
            <span class="painel-rotulo">${ui.esc(c.rotulo)}</span>
            <span class="painel-valor${valor ? '' : ' painel-sem-valor'}">${
              ui.esc(valor || 'Não informado')}</span>
          </div>`;
        }).join('')}
      </section>`).join('');
    const vendedor = painelCfg.vendedor ? `
      <section class="painel-secao">
        <h4>Vendedor - Whatsapp</h4>
        <div id="painel-vendedor"><p class="sub">Carregando…</p></div>
      </section>` : '';
    const subtitulo = [registro.cnpj_cpf, registro.cidade].filter(Boolean).join(' · ');
    return `
      <div class="painel-cabecalho">
        <span class="painel-etiqueta">${ui.esc(painelCfg.titulo || 'Detalhes')}</span>
        <h3>${ui.esc(registro.codigo_fornecedor ?? '')}${
          registro.codigo_fornecedor ? ' - ' : ''}${ui.esc(registro.razao_social || '')}</h3>
        ${subtitulo ? `<p class="sub">${ui.esc(subtitulo)}</p>` : ''}
      </div>
      ${vendedor}${secoes}`;
  }

  async function carregarVendedor(registro, token) {
    const alvo = raiz.querySelector('#painel-vendedor');
    if (!alvo) return;
    try {
      let vendedores = cacheVendedores.get(registro.id);
      if (!vendedores) {
        const contatos = await listar('fornecedor_contatos', {
          eq: { fornecedor_id: registro.id }, ordem: 'criado_em',
        });
        vendedores = contatos.filter((c) => normalizarTexto(c.cargo).includes('vendedor'));
        cacheVendedores.set(registro.id, vendedores);
      }
      if (token !== painelToken) return;
      const atual = raiz.querySelector('#painel-vendedor');
      if (!atual) return;
      atual.innerHTML = vendedores.length ? vendedores.map((v) => {
        const telefone = formatarTelefone(v.whatsapp);
        const digitos = String(v.whatsapp || '').replace(/\D/g, '');
        const numeroWa = digitos.length === 10 || digitos.length === 11
          ? `55${digitos}` : (digitos.length >= 12 ? digitos : '');
        return `<div class="vendedor-item">
          <span class="vendedor-nome">${ui.esc(v.nome || 'Não informado')}</span>
          ${telefone
            ? (numeroWa
              ? `<a class="vendedor-telefone" href="https://wa.me/${ui.esc(numeroWa)}"
                   target="_blank" rel="noopener">${ui.esc(telefone)}</a>`
              : `<span class="vendedor-telefone">${ui.esc(telefone)}</span>`)
            : '<span class="painel-valor painel-sem-valor">Não informado</span>'}
        </div>`;
      }).join('') : '<p class="painel-valor painel-sem-valor">Não informado</p>';
    } catch (erro) {
      if (token !== painelToken) return;
      const atual = raiz.querySelector('#painel-vendedor');
      if (atual) atual.innerHTML = `<p class="sub">Não foi possível carregar o vendedor: ${ui.esc(erro.message)}</p>`;
    }
  }

  // ------------------------------------------------ relatório de avarias
  const dinheiro = (v) => `R$ ${ui.num(Number(v || 0), 2)}`;
  const numero = (v, casas = 2) => ui.num(Number(v || 0), casas);
  const nomeFornecedor = (r) => `${r.codigo_fornecedor ?? ''}${
    r.codigo_fornecedor ? ' - ' : ''}${r.razao_social || ''}`;

  function resumirAvarias(linhas) {
    const quantidade = linhas.reduce((s, a) => s + Number(a.quantidade || 0), 0);
    const valor = linhas.reduce((s, a) => s + Number(a.valor_total || 0), 0);
    const porLoja = new Map();
    for (const a of linhas) {
      const chave = a.loja_id || 'sem-loja';
      const atual = porLoja.get(chave) || {
        loja_id: chave, registros: 0, quantidade: 0, valor: 0,
      };
      atual.registros += 1;
      atual.quantidade += Number(a.quantidade || 0);
      atual.valor += Number(a.valor_total || 0);
      porLoja.set(chave, atual);
    }
    return {
      registros: linhas.length,
      quantidade,
      valor,
      lojas: [...porLoja.values()].sort((a, b) => b.valor - a.valor),
      medioRegistro: linhas.length ? valor / linhas.length : 0,
      custoUnidade: quantidade ? valor / quantidade : 0,
      posicao: linhas.reduce((m, a) => (a.data && a.data > m ? a.data : m), ''),
    };
  }

  function htmlRelatorioAvarias(registro, linhas) {
    const r = resumirAvarias(linhas);
    const cores = ['#2f7fd1', '#7c4dff', '#159a9c', '#e07b24', '#c2185b', '#607d8b'];
    let acumulado = 0;
    const fatias = r.lojas.map((loja, i) => {
      const inicio = r.valor ? (acumulado / r.valor) * 100 : 0;
      acumulado += loja.valor;
      const fim = r.valor ? (acumulado / r.valor) * 100 : 0;
      return `${cores[i % cores.length]} ${inicio.toFixed(2)}% ${fim.toFixed(2)}%`;
    });
    const fundoDonut = fatias.length
      ? `conic-gradient(${fatias.join(', ')})` : '#eef1f6';
    const nomeLoja = (id) => nomesLojas?.get(id) || 'Loja não identificada';
    const linhasOrdenadas = [...linhas].sort((a, b) =>
      nomeLoja(a.loja_id).localeCompare(nomeLoja(b.loja_id), 'pt-BR')
      || Number(b.valor_total || 0) - Number(a.valor_total || 0));
    const cards = [
      ['Avarias registradas', ui.num(r.registros), 'registros lançados'],
      ['Quantidade total', numero(r.quantidade), 'unidades avariadas'],
      ['Valor total', dinheiro(r.valor), 'soma das avarias'],
      ['Lojas com avaria', ui.num(r.lojas.length), 'estabelecimentos com registro'],
      ['Valor médio por registro', dinheiro(r.medioRegistro), 'ticket médio da avaria'],
      ['Custo médio por unidade', dinheiro(r.custoUnidade), 'valor ÷ quantidade'],
    ];
    return `
      <div class="relatorio-topo">
        <div>
          <h2>Controle de Avarias</h2>
          <p class="sub">${ui.esc(nomeFornecedor(registro))}${
            r.posicao ? ` · posição de ${ui.dataBR(r.posicao)}` : ''}</p>
        </div>
        <div class="linha-acoes">
          <button type="button" id="avarias-exportar" ${linhas.length ? '' : 'disabled'}>
            Exportar Planilha</button>
          <button type="button" class="botao-primario" id="avarias-imprimir"
            ${linhas.length ? '' : 'disabled'}>Gerar Relatório</button>
        </div>
      </div>
      <div class="kpis avarias-kpis">
        ${cards.map(([rotulo, valor, detalhe], i) => `
          <div class="kpi${i === 2 ? ' kpi-destaque' : ''}">
            <div class="rotulo">${ui.esc(rotulo)}</div>
            <div class="valor">${ui.esc(valor)}</div>
            <div class="detalhe">${ui.esc(detalhe)}</div>
          </div>`).join('')}
      </div>
      ${linhas.length ? `
      <div class="avarias-grade">
        <section class="cartao avarias-donut-cartao">
          <h3>Valor por loja</h3>
          <div class="avarias-donut" style="background:${fundoDonut}">
            <div><strong>${dinheiro(r.valor)}</strong><span>valor total</span></div>
          </div>
          <div class="avarias-legenda">
            ${r.lojas.map((loja, i) => `<div>
              <span class="avarias-cor" style="background:${cores[i % cores.length]}"></span>
              <span>${ui.esc(nomeLoja(loja.loja_id))}</span>
              <strong>${numero(r.valor ? (loja.valor / r.valor) * 100 : 0)}%</strong>
            </div>`).join('')}
          </div>
        </section>
        <section class="cartao">
          <h3>Resultado por estabelecimento</h3>
          <div class="tabela-rolagem"><table>
            <thead><tr><th>Estabelecimento</th><th class="num">Avarias</th>
              <th class="num">Quantidade</th><th class="num">% Valor</th>
              <th class="num">Valor</th><th></th></tr></thead>
            <tbody>
              ${r.lojas.map((loja, i) => `<tr>
                <td>${ui.esc(nomeLoja(loja.loja_id))}</td>
                <td class="num">${ui.num(loja.registros)}</td>
                <td class="num">${numero(loja.quantidade)}</td>
                <td class="num">${numero(r.valor ? (loja.valor / r.valor) * 100 : 0)}%</td>
                <td class="num">${dinheiro(loja.valor)}</td>
                <td class="barra-cel"><div class="barra"><div style="width:${
                  r.valor ? ((loja.valor / r.valor) * 100).toFixed(2) : 0}%;
                  background:${cores[i % cores.length]}"></div></div></td>
              </tr>`).join('')}
            </tbody>
            <tfoot><tr><th>Total</th><th class="num">${ui.num(r.registros)}</th>
              <th class="num">${numero(r.quantidade)}</th><th class="num">100,00%</th>
              <th class="num">${dinheiro(r.valor)}</th><th></th></tr></tfoot>
          </table></div>
        </section>
      </div>
      <section class="cartao">
        <div class="cartao-topo"><h3>Avarias</h3>
          <span class="sub">${ui.num(r.registros)} avaria(s) · ${dinheiro(r.valor)}</span></div>
        <div class="tabela-rolagem avarias-tabela"><table>
          <thead><tr><th>SKU</th><th>EAN</th><th>Descrição do Produto</th><th>Loja</th>
            <th class="num">Valor Unitário</th><th class="num">Quantidade</th>
            <th class="num">Valor Total</th><th>Data</th><th>Nº Avaria</th></tr></thead>
          <tbody>
            ${linhasOrdenadas.map((a) => `<tr>
              <td>${ui.esc(a.sku || '—')}</td><td class="mono">${ui.esc(a.ean || '—')}</td>
              <td>${ui.esc(a.descricao || '—')}</td><td>${ui.esc(nomeLoja(a.loja_id))}</td>
              <td class="num">${dinheiro(a.valor_unitario)}</td>
              <td class="num">${numero(a.quantidade)}</td>
              <td class="num">${dinheiro(a.valor_total)}</td>
              <td>${ui.dataBR(a.data)}</td><td>${ui.esc(a.numero_avaria || '—')}</td>
            </tr>`).join('')}
          </tbody>
          <tfoot><tr><th colspan="5">Total</th><th class="num">${numero(r.quantidade)}</th>
            <th class="num">${dinheiro(r.valor)}</th><th colspan="2"></th></tr></tfoot>
        </table></div>
      </section>` : `
      <section class="cartao avarias-vazio">
        <h3>Nenhuma avaria registrada</h3>
        <p class="sub">Este fornecedor não tem avarias na posição atual.</p>
      </section>`}`;
  }

  function exportarAvarias() {
    if (!fornecedorSelecionado || !avariasAtuais.length) return;
    const nomeLoja = (id) => nomesLojas?.get(id) || '';
    const celula = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const linhas = [
      ['Fornecedor', nomeFornecedor(fornecedorSelecionado)],
      [],
      ['SKU', 'EAN', 'Descrição do Produto', 'Loja', 'Valor Unitário',
        'Quantidade', 'Valor Total', 'Data', 'Nº Avaria'],
      ...avariasAtuais.map((a) => [a.sku, a.ean, a.descricao, nomeLoja(a.loja_id),
        numero(a.valor_unitario), numero(a.quantidade), numero(a.valor_total),
        ui.dataBR(a.data), a.numero_avaria]),
    ];
    const csv = `\uFEFF${linhas.map((l) => l.map(celula).join(';')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `avarias-fornecedor-${fornecedorSelecionado.codigo_fornecedor || 'sem-codigo'}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }


  const hojeISO = () => { const d=new Date(); const p=(n)=>String(n).padStart(2,'0');
    return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; };
  let lojaId=''; let termoCodigo=''; let termoDescricao='';
  let termoCodFornecedor=''; let termoFornecedor='';

  const CORES_RELATORIO = ['#2563eb', '#7c3aed', '#0891b2', '#d97706'];
  const qtdRelatorio = (v) => ui.num(v, 3).replace(/,?0+$/, '');

  function agruparRelatorio(linhas, chaveFn, rotuloVazio) {
    const mapa = new Map();
    for (const a of linhas) {
      const chave = chaveFn(a) || rotuloVazio;
      const grupo = mapa.get(chave)
        || { rotulo: chave, registros: 0, quantidade: 0, valor: 0 };
      grupo.registros += 1;
      grupo.quantidade += Number(a.quantidade) || 0;
      grupo.valor += Number(a.valor_total) || 0;
      mapa.set(chave, grupo);
    }
    return [...mapa.values()].sort((x, y) => y.valor - x.valor);
  }

  function gerarHtmlRelatorio(linhas) {
    const totalRegistros = linhas.length;
    const totalValor = linhas.reduce((s, a) => s + (Number(a.valor_total) || 0), 0);
    const totalQtd = linhas.reduce((s, a) => s + (Number(a.quantidade) || 0), 0);
    const lojasComAvaria = new Set(linhas.map((a) => a.loja_id).filter(Boolean)).size;
    const posicao = linhas.reduce(
      (max, a) => (a.data && a.data > max ? a.data : max), '');
    const pct = (valor) => (totalValor > 0 ? (valor / totalValor) * 100 : 0);

    const porLoja = agruparRelatorio(
      linhas, (a) => nomesLojas?.get(a.loja_id), 'Sem estabelecimento');
    const porFornecedor = agruparRelatorio(
      linhas,
      (a) => [a.cod_fornecedor, a.fornecedor].filter(Boolean).join(' - '),
      'Sem fornecedor');
    const porCategoria = agruparRelatorio(
      linhas, (a) => a.categoria, 'SEM CATEGORIA');

    // Título: acrescenta código e nome quando a pesquisa/resultados são de
    // um único fornecedor; se a busca textual alcançar vários, usa o termo.
    const fornecedoresUnicos = new Map();
    for (const a of linhas) {
      const codigo = String(a.cod_fornecedor || '').trim();
      const nome = String(a.fornecedor || '').trim();
      fornecedoresUnicos.set(`${codigo}||${nome}`, { codigo, nome });
    }
    const termosFornecedor = [termoCodFornecedor, termoFornecedor]
      .map((t) => t.trim()).filter(Boolean);
    let sufixoTitulo = '';
    const listaFornecedores = [...fornecedoresUnicos.values()]
      .filter((f) => f.codigo || f.nome);
    // Pesquisa por código: código exato manda no título (o ilike pode
    // alcançar códigos parecidos, ex.: 249 também casa 1249).
    const codigoPesquisado = termoCodFornecedor.trim();
    const exato = codigoPesquisado
      ? listaFornecedores.find((f) => f.codigo === codigoPesquisado)
      : null;
    const escolhido = exato
      || (listaFornecedores.length === 1 ? listaFornecedores[0] : null);
    if (escolhido) {
      const rotulo = [escolhido.codigo, escolhido.nome]
        .filter(Boolean).join(' - ');
      if (rotulo) sufixoTitulo = ` — ${rotulo}`;
    } else if (termosFornecedor.length && listaFornecedores.length) {
      // Vários fornecedores na pesquisa: código e nome de cada um (até 3).
      const rotulos = listaFornecedores.slice(0, 3)
        .map((f) => [f.codigo, f.nome].filter(Boolean).join(' - '));
      sufixoTitulo = ` — ${rotulos.join(' · ')}`
        + (listaFornecedores.length > 3
          ? ` · +${listaFornecedores.length - 3} fornecedor(es)` : '');
    }
    const titulo = `Controle de Avarias${sufixoTitulo}`;
    const unicoFornecedor = !!escolhido;

    const filtros = [];
    if (lojaId) filtros.push(nomesLojas?.get(lojaId) || 'loja selecionada');
    if (termoCodigo.trim()) filtros.push(`SKU/EAN "${termoCodigo.trim()}"`);
    if (termoDescricao.trim()) filtros.push(`descrição "${termoDescricao.trim()}"`);
    if (termoCodFornecedor.trim()) {
      filtros.push(`código do fornecedor "${termoCodFornecedor.trim()}"`);
    }
    if (termoFornecedor.trim()) {
      filtros.push(`fornecedor "${termoFornecedor.trim()}"`);
    }
    const resumoFiltros = filtros.length ? filtros.join(' · ') : 'todas as avarias';
    const subtitulo = `Claeck Supermercados · ${resumoFiltros}`
      + ` · posição de ${ui.dataBR(posicao)} · gerado em ${ui.dataBR(hojeISO())}`;

    const kpis = [
      ['Avarias registradas', ui.num(totalRegistros, 0), 'registros lançados', ''],
      ['Quantidade total', qtdRelatorio(totalQtd), 'unidades avariadas', ''],
      ['Valor total', dinheiro(totalValor), 'soma das avarias', 'hl'],
      ['Lojas com avaria', ui.num(lojasComAvaria, 0), 'estabelecimentos com registro', ''],
      ['Valor médio por registro',
        dinheiro(totalRegistros ? totalValor / totalRegistros : 0),
        'ticket médio da avaria', ''],
      ['Custo médio por unidade', dinheiro(totalQtd ? totalValor / totalQtd : 0),
        'valor ÷ quantidade', ''],
    ];

    const R = 15.915;
    let desloc = 0;
    const segmentos = porLoja.map((l, i) => {
      const p = pct(l.valor);
      const traco = Math.max(p - 0.4, 0);
      const segmento = `<circle cx="21" cy="21" r="${R}" fill="none"
        stroke="${CORES_RELATORIO[i % CORES_RELATORIO.length]}" stroke-width="6"
        stroke-dasharray="${traco} ${100 - traco}"
        stroke-dashoffset="${25 - desloc}">
        <title>${ui.esc(l.rotulo)}: ${ui.esc(ui.pct(p))}</title></circle>`;
      desloc += p;
      return segmento;
    }).join('');
    const rosca = `
      <svg width="200" height="200" viewBox="0 0 42 42" role="img"
           aria-label="Participação de cada loja no valor das avarias">
        <circle cx="21" cy="21" r="${R}" fill="none" stroke="#e8edf5" stroke-width="6"/>
        ${segmentos}
        <text x="21" y="20.5" text-anchor="middle" font-size="3.6" font-weight="700"
              fill="#0f1b2d">${ui.esc(dinheiro(totalValor))}</text>
        <text x="21" y="25" text-anchor="middle" font-size="2.2" fill="#64748b">valor total</text>
      </svg>
      <div class="legend">
        ${porLoja.map((l, i) => `<div>
          <i style="background:${CORES_RELATORIO[i % CORES_RELATORIO.length]}"></i>
          ${ui.esc(l.rotulo)}<b>${ui.esc(ui.pct(pct(l.valor)))}</b></div>`).join('')}
      </div>`;

    const maxLoja = Math.max(...porLoja.map((l) => l.valor), 0);
    const tabelaLojas = `
      <div class="scroll"><table>
        <thead><tr>
          <th>Estabelecimento</th><th>Avarias</th><th>Quantidade</th>
          <th>% valor</th><th>Valor</th><th></th>
        </tr></thead>
        <tbody>
          ${porLoja.map((l) => `<tr>
            <td>${ui.esc(l.rotulo)}</td>
            <td>${ui.esc(ui.num(l.registros, 0))}</td>
            <td>${ui.esc(qtdRelatorio(l.quantidade))}</td>
            <td>${ui.esc(ui.pct(pct(l.valor)))}</td>
            <td>${ui.esc(dinheiro(l.valor))}</td>
            <td style="width:140px"><div class="bar"><i style="width:${
              maxLoja > 0 ? Math.max(2, (l.valor / maxLoja) * 100) : 0}%"></i></div></td>
          </tr>`).join('')}
        </tbody>
        <tfoot><tr>
          <td>Total</td>
          <td>${ui.esc(ui.num(totalRegistros, 0))}</td>
          <td>${ui.esc(qtdRelatorio(totalQtd))}</td>
          <td>100,00%</td>
          <td>${ui.esc(dinheiro(totalValor))}</td>
          <td></td>
        </tr></tfoot>
      </table></div>`;

    const topCategorias = porCategoria.slice(0, 4);
    const somaTopCategorias = topCategorias.reduce((s, c) => s + c.valor, 0);
    const topFornecedores = porFornecedor.slice(0, 2);
    const somaTopFornecedores = topFornecedores.reduce((s, f) => s + f.valor, 0);
    const lojaMaiorValor = porLoja[0];
    const lojaMaiorMedia = [...porLoja].sort(
      (a, b) => (b.valor / b.registros) - (a.valor / a.registros))[0];
    const categoriaMaiorTicket = [...porCategoria].sort(
      (a, b) => (b.valor / b.registros) - (a.valor / a.registros))[0];
    const nomes = (grupos) => grupos.map((g) => g.rotulo).join(', ');

    const insights = [
      ['◎', 'Concentração por categoria',
        topCategorias.length === 1
          ? `A maior categoria (${nomes(topCategorias)}) soma `
            + `${ui.pct(pct(somaTopCategorias))} do valor perdido.`
          : `As ${topCategorias.length} maiores categorias (${nomes(topCategorias)}) `
            + `somam ${ui.pct(pct(somaTopCategorias))} do valor perdido.`],
      ['▦', 'Concentração por fornecedor',
        topFornecedores.length === 1
          ? `${nomes(topFornecedores)} responde por `
            + `${ui.pct(pct(somaTopFornecedores))} do valor total. `
            + 'Boa base para negociar trocas e bonificações.'
          : `${nomes(topFornecedores)} respondem por `
            + `${ui.pct(pct(somaTopFornecedores))} do valor total. `
            + 'Boa base para negociar trocas e bonificações.'],
      ['▤', 'Loja em destaque',
        `${lojaMaiorValor.rotulo} lidera em valor (${dinheiro(lojaMaiorValor.valor)}). `
        + `Já ${lojaMaiorMedia.rotulo} tem a maior avaria média por registro: `
        + `${dinheiro(lojaMaiorMedia.valor / lojaMaiorMedia.registros)}.`],
      ['⚠', 'Categoria de maior ticket',
        `${categoriaMaiorTicket.rotulo} tem a avaria mais cara por registro `
        + `(${dinheiro(categoriaMaiorTicket.valor / categoriaMaiorTicket.registros)}), `
        + `com ${ui.num(categoriaMaiorTicket.registros, 0)} `
        + `${categoriaMaiorTicket.registros === 1 ? 'ocorrência' : 'ocorrências'}.`],
    ];

    // Produtos ordenados por fornecedor e, dentro dele, data mais recente.
    const produtos = [...linhas].sort((a, b) => {
      const fornA = [a.cod_fornecedor, a.fornecedor].filter(Boolean).join(' - ');
      const fornB = [b.cod_fornecedor, b.fornecedor].filter(Boolean).join(' - ');
      return fornA.localeCompare(fornB, 'pt-BR', { sensitivity: 'base' })
        || String(b.data || '').localeCompare(String(a.data || ''))
        || String(a.descricao || '').localeCompare(
          String(b.descricao || ''), 'pt-BR', { sensitivity: 'base' });
    });

    return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${ui.esc(titulo)}</title>
<style>
:root{--bg:#f3f5f9;--card:#fff;--ink:#0f1b2d;--mut:#64748b;--line:#e5e9f0;
--acc:#2563eb;--acc2:#7c3aed;--track:#e8edf5;--shadow:0 1px 3px rgba(15,27,45,.08)}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);
font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
-webkit-print-color-adjust:exact;print-color-adjust:exact}
.wrap{max-width:1240px;margin:0 auto;padding:20px 16px 40px}
header{display:flex;flex-wrap:wrap;gap:12px;align-items:center;
justify-content:space-between;margin-bottom:20px}
h1{margin:0;font-size:24px;letter-spacing:-.02em}
h1 small{display:block;font-size:13px;font-weight:500;color:var(--mut);
letter-spacing:0;margin-top:2px}
.btn{background:var(--card);color:var(--ink);border:1px solid var(--line);
border-radius:10px;padding:8px 14px;font:inherit;cursor:pointer;box-shadow:var(--shadow)}
.grid{display:grid;gap:14px}
.kpis{grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin-bottom:14px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;
padding:18px;box-shadow:var(--shadow)}
.kpi .l{font-size:11px;font-weight:700;letter-spacing:.08em;color:var(--mut);
text-transform:uppercase}
.kpi .v{font-size:26px;font-weight:750;letter-spacing:-.02em;margin:4px 0 2px}
.kpi .s{font-size:12px;color:var(--mut)}
.kpi.hl{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;border:0}
.kpi.hl .l,.kpi.hl .s{color:rgba(255,255,255,.8)}
h2{margin:0 0 14px;font-size:16px}
h2 span{font-weight:500;color:var(--mut);font-size:12px;margin-left:6px}
.two{grid-template-columns:minmax(260px,360px) 1fr;margin-bottom:14px}
.ins{grid-template-columns:repeat(auto-fit,minmax(260px,1fr));margin-bottom:14px}
@media(max-width:760px){.two{grid-template-columns:1fr}}
.donut{display:flex;flex-direction:column;align-items:center;gap:14px}
.legend{width:100%;display:grid;gap:6px}
.legend div{display:flex;align-items:center;gap:8px;font-size:13px}
.legend i{width:10px;height:10px;border-radius:3px;flex:none}
.legend b{margin-left:auto}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;min-width:620px}
th{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--mut);
text-align:right;padding:8px 10px;border-bottom:1px solid var(--line);font-weight:700}
td{padding:11px 10px;border-bottom:1px solid var(--line);text-align:right;
font-variant-numeric:tabular-nums}
th:first-child,td:first-child{text-align:left}
tr:last-child td{border-bottom:0}
tfoot td{font-weight:700}
.bar{height:8px;border-radius:99px;background:var(--track);overflow:hidden;min-width:90px}
.bar i{display:block;height:100%;border-radius:99px;
background:linear-gradient(90deg,var(--acc),var(--acc2))}
.insight{display:flex;gap:12px}
.insight .ic{font-size:22px}
.insight p{margin:2px 0 0;color:var(--mut);font-size:13px}
.insight strong{font-size:14px}
.produtos table{min-width:1080px;font-size:12.5px}
.produtos th,.produtos td{text-align:left;padding:8px}
.produtos th.num,.produtos td.num{text-align:right;white-space:nowrap}
.foot{color:var(--mut);font-size:12px;text-align:center;margin-top:20px}
@page{size:A4 landscape;margin:10mm}
@media print{
body{background:#fff;font-size:12px}
.wrap{max-width:none;padding:0}
.no-print{display:none!important}
.card{box-shadow:none;break-inside:avoid}
.produtos{break-inside:auto}
.kpis{grid-template-columns:repeat(6,1fr)}
.kpi .v{font-size:19px}
.two{grid-template-columns:300px 1fr}
.ins{grid-template-columns:repeat(4,1fr)}
.scroll{overflow:visible}
table{min-width:0}
.produtos table{min-width:0;font-size:10.5px}
.produtos th,.produtos td{padding:5px 6px}
thead{display:table-header-group}
tr{break-inside:avoid}
}
</style>
</head>
<body>
<div class="wrap">
<header>
<h1>${ui.esc(titulo)}<small>${ui.esc(subtitulo)}</small></h1>
<button class="btn no-print" type="button" onclick="window.print()">Imprimir / salvar PDF</button>
</header>

<section class="grid kpis">
${kpis.map((k) => `<div class="card kpi ${ui.esc(k[3])}">
<div class="l">${ui.esc(k[0])}</div>
<div class="v">${ui.esc(k[1])}</div>
<div class="s">${ui.esc(k[2])}</div>
</div>`).join('')}
</section>

<section class="grid two">
<div class="card"><h2>Valor por loja</h2><div class="donut">${rosca}</div></div>
<div class="card"><h2>Resultado por estabelecimento</h2>${tabelaLojas}</div>
</section>

<section class="grid ins">
${insights.map((i) => `<div class="card insight">
<div class="ic" aria-hidden="true">${ui.esc(i[0])}</div>
<div><strong>${ui.esc(i[1])}</strong><p>${ui.esc(i[2])}</p></div>
</div>`).join('')}
</section>

<section class="card produtos">
<h2>Produtos <span>${ui.esc(ui.num(totalRegistros, 0))} registro(s)</span></h2>
<div class="scroll"><table>
<thead><tr>
<th>SKU</th><th>EAN</th><th>Descrição do Produto</th><th>Loja</th>
${unicoFornecedor ? '' : '<th>Fornecedor</th>'}<th class="num">Valor Unitário</th>
<th class="num">Quantidade</th><th class="num">Valor Total</th>
</tr></thead>
<tbody>
${produtos.map((a) => `<tr>
<td>${ui.esc(a.sku || '—')}</td>
<td>${ui.esc(a.ean || '—')}</td>
<td>${ui.esc(a.descricao || '—')}</td>
<td>${ui.esc(nomesLojas?.get(a.loja_id) || '—')}</td>
${unicoFornecedor ? '' : `<td>${ui.esc([a.cod_fornecedor, a.fornecedor].filter(Boolean).join(' - ') || '—')}</td>`}
<td class="num">${ui.esc(dinheiro(a.valor_unitario))}</td>
<td class="num">${ui.esc(qtdRelatorio(a.quantidade))}</td>
<td class="num">${ui.esc(dinheiro(a.valor_total))}</td>
</tr>`).join('')}
</tbody>
<tfoot><tr>
<td colspan="${unicoFornecedor ? 5 : 6}">Total (${ui.esc(ui.num(totalRegistros, 0))} registro(s))</td>
<td class="num">${ui.esc(qtdRelatorio(totalQtd))}</td>
<td class="num">${ui.esc(dinheiro(totalValor))}</td>
</tr></tfoot>
</table></div>
</section>

<p class="foot">Valores em R$ · relatório gerado a partir dos filtros da pesquisa ·
desenvolvido para JMarySystems</p>
</div>
</body>
</html>`;
  }

  function base64UTF8(texto) {
    const bytes = new TextEncoder().encode(texto);
    let binario = '';
    const bloco = 8192;
    for (let i = 0; i < bytes.length; i += bloco) {
      binario += String.fromCharCode.apply(null, bytes.subarray(i, i + bloco));
    }
    return btoa(binario);
  }

  function carimboData() {
    const agora = new Date();
    const dois = (n) => String(n).padStart(2, '0');
    return `${agora.getFullYear()}${dois(agora.getMonth() + 1)}${dois(agora.getDate())}`
      + `-${dois(agora.getHours())}${dois(agora.getMinutes())}${dois(agora.getSeconds())}`;
  }

  async function publicarTemporario(html, prefixo) {
    const { data, error } = await sb.from('config_publicacao')
      .select('github_token').eq('id', 1).maybeSingle();
    if (error || !data?.github_token) {
      throw new Error('Token de publicação não configurado.');
    }
    const nome = `${prefixo}-${carimboData()}.html`;
    const resposta = await fetch(
      `https://api.github.com/repos/jmarysystems/temporario/contents/${nome}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${data.github_token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: `Relatório ${nome}`,
          content: base64UTF8(html),
        }),
      });
    if (!resposta.ok) {
      const erro = await resposta.json().catch(() => ({}));
      throw new Error(erro.message || `GitHub ${resposta.status}`);
    }
    return `https://www.jmarysystems.com.br/temporario/${nome}`;
  }

  async function esperarPublicacao(url) {
    const limite = Date.now() + 180000;
    while (Date.now() < limite) {
      try {
        const resposta = await fetch(`${url}?v=${Date.now()}`,
          { cache: 'no-store' });
        if (resposta.ok) return true;
      } catch { /* ainda publicando */ }
      await new Promise((ok) => { setTimeout(ok, 5000); });
    }
    return false;
  }

  async function gerarRelatorioAvarias(botao) {
    if (!fornecedorSelecionado || !avariasAtuais.length) return;
    termoCodFornecedor = String(fornecedorSelecionado.codigo_fornecedor || '');
    const linhas = avariasAtuais.map((a) => ({ ...a,
      cod_fornecedor: termoCodFornecedor,
      fornecedor: fornecedorSelecionado.razao_social || '' }));
    const janela = window.open('', '_blank');
    if (janela) { try { janela.document.title='Gerando relatório…';
      janela.document.body.textContent='Gerando relatório…'; } catch {} }
    const textoOriginal = botao.textContent;
    botao.disabled = true; botao.textContent = 'Gerando relatório…';
    try {
      botao.textContent = 'Publicando relatório…';
      const url = await publicarTemporario(gerarHtmlRelatorio(linhas), 'controle-avarias');
      botao.textContent = 'Aguardando publicação…';
      await esperarPublicacao(url);
      if (janela && !janela.closed) janela.location.href = url;
      else if (!window.open(url, '_blank')) ui.toast(`Relatório publicado: ${url}`, 'ok');
    } catch (erro) {
      janela?.close();
      ui.toast(`Erro ao gerar relatório: ${erro.message}`, 'erro');
    } finally { botao.disabled=false; botao.textContent=textoOriginal; }
  }

  async function atualizarRelatorioAvarias(registro) {
    if (!relatorioAvarias) return;
    fornecedorSelecionado = registro;
    const token = ++relatorioToken;
    const alvo = raiz.querySelector('#relatorio-avarias');
    if (!alvo) return;
    alvo.innerHTML = `<section class="cartao"><h2>Controle de Avarias</h2>
      <p class="sub">${ui.esc(nomeFornecedor(registro))}</p>
      <p class="carregando">Carregando avarias…</p></section>`;
    try {
      if (!nomesLojas) {
        const lojas = await listar('arm_lojas', { select: 'id,nome', ordem: 'nome' });
        nomesLojas = new Map(lojas.map((l) => [l.id, l.nome]));
      }
      let linhas = cacheAvarias.get(registro.id);
      if (!linhas) {
        linhas = await listar('avarias', {
          select: 'id,loja_id,sku,ean,descricao,categoria,valor_unitario,quantidade,valor_total,numero_avaria,data',
          eq: { fornecedor_id: registro.id },
          ordem: 'valor_total', asc: false,
        });
        cacheAvarias.set(registro.id, linhas);
      }
      if (token !== relatorioToken) return;
      avariasAtuais = linhas;
      alvo.innerHTML = htmlRelatorioAvarias(registro, linhas);
      alvo.querySelector('#avarias-exportar')?.addEventListener('click', exportarAvarias);
      alvo.querySelector('#avarias-imprimir')?.addEventListener('click', (ev) => gerarRelatorioAvarias(ev.currentTarget));
    } catch (erro) {
      if (token !== relatorioToken) return;
      alvo.innerHTML = `<section class="cartao"><h2>Controle de Avarias</h2>
        <p class="sub">Não foi possível carregar as avarias de
        ${ui.esc(nomeFornecedor(registro))}: ${ui.esc(erro.message)}</p></section>`;
    }
  }

  // ------------------------------------------ relatório produtos por fornecedor
  function tituloFornecedorCompleto(registro) {
    const base = nomeFornecedor(registro);
    const digitos = String(registro.cnpj_cpf || '').replace(/\D/g, '');
    if (!digitos) return base;
    let documento = String(registro.cnpj_cpf).trim();
    let rotulo = '';
    if (digitos.length === 14) {
      documento = digitos.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
        '$1.$2.$3/$4-$5');
      rotulo = 'CNPJ ';
    } else if (digitos.length === 11) {
      documento = digitos.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,
        '$1.$2.$3-$4');
      rotulo = 'CPF ';
    } else if (digitos.length === 8) {
      documento = digitos.replace(/^(\d{2})(\d{3})(\d{3})$/, '$1.$2.$3');
    }
    return `${base} - ${rotulo}${documento}`;
  }

  function produtosFornecedorFiltrados() {
    const codigo = normalizarTexto(filtroCodigoProdutoFornecedor.trim());
    const descricao = normalizarTexto(filtroDescricaoProdutoFornecedor.trim());
    return produtosFornecedorAtuais.filter((vinculo) => {
      const produto = vinculo.produtos || {};
      if (codigo) {
        const alvo = normalizarTexto(`${vinculo.codigo_produto_fornecedor || ''} `
          + `${produto.sku || ''} ${produto.ean || ''}`);
        if (!alvo.includes(codigo)) return false;
      }
      if (descricao && !normalizarTexto(produto.descricao).includes(descricao)) {
        return false;
      }
      return true;
    });
  }

  function precoTabeladoFiltrado() {
    const termo = normalizarTexto(filtroPrecoTabelado.trim());
    if (!termo) return precoTabeladoAtual;
    return precoTabeladoAtual.filter((linha) => normalizarTexto(
      `${linha.codigo_claeck || ''} ${linha.descricao_claeck || ''} `
      + `${linha.codigo_fornecedor || ''} ${linha.ean || ''} `
      + `${linha.descricao_fornecedor || ''}`).includes(termo));
  }

  function htmlProdutosFornecedor() {
    const filtrados = produtosFornecedorFiltrados();
    const temFiltro = !!(filtroCodigoProdutoFornecedor.trim()
      || filtroDescricaoProdutoFornecedor.trim());
    return `
      <div class="grade grade-2 produtos-fornecedor-buscas">
        <label class="campo"><span>Código do produto (XML fornec., SKU ou EAN)</span>
          <input type="search" id="produtos-fornecedor-codigo"
            placeholder="Ex.: 104233 ou 90186"
            value="${ui.esc(filtroCodigoProdutoFornecedor)}"></label>
        <label class="campo"><span>Descrição do produto</span>
          <input type="search" id="produtos-fornecedor-descricao"
            placeholder="Ex.: PATINHO"
            value="${ui.esc(filtroDescricaoProdutoFornecedor)}"></label>
      </div>
      <p class="sub produtos-fornecedor-contagem">${temFiltro
        ? `${ui.num(filtrados.length)} produto(s) com esse filtro`
        : `${ui.num(produtosFornecedorAtuais.length)} produto(s) deste fornecedor`}</p>
      ${!filtrados.length ? ui.vazio(produtosFornecedorAtuais.length
        ? 'Nenhum produto encontrado com esse filtro.'
        : 'Nenhum produto ligado a este fornecedor.')
      : `<div class="tabela-rolagem produtos-fornecedor-tabela"><table>
        <thead><tr><th>Código<br>do XML<br>Fornec.</th><th>SKU</th><th>EAN</th>
          <th>Descrição</th><th>UN.</th><th>Categoria</th><th>Marca</th>
          ${podeEditarProdutos ? '<th>Editar</th><th></th>' : ''}</tr></thead>
        <tbody>
          ${filtrados.map((vinculo) => {
            const produto = vinculo.produtos || {};
            return `<tr>
              <td class="mono">${ui.esc(vinculo.codigo_produto_fornecedor || '—')}</td>
              <td class="mono">${ui.esc(produto.sku || '—')}</td>
              <td class="mono">${ui.esc(produto.ean || '—')}</td>
              <td>${ui.esc(produto.descricao || '—')}</td>
              <td>${ui.esc(produto.unidade || '—')}</td>
              <td>${ui.esc(produto.arm_categorias?.descricao || '—')}</td>
              <td>${ui.esc(produto.arm_marcas?.descricao || '—')}</td>
              ${podeEditarProdutos ? `<td><button type="button" class="botao-pequeno"
                  data-editar-vinculo="${ui.esc(vinculo.id)}">Editar</button></td>
                <td class="acoes"><button type="button"
                  class="botao-pequeno botao-perigo"
                  data-remover-vinculo="${ui.esc(vinculo.id)}">Remover</button></td>` : ''}
            </tr>`;
          }).join('')}
        </tbody>
      </table></div>`}`;
  }

  function htmlPrecoTabelado() {
    const linhas = precoTabeladoFiltrado();
    const temFiltro = !!filtroPrecoTabelado.trim();
    return `
      <div class="cartao-topo">
        <h3>Preço Tabelado <span class="sub">${precoTabeladoAtual.length
          ? (temFiltro
            ? `· ${ui.num(linhas.length)} de ${ui.num(precoTabeladoAtual.length)} item(ns) com esse filtro`
            : `· ${ui.num(precoTabeladoAtual.length)} item(ns)`)
          : '· nenhum item cadastrado'}</span></h3>
        <div class="linha-acoes">
          <button type="button" class="botao-pequeno" id="preco-tabelado-exportar"
            ${linhas.length ? '' : 'disabled'}>Exportar Planilha</button>
        </div>
      </div>
      ${!precoTabeladoAtual.length
        ? ui.vazio('Nenhum preço tabelado cadastrado para este fornecedor.')
        : `<label class="campo produtos-fornecedor-filtro-tabela"><span>Filtrar</span>
            <input type="search" id="preco-tabelado-filtro"
              placeholder="SKU, EAN ou descrição"
              value="${ui.esc(filtroPrecoTabelado)}"></label>
          ${!linhas.length
            ? '<p class="sub">Nenhum item encontrado com esse filtro.</p>'
            : `<div class="tabela-rolagem produtos-fornecedor-tabela"><table>
              <thead><tr><th>Cód. Claeck</th><th>Descrição do Claeck</th>
                <th>Cód. Fornecedor</th><th>EAN</th>
                <th>Descrição do Fornecedor</th><th class="num">Custo Unit.</th>
                <th class="num">Venda Tabela</th>
                <th class="num">Qtd. Emb.</th></tr></thead>
              <tbody>
                ${linhas.map((linha) => `<tr>
                  <td class="mono">${ui.esc(linha.codigo_claeck || '—')}</td>
                  <td>${ui.esc(linha.descricao_claeck || '—')}</td>
                  <td class="mono">${ui.esc(linha.codigo_fornecedor || '—')}</td>
                  <td class="mono">${ui.esc(linha.ean || '—')}</td>
                  <td>${ui.esc(linha.descricao_fornecedor || '—')}</td>
                  <td class="num">${linha.valor_custo == null
                    ? '—' : numero(linha.valor_custo)}</td>
                  <td class="num">${linha.valor_venda == null
                    ? '—' : numero(linha.valor_venda)}</td>
                  <td class="num">${linha.quantidade_embalagem == null
                    ? '—' : numero(linha.quantidade_embalagem, 0)}</td>
                </tr>`).join('')}
              </tbody>
            </table></div>`}`}`;
  }

  function baixarCsv(nomeArquivo, linhas) {
    const celula = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = `\uFEFF${linhas.map((l) => l.map(celula).join(';')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeArquivo;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportarProdutosFornecedor() {
    const linhas = produtosFornecedorFiltrados();
    if (!fornecedorSelecionado || !linhas.length) return;
    baixarCsv(
      `produtos-fornecedor-${fornecedorSelecionado.codigo_fornecedor || 'sem-codigo'}.csv`,
      [
        ['Fornecedor', tituloFornecedorCompleto(fornecedorSelecionado)],
        [],
        ['Código do XML Fornec.', 'SKU', 'EAN', 'Descrição', 'UN.',
          'Categoria', 'Marca'],
        ...linhas.map((vinculo) => {
          const produto = vinculo.produtos || {};
          return [vinculo.codigo_produto_fornecedor, produto.sku, produto.ean,
            produto.descricao, produto.unidade,
            produto.arm_categorias?.descricao, produto.arm_marcas?.descricao];
        }),
      ]);
  }

  function exportarPrecoTabelado() {
    const linhas = precoTabeladoFiltrado();
    if (!fornecedorSelecionado || !linhas.length) return;
    baixarCsv(
      `preco-tabelado-fornecedor-${fornecedorSelecionado.codigo_fornecedor || 'sem-codigo'}.csv`,
      [
        ['Fornecedor', tituloFornecedorCompleto(fornecedorSelecionado)],
        [],
        ['Cód. Claeck', 'Descrição do Claeck', 'Cód. Fornecedor', 'EAN',
          'Descrição do Fornecedor', 'Custo Unit.', 'Venda Tabela', 'Qtd. Emb.'],
        ...linhas.map((linha) => [linha.codigo_claeck, linha.descricao_claeck,
          linha.codigo_fornecedor, linha.ean, linha.descricao_fornecedor,
          linha.valor_custo == null ? '' : numero(linha.valor_custo),
          linha.valor_venda == null ? '' : numero(linha.valor_venda),
          linha.quantidade_embalagem == null
            ? '' : numero(linha.quantidade_embalagem, 0)]),
      ]);
  }

  function editarVinculoProduto(vinculo) {
    const produto = vinculo.produtos || {};
    const { fechar, corpo } = ui.modal({
      titulo: `Editar vínculo — ${produto.sku || ''}`,
      corpo: `
        <form id="form-editar-vinculo">
          <p class="sub">${ui.esc(produto.sku || '')}${produto.sku ? ' - ' : ''}${
            ui.esc(produto.descricao || '')}</p>
          ${ui.campoTexto('Código Interno do XML Fornecedor',
            'codigo_produto_fornecedor', vinculo.codigo_produto_fornecedor || '')}
          <div class="linha-acoes" style="margin-top:12px">
            <button type="submit" class="botao-primario">Salvar</button>
            <button type="button" id="cancelar-vinculo">Cancelar</button>
          </div>
        </form>`,
    });
    corpo.querySelector('#cancelar-vinculo').addEventListener('click', fechar);
    corpo.querySelector('#form-editar-vinculo')
      .addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const botao = ev.target.querySelector('button[type="submit"]');
        botao.disabled = true;
        try {
          const dados = ui.dadosDoForm(ev.target);
          await atualizar('produto_por_fornecedor', vinculo.id, {
            codigo_produto_fornecedor: dados.codigo_produto_fornecedor || null,
          });
          fechar();
          ui.toast('Vínculo atualizado.');
          if (fornecedorSelecionado) {
            cacheProdutosFornecedor.delete(fornecedorSelecionado.id);
            await atualizarRelatorioProdutosFornecedor(
              fornecedorSelecionado, { forcar: true, preservar: true });
          }
        } catch (erro) {
          ui.toast(erro.message, 'erro');
          botao.disabled = false;
        }
      });
  }

  function desenharRelatorioProdutosFornecedor(registro) {
    const alvo = raiz.querySelector('#relatorio-produtos-fornecedor');
    if (!alvo) return;
    alvo.innerHTML = `
      <section class="cartao">
        <div class="relatorio-topo relatorio-produtos-topo">
          <h2>${ui.esc(tituloFornecedorCompleto(registro))}</h2>
          <div class="linha-acoes">
            <button type="button" class="botao-pequeno"
              id="produtos-fornecedor-exportar"
              ${produtosFornecedorFiltrados().length ? '' : 'disabled'}>
              Exportar Planilha</button>
          </div>
        </div>
        <div class="abas abas-relatorio" role="tablist">
          <button type="button"
            class="aba${subabaProdutosFornecedor === 'produtos' ? ' ativa' : ''}"
            data-subaba-produtos="produtos" role="tab"
            aria-selected="${subabaProdutosFornecedor === 'produtos'}">
            Produtos (${ui.num(produtosFornecedorAtuais.length)})</button>
          <button type="button"
            class="aba${subabaProdutosFornecedor === 'tabela' ? ' ativa' : ''}"
            data-subaba-produtos="tabela" role="tab"
            aria-selected="${subabaProdutosFornecedor === 'tabela'}">
            Preço Tabelado</button>
        </div>
        <div id="produtos-fornecedor-conteudo"
          ${subabaProdutosFornecedor === 'produtos' ? '' : 'hidden'}>
          ${htmlProdutosFornecedor()}
        </div>
        <div id="preco-tabelado-conteudo"
          ${subabaProdutosFornecedor === 'tabela' ? '' : 'hidden'}>
          ${htmlPrecoTabelado()}
        </div>
      </section>`;

    for (const botao of alvo.querySelectorAll('[data-subaba-produtos]')) {
      botao.addEventListener('click', () => {
        subabaProdutosFornecedor = botao.dataset.subabaProdutos;
        desenharRelatorioProdutosFornecedor(registro);
      });
    }
    alvo.querySelector('#produtos-fornecedor-exportar')
      ?.addEventListener('click', exportarProdutosFornecedor);
    alvo.querySelector('#preco-tabelado-exportar')
      ?.addEventListener('click', exportarPrecoTabelado);

    const ligarBusca = (seletor, aplicar) => {
      const campo = alvo.querySelector(seletor);
      campo?.addEventListener('input', () => {
        const posicao = campo.selectionStart;
        aplicar(campo.value);
        desenharRelatorioProdutosFornecedor(registro);
        const novo = raiz.querySelector(seletor);
        if (novo) {
          novo.focus();
          novo.setSelectionRange(posicao, posicao);
        }
      });
    };
    ligarBusca('#produtos-fornecedor-codigo', (valor) => {
      filtroCodigoProdutoFornecedor = valor;
    });
    ligarBusca('#produtos-fornecedor-descricao', (valor) => {
      filtroDescricaoProdutoFornecedor = valor;
    });
    ligarBusca('#preco-tabelado-filtro', (valor) => {
      filtroPrecoTabelado = valor;
    });

    for (const botao of alvo.querySelectorAll('[data-editar-vinculo]')) {
      botao.addEventListener('click', () => {
        const vinculo = produtosFornecedorAtuais
          .find((v) => String(v.id) === botao.dataset.editarVinculo);
        if (vinculo) editarVinculoProduto(vinculo);
      });
    }
    for (const botao of alvo.querySelectorAll('[data-remover-vinculo]')) {
      botao.addEventListener('click', async () => {
        const vinculo = produtosFornecedorAtuais
          .find((v) => String(v.id) === botao.dataset.removerVinculo);
        if (!vinculo) return;
        const produto = vinculo.produtos || {};
        if (!window.confirm(`Remover o vínculo do produto ${produto.sku || ''} - `
          + `${produto.descricao || ''} deste fornecedor?`)) return;
        botao.disabled = true;
        try {
          await excluir('produto_por_fornecedor', vinculo.id);
          ui.toast('Vínculo removido.');
          cacheProdutosFornecedor.delete(registro.id);
          await atualizarRelatorioProdutosFornecedor(
            registro, { forcar: true, preservar: true });
        } catch (erro) {
          ui.toast(erro.message, 'erro');
          botao.disabled = false;
        }
      });
    }
  }

  async function atualizarRelatorioProdutosFornecedor(registro, opcoes = {}) {
    if (!relatorioProdutosFornecedor) return;
    fornecedorSelecionado = registro;
    if (!opcoes.preservar) {
      subabaProdutosFornecedor = 'produtos';
      filtroCodigoProdutoFornecedor = '';
      filtroDescricaoProdutoFornecedor = '';
      filtroPrecoTabelado = '';
    }
    const token = ++produtosFornecedorToken;
    const alvo = raiz.querySelector('#relatorio-produtos-fornecedor');
    if (!alvo) return;
    alvo.innerHTML = `<section class="cartao">
      <h2>${ui.esc(tituloFornecedorCompleto(registro))}</h2>
      <p class="carregando">Carregando produtos…</p></section>`;
    try {
      let dadosRelatorio = opcoes.forcar
        ? null : cacheProdutosFornecedor.get(registro.id);
      if (!dadosRelatorio) {
        const [produtos, tabela] = await Promise.all([
          listar('produto_por_fornecedor', {
            select: 'id, produto_id, codigo_produto_fornecedor, '
              + 'produtos!inner(id, sku, ean, descricao, unidade, ativo, '
              + 'arm_categorias(descricao), arm_marcas(descricao))',
            eq: { fornecedor_id: registro.id },
            ordem: 'id',
          }),
          listar('preco_tabelado', {
            select: 'id, produto_id, codigo_claeck, descricao_claeck, '
              + 'codigo_fornecedor, ean, descricao_fornecedor, valor_custo, '
              + 'valor_venda, quantidade_embalagem',
            eq: { fornecedor_id: registro.id },
            ordem: 'id',
          }),
        ]);
        tabela.sort((a, b) => String(a.descricao_fornecedor || '')
          .localeCompare(String(b.descricao_fornecedor || ''), 'pt-BR'));
        dadosRelatorio = { produtos, tabela };
        cacheProdutosFornecedor.set(registro.id, dadosRelatorio);
      }
      if (token !== produtosFornecedorToken) return;
      produtosFornecedorAtuais = dadosRelatorio.produtos;
      precoTabeladoAtual = dadosRelatorio.tabela;
      desenharRelatorioProdutosFornecedor(registro);
    } catch (erro) {
      if (token !== produtosFornecedorToken) return;
      alvo.innerHTML = `<section class="cartao">
        <h2>${ui.esc(tituloFornecedorCompleto(registro))}</h2>
        <p class="sub">Não foi possível carregar os produtos deste fornecedor:
          ${ui.esc(erro.message)}</p></section>`;
    }
  }

  function selecionar(registro) {
    if (!painelCfg || !registro) return;
    selecionadoId = registro.id;
    for (const tr of raiz.querySelectorAll('#lista tbody tr[data-id]')) {
      tr.classList.toggle('selecionada', tr.dataset.id === String(registro.id));
    }
    const painel = raiz.querySelector('#painel-lateral');
    if (!painel) return;
    painel.innerHTML = htmlPainel(registro);
    if (painelCfg.vendedor) carregarVendedor(registro, ++painelToken);
    atualizarRelatorioAvarias(registro);
    atualizarRelatorioProdutosFornecedor(registro);
  }

  function tabela(linhas = dados) {
    if (!linhas.length) return ui.vazio(cfg.vazio || 'Nenhum registro cadastrado.');
    // Renderiza no maximo 200 linhas (a busca segue em todos os registros):
    // montar a tabela inteira de uma vez trava a tela com milhares de linhas.
    const LIMITE_LINHAS = 200;
    const visiveis = linhas.slice(0, LIMITE_LINHAS);
    return `
      <div class="tabela-rolagem"><table>
        <thead><tr>${cfg.colunas.map((c) => `<th>${ui.esc(c.rotulo)}</th>`).join('')}<th></th></tr></thead>
        <tbody>
          ${visiveis.map((d) => `<tr data-id="${ui.esc(d.id)}"${
            painelCfg ? ` class="clicavel${String(d.id) === String(selecionadoId) ? ' selecionada' : ''}"
              tabindex="0" title="Clique para ver prazos, devolução, avarias e vendedor"` : ''}
            data-busca="${ui.esc(JSON.stringify(d).toLowerCase())}">
            ${cfg.colunas.map((c) => `<td class="${c.classe || ''}">${
              c.de ? ui.esc(rotuloDe(listas, c.de, d[c.campo]))
                   : ui.esc(d[c.campo] ?? '—')}</td>`).join('')}
            <td class="acoes">
              ${podeEditar ? `<button type="button" class="botao-pequeno" data-editar="${ui.esc(d.id)}">Editar</button>` : ''}
              ${podeExcluir ? `<button type="button" class="botao-pequeno botao-perigo" data-excluir="${ui.esc(d.id)}">Excluir</button>` : ''}
            </td>
          </tr>`).join('')}
        </tbody>
      </table></div>
      ${linhas.length > LIMITE_LINHAS
        ? `<p class="sub">Mostrando os primeiros ${LIMITE_LINHAS} de ${linhas.length} registro(s). Refine o filtro para ver os demais.</p>`
        : ''}`;
  }

  const temAbasPrincipais = relatorioAvarias || relatorioProdutosFornecedor;
  raiz.innerHTML = `
    ${temAbasPrincipais ? `<div class="abas abas-principais" role="tablist">
      <button type="button" class="aba ativa" data-aba-principal="fornecedores"
        role="tab" aria-selected="true">Fornecedores</button>
      ${relatorioProdutosFornecedor ? `<button type="button" class="aba"
        data-aba-principal="produtos-fornecedor" role="tab"
        aria-selected="false">Produtos Por Fornecedor</button>` : ''}
      ${relatorioAvarias ? `<button type="button" class="aba"
        data-aba-principal="avarias" role="tab"
        aria-selected="false">Avarias</button>` : ''}
    </div>
    <section data-pagina="fornecedores">` : ''}
    <div class="cartao">
      <div class="cartao-topo">
        <h2>${dados.length} ${ui.esc(cfg.singular || 'registro')}(s)</h2>
        ${podeCriar ? `<div class="linha-acoes">
          <button type="button" class="botao-primario" id="novo">Novo ${ui.esc(cfg.singular || 'registro')}</button>
        </div>` : ''}
      </div>
      ${cfg.filtros ? `<div class="grade" style="grid-template-columns:repeat(${cfg.filtros.length},minmax(0,1fr))">
        ${cfg.filtros.map((f) => `<label class="campo"><span>${ui.esc(f.rotulo)}</span>
          <input type="search" id="filtro-${ui.esc(f.id)}"
            placeholder="${ui.esc(f.exemplo || '')}"></label>`).join('')}
      </div>` : `<label class="campo" style="max-width:340px"><span>Filtrar</span>
        <input type="search" id="filtro" placeholder="${ui.esc(cfg.filtro || 'Digite para filtrar')}"></label>`}
      ${painelCfg ? `<div class="com-painel">
        <aside class="painel-lateral" id="painel-lateral">${htmlPainelVazio()}</aside>
        <div id="lista">${tabela()}</div>
      </div>` : `<div id="lista">${tabela()}</div>`}
    </div>
    ${temAbasPrincipais ? `</section>
    ${relatorioProdutosFornecedor ? `<section data-pagina="produtos-fornecedor" hidden>
      <div id="relatorio-produtos-fornecedor">
        <section class="cartao avarias-vazio">
          <h2>Produtos Por Fornecedor</h2>
          <p class="sub">Selecione um fornecedor na aba Fornecedores para gerar
            o relatório de produtos dele.</p>
        </section>
      </div>
    </section>` : ''}
    ${relatorioAvarias ? `<section data-pagina="avarias" hidden>
      <div id="relatorio-avarias">
        <section class="cartao avarias-vazio">
          <h2>Controle de Avarias</h2>
          <p class="sub">Selecione um fornecedor na aba Fornecedores para gerar
            o relatório de avarias dele.</p>
        </section>
      </div>
    </section>` : ''}` : ''}`;

  if (temAbasPrincipais) {
    for (const botao of raiz.querySelectorAll('[data-aba-principal]')) {
      botao.addEventListener('click', () => {
        const alvo = botao.dataset.abaPrincipal;
        for (const b of raiz.querySelectorAll('[data-aba-principal]')) {
          const ativa = b === botao;
          b.classList.toggle('ativa', ativa);
          b.setAttribute('aria-selected', String(ativa));
        }
        for (const pagina of raiz.querySelectorAll('[data-pagina]')) {
          pagina.hidden = pagina.dataset.pagina !== alvo;
        }
      });
    }
  }

  if (cfg.filtros) {
    const normalizar = (t) => String(t || '').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const aplicar = () => {
      const termos = {};
      for (const f of cfg.filtros) {
        termos[f.id] = raiz.querySelector(`#filtro-${f.id}`).value.trim();
      }
      const linhas = dados.filter((d) => cfg.filtros.every((f) => {
        const termo = termos[f.id];
        if (!termo) return true;
        if (f.tipo === 'codigo') {
          const digitos = termo.replace(/\D/g, '');
          return String(d[f.campo] ?? '') === termo
            || (digitos && String(d[f.documento] ?? '')
              .replace(/\D/g, '').startsWith(digitos));
        }
        if (f.tipo === 'vendedor') {
          if (!vendedoresCarregados) return false;
          const alvoVendedor = normalizar((nomesVendedores.get(d.id) || []).join(' '));
          return alvoVendedor.includes(normalizar(termo));
        }
        const alvo = normalizar(f.campos.map((c) => d[c] ?? '').join(' '));
        return alvo.includes(normalizar(termo));
      }));
      raiz.querySelector('h2').textContent =
        `${linhas.length} ${cfg.singular || 'registro'}(s)`;
      raiz.querySelector('#lista').innerHTML = tabela(linhas);
      ligarAcoes();
    };
    for (const f of cfg.filtros) {
      raiz.querySelector(`#filtro-${f.id}`)
        .addEventListener('input', aplicar);
    }
  } else {
    const filtro = raiz.querySelector('#filtro');
    filtro.addEventListener('input', () => {
      const t = filtro.value.toLowerCase();
      for (const tr of raiz.querySelectorAll('#lista tbody tr')) {
        tr.hidden = !!t && !tr.dataset.busca.includes(t);
      }
    });
  }

  function htmlCampo(c, registro) {
    const valor = registro[c.campo] ?? '';
    let html;
    if (c.tipo === 'select') {
      const itens = listas[c.de.tabela] || [];
      html = `<label class="campo"><span>${ui.esc(c.rotulo)}${c.obrigatorio ? ' *' : ''}</span>
        <select name="${ui.esc(c.campo)}" ${c.obrigatorio ? 'required' : ''}>
          <option value="">—</option>
          ${itens.map((i) => `<option value="${ui.esc(i.id)}" ${
            i.id === valor ? 'selected' : ''}>${ui.esc(i[c.de.rotulo])}</option>`).join('')}
        </select></label>`;
    } else if (c.tipo === 'check') {
      html = `<label class="campo"><span>${ui.esc(c.rotulo)}</span>
        <input type="checkbox" name="${ui.esc(c.campo)}" ${valor ? 'checked' : ''}></label>`;
    } else if (c.tipo === 'opcoes') {
      html = `<label class="campo"><span>${ui.esc(c.rotulo)}${c.obrigatorio ? ' *' : ''}</span>
        <select name="${ui.esc(c.campo)}" ${c.obrigatorio ? 'required' : ''}>
          ${c.opcoes.map((o) => `<option value="${ui.esc(o.valor)}" ${
            o.valor === valor ? 'selected' : ''}>${ui.esc(o.rotulo)}</option>`).join('')}
        </select></label>`;
    } else {
      html = ui.campoTexto(c.rotulo, c.campo, valor, {
        obrigatorio: c.obrigatorio,
        tipo: c.tipo === 'numero' ? 'number' : c.tipo === 'email' ? 'email' : 'text',
      });
    }
    if (c.mostrarSe) {
      const visivel = registro[c.mostrarSe.campo] === c.mostrarSe.valor;
      html = html.replace('<label class="campo">',
        `<label class="campo" data-mostrar-se-campo="${ui.esc(c.mostrarSe.campo)}"`
        + ` data-mostrar-se-valor="${ui.esc(c.mostrarSe.valor)}"${visivel ? '' : ' hidden'}>`);
    }
    return html;
  }

  function abrirFormulario(registro) {
    const editando = !!registro.id;

    const abas = [];
    for (const c of cfg.campos) {
      const nome = c.aba || 'Dados';
      if (!abas.includes(nome)) abas.push(nome);
    }

    const paineis = abas.map((aba, indice) => {
      const campos = cfg.campos.filter((c) => (c.aba || 'Dados') === aba);
      const buscaCep = cfg.cep && campos.some((c) => c.campo === 'cep')
        ? '<div class="linha-acoes" style="margin-bottom:12px">'
          + '<button type="button" class="botao-pequeno" id="busca-cep">'
          + '🔎 Pesquisar endereço</button>'
          + '<span class="sub" id="cep-info"></span></div>'
        : '';
      return `<section data-painel="${ui.esc(aba)}" ${indice === 0 ? '' : 'hidden'}>
        ${buscaCep}
        <div class="grade grade-2">${campos.map((c) => htmlCampo(c, registro)).join('')}</div>
      </section>`;
    }).join('');

    if (cfg.contatos && !abas.includes('Contatos')) abas.push('Contatos');
    const painelContatos = cfg.contatos ? `
      <section data-painel="Contatos" hidden>
        <div class="grade grade-2">
          <label class="campo"><span>Cargo/Função</span><input id="contato-cargo"></label>
          <label class="campo"><span>Nome Contato</span><input id="contato-nome"></label>
          <label class="campo"><span>WhatsApp</span><input id="contato-whatsapp"></label>
          <label class="campo"><span>E-mail</span><input id="contato-email" type="email"></label>
        </div>
        <div class="linha-acoes" style="margin:10px 0">
          <button type="button" class="botao-primario" id="contato-adicionar">Adicionar</button>
        </div>
        <div class="tabela-rolagem"><table>
          <thead><tr><th>Cargo/Função</th><th>Nome Contato</th><th>WhatsApp</th><th>E-mail</th><th></th></tr></thead>
          <tbody id="contatos-corpo"><tr><td colspan="5" class="vazio">Carregando…</td></tr></tbody>
        </table></div>
      </section>` : '';

    const abasHtml = abas.length > 1
      ? `<div class="abas">${abas.map((aba, i) => `
          <button type="button" class="aba ${i === 0 ? 'ativa' : ''}" data-aba="${ui.esc(aba)}">
            ${ui.esc(aba)}</button>`).join('')}</div>`
      : '';

    const { fechar, corpo } = ui.modal({
      titulo: `${editando ? 'Editar' : 'Novo'} ${cfg.singular || 'registro'}`,
      largura: '820px',
      corpo: `
        <form id="form">
          ${abasHtml}
          ${paineis}${painelContatos}
          <div class="linha-acoes" style="margin-top:16px">
            <button type="submit" class="botao-primario">${editando ? 'Salvar' : 'Cadastrar'}</button>
            <button type="button" id="cancelar">Cancelar</button>
          </div>
        </form>`,
    });

    for (const b of corpo.querySelectorAll('[data-aba]')) {
      b.addEventListener('click', () => {
        const alvo = b.dataset.aba;
        for (const x of corpo.querySelectorAll('[data-aba]')) {
          x.classList.toggle('ativa', x === b);
        }
        for (const p of corpo.querySelectorAll('[data-painel]')) {
          p.hidden = p.dataset.painel !== alvo;
        }
      });
    }

    const campo = (nome) => corpo.querySelector(`[name="${nome}"]`);

    // Campos condicionais (mostrarSe): ex. grupo de fotos só quando SIM.
    const aplicarCondicionais = () => {
      for (const rotulo of corpo.querySelectorAll('[data-mostrar-se-campo]')) {
        const controle = campo(rotulo.dataset.mostrarSeCampo);
        rotulo.hidden = !controle || controle.value !== rotulo.dataset.mostrarSeValor;
      }
    };
    for (const nome of new Set(cfg.campos
      .filter((c) => c.mostrarSe).map((c) => c.mostrarSe.campo))) {
      campo(nome)?.addEventListener('change', aplicarCondicionais);
    }
    aplicarCondicionais();

    const preencher = (nome, valor) => {
      const el = campo(nome);
      if (el && valor !== undefined && valor !== null && valor !== '') el.value = valor;
    };

    async function buscarCep() {
      const bruto = (campo('cep')?.value || '').replace(/\D/g, '');
      const info = corpo.querySelector('#cep-info');
      if (bruto.length !== 8) {
        ui.toast('Informe um CEP com 8 dígitos.', 'erro');
        return;
      }
      if (info) info.textContent = 'Consultando…';

      try {
        const resp = await fetch(`https://viacep.com.br/ws/${bruto}/json/`);
        const d = await resp.json();
        if (d.erro) {
          if (info) info.textContent = 'CEP não encontrado.';
          return;
        }
        preencher('cep', d.cep);
        preencher('sigla_estado', d.uf);
        preencher('estado', UFS[d.uf] || d.uf);
        preencher('cidade', d.localidade);
        preencher('bairro', d.bairro);
        preencher('complemento', d.complemento);
        preencher('codigo_ibge_municipio', d.ibge);
        if (d.ibge) preencher('codigo_ibge_estado', String(d.ibge).slice(0, 2));
        preencher('nome_endereco', d.logradouro);

        try {
          const r2 = await fetch(`https://brasilapi.com.br/api/cep/v2/${bruto}`);
          const d2 = await r2.json();
          const coord = d2?.location?.coordinates;
          if (coord) {
            preencher('latitude', coord.latitude);
            preencher('longitude', coord.longitude);
          }
          if (d2.state) preencher('sigla_estado', d2.state);
        } catch (_) { /* segue para o próximo serviço */ }

        // se ainda não temos coordenadas, tenta o OpenStreetMap
        try {
          if (!campo('latitude')?.value) {
            const endereco = [d.logradouro, d.bairro, d.localidade, d.uf, 'Brasil']
              .filter(Boolean).join(', ');
            const r3 = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q='
              + encodeURIComponent(endereco));
            const lista = await r3.json();
            if (lista && lista.length) {
              preencher('latitude', Number(lista[0].lat).toFixed(6));
              preencher('longitude', Number(lista[0].lon).toFixed(6));
            }
          }
        } catch (_) { /* coordenadas são opcionais */ }

        if (info) info.textContent = `${d.localidade}/${d.uf} — preenchido pelo CEP.`;
        ui.toast('Endereço preenchido.');
      } catch (erro) {
        if (info) info.textContent = 'Não foi possível consultar o CEP.';
      }
    }

    corpo.querySelector('#busca-cep')?.addEventListener('click', buscarCep);

    // ---------------------------------------------------------- contatos
    let contatosPendentes = [];
    async function desenharContatos() {
      const alvo = corpo.querySelector('#contatos-corpo');
      if (!alvo) return;
      let lista = contatosPendentes;
      if (editando) {
        try {
          lista = await listar('fornecedor_contatos', {
            eq: { fornecedor_id: registro.id }, ordem: 'criado_em',
          });
        } catch (erro) {
          alvo.innerHTML = `<tr><td colspan="5" class="vazio">${ui.esc(erro.message)}</td></tr>`;
          return;
        }
      }
      alvo.innerHTML = lista.length ? lista.map((c, i) => `<tr>
        <td>${ui.esc(c.cargo || '—')}</td><td>${ui.esc(c.nome || '—')}</td>
        <td>${ui.esc(c.whatsapp || '—')}</td><td>${ui.esc(c.email || '—')}</td>
        <td class="acoes"><button type="button" class="botao-pequeno botao-perigo"
          data-contato-excluir="${ui.esc(c.id || i)}">Excluir</button></td></tr>`).join('')
        : '<tr><td colspan="5" class="vazio">Nenhum contato adicionado.</td></tr>';
      for (const b of alvo.querySelectorAll('[data-contato-excluir]')) {
        b.addEventListener('click', async () => {
          try {
            if (editando) await excluir('fornecedor_contatos', b.dataset.contatoExcluir);
            else contatosPendentes.splice(Number(b.dataset.contatoExcluir), 1);
            desenharContatos();
          } catch (erro) { ui.toast(erro.message, 'erro'); }
        });
      }
    }
    if (cfg.contatos) {
      desenharContatos();
      corpo.querySelector('#contato-adicionar')?.addEventListener('click', async () => {
        const novo = {
          cargo: corpo.querySelector('#contato-cargo').value.trim() || null,
          nome: corpo.querySelector('#contato-nome').value.trim() || null,
          whatsapp: corpo.querySelector('#contato-whatsapp').value.trim() || null,
          email: corpo.querySelector('#contato-email').value.trim() || null,
        };
        if (!novo.nome && !novo.whatsapp && !novo.email) {
          ui.toast('Informe nome, WhatsApp ou e-mail do contato.', 'erro');
          return;
        }
        try {
          if (editando) await criar('fornecedor_contatos', { ...novo, fornecedor_id: registro.id });
          else contatosPendentes.push(novo);
          for (const id of ['#contato-cargo', '#contato-nome', '#contato-whatsapp', '#contato-email']) {
            corpo.querySelector(id).value = '';
          }
          desenharContatos();
        } catch (erro) { ui.toast(erro.message, 'erro'); }
      });
    }

    corpo.querySelector('#cancelar').addEventListener('click', fechar);
    corpo.querySelector('#form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const d = ui.dadosDoForm(ev.target);
      const valores = {};
      const numericos = ['latitude', 'longitude'];

      for (const c of cfg.campos) {
        if (c.tipo === 'check') {
          valores[c.campo] = !!ev.target.querySelector(`[name="${c.campo}"]`).checked;
        } else if (c.tipo === 'numero' || numericos.includes(c.campo)) {
          valores[c.campo] = d[c.campo] ? Number(String(d[c.campo]).replace(',', '.')) : null;
        } else {
          valores[c.campo] = d[c.campo] || null;
        }
        if (c.obrigatorio && (valores[c.campo] === null || valores[c.campo] === '')) {
          ui.toast(`Informe ${c.rotulo}.`, 'erro');
          return;
        }
      }
      // Campo condicional oculto não guarda valor antigo.
      for (const c of cfg.campos) {
        if (c.mostrarSe && valores[c.mostrarSe.campo] !== c.mostrarSe.valor) {
          valores[c.campo] = null;
        }
      }

      try {
        if (editando) await atualizar(cfg.tabela, registro.id, valores);
        else {
          const criado = await criar(cfg.tabela, { ...valores, ...(cfg.extra || {}) });
          if (cfg.contatos && criado?.id) {
            for (const c of contatosPendentes) {
              await criar('fornecedor_contatos', { ...c, fornecedor_id: criado.id });
            }
          }
        }
        fechar();
        ui.toast(editando ? 'Registro atualizado.' : 'Registro cadastrado.');
        ctx.recarregar();
      } catch (erro) {
        ui.toast(erro.message, 'erro');
      }
    });
  }

  raiz.querySelector('#novo')?.addEventListener('click', () => abrirFormulario({}));

  function ligarAcoes() {
    if (painelCfg) {
      for (const tr of raiz.querySelectorAll('#lista tbody tr[data-id]')) {
        tr.addEventListener('click', (ev) => {
          // Editar/Excluir e links da linha não selecionam o painel.
          if (ev.target.closest('button, a, input, select, textarea, label')) return;
          selecionar(dados.find((d) => String(d.id) === tr.dataset.id));
        });
        tr.addEventListener('keydown', (ev) => {
          if (ev.key !== 'Enter' && ev.key !== ' ') return;
          if (ev.target.closest('button, a, input, select, textarea')) return;
          ev.preventDefault();
          selecionar(dados.find((d) => String(d.id) === tr.dataset.id));
        });
      }
    }
    for (const b of raiz.querySelectorAll('[data-editar]')) {
      b.addEventListener('click', () => abrirFormulario(dados.find((d) => d.id === b.dataset.editar) || {}));
    }
    for (const b of raiz.querySelectorAll('[data-excluir]')) {
      b.addEventListener('click', async () => {
        if (!window.confirm('Excluir este registro?')) return;
        try {
          await excluir(cfg.tabela, b.dataset.excluir);
          ui.toast('Registro excluído.');
          ctx.recarregar();
        } catch (erro) { ui.toast(erro.message, 'erro'); }
      });
    }
  }
  ligarAcoes();
}
