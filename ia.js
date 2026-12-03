/* Seven7: Carteiras de IA (carteira-ia.html).
   Público: data/ia_publico.json (curva e métricas, sem tickers).
   Membros: member_payloads "ia_carteiras" (posições, teses, ordens, relatos das rodadas). */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = (v, d = 2) => v == null || !isFinite(v) ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = (v, d = 2) => v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : "") + nf(v, d) + "%";
  const cor = v => v == null ? "" : v > 0 ? "ia-pos" : v < 0 ? "ia-neg" : "";
  const moeda = (m, v, d = 0) => (m === "BRL" ? "R$ " : "US$ ") + nf(v, d);
  const dataBR = s => s ? s.slice(0, 10).split("-").reverse().join("/") + (s.length > 10 ? " " + s.slice(11, 16) : "") : "—";
  const PV = /[?&]preview=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const ORDEM = ["US", "BR"];
  const CONV = { low: "baixa", medium: "média", high: "alta" };

  // ------------------------------------------------------------------ gráfico: patrimônio indexado a 100 x índice (x CDI)
  function grafico(L) {
    const c = L.curva, W = 640, H = 200;
    const s = [{ k: "nav", v: c.map(p => 100 * p.nav / L.capital), cls: "ia-l-nav", nome: L.nome.replace("Carteira de IA ", "IA ") },
               { k: "bench", v: c.map(p => p.bench), cls: "ia-l-bench", nome: L.bench_nome }];
    if (c[0].cdi != null) s.push({ k: "cdi", v: c.map(p => p.cdi), cls: "ia-l-cdi", nome: "CDI" });
    // escala mínima de ±2% em torno de 100: oscilação pequena não parece tombo
    const all = s.flatMap(x => x.v), lo = Math.min(...all, 98), hi = Math.max(...all, 102), sp = hi - lo, pad = sp * 0.08;
    const n = c.length, X = i => (n < 2 ? W / 2 : i / (n - 1) * W).toFixed(1), Y = v => (H - (v - lo + pad) / (sp + 2 * pad) * H).toFixed(1);
    const linha = x => n < 2 ? "" : `<path class="${x.cls}" d="${x.v.map((v, i) => `${i ? "L" : "M"}${X(i)},${Y(v)}`).join("")}"/>`;
    const fim = x => `<circle class="${x.cls}-pt" cx="${X(n - 1)}" cy="${Y(x.v[n - 1])}" r="3.5"/>`;
    return `<figure class="ia-fig">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Patrimônio da carteira comparado com ${esc(L.bench_nome)}, base 100">
        <line x1="0" x2="${W}" y1="${Y(100)}" y2="${Y(100)}" class="ia-base"/>${s.map(linha).join("")}${s.map(fim).join("")}</svg>
      <figcaption class="ia-leg">${s.map(x => `<span><i class="${x.cls}-k"></i>${esc(x.nome)} ${pct(x.v[n - 1] - 100)}</span>`).join("")}</figcaption>
      <div class="ia-axis"><span>${dataBR(c[0].d)}</span><span>base 100 = ${moeda(L.moeda, L.capital)}</span><span>${dataBR(c[n - 1].d)}</span></div>
    </figure>`;
  }

  function cartao(L) {
    const m = L.metricas, ab = m.alfa_beta;
    const faltam = Math.max(0, m.min_pregoes_alfa - m.pregoes);
    const nav = L.capital * (1 + m.retorno_pct / 100);
    return `<article class="chart-card ia-livro" aria-labelledby="ia-t-${L.mercado}">
      <header class="ia-head"><h2 id="ia-t-${L.mercado}">${esc(L.nome)}</h2>
        <p class="muted-note">Desde ${dataBR(L.inicio)}, ${m.pregoes} ${m.pregoes === 1 ? "pregão" : "pregões"}. Última rodada: ${dataBR(m.ultima_rodada)}${L.mercado === "US" ? " (Nova York)" : ""}.</p></header>
      <div class="ia-nav"><span class="ia-nav-v">${moeda(L.moeda, nav)}</span><span class="${cor(m.retorno_pct)}">${pct(m.retorno_pct)}</span></div>
      ${grafico(L)}
      <dl class="ia-met">
        <div><dt>${esc(L.bench_nome)}</dt><dd class="${cor(m.bench_pct)}">${pct(m.bench_pct)}</dd></div>
        ${m.cdi_pct != null ? `<div><dt>CDI no período</dt><dd>${pct(m.cdi_pct)}</dd></div>` : ""}
        <div><dt>Queda máxima</dt><dd>${pct(m.max_dd_pct)}</dd></div>
        <div><dt>Em caixa</dt><dd>${nf(m.caixa_pct, 1)}%</dd></div>
        <div><dt>Ações na carteira</dt><dd>${m.n_posicoes}</dd></div>
        <div><dt>Ordens executadas</dt><dd>${m.n_ordens}</dd></div>
        <div><dt>Alfa anual</dt><dd>${ab ? pct(ab.alfa_anual_pct) : `<span class="muted-note">daqui a ${faltam} ${faltam === 1 ? "pregão" : "pregões"}</span>`}</dd></div>
        <div><dt>Beta</dt><dd>${ab ? nf(ab.beta) : "—"}</dd></div>
      </dl>
      <p class="muted-note ia-regras">${esc(L.regras)}</p>
    </article>`;
  }

  // ------------------------------------------------------------------ membros
  function relato(t) {                                  // markdown simples do relato: **negrito**, listas "- ", parágrafos
    const html = [], lista = [], tab = [];
    const celulas = l => l.replace(/^\||\|$/g, "").split("|").map(c => c.trim());
    const fecha = () => {
      if (lista.length) { html.push(`<ul>${lista.map(l => `<li>${l}</li>`).join("")}</ul>`); lista.length = 0; }
      if (tab.length) {
        const [h, ...rs] = tab.filter(l => !/^\|?[\s:|-]+\|?$/.test(l)).map(celulas);   // descarta a linha |---|
        html.push(`<div class="ia-tab-w"><table class="ia-tab"><thead><tr>${h.map(c => `<th scope="col">${c}</th>`).join("")}</tr></thead>`
          + `<tbody>${rs.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
        tab.length = 0;
      }
    };
    for (const bruto of String(t || "").split(/\n/)) {
      const l = esc(bruto.trim()).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/^#+\s*/, "");
      if (!l) { fecha(); continue; }
      if (l.startsWith("|")) { if (!tab.length) fecha(); tab.push(l); continue; }
      if (tab.length) fecha();
      if (/^[-*•]\s+/.test(l)) lista.push(l.replace(/^[-*•]\s+/, ""));
      else { fecha(); html.push(`<p>${l}</p>`); }
    }
    fecha();
    return html.join("");
  }

  function membros(L) {
    const P = L.posicoes || [], M = L.moeda;
    const linhas = P.sort((a, b) => b.peso_pct - a.peso_pct).map(p => `<tr>
        <th scope="row"><b>${esc(p.tk)}</b><span class="ia-nome">${esc(p.nome || "")}</span></th>
        <td>${nf(p.peso_pct, 1)}%</td><td>${nf(p.custo)}</td><td>${nf(p.preco)}</td>
        <td class="${cor(p.resultado_pct)}">${pct(p.resultado_pct, 1)}</td>
        <td>${p.alvo ? nf(p.alvo) : "—"}</td><td>${pct(p.potencial_pct, 1)}</td>
        <td>${esc(CONV[p.conviccao] || p.conviccao || "—")}</td>
        <td><span class="ia-rg ia-rg-${esc(p.regime || "x")}">${esc(p.regime || "—")}</span></td></tr>
      <tr class="ia-tese-l"><td colspan="9"><details><summary>Tese de ${esc(p.tk)}</summary><p>${esc(p.tese || "Sem tese salva.")}</p>
        <p class="muted-note">Salva em ${dataBR(p.tese_em)}.</p></details></td></tr>`).join("");
    const ord = (L.ordens || []).map(o => `<tr><td>${dataBR(o.ts)}</td><td class="${o.side === "BUY" ? "ia-pos" : "ia-neg"}">${o.side === "BUY" ? "Compra" : "Venda"}</td>
        <td><b>${esc(o.symbol)}</b></td><td>${nf(o.qty, 0)}</td><td>${nf(o.fill_px)}</td><td class="ia-motivo">${esc(o.reason)}</td></tr>`).join("");
    const fech = (L.teses_fechadas || []).map(t => `<li><b>${esc(t.symbol)}</b>: ${esc(t.narrative || t.motivo || "")}${t.saida_px ? ` <span class="muted-note">Saída a ${nf(t.saida_px)} em ${dataBR(t.saida_em)}.</span>` : ""}</li>`).join("");
    const rod = (L.rodadas || []).map((r, i) => `<details class="ia-rod"${i ? "" : " open"}><summary>${dataBR(r.hora)}: patrimônio ${moeda(M, r.nav)}, caixa ${moeda(M, r.caixa)}</summary>
        <div class="ia-relato">${relato(r.relato)}</div></details>`).join("");
    return `<div class="ia-mem-livro">
      <h3 class="ia-mem-h">${esc(L.nome)}</h3>
      ${P.length ? `<div class="ia-tab-w"><table class="ia-tab">
        <caption class="sr-only">Posições da ${esc(L.nome)}</caption>
        <thead><tr><th scope="col">Ação</th><th scope="col">Peso</th><th scope="col">Custo</th><th scope="col">Preço</th><th scope="col">Resultado</th><th scope="col">Alvo</th><th scope="col">Até o alvo</th><th scope="col">Convicção</th><th scope="col"><abbr title="Regime de volatilidade do modelo de Markov (função RGM do Terminal). Só informação: o robô não usa.">Regime</abbr></th></tr></thead>
        <tbody>${linhas}</tbody></table></div>
        <p class="muted-note">Caixa: ${moeda(M, L.caixa)}. O regime é o de volatilidade do Terminal (RGM), mostrado só como informação: o robô não o usa.</p>`
        : `<p class="muted-note">A carteira ainda não tem posições. A primeira rodada acontece no próximo horário de pregão.</p>`}
      ${rod ? `<h4 class="ia-sub">O que o robô fez em cada rodada</h4>${rod}` : ""}
      ${ord ? `<h4 class="ia-sub">Ordens</h4><div class="ia-tab-w"><table class="ia-tab ia-ord"><thead><tr><th scope="col">Quando</th><th scope="col">Lado</th><th scope="col">Ação</th><th scope="col">Qtd.</th><th scope="col">Preço</th><th scope="col">Motivo</th></tr></thead><tbody>${ord}</tbody></table></div>` : ""}
      ${fech ? `<h4 class="ia-sub">Teses encerradas</h4><ul class="ia-fech">${fech}</ul>` : ""}
    </div>`;
  }

  async function areaMembros() {
    const box = $("#iaMembros"), S = window.S7;
    const head = `<div class="section-head"><h2>Posições, teses e decisões</h2>
      <p class="sub">Cada ação comprada tem uma tese com alvo. O robô vende quando o alvo chega ou quando a tese deixa de valer, e relata cada rodada em português simples.</p></div>`;
    if (!PV && !S.user()) { box.innerHTML = head + `<div class="chart-card ia-gate"><p>Crie uma conta grátis e assine para ver as posições, as teses e os relatos de cada rodada.</p><a class="btn btn-primary" href="register.html">Criar conta</a></div>`; return; }
    if (!PV && !S.isMember()) { box.innerHTML = head + `<div class="chart-card ia-gate"><p>As posições, as teses e os relatos fazem parte do Seven7 Completo.</p><a class="btn btn-primary" href="plans.html">Ver o plano</a></div>`; return; }
    box.innerHTML = head + `<p class="muted-note">Carregando…</p>`;
    let d = null;
    try { d = PV ? await (await fetch("data/ia_carteiras.json", { cache: "no-cache" })).json() : await S.payload("ia_carteiras"); } catch (e) { d = null; }
    if (!d || !d.livros) { box.innerHTML = head + `<p class="muted-note">Os detalhes ainda não foram publicados. Tente de novo depois da próxima rodada.</p>`; return; }
    box.innerHTML = head + ORDEM.filter(k => d.livros[k]).map(k => membros(d.livros[k])).join("");
  }

  async function inicia() {
    try {
      const d = await (await fetch("data/ia_publico.json", { cache: "no-cache" })).json();
      const L = ORDEM.filter(k => d.livros[k]).map(k => d.livros[k]);
      const falta = ORDEM.filter(k => !d.livros[k]).map(k => k === "BR" ? `<article class="chart-card ia-livro ia-vazio"><h2>Carteira de IA B3</h2><p class="muted-note">Começa em 03/12/2026 com R$ 100 mil virtuais. A curva aparece depois da primeira rodada (10:30, 13:00 ou 16:00 de Brasília).</p></article>` : "").join("");
      $("#iaLivros").innerHTML = L.map(cartao).join("") + falta;
    } catch (e) {
      $("#iaLivros").innerHTML = `<p class="muted-note">Não foi possível carregar as carteiras. Recarregue a página.</p>`;
    }
    areaMembros();
  }
  if (window.S7 && window.S7.pronto) inicia(); else document.addEventListener("s7:auth", inicia, { once: true });
})();
