/* Seven7: Carteiras de IA (carteira-ia.html).
   Público: data/ia_publico.json (curva e métricas, sem tickers).
   Membros: member_payloads "ia_carteiras" (posições, teses, ordens, relatos das rodadas). */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // idioma: o app.js troca PT/EN (S7App.lang) e dispara "s7:lang"; os relatos e teses do robô são escritos em português
  const EN = () => !!(window.S7App && window.S7App.lang === "en");
  const tx = (pt, en) => (EN() ? en : pt);
  const nf = (v, d = 2) => v == null || !isFinite(v) ? "—" : Number(v).toLocaleString(EN() ? "en-US" : "pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const NOME_EN = { "Carteira de IA EUA": "AI Portfolio US", "Carteira de IA B3": "AI Portfolio B3 (Brazil)" };
  const REGRAS_EN = { US: "US stocks, long-only, up to 12% per stock, minimum 5% cash, 3 rounds per session (10:00, 12:30 and 15:00 New York time). Paper account at Interactive Brokers.",
    BR: "IBrX stocks with average volume of at least R$ 20 million/day, long-only, up to 12% per stock, minimum 5% cash earning CDI (the Brazilian interbank rate), 3 rounds per session (10:30, 13:00 and 16:00 Brasília time). Virtual portfolio: orders filled at the last price with a cost of 0.05% per side." };
  const nomeL = L => (EN() && NOME_EN[L.nome]) || L.nome;
  const REGIME_EN = { alta: "high", baixa: "low", media: "medium", "média": "medium", normal: "normal", calma: "calm", estresse: "stress" };
  const regimeNome = r => (EN() && REGIME_EN[r]) || r;
  const pct = (v, d = 2) => v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : "") + nf(v, d) + "%";
  const cor = v => v == null ? "" : v > 0 ? "ia-pos" : v < 0 ? "ia-neg" : "";
  const moeda = (m, v, d = 0) => (m === "BRL" ? "R$ " : "US$ ") + nf(v, d);
  const dataBR = s => { if (!s) return "—"; const [a, m, d] = s.slice(0, 10).split("-"); return (EN() ? `${m}/${d}/${a}` : `${d}/${m}/${a}`) + (s.length > 10 ? " " + s.slice(11, 16) : ""); };
  const PV = /[?&]preview=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const ORDEM = ["US", "BR"];
  const CONV_ = { low: ["baixa", "low"], medium: ["média", "medium"], high: ["alta", "high"] };
  const conv = c => (CONV_[c] ? tx(...CONV_[c]) : c);

  // ------------------------------------------------------------------ gráfico: patrimônio indexado a 100 x índice (x CDI)
  function grafico(L) {
    const c = L.curva, W = 640, H = 200;
    const s = [{ k: "nav", v: c.map(p => 100 * p.nav / L.capital), cls: "ia-l-nav", nome: EN() ? "AI " + L.mercado : L.nome.replace("Carteira de IA ", "IA ") },
               { k: "bench", v: c.map(p => p.bench), cls: "ia-l-bench", nome: L.bench_nome }];
    if (c[0].cdi != null) s.push({ k: "cdi", v: c.map(p => p.cdi), cls: "ia-l-cdi", nome: "CDI" });
    // escala mínima de ±2% em torno de 100: oscilação pequena não parece tombo
    const all = s.flatMap(x => x.v), lo = Math.min(...all, 98), hi = Math.max(...all, 102), sp = hi - lo, pad = sp * 0.08;
    const n = c.length, X = i => (n < 2 ? W / 2 : i / (n - 1) * W).toFixed(1), Y = v => (H - (v - lo + pad) / (sp + 2 * pad) * H).toFixed(1);
    const linha = x => n < 2 ? "" : `<path class="${x.cls}" d="${x.v.map((v, i) => `${i ? "L" : "M"}${X(i)},${Y(v)}`).join("")}"/>`;
    const fim = x => `<circle class="${x.cls}-pt" cx="${X(n - 1)}" cy="${Y(x.v[n - 1])}" r="3.5"/>`;
    return `<figure class="ia-fig">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${tx("Patrimônio da carteira comparado com", "Portfolio value compared with")} ${esc(L.bench_nome)}, ${tx("base 100", "base 100")}">
        <line x1="0" x2="${W}" y1="${Y(100)}" y2="${Y(100)}" class="ia-base"/>${s.map(linha).join("")}${s.map(fim).join("")}</svg>
      <figcaption class="ia-leg">${s.map(x => `<span><i class="${x.cls}-k"></i>${esc(x.nome)} ${pct(x.v[n - 1] - 100)}</span>`).join("")}</figcaption>
      <div class="ia-axis"><span>${dataBR(c[0].d)}</span><span>${tx("base 100", "base 100")} = ${moeda(L.moeda, L.capital)}</span><span>${dataBR(c[n - 1].d)}</span></div>
    </figure>`;
  }

  function cartao(L) {
    const m = L.metricas, ab = m.alfa_beta;
    const faltam = Math.max(0, m.min_pregoes_alfa - m.pregoes);
    const nav = L.capital * (1 + m.retorno_pct / 100);
    return `<article class="chart-card ia-livro" aria-labelledby="ia-t-${L.mercado}">
      <header class="ia-head"><h2 id="ia-t-${L.mercado}">${esc(nomeL(L))}</h2>
        <p class="muted-note">${EN() ? `Since ${dataBR(L.inicio)}, ${m.pregoes} ${m.pregoes === 1 ? "session" : "sessions"}. Last round: ${dataBR(m.ultima_rodada)}${L.mercado === "US" ? " (New York)" : " (Brasília)"}.`
          : `Desde ${dataBR(L.inicio)}, ${m.pregoes} ${m.pregoes === 1 ? "pregão" : "pregões"}. Última rodada: ${dataBR(m.ultima_rodada)}${L.mercado === "US" ? " (Nova York)" : ""}.`}</p></header>
      <div class="ia-nav"><span class="ia-nav-v">${moeda(L.moeda, nav)}</span><span class="${cor(m.retorno_pct)}">${pct(m.retorno_pct)}</span></div>
      ${grafico(L)}
      <dl class="ia-met">
        <div><dt>${esc(L.bench_nome)}</dt><dd class="${cor(m.bench_pct)}">${pct(m.bench_pct)}</dd></div>
        ${m.cdi_pct != null ? `<div><dt>${tx("CDI no período", "CDI over the period")}</dt><dd>${pct(m.cdi_pct)}</dd></div>` : ""}
        <div><dt>${tx("Queda máxima", "Max drawdown")}</dt><dd>${pct(m.max_dd_pct)}</dd></div>
        <div><dt>${tx("Em caixa", "In cash")}</dt><dd>${nf(m.caixa_pct, 1)}%</dd></div>
        <div><dt>${tx("Ações na carteira", "Stocks held")}</dt><dd>${m.n_posicoes}</dd></div>
        <div><dt>${tx("Ordens executadas", "Orders filled")}</dt><dd>${m.n_ordens}</dd></div>
        <div><dt>${tx("Alfa anual", "Annual alpha")}</dt><dd>${ab ? pct(ab.alfa_anual_pct) : `<span class="muted-note">${EN() ? `in ${faltam} ${faltam === 1 ? "session" : "sessions"}` : `daqui a ${faltam} ${faltam === 1 ? "pregão" : "pregões"}`}</span>`}</dd></div>
        <div><dt>Beta</dt><dd>${ab ? nf(ab.beta) : "—"}</dd></div>
      </dl>
      <p class="muted-note ia-regras">${esc((EN() && REGRAS_EN[L.mercado]) || L.regras)}</p>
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
        <td>${esc(conv(p.conviccao) || "—")}</td>
        <td><span class="ia-rg ia-rg-${esc(p.regime || "x")}">${esc(regimeNome(p.regime) || "—")}</span></td></tr>
      <tr class="ia-tese-l"><td colspan="9"><details><summary>${tx("Tese de", "Thesis for")} ${esc(p.tk)}</summary><p>${esc(p.tese || tx("Sem tese salva.", "No saved thesis."))}</p>
        <p class="muted-note">${tx("Salva em", "Saved on")} ${dataBR(p.tese_em)}.</p></details></td></tr>`).join("");
    const ord = (L.ordens || []).map(o => `<tr><td>${dataBR(o.ts)}</td><td class="${o.side === "BUY" ? "ia-pos" : "ia-neg"}">${o.side === "BUY" ? tx("Compra", "Buy") : tx("Venda", "Sell")}</td>
        <td><b>${esc(o.symbol)}</b></td><td>${nf(o.qty, 0)}</td><td>${nf(o.fill_px)}</td><td class="ia-motivo">${esc(o.reason)}</td></tr>`).join("");
    const fech = (L.teses_fechadas || []).map(t => `<li><b>${esc(t.symbol)}</b>: ${esc(t.narrative || t.motivo || "")}${t.saida_px ? ` <span class="muted-note">${EN() ? `Exited at ${nf(t.saida_px)} on ${dataBR(t.saida_em)}.` : `Saída a ${nf(t.saida_px)} em ${dataBR(t.saida_em)}.`}</span>` : ""}</li>`).join("");
    const rod = (L.rodadas || []).map((r, i) => `<details class="ia-rod"${i ? "" : " open"}><summary>${dataBR(r.hora)}: ${tx("patrimônio", "portfolio value")} ${moeda(M, r.nav)}, ${tx("caixa", "cash")} ${moeda(M, r.caixa)}</summary>
        <div class="ia-relato">${r.falha ? `<p class="muted-note">${tx("Esta rodada não aconteceu por uma falha técnica no serviço de IA. Nenhuma ordem foi enviada e a carteira ficou como estava.", "This round did not run because of a technical failure in the AI service. No orders were sent and the portfolio stayed as it was.")}</p>` : relato(r.relato)}</div></details>`).join("");
    return `<div class="ia-mem-livro">
      <h3 class="ia-mem-h">${esc(nomeL(L))}</h3>
      ${P.length ? `<div class="ia-tab-w"><table class="ia-tab">
        <caption class="sr-only">${tx("Posições da", "Positions of")} ${esc(nomeL(L))}</caption>
        <thead><tr>${(EN() ? ["Stock", "Weight", "Cost", "Price", "Return", "Target", "To target", "Conviction"] : ["Ação", "Peso", "Custo", "Preço", "Resultado", "Alvo", "Até o alvo", "Convicção"]).map(x => `<th scope="col">${x}</th>`).join("")}<th scope="col"><abbr title="${tx("Regime de volatilidade do modelo de Markov (função RGM do Terminal). Só informação: o robô não usa.", "Volatility regime from the Markov model (Terminal RGM function). Information only: the bot does not use it.")}">Regime</abbr></th></tr></thead>
        <tbody>${linhas}</tbody></table></div>
        <p class="muted-note">${tx("Caixa", "Cash")}: ${moeda(M, L.caixa)}. ${tx("O regime é o de volatilidade do Terminal (RGM), mostrado só como informação: o robô não o usa.", "The regime is the Terminal's volatility regime (RGM), shown for information only: the bot does not use it.")}</p>`
        : `<p class="muted-note">${tx("A carteira ainda não tem posições. A primeira rodada acontece no próximo horário de pregão.", "The portfolio has no positions yet. The first round runs at the next trading session.")}</p>`}
      ${rod ? `<h4 class="ia-sub">${tx("O que o robô fez em cada rodada", "What the bot did in each round")}</h4>${EN() ? `<p class="muted-note">The bot writes its reports, theses and order reasons in Portuguese.</p>` : ""}${rod}` : ""}
      ${ord ? `<h4 class="ia-sub">${tx("Ordens", "Orders")}</h4><div class="ia-tab-w"><table class="ia-tab ia-ord"><thead><tr>${(EN() ? ["When", "Side", "Stock", "Qty.", "Price", "Reason"] : ["Quando", "Lado", "Ação", "Qtd.", "Preço", "Motivo"]).map(x => `<th scope="col">${x}</th>`).join("")}</tr></thead><tbody>${ord}</tbody></table></div>` : ""}
      ${fech ? `<h4 class="ia-sub">${tx("Teses encerradas", "Closed theses")}</h4><ul class="ia-fech">${fech}</ul>` : ""}
    </div>`;
  }

  async function areaMembros() {
    const box = $("#iaMembros"), S = window.S7;
    const head = `<div class="section-head"><h2>${tx("Posições, teses e decisões", "Positions, theses and decisions")}</h2>
      <p class="sub">${tx("Cada ação comprada tem uma tese com alvo. O robô vende quando o alvo chega ou quando a tese deixa de valer, e relata cada rodada em português simples.", "Every stock bought has a thesis with a target. The bot sells when the target is reached or when the thesis no longer holds, and reports each round in plain language (in Portuguese).")}</p></div>`;
    if (!PV && !S.user()) { box.innerHTML = head + `<div class="chart-card ia-gate"><p>${tx("Crie uma conta grátis e assine para ver as posições, as teses e os relatos de cada rodada.", "Create a free account and subscribe to see the positions, theses and reports from each round.")}</p><a class="btn btn-primary" href="register.html">${tx("Criar conta", "Create account")}</a></div>`; return; }
    if (!PV && !S.isMember()) { box.innerHTML = head + `<div class="chart-card ia-gate"><p>${tx("As posições, as teses e os relatos fazem parte do Seven7 Completo.", "Positions, theses and reports are part of Seven7 Complete.")}</p><a class="btn btn-primary" href="plans.html">${tx("Ver o plano", "See the plan")}</a></div>`; return; }
    box.innerHTML = head + `<p class="muted-note">${tx("Carregando…", "Loading…")}</p>`;
    let d = null;
    try { d = PV ? await (await fetch("data/ia_carteiras.json", { cache: "no-cache" })).json() : await S.payload("ia_carteiras"); } catch (e) { d = null; }
    if (!d || !d.livros) { box.innerHTML = head + `<p class="muted-note">${tx("Os detalhes ainda não foram publicados. Tente de novo depois da próxima rodada.", "The details have not been published yet. Try again after the next round.")}</p>`; return; }
    box.innerHTML = head + ORDEM.filter(k => d.livros[k]).map(k => membros(d.livros[k])).join("");
  }

  async function inicia() {
    document.title = tx("Carteiras de IA — Seven7", "AI portfolios — Seven7");
    try {
      const d = await (await fetch("data/ia_publico.json", { cache: "no-cache" })).json();
      const L = ORDEM.filter(k => d.livros[k]).map(k => d.livros[k]);
      const falta = ORDEM.filter(k => !d.livros[k]).map(k => k === "BR" ? `<article class="chart-card ia-livro ia-vazio"><h2>${tx("Carteira de IA B3", "AI Portfolio B3 (Brazil)")}</h2><p class="muted-note">${tx("Começa em 03/12/2026 com R$ 100 mil virtuais. A curva aparece depois da primeira rodada (10:30, 13:00 ou 16:00 de Brasília).", "Starts on 12/03/2026 with R$ 100,000 in virtual money. The curve appears after the first round (10:30, 13:00 or 16:00 Brasília time).")}</p></article>` : "").join("");
      $("#iaLivros").innerHTML = L.map(cartao).join("") + falta;
    } catch (e) {
      $("#iaLivros").innerHTML = `<p class="muted-note">${tx("Não foi possível carregar as carteiras. Recarregue a página.", "Could not load the portfolios. Reload the page.")}</p>`;
    }
    areaMembros();
  }
  // troca de idioma: redesenha os cartões e a área de membros (os dados vêm do cache do navegador)
  let LANG_ATUAL = null, INICIADO = false;
  document.addEventListener("s7:lang", () => {
    const l = EN() ? "en" : "pt";
    if (l === LANG_ATUAL) return;
    LANG_ATUAL = l;
    if (INICIADO) inicia();
  });
  const comeca = () => { INICIADO = true; LANG_ATUAL = EN() ? "en" : "pt"; inicia(); };
  if (window.S7 && window.S7.pronto) comeca(); else document.addEventListener("s7:auth", comeca, { once: true });
})();
