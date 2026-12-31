// Barato da Saúde: lista, cadastro e detalhe da campanha.
import { sb, listar, criar, atualizar, excluir } from '../api.js?v=20261228d';
import * as ui from '../ui.js?v=20261228d';

const hoje = () => new Date().toISOString().slice(0, 10);

const CORES_STATUS = {
  ativa: 'verde', ativo: 'verde', agendada: 'azul', agendado: 'azul',
  pausada: 'amarelo', pausado: 'amarelo', finalizada: 'neutro',
  finalizado: 'neutro', encerrada: 'neutro', encerrado: 'neutro',
  cancelada: 'vermelho', cancelado: 'vermelho',
};

// Status gravado (Mercafacil) tem prioridade; sem a coluna/valor, vale a data.
export const statusDoBarato = (barato) => {
  const gravado = String(barato?.status || '').trim();
  if (gravado) {
    const chave = gravado.toLowerCase();
    return {
      texto: gravado,
      cor: CORES_STATUS[chave] || 'neutro',
      finalizado: ['finalizada', 'finalizado', 'encerrada', 'encerrado',
        'cancelada', 'cancelado'].includes(chave),
    };
  }
  const fim = (barato.data_final || '').slice(0, 10);
  if (!fim) return { texto: 'Não finalizado', cor: 'amarelo', finalizado: false };
  return fim < hoje()
    ? { texto: 'Finalizado', cor: 'verde', finalizado: true }
    : { texto: 'Não finalizado', cor: 'amarelo', finalizado: false };
};

const erroColunaInexistente = (erro) => /could not find|schema cache|does not exist|pgrst204|column .* (of|in)/i
  .test(String(erro?.message || erro || ''));

const AVISO_SQL = 'Falta rodar o SQL dos campos novos do Mercafacil '
  + '(barato-da-saude-base-separada.sql): o Barato da Saúde foi salvo sem os campos novos.';

export function proximoCodigo(baratos) {
  const ano = new Date().getFullYear();
  const prefixo = `BDS-${ano}-`;
  const numeros = baratos
    .filter((e) => (e.codigo || '').startsWith(prefixo))
    .map((e) => Number((e.codigo || '').slice(prefixo.length)) || 0);
  const proximo = (numeros.length ? Math.max(...numeros) : 0) + 1;
  return `${prefixo}${String(proximo).padStart(5, '0')}`;
}

export async function render(raiz, ctx) {
  ctx.setTitulo('Barato da Saúde');

  const podeCriar = ctx.pode('encarte', 'cadastrar') || ctx.pode('encarte', 'editar');
  const podeExcluir = ctx.pode('encarte', 'excluir');

  const baratos = await listar('barato_da_saude', { ordem: 'data_inicial', asc: false });

  // Colunas novas só aparecem depois do SQL (quando a coluna vem na consulta).
  const temCanal = baratos.some((e) => 'canal' in e);
  const temTipo = baratos.some((e) => 'tipo_oferta' in e);

  const linhas = baratos.map((e) => {
    const st = statusDoBarato(e);
    return `<tr>
      <td class="mono">${ui.esc(e.codigo)}</td>
      <td>${ui.esc(e.nome)}${e.descricao
        ? `<br><span class="sub">${ui.esc(e.descricao)}</span>` : ''}</td>
      <td>${e.data_inicial ? ui.dataBR(e.data_inicial) : '—'}</td>
      <td>${e.data_final ? ui.dataBR(e.data_final) : '—'}</td>
      <td>${ui.badge(st.texto, st.cor)}</td>
      ${temCanal ? `<td>${ui.esc(e.canal || '—')}</td>` : ''}
      ${temTipo ? `<td>${ui.esc(e.tipo_oferta || '—')}</td>` : ''}
      <td class="acoes">
        ${e.link_encarte ? `<a class="botao-pequeno" href="${ui.esc(e.link_encarte)}" target="_blank" rel="noopener">Link do Encarte</a>` : ''}
        <a class="botao-pequeno" href="#/barato/${encodeURIComponent(e.id)}">Abrir</a>
        ${podeCriar ? `<button type="button" class="botao-pequeno"
          data-editar="${ui.esc(e.id)}">Editar</button>` : ''}
        ${podeExcluir ? `<button type="button" class="botao-pequeno botao-perigo"
          data-excluir="${ui.esc(e.id)}">Excluir</button>` : ''}
      </td>
    </tr>`;
  }).join('');

  raiz.innerHTML = `
    <div class="cartao">
      <div class="cartao-topo">
        <h2>${baratos.length} Barato da Saúde</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">
          ${podeCriar ? '<button type="button" class="botao-primario" id="novo">Novo Barato da Saúde</button>' : ''}
          <button type="button" class="botao-pequeno" id="espaco-saudavel">Sugestão do Encarte Espaço Saudável</button>
        </div>
      </div>
      ${baratos.length ? `<div class="tabela-rolagem"><table>
        <thead><tr><th>Código</th><th>Nome do Barato da Saúde</th><th>Data inicial</th>
          <th>Data final</th><th>Status</th>
          ${temCanal ? '<th>Canal</th>' : ''}${temTipo ? '<th>Tipo de Oferta</th>' : ''}
          <th></th></tr></thead>
        <tbody>${linhas}</tbody>
      </table></div>` : ui.vazio('Nenhum Barato da Saúde criado ainda.')}
    </div>`;

  raiz.querySelector('#espaco-saudavel')?.addEventListener('click', gerarEspacoSaudavel);

  function abrirFormulario(registro) {
    const editando = !!registro.id;
    const { fechar, corpo } = ui.modal({
      titulo: editando ? 'Editar Barato da Saúde' : 'Novo Barato da Saúde',
      largura: '760px',
      corpo: `
        <label class="campo"><span>Código</span>
          <input id="codigo" value="${ui.esc(registro.codigo || proximoCodigo(baratos))}"
                 ${editando ? 'readonly' : ''}></label>
        <label class="campo"><span>Nome do Barato da Saúde *</span>
          <input id="nome" value="${ui.esc(registro.nome || '')}"
                 placeholder="ex.: Barato da Saúde de Natal"></label>
        <div class="grade grade-2">
          <label class="campo"><span>Data inicial *</span>
            <input id="data_inicial" type="date" value="${ui.esc(
              (registro.data_inicial || hoje()).slice(0, 10))}"></label>
          <label class="campo"><span>Data final *</span>
            <input id="data_final" type="date" value="${ui.esc(
              (registro.data_final || hoje()).slice(0, 10))}"></label>
        </div>
        <label class="campo"><span>Descrição</span>
          <input id="descricao" value="${ui.esc(registro.descricao || '')}"
                 placeholder="ex.: NATAL NO CLAECK"></label>
        <label class="campo"><span>Link do Encarte</span>
          <input id="link_encarte" value="${ui.esc(registro.link_encarte || '')}"
                 placeholder="preenchido ao salvar pelo Relatório Completo"></label>
        <div class="grade grade-2">
          <label class="campo"><span>Canal</span>
            <input id="canal" list="canais" value="${ui.esc(registro.canal || '')}"
                   placeholder="ex.: Loja Fisica (Clube)">
            <datalist id="canais">
              <option value="Loja Fisica (Clube)"></option>
              <option value="Loja Física"></option>
              <option value="E-commerce"></option>
            </datalist></label>
          <label class="campo"><span>Tipo de Oferta</span>
            <input id="tipo_oferta" list="tipos-oferta"
                   value="${ui.esc(registro.tipo_oferta || '')}"
                   placeholder="ex.: Desconto Absoluto">
            <datalist id="tipos-oferta">
              <option value="Desconto Absoluto"></option>
              <option value="Desconto Percentual"></option>
              <option value="Leve e Pague"></option>
              <option value="Combo"></option>
            </datalist></label>
          <label class="campo"><span>Status</span>
            <input id="status" list="status-oferta"
                   value="${ui.esc(registro.status || '')}"
                   placeholder="ex.: Ativa">
            <datalist id="status-oferta">
              <option value="Ativa"></option>
              <option value="Agendada"></option>
              <option value="Pausada"></option>
              <option value="Finalizada"></option>
            </datalist></label>
          <label class="campo"><span>Lojas Participantes</span>
            <input id="lojas_participantes"
                   value="${ui.esc(registro.lojas_participantes || '')}"
                   placeholder="ex.: 01,02,03,04"></label>
          <label class="campo"><span>Segmento Público</span>
            <input id="segmento_publico"
                   value="${ui.esc(registro.segmento_publico || '')}"></label>
          <label class="campo"><span>Origem</span>
            <input id="origem" value="${ui.esc(registro.origem || '')}"
                   ${registro.origem ? 'readonly' : ''}></label>
          <label class="campo"><span>Origem ID</span>
            <input id="origem_id" value="${ui.esc(registro.origem_id || '')}"
                   ${registro.origem_id ? 'readonly' : ''}></label>
        </div>
        <div class="grade grade-3">
          <label class="campo"><span>Horário Personalizado</span>
            <input id="horario_personalizado" type="checkbox"
                   ${registro.horario_personalizado ? 'checked' : ''}></label>
          <label class="campo"><span>Oferta Relâmpago</span>
            <input id="oferta_relampago" type="checkbox"
                   ${registro.oferta_relampago ? 'checked' : ''}></label>
          <label class="campo"><span>Campanha Ativável</span>
            <input id="campanha_ativavel" type="checkbox"
                   ${registro.campanha_ativavel ? 'checked' : ''}></label>
        </div>
        <div class="linha-acoes" style="margin-top:12px">
          <button type="button" class="botao-primario" id="salvar">${
            editando ? 'Salvar' : 'Criar Barato da Saúde'}</button>
          <button type="button" id="cancelar">Cancelar</button>
        </div>
        <div class="sub" id="info" style="margin-top:8px"></div>`,
    });

    corpo.querySelector('#cancelar').addEventListener('click', fechar);

    corpo.querySelector('#salvar').addEventListener('click', async () => {
      const codigo = corpo.querySelector('#codigo').value.trim();
      const nome = corpo.querySelector('#nome').value.trim();
      const inicio = corpo.querySelector('#data_inicial').value;
      const fim = corpo.querySelector('#data_final').value;
      const info = corpo.querySelector('#info');

      if (!nome) { ui.toast('Informe o nome do Barato da Saúde.', 'erro'); return; }
      if (!inicio || !fim) { ui.toast('Informe as datas.', 'erro'); return; }
      if (fim < inicio) { ui.toast('A data final não pode ser menor que a inicial.', 'erro'); return; }

      const botao = corpo.querySelector('#salvar');
      botao.disabled = true;
      botao.textContent = 'Salvando…';

      const textoOuNulo = (id) => corpo.querySelector(id).value.trim() || null;
      const novos = {
        descricao: textoOuNulo('#descricao'),
        link_encarte: textoOuNulo('#link_encarte'),
        canal: textoOuNulo('#canal'),
        tipo_oferta: textoOuNulo('#tipo_oferta'),
        status: textoOuNulo('#status'),
        lojas_participantes: textoOuNulo('#lojas_participantes'),
        segmento_publico: textoOuNulo('#segmento_publico'),
        origem: textoOuNulo('#origem'),
        origem_id: textoOuNulo('#origem_id'),
        horario_personalizado: corpo.querySelector('#horario_personalizado').checked,
        oferta_relampago: corpo.querySelector('#oferta_relampago').checked,
        campanha_ativavel: corpo.querySelector('#campanha_ativavel').checked,
      };

      try {
        if (editando) {
          const base = {
            nome, data_inicial: inicio, data_final: fim,
            atualizado_em: new Date().toISOString(),
          };
          let semSql = false;
          try {
            await atualizar('barato_da_saude', registro.id, { ...base, ...novos });
          } catch (erro) {
            if (!erroColunaInexistente(erro)) throw erro;
            await atualizar('barato_da_saude', registro.id, base);
            semSql = true;
          }
          ui.toast(semSql ? AVISO_SQL : 'Barato da Saúde atualizado.', semSql ? 'erro' : 'ok');
          fechar();
          ctx.recarregar();
        } else {
          const base = {
            codigo: codigo || proximoCodigo(baratos),
            nome, data_inicial: inicio, data_final: fim,
            criado_por: ctx.perfil?.id || null,
          };
          let novo;
          let semSql = false;
          try {
            novo = await criar('barato_da_saude', { ...base, ...novos });
          } catch (erro) {
            if (!erroColunaInexistente(erro)) throw erro;
            novo = await criar('barato_da_saude', base);
            semSql = true;
          }
          ui.toast(semSql ? AVISO_SQL : 'Barato da Saúde criado.', semSql ? 'erro' : 'ok');
          fechar();
          ctx.irPara(`#/barato/${encodeURIComponent(novo.id)}`);
        }
      } catch (erro) {
        ui.toast(erro.message, 'erro');
        if (info) info.textContent = erro.message;
        botao.disabled = false;
        botao.textContent = editando ? 'Salvar' : 'Criar Barato da Saúde';
      }
    });
  }

  raiz.querySelector('#novo')?.addEventListener('click', () => abrirFormulario({}));

  for (const b of raiz.querySelectorAll('[data-editar]')) {
    b.addEventListener('click', () => {
      const barato = baratos.find((e) => e.id === b.dataset.editar);
      if (barato) abrirFormulario(barato);
    });
  }

  for (const b of raiz.querySelectorAll('[data-excluir]')) {
    b.addEventListener('click', async () => {
      const barato = baratos.find((e) => e.id === b.dataset.excluir);
      if (!barato) return;
      if (!window.confirm(`Excluir o Barato da Saúde "${barato.nome}" e todos os seus itens?`)) return;
      try {
        await excluir('barato_da_saude', barato.id);
        ui.toast('Barato da Saúde excluído.');
        ctx.recarregar();
      } catch (erro) { ui.toast(erro.message, 'erro'); }
    });
  }
}

// Botão igual ao PPE: mesmo relatório Espaço Saudável.
async function paginar(montar) {
  const LOTE = 1000;
  const saida = [];
  let inicio = 0;

  for (;;) {
    // eslint-disable-next-line no-await-in-loop
    const { data, error } = await montar().range(inicio, inicio + LOTE - 1);
    if (error) throw new Error(error.message);
    if (!data || !data.length) break;
    saida.push(...data);
    if (data.length < LOTE) break;
    inicio += LOTE;
    if (inicio > 60000) break;
  }

  return saida;
}

// -------------------------------------- publicação no repositório temporário
const REPO_TEMP = 'jmarysystems/temporario';
const URL_TEMP = 'https://www.jmarysystems.com.br/temporario';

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

async function obterTokenPublicacao() {
  const { data, error } = await sb.from('config_publicacao')
    .select('github_token').eq('id', 1).maybeSingle();

  if (!error && data && data.github_token) return data.github_token;
  throw new Error('Token de publicação não configurado.');
}

async function publicarTemporario(html, prefixo) {
  const token = await obterTokenPublicacao();
  const nome = `${prefixo}-${carimboData()}.html`;

  const resposta = await fetch(
    `https://api.github.com/repos/${REPO_TEMP}/contents/${nome}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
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

  return `${URL_TEMP}/${nome}`;
}

async function esperarPublicacao(url) {
  const limite = Date.now() + 180000;

  while (Date.now() < limite) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const resposta = await fetch(`${url}?v=${Date.now()}`, { cache: 'no-store' });
      if (resposta.ok) return true;
    } catch (erro) {
      // ainda compilando
    }
    // eslint-disable-next-line no-await-in-loop
    await new Promise((ok) => { setTimeout(ok, 5000); });
  }

  return false;
}


// ------------------------------------------------ encarte Espaço Saudável
// Exportada para o detalhe (barato.js) usar o mesmo botão/relatório da lista.
export async function gerarEspacoSaudavel(evento, barato = null) {
  const botao = evento?.currentTarget
    || document.getElementById('espaco-saudavel');
  const rotulo = botao.textContent;
  botao.disabled = true;
  botao.textContent = 'Gerando…';

  try {
    const anoRef = new Date().getFullYear();
    const { data: lojas } = await sb.from('arm_lojas').select('id, nome').order('nome');
    const CATEGORIA = 'ESPACO SAUDAVEL';

    // 1) produtos ATIVOS da categoria + estoque do app (PPE), a mesma
    // fonte do detalhe: produto_por_estabelecimento.estoque.
    // Regra do Cleilson (31/12/2026): maior estoque, estoque nas
    // 4 lojas e que menos vendem.
    const { data: cats } = await sb.from('arm_categorias')
      .select('id').ilike('descricao', CATEGORIA);
    const categoriaId = cats && cats[0] ? cats[0].id : null;
    const produtosCat = categoriaId
      ? await paginar(() => sb.from('produtos')
        .select('id, sku, ean, descricao, unidade, marca_id')
        .eq('categoria_id', categoriaId).eq('ativo', true)
        .order('sku', { ascending: true }))
      : [];

    const mapa = new Map();
    const porId = new Map();
    for (const p of produtosCat) {
      const item = {
        sku: p.sku, ean: p.ean || '', desc: p.descricao || '',
        un: p.unidade || '', marca: p.marca_id || null, est: [0, 0, 0, 0], vt: 0,
      };
      mapa.set(p.sku, item);
      porId.set(p.id, item);
    }
    const idsCat = produtosCat.map((p) => p.id);
    for (let i = 0; i < idsCat.length; i += 100) {
      const lote = idsCat.slice(i, i + 100);
      // eslint-disable-next-line no-await-in-loop
      const vinculos = await paginar(() => sb
        .from('produto_por_estabelecimento')
        .select('produto_id, loja_id, estoque')
        .in('produto_id', lote)
        .order('produto_id', { ascending: true }));
      for (const v of vinculos) {
        const item = porId.get(v.produto_id);
        const indice = lojas.findIndex((x) => x.id === v.loja_id);
        if (item && indice >= 0) item.est[indice] += Number(v.estoque) || 0;
      }
    }

    // 2) precisa ter estoque positivo nas 4 lojas (PPE)
    const elegiveis = Array.from(mapa.values())
      .filter((p) => p.est.every((e) => e > 0));

    // vendas do ano (view mensal): critério principal da ordenação
    const skusElegiveis = elegiveis.map((p) => p.sku);
    for (let i = 0; i < skusElegiveis.length; i += 100) {
      const lote = skusElegiveis.slice(i, i + 100);
      // eslint-disable-next-line no-await-in-loop
      const linhasVt = await paginar(() => sb
        .from('produto_estoque_vendas_mensais')
        .select('sku, total_ano')
        .eq('ano', anoRef)
        .in('sku', lote)
        .order('sku', { ascending: true }));
      for (const l of linhasVt) {
        const item = mapa.get(l.sku);
        if (item) item.vt += Number(l.total_ano) || 0;
      }
    }

    // que menos vendem primeiro (vendido no ano); maior estoque
    // total desempata. Elegível já exige estoque > 0 nas 4 lojas.
    elegiveis.sort((a, b) => {
      if (a.vt !== b.vt) return a.vt - b.vt;
      const totalA = a.est.reduce((s, v) => s + v, 0);
      const totalB = b.est.reduce((s, v) => s + v, 0);
      if (totalB !== totalA) return totalB - totalA;
      return Number(a.sku) - Number(b.sku);
    });

    // top 30 grupos/sabores como hoje: família SABORES conta um
    // (mesma familia() do modelo); Gerar usa só os listados, nesta ordem.
    const familia = (desc) => {
      const d = String(desc).toUpperCase().replace(/\s+/g, ' ').trim();
      const t = (d.match(/\d+(?:,\d+)? ?(?:KG|G|ML|L)\b/) || [''])[0];
      const n = (x) => `${x} ${t}`.trim();
      if (/^(CAST|MIX).*SOLT/.test(d)) {
        return n(/CARAM/.test(d)
          ? 'CASTANHA DE CAJU SOLT SAUDÁVEIS CARAMELIZADA SABORES'
          : 'CASTANHA SOLT SAUDÁVEIS SABORES');
      }
      if (/^XAROPE VPM/.test(d)) return n('XAROPE VPM SABORES');
      if (/^FARINHA RUST.*SOLT/.test(d)) return n('FARINHA RÚSTICA SOLT SAUDÁVEIS SABORES');
      if (/^GRANOLA.*KOBBER/.test(d)) return n('GRANOLA KOBBER SABORES');
      return d.replace(/\bCAST CAJU\b/g, 'CASTANHA DE CAJU')
        .replace(/\bSAUDAVEIS\b/g, 'SAUDÁVEIS')
        .replace(/\bSAUDAVEL\b/g, 'SAUDÁVEL')
        .replace(/\bBISNAG\b/g, 'BISNAGA').replace(/\bPO\b/g, 'PÓ');
    };
    const escolhidos = [];
    const gruposVistos = new Set();
    for (const p of elegiveis) {
      const nome = familia(p.desc);
      const chave = / SABORES/.test(nome) ? nome : `${nome}|${p.sku}`;
      if (gruposVistos.has(chave)) continue;
      gruposVistos.add(chave);
      escolhidos.push(p);
      if (escolhidos.length >= 30) break;
    }

    if (!escolhidos.length) {
      ui.toast('Nenhum produto da categoria com estoque nas 4 lojas.', 'erro');
      return;
    }

    // 3) venda média (últimos 3 meses completos) e custo médio (último ano)
    // Venda média: preço médio de venda = soma(valor_venda)/soma(quantidade)
    // de produto_vendas_mensais nos 3 últimos meses completos, todas as lojas.
    // Custo médio: custo médio das entradas = soma(valor_compra)/
    // soma(qtd_nf_entrada) de preco_analises nos últimos 12 meses.
    const skus = escolhidos.map((p) => p.sku);

    // Curva A Holding Geral (mesma tabela da Análise): quem NÃO é Curva A
    // tem a exceção do arredondamento do Club abaixo de R$ 10
    // (,55–,98 → ,99). Falha aqui para a geração: sem a flag, o Club
    // sairia com a faixa normal para todos, divergindo da regra.
    const { data: linhasCurva, error: erroCurva } = await sb
      .from('curva_a_holding_geral')
      .select('sku')
      .in('sku', skus.map(String));
    if (erroCurva) {
      throw new Error('Curva A da Holding não carregou ('
        + erroCurva.message + '). Tente gerar de novo.');
    }
    const curvaA = new Set((linhasCurva || []).map((r) => String(r.sku)));

    const hoje = new Date();
    const mesesVenda = [];
    for (let i = 1; i <= 3; i++) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      mesesVenda.push({ ano: d.getFullYear(), mes: d.getMonth() + 1 });
    }
    const inicioCusto = new Date(hoje.getFullYear() - 1, hoje.getMonth(), hoje.getDate())
      .toISOString().slice(0, 10);

    const { data: prods } = await sb.from('produtos')
      .select('id, sku').in('sku', skus);
    const skuPorId = new Map((prods || []).map((x) => [x.id, x.sku]));
    const ids = Array.from(skuPorId.keys());

    const vendas = new Map();
    for (const { ano: a, mes: m } of mesesVenda) {
      // eslint-disable-next-line no-await-in-loop
      const linhasV = await paginar(() => sb.from('produto_vendas_mensais')
        .select('produto_id, quantidade, valor_venda')
        .eq('ano', a).eq('mes', m).in('produto_id', ids)
        .order('produto_id', { ascending: true }));
      for (const v of linhasV) {
        const chave = skuPorId.get(v.produto_id);
        if (!chave || v.valor_venda === null) continue;
        if (!vendas.has(chave)) vendas.set(chave, { qtd: 0, venda: 0 });
        const item = vendas.get(chave);
        item.qtd += Number(v.quantidade) || 0;
        item.venda += Number(v.valor_venda) || 0;
      }
    }

    const custos = new Map();
    const linhasC = await paginar(() => sb.from('preco_analises')
      .select('sku, qtd_nf_entrada, valor_compra')
      .gte('data', inicioCusto).in('sku', skus)
      .order('sku', { ascending: true }));
    for (const c of linhasC) {
      const qtd = Number(c.qtd_nf_entrada) || 0;
      const valor = Number(c.valor_compra) || 0;
      if (qtd <= 0 || valor <= 0) continue;
      if (!custos.has(c.sku)) custos.set(c.sku, { qtd: 0, valor: 0 });
      const item = custos.get(c.sku);
      item.qtd += qtd;
      item.valor += valor;
    }

    const dados = escolhidos.map((p) => {
      const v = vendas.get(p.sku);
      const c = custos.get(p.sku);
      return {
        ean: p.ean,
        cod: p.sku,
        desc: p.desc,
        un: p.un,
        est: p.est.map((e) => Number(e.toFixed(3))),
        vt: Number(p.vt.toFixed(3)),
        venda: v && v.qtd > 0 ? Number((v.venda / v.qtd).toFixed(2)) : null,
        custo: c && c.qtd > 0 ? Number((c.valor / c.qtd).toFixed(2)) : null,
        curvaA: curvaA.has(String(p.sku)),
        marca: p.marca || null,
      };
    });

    const resposta = await fetch(
      `assets/relatorio-espaco-saudavel.html?v=${Date.now()}`);
    if (!resposta.ok) throw new Error('Modelo do relatório não encontrado.');
    const template = await resposta.text();

    const inicioArray = template.indexOf('[', template.indexOf('const D='));
    const html = template.slice(0, inicioArray)
      + JSON.stringify(dados)
      + template.slice(template.indexOf('];', inicioArray) + 1);

    // Regra do Cleilson (31/12/2026): o Gerar Relatório Completo usa
    // somente os itens já listados na tabela, na ordem da tabela, no
    // Encarte/Arte pronta. Ao salvar, grava todos os itens da Tabela
    // de dados, incluindo sabores expandidos. O catálogo volta para a aba
    // Tabela de dados (e Excel/Copiar dela): no lugar do SABORES entram
    // todos os produtos da mesma marca, semelhantes (mesma família
    // SABORES) e da mesma gramatura, mesmo sem estoque nas 4 lojas.
    // Sem restringir à categoria: CASTANHA SOLT 100G inclui o 117336,
    // de outra categoria, como no modelo dele.
    const familiasSabores = new Set(escolhidos
      .map((p) => familia(p.desc)).filter((n) => / SABORES/.test(n)));
    const marcasSabores = [...new Set(escolhidos
      .filter((p) => / SABORES/.test(familia(p.desc)) && p.marca)
      .map((p) => p.marca))];
    let catalogo = [];
    if (marcasSabores.length) {
      const produtosMarca = await paginar(() => sb.from('produtos')
        .select('sku, ean, descricao, marca_id')
        .in('marca_id', marcasSabores).eq('ativo', true)
        .order('sku', { ascending: true }));
      catalogo = produtosMarca
        .filter((p) => familiasSabores.has(familia(p.descricao)))
        .map((p) => ({
          ean: p.ean || '', cod: p.sku, desc: p.descricao || '',
          marca: p.marca_id || null,
        }));
    }
    const htmlCompleto = html.replace('const CAT=[];',
      () => `const CAT=${JSON.stringify(catalogo)};`)
      .replace('const BDS=null;',
        () => `const BDS=${JSON.stringify(barato)};`);

    botao.textContent = 'Publicando…';

    try {
      const link = await publicarTemporario(htmlCompleto, 'espaco-saudavel');
      botao.textContent = 'Aguardando o GitHub…';
      await esperarPublicacao(link);
      ui.toast('Relatório publicado: ' + link);
      window.open(link, '_blank');
    } catch (erroPublicacao) {
      console.warn(erroPublicacao);
      ui.toast('Não foi possível publicar (' + erroPublicacao.message
        + '). Abrindo localmente.', 'erro');
      const janela = window.open('', '_blank');
      if (!janela) { ui.toast('Libere pop-ups.', 'erro'); return; }
      janela.document.write(htmlCompleto);
      janela.document.close();
    }
  } catch (erro) {
    ui.toast(erro.message, 'erro');
  } finally {
    botao.disabled = false;
    botao.textContent = rotulo;
  }
}

