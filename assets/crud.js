// Tela genérica de cadastro: lista, filtro, abas, formulário e exclusão.
import { listar, criar, atualizar, excluir } from './api.js?v=20261218a';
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

  // ---------------------------------------------------------- painel lateral
  // cfg.painelLateral: { titulo, secoes: [{ titulo, campos: [{ campo, rotulo }] }],
  //                      vendedor: true } — clicar numa linha mostra os dados
  // do registro no quadradinho à esquerda da lista (modelo Produtos por
  // Estabelecimento). Vendedor vem de fornecedor_contatos (cargo VENDEDOR).
  const painelCfg = cfg.painelLateral || null;
  let selecionadoId = null;
  let painelToken = 0;
  const cacheVendedores = new Map();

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
      ${secoes}${vendedor}`;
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

  raiz.innerHTML = `
    <div class="cartao">
      <div class="cartao-topo">
        <h2>${dados.length} ${ui.esc(cfg.singular || 'registro')}(s)</h2>
        ${podeCriar ? `<div class="linha-acoes">
          <button type="button" class="botao-primario" id="novo">Novo ${ui.esc(cfg.singular || 'registro')}</button>
        </div>` : ''}
      </div>
      ${cfg.filtros ? `<div class="grade grade-2">
        ${cfg.filtros.map((f) => `<label class="campo"><span>${ui.esc(f.rotulo)}</span>
          <input type="search" id="filtro-${ui.esc(f.id)}"
            placeholder="${ui.esc(f.exemplo || '')}"></label>`).join('')}
      </div>` : `<label class="campo" style="max-width:340px"><span>Filtrar</span>
        <input type="search" id="filtro" placeholder="${ui.esc(cfg.filtro || 'Digite para filtrar')}"></label>`}
      ${painelCfg ? `<div class="com-painel">
        <aside class="painel-lateral" id="painel-lateral">${htmlPainelVazio()}</aside>
        <div id="lista">${tabela()}</div>
      </div>` : `<div id="lista">${tabela()}</div>`}
    </div>`;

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
