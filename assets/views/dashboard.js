// Dashboard de baratos: resumo geral, por mês e por Barato da Saúde.
import { listar } from '../api.js?v=20261228b';
import * as ui from '../ui.js?v=20261228b';
import { statusDoBarato } from './baratos.js?v=20261228b';

const mesDe = (data) => {
  if (!data) return 'Sem data';
  const [ano, mes] = String(data).slice(0, 10).split('-');
  const nomes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const nome = nomes[Number(mes) - 1] || mes;
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${ano}`;
};

export async function render(raiz, ctx) {
  ctx.setTitulo('Dashboard');

  const [baratos, itens] = await Promise.all([
    listar('barato_da_saude', { ordem: 'data_inicial', asc: false }),
    listar('barato_da_saude_itens', { select: 'id, barato_da_saude_id, estoques' }),
  ]);

  const itensPorBarato = new Map();
  for (const i of itens) {
    const atual = itensPorBarato.get(i.barato_da_saude_id) || { itens: 0, estoque: 0 };
    atual.itens += 1;
    for (const v of Object.values(i.estoques || {})) {
      atual.estoque += Number(v) || 0;
    }
    itensPorBarato.set(i.barato_da_saude_id, atual);
  }

  let finalizados = 0;
  let emAndamento = 0;
  const porMes = new Map();

  for (const e of baratos) {
    const st = statusDoBarato(e);
    if (st.finalizado) finalizados += 1;
    else emAndamento += 1;

    const chave = mesDe(e.data_inicial);
    const dados = itensPorBarato.get(e.id) || { itens: 0, estoque: 0 };
    const atual = porMes.get(chave) || { baratos: 0, itens: 0, estoque: 0 };
    atual.baratos += 1;
    atual.itens += dados.itens;
    atual.estoque += dados.estoque;
    porMes.set(chave, atual);
  }

  const totalItens = itens.length;
  const totalEstoque = [...itensPorBarato.values()]
    .reduce((s, d) => s + d.estoque, 0);

  const linhasMes = [...porMes.entries()].map(([mes, d]) => `<tr>
    <td>${ui.esc(mes)}</td>
    <td class="num">${ui.num(d.baratos, 0)}</td>
    <td class="num">${ui.num(d.itens, 0)}</td>
    <td class="num">${ui.num(d.estoque, 0)}</td>
  </tr>`).join('');

  const temCanal = baratos.some((e) => 'canal' in e);
  const temTipo = baratos.some((e) => 'tipo_oferta' in e);
  const linhasBarato = baratos.map((e) => {
    const st = statusDoBarato(e);
    const d = itensPorBarato.get(e.id) || { itens: 0, estoque: 0 };
    return `<tr>
      <td class="mono">${ui.esc(e.codigo)}</td>
      <td>${ui.esc(e.nome)}</td>
      <td>${e.data_inicial ? ui.dataBR(e.data_inicial) : '—'}</td>
      <td>${e.data_final ? ui.dataBR(e.data_final) : '—'}</td>
      <td>${ui.badge(st.texto, st.cor)}</td>
      ${temCanal ? `<td>${ui.esc(e.canal || '—')}</td>` : ''}
      ${temTipo ? `<td>${ui.esc(e.tipo_oferta || '—')}</td>` : ''}
      <td class="num">${ui.num(d.itens, 0)}</td>
      <td class="num">${ui.num(d.estoque, 0)}</td>
      <td class="acoes"><a class="botao-pequeno" href="#/barato/${encodeURIComponent(e.id)}">Abrir</a></td>
    </tr>`;
  }).join('');

  raiz.innerHTML = `
    <div class="kpis">
      <div class="kpi">
        <div class="rotulo">Barato da Saúde</div>
        <div class="valor">${ui.num(baratos.length, 0)}</div>
        <div class="detalhe">${finalizados} finalizado(s) · ${emAndamento} em andamento</div>
      </div>
      <div class="kpi">
        <div class="rotulo">Itens no Barato da Saúde</div>
        <div class="valor">${ui.num(totalItens, 0)}</div>
        <div class="detalhe">produtos vinculados</div>
      </div>
      <div class="kpi">
        <div class="rotulo">Estoque total</div>
        <div class="valor">${ui.num(totalEstoque, 0)}</div>
        <div class="detalhe">soma das lojas</div>
      </div>
      <div class="kpi">
        <div class="rotulo">Em andamento</div>
        <div class="valor">${ui.num(emAndamento, 0)}</div>
        <div class="detalhe">ainda dentro do período</div>
      </div>
    </div>

    <div class="cartao">
      <h2>Resumo por mês</h2>
      ${porMes.size ? `<div class="tabela-rolagem"><table>
        <thead><tr><th>Mês</th><th class="num">Barato da Saúde</th>
          <th class="num">Itens</th><th class="num">Estoque</th></tr></thead>
        <tbody>${linhasMes}</tbody>
      </table></div>` : ui.vazio('Nenhum Barato da Saúde cadastrado.')}
    </div>

    <div class="cartao">
      <h2>Resumo por Barato da Saúde</h2>
      ${baratos.length ? `<div class="tabela-rolagem"><table>
        <thead><tr><th>Código</th><th>Nome</th><th>Início</th><th>Fim</th>
          <th>Status</th>${temCanal ? '<th>Canal</th>' : ''}${temTipo ? '<th>Tipo de Oferta</th>' : ''}
          <th class="num">Itens</th><th class="num">Estoque</th>
          <th></th></tr></thead>
        <tbody>${linhasBarato}</tbody>
      </table></div>` : ui.vazio('Nenhum Barato da Saúde cadastrado.')}
    </div>`;
}
