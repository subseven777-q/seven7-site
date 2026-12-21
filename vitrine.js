/* Home: abertura com o Terminal em destaque (aba "Terminal") e o check-up da carteira como segunda aba.
   A vitrine usa só dados públicos (data/*.json) e um gráfico público do TradingView; o Terminal completo
   (terminal.html) continua exigindo a conta grátis. */
(function () {
  "use strict";
  const $ = s => document.querySelector(s);
  const EN = () => ((window.S7App && window.S7App.lang) || "pt") === "en";
  const tx = (pt, en) => (EN() ? en : pt);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const nf = (v, d = 2) => (v == null || isNaN(v) ? "—" : Number(v).toLocaleString(EN() ? "en-US" : "pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const pct = (v, d = 2) => (v == null || isNaN(v) ? "—" : (v > 0 ? "+" : "") + nf(v, d) + "%");
  const cls = v => (v > 0 ? "up" : v < 0 ? "dn" : "");
  const D = {};

  // ---------------- abas ----------------
  function aba(qual, foco) {
    const t = qual === "checkup" ? "checkup" : "terminal";
    document.querySelectorAll(".vit-tabs [data-vit-tab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.vitTab === t)));
    $("#vitTerm").hidden = t !== "terminal"; $("#vitCheck").hidden = t !== "checkup";
    if (t === "terminal") grafico();
    if (foco && t === "checkup") { const i = $("#qqHost input"); if (i) setTimeout(() => i.focus({ preventScroll: true }), 50); }
  }
  function ligaAbas() {
    document.addEventListener("click", e => {
      const b = e.target.closest("[data-vit-tab]"); if (!b) return;
      e.preventDefault(); aba(b.dataset.vitTab, true);
      if (b.dataset.vitTab === "checkup") $(".vit-tabs").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    const tabs = [...document.querySelectorAll(".vit-tabs [role=tab]")];
    tabs.forEach((t, i) => t.addEventListener("keydown", e => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); aba(n.dataset.vitTab);
    }));
    const porHash = () => { if (/^#(quantificar|checkup)/.test(location.hash)) aba("checkup"); };
    window.addEventListener("hashchange", porHash); porHash();
  }

  // ---------------- vitrine ----------------
  async function dados() {
    const get = async f => { try { const r = await fetch(`data/${f}?t=${Math.floor(Date.now() / 600000)}`); return r.ok ? await r.json() : null; } catch (e) { return null; } };
    [D.reg, D.br, D.us, D.rgs, D.sec] = await Promise.all(["regime.json", "intraday_br.json", "intraday_us.json", "regimes.json", "sectors.json"].map(get));
  }
  const RGC = ["var(--t-ok)", "var(--t-at)", "var(--t-al)"];
  function pMercado() {
    const linha = (k, nome) => {
      const r = D.reg && D.reg[k], s = D.sec && D.sec[k] && D.sec[k].indice, a = D.rgs && D.rgs.mercados && D.rgs.mercados[k];
      const r2 = a && a.amplitude && a.amplitude.barra && a.amplitude.barra.r2, alta = r2 && r2.length ? r2[r2.length - 1] : null;
      return `<tr><td>${nome}<br><small>${esc(r ? r.index : "")}</small></td>
        <td class="num ${cls(s && s.r1d)}">${pct(s && s.r1d)}</td>
        <td class="num">${r ? `<span class="vit-chip ${r.stress ? "al" : "ok"}">${r.stress ? tx("Estresse", "Stress") : tx("Calmo", "Calm")}</span><br><small>vol 20d ${nf(r.vol20, 0)}%</small>` : "—"}</td>
        <td class="num">${alta != null ? nf(alta, 0) + "%" : "—"}</td></tr>`;
    };
    return `<table class="vit-tb"><thead><tr><th>${tx("Mercado", "Market")}</th><th class="num">${tx("Dia", "Day")}</th><th class="num">${tx("Regime", "Regime")}</th><th class="num">${tx("Ações em vol alta", "Stocks in high vol")}</th></tr></thead>
      <tbody>${linha("BR", tx("Brasil", "Brazil"))}${linha("US", tx("EUA", "US"))}</tbody></table>
      <p class="vit-nota">${tx("Regime: volatilidade dos últimos 20 pregões contra a do último ano. Ações em vol alta: parte do universo que o modelo de Markov classifica em volatilidade alta hoje.", "Regime: last 20 sessions' volatility against the last year's. Stocks in high vol: share of the universe the Markov model puts in high volatility today.")}</p>`;
  }
  function pMapa() {
    const a = D.rgs && D.rgs.mercados && D.rgs.mercados.BR; if (!a) return `<p class="vit-nota">—</p>`;
    const at = Object.entries(a.ativos || {}).filter(([, v]) => v && v.barra);
    const n = [0, 0, 0]; at.forEach(([, v]) => n[v.barra.e]++);
    const est = EN() ? ["low", "medium", "high"] : ["baixa", "média", "alta"];
    const tiles = at.sort((x, y) => y[1].barra.e - x[1].barra.e || x[0].localeCompare(y[0])).slice(0, 48)
      .map(([tk, v]) => `<span class="vit-tile" style="--rg:${RGC[v.barra.e]}" title="${esc(v.nome || tk)}: ${est[v.barra.e]}">${esc(tk)}</span>`).join("");
    return `<div class="vit-leg">${n.map((q, i) => `<span><i style="background:${RGC[i]}"></i>${est[i]} <b>${q}</b></span>`).join("")}</div><div class="vit-tiles">${tiles}</div>`;
  }
  function pMovers() {
    const q = D.br && D.br.quotes; if (!q) return `<p class="vit-nota">—</p>`;
    const l = Object.entries(q).filter(([, v]) => v && v.chg_pct != null).sort((a, b) => b[1].chg_pct - a[1].chg_pct);
    const row = ([tk, v]) => `<tr><td>${esc(tk)}</td><td class="num">${nf(v.last)}</td><td class="num ${cls(v.chg_pct)}">${pct(v.chg_pct)}</td></tr>`;
    return `<div class="vit-two"><table class="vit-tb"><thead><tr><th>${tx("Altas", "Gainers")}</th><th></th><th></th></tr></thead><tbody>${l.slice(0, 5).map(row).join("")}</tbody></table>
      <table class="vit-tb"><thead><tr><th>${tx("Baixas", "Losers")}</th><th></th><th></th></tr></thead><tbody>${l.slice(-5).reverse().map(row).join("")}</tbody></table></div>
      <p class="vit-nota">B3 · ${esc(D.br.asof_local || "")} · ${tx(`atraso de ${D.br.delay_min || 15} min`, `${D.br.delay_min || 15} min delay`)}</p>`;
  }
  const PAINEIS = [
    { c: "GP", n: ["Gráfico", "Price chart"], a: "IBOV", id: "vitChart" },
    { c: "RGI", n: ["Mercado em números", "Market in numbers"], f: pMercado },
    { c: "RMAP", n: ["Regime de cada ação da B3", "Regime of every B3 stock"], a: "BR", f: pMapa },
    { c: "MOST", n: ["Maiores altas e baixas", "Top movers"], a: "BR", f: pMovers, w: 1 },
  ];
  const CMDS = ["PETR4 GP", "RMAP BR", "PHLT", "VALE3 RGM", "SECT US", "BTMM", "ITUB4 FA"];
  function monta() {
    const h = $("#vitHost"); if (!h) return;
    h.innerHTML = `<div class="vit-bar"><span class="vit-brand">S7<small>QUANT TERMINAL</small></span>
        <a class="vit-cmd" href="terminal.html" aria-label="${tx("Abrir o Terminal", "Open the Terminal")}"><span>&gt;</span><b id="vitType"></b><i class="vit-caret"></i></a>
        <a class="vit-open" href="terminal.html">${tx("Abrir o Terminal completo", "Open the full Terminal")} ↗</a></div>
      <div class="vit-grid">${PAINEIS.map((p, i) => `<section class="vit-p${p.id ? " vit-p-chart" : ""}${p.w ? " vit-p-wide" : ""}"><header><span class="tp-n">${i + 1}</span><span class="tp-code">${p.c}</span>
        <span class="tp-title">${tx(p.n[0], p.n[1])}${p.a ? " · " + p.a : ""}</span></header><div class="vit-b"${p.id ? ` id="${p.id}"` : ""}>${p.f ? p.f() : ""}</div></section>`).join("")}</div>
      <div class="vit-foot">${tx("Prévia com dados reais. No Terminal completo: 36 funções, 4 painéis livres, regime de cada ativo, notícias e a sua carteira.", "Preview with real data. In the full Terminal: 36 functions, 4 free panels, the regime of every asset, news and your portfolio.")}</div>`;
    CHART = false; if (!$("#vitTerm").hidden) grafico();
  }
  let CHART = false;
  function grafico() {                                   // gráfico público do TradingView: só carrega com a aba aberta
    const h = $("#vitChart"); if (!h || CHART) return; CHART = true;
    const box = document.createElement("div"); box.className = "tradingview-widget-container"; box.style.height = "100%";
    const w = document.createElement("div"); w.className = "tradingview-widget-container__widget"; w.style.height = "100%"; box.appendChild(w);
    const s = document.createElement("script"); s.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js"; s.async = true;
    s.textContent = JSON.stringify({ autosize: true, symbol: "BMFBOVESPA:IBOV", interval: "D", timezone: "America/Sao_Paulo", theme: "dark", style: "1",
      locale: EN() ? "en" : "br", backgroundColor: "#0a0c0f", gridColor: "rgba(255,255,255,0.05)", hide_top_toolbar: true, hide_legend: false,
      allow_symbol_change: false, save_image: false, isTransparent: false, studies: ["STD;SMA"] });
    box.appendChild(s); h.innerHTML = ""; h.appendChild(box);
  }
  let tipo = null;
  function digita() {                                    // a barra de comando "digita" funções do Terminal (para com movimento reduzido)
    clearTimeout(tipo); const el = $("#vitType"); if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = "PETR4 GP"; return; }
    let k = 0, i = 0, apaga = false;
    const passo = () => {
      const c = CMDS[k % CMDS.length];
      if (!apaga) { i++; el.textContent = c.slice(0, i); if (i >= c.length) { apaga = true; tipo = setTimeout(passo, 1600); return; } tipo = setTimeout(passo, 90); }
      else { i--; el.textContent = c.slice(0, i); if (i <= 0) { apaga = false; k++; tipo = setTimeout(passo, 300); return; } tipo = setTimeout(passo, 35); }
    };
    passo();
  }

  async function comeca() {
    if (!$("#vitHost")) return;
    ligaAbas(); monta(); digita();
    await dados(); monta(); digita();
    document.addEventListener("s7:lang", () => { monta(); digita(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", comeca); else comeca();
})();
