/* ============ Seven7 Terminal — mesa quant no estilo Bloomberg ============
   Funções por CÓDIGO digitadas na barra de comando ("PETR4 GP", "TOP", "ECO BR"), 4 painéis, layouts prontos.
   Fontes: widgets do TradingView (bolsas com atraso, cripto ao vivo) + Hyperliquid (perpétuos, em perp.js) + coletor Seven7 na nuvem
   (member_payloads: term_news, term_macro) + intraday público (data/intraday_*.json) + sinais/portfólio do
   Supabase (RLS por plano). app.js faz o portão de membros e chama S7Terminal.boot(api). */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let API = null, ROOT = null, NEWS = null, MACRO = null, INTRA = {}, SIGS = null, PF = null, REGIME = null, HEDGES = null, SECTS = null, REGRA = null, REGS = null, RGID = null;
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
               set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sem storage: segue sem salvar */ } } };
  const PT = () => !API || API.lang !== "en";
  const tx = (pt, en) => (PT() ? pt : en);
  const loc = () => (PT() ? "pt-BR" : "en-US");
  const nf = (v, d = 2) => (v == null || !isFinite(v) ? "—" : new Intl.NumberFormat(loc(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(v));
  const pct = (v, d = 2) => (v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : "") + nf(v, d) + "%");
  const cls = v => (v > 0 ? "up" : v < 0 ? "dn" : "");

  // ---------------- símbolos ----------------
  // símbolos conferidos nos widgets em 26/10/2026 (TVC:VIX/DXY/US10Y, índices TVC da Ásia/Europa e futuros CBOT/ICE/
  // COMEX/NYMEX NÃO são liberados para widgets → CFDs equivalentes da Capital.com/OANDA, que são)
  const ALIAS = {
    IBOV: "BMFBOVESPA:IBOV", SMLL: "BMFBOVESPA:SMLL", IFIX: "BMFBOVESPA:IFIX", WIN: "BMFBOVESPA:WIN1!", DOL: "BMFBOVESPA:DOL1!",
    DI: "BMFBOVESPA:DI1F2027", BOI: "BMFBOVESPA:BGI1!", SPX: "FOREXCOM:SPXUSD", ES: "FOREXCOM:SPXUSD", NDX: "FOREXCOM:NSXUSD",
    NQ: "FOREXCOM:NSXUSD", DJI: "FOREXCOM:DJI", DXY: "CAPITALCOM:DXY", VIX: "CAPITALCOM:VIX", USDBRL: "FX_IDC:USDBRL",
    BRL: "FX_IDC:USDBRL", DOLAR: "FX_IDC:USDBRL", EURUSD: "FX:EURUSD", OIL: "TVC:USOIL", WTI: "TVC:USOIL", BRENT: "TVC:UKOIL",
    GOLD: "TVC:GOLD", OURO: "TVC:GOLD", SILVER: "TVC:SILVER", COPPER: "CAPITALCOM:COPPER", NATGAS: "CAPITALCOM:NATURALGAS",
    BTC: "BITSTAMP:BTCUSD", ETH: "BITSTAMP:ETHUSD", DAX: "XETR:DAX", UKX: "CAPITALCOM:UK100", NKY: "CAPITALCOM:J225",
    HSI: "CAPITALCOM:HK50", SX5E: "CAPITALCOM:EU50", A50: "CAPITALCOM:CN50",
  };
  const isB3 = s => /^[A-Z]{4}\d{1,2}F?$/.test(s);
  const tvSym = s => { s = (s || "").toUpperCase(); return ALIAS[s] || (s.includes(":") ? s : isB3(s) ? "BMFBOVESPA:" + s : s); };

  // ---------------- widgets do TradingView ----------------
  // rodapé honesto por fonte (conferido em 31/12/2026 no widget: B3 e ações dos EUA saem com 15 min de atraso; cripto e perpétuos, ao vivo)
  const TVCRIPTO = /^(BITSTAMP|BINANCE|HYPERLIQUID|COINBASE|BYBIT|KRAKEN):/, TVVARIA = /^(FOREXCOM|CAPITALCOM|TVC|FX|FX_IDC|OANDA|PEPPERSTONE|XETR|EURONEXT|SSE):/;
  function credito(name, cfg) {
    if (/^(timeline|events|financials|symbol-profile)$/.test(name)) return tx("Dados: TradingView", "Data: TradingView");
    const ss = cfg.symbol ? [cfg.symbol] : cfg.symbols ? cfg.symbols.map(x => x.proName) : cfg.symbolsGroups ? cfg.symbolsGroups.flatMap(g => g.symbols.map(x => x.name)) : [];
    const cr = ss.filter(x => TVCRIPTO.test(x)).length, q = tx("Gráficos e dados: TradingView", "Charts & data: TradingView");
    if (ss.length && cr === ss.length) return q + tx(" (ao vivo)", " (live)");
    if (cr) return q + tx(" (bolsas com atraso, cripto ao vivo)", " (exchanges delayed, crypto live)");
    if (name === "forex-cross-rates" || ss.some(x => TVVARIA.test(x))) return q + tx(" (o atraso varia conforme a fonte)", " (delay varies by source)");
    return q + tx(" (15 min de atraso)", " (15-min delay)");
  }
  const TVJS = "https://s3.tradingview.com/external-embedding/embed-widget-";
  function tv(host, name, cfg) {
    host.innerHTML = "";
    const box = document.createElement("div"); box.className = "tradingview-widget-container term-tv";
    const w = document.createElement("div"); w.className = "tradingview-widget-container__widget"; box.appendChild(w);
    const s = document.createElement("script"); s.src = TVJS + name + ".js"; s.async = true; s.type = "text/javascript";
    s.textContent = JSON.stringify(Object.assign({ colorTheme: "dark", isTransparent: true, locale: PT() ? "br" : "en" }, cfg));
    box.appendChild(s); host.appendChild(box);
    const cr = document.createElement("div"); cr.className = "term-credit";
    cr.innerHTML = `<a href="https://www.tradingview.com/" rel="noopener nofollow" target="_blank">${credito(name, cfg)}</a>`;
    host.appendChild(cr);
  }
  const quotes = (host, groups) => tv(host, "market-quotes", { width: "100%", height: "100%", showSymbolLogo: true,
    symbolsGroups: groups.map(([name, syms]) => ({ name, symbols: syms.map(([s, d]) => ({ name: s, displayName: d })) })) });

  // dia/hora do regime: o mais recente entre EUA e Brasil (atualizado a cada 15 min no pregão)
  function regQuando() {
    const v = ["US", "BR"].map(k => REGIME[k]).filter(x => x && x.dia && x.hora).sort((a, b) => (a.dia + a.hora < b.dia + b.hora ? 1 : -1))[0];
    return v ? v.dia.split("-").reverse().join("/") + " " + v.hora : REGIME.asof.split("-").reverse().join("/");
  }
  // ---------------- dados Seven7 ----------------
  async function loadFeeds(force) {
    if (!API) return;
    // leitura que falhou (null: rede, sessão expirando) não apaga o que já está na tela; tenta de novo uma vez
    const pl = async k => { let v = await API.payload(k); if (v === null) { await new Promise(r => setTimeout(r, 1500)); v = await API.payload(k); } return v; };
    if (force || !NEWS) { const n = await pl("term_news"); if (n) NEWS = n; }
    if (force || !MACRO) { const m = await pl("term_macro"); if (m) MACRO = m; }
    for (const m of ["us", "br"]) {
      try { const r = await fetch(`data/intraday_${m}.json?t=${Math.floor(Date.now() / 60000)}`); INTRA[m] = r.ok ? await r.json() : null; }
      catch (e) { INTRA[m] = null; }
    }
    try { const r = await fetch(`data/regime.json?t=${Math.floor(Date.now() / 60000)}`); if (r.ok) REGIME = await r.json(); } catch (e) { /* mantém o último bom */ }
    try { const r = await fetch(`data/regime_regra.json?t=${Math.floor(Date.now() / 600000)}`); if (r.ok) REGRA = await r.json(); } catch (e) { /* mantém o último bom */ }
    try { const r = await fetch(`data/sectors.json?t=${Math.floor(Date.now() / 60000)}`); if (r.ok) SECTS = await r.json(); } catch (e) { /* mantém o último bom */ }
    try { const r = await fetch(`data/regimes.json?t=${Math.floor(Date.now() / 600000)}`); if (r.ok) REGS = await r.json(); } catch (e) { /* mantém o último bom */ }
    try { const r = await fetch(`data/regime_intradiario.json?t=${Math.floor(Date.now() / 60000)}`); if (r.ok) RGID = await r.json(); } catch (e) { /* mantém o último bom */ }
    HEDGES = null;
    if (API.sb && API.member && !API.preview) {
      try { const { data } = await API.sb.from("signals").select("ticker,state,pct_in_range,price").in("ticker", ["__HEDGE__", "__HEDGE_BR__"]); HEDGES = data || null; }
      catch (e) { HEDGES = null; }
    }
  }
  // amplitude (breadth) do dia no universo Seven7: quantas ações sobem, média da variação
  function breadth(k) {
    const d = INTRA[k]; if (!d || !d.quotes) return null;
    const v = Object.values(d.quotes).map(q => q.chg_pct).filter(x => x != null && isFinite(x));
    if (!v.length) return null;
    const up = v.filter(x => x > 0).length;
    return { n: v.length, up, dn: v.filter(x => x < 0).length, pct: up / v.length * 100, avg: v.reduce((a, b) => a + b, 0) / v.length, asof: d.asof_local || d.asof_ny };
  }
  const SITC = ["s-al", "s-at", "s-ok"];
  const MESES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dPartes = x => { let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(x || ""); if (m) return [m[1], m[2], m[3]]; m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(x || ""); return m ? [m[3], m[2], m[1]] : null; };
  const dLoc = x => { const d = dPartes(x); return !d ? esc(x || "") : PT() ? `${d[2]}/${d[1]}/${d[0]}` : `${+d[2]} ${MESES[d[1] - 1]} ${d[0]}`; };
  const ago = iso => {
    if (!iso) return "—";
    const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (m < 60) return tx(`há ${m} min`, `${m} min ago`);
    if (m < 1440) return tx(`há ${Math.round(m / 60)} h`, `${Math.round(m / 60)} h ago`);
    return dLoc(new Date(iso).toLocaleDateString("sv-SE"));
  };
  const missing = what => `<div class="term-empty">${tx(`${what} ainda indisponível. O coletor na nuvem atualiza a cada 15 min.`,
    `${what} not available yet. The cloud collector refreshes every 15 min.`)}</div>`;

  // ---------------- funções ----------------
  function newsFn(region) {
    return (host, arg) => {
      const regs = { ALL: tx("Todas", "All"), BR: tx("Brasil", "Brazil"), GLOBAL: "Global", BC: tx("Bancos centrais", "Central banks") };
      let reg = region, q = (arg || "").toLowerCase();
      const paint = () => {
        if (!NEWS || !NEWS.itens) { host.innerHTML = missing(tx("O feed de notícias", "The news feed")); return; }
        const its = NEWS.itens.filter(x => (reg === "ALL" || x.r === reg) && (!q || x.t.toLowerCase().includes(q) || x.s.toLowerCase().includes(q)));
        host.innerHTML = `<div class="term-tools">${Object.entries(regs).map(([k, v]) => `<button class="term-chip ${k === reg ? "on" : ""}" data-r="${k}">${v}</button>`).join("")}
          <input class="term-search" placeholder="${tx("filtrar…", "filter…")}" value="${esc(q)}"><span class="term-asof">${its.length} · ${ago(NEWS.asof)}</span></div>
          <ol class="term-news">${its.slice(0, 120).map(x => `<li><span class="tn-t">${new Date(x.d).toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" })}</span>
            <span class="tn-s tn-${x.r}">${esc(x.s)}</span><a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">${esc(x.t)}</a></li>`).join("")}</ol>`;
        host.querySelectorAll(".term-chip").forEach(b => b.onclick = () => { reg = b.dataset.r; paint(); });
        const si = host.querySelector(".term-search");
        si.oninput = () => { q = si.value.toLowerCase(); const p = si.selectionStart; paint(); const n = host.querySelector(".term-search"); n.focus(); n.setSelectionRange(p, p); };
      };
      paint();
    };
  }
  // CN de ação da B3: o TradingView quase não tem notícias de B3 nos widgets → filtra as manchetes do feed Seven7
  const NOMES = { PETR: "petrobras", VALE: "vale ",ITUB: "itaú|itau", BBDC: "bradesco", BBAS: "banco do brasil|bbas", ABEV: "ambev",
    B3SA: "b3 ", WEGE: "weg", RENT: "localiza", SUZB: "suzano", PRIO: "prio", AXIA: "eletrobras|axia", ELET: "eletrobras|axia",
    MGLU: "magazine luiza|magalu", LREN: "renner", RADL: "raia", GGBR: "gerdau", GOAU: "gerdau", CSNA: "csn", USIM: "usiminas",
    EMBJ: "embraer", EMBR: "embraer", JBSS: "jbs", MBRF: "brf|marfrig", SBSP: "sabesp", CMIG: "cemig", HAPV: "hapvida",
    RDOR: "rede d'or|rede d’or", BPAC: "btg", ITSA: "itaúsa|itausa", VIVT: "vivo|telefônica", TIMS: "tim ", CSAN: "cosan",
    RAIL: "rumo", VBBR: "vibra", UGPA: "ultrapar", ENEV: "eneva", EQTL: "equatorial", KLBN: "klabin", CYRE: "cyrela", MRVE: "mrv",
    AZUL: "azul", GOLL: "gol ", CVCB: "cvc", IRBR: "irb", BRAP: "bradespar", TOTS: "totvs", SANB: "santander", ASAI: "assaí|assai",
    PCAR: "pão de açúcar|gpa", MULT: "multiplan", ALOS: "allos", HYPE: "hypera", FLRY: "fleury", COGN: "cogna", YDUQ: "yduqs" };
  function cnB3(host, a) {
    const root = a.slice(0, 4);                          // nome da empresa (se conhecido) + tickers da família (PETR3, PETR4…)
    const re = new RegExp(`(${NOMES[root] ? NOMES[root] + "|" : ""}\\b${root}\\d{1,2}\\b)`, "i");
    if (!NEWS || !NEWS.itens) { host.innerHTML = missing(tx("O feed de notícias", "The news feed")); return; }
    const its = NEWS.itens.filter(x => re.test(x.t));
    host.innerHTML = `<div class="term-tools"><span class="term-asof">${tx("Manchetes do feed Seven7 que citam", "Seven7 feed headlines mentioning")} ${esc(a)} · ${its.length} · ${ago(NEWS.asof)}</span></div>
      <ol class="term-news">${its.length ? its.map(x => `<li><span class="tn-t">${new Date(x.d).toLocaleDateString(loc(), { day: "2-digit", month: "2-digit" })}</span>
        <span class="tn-s tn-${x.r}">${esc(x.s)}</span><a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">${esc(x.t)}</a></li>`).join("")
        : `<li class="term-empty">${tx("Nenhuma manchete recente cita este ativo (o feed guarda 72 h).", "No recent headline mentions this asset (the feed keeps 72 h).")}</li>`}</ol>`;
  }
  function btmm(host) {
    if (!MACRO || !MACRO.br) { host.innerHTML = missing(tx("O monitor de juros", "The rates monitor")); return; }
    const b = MACRO.br, u = MACRO.us || {}, c = (u.curva || {}).hoje || {}, f = b.focus || {}, y = new Date().getFullYear();
    const tile = (l, v, s, k = "") => `<div class="term-tile ${k}"><div class="tt-l">${l}</div><div class="tt-v">${v}</div><div class="tt-s">${s || ""}</div></div>`;
    const sp = c["10Y"] != null && c["2Y"] != null ? (c["10Y"] - c["2Y"]) * 100 : null;
    const fr = (k, l, d = 2) => { const x = f[k] || {}; return `<tr><td>${l}</td><td class="num">${nf(x[y], d)}</td><td class="num">${nf(x[y + 1], d)}</td></tr>`; };
    const BRt = [tile(tx("Selic meta", "Selic target"), nf((b.selic_meta || {}).valor) + "%", dLoc((b.selic_meta || {}).data)), tile("CDI", nf((b.cdi || {}).valor) + "%", dLoc((b.cdi || {}).data)),
      tile("IPCA 12m", nf((b.ipca_12m || {}).valor) + "%", dLoc((b.ipca_12m || {}).data)), tile(tx("IPCA mês", "IPCA m/m"), nf((b.ipca_mes || {}).valor) + "%", dLoc((b.ipca_mes || {}).data)),
      tile("PTAX", "R$ " + nf((b.ptax || {}).valor, 4), dLoc((b.ptax || {}).data))];
    const USt = [tile("Fed funds (EFFR)", nf((u.effr || {}).valor) + "%", u.effr ? `${tx("alvo", "target")} ${nf(u.effr.alvo[0])}–${nf(u.effr.alvo[1])}%` : ""),
      tile("UST 2Y", nf(c["2Y"]) + "%", dLoc((u.curva || {}).data)), tile("UST 10Y", nf(c["10Y"]) + "%", dLoc((u.curva || {}).data)),
      tile("2s10s", sp == null ? "—" : nf(sp, 0) + " bp", tx("inclinação EUA", "US slope"), sp < 0 ? "dn" : "up")];
    const focus = `<div class="term-sub">${tx("Focus — mediana do mercado", "Focus survey — market median")} · ${dLoc((f.ipca || {}).data)}</div>
      <table class="term-table"><thead><tr><th></th><th class="num">${y}</th><th class="num">${y + 1}</th></tr></thead><tbody>
      ${fr("ipca", "IPCA (%)")}${fr("selic", "Selic (%)")}${fr("pib", tx("PIB (%)", "GDP (%)"))}${fr("cambio", tx("Câmbio (R$/US$)", "FX (R$/US$)"))}</tbody></table>`;
    const larga = host.closest(".max") && host.clientWidth >= 1100;
    host.innerHTML = `<div class="term-scroll">${larga ? `<div class="fs-2 fs-meio"><div><div class="term-sub">${tx("Brasil", "Brazil")}</div><div class="term-tiles">${BRt.join("")}</div>${focus}</div>
        <div><div class="term-sub">${tx("EUA", "US")}</div><div class="term-tiles">${USt.join("")}</div>${u.curva ? `<div class="term-sub">${tx("Curva de juros dos EUA", "US yield curve")} <a class="term-tk" data-go="GC">GC</a></div>${ustSvg(u.curva, Math.floor((host.clientWidth - 60) / 2), 300, false)}<div class="term-legend"><span class="hoje">${dLoc(u.curva.data)}</span><span class="ant">${dLoc(u.curva.data_ant)}</span></div>` : ""}</div></div>`
      : `<div class="term-tiles">${BRt.concat(USt).join("")}</div>${focus}`}
      <div class="term-foot">${tx("Fontes: BCB (SGS e Focus), Tesouro dos EUA, Fed de NY", "Sources: BCB (SGS & Focus), US Treasury, NY Fed")} · ${ago(MACRO.asof)}</div></div>`;
  }
  const ustPrazos = cv => [["1M", 1 / 12], ["2M", 2 / 12], ["3M", .25], ["6M", .5], ["1Y", 1], ["2Y", 2], ["3Y", 3], ["5Y", 5], ["7Y", 7], ["10Y", 10], ["20Y", 20], ["30Y", 30]] .filter(([k]) => cv.hoje[k] != null);
  function ustSvg(cv, W, H, cel) {
    const ten = ustPrazos(cv);
    const xs = ten.map(([, y]) => Math.log(y * 12 + 1)), vals = ten.flatMap(([k]) => [cv.hoje[k], cv.ant[k]]).filter(v => v != null);
    const lo = Math.min(...vals) - 0.1, hi = Math.max(...vals) + 0.1, P = 34;
    const X = x => P + (x - xs[0]) / (xs[xs.length - 1] - xs[0]) * (W - 2 * P), Y = v => H - P - (v - lo) / (hi - lo) * (H - 2 * P);
    const line = key => ten.map(([k], i) => `${i ? "L" : "M"}${X(xs[i]).toFixed(1)},${Y(cv[key][k]).toFixed(1)}`).join("");
    return `<svg class="term-curve" style="height:${H}px" viewBox="0 0 ${W} ${H}" role="img" aria-label="UST curve">
      ${[lo, (lo + hi) / 2, hi].map(v => `<line x1="${P}" x2="${W - P}" y1="${Y(v)}" y2="${Y(v)}" class="g"/><text x="4" y="${Y(v) + 4}">${nf(v)}</text>`).join("")}
      <path d="${line("ant")}" class="ant"/><path d="${line("hoje")}" class="hoje"/>
      ${ten.map(([k], i) => `<circle cx="${X(xs[i])}" cy="${Y(cv.hoje[k])}" r="3"/><text x="${X(xs[i])}" y="${H - 10}" text-anchor="middle">${cel && /^(2M|3Y|7Y|20Y)$/.test(k) ? "" : k}</text>`).join("")}</svg>`;
  }
  function gc(host) {
    const cv = MACRO && MACRO.us && MACRO.us.curva;
    if (!cv) { host.innerHTML = missing(tx("A curva de juros", "The yield curve")); return; }
    const ten = ustPrazos(cv), mx = host.closest(".max"), cel = host.clientWidth < 560, W = Math.max(300, host.clientWidth - (mx ? 36 : 16));
    const H = mx ? Math.round(Math.max(260, Math.min(innerHeight * (cel ? 0.36 : 0.52), 520))) : 220;
    host.innerHTML = `<div class="term-scroll">${ustSvg(cv, W, H, cel)}
      <div class="term-legend"><span class="hoje">${dLoc(cv.data)}</span><span class="ant">${dLoc(cv.data_ant)}</span></div>
      ${cel ? `<table class="term-table"><thead><tr><th>${tx("Prazo", "Tenor")}</th><th class="num">%</th><th class="num">Δ bp</th></tr></thead><tbody>${ten.map(([k]) => { const d = (cv.hoje[k] - cv.ant[k]) * 100; return `<tr><td>${k}</td><td class="num">${nf(cv.hoje[k])}</td><td class="num">${nf(d, 0)}</td></tr>`; }).join("")}</tbody></table>` : `<table class="term-table tt-larga"><thead><tr><th>${tx("Prazo", "Tenor")}</th>${ten.map(([k]) => `<th class="num">${k}</th>`).join("")}</tr></thead><tbody>
      <tr><td>%</td>${ten.map(([k]) => `<td class="num">${nf(cv.hoje[k])}</td>`).join("")}</tr>
      <tr><td>Δ bp</td>${ten.map(([k]) => { const d = (cv.hoje[k] - cv.ant[k]) * 100; return `<td class="num ${cls(d)}">${nf(d, 0)}</td>`; }).join("")}</tr></tbody></table>`}
      <div class="term-foot">${tx("Curva dos Treasuries (Tesouro dos EUA). Juros futuros do Brasil: use", "US Treasury curve. For Brazil rates use")} <b>GP DI1F2027</b></div></div>`;
  }
  function most(host, arg) {
    const m = (arg || "").toUpperCase() === "US" ? "us" : (arg || "").toUpperCase() === "BR" ? "br" : null;
    const nl = !host.closest(".max") ? 8 : host.clientWidth < 720 ? 10 : m ? 25 : 14;
    const blocks = (m ? [m] : ["br", "us"]).map(k => {
      const d = INTRA[k];
      if (!d || !d.quotes) return `<div class="term-empty">${k.toUpperCase()}: ${tx("sem cotações intraday agora", "no intraday quotes now")}</div>`;
      const arr = Object.entries(d.quotes).filter(([, v]) => v.chg_pct != null).sort((a, b) => b[1].chg_pct - a[1].chg_pct);
      const row = ([tk, v]) => `<tr><td><a class="term-tk" data-go="${tk} GP">${tk}</a></td><td class="num">${nf(v.last)}</td><td class="num ${cls(v.chg_pct)}">${pct(v.chg_pct)}</td></tr>`;
      const tb = (h, rows) => `<table class="term-table"><thead><tr><th>${h}</th><th class="num">${tx("Preço", "Last")}</th><th class="num">${tx("Dia", "Day")}</th></tr></thead><tbody>${rows.map(row).join("")}</tbody></table>`;
      return `<div class="term-sub">${k === "br" ? tx("Brasil · universo IBrX", "Brazil · IBrX universe") : tx("EUA · universo S&P 100", "US · S&P 100 universe")} · ${(x => dLoc(x.slice(0, 10)) + esc(x.slice(10)))(d.asof_local || d.asof_ny || "")} · ${d.delay_min ? tx(`atraso ${d.delay_min} min`, `${d.delay_min}-min delay`) : tx("tempo real", "real-time")}</div>
        <div class="term-2col">${tb(tx("Maiores altas", "Top gainers"), arr.filter(([, v]) => v.chg_pct > 0).slice(0, nl))}${tb(tx("Maiores quedas", "Top losers"), arr.filter(([, v]) => v.chg_pct < 0).slice(-nl).reverse())}</div>`;
    }).join("");
    host.innerHTML = `<div class="term-scroll">${blocks}<div class="term-foot">${tx("Bolsa inteira:", "Whole exchange:")} <a class="term-tk" data-go="MOV BR">MOV BR</a> · <a class="term-tk" data-go="MOV US">MOV US</a></div></div>`;
  }
  async function sig(host, arg) {
    if (!API.member && !API.preview) {
      host.innerHTML = `<div class="term-empty">${tx("Sinais das estratégias Seven7 (Markov 3, Dividendos, Hedge) são dos planos pagos.", "Seven7 strategy signals (Markov 3, Dividends, Hedge) are in the paid plans.")}
        <br><a class="term-tk" href="plans.html">${tx("Ver planos →", "See plans →")}</a></div>`;
      return;
    }
    if (!API.sb || API.preview) { host.innerHTML = `<div class="term-empty">${tx("Os sinais aparecem com login de membro (fora da prévia local).", "Signals show with a member login (not in local preview).")}</div>`; return; }
    if (!SIGS) { const { data } = await API.sb.from("signals").select("ticker,market,state,price,entry,stop,tp,updated_at"); SIGS = (data || []).filter(s => !s.ticker.startsWith("__")); }
    const mk = (arg || "").toUpperCase();
    const rows = SIGS.filter(s => s.state !== "FLAT" && (!mk || s.market === mk))
      .map(s => ({ ...s, d: s.entry && s.price ? (s.entry / s.price - 1) * 100 : null })).sort((a, b) => Math.abs(a.d ?? 99) - Math.abs(b.d ?? 99));
    host.innerHTML = `<div class="term-tools">${["", "US", "BR"].map(k => `<button class="term-chip ${k === mk ? "on" : ""}" data-go="SIG ${k}">${k || tx("Todos", "All")}</button>`).join("")}
      <span class="term-asof">${rows.length} · ${tx("mais perto da entrada primeiro", "closest to entry first")}</span></div>
      <div class="term-scroll"><table class="term-table"><thead><tr><th>${tx("Ativo", "Asset")}</th><th>${tx("Estado", "State")}</th><th class="num">${tx("Preço", "Price")}</th>
      <th class="num">${tx("Entrada", "Entry")}</th><th class="num">${tx("Até entrada", "To entry")}</th><th class="num">Stop</th><th class="num">${tx("Alvo", "Target")}</th></tr></thead><tbody>
      ${rows.map(s => `<tr><td><a class="term-tk" data-go="${s.ticker} GP">${esc(s.ticker)}</a> <small>${s.market}</small></td>
        <td><span class="term-st ${s.state === "ACTIVE" ? "up" : ""}">${s.state === "ACTIVE" ? tx("ATIVO", "ACTIVE") : tx("MONIT.", "WATCH")}</span></td>
        <td class="num">${nf(s.price)}</td><td class="num">${nf(s.entry)}</td><td class="num ${cls(s.d)}">${pct(s.d, 1)}</td>
        <td class="num dn">${nf(s.stop)}</td><td class="num up">${nf(s.tp)}</td></tr>`).join("")}</tbody></table></div>`;
  }
  async function port(host) {
    if (!API.sb || API.preview || !API.carteira) { host.innerHTML = `<div class="term-empty">${tx("Seu portfólio aparece com login de membro.", "Your portfolio shows with a member login.")}</div>`; return; }
    // mesmos números da Minha mesa (app.js pfNumeros): valor, retorno sobre o capital aplicado, pesos pelo valor em dinheiro
    const C = await API.carteira(); if (!C) { host.innerHTML = `<div class="term-empty">—</div>`; return; }
    const d = C.d || {}, pos = C.positions.filter(p => p.status === "open"), sym = C.cur === "BRL" ? "R$ " : "US$ ";
    const ccy = p => ({ BRL: "R$ ", USD: "US$ ", EUR: "€ ", GBP: "£ ", GBX: "GBp ", JPY: "¥ " }[p.currency || (p.market === "BR" ? "BRL" : "USD")] || (p.currency + " "));
    const livre = p => p.strategy === "livre", rf = p => livre(p) && /^rf_/.test(p.asset_class || "");
    host.innerHTML = `<div class="term-scroll"><div class="term-tiles">
      <div class="term-tile"><div class="tt-l">${tx("Valor", "Value")}</div><div class="tt-v">${C.value == null ? "—" : sym + nf(C.value, 0)}</div><div class="tt-s">${tx("na moeda da carteira", "in portfolio currency")}</div></div>
      <div class="term-tile ${cls(C.ret)}"><div class="tt-l">${tx("Retorno", "Return")}</div><div class="tt-v">${pct(C.ret)}</div><div class="tt-s">${d.intraday_at ? ago(d.intraday_at) : ""}</div></div>
      <div class="term-tile"><div class="tt-l">S&amp;P 500 / Ibovespa</div><div class="tt-v">${pct(d.spy_return, 1)} / ${pct(d.bova_return, 1)}</div><div class="tt-s">${tx("você na mesma janela", "you, same window")}: ${pct(d.curve_return != null ? d.curve_return : C.ret, 1)}</div></div>
      <div class="term-tile"><div class="tt-l">${tx("Posições abertas", "Open positions")}</div><div class="tt-v">${C.n_open}</div><div class="tt-s">MaxDD ${pct(d.max_dd != null ? -Math.abs(d.max_dd) : null, 1)}</div></div></div>
      <table class="term-table"><thead><tr><th>${tx("Ativo", "Asset")}</th><th class="num">${tx("Peso", "Weight")}</th><th class="num">${tx("Preço médio", "Avg price")}</th><th class="num">${tx("Atual", "Last")}</th><th class="num">P&amp;L</th></tr></thead><tbody>
      ${pos.sort((a, b) => (C.peso[b.id] || 0) - (C.peso[a.id] || 0)).map(p => `<tr><td><a class="term-tk" data-go="${p.ticker} GP">${esc(p.ticker)}</a> <small>${esc(p.market || "")}</small></td>
        <td class="num">${C.peso[p.id] == null ? "—" : nf(C.peso[p.id], 1) + "%"}</td>
        <td class="num">${rf(p) ? ccy(p) + nf(p.invested) : livre(p) ? ccy(p) + nf(p.entry) : nf(p.entry)}</td>
        <td class="num">${rf(p) ? ccy(p) + nf(p.current_price ?? p.invested) : livre(p) ? ccy(p) + nf(p.current_price ?? p.entry) : nf(p.current_price ?? p.entry)}</td>
        <td class="num ${cls(p.ret_pct)}">${pct(p.ret_pct)}</td></tr>`).join("")}</tbody></table>
      <div class="term-foot"><a href="members.html#portfolio">${tx("Abrir o portfólio completo", "Open full portfolio")} →</a></div></div>`;
  }
  // ---- análise quant do portfólio (portfolio_analytics.py → portfolio_stats.data.analytics), desenhada pelo quant.js ----
  let PFA;
  async function pfA() {
    if (PFA !== undefined) return PFA;
    if (API.preview) { try { PFA = await (await fetch("data/pf_analytics_preview.json")).json(); } catch (e) { PFA = null; } return PFA; }
    if (!API.sb || !API.user) return null;
    const { data } = await API.sb.from("portfolio_stats").select("data").eq("user_id", API.user.id).maybeSingle();
    PFA = (data && data.data && data.data.analytics) || null; return PFA;
  }
  const qfn = part => async host => {
    if (!window.S7Quant) { host.innerHTML = `<div class="term-empty">quant.js…</div>`; return; }
    const A = await pfA(); host.innerHTML = `<div class="term-scroll"></div>`;
    window.S7Quant[part](host.firstChild, A, { lang: API.lang });
    if (part === "health" && A && !A.vazio) host.firstChild.insertAdjacentHTML("beforeend",
      `<div class="term-foot">${["PRSK", "PDD", "FRONT", "OPT", "PCOR"].map(k => `<a class="term-tk" data-go="${k}">${k}</a>`).join(" · ")} · <a href="members.html#portfolio">${tx("portfólio completo", "full portfolio")} →</a></div>`);
  };
  // ---- faixa QUANT: o que importa primeiro — a saúde da SUA carteira e o regime do mercado ----
  async function quantStrip() {
    const el = $("#termQuant"); if (!el) return;
    const A = await pfA().catch(() => null);
    const tile = (go, l, v, sub, c = "") => `<button class="tq-tile ${c}" data-go="${go}"><span class="tq-l">${l}</span><span class="tq-v">${v}</span>${sub ? `<span class="tq-s">${sub}</span>` : ""}</button>`;
    let cart;
    if (A && !A.vazio && A.nota != null) {
      const L = {}; (A.luzes || []).forEach(x => { L[x.k] = x; });
      const c = x => (x ? SITC[x.nivel] || "" : ""), pc0 = (v, d = 0) => (v == null ? "—" : nf(v * 100, d) + "%");
      const corN = SITC[A.nota >= 75 ? 2 : A.nota >= 50 ? 1 : 0];
      cart = [
        tile("PHLT", tx("Nota", "Score"), `${A.nota}<small>/100</small>`, tx(`${A.n_pos} ativos`, `${A.n_pos} assets`), corN + " tq-nota"),
        L.risco ? tile("PRSK", tx("Risco a.a.", "Risk p.a."), pc0(L.risco.valor), tx(`índice ${pc0(L.risco.ref)}`, `index ${pc0(L.risco.ref)}`), c(L.risco)) : "",
        L.queda ? tile("PDD", tx("Queda atual", "Drawdown"), pc0(L.queda.valor, 1), tx(`pior ${pc0(L.queda.ref)}`, `worst ${pc0(L.queda.ref)}`), c(L.queda)) : "",
        L.concentracao ? tile("PRSK", tx("Concentração", "Concentration"), pc0(L.concentracao.valor), esc(L.concentracao.ativo || ""), c(L.concentracao)) : "",
        L.diversificacao ? tile("PCOR", tx("Fontes de risco", "Risk sources"), nf(L.diversificacao.valor, 1), tx(`em ${L.diversificacao.n} ativos`, `in ${L.diversificacao.n} assets`), c(L.diversificacao)) : "",
        tile("OPT", tx("Otimizar", "Optimize"), "HRP", tx("pesos sugeridos", "suggested weights"), "tq-act"),
      ].join("");
    } else {
      cart = `<a class="tq-tile tq-cta" href="index.html#qqHost"><span class="tq-l">${tx("Sua carteira", "Your portfolio")}</span>
        <span class="tq-v">${tx("Ainda sem laudo", "No report yet")}</span><span class="tq-s">${tx("Faça o check-up e a nota aparece aqui", "Run the check-up and your score shows here")}</span></a>`;
    }
    const mk = (k, nome) => {
      const R = REGIME && REGIME[k], b = breadth(k.toLowerCase());
      const h = (HEDGES || []).find(x => x.ticker === (k === "BR" ? "__HEDGE_BR__" : "__HEDGE__"));
      return [
        R ? tile("REG", `${tx("Regime", "Regime")} ${nome}`, R.stress ? tx("Estresse", "Stress") : tx("Calmo", "Calm"), tx(`vol 20d ${nf(R.vol20, 0)}% · 1a ${nf(R.vol252, 0)}%`, `20d vol ${nf(R.vol20, 0)}% · 1y ${nf(R.vol252, 0)}%`), R.stress ? "s-al" : "s-ok") : "",
        b ? tile(`MOST ${k}`, `${tx("Amplitude", "Breadth")} ${nome}`, `${nf(b.pct, 0)}%`, tx(`${b.up} sobem · ${b.dn} caem`, `${b.up} up · ${b.dn} down`), b.pct >= 55 ? "s-ok" : b.pct <= 45 ? "s-al" : "s-at") : "",
        h ? tile("REG", `Hedge ${nome}`, `${nf(h.pct_in_range, 0)}%`, k === "BR" ? "DOLA11" : "KMLM", h.state === "STRESS" ? "s-at" : "") : "",
      ].join("");
    };
    el.innerHTML = `<div class="tq-sec"><span class="tq-h">${tx("Sua carteira", "Your portfolio")}${A && A.asof ? ` <em>${ago(A.asof)}</em>` : ""}</span><div class="tq-row">${cart}</div></div>
      <div class="tq-sec"><span class="tq-h">${tx("Mercado em números", "Market by the numbers")}${REGIME && REGIME.asof ? ` <em>${esc(regQuando())}</em>` : ""}</span><div class="tq-row">${mk("BR", "BR")}${mk("US", tx("EUA", "US"))}</div></div>`;
  }
  // REG: regime quant do mercado (BR e EUA) — estado, volatilidade, amplitude, sinais e hedge
  async function regFn(host) {
    if (API.sb && API.member && !API.preview && !SIGS) {
      try { const { data } = await API.sb.from("signals").select("ticker,market,state,price,entry,stop,tp,updated_at"); SIGS = (data || []).filter(x => !x.ticker.startsWith("__")); } catch (e) { SIGS = null; }
    }
    const mx = !!host.closest(".max"), volMax = Math.max(40, ...["BR", "US"].flatMap(k => (REGIME && REGIME[k] ? [REGIME[k].vol20, REGIME[k].vol252] : [])));   // mesma escala nos dois cartões
    // regra pública do estresse: fechamento do índice abaixo da média de 100 pregões
    const regra = k => {
      const G = REGRA && REGRA[k]; if (!G) return "";
      const lado = G.stress ? tx("abaixo", "below") : tx("acima", "above");
      return `<p class="reg-regra">${tx(`<b>${esc(G.index)}</b> fechou em ${nf(G.close)}, <b class="${G.stress ? "dn" : "up"}">${nf(Math.abs(G.dist), 1)}% ${lado}</b> da média de ${REGRA.media} pregões (${nf(G.mm)}). Está assim desde ${dLoc(G.desde)}, há ${G.pregoes} ${G.pregoes === 1 ? "pregão" : "pregões"}.`,
          `<b>${esc(G.index)}</b> closed at ${nf(G.close)}, <b class="${G.stress ? "dn" : "up"}">${nf(Math.abs(G.dist), 1)}% ${lado}</b> its ${REGRA.media}-session average (${nf(G.mm)}). That has held since ${dLoc(G.desde)}, ${G.pregoes} session${G.pregoes === 1 ? "" : "s"}.`)}</p>`;
    };
    const grafico = k => {
      const G = REGRA && REGRA[k]; if (!G) return "";
      return `<div class="reg-cv">${curva(G.curva, [{ k: "c", cor: "var(--t-amber)", nome: G.index }, { k: "m", cor: "var(--t-blue)", nome: tx(`média de ${REGRA.media} pregões`, `${REGRA.media}-session average`) }], 1, true)}</div>`;
    };
    const bloco = (k, nome) => {
      const R = REGIME && REGIME[k], b = breadth(k.toLowerCase());
      const h = (HEDGES || []).find(x => x.ticker === (k === "BR" ? "__HEDGE_BR__" : "__HEDGE__"));
      const sg = SIGS ? SIGS.filter(x => x.market === k) : null;
      const at = sg ? sg.filter(x => x.state === "ACTIVE").length : null, wt = sg ? sg.filter(x => x.state === "WAITING").length : null;
      const bar = (v, max) => `<span class="tq-bar"><i style="width:${Math.max(2, Math.min(100, v / max * 100))}%"></i></span>`;
      return `<div class="reg-blk"><div class="reg-head"><b>${nome}</b>${R ? `<span class="reg-st ${R.stress ? "s-al" : "s-ok"}">${R.stress ? tx("ESTRESSE", "STRESS") : tx("CALMO", "CALM")}</span>` : ""}</div>
        ${R ? `${regra(k)}<p class="reg-txt">${R.stress ? tx(`Fechar abaixo dessa média é o que chamamos de estresse${R.ret20 > 0 ? ", mesmo com alta nos últimos 20 dias" : ""}. A partir do pregão seguinte, o Markov 3 (nossa estratégia de ações) para de abrir compras e o peso da proteção sobe de 15% para 30%.`, `A close below that average is what we call stress${R.ret20 > 0 ? ", even with a gain over the last 20 days" : ""}. From the next session, Markov 3 (our stock strategy) stops opening new buys and the hedge weight goes from 15% to 30%.`)
          : tx("Fechar acima dessa média é o que chamamos de calmo. O Markov 3 (nossa estratégia de ações) opera normalmente e a proteção fica em 15%.", "A close above that average is what we call calm. Markov 3 (our stock strategy) runs normally and the hedge stays at 15%.")}</p>
        ${mx ? grafico(k) : ""}
        <table class="term-table reg-tb"><tbody>
          <tr><td>${tx("Volatilidade 20 dias", "20-day volatility")}<br>${bar(R.vol20, volMax)}${R.vol20 > R.vol252 * 1.3 ? `<small>${tx("bem acima do normal do ano", "well above the past year")}</small>` : ""}</td><td class="num ${R.vol20 > R.vol252 * 1.3 ? "dn" : ""}">${nf(R.vol20, 1)}%</td></tr>
          <tr><td>${tx("Volatilidade 1 ano", "1-year volatility")}<br>${bar(R.vol252, volMax)}</td><td class="num">${nf(R.vol252, 1)}%</td></tr>
          <tr><td>${tx("Retorno 20 dias", "20-day return")} <small>${esc(R.index)}</small></td><td class="num ${cls(R.ret20)}">${pct(R.ret20, 1)}</td></tr>
          ${(() => { const H = REGS && REGS.mercados && REGS.mercados[k]; const ia = H && H.ativos[H.indice]; const q = ia && ia.quinzena; if (!q) return "";
            const n = H.n, hi = Object.values(H.ativos).filter(x => x.quinzena && x.quinzena.e === 2).length;
            return `<tr><td>${tx("Regime de volatilidade", "Volatility regime")} <small>${esc(H.indice)} · <span class="${velho(ia.data) ? "dn" : ""}">${tx("preços até", "prices to")} ${dBR(ia.data)}</span></small><br><small>${tx(`há ${q.dias} d · ${nf(hi / n * 100, 0)}% dos ativos com volatilidade alta · `, `${q.dias} d · ${nf(hi / n * 100, 0)}% of assets with high volatility · `)}<a class="term-tk" data-go="${esc(H.indice)} RGM">RGM</a> · <a class="term-tk" data-go="RMAP ${k}">RMAP</a></small></td><td class="num">${rgChip(q.e)}</td></tr>`; })()}
          ${b ? `<tr><td>${tx("Amplitude hoje", "Breadth today")}<br><small>${b.up} ▲ · ${b.dn} ▼ · ${tx("média", "avg")} ${pct(b.avg, 2)}</small></td><td class="num">${nf(b.pct, 0)}%</td></tr>` : ""}
          ${at != null ? `<tr><td>${tx("Markov 3: sinais ativos", "Markov 3: active signals")}<br><small>${wt} ${tx("aguardando", "waiting")} · <a class="term-tk" data-go="SIG ${k}">SIG ${k}</a></small></td><td class="num">${at}</td></tr>` : ""}
          ${h ? `<tr><td>${tx("Proteção recomendada", "Recommended hedge")}<br><small>${k === "BR" ? "DOLA11" : "KMLM"}${h.price ? " · " + nf(h.price) : ""}</small></td><td class="num">${nf(h.pct_in_range, 0)}%</td></tr>` : ""}
        </tbody></table>` : missing(tx("O regime", "The regime"))}</div>`;
    };
    host.innerHTML = `<div class="term-scroll"><div class="reg-grid">${bloco("BR", tx("Brasil", "Brazil"))}${bloco("US", tx("EUA", "US"))}</div>
      ${API.member ? "" : `<p class="term-foot">${tx("Sinais do Markov 3 e proteção recomendada aparecem nos planos Pro e Elite.", "Markov 3 signals and the recommended hedge are in the Pro and Elite plans.")} <a href="plans.html">${tx("Ver planos", "See plans")}</a></p>`}
      <p class="term-foot">${tx("O que a proteção mudou no passado", "What the hedge changed in the past")}: <a class="term-tk" data-go="HDG US">HDG US</a> · <a class="term-tk" data-go="HDG BR">HDG BR</a></p>
      <div class="term-foot">${tx("Amplitude: universo Seven7 (IBrX / S&P 100), com atraso. Volatilidade: retornos diários do", "Breadth: Seven7 universe (IBrX / S&P 100), delayed. Volatility: daily returns of")} BOVA11 / SPY${["BR", "US"].filter(k => REGIME && REGIME[k]).map(k => { const R = REGIME[k]; return ` · ${k === "BR" ? tx("Brasil", "Brazil") : tx("EUA", "US")}: ${tx("preço de", "price of")} ${dBR(R.dia || REGIME.asof)}${R.hora ? " " + esc(R.hora) + (k === "US" ? " NY" : "") : ""}`; }).join("")}. ${tx("O regime de volatilidade é calculado uma vez por dia, com o último fechamento disponível.", "The volatility regime is computed once a day, on the latest available close.")}</div></div>`;
  }
  // ---- SECT: setorização (cestas de pesos iguais do universo Seven7) + ETF setorial SPDR nos EUA ----
  const SECT_ST = { per: "r1m", open: null };   // per: r1d|r5d|r1m|r3m|ytd|r12m
  function sectFn(host, arg) {
    const k = (arg || "").toUpperCase() === "US" ? "US" : "BR";
    const D = SECTS && SECTS[k];
    if (!D) { host.innerHTML = missing(tx("A setorização", "Sector data")); return; }
    const PER = [["r1d", tx("Dia", "Day")], ["r5d", tx("1 sem.", "1W")], ["r1m", tx("1 mês", "1M")], ["r3m", tx("3 meses", "3M")], ["ytd", tx("No ano", "YTD")], ["r12m", "12m"]];
    const per = SECT_ST.per;
    const val = (sc, p) => (sc ? sc[p] : null);
    const rows = D.setores.map(sc => ({ sc, v: val(sc, per) })).sort((a, b) => (b.v ?? -1e9) - (a.v ?? -1e9));
    const idxV = D.indice[per];
    const mx = Math.max(1, ...rows.map(r => Math.abs(r.v || 0)), Math.abs(idxV || 0));
    const heat = v => { if (v == null || !isFinite(v)) return ""; const a = Math.min(0.55, Math.abs(v) / mx * 0.55 + 0.06); return `style="background:${v >= 0 ? `rgba(61,220,132,${a})` : `rgba(255,90,79,${a})`}"`; };
    const nome = sc => (PT() ? sc.pt : sc.en);
    const W = 100, zero = 50;
    const barras = rows.map(({ sc, v }) => {
      const w = v == null ? 0 : Math.abs(v) / mx * (W / 2), x = v >= 0 ? zero : zero - w;
      return `<div class="sx-bar" data-sec="${esc(sc.key)}"><span class="sx-n">${esc(nome(sc))}</span>
        <span class="sx-track"><i class="${v >= 0 ? "up" : "dn"}" style="left:${x}%;width:${Math.max(0.6, w)}%"></i><b style="left:${zero}%"></b>${idxV != null ? `<em style="left:${zero + (idxV / mx) * (W / 2)}%" title="${esc(D.indice.tk)}"></em>` : ""}</span>
        <span class="sx-v num ${cls(v)}">${pct(v, 1)}</span></div>`;
    }).join("");
    const cols = [["r1d", tx("Dia", "Day")], ["r5d", tx("1S", "1W")], ["r1m", "1M"], ["r3m", "3M"], ["ytd", tx("Ano", "YTD")], ["r12m", "12M"]];
    const tabela = rows.map(({ sc }) => {
      const aberto = SECT_ST.open === k + sc.key;
      const rf = sc.ref, etf = rf ? `<a class="term-tk" data-go="${rf.tipo === "etf" ? rf.tk : "BMFBOVESPA:" + rf.tk} GP">${rf.tk}</a> <span class="${cls(val(rf, per))}">${pct(val(rf, per), 1)}</span>` : `<span class="term-dim">—</span>`;
      const lin = `<tr class="sx-row ${aberto ? "open" : ""}" data-sec="${esc(sc.key)}"><td><button class="sx-tg" aria-expanded="${aberto}">${aberto ? "▾" : "▸"}</button> ${esc(nome(sc))} <small>${sc.n}</small></td><td class="sx-etf">${etf}</td>
        ${cols.map(([c]) => { const v = val(sc, c); return `<td class="num ${c === per ? "sx-sel" : ""}" ${heat(v)}>${pct(v, 1)}</td>`; }).join("")}
        <td class="num">${nf(sc.vol20, 0)}%</td><td class="num">${nf(sc.acima_mm50, 0)}%</td><td class="num ${cls(sc.rs1m)}">${pct(sc.rs1m, 1)}</td></tr>`;
      if (!aberto) return lin;
      const mem = sc.membros.map(m => { const h = m.r1d;
        return `<tr class="sx-mem"><td><a class="term-tk" data-go="${m.tk} GP">${esc(m.tk)}</a> <small>${esc(m.nome || m.ind || "")}</small></td><td class="num term-dim">${m.peso != null ? nf(m.peso, 1) + "%" : ""}</td>
          <td class="num ${cls(h)}">${pct(h, 1)}</td><td></td><td class="num ${cls(m.r1m)}">${pct(m.r1m, 1)}</td><td></td><td class="num ${cls(m.ytd)}">${pct(m.ytd, 1)}</td><td></td><td></td><td></td><td></td></tr>`; }).join("");
      return lin + mem;
    }).join("");
    host.innerHTML = `<div class="term-tools">${["BR", "US"].map(m => `<button class="term-chip ${m === k ? "on" : ""}" data-go="SECT ${m}">${m === "BR" ? tx("Brasil", "Brazil") : tx("EUA", "US")}</button>`).join("")}
        <span class="sx-sep"></span>${PER.map(([c, l]) => `<button class="term-chip sx-per ${c === per ? "on" : ""}" data-per="${c}">${l}</button>`).join("")}
        <span class="term-asof">${D.universo ? D.universo.n + " " + tx("empresas", "companies") + " · " : ""}${D.setores.length} ${tx("setores", "sectors")} · ${dLoc(D.data)}${D.hora ? " " + esc(D.hora) : ""}</span></div>
      <div class="term-scroll">
        <div class="term-sub">${tx("Rotação setorial", "Sector rotation")} · ${PER.find(x => x[0] === per)[1]} · <span class="term-dim">${tx("linha = índice", "line = index")} ${esc(D.indice.tk)} ${pct(idxV, 1)}</span></div>
        <div class="sx-bars">${barras}</div>
        <table class="term-table sx-tb per-${per}"><thead><tr><th>${tx("Setor", "Sector")} <small>${tx("empresas", "cos.")}</small></th><th>${k === "US" ? tx("ETF do setor", "Sector ETF") : tx("Índice B3", "B3 index")}</th>${cols.map(([c, l]) => `<th class="num">${l}</th>`).join("")}
          <th class="num">${tx("Vol 20d", "20d vol")}</th><th class="num">${tx("&gt; MM50", "&gt; 50DMA")}</th><th class="num">${tx("vs índice 1M", "vs index 1M")}</th></tr></thead>
          <tbody>${tabela}</tbody></table>
        <div class="term-foot">${k === "US"
          ? tx(`Cada setor é um ETF SPDR Select Sector, com todas as ${D.universo ? D.universo.n : ""} empresas das carteiras (S&P 500) e o peso de cada uma no ETF (carteira do dia, State Street). O desempenho do setor é o do próprio ETF.`, `Each sector is an SPDR Select Sector ETF, with all ${D.universo ? D.universo.n : ""} companies in its holdings (S&P 500) and each one's weight in the ETF (daily holdings, State Street). Sector performance is the ETF itself.`)
          : tx(`Universo: ${D.universo ? D.universo.n : ""} empresas dos índices da B3 (Ibovespa, Small Caps e setoriais). Cada setor é uma cesta de pesos iguais; ao lado, o índice setorial oficial da B3 correspondente (IFNC, IMAT, UTIL, IMOB, ICON, INDX), calculado pela carteira teórica do dia. Peso: participação da empresa nesse índice. Setor: classificação do Yahoo Finance com ajustes para a B3.`, `Universe: ${D.universo ? D.universo.n : ""} companies in B3 indices (Ibovespa, Small Caps and sector indices). Each sector is an equal-weight basket; next to it, the matching official B3 sector index, computed from today's theoretical portfolio. Weight: the company's share of that index.`)}
          ${tx(" Dia: último pregão. &gt; MM50: % das empresas acima da média de 50 dias.", " Day: last session. &gt; 50DMA: share of companies above their 50-day average.")}</div></div>`;
    host.querySelectorAll(".sx-per").forEach(b => b.onclick = e => { e.stopPropagation(); SECT_ST.per = b.dataset.per; sectFn(host, k); });
    host.querySelectorAll(".sx-row, .sx-bar").forEach(r => r.onclick = e => {
      if (e.target.closest("[data-go]")) return;
      const id = k + r.dataset.sec; SECT_ST.open = SECT_ST.open === id ? null : id; sectFn(host, k);
      const alvo = host.querySelector(`.sx-row[data-sec="${CSS.escape(r.dataset.sec)}"]`); if (alvo && r.classList.contains("sx-bar")) alvo.scrollIntoView({ block: "nearest" });
    });
  }
  // ================= REGIMES DE VOLATILIDADE (RGM, RMAP, RGI) =================
  // Cadeia de Markov oculta de 3 estados (baixa, média, alta) calibrada no próprio ativo e filtrada dia a dia sem
  // olhar o futuro (build_regimes.py / regime/markov.py). Cores do modelo original: verde, laranja, vermelho.
  const RGC = ["#3FB950", "#D29922", "#F85149"], RGM_BG = ["#1A3D1A", "#3D3319", "#3D1A1A"];
  const RGN = () => [tx("Baixa", "Low"), tx("Média", "Mid"), tx("Alta", "High")];
  const RG_ST = { h: "quinzena", sort: "e", dir: -1 };
  const RG_DET = {};
  const HZ = () => ({ quinzena: tx("Quinzena", "2 weeks"), barra: tx("Barra a barra", "Bar by bar") });
  const rgAlias = s => ({ IBOV: "BOVA11", "BMFBOVESPA:IBOV": "BOVA11", SPX: "SPY", ES: "SPY", NDX: "QQQ", NQ: "QQQ", SMLL: "SMAL11" }[s] || s.replace(/^.*:/, ""));
  const rgChip = (e, extra = "") => e == null ? "—" : `<span class="rg-chip" style="--rg:${RGC[e]}">${RGN()[e]}${extra}</span>`;
  // nomes que vêm em português do arquivo de dados
  const setorNome = pt => { if (PT() || !pt) return pt || ""; for (const m of ["US", "BR"]) { const x = ((SECTS && SECTS[m] || {}).setores || []).find(z => z.pt === pt); if (x) return x.en; } return pt; };
  const bookNome = l => (PT() ? l || "" : (l || "").replace("Estados Unidos", "United States").replace("Brasil", "Brazil"));
  const IA_EN = { US: ["AI portfolio US", "US stocks, long-only, up to 12% per stock, minimum 5% cash, 3 rounds per session (10:00, 12:30 and 15:00 New York time). Paper account at Interactive Brokers."],
    BR: ["AI portfolio B3", "IBrX stocks with average volume of at least R$ 20 million/day, long-only, up to 12% per stock, minimum 5% cash earning CDI (the Brazilian interbank rate), 3 rounds per session (10:30, 13:00 and 16:00 Brasília time). Virtual portfolio: orders filled at the last price with a cost of 0.05% per side."] };
  const rgData = mk => { const H = REGS && REGS.mercados && REGS.mercados[mk], a = H && H.ativos[H.indice]; return a && a.data || ""; };
  const velho = d => !d || Date.now() - Date.parse(d) > 6 * 864e5;      // mais de 6 dias corridos: cobre feriado emendado
  const dBR = s => { const d = dPartes(s); return !d ? "" : PT() ? d[2] + "/" + d[1] : +d[2] + " " + MESES[d[1] - 1]; };
  async function rgDet(tk) {
    const k = tk + ":" + Math.floor(Date.now() / 600000);
    if (RG_DET[k]) return RG_DET[k];
    const r = await fetch(`data/regimes/${encodeURIComponent(tk)}.json?t=${Math.floor(Date.now() / 600000)}`);
    if (!r.ok) return null;
    return (RG_DET[k] = await r.json());
  }
  // gráfico: velas sobre o fundo pintado com o regime de cada barra + faixa de probabilidades
  const dBA = s => (s ? dBR(s) + (PT() ? "/" : " ") + s.slice(2, 4) : "");      // com o ano: eixo de um ano inteiro não pode ler "19/12 … 17/12"
  // redesenha quando o tamanho muda (girar o celular, janela menor); senão o canvas estica
  function aoMudar(cv, f) { let w = cv.clientWidth, h = cv.clientHeight; f(); if (window.ResizeObserver) new ResizeObserver(() => { if (cv.clientWidth && (cv.clientWidth !== w || cv.clientHeight !== h)) { w = cv.clientWidth; h = cv.clientHeight; f(); } }).observe(cv); }
  const rgDraw = (cv, ...a) => aoMudar(cv, () => rgPinta(cv, ...a));
  function rgPinta(cv, B, E, P, info, labels) {
    const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    const dpr = window.devicePixelRatio || 1; cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const AX = 48, PH = 12, LB = 14, ch = H - PH - LB - 4, pw = W - AX;
    const N = B.c.length, bw = pw / N;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < N; i++) { if (B.l[i] < lo) lo = B.l[i]; if (B.h[i] > hi) hi = B.h[i]; }
    const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad;
    const y = v => (hi - v) / (hi - lo) * ch;
    for (let i = 0; i < N; i++) {
      const x = i * bw;
      if (E[i] != null) { g.fillStyle = RGM_BG[E[i]]; g.fillRect(x, 0, bw + 0.5, ch); }
      const p = P[i];
      if (p && p[0] != null) { let yy = ch + 3; for (let k = 2; k >= 0; k--) { const hh = p[k] * PH; g.fillStyle = RGC[k]; g.fillRect(x, yy, bw + 0.5, hh); yy += hh; } }
    }
    for (let i = 0; i < N; i++) {
      const x = i * bw + bw / 2, up = B.c[i] >= B.o[i];
      g.strokeStyle = g.fillStyle = up ? "#e6edf3" : "#7d8590";
      g.beginPath(); g.moveTo(Math.round(x) + 0.5, y(B.h[i])); g.lineTo(Math.round(x) + 0.5, y(B.l[i])); g.stroke();
      const t = y(Math.max(B.o[i], B.c[i])), b = y(Math.min(B.o[i], B.c[i])), w = Math.min(14, Math.max(1, bw * 0.62));
      if (up) g.fillRect(x - w / 2, t, w, Math.max(1, b - t)); else { g.fillStyle = "#30363d"; g.fillRect(x - w / 2, t, w, Math.max(1, b - t)); g.strokeRect(x - w / 2 + 0.5, t + 0.5, w - 1, Math.max(1, b - t) - 1); }
    }
    g.fillStyle = "#8a8f98"; g.font = "10px ui-monospace,Menlo,Consolas,monospace"; g.textAlign = "left";
    [hi - pad, (hi + lo) / 2, lo + pad].forEach(v => g.fillText(nf(v, v > 1000 ? 0 : 2), pw + 4, y(v) + 3));
    g.fillStyle = "#e8e8e8"; g.fillText(nf(B.c[N - 1], 2), pw + 4, Math.min(ch - 2, Math.max(9, y(B.c[N - 1]) + 3)));
    g.fillStyle = "#8a8f98"; g.textAlign = "center";
    [0, Math.floor(N / 2), N - 1].forEach((i, j) => { g.textAlign = ["left", "center", "right"][j]; g.fillText(labels[i], j === 2 ? pw : i * bw + (j ? bw / 2 : 0), H - 2); });
    cv.onpointermove = cv.onpointerdown = ev => {
      const r = cv.getBoundingClientRect(), i = Math.floor((ev.clientX - r.left) / bw);
      if (i < 0 || i >= N || !info) return;
      const p = P[i] || [];
      info.innerHTML = `${esc(labels[i])} · O ${nf(B.o[i])} H ${nf(B.h[i])} L ${nf(B.l[i])} C ${nf(B.c[i])} · ${rgChip(E[i])}${p[0] != null ? ` <span class="term-dim">${p.map((v, k) => `${RGN()[k][0]} ${nf(v * 100, 0)}%`).join(" · ")}</span>` : ""}`;
    };
    cv.onpointerleave = ev => { if (info && ev.pointerType === "mouse") info.innerHTML = info.dataset.base || ""; };   // no toque a leitura fica na tela
  }
  function rgMatriz(A) {
    return `<table class="term-table rg-mx"><thead><tr><th>${tx("de ↓ para →", "from ↓ to →")}</th>${RGN().map((n, k) => `<th class="num" style="color:${RGC[k]}">${n}</th>`).join("")}</tr></thead>
      <tbody>${A.map((row, i) => `<tr><td style="color:${RGC[i]}">${RGN()[i]}</td>${row.map((v, j) => `<td class="num" style="background:rgba(255,176,0,${(v * 0.5).toFixed(2)})">${nf(v * 100, 0)}%</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }
  async function rgmFn(host, arg) {
    const tk = rgAlias((arg || "SPY").toUpperCase().split(/\s+/)[0]);
    host.innerHTML = `<div class="term-empty">${tx("Carregando regime de", "Loading regime for")} ${esc(tk)}…</div>`;
    let D = null; try { D = await rgDet(tk); } catch (e) { D = null; }
    if (!D) { host.innerHTML = `<div class="term-empty">${tx(`Sem regime para ${esc(tk)}. Cobertura: ações do S&amp;P 100, ETFs de setores e multiativos (EUA) e ações do IBrX, BOVA11 e SMAL11 (B3). Veja <a class="term-tk" data-go="RMAP">RMAP</a>.`, `No regime for ${esc(tk)}. Coverage: S&amp;P 100 stocks, sector and multi-asset ETFs (US) and IBrX stocks, BOVA11 and SMAL11 (B3). See <a class="term-tk" data-go="RMAP">RMAP</a>.`)}</div>`; return; }
    const hz = D.h[RG_ST.h] ? RG_ST.h : Object.keys(D.h)[0], X = D.h[hz], a = X.atual, par = X.parametros, st = X.estatisticas;
    const n = Math.min(D.barras.c.length, host.clientWidth > 700 ? 250 : 120), cut = o => o.slice(-n);
    const B = { o: cut(D.barras.o), h: cut(D.barras.h), l: cut(D.barras.l), c: cut(D.barras.c) };
    const lab = cut(D.barras.d).map(dBA);
    const probs = a.p.map((v, k) => `<div class="rg-pb"><span>${RGN()[k]}</span><i><b style="width:${v * 100}%;background:${RGC[k]}"></b></i><em>${nf(v * 100, 0)}%</em></div>`).join("");
    const pr = st.por_regime;
    const linha = (rot, f) => `<tr><td>${rot}</td>${pr.map(L => `<td class="num">${L.n >= 5 ? f(L) : "—"}</td>`).join("")}</tr>`;
    const vs = pr.map(L => L.vol_barra_seguinte);
    host.innerHTML = `<div class="term-tools">${Object.entries(HZ()).map(([k, v]) => `<button class="term-chip rg-hz ${k === hz ? "on" : ""}" data-hz="${k}">${v}</button>`).join("")}
        <span class="term-asof">${esc(tk)}${D.nome ? " · " + esc(D.nome) : ""} · ${D.mercado === "BR" ? "B3" : tx("EUA", "US")} · ${velho(D.resumo.data) ? `<span class="dn">${tx("preços até", "prices to")} ${dBA(D.resumo.data)}</span>` : dBA(D.resumo.data)}</span></div>
      <div class="term-scroll">
        <div class="rg-head" style="--rg:${RGC[a.e]}"><div class="rg-big"><small>${tx("Regime de volatilidade", "Volatility regime")}</small><b>${RGN()[a.e]}</b>
          <span>${tx(`há ${a.dias} ${a.dias === 1 ? "dia" : "dias"} · desde ${dBR(a.desde)}`, `${a.dias} ${a.dias === 1 ? "day" : "days"} · since ${dBR(a.desde)}`)}</span></div>
          <div class="rg-probs">${probs}</div>
          <div class="rg-kpis"><div><small>${tx("Alta vol. amanhã", "High vol tomorrow")}</small><b>${nf(a.alta_amanha * 100, 0)}%</b></div>
            <div><small>${tx("Fica no regime", "Stays in regime")}</small><b>${nf(par.A[a.e][a.e] * 100, 0)}%</b></div>
            <div><small>${tx("Duração esperada", "Expected length")}</small><b>${nf(par.duracao[a.e], 1)} ${tx("d", "d")}</b></div>
            <div><small>${tx("Vol. 20 dias", "20d vol")}</small><b>${nf(D.resumo.vol20, 0)}%</b></div></div></div>
        <div class="rg-info" data-base=""></div>
        <canvas class="rg-cv" aria-label="${tx("Gráfico de preço com o fundo colorido pelo regime de cada dia", "Price chart with background colored by each day's regime")}"></canvas>
        <div class="rg-leg">${RGN().map((r, k) => `<span><i style="background:${RGM_BG[k]};border-color:${RGC[k]}"></i>${r}</span>`).join("")}<span class="term-dim">${tx("faixa de baixo: probabilidade de cada regime", "bottom strip: probability of each regime")}</span></div>
        <div class="rg-cols"><div><div class="term-sub">${tx("Matriz de transição (dia a dia)", "Transition matrix (day to day)")}</div>${rgMatriz(par.A)}
            <table class="term-table"><tbody><tr><td>${tx("Duração esperada", "Expected length")}</td>${par.duracao.map(v => `<td class="num">${nf(v, 1)} d</td>`).join("")}</tr>
            <tr><td>${tx("Fatia de longo prazo", "Long-run share")}</td>${par.estacionaria.map(v => `<td class="num">${nf(v * 100, 0)}%</td>`).join("")}</tr>
            <tr><td>${tx("Volatilidade típica", "Typical volatility")} <small>${hz === "barra" ? tx("amplitude do dia", "daily range") : tx("média 10 dias", "10-day avg")}</small></td>${par.mu.map((m, k) => `<td class="num">${nf(m * 100, 2)}% <small>±${nf(par.sd[k] * 100, 2)}</small></td>`).join("")}</tr></tbody></table></div>
          <div><div class="term-sub">${tx("O dia seguinte em cada regime", "The next day in each regime")} <small class="term-dim">${tx(`desde ${dBR(st.inicio)}/${(st.inicio || "").slice(0, 4)} · ${st.dias} dias`, `since ${st.inicio} · ${st.dias} days`)}</small></div>
            <table class="term-table rg-st"><thead><tr><th></th>${pr.map(L => `<th class="num">${rgChip(L.regime)}</th>`).join("")}</tr></thead><tbody>
            ${linha(tx("Tempo no regime", "Time in regime"), L => nf(L.pct_tempo, 0) + "%")}
            ${linha(tx("Vol. da barra seguinte", "Next bar's volatility"), L => nf(L.vol_barra_seguinte, 2) + "%")}
            ${linha(tx("Vol. anualizada", "Annualized vol"), L => nf(L.vol_anual, 0) + "%")}
            ${linha(tx("Retorno anualizado", "Annualized return"), L => `<span class="${cls(L.ret_anual)}">${pct(L.ret_anual, 0)}</span>`)}
            ${linha("Sharpe", L => nf(L.sharpe, 2))}
            ${linha(tx("Dias positivos", "Up days"), L => nf(L.pct_pos, 0) + "%")}
            ${linha(tx("Pior dia", "Worst day"), L => `<span class="dn">${pct(L.pior_dia, 1)}</span>`)}
            ${linha(tx("Duração média observada", "Avg observed length"), L => nf(L.duracao_media, 1) + " d")}</tbody></table>
            <p class="rg-hip ${st.hipotese_ok ? "ok" : "no"}">${st.hipotese_ok
              ? tx(`Hipótese confirmada neste ativo: a volatilidade se agrupa. Depois de um dia de regime alto, o dia seguinte oscila ${nf(vs[2] / vs[0], 1)}× mais que depois de um dia de regime baixo.`, `Hypothesis holds here: volatility clusters. After a high-regime day, the next day moves ${nf(vs[2] / vs[0], 1)}× more than after a low-regime day.`)
              : tx("Hipótese não confirmada neste ativo: a volatilidade do dia seguinte não cresce de baixa para alta. Trate o regime como descrição, não como previsão.", "Hypothesis fails here: next-day volatility doesn't rise from low to high. Treat the regime as description, not forecast.")}
              ${tx(" O regime mede risco, não direção: o retorno por regime não tem ordem estável e não é sinal de compra ou venda.", " The regime measures risk, not direction: returns by regime have no stable order and are not a buy or sell signal.")}</p></div></div>
        <div class="term-foot">${tx(`Cadeia de Markov oculta de 3 estados. Observação: ${hz === "barra" ? "amplitude do dia ((máx − mín) ÷ fechamento)" : "média da amplitude dos últimos 10 dias"}. Calibrada no último ano do próprio ativo (percentis 33 e 67, então "alta" é alta em relação a esse ano), recalibrada a cada 21 dias e filtrada dia a dia só com o que se sabia em cada fechamento. Fonte: ${D.mercado === "BR" ? "Yahoo Finance" : "Interactive Brokers (base certificada)"}.`,
          `3-state hidden Markov chain. Observation: ${hz === "barra" ? "daily range ((high − low) ÷ close)" : "10-day average daily range"}. Calibrated on the asset's last year (33rd/67th percentiles, so "high" is relative to that year), recalibrated every 21 days and filtered day by day using only what was known at each close. Source: ${D.mercado === "BR" ? "Yahoo Finance" : "Interactive Brokers (certified base)"}.`)}${(D.descartadas || []).length ? tx(` Barras descartadas por preço impossível na fonte (não corrigidas): ${D.descartadas.map(x => x.split("-").reverse().join("/")).join(", ")}.`, ` Bars dropped for impossible prices at the source (not corrected): ${D.descartadas.join(", ")}.`) : ""} <a class="term-tk" data-go="RGD">RGD</a></div></div>`;
    const info = host.querySelector(".rg-info"), cv = host.querySelector(".rg-cv");
    info.dataset.base = info.innerHTML = tx("Toque ou passe o mouse no gráfico para ver o regime de cada dia.", "Tap or hover the chart to see each day's regime.");
    rgDraw(cv, B, cut(X.e), cut(X.p), info, lab);
    host.querySelectorAll(".rg-hz").forEach(b => b.onclick = e => { e.stopPropagation(); RG_ST.h = b.dataset.hz; rgmFn(host, tk); });
  }
  // RMAP: o mercado inteiro por regime
  function rmapFn(host, arg) {
    const mk = (arg || "").toUpperCase().includes("US") ? "US" : "BR";
    const M = REGS && REGS.mercados && REGS.mercados[mk];
    if (!M) { host.innerHTML = missing(tx("O mapa de regimes", "The regime map")); return; }
    const hz = RG_ST.h, at = Object.entries(M.ativos).filter(([, v]) => v[hz]).map(([tk, v]) => ({ tk, ...v, r: v[hz] }));
    const cont = [0, 1, 2].map(k => at.filter(x => x.r.e === k).length);
    const key = { tk: x => x.tk, e: x => x.r.e * 1000 + x.r.p[x.r.e] * 10 - x.r.dias / 1000, dias: x => x.r.dias, am: x => x.r.alta_amanha, vol: x => x.vol20 ?? -1, ret: x => x.ret20 ?? -999, set: x => x.setor || "~" };
    const f = key[RG_ST.sort] || key.e;
    at.sort((a, b) => { const A = f(a), B = f(b); return (A > B ? 1 : A < B ? -1 : 0) * RG_ST.dir; });
    const mud = at.filter(x => x.r.dias === 1);
    const amp = (M.amplitude || {})[hz];
    const th = (k, l, c = "num") => `<th class="${c} rg-sort" data-k="${k}">${l}${RG_ST.sort === k ? (RG_ST.dir < 0 ? " ▾" : " ▴") : ""}</th>`;
    host.innerHTML = `<div class="term-tools">${["BR", "US"].map(m => `<button class="term-chip ${m === mk ? "on" : ""}" data-go="RMAP ${m}">${m === "BR" ? tx("Brasil", "Brazil") : tx("EUA", "US")}</button>`).join("")}
        <span class="sx-sep"></span>${Object.entries(HZ()).map(([k, v]) => `<button class="term-chip rg-hz ${k === hz ? "on" : ""}" data-hz="${k}">${v}</button>`).join("")}
        <span class="term-asof">${at.length} ${tx("ativos", "assets")} · ${(d => `<span class="${velho(d) ? "dn" : ""}">${tx("preços até", "prices to")} ${dBA(d)}${velho(d) ? " · " + tx("atualização pendente", "update pending") : ""}</span>`)(rgData(mk))}</span></div>
      <div class="term-scroll">
        <div class="rg-amp">${[2, 1, 0].map(k => `<div style="--rg:${RGC[k]}"><b>${nf(cont[k] / Math.max(1, at.length) * 100, 0)}%</b><span>${tx("em volatilidade", "in")} ${RGN()[k].toLowerCase()}${PT() ? "" : " vol"}</span><small>${cont[k]} ${tx("ativos", "assets")}</small></div>`).join("")}</div>
        ${amp && amp.d ? `<div class="term-sub">${tx("Termômetro do mercado: % dos ativos em cada regime", "Market thermometer: % of assets in each regime")}</div><canvas class="rg-ampcv"></canvas>` : ""}
        ${mud.length ? `<div class="term-sub">${tx("Mudaram de regime no último pregão", "Changed regime in the last session")} (${mud.length})</div>
          <div class="rg-mud">${mud.slice(0, 40).map(x => `<a class="term-tk rg-tile" data-go="${x.tk} RGM" style="--rg:${RGC[x.r.e]}">${esc(x.tk)}</a>`).join("")}</div>` : ""}
        <div class="term-sub">${tx("Todos os ativos", "All assets")}</div>
        <table class="term-table rg-tb"><thead><tr>${th("tk", tx("Ativo", "Asset"), "")}${th("set", tx("Setor", "Sector"), "")}${th("e", "Regime", "")}${th("dias", tx("Dias", "Days"))}${th("am", tx("Alta amanhã", "High tmrw"))}${th("vol", tx("Vol 20d", "20d vol"))}${th("ret", tx("Ret 20d", "20d ret"))}</tr></thead>
          <tbody>${at.map(x => `<tr><td><a class="term-tk" data-go="${x.tk} RGM">${esc(x.tk)}</a> <small>${esc((x.nome || "").slice(0, 24))}</small></td><td><small>${esc(setorNome(x.setor))}</small></td>
            <td>${rgChip(x.r.e, ` <small>${nf(x.r.p[x.r.e] * 100, 0)}%</small>`)}</td><td class="num">${x.r.dias}</td><td class="num">${nf(x.r.alta_amanha * 100, 0)}%</td>
            <td class="num">${nf(x.vol20, 0)}%</td><td class="num ${cls(x.ret20)}">${pct(x.ret20, 1)}</td></tr>`).join("")}</tbody></table>
        <div class="term-foot">${tx("Cada ativo tem o próprio modelo, calibrado no seu último ano: \"alta\" quer dizer volatilidade alta para aquele ativo, não comparada aos outros. Alta amanhã: probabilidade de o próximo pregão estar no regime alto, pela matriz de transição. Clique num ativo para o detalhe (RGM).",
          "Each asset has its own model, calibrated on its last year: \"high\" means high volatility for that asset, not versus others. High tomorrow: probability the next session is in the high regime, from the transition matrix. Click an asset for detail (RGM).")}</div></div>`;
    if (amp && amp.d) {
      const cv = host.querySelector(".rg-ampcv"); aoMudar(cv, () => {
      const W = cv.clientWidth, H = cv.clientHeight, dpr = window.devicePixelRatio || 1;
      cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const N = amp.d.length, bw = W / N;
      for (let i = 0; i < N; i++) { let y0 = 0; [2, 1, 0].forEach(k => { const h = amp["r" + k][i] / 100 * (H - 12); g.fillStyle = RGC[k]; g.globalAlpha = k === 1 ? 0.55 : 0.8; g.fillRect(i * bw, y0, bw + 0.5, h); y0 += h; }); }
      g.globalAlpha = 1; g.fillStyle = "#8a8f98"; g.font = "10px ui-monospace,Menlo,Consolas,monospace";
      g.textAlign = "left"; g.fillText(dBA(amp.d[0]), 0, H - 1); g.textAlign = "right"; g.fillText(dBA(amp.d[N - 1]), W, H - 1); });
    }
    host.querySelectorAll(".rg-hz").forEach(b => b.onclick = e => { e.stopPropagation(); RG_ST.h = b.dataset.hz; rmapFn(host, mk); });
    host.querySelectorAll(".rg-sort").forEach(b => b.onclick = e => { e.stopPropagation(); const k = b.dataset.k; RG_ST.dir = RG_ST.sort === k ? -RG_ST.dir : (k === "tk" || k === "set" ? 1 : -1); RG_ST.sort = k; rmapFn(host, mk); });
  }
  // RGI: o painel ao vivo dos vídeos, em barras de 5 min, para os índices
  function rgiFn(host, arg) {
    const want = (arg || "").toUpperCase();
    if (!RGID || (!RGID.US && !RGID.BR)) { host.innerHTML = missing(tx("O regime intradiário", "The intraday regime")); return; }
    const mks = want.includes("US") ? ["US"] : want.includes("BR") ? ["BR"] : ["BR", "US"];
    const itens = mks.flatMap(m => Object.entries(RGID[m] || {}).map(([tk, v]) => ({ m, tk, v })));
    host.innerHTML = `<div class="term-tools">${[["", tx("Todos", "All")], ["BR", tx("Brasil", "Brazil")], ["US", tx("EUA", "US")]].map(([k, l]) => `<button class="term-chip ${k === (mks.length > 1 ? "" : mks[0]) ? "on" : ""}" data-go="RGI ${k}">${l}</button>`).join("")}
        <span class="term-asof">${tx("barras de 5 min", "5-min bars")} · ${ago(RGID.gerado)}</span></div>
      <div class="term-scroll"><div class="rg-igrid">${itens.map((x, i) => { const a = x.v.atual;
        return `<div class="rg-iblk"><div class="rg-ihead"><a class="term-tk" data-go="${x.tk} RGM">${esc(x.tk)}</a> ${rgChip(a.e, ` <small>${nf(a.p[a.e] * 100, 0)}%</small>`)}
          <span class="term-dim">${dBR(x.v.dia)} ${esc(x.v.t[x.v.t.length - 1] || "")} · ${tx("alta na próxima barra", "high next bar")} ${nf(a.alta_prox * 100, 0)}%</span></div>
          <div class="rg-info rg-iinfo" data-i="${i}"></div><canvas class="rg-cv rg-icv" data-i="${i}"></canvas></div>`; }).join("")}</div>
        <div class="term-foot">${tx("Como no modelo original: calibrado nas 60 barras anteriores (≈ 5 h de pregão) e recalibrado a cada hora. Uma correção: a volatilidade de cada barra é comparada à do mesmo horário nos pregões anteriores, porque abertura e fechamento são sempre mais agitados; sem isso toda abertura sairia \"alta\". Fonte: Yahoo, atraso de até 15 min, atualizado a cada 15 min com o mercado aberto.",
          "As in the original model: calibrated on the previous 60 bars (≈ 5 h of trading) and recalibrated hourly. One fix: each bar's volatility is compared with the same time of day in previous sessions, since the open and close are always busier; otherwise every open would read \"high\". Source: Yahoo, up to 15 min delayed, refreshed every 15 min while the market is open.")}</div></div>`;
    host.querySelectorAll(".rg-icv").forEach(cv => {
      const x = itens[+cv.dataset.i], v = x.v, info = host.querySelector(`.rg-iinfo[data-i="${cv.dataset.i}"]`);
      info.dataset.base = info.innerHTML = tx("Toque ou passe o mouse nas barras.", "Tap or hover the bars.");
      rgDraw(cv, v, v.e, v.p, info, v.t);
    });
  }
  function rgHelp(host) {
    host.innerHTML = `<div class="term-scroll rg-doc">
      <div class="term-sub">${tx("Hipótese econômica", "Economic hypothesis")}</div>
      <p>${tx("A volatilidade se agrupa: dias agitados tendem a vir seguidos de dias agitados, e dias calmos de dias calmos (Mandelbrot, 1963; Engle, 1982). Se for verdade, o risco de amanhã é em parte previsível pelo de hoje, mesmo que a direção não seja. É isso que o modelo usa: ele não prevê se o preço sobe ou cai, mede em que regime de risco o ativo está e com que chance continua nele.",
        "Volatility clusters: turbulent days tend to follow turbulent days, and calm follows calm (Mandelbrot, 1963; Engle, 1982). If so, tomorrow's risk is partly predictable from today's, even if direction isn't. That's what the model uses: it doesn't forecast up or down; it measures which risk regime the asset is in and how likely it is to stay.")}</p>
      <p>${tx("Critério de refutação, conferido em cada ativo (RGM): a volatilidade do dia seguinte precisa crescer de baixa para média para alta. Se não crescer, o RGM avisa.", "Refutation test, checked per asset (RGM): next-day volatility must rise from low to mid to high. If it doesn't, RGM says so.")}</p>
      <div class="term-sub">${tx("Como funciona", "How it works")}</div>
      <ol><li>${tx("Observação: a amplitude de cada dia, (máxima − mínima) ÷ fechamento. No horizonte Quinzena, a média dos últimos 10 dias.", "Observation: each day's range, (high − low) ÷ close. On the 2-weeks horizon, the average of the last 10 days.")}</li>
        <li>${tx("Calibração no último ano do ativo: os percentis 33 e 67 separam dias de volatilidade baixa, média e alta. Cada regime ganha uma média e um desvio (emissão gaussiana) e a matriz de transição vem da contagem de passagens de um regime para outro (máxima verossimilhança, com suavização de Laplace para nenhuma passagem ser impossível).", "Calibration on the asset's last year: the 33rd and 67th percentiles split low, mid and high-volatility days. Each regime gets a mean and deviation (Gaussian emission) and the transition matrix comes from counting moves between regimes (maximum likelihood, with Laplace smoothing so no move is impossible).")}</li>
        <li>${tx("Filtro bayesiano a cada dia: prevê o regime pela matriz, mede a chance de cada regime ter produzido a volatilidade observada e atualiza as probabilidades. O regime exibido é o mais provável.", "Bayesian filter each day: predicts the regime from the matrix, measures how likely each regime was to produce the observed volatility, and updates the probabilities. The regime shown is the most likely one.")}</li>
        <li>${tx("Sem olhar o futuro: recalibra a cada 21 dias usando só dias anteriores. O regime de cada dia do gráfico é o que o modelo dizia naquele fechamento. Isso é testado automaticamente.", "No look-ahead: recalibrates every 21 days using only prior days. Each day's regime on the chart is what the model said at that close. This is tested automatically.")}</li></ol>
      <div class="term-sub">${tx("Limitações", "Limitations")}</div>
      <ul><li>${tx("\"Alta\" é relativa ao último ano do próprio ativo. Depois de um ano muito calmo, um dia normal pode sair alto.", "\"High\" is relative to the asset's own last year. After a very calm year, a normal day can read high.")}</li>
        <li>${tx("Os percentis assumem que cada regime ocupa cerca de um terço do tempo. Se um regime for raro, o modelo erra mais (em séries sintéticas, de 58% a 83% de acerto contra 33% do acaso).", "Percentiles assume each regime takes about a third of the time. If one is rare, the model errs more (on synthetic series, 58% to 83% accuracy versus 33% by chance).")}</li>
        <li>${tx("Barra a barra muda de regime a cada 2 ou 3 dias; Quinzena dura semanas. Use Quinzena para decisões de posição e Barra a barra para o dia.", "Bar by bar switches every 2–3 days; 2 weeks lasts weeks. Use 2 weeks for position decisions and bar by bar for the day.")}</li>
        <li>${tx("O retorno por regime não tem ordem estável. Não use o regime como sinal de compra ou venda; use para dimensionar risco e para ler backtests separando os resultados por regime.", "Returns by regime have no stable order. Don't use the regime as a buy or sell signal; use it to size risk and to read backtests split by regime.")}</li></ul>
      <p class="term-foot">${tx("Modelo baseado na construção de Roman Paolucci (Quant Guild), com filtro em escala logarítmica, sem reiniciar as probabilidades a cada calibração, e correção de sazonalidade no intradiário.", "Model based on Roman Paolucci's build (Quant Guild), with a log-scale filter, no probability reset at each calibration, and an intraday seasonality fix.")}</p></div>`;
  }


  // ---------------- ESTRATÉGIAS Seven7 (dados públicos: metrics, dividends, performance, ia_publico) ----------------
  const ST = {};
  async function stLoad() {
    const get = async f => { if (ST[f]) return ST[f]; try { const r = await fetch(`data/${f}.json?t=${Math.floor(Date.now() / 3600000)}`); if (r.ok) ST[f] = await r.json(); } catch (e) { /* sem rede */ } return ST[f] || null; };
    const [m, d, i] = await Promise.all([get("metrics"), get("dividends"), get("ia_publico")]); return { m, d, i };
  }
  const mk = a => ((a || "").toUpperCase().includes("BR") ? "BR" : (a || "").toUpperCase().includes("GL") ? "GL" : "US");
  // linhas com escala: series = [{k, cor, nome}], base = valor inicial (1 ou 100); o eixo mostra o retorno acumulado.
  // O SVG estica com o painel; os textos são HTML por cima, então nunca deformam.
  function passo(faixa, n) { const p = Math.pow(10, Math.floor(Math.log10(faixa / n))), f = faixa / n / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
  function datasEixo(ds) {                                 // [índice, texto]: anos, meses ou dias, conforme o período
    const n = ds.length, dias = (Date.parse(ds[n - 1]) - Date.parse(ds[0])) / 864e5, corte = dias > 900 ? 4 : dias > 75 ? 7 : 10, out = [];
    for (let i = 1; i < n; i++) if (corte === 10 || ds[i].slice(0, corte) !== ds[i - 1].slice(0, corte)) out.push([i, corte === 4 ? ds[i].slice(0, 4) : corte === 7 ? (PT() ? ds[i].slice(5, 7) + "/" : MESES[+ds[i].slice(5, 7) - 1] + " ") + ds[i].slice(2, 4) : dBR(ds[i])]);
    const ok = out.filter(([i]) => i / (n - 1) > 0.03 && i / (n - 1) < 0.97), k = Math.ceil(ok.length / 6);
    return ok.filter((_, q) => q % k === 0);
  }
  function curva(pts, series, base = 1, preco = false) {
    if (!pts || pts.length < 2) return "";
    const W = 1000, H = 400, n = pts.length, r = v => (preco ? v : (v / base - 1) * 100), vals = preco ? [] : [0];
    series.forEach(s => pts.forEach(p => { const v = p[s.k]; if (v != null && isFinite(v)) vals.push(r(v)); }));
    let lo = Math.min(...vals), hi = Math.max(...vals); const st = passo((hi - lo) || 1, 5), fg = ((hi - lo) || 1) * 0.05; lo -= fg; hi += fg;
    const y = v => (hi - v) / (hi - lo) * H, x = j => j / (n - 1) * W, tk = []; for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) tk.push(Math.abs(v) < st / 1e6 ? 0 : v);
    const path = k => { let a = true; return pts.map((p, j) => { if (p[k] == null) { a = true; return ""; } const c = a ? "M" : "L"; a = false; return `${c}${x(j).toFixed(1)},${y(r(p[k])).toFixed(1)}`; }).join(""); };
    const xs = datasEixo(pts.map(p => p.d)), ult = k => { for (let j = n - 1; j >= 0; j--) if (pts[j][k] != null) return r(pts[j][k]); return null; };
    return `<div class="st-leg">${series.map(s => `<span><i style="background:${s.cor}"></i>${esc(s.nome)} <b class="${preco ? "" : cls(ult(s.k))}">${preco ? nf(ult(s.k)) : pct(ult(s.k), Math.abs(ult(s.k)) < 10 ? 2 : 1)}</b></span>`).join("")}<span class="term-dim">${preco ? "" : tx("retorno acumulado", "cumulative return") + " · "}${dLoc(pts[0].d)} → ${dLoc(pts[n - 1].d)}</span></div>
      <div class="st-cv"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${preco ? series.map(s => esc(s.nome)).join(" × ") : tx("Retorno acumulado", "Cumulative return")}">${tk.map(v => `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? "z" : "g"}"/>`).join("")}${series.slice().reverse().map(s => `<path d="${path(s.k)}" fill="none" stroke="${s.cor}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`).join("")}</svg>
      ${tk.map(v => `<span class="y" style="top:${(y(v) / H * 100).toFixed(2)}%">${nf(v, st < 1 ? 1 : 0)}${preco ? "" : "%"}</span>`).join("")}${xs.map(([i, t]) => `<span class="x" style="left:${(i / (n - 1) * 100).toFixed(2)}%">${t}</span>`).join("")}</div>`;
  }
  const MK_NOME = { US: ["EUA", "US"], BR: ["Brasil", "Brazil"], GL: ["Global", "Global"] };
  const mkChips = (fn, ks, cur) => `<div class="term-tools">${ks.map(k => `<button class="term-chip ${k === cur ? "on" : ""}" data-go="${fn} ${k}">${tx(...MK_NOME[k])}</button>`).join("")}</div>`;
  const kpi = (l, v, c) => `<div class="st-k"><small>${l}</small><b class="${c || ""}">${v}</b></div>`;
  const stFoot = () => `<p class="term-foot">${tx("Resultados de backtest com custos e regras fixas; o histórico ao vivo começa na data de lançamento de cada estratégia. Passado não garante futuro. Não é recomendação de investimento.",
    "Backtest results with costs and fixed rules; the live record starts at each strategy's launch date. Past results do not guarantee the future. Not investment advice.")}</p>`;
  async function stratFn(host) {
    const { m, d, i } = await stLoad(); if (!m) { host.innerHTML = `<div class="term-empty">${tx("Sem dados das estratégias agora.", "No strategy data right now.")}</div>`; return; }
    const B = m.books || {}, row = (cmd, nome, mer, a, b, c, dd) => `<tr><td><a class="term-tk" data-go="${cmd}">${cmd}</a></td><td>${nome}<br><small class="term-dim">${mer}</small></td><td class="num">${a}</td><td class="num">${b}</td><td class="num">${c}</td><td class="num">${dd}</td></tr>`;
    const h = x => x && x.headline || {};
    const ia = k => i && i.livros && i.livros[k] && i.livros[k].metricas;
    // as três curvas do Markov 3, da mesma data inicial (só na tela cheia do computador)
    let lado = "";
    if (host.closest(".max") && host.clientWidth >= 1100 && B.US && B.BR && m.combined && m.combined.equity_curve) {
      const cs = { us: B.US.equity_curve, br: B.BR.equity_curve, gl: m.combined.equity_curve }, ks = Object.keys(cs), ini = ks.map(k => cs[k][0].d).sort().pop(), mp = {};
      ks.forEach(k => cs[k].forEach(p => { if (p.d >= ini) (mp[p.d] = mp[p.d] || { d: p.d })[k] = p.e; }));
      const pts = Object.values(mp).sort((a, b) => (a.d < b.d ? -1 : 1)), b0 = {};
      pts.forEach((p, j) => ks.forEach(k => { if (p[k] == null) p[k] = j ? pts[j - 1][k] : null; else if (b0[k] == null) b0[k] = p[k]; }));
      const reb = pts.map(p => ({ d: p.d, us: p.us == null ? null : p.us / b0.us, br: p.br == null ? null : p.br / b0.br, gl: p.gl == null ? null : p.gl / b0.gl }));
      lado = `<div><div class="term-sub">${tx("Markov 3: as três carteiras desde a mesma data", "Markov 3: the three portfolios from the same date")}</div>${curva(reb, [{ k: "us", cor: "var(--t-amber)", nome: "M3 US" }, { k: "br", cor: "var(--t-ok)", nome: "M3 BR" }, { k: "gl", cor: "var(--t-blue)", nome: "M3 GL" }])}<p class="term-foot">${tx("Simulação com custos. M3 US em dólar, M3 BR em real, M3 GL metade em cada carteira.", "Backtest with costs. M3 US in dollars, M3 BR in reais, M3 GL half in each portfolio.")}</p></div>`;
    }
    host.innerHTML = `<div class="term-scroll">${lado ? '<div class="fs-2"><div>' : ""}<p class="term-hint">${tx("Todas as estratégias Seven7 num lugar. Clique no código para abrir o detalhe. Regras fixas, nenhuma decisão no improviso.", "Every Seven7 strategy in one place. Click a code to open the detail. Fixed rules, no improvised decisions.")}</p>
      <table class="term-table st-tab"><thead><tr><th>${tx("Função", "Function")}</th><th>${tx("Estratégia", "Strategy")}</th><th class="num">${tx("Ret. a.a.", "CAGR")}</th><th class="num">Sharpe</th><th class="num">Vol</th><th class="num">${tx("Queda máx.", "Max DD")}</th></tr></thead><tbody>
      ${["US", "BR"].filter(k => B[k]).map(k => row(`M3 ${k}`, `Markov 3 · ${k === "BR" ? tx("ações Brasil", "Brazil stocks") : tx("ações EUA", "US stocks")}`, esc(bookNome(B[k].label)), pct(h(B[k]).cagr), nf(h(B[k]).sharpe), nf(h(B[k]).ann_vol, 1) + "%", "-" + nf(Math.abs(h(B[k]).max_dd), 1) + "%")).join("")}
      ${m.combined ? row("M3 GL", tx("Markov 3 · global 50/50", "Markov 3 · global 50/50"), "US + BR", pct(h(m.combined).cagr), nf(h(m.combined).sharpe), nf(h(m.combined).ann_vol, 1) + "%", "-" + nf(Math.abs(h(m.combined).max_dd), 1) + "%") : ""}
      ${d && d.markets ? ["BR", "US"].filter(k => d.markets[k]).map(k => { const x = d.markets[k].headline || {}; return row(`DIV ${k}`, tx("Carteira de Dividendos", "Dividend portfolio") + ` · ${k}`, tx(`renda de ${nf(x.yield_on_cost_pct, 1)}% ao ano sobre o custo`, `${nf(x.yield_on_cost_pct, 1)}% yearly income on cost`), tx(`${pct(x.total_return_drip_pct, 0)} em ${d.markets[k].years} a`, `${pct(x.total_return_drip_pct, 0)} in ${d.markets[k].years} y`), "—", "—", "—"); }).join("") : ""}
      ${["hedge", "hedge_br"].filter(k => m[k]).map(k => { const x = m[k]; return row(`HDG ${k === "hedge" ? "US" : "BR"}`, tx("Sinal de Hedge", "Hedge signal") + ` · ${k === "hedge" ? "US" : "BR"}`, tx(`queda máx. ${nf(x.unhedged.max_dd, 1)}% → ${nf(x.hedged.max_dd, 1)}% com proteção`, `max DD ${nf(x.unhedged.max_dd, 1)}% → ${nf(x.hedged.max_dd, 1)}% hedged`), pct(x.hedged.cagr), nf(x.hedged.sharpe), nf(x.hedged.ann_vol, 1) + "%", "-" + nf(Math.abs(x.hedged.max_dd), 1) + "%"); }).join("")}
      ${["US", "BR"].filter(k => ia(k)).map(k => { const x = ia(k); return row(`IA ${k}`, tx("Carteira de IA", "AI portfolio") + ` · ${k}`, tx(`ao vivo desde ${dLoc(i.livros[k].inicio)}`, `live since ${dLoc(i.livros[k].inicio)}`), tx(`${pct(x.retorno_pct)} no período`, `${pct(x.retorno_pct)} to date`), "—", "—", nf(x.max_dd_pct, 1) + "%"); }).join("")}
      <tr><td><a class="term-tk" href="members.html">${tx("OPÇÕES", "OPTIONS")}</a></td><td>${tx("Covered call sobre as posições", "Covered call on the positions")}<br><small class="term-dim">${tx("ferramenta da área de membros", "members-area tool")}</small></td><td class="num term-dim" colspan="4">${tx("simulação na área de membros", "simulation in the members area")}</td></tr>
      </tbody></table>
      <div class="term-foot"><a class="term-tk" data-go="SIG BR">SIG BR</a> · <a class="term-tk" data-go="SIG US">SIG US</a> ${tx("— sinais de hoje do seu plano.", "— today's signals for your plan.")} <a href="plans.html">${tx("Planos", "Plans")} →</a></div>${stFoot()}${lado ? `</div>${lado}</div>` : ""}</div>`;
  }
  async function m3Fn(host, a) {
    const { m } = await stLoad(), k = mk(a), b = k === "GL" ? m && m.combined : m && m.books && m.books[k];
    if (!b) { host.innerHTML = `<div class="term-empty">${tx("Sem dados do Markov 3.", "No Markov 3 data.")}</div>`; return; }
    const H = b.headline || {}, tr = b.track_record || {}, mr = b.monthly_returns;
    let anos = "";
    if (mr && mr.years) anos = `<div class="term-sub">${tx("Retorno por ano", "Return by year")}</div><div class="st-anos">${mr.years.map((y, j) => { const v = mr.table[j].reduce((acc, r) => acc * (1 + r / 100), 1) * 100 - 100; return `<div><small>${y}</small><b class="${cls(v)}">${pct(v, 1)}</b></div>`; }).join("")}</div>`;
    host.innerHTML = `${mkChips("M3", ["US", "BR", "GL"], k)}<div class="term-scroll"><div class="term-sub">Markov 3 · ${esc(bookNome(b.label) || k)}${b.period ? ` <small class="term-dim">${dLoc(b.period.start)} → ${dLoc(b.period.end)}</small>` : ""}</div>
      <div class="st-kpis">${kpi(tx("Ret. a.a.", "CAGR"), pct(H.cagr), cls(H.cagr))}${kpi("Sharpe", nf(H.sharpe))}${kpi(tx("Volatilidade", "Volatility"), nf(H.ann_vol, 1) + "%")}${kpi(tx("Queda máx.", "Max DD"), "-" + nf(Math.abs(H.max_dd), 1) + "%", "dn")}
        ${H.beta_mkt != null ? kpi(tx("Beta ao mercado", "Market beta"), nf(H.beta_mkt)) : ""}${tr.win_rate != null ? kpi(tx("Acerto", "Win rate"), nf(tr.win_rate, 1) + "%") : ""}${tr.total_trades ? kpi(tx("Operações", "Trades"), nf(tr.total_trades, 0)) : ""}</div>
      ${curva(b.equity_curve, [{ k: "e", cor: "var(--t-amber)", nome: "Markov 3" }].concat(b.equity_curve && b.equity_curve[0] && b.equity_curve[0].b != null ? [{ k: "b", cor: "var(--t-dim)", nome: tx("Índice", "Index") }] : []))}
      ${anos}<p class="term-hint">${tx("Cadeia de Markov de 3 estados sobre a amplitude semanal de cada ação; compra quando o estado e a tendência estão a favor, com saídas fixas. ", "3-state Markov chain on each stock's weekly range; buys when state and trend agree, with fixed exits. ")}<a class="term-tk" data-go="SIG ${k === "GL" ? "US" : k}">SIG ${k === "GL" ? "US" : k}</a> · <a href="performance.html">${tx("histórico completo", "full record")} →</a></p>${stFoot()}</div>`;
  }
  async function divFn(host, a) {
    const { d } = await stLoad(), k = mk(a) === "US" ? "US" : "BR", x = d && d.markets && d.markets[k];
    if (!x) { host.innerHTML = `<div class="term-empty">${tx("Sem dados de dividendos.", "No dividend data.")}</div>`; return; }
    const H = x.headline || {}, sal = Object.entries(x.salary_by_year || {}), mx = Math.max(...sal.map(([, v]) => v || 0), 1);
    host.innerHTML = `${mkChips("DIV", ["BR", "US"], k)}<div class="term-scroll"><div class="term-sub">${tx("Carteira de Dividendos", "Dividend portfolio")} · ${k} <small class="term-dim">${x.years} ${tx("anos", "years")}</small></div>
      <div class="st-kpis">${kpi(tx("Renda sobre o custo", "Yield on cost"), nf(H.yield_on_cost_pct, 2) + "%", "up")}${kpi(tx("Retorno reinvestindo", "Return reinvested"), pct(H.total_return_drip_pct, 0), cls(H.total_return_drip_pct))}${kpi(tx("Retorno sacando a renda", "Return taking income"), pct(H.total_return_income_pct, 0))}${kpi(tx(`Renda/ano por ${x.currency} 100 mil`, `Income/yr per ${x.currency}100k`), x.currency + " " + nf(H.annual_income_per_100k, 0))}</div>
      <div class="term-sub">${tx("Dividendos recebidos por ano", "Dividends received per year")} <small class="term-dim">${x.currency}</small></div>
      <div class="st-bars">${sal.map(([y, v]) => `<div title="${y}: ${x.currency} ${nf(v, 0)}"><em>${v >= 1000 ? nf(v / 1000, 1) + tx("k", "k") : nf(v, 0)}</em><i style="height:${Math.max(2, v / mx * 100)}%"></i><small>${y}</small></div>`).join("")}</div>
      <table class="term-table"><thead><tr><th>${tx("Comparação no período", "Comparison over the period")}</th><th class="num">${tx("Retorno", "Return")}</th></tr></thead><tbody>
      <tr><td>${tx("Carteira (reinvestindo)", "Portfolio (reinvested)")}</td><td class="num up">${pct(H.total_return_drip_pct, 1)}</td></tr>
      ${(x.benchmarks || []).map(b => `<tr><td>${esc(b.label)}</td><td class="num">${b.ret == null ? "—" : pct(b.ret, 1)}</td></tr>`).join("")}</tbody></table>
      <p class="term-hint"><a href="dividends.html">${tx("Carteira completa e regras", "Full portfolio and rules")} →</a></p>${stFoot()}</div>`;
  }
  async function hdgFn(host, a) {
    const { m } = await stLoad(), k = mk(a) === "BR" ? "BR" : "US", x = m && m[k === "BR" ? "hedge_br" : "hedge"], R = REGRA && REGRA[k];
    if (!x) { host.innerHTML = `<div class="term-empty">${tx("Sem dados do hedge.", "No hedge data.")}</div>`; return; }
    const r = (l, a1, b1, inv) => `<tr><td>${l}</td><td class="num">${a1}</td><td class="num ${inv ? "" : ""}">${b1}</td></tr>`;
    const par = [[tx("Queda máxima", "Max drawdown"), "max_dd"], [tx("Pior ano", "Worst year"), "worst_year"], [tx("Volatilidade", "Volatility"), "ann_vol"], [tx("Retorno ao ano", "CAGR"), "cagr"]].filter(([, q]) => q !== "worst_year" || x.period.years >= 3);
    const mxb = Math.max(...par.flatMap(([, q]) => [Math.abs(x.unhedged[q]), Math.abs(x.hedged[q])]), 1);
    const val = (o, q) => (q === "max_dd" ? -Math.abs(o[q]) : o[q]), bar = (o, q, c) => `<div class="hg-l"><i class="${c}" style="width:${(Math.abs(o[q]) / mxb * 100).toFixed(1)}%"></i><b>${q === "ann_vol" ? nf(o[q], 1) + "%" : pct(val(o, q), 1)}</b></div>`;
    const evo = x.curva && x.curva.length > 2 ? `<div class="term-sub">${tx("Simulação: evolução com e sem proteção", "Backtest: growth, hedged and unhedged")}</div>${curva(x.curva, [{ k: "h", cor: "var(--t-amber)", nome: tx("com proteção", "hedged") }, { k: "u", cor: "#8b94a3", nome: tx("sem proteção", "unhedged") }])}` : "";
    const lado = host.closest(".max") && host.clientWidth >= 1100 ? `<div class="hg-b"><div class="term-sub">${tx("O que a proteção muda", "What the hedge changes")}</div><div class="st-leg"><span><i style="background:#6b7280"></i>${tx("sem proteção", "unhedged")}</span><span><i style="background:var(--t-amber)"></i>${tx("com proteção", "hedged")}</span></div>
      ${par.map(([l, q]) => `<div class="hg-g"><span>${l}</span><div>${bar(x.unhedged, q, "")}${bar(x.hedged, q, "c")}</div></div>`).join("")}</div>` : "";
    host.innerHTML = `${mkChips("HDG", ["US", "BR"], k)}<div class="term-scroll">${lado ? '<div class="fs-2"><div>' : ""}<div class="term-sub">${tx("Sinal de Hedge", "Hedge signal")} · ${k} <small class="term-dim">${dLoc(x.period.start)} → ${dLoc(x.period.end)}</small></div>
      <p class="term-hint">${tx(`${x.corr_to_equity < -0.3 ? "Um ativo que tende a andar ao contrário das ações" : "Um ativo pouco ligado às ações"} (correlação ${nf(x.corr_to_equity, 2)}) com ${x.base_weight}% da carteira em dias normais e ${x.stress_weight}% em estresse: quando o índice fecha abaixo da média de 100 pregões.`,
        `${x.corr_to_equity < -0.3 ? "An asset that tends to move against stocks" : "An asset with little link to stocks"} (correlation ${nf(x.corr_to_equity, 2)}) at ${x.base_weight}% of the portfolio on normal days and ${x.stress_weight}% in stress: when the index closes below its 100-session average.`)}</p>
      ${R ? `<p class="reg-regra">${tx("Regime agora", "Regime now")}: <b class="${R.stress ? "dn" : "up"}">${R.stress ? tx("estresse", "stress") : tx("calmo", "calm")}</b> ${tx("desde", "since")} ${dLoc(R.desde)} · <a class="term-tk" data-go="REG">REG</a></p>` : ""}
      <table class="term-table"><thead><tr><th></th><th class="num">${tx("Sem proteção", "Unhedged")}</th><th class="num">${tx("Com proteção", "Hedged")}</th></tr></thead><tbody>
      ${r(tx("Ret. a.a.", "CAGR"), pct(x.unhedged.cagr), pct(x.hedged.cagr))}${r("Sharpe", nf(x.unhedged.sharpe), nf(x.hedged.sharpe))}
      ${r(tx("Volatilidade", "Volatility"), nf(x.unhedged.ann_vol, 1) + "%", nf(x.hedged.ann_vol, 1) + "%")}${r(tx("Queda máx.", "Max DD"), "-" + nf(x.unhedged.max_dd, 1) + "%", "-" + nf(x.hedged.max_dd, 1) + "%")}
      ${x.period.years >= 3 ? r(tx("Pior ano", "Worst year"), pct(x.unhedged.worst_year, 1), pct(x.hedged.worst_year, 1)) : ""}</tbody></table>
      ${x.period.years < 3 ? `<p class="term-hint">${tx(`Histórico curto (${nf(x.period.years, 1)} ano): leia como indicação, não como prova.`, `Short history (${nf(x.period.years, 1)} year): read it as an indication, not proof.`)}</p>` : ""}${lado || evo}${stFoot()}${lado ? `</div><div class="hg-b">${evo}</div></div>` : ""}</div>`;
  }
  async function iaFn(host, a) {
    const { i } = await stLoad(), k = mk(a) === "BR" ? "BR" : "US", L = i && i.livros && i.livros[k];
    if (!L) { host.innerHTML = `${mkChips("IA", ["US", "BR"], k)}<div class="term-empty">${tx("Sem dados da carteira de IA.", "No AI portfolio data.")}</div>`; return; }
    const M = L.metricas || {}, c = (L.curva || []).map(p => ({ d: p.d, nav: p.nav / (L.capital || 1) * 100, bench: p.bench, cdi: p.cdi }));
    host.innerHTML = `${mkChips("IA", ["US", "BR"], k)}<div class="term-scroll"><div class="term-sub">${esc(PT() ? L.nome : IA_EN[k][0])} <small class="term-dim">${tx("desde", "since")} ${dLoc(L.inicio)} · ${M.pregoes} ${tx("pregões", "sessions")}</small></div>
      <div class="st-kpis">${kpi(tx("Resultado", "Return"), pct(M.retorno_pct), cls(M.retorno_pct))}${kpi(esc(L.bench_nome), pct(M.bench_pct), cls(M.bench_pct))}${M.cdi_pct != null ? kpi("CDI", pct(M.cdi_pct)) : ""}${kpi(tx("Queda máx.", "Max DD"), nf(M.max_dd_pct, 1) + "%", "dn")}${kpi(tx("Caixa", "Cash"), nf(M.caixa_pct, 1) + "%")}${kpi(tx("Posições", "Positions"), M.n_posicoes)}</div>
      ${curva(c, [{ k: "nav", cor: "var(--t-amber)", nome: tx("Carteira de IA", "AI portfolio") }, { k: "bench", cor: "var(--t-dim)", nome: L.bench_nome }].concat(L.moeda === "BRL" ? [{ k: "cdi", cor: "var(--t-blue)", nome: "CDI" }] : []), 100)}
      <p class="term-hint">${esc(PT() ? L.regras : IA_EN[k][1])} ${tx(`Alfa só é medido depois de ${M.min_pregoes_alfa} pregões.`, `Alpha is measured only after ${M.min_pregoes_alfa} sessions.`)} <a href="carteira-ia.html">${tx("Posições, teses e relatos", "Positions, theses and reports")} →</a></p></div>`;
  }

  // ---------------- REGIME DE CRÉDITO (CRED): réplica do Kroniq Regime Radar (data/credito.json) ----------------
  const CR_COR = ["var(--t-ok)", "var(--t-blue)", "var(--t-dim)", "var(--t-amber)", "var(--t-al)"];
  const CR_TXT = {
    "Baixa vol": ["Calma: volatilidade e spread baixos. Foi o regime com menos quedas fortes no mês seguinte.", "Calm: low volatility and tight spreads. The regime with the fewest sharp drops the next month."],
    "Alta": ["Mercado subindo com risco normal.", "Rising market with normal risk."],
    "Neutro": ["Transição: nada fora do normal, sem tendência clara de risco.", "Transition: nothing unusual, no clear risk trend."],
    "Macro": ["Estresse prolongado: volatilidade acima do normal por semanas ou meses, como em 2022.", "Prolonged stress: above-normal volatility for weeks or months, as in 2022."],
    "Crise": ["Pânico agudo: VIX muito alto, ações e Treasuries caindo juntos. A volatilidade do mês seguinte costuma ser 3 vezes a da calma.", "Acute panic: very high VIX, stocks and Treasuries falling together. Next-month volatility tends to be 3x that of calm."],
  };
  let CRD = null;
  async function credFn(host, a) {
    if (!CRD) { try { const r = await fetch(`data/credito.json?t=${Math.floor(Date.now() / 3600000)}`); if (r.ok) CRD = await r.json(); } catch (e) { /* sem rede */ } }
    const D = CRD; if (!D || !D.atual) { host.innerHTML = `<div class="term-empty">${tx("Sem dados do regime de crédito agora.", "No credit regime data right now.")}</div>`; return; }
    const A = D.atual, N = D.nomes, en = PT() ? N : D.en, ix = n => N.indexOf(n), nm = n => en[ix(n)] || n;
    const jan = /TUDO|ALL/.test((a || "").toUpperCase()) ? "TUDO" : /1A|1Y/.test((a || "").toUpperCase()) ? "1A" : "3A";
    // faixa de regimes + SPY
    const H = D.historico, n0 = H.d.length, dias = jan === "TUDO" ? n0 : jan === "1A" ? 252 : 756, i0 = Math.max(0, n0 - dias);
    const d = H.d.slice(i0), rr = H.r.slice(i0), sp = H.spy.slice(i0), W = 600, Hh = 120, n = d.length;
    const lo = Math.min(...sp.filter(v => v != null)), hi = Math.max(...sp.filter(v => v != null));
    let rect = "", j = 0;
    while (j < n) { let k = j; while (k + 1 < n && rr[k + 1] === rr[j]) k++; rect += `<rect x="${(j / n * W).toFixed(2)}" y="0" width="${((k - j + 1) / n * W).toFixed(2)}" height="${Hh}" fill="${CR_COR[+rr[j]]}" opacity=".32"><title>${esc(d[j])} → ${esc(d[k])}: ${esc(en[+rr[j]])}</title></rect>`; j = k + 1; }
    const path = sp.map((v, q) => v == null ? "" : `${q ? "L" : "M"}${(q / (n - 1) * W).toFixed(1)},${(Hh - 4 - (v - lo) / ((hi - lo) || 1) * (Hh - 10)).toFixed(1)}`).join("");
    const eixoSpy = (() => { const st = passo((hi - lo) || 1, 4), o = []; for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) o.push(`<span class="y" style="top:${((Hh - 4 - (v - lo) / ((hi - lo) || 1) * (Hh - 10)) / Hh * 100).toFixed(2)}%">${nf(v, 0)}</span>`); return o.join("") + datasEixo(d).map(([i, t]) => `<span class="x" style="left:${(i / (n - 1) * 100).toFixed(2)}%">${t}</span>`).join(""); })();
    const faixa = `<div class="st-cv cr-cv"><svg class="cr-band" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" role="img" aria-label="${tx("Regime de crédito por dia com o SPY", "Credit regime by day with SPY")}">${rect}<path d="${path}" fill="none" stroke="var(--t-ink)" stroke-width="1.3" vector-effect="non-scaling-stroke"/></svg>${eixoSpy}</div>
      <div class="st-leg">${N.map((x, q) => `<span><i style="background:${CR_COR[q]}"></i>${esc(en[q])}</span>`).join("")}<span><i style="background:var(--t-ink)"></i>SPY</span><span class="term-dim">${dLoc(d[0])} → ${dLoc(d[n - 1])}</span></div>`;
    const pr = N.map((x, q) => `<div class="cr-p"><span>${esc(en[q])}</span><i><b style="width:${Math.max(0.5, (A.probs[x] || 0) * 100)}%;background:${CR_COR[q]}"></b></i><em>${nf((A.probs[x] || 0) * 100, 0)}%</em></div>`).join("");
    const dep = (D.depois || []).map(x => `<tr><td><i class="cr-dot" style="background:${CR_COR[ix(x.regime)]}"></i>${esc(nm(x.regime))}</td><td class="num">${nf(x.vol, 1)}%</td><td class="num">${nf(x.p_queda10, 1)}%</td><td class="num">${nf(x.queda, 1)}%</td><td class="num ${cls(x.ret)}">${pct(x.ret, 1)}</td><td class="num term-dim">${nf(x.dias, 0)}</td></tr>`).join("");
    const ev = (D.eventos || []).map(e => `<tr><td>${esc(e.nome)}</td><td>${esc(nm(e.esperado))}</td><td>${esc(nm(e.dominante))}</td><td class="num ${e.dominante === e.esperado ? "up" : "dn"}">${e.pct_esperado}%</td></tr>`).join("");
    const T = D.teste || {}, R = T.regra || {}, S = T.spy || {};
    const cv = T.curva ? curva(T.curva.d.map((x, q) => ({ d: x, a: T.curva.regra[q], b: T.curva.spy[q] })), [{ k: "a", cor: "var(--t-amber)", nome: tx("Regra do paper", "Paper's rule") }, { k: "b", cor: "var(--t-dim)", nome: "SPY" }]) : "";
    const M = D.transicao, mat = M ? `<table class="term-table cr-mat"><thead><tr><th>${tx("de \\ para", "from \\ to")}</th>${M.ordem.map(x => `<th class="num">${esc(nm(x))}</th>`).join("")}</tr></thead><tbody>${M.m.map((row, q) => `<tr><td>${esc(nm(M.ordem[q]))}</td>${row.map((v, k) => `<td class="num ${q === k ? "up" : v > 0 ? "" : "term-dim"}">${nf(v * 100, 1)}%</td>`).join("")}</tr>`).join("")}</tbody></table>` : "";
    const q = ix(A.regime);
    host.innerHTML = `<div class="term-scroll">
      <div class="cr-top"><div class="cr-reg" style="border-color:${CR_COR[q]}"><small>${tx("Regime de crédito hoje", "Credit regime today")} · ${dLoc(A.data)}</small><b style="color:${CR_COR[q]}">${esc(nm(A.regime))}</b>
        <span>${tx(`desde ${dLoc(A.desde)} · ${A.pregoes} pregões`, `since ${dLoc(A.desde)} · ${A.pregoes} sessions`)}</span><p>${esc(tx(...(CR_TXT[A.regime] || ["", ""])))}</p></div>
        <div class="cr-probs"><small class="term-dim">${tx("Probabilidade de cada regime (só com dados até hoje)", "Probability of each regime (using data up to today only)")}</small>${pr}</div></div>
      <div class="st-kpis">${kpi(tx("Spread Baa", "Baa spread"), nf(A.spread, 2) + " p.p.")}${kpi(tx("Spread em 30 dias", "Spread, 30 days"), (A.spread_30d > 0 ? "+" : "") + nf(A.spread_30d, 2), A.spread_30d > 0.1 ? "dn" : A.spread_30d < -0.1 ? "up" : "")}${kpi(tx("Spread vs histórico", "Spread vs history"), tx(`maior que ${nf(A.spread_pct_hist, 0)}%`, `above ${nf(A.spread_pct_hist, 0)}%`))}${kpi("VIX", nf(A.vix, 1))}${kpi(tx("Vol 20d SPY", "SPY 20d vol"), nf(A.vol20, 1) + "%")}${kpi(tx("Corr. SPY × TLT", "SPY × TLT corr."), nf(A.corr_spy_tlt, 2))}</div>
      <div class="term-tools">${[["1A", tx("1 ano", "1 year")], ["3A", tx("3 anos", "3 years")], ["TUDO", tx("Desde 2013", "Since 2013")]].map(([k, l]) => `<button class="term-chip ${k === jan ? "on" : ""}" data-go="CRED ${k}">${l}</button>`).join("")}</div>
      ${faixa}
      <div class="term-sub">${tx("O que veio no mês seguinte, em cada regime (fora da amostra, 2013 até hoje)", "What came the following month, in each regime (out of sample, 2013 to date)")}</div>
      <table class="term-table"><thead><tr><th>${tx("Regime", "Regime")}</th><th class="num">${tx("Vol. seguinte", "Next vol")}</th><th class="num">${tx("Chance de queda >10%", "Chance of >10% drop")}</th><th class="num">${tx("Pior queda média", "Avg worst drop")}</th><th class="num">${tx("Retorno médio", "Avg return")}</th><th class="num">${tx("Dias", "Days")}</th></tr></thead><tbody>${dep}</tbody></table>
      <p class="term-hint">${tx("O regime separa bem o RISCO: a volatilidade do mês seguinte sobe de um regime para o outro. Não prevê a DIREÇÃO: depois de Crise, o mês seguinte costuma ser de repique. Use para dimensionar risco, não como sinal de compra ou venda.",
        "The regime separates RISK well: next-month volatility rises from one regime to the next. It does not predict DIRECTION: after Crisis, the next month is often a rebound. Use it to size risk, not as a buy or sell signal.")}</p>
      <div class="term-sub">${tx("Eventos conhecidos (todos fora da amostra)", "Known events (all out of sample)")}</div>
      <table class="term-table"><thead><tr><th>${tx("Evento", "Event")}</th><th>${tx("Esperado", "Expected")}</th><th>${tx("Dominante", "Dominant")}</th><th class="num">${tx("% no esperado", "% in expected")}</th></tr></thead><tbody>${ev}</tbody></table>
      <div class="term-sub">${tx("Teste da regra do paper", "Test of the paper's rule")} <small class="term-dim">${T.periodo ? dLoc(T.periodo[0]) + " → " + dLoc(T.periodo[1]) : ""}</small></div>
      <p class="term-hint">${tx("A regra do paper: 100% em SPY em Baixa vol e Alta, 70% em Neutro, 30% em Macro, 0% em Crise; o resto em título do Tesouro de 3 meses; custo de 2 pontos-base; posição no fechamento do dia seguinte ao sinal.",
        "The paper's rule: 100% SPY in Low vol and Bull, 70% in Neutral, 30% in Macro, 0% in Crisis; the rest in 3-month T-bills; 2 bp cost; position at the close of the day after the signal.")}</p>
      <table class="term-table"><thead><tr><th></th><th class="num">${tx("Ret. a.a.", "CAGR")}</th><th class="num">Sharpe</th><th class="num">Vol</th><th class="num">${tx("Queda máx.", "Max DD")}</th></tr></thead><tbody>
        <tr><td>${tx("Regra do paper", "Paper's rule")} <small class="term-dim">${tx(`exposição média ${nf(T.exposicao_media, 0)}%`, `avg exposure ${nf(T.exposicao_media, 0)}%`)}</small></td><td class="num">${pct(R.cagr)}</td><td class="num">${nf(R.sharpe)}</td><td class="num">${nf(R.vol, 1)}%</td><td class="num">${nf(R.maxdd, 1)}%</td></tr>
        <tr><td>SPY</td><td class="num">${pct(S.cagr)}</td><td class="num">${nf(S.sharpe)}</td><td class="num">${nf(S.vol, 1)}%</td><td class="num">${nf(S.maxdd, 1)}%</td></tr></tbody></table>
      ${cv}
      <p class="term-hint">${tx("A regra corta a queda máxima pela metade, mas rende menos e tem Sharpe menor que ficar no SPY: sai na Crise e perde o repique. O paper relata Sharpe maior que o do SPY; aqui, com teste mais longo e sem os dados de high yield, isso não se repetiu.",
        "The rule halves the max drawdown but earns less and has a lower Sharpe than holding SPY: it exits in Crisis and misses the rebound. The paper reports a Sharpe above SPY's; here, with a longer test and without high-yield data, that did not repeat.")}</p>
      <div class="term-sub">${tx("Persistência: chance de ir de um regime para outro no dia seguinte", "Persistence: chance of moving from one regime to another the next day")} <small class="term-dim">${tx("modelo treinado até", "model trained to")} ${M ? dLoc(M.treino_ate) : ""}</small></div>${mat}
      <div class="term-sub">${tx("Como funciona", "How it works")}</div>
      <ul class="term-list"><li>${tx("Hipótese: o mercado de crédito é dominado por institucionais de longo prazo que analisam fundamento; quando eles reduzem risco, o spread abre antes de a bolsa reagir. Junto com volatilidade, VIX e a fuga para Treasuries e ouro, o spread separa calma, estresse prolongado e pânico.",
        "Hypothesis: the credit market is dominated by long-horizon institutions that analyze fundamentals; when they cut risk, spreads widen before stocks react. Together with volatility, VIX and the flight to Treasuries and gold, the spread separates calm, prolonged stress and panic.")}</li>
        <li>${tx("Modelo: Markov oculto gaussiano de 5 estados com 9 variáveis (retorno e vol de 20 dias do SPY, VIX e sua variação de 5 dias, retornos de TLT e GLD, correlação SPY × TLT de 20 dias, nível e variação do spread de crédito). Rótulos por regra econômica fixa: Crise = maior VIX; Macro = menor retorno; Baixa vol = menor VIX; Alta = maior retorno; Neutro = o resto.",
        "Model: 5-state Gaussian hidden Markov with 9 variables (SPY return and 20-day vol, VIX and its 5-day change, TLT and GLD returns, 20-day SPY × TLT correlation, credit spread level and change). Labels by fixed economic rule: Crisis = highest VIX; Macro = lowest return; Low vol = lowest VIX; Bull = highest return; Neutral = the rest.")}</li>
        <li>${tx(`Sem olhar o futuro: primeiro treino até 2012 (inclui 2008), retreino a cada ${D.modelo.retreino_pregoes} pregões (${D.modelo.retreinos} modelos); a probabilidade do dia usa só dados até aquele dia; troca de regime só com confiança ≥ ${nf(D.modelo.gate.conf * 100, 0)}% por ${D.modelo.gate.dias} dias seguidos.`,
        `No look-ahead: first training through 2012 (includes 2008), retrained every ${D.modelo.retreino_pregoes} sessions (${D.modelo.retreinos} models); each day's probability uses data up to that day only; a regime switch needs ≥ ${nf(D.modelo.gate.conf * 100, 0)}% confidence for ${D.modelo.gate.dias} days in a row.`)}</li>
        <li>${tx("Diferença do paper: ele usa o spread de high yield da ICE, mas o FRED só libera 3 anos desse histórico. Usamos o spread Baa da Moody's sobre o Tesouro de 10 anos, com 2 dias úteis de atraso de publicação. É grau de investimento: reage menos e mais tarde. Por isso o aviso antecipado de 141 dias antes da COVID, relatado no paper, não aparece aqui (o modelo entrou em Macro em 26/02/2020, depois do topo).",
        "Difference from the paper: it uses the ICE high-yield spread, but FRED releases only 3 years of that history. We use Moody's Baa spread over the 10-year Treasury, with a 2-business-day publication lag. It is investment grade: it reacts less and later. That is why the paper's 141-day early warning before COVID does not appear here (the model entered Macro on 2020-02-26, after the peak).")}</li>
        <li>${tx("Limite: com poucos dias de Crise no treino, os parâmetros desse estado são instáveis; rodadas com dados quase iguais podem classificar um mesmo episódio como Crise ou como Macro.", "Limit: with few Crisis days in training, that state's parameters are unstable; runs on nearly identical data can label the same episode Crisis or Macro.")}</li></ul>
      <p class="term-foot">${tx("Fonte: Polavarapu, S. (2026), \"Cross-Asset Market Regime Detection Using Hidden Markov Models\", Kroniq Research, v0.7. Réplica independente da Seven7, sem ligação com a Kroniq. Dados: Yahoo (SPY, TLT, GLD, VIX) e FRED (BAA10Y, DGS3MO). Não é recomendação de investimento.",
        "Source: Polavarapu, S. (2026), \"Cross-Asset Market Regime Detection Using Hidden Markov Models\", Kroniq Research, v0.7. Independent Seven7 replication, not affiliated with Kroniq. Data: Yahoo (SPY, TLT, GLD, VIX) and FRED (BAA10Y, DGS3MO). Not investment advice.")} <a class="term-tk" data-go="REG">REG</a> · <a class="term-tk" data-go="RGD">RGD</a></p></div>`;
  }

  // ---------------- SUPERFÍCIE DE VOLATILIDADE (VSUR): EUA = foto da IBKR (atrasada) · BR = fechamento da B3 ----------------
  let VSD = null, VSD_T = 0;
  const VSV = { az: -0.62, el: 0.42 };               // ângulo escolhido pelo usuário: sobrevive à atualização do painel
  // escala "magma" (a do matplotlib no vídeo), começando acima do preto para aparecer no fundo escuro; a mesma no 3D e na grade
  const MAGMA = [[.0, [62, 18, 112]], [.25, [116, 32, 129]], [.5, [187, 58, 118]], [.75, [251, 136, 97]], [1, [252, 253, 191]]];
  function magma(t) {
    t = Math.max(0, Math.min(1, t)); let k = 0; while (k < MAGMA.length - 2 && t > MAGMA[k + 1][0]) k++;
    const [t0, a] = MAGMA[k], [t1, b] = MAGMA[k + 1], u = (t - t0) / (t1 - t0);
    return a.map((x, i) => Math.round(x + (b[i] - x) * u));
  }
  const vsRgb = (v, lo, hi) => `rgb(${magma((v - lo) / ((hi - lo) || 1)).join(",")})`;
  const vsDm = s => { const d = String(s).replace(/-/g, ""); return PT() ? `${d.slice(6, 8)}/${d.slice(4, 6)}` : `${d.slice(4, 6)}/${d.slice(6, 8)}`; };
  const vsHoje = br => new Date().toLocaleDateString("en-CA", { timeZone: br ? "America/Sao_Paulo" : "America/New_York" });
  const vsDias = (exp, hoje) => Math.round((Date.UTC(+exp.slice(0, 4), +exp.slice(4, 6) - 1, +exp.slice(6, 8)) - Date.parse(hoje + "T00:00:00Z")) / 864e5);
  // marcas redondas entre a e b (cerca de n)
  function vsTick(a, b, n) {
    const st = (b - a) / n; if (!(st > 0)) return [a];
    const m = Math.pow(10, Math.floor(Math.log10(st))), s = [1, 2, 2.5, 5, 10].map(q => q * m).find(q => q >= st * 0.999) || st, out = [];
    for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + 1e-9; v += s) out.push(v);
    return out;
  }
  const vsDec = t => (t.length > 1 && Math.abs(t[1] - t[0] - Math.round(t[1] - t[0])) > 1e-6 ? 1 : 0);
  // superfície 3D em canvas: x = strike, y = vencimento (espaçado pela raiz do prazo), z = vol implícita; arraste para girar
  function vsSurface(cv, X, G, tip, sel) {
    const E = X.exps, nx = G.length, ny = E.length, all = E.flatMap(e => e.grade.filter(v => v != null));
    const zlo = Math.min(...all), zhi = Math.max(...all), zr = (zhi - zlo) || 1;
    const rd = E.map(e => Math.sqrt(Math.max(e.dias, 0) + 0.5)), r0 = rd[0], r1 = rd[ny - 1];
    const gx = i => i / (nx - 1) * 2 - 1, gy = j => (ny < 2 ? 0 : (rd[j] - r0) / ((r1 - r0) || 1) * 2 - 1), gz = v => (v - zlo) / zr;
    const kx = k => (k / X.spot - G[0]) / (G[nx - 1] - G[0]) * 2 - 1;
    const SUB = 4;                                      // cada célula vira 4×4: a cor segue o valor, não a média da célula
    let pts = [];
    function draw() {
      const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
      cv.width = W * dpr; cv.height = H * dpr; const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      const ca = Math.cos(VSV.az), sa = Math.sin(VSV.az), ce = Math.cos(VSV.el), se = Math.sin(VSV.el), ZH = 1.7, peq = W < 420, fs = peq ? 10 : 12;
      const P0 = (x, y, z) => { const xr = x * ca - y * sa, yr = x * sa + y * ca; return [xr, -z * ce * ZH - yr * se, yr * ce - z * se]; };
      const cs = []; [-1, 1].forEach(x => [-1, 1].forEach(y => [0, 1].forEach(z => cs.push(P0(x, y, z)))));
      const bx0 = Math.min(...cs.map(p => p[0])), bx1 = Math.max(...cs.map(p => p[0])), by0 = Math.min(...cs.map(p => p[1])), by1 = Math.max(...cs.map(p => p[1]));
      const barra = peq ? 40 : 58, ml = peq ? 40 : 58, mr = barra + (peq ? 50 : 56), mt = 14, mb = peq ? 34 : 42;
      const sx = (W - ml - mr) / (bx1 - bx0), sy = Math.min((H - mt - mb) / (by1 - by0), sx * 1.25), sX = Math.min(sx, sy * 1.45);   // ocupa a largura sem deformar demais
      const cx = ml + ((W - ml - mr) - (bx1 - bx0) * sX) / 2 - bx0 * sX, cy = mt + ((H - mt - mb) - (by1 - by0) * sy) / 2 - by0 * sy;
      const P = (x, y, z) => { const q = P0(x, y, z); return [cx + q[0] * sX, cy + q[1] * sy, q[2]]; };
      const ln = (a, b) => { c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); };
      const backX = P(1, 0, 0)[2] > P(-1, 0, 0)[2] ? 1 : -1, backY = P(0, 1, 0)[2] > P(0, -1, 0)[2] ? 1 : -1, frontX = -backX, frontY = -backY;
      const zt = vsTick(zlo, zhi, 5), xt = vsTick(G[0] * X.spot, G[nx - 1] * X.spot, peq ? 4 : 6), xd = vsDec(xt), zd = vsDec(zt.map(v => v * 100));
      // chão e paredes do fundo
      c.lineWidth = 1; c.strokeStyle = "rgba(255,255,255,.16)"; c.fillStyle = "rgba(255,255,255,.028)";
      const quad = q => { c.beginPath(); q.forEach((p, k) => k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); c.stroke(); };
      quad([P(-1, -1, 0), P(1, -1, 0), P(1, 1, 0), P(-1, 1, 0)]);
      quad([P(backX, -1, 0), P(backX, 1, 0), P(backX, 1, 1), P(backX, -1, 1)]);
      quad([P(-1, backY, 0), P(1, backY, 0), P(1, backY, 1), P(-1, backY, 1)]);
      c.strokeStyle = "rgba(255,255,255,.08)"; c.beginPath();
      zt.forEach(v => { const z = gz(v); ln(P(backX, -1, z), P(backX, 1, z)); ln(P(-1, backY, z), P(1, backY, z)); });
      xt.forEach(k => { ln(P(kx(k), -1, 0), P(kx(k), 1, 0)); ln(P(kx(k), backY, 0), P(kx(k), backY, 1)); });
      E.forEach((e, j) => { ln(P(-1, gy(j), 0), P(1, gy(j), 0)); ln(P(backX, gy(j), 0), P(backX, gy(j), 1)); });
      c.stroke();
      // faces, do fundo para a frente; as linhas da malha e do vencimento escolhido entram na mesma fila (somem atrás da superfície)
      const fila = [];
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const v = [E[j].grade[i], E[j].grade[i + 1], E[j + 1].grade[i + 1], E[j + 1].grade[i]]; if (v.some(x => x == null)) continue;
        const val = (u, w) => (v[0] * (1 - u) + v[1] * u) * (1 - w) + (v[3] * (1 - u) + v[2] * u) * w;
        const pt = (u, w) => P(gx(i + u), gy(j) + (gy(j + 1) - gy(j)) * w, gz(val(u, w)));
        for (let a = 0; a < SUB; a++) for (let b = 0; b < SUB; b++) {
          const u0 = a / SUB, u1 = (a + 1) / SUB, w0 = b / SUB, w1 = (b + 1) / SUB, q = [pt(u0, w0), pt(u1, w0), pt(u1, w1), pt(u0, w1)], bd = [];
          if (!a) bd.push([q[0], q[3]]); if (!b) bd.push([q[0], q[1]]); if (a === SUB - 1 && i === nx - 2) bd.push([q[1], q[2]]); if (b === SUB - 1 && j === ny - 2) bd.push([q[3], q[2]]);
          fila.push({ q, bd, d: (q[0][2] + q[1][2] + q[2][2] + q[3][2]) / 4, cor: vsRgb(val((u0 + u1) / 2, (w0 + w1) / 2), zlo, zhi) });
        }
      }
      const s = sel(), g = (E[s] || E[0]).grade;
      for (let i = 0; i < nx - 1; i++) if (g[i] != null && g[i + 1] != null) {
        const a = P(gx(i), gy(s), gz(g[i])), b = P(gx(i + 1), gy(s), gz(g[i + 1])); fila.push({ l: [a, b], d: (a[2] + b[2]) / 2 - 0.16 });
      }
      fila.sort((a, b) => b.d - a.d).forEach(f => {
        if (f.l) { c.beginPath(); ln(f.l[0], f.l[1]); c.lineCap = "round"; c.strokeStyle = "#38d6ee"; c.lineWidth = 2.6; c.stroke(); return; }
        c.beginPath(); f.q.forEach((p, k) => k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fillStyle = c.strokeStyle = f.cor; c.lineWidth = .8; c.fill(); c.stroke();
        if (f.bd.length) { c.beginPath(); f.bd.forEach(([a, b]) => ln(a, b)); c.strokeStyle = "rgba(8,6,14,.5)"; c.lineWidth = .7; c.stroke(); }
      });
      c.globalAlpha = .3; c.strokeStyle = "#38d6ee"; c.lineWidth = 1.4; c.beginPath(); fila.forEach(f => { if (f.l) ln(f.l[0], f.l[1]); }); c.stroke(); c.globalAlpha = 1;   // trecho atrás da superfície: apagado
      // rótulos e títulos dos eixos
      const fonte = `${fs}px ui-monospace,Menlo,Consolas,monospace`, ink = "rgba(236,240,244,.86)", dim = "rgba(236,240,244,.6)"; c.font = fonte; c.fillStyle = ink; c.textBaseline = "middle";
      const cen = P(0, 0, 0), fora = (p, d) => { const dx = p[0] - cen[0], dy = p[1] - cen[1], m = Math.hypot(dx, dy) || 1; return [p[0] + dx / m * d, p[1] + dy / m * d]; };
      const eixo = (p, txt) => { const q = fora(p, fs * 1.1); c.textAlign = q[0] < p[0] - 3 ? "right" : q[0] > p[0] + 3 ? "left" : "center"; c.fillText(txt, q[0], q[1] + 3); };
      xt.forEach(k => { const p = P(kx(k), frontY, 0); c.textAlign = "center"; c.fillText(nf(k, xd), p[0], p[1] + fs * 1.15); });
      let ult = null; E.forEach((e, j) => { const p = P(frontX, gy(j), 0); if (ult && Math.hypot(p[0] - ult[0], p[1] - ult[1]) < fs * 1.25 && j !== s) return; ult = p; c.fillStyle = j === s ? "#38d6ee" : ink; eixo(p, vsDm(e.exp)); }); c.fillStyle = ink;
      const ze = [[backX, frontY], [frontX, backY]].map(([x, y]) => [x, y, P(x, y, 0)[0]]).sort((a, b) => a[2] - b[2])[0];
      c.textAlign = "right"; zt.forEach(v => { const p = P(ze[0], ze[1], gz(v)); c.fillText(nf(v * 100, zd) + "%", p[0] - 7, p[1]); });
      c.fillStyle = dim; const tx1 = P(0, frontY, 0), ty1 = fora(P(frontX, 0, 0), 48); c.textAlign = "center"; c.fillText("Strike", tx1[0] - (peq ? 26 : 0), Math.min(H - 8, tx1[1] + fs * 2.6));
      if (!peq) {
        c.textAlign = ty1[0] > cen[0] ? "left" : "right"; c.fillText(tx("Vencimento", "Expiry"), ty1[0], Math.min(H - 8, ty1[1] + 16));
      }
      // barra de cores
      const bx = W - (peq ? 38 : 50), bh = Math.min(H * .56, 230), by = (H - bh) / 2, gr = c.createLinearGradient(0, by + bh, 0, by);
      for (let t = 0; t <= 8; t++) gr.addColorStop(t / 8, `rgb(${magma(t / 8).join(",")})`);
      c.fillStyle = gr; c.fillRect(bx, by, 9, bh); c.fillStyle = ink; c.textAlign = "left";
      [zlo, (zlo + zhi) / 2, zhi].forEach((v, k) => c.fillText(nf(v * 100, 0) + "%", bx + 13, by + bh - k / 2 * bh)); c.fillStyle = dim; c.textAlign = "right"; c.fillText(tx("vol implícita", "implied vol"), W - 4, by - fs * 1.3);
      pts = []; E.forEach((e, j) => e.grade.forEach((v, i) => { if (v != null) { const p = P(gx(i), gy(j), gz(v)); pts.push({ x: p[0], y: p[1], e, i, v }); } }));
    }
    let drag = null;
    const le = e => {
      const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      let b = null, bd = 324; pts.forEach(p => { const d = (p.x - mx) ** 2 + (p.y - my) ** 2; if (d < bd) { bd = d; b = p; } });
      if (!b) { tip.hidden = true; return; }
      tip.innerHTML = `${vsDm(b.e.exp)} · strike ${nf(G[b.i] * X.spot, 2)} (${nf(G[b.i] * 100, 1)}%)<br><b>${nf(b.v * 100, 1)}%</b> ${tx("vol implícita", "implied vol")}`;
      tip.hidden = false; tip.style.left = Math.max(4, Math.min(b.x + 12, cv.clientWidth - tip.offsetWidth - 4)) + "px"; tip.style.top = Math.max(2, b.y - 44) + "px";
    };
    cv.onpointerdown = e => { drag = [e.clientX, e.clientY, VSV.az, VSV.el]; cv.setPointerCapture(e.pointerId); if (e.pointerType !== "mouse") le(e); };
    cv.onpointerup = cv.onpointercancel = () => { drag = null; };
    cv.onpointermove = e => {
      if (!drag) return le(e);
      if (Math.abs(e.clientX - drag[0]) + Math.abs(e.clientY - drag[1]) < 4) return;
      VSV.az = drag[2] + (e.clientX - drag[0]) * 0.01; VSV.el = Math.max(0.12, Math.min(1.35, drag[3] + (e.clientY - drag[1]) * 0.008)); tip.hidden = true; draw();
    };
    cv.onpointerleave = () => { tip.hidden = true; };
    draw(); if (window.ResizeObserver) new ResizeObserver(draw).observe(cv);
    return draw;
  }
  // sorriso: strikes reais da foto; o vencimento escolhido em destaque e os outros ao fundo. Desenhado no tamanho real (letra fixa)
  function vsSlice(X, k, W, H) {
    const e = X.exps[k], spot = X.spot, ord = x => (x.pontos || []).slice().sort((a, b) => a[0] - b[0]), pt = ord(e);
    if (pt.length < 2) return `<div class="term-empty">${tx("Poucos pontos neste vencimento.", "Too few points for this expiry.")}</div>`;
    const L = 46, R = 12, T = 22, B = 36, todos = X.exps.map(ord), ks = pt.map(p => p[0]), k0 = Math.min(...ks, spot), k1 = Math.max(...ks, spot);
    const vs = todos.flat().filter(p => p[0] >= k0 && p[0] <= k1).map(p => p[1]), v0 = Math.min(...vs), v1 = Math.max(...vs), pad = (v1 - v0) * 0.08 || 0.01;
    const x = q => L + (q - k0) / ((k1 - k0) || 1) * (W - L - R), y = v => T + (1 - (v - (v0 - pad)) / ((v1 - v0 + 2 * pad) || 1)) * (H - T - B);
    const yt = vsTick(v0 - pad, v1 + pad, 5), xt = vsTick(k0, k1, Math.max(3, Math.round(W / 90))), yd = vsDec(yt.map(v => v * 100)), xd = vsDec(xt);
    const grid = yt.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="vs-gl"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${nf(v * 100, yd)}%</text>`).join("")
      + xt.map(q => `<line x1="${x(q)}" x2="${x(q)}" y1="${T}" y2="${H - B}" class="vs-gl"/><text x="${x(q)}" y="${H - B + 15}" text-anchor="middle">${nf(q, xd)}</text>`).join("");
    const path = p => p.map((a, i) => `${i ? "L" : "M"}${x(a[0]).toFixed(1)},${y(a[1]).toFixed(1)}`).join("");
    const outros = todos.map((p, j) => j === k ? "" : `<path d="${path(p.filter(a => a[0] >= k0 && a[0] <= k1))}" class="vs-ln2"><title>${vsDm(X.exps[j].exp)}</title></path>`).join("");
    const dots = pt.map(p => `<circle cx="${x(p[0]).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="3.4" class="${p[2] === "P" ? "vs-put" : "vs-call"}"><title>${p[2] === "P" ? "Put" : "Call"} ${nf(p[0], 2)}: ${nf(p[1] * 100, 1)}%</title></circle>`).join("");
    const dir = x(spot) > W - 110;
    return `<svg class="vs-slice" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${tx("Vol implícita por strike", "Implied vol by strike")}">
      <rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" class="vs-plot"/>${grid}
      <text x="${L}" y="12" class="vs-ax">${tx("vol implícita anual", "annual implied vol")}</text>${outros}
      <line x1="${x(spot)}" x2="${x(spot)}" y1="${T}" y2="${H - B}" class="vs-spot"/><text x="${x(spot) + (dir ? -5 : 5)}" y="${T + 13}" text-anchor="${dir ? "end" : "start"}" class="vs-spot-t">${tx("preço", "price")} ${nf(spot, 2)}</text>
      <path d="${path(pt)}" class="vs-ln"/>${dots}<text x="${(W + L) / 2}" y="${H - 5}" text-anchor="middle" class="vs-ax">strike</text></svg>`;
  }
  const VSF = {}; let VSI = null, VSI_T = 0;
  async function vsJson(u) { try { const r = await fetch(u); if (r.ok) return await r.json(); } catch (e) { /* sem rede */ } return null; }
  async function vsIndice() {
    if (!VSI || Date.now() - VSI_T > 300000) {
      const t = Math.floor(Date.now() / 300000), [us, br] = await Promise.all([vsJson(`data/volsup_idx_us.json?t=${t}`), vsJson(`data/volsup_idx_br.json?t=${t}`)]);
      VSI = { US: (us && us.ativos) || {}, BR: (br && br.ativos) || {}, br_data: br && br.data }; VSI_T = Date.now();
    }
    return VSI;
  }
  const vsTools = s => `<div class="term-tools vs-tools">${["SPY", "QQQ"].map(k => `<button class="term-chip ${k === s ? "on" : ""}" data-go="VSUR ${k}">${k}</button>`).join("")}${s && !["SPY", "QQQ", "LISTA"].includes(s) ? `<button class="term-chip on" data-go="VSUR ${esc(s)}">${esc(s)}</button>` : ""}<button class="term-chip ${s === "LISTA" ? "on" : ""}" data-go="VSUR LISTA">${tx("Todos os ativos", "All assets")}</button>
      <form class="vs-busca"><input placeholder="${tx("ativo: PETR4, NVDA…", "asset: PETR4, NVDA…")}" aria-label="${tx("Ativo", "Asset")}" autocomplete="off"></form></div>`;
  const vsPp = v => v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${nf(Math.abs(v) * 100, 1)} pp`;
  const VS_RUIM = 0.12;                                // skew maior que 12 pp em ação costuma ser opção sem negócio, não mercado
  // VSUR LISTA [BR|US] [ATM|SKEW|NOME]: todos os ativos com superfície
  async function vsLista(host, a) {
    const I = await vsIndice(), ord = /SKEW/.test(a) ? "skew" : /NOME|TICKER/.test(a) ? "sym" : "atm", mk = /\bBR\b/.test(a) ? "BR" : /\bUS\b/.test(a) ? "US" : "";
    let rows = [];
    if (VSD && VSD.simbolos) (VSD.ordem || []).forEach(k => { const X = VSD.simbolos[k], hj = vsHoje(false).replace(/-/g, ""), ex = X && X.exps && (X.exps.filter(e => e.exp >= hj)), E = ex && ex.length ? ex : X && X.exps, e0 = E && (E.find(e => e.atm != null && vsDias(e.exp, String(X.foto_ny || VSD.foto_ny).slice(0, 10)) >= 5) || E[E.length - 1]), eL = E && E[E.length - 1]; if (e0) rows.push({ sym: k, m: "US", spot: X.spot, atm: e0.atm, skew: e0.skew, longo: eL.atm, venc: e0.exp, foto: String(X.foto_ny || VSD.foto_ny || "").slice(0, 16) }); });
    ["US", "BR"].forEach(m => Object.entries(I[m]).forEach(([k, v]) => { if (v && v.atm != null && !rows.some(r => r.sym === k)) rows.push({ sym: k, m, spot: v.spot, atm: v.atm, skew: v.skew, longo: v.atm_longo, venc: v.venc, foto: v.foto }); }));
    if (mk) rows = rows.filter(r => r.m === mk);
    rows.forEach(r => { r.ruim = r.skew != null && Math.abs(r.skew) > VS_RUIM; });
    rows.sort((x, y) => ord === "sym" ? x.sym.localeCompare(y.sym) : (x.ruim - y.ruim || (ord === "skew" ? (y.skew ?? -9) - (x.skew ?? -9) : y.atm - x.atm)));
    const th = (k, l, c) => `<th class="${c || "num"}"><a class="term-tk ${ord === k ? "on" : ""}" data-go="VSUR LISTA ${mk} ${k === "sym" ? "NOME" : k.toUpperCase()}">${l}${ord === k ? (k === "sym" ? " ↑" : " ↓") : ""}</a></th>`;
    const ch = (m, l) => `<button class="term-chip ${mk === m ? "on" : ""}" data-go="VSUR LISTA ${m} ${ord === "sym" ? "NOME" : ord.toUpperCase()}">${l}</button>`;
    host.innerHTML = `<div class="term-scroll">${vsTools("LISTA")}<div class="term-tools vs-filtro">${ch("", tx("Todos", "All"))}${ch("BR", tx("Brasil", "Brazil"))}${ch("US", tx("EUA", "US"))}<span class="term-asof">${rows.length} ${tx("ativos", "assets")}</span></div>
      <div class="vs-warn"><b>${tx("Dados atrasados", "Delayed data")}</b> ${tx("Brasil: fechamento da B3. EUA: cerca de 15 min de atraso, refeito durante o pregão. A data está em cada linha. Não use para operar.", "Brazil: B3 close. US: about 15 min delayed, refreshed during the session. Each row shows its date. Do not trade on it.")}</div>
      <table class="term-table vs-lista"><thead><tr>${th("sym", tx("Ativo", "Asset"), "l")}<th class="num">${tx("Preço", "Price")}</th>${th("atm", "IV")}${th("skew", "Skew, pp")}<th class="num vs-op">${tx("IV longa", "Long IV")}</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><a class="term-tk" data-go="VSUR ${r.sym}">${esc(r.sym)}</a><small class="term-dim">${r.m} · ${vsDm(String(r.foto).slice(0, 10))}${r.m === "US" ? " " + esc(String(r.foto).slice(11, 16)) + " NY" : ""}</small></td><td class="num">${r.m === "BR" ? "R$" : "US$"} ${nf(r.spot, 2)}</td><td class="num"><b>${nf(r.atm * 100, 1)}%</b><small class="term-dim">${r.venc ? tx("venc. ", "exp. ") + vsDm(r.venc) : ""}</small></td><td class="num ${r.ruim ? "term-dim" : ""}" ${r.ruim ? `title="${tx("Valor fora do comum: provável opção com pouco negócio", "Unusual value: likely a thinly traded option")}"` : ""}>${vsPp(r.skew).replace(" pp", "")}${r.ruim ? " ?" : ""}</td><td class="num vs-op">${r.longo == null ? "—" : nf(r.longo * 100, 1) + "%"}</td></tr>`).join("")}</tbody></table>
      <p class="term-foot">${tx("IV: vol implícita anual da opção com strike no preço, no primeiro vencimento a 5 dias ou mais da foto. Skew: IV da put 5% abaixo menos a da call 5% acima (1% em SPY e QQQ). No fim da lista, com “?”: skew fora do comum, provável opção com pouco negócio. Dados atrasados. Não é recomendação de investimento.", "IV: annual implied vol of the at-the-money option, first expiry 5 or more days from the snapshot. Skew: IV of the 5% lower put minus the 5% higher call (1% for SPY and QQQ). At the end of the list, with “?”: unusual skew, likely a thinly traded option. Delayed data. Not investment advice.")}</p></div>`;
    vsBusca(host);
  }
  function vsBusca(host) {
    const f = host.querySelector(".vs-busca"); if (!f) return;
    f.onsubmit = e => { e.preventDefault(); const v = f.querySelector("input").value.trim().toUpperCase().split(/\s+/)[0]; if (!v) return;
      const b = document.createElement("button"); b.dataset.go = "VSUR " + v; b.hidden = true; f.appendChild(b); b.click(); b.remove(); };
  }
  async function vsurFn(host, a) {
    if (!VSD || Date.now() - VSD_T > 120000) { const d = await vsJson(`data/volsup.json?t=${Math.floor(Date.now() / 60000)}`); if (d) { VSD = d; VSD_T = Date.now(); } }
    const arg = (a || "").toUpperCase().trim();
    if (/^(LISTA|LIST|TODOS|ALL)\b/.test(arg)) return vsLista(host, arg);
    let s = arg.split(/\s+/)[0] || "SPY", F, G, foto, mercado = "US", sp = [0.99, 1.01], atraso = 15;
    if (VSD && VSD.simbolos && (VSD.ordem || []).includes(s)) {
      F = VSD.simbolos[s]; G = VSD.grade || []; foto = String(F.foto_ny || VSD.foto_ny || ""); atraso = VSD.atraso_min || 15;
    } else {
      const k = s.replace(/[^A-Z0-9-]/g, "");
      if (!VSF[k] || Date.now() - VSF[k].t > 300000) VSF[k] = { t: Date.now(), d: await vsJson(`data/volsup/${k}.json?t=${Math.floor(Date.now() / 300000)}`) };
      F = VSF[k].d;
      if (!F || !F.exps || !F.exps.length) {
        host.innerHTML = `${vsTools("")}<div class="term-empty">${tx(`Ainda não há superfície de ${esc(k)}. Entram as ações do site com opções líquidas: as americanas pela Interactive Brokers (em rodízio durante o pregão) e as brasileiras pelo fechamento da B3. Veja a lista em <a class="term-tk" data-go="VSUR LISTA">VSUR LISTA</a>.`, `No surface for ${esc(k)} yet. The site's stocks with liquid options are covered: US ones via Interactive Brokers (rotating during the session) and Brazilian ones from the B3 close. See the list in <a class="term-tk" data-go="VSUR LISTA">VSUR LISTA</a>.`)}</div>`;
        vsBusca(host); return;
      }
      s = F.sym; G = F.grade; mercado = F.mercado; sp = F.skew_par || sp; foto = F.foto; atraso = F.atraso_min || 15;
    }
    const BR = mercado === "BR", dia = foto.slice(0, 10), hora = foto.slice(11, 16), hoje = vsHoje(BR), hjN = hoje.replace(/-/g, "");
    // vencimento que já passou não aparece; os dias contam a partir de hoje
    const vivos = F.exps.filter(e => e.exp >= hjN), X = { ...F, exps: (vivos.length ? vivos : F.exps).map(e => ({ ...e, dias: Math.max(0, vsDias(e.exp, hoje)) })) };
    const E = X.exps, velha = dia !== hoje, diaTx = PT() ? dia.split("-").reverse().join("/") : dia;
    const quando = BR ? tx(`fechamento de ${vsDm(dia)}`, `close of ${vsDm(dia)}`) : `${vsDm(dia)} ${hora} NY`;
    const pl = Math.round(sp[0] * 100), ph = Math.round(sp[1] * 100), gLo = Math.round(G[0] * 100), gHi = Math.round(G[G.length - 1] * 100);
    const todas = E.flatMap(e => e.grade.filter(v => v != null)), lo = Math.min(...todas), hi = Math.max(...todas);
    // destaque: primeiro vencimento a 5 dias ou mais (o do dia e o da véspera oscilam demais); sem ele, o mais longo
    let ir = E.findIndex(e => e.dias >= 5 && e.atm != null); if (ir < 0) ir = E.length - 1; while (ir > 0 && E[ir].atm == null) ir--;
    const ref = E[ir], com = E.filter(e => e.atm != null), c0 = com[0], cL = com[com.length - 1], inv = com.length > 1 && c0.atm > cL.atm;
    let sel = ir;
    const prazo = e => e.dias === 0 ? tx("hoje", "today") : e.dias === 1 ? tx("1 dia", "1 day") : `${e.dias} ${tx("dias", "days")}`;
    const osc = ref.atm != null ? ref.atm * Math.sqrt(Math.max(vsDias(ref.exp, dia), 1) / 365) : null;   // da data da foto, que é a do preço e da vol
    const resumo = [osc != null ? tx(`As opções de ${esc(s)} embutem uma oscilação típica de <b>±${nf(osc * 100, 1)}%</b> no preço de ${vsDm(dia)} (data da foto) até ${vsDm(ref.exp)}.`, `${esc(s)} options imply a typical move of <b>±${nf(osc * 100, 1)}%</b> in the price from ${vsDm(dia)} (snapshot date) to ${vsDm(ref.exp)}.`) : "",
      ref.skew == null || Math.abs(ref.skew) > VS_RUIM ? "" : ref.skew >= 0.01 ? tx("A proteção contra queda está mais cara que a opção de alta, o que é comum.", "Downside protection costs more than upside options, which is common.") : ref.skew <= -0.01 ? tx("A opção de alta está mais cara que a proteção contra queda, o que é menos comum.", "Upside options cost more than downside protection, which is less common.") : tx("Proteção contra queda e opção de alta custam quase o mesmo.", "Downside protection and upside options cost about the same.")].filter(Boolean).join(" ");
    const detalhe = BR
      ? tx(`Opções de ${esc(s)} no fechamento de ${esc(diaTx)}, do arquivo oficial da B3. A vol implícita é calculada pela Seven7: Black-Scholes sobre o meio do bid/ask de fechamento (ou o último negócio), com a Selic como taxa e o preço futuro implícito nas próprias opções quando há put e call suficientes no mesmo strike. Opção pouco negociada tem preço velho e deixa a superfície irregular.`, `${esc(s)} options at the close of ${esc(diaTx)}, from the official B3 file. Implied vol is computed by Seven7: Black-Scholes on the closing bid/ask mid (or the last trade), Selic as the rate and the forward implied by the options themselves when enough strikes have both put and call. Thinly traded options carry stale prices and make the surface uneven.`)
      : tx(`Foto de ${esc(diaTx)} às ${esc(hora)} (horário de Nova York), feita com dado cerca de ${atraso} minutos atrasado. A vol implícita é a do modelo da Interactive Brokers, não a do meio da oferta de compra e venda.`, `Snapshot of ${esc(diaTx)} at ${esc(hora)} New York time, taken on data about ${atraso} minutes delayed. Implied vol is the Interactive Brokers model's, not the bid/ask mid.`);
    const aviso = `<details class="vs-warn"><summary><b>${BR ? tx("Dados do fechamento", "End-of-day data") : tx("Dados atrasados", "Delayed data")}</b> ${BR ? tx(`pregão de ${vsDm(dia)}`, `session of ${vsDm(dia)}`) : velha ? tx(`último pregão com foto: ${vsDm(dia)}, ${hora} NY`, `last session with a snapshot: ${vsDm(dia)}, ${hora} NY`) : tx(`foto de hoje às ${hora} NY, cerca de ${atraso} min de atraso`, `today's snapshot at ${hora} NY, about ${atraso} min delayed`)}. ${tx("Não use para operar.", "Do not trade on it.")} <u>${tx("detalhes", "details")}</u></summary><p>${detalhe}</p></details>`;
    const larg = host.clientWidth || 600, passo = G.length > 1 ? G[1] - G[0] : 0.01, cada = passo < 0.005 ? 1 : larg < 520 ? 10 : 5;
    const heat = `<table class="vs-heat"><thead><tr><th>${tx("Venc.", "Exp.")}</th>${G.map(m => { const p = Math.round(m * 400) / 4, int = Math.abs(p - Math.round(p)) < 1e-9 && Math.round(p) % cada === 0; return `<th class="${Math.abs(m - 1) < 1e-6 ? "vs-atm" : ""}"><span>${int ? nf(p, 0) + (larg < 520 ? "" : "%") : ""}</span></th>`; }).join("")}</tr></thead><tbody>
      ${E.map(e => `<tr><td>${vsDm(e.exp)} <small class="term-dim">${e.dias}d</small></td>${e.grade.map((v, i) => `<td class="${v == null ? "vs-nd" : (v - lo) / ((hi - lo) || 1) < .6 ? "vs-esc" : ""}" ${v == null ? "" : `style="background:${vsRgb(v, lo, hi)}"`} title="${vsDm(e.exp)} · ${nf(G[i] * 100, 2)}%: ${v == null ? "—" : nf(v * 100, 1) + "%"}">${v == null ? "" : nf(v * 100, 0)}</td>`).join("")}</tr>`).join("")}</tbody></table>
      <p class="term-hint">${tx("Colunas: strike como % do preço. Células: vol implícita anual, em %, com as cores da superfície.", "Columns: strike as % of price. Cells: annual implied vol, in %, with the surface's colors.")}</p>`;
    const ter = `<table class="term-table vs-ter"><thead><tr><th>${tx("Venc.", "Expiry")}</th><th class="num">IV</th><th class="num">Put ${pl}%</th><th class="num">Call ${ph}%</th><th class="num">Skew</th></tr></thead><tbody>
      ${E.map(e => `<tr><td>${vsDm(e.exp)} <small class="term-dim">${prazo(e)}</small></td>${[e.atm, e.put99, e.call101].map(v => `<td class="num">${v == null ? "—" : nf(v * 100, 1) + "%"}</td>`).join("")}<td class="num">${vsPp(e.skew).replace(" pp", "")}</td></tr>`).join("")}</tbody></table>`;
    const indice = s === "SPY" || s === "QQQ";
    host.innerHTML = `<div class="term-scroll">${vsTools(s)}${aviso}
      <div class="vs-stage">
        <figure class="vs-fig"><figcaption>${tx("Superfície de vol implícita", "Implied volatility surface")} · ${esc(s)} <span class="term-dim">${esc(quando)}</span></figcaption>
          <div class="vs-3d"><canvas aria-label="${tx("Superfície 3D: strike, vencimento e vol implícita", "3D surface: strike, expiry and implied vol")}"></canvas><div class="vs-tip" hidden></div></div>
          <small class="term-dim">${tx("Arraste para girar · toque ou passe o mouse para ler um ponto · linha azul = vencimento do sorriso", "Drag to rotate · tap or hover to read a point · blue line = smile's expiry")}</small></figure>
        <figure class="vs-fig"><figcaption>${tx("Sorriso do vencimento", "Smile for expiry")} <span class="vs-exps">${E.map((e, k) => `<button class="term-chip ${k === sel ? "on" : ""}" aria-pressed="${k === sel}" data-vs-e="${k}">${vsDm(e.exp)}</button>`).join("")}</span></figcaption>
          <div class="vs-sl"></div>
          <small class="term-dim"><i class="vs-key vs-put"></i>put <i class="vs-key vs-call"></i>call · ${tx("linhas apagadas = outros vencimentos", "faded lines = other expiries")}</small></figure>
      </div>
      <div class="st-kpis vs-kpis">${kpi(tx("Preço na foto", "Price in snapshot"), (BR ? "R$ " : "US$ ") + nf(X.spot, 2))}${kpi(tx(`IV no dinheiro · ${prazo(ref)}`, `ATM IV · ${prazo(ref)}`), ref.atm == null ? "—" : nf(ref.atm * 100, 1) + "%")}${kpi(`Skew ${pl}/${ph} · ${prazo(ref)}`, vsPp(ref.skew))}${kpi(tx(`Prazo curto → longo${inv ? " · invertida" : ""}`, `Short → long expiry${inv ? " · inverted" : ""}`), com.length > 1 ? `${nf(c0.atm * 100, 1)}% → ${nf(cL.atm * 100, 1)}%` : "—", inv ? "dn" : "")}</div>
      ${resumo ? `<p class="vs-resumo">${resumo}</p>` : ""}
      <div class="term-sub">${tx("Vol implícita por vencimento e strike", "Implied vol by expiry and strike")}</div>${heat}
      <div class="term-sub">${tx("Por vencimento", "By expiry")}</div>${ter}
      <div class="term-sub">${tx("Como ler", "How to read it")}</div>
      <ul class="term-list"><li>${tx(`Vol implícita (IV) é a oscilação anual que o preço da opção embute. “No dinheiro” é a opção com strike igual ao preço do ativo. Abaixo do preço usamos puts, acima calls (as mais negociadas de cada lado), de ${gLo}% a ${gHi}% do preço.`, `Implied vol (IV) is the annual move built into the option's price. “At the money” is the option whose strike equals the asset's price. Below the price we use puts, above it calls (the most traded on each side), from ${gLo}% to ${gHi}% of the price.`)}</li>
        <li>${tx("A oscilação típica é de 1 desvio-padrão: no modelo, o preço fica dentro dela em cerca de 2 a cada 3 vezes. Não diz a direção.", "The typical move is 1 standard deviation: in the model, the price stays within it about 2 out of 3 times. It says nothing about direction.")}</li>
        <li>${tx(`Skew: IV da put ${100 - pl}% abaixo do preço menos a da call ${ph - 100}% acima, em pontos percentuais (pp). Positivo é o comum: o mercado paga mais pela proteção de queda desde o crash de 1987. Compare o skew com ele mesmo em outros dias, não com um número fixo.`, `Skew: IV of the put ${100 - pl}% below the price minus the call ${ph - 100}% above, in percentage points (pp). Positive is common: the market has paid more for downside protection since the 1987 crash. Compare skew with itself on other days, not with a fixed number.`)}</li>
        <li>${tx("Prazos: o comum é a vol subir com o prazo. Curto mais caro que longo (invertida) indica estresse ou evento próximo. Use com o VIX e o regime (", "Expiries: vol usually rises with maturity. Short pricier than long (inverted) signals stress or a near-term event. Use it with VIX and the regime (")}<a class="term-tk" data-go="CRED">CRED</a>, <a class="term-tk" data-go="SPY RGM">SPY RGM</a>${tx(") como contexto, nunca sozinho.", ") as context, never alone.")}</li>
        <li>${BR ? tx(`Grade em passos de 1%, com interpolação linear só entre strikes existentes. Um ponto por strike (o mais negociado). Saem: vol fora de 3% a 300%, ponto mais de 12% fora da linha entre os vizinhos (preço velho), opções com menos de 2 dias úteis e vencimentos com menos de 4 pontos. Prazo em dias úteis/252, sem os feriados da B3.`, `Grid in 1% steps, with linear interpolation only between existing strikes. One point per strike (the most traded). Removed: vol outside 3% to 300%, points more than 12% off the line between neighbors (stale price), options with fewer than 2 business days and expiries with fewer than 4 points. Time in business days/252, excluding B3 holidays.`)
          : tx(`Grade em passos de ${nf(passo * 100, 2)}%, com interpolação linear só entre strikes existentes. Saem da foto: vol fora de 1% a 300%, ponto mais de 50% longe dos vizinhos, opção cujo modelo usou um preço do ativo mais de 1% diferente e vencimento sem opção no dinheiro.${indice ? "" : " Nas ações, o vencimento do próprio dia fica de fora."} ${nf(X.n_pontos, 0)} opções nesta foto.`, `Grid in ${nf(passo * 100, 2)}% steps, with linear interpolation only between existing strikes. Removed: vol outside 1% to 300%, points more than 50% away from neighbors, options whose model used an underlying price more than 1% off and expiries without an at-the-money option.${indice ? "" : " For single stocks, the same-day expiry is left out."} ${nf(X.n_pontos, 0)} options in this snapshot.`)}</li></ul>
      <p class="term-foot">${tx(`Construção de Roman Paolucci (Quant Guild), "How to Build a Live Volatility Surface in Python (Interactive Brokers)". ${BR ? "Fonte dos dados: B3, séries históricas (COTAHIST), uma vez por dia." : indice ? "Fonte dos dados: Interactive Brokers, atrasados, a cada 15 minutos no pregão dos EUA." : "Fonte dos dados: Interactive Brokers, atrasados, em rodízio durante o pregão dos EUA."} Não é recomendação de investimento.`, `Build by Roman Paolucci (Quant Guild), "How to Build a Live Volatility Surface in Python (Interactive Brokers)". ${BR ? "Data: B3 historical series (COTAHIST), once a day." : indice ? "Data: Interactive Brokers, delayed, every 15 minutes during US market hours." : "Data: Interactive Brokers, delayed, rotating during US market hours."} Not investment advice.`)}</p></div>`;
    const redraw = vsSurface(host.querySelector(".vs-3d canvas"), X, G, host.querySelector(".vs-tip"), () => sel);
    const sl = host.querySelector(".vs-sl"); let lw = 0, lh = 0;
    const fatia = () => { const w = Math.floor(sl.clientWidth), h = Math.floor(sl.clientHeight); if (w < 60 || h < 60) return; lw = w; lh = h; sl.innerHTML = vsSlice(X, sel, w, h); };
    fatia(); if (window.ResizeObserver) new ResizeObserver(() => { if (Math.abs(sl.clientWidth - lw) > 1 || Math.abs(sl.clientHeight - lh) > 1) fatia(); }).observe(sl);
    vsBusca(host);
    host.querySelectorAll("[data-vs-e]").forEach(b => b.onclick = () => {
      sel = +b.dataset.vsE; host.querySelectorAll("[data-vs-e]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); fatia(); redraw();
    });
  }

  // "NVDA 24H": contrato perpétuo do ativo, sempre da Hyperliquid. O da Binance (TradingView) só se a pessoa pedir no botão.
  async function perpFn(host, a) {
    const k = host._perp = (host._perp || 0) + 1, atual = () => host._perp === k && host.dataset.fn === "24H";
    if (!window.S7Perp) { host.innerHTML = `<div class="term-empty">${tx("Módulo de perpétuos não carregou. Atualize a página.", "Perpetuals module did not load. Refresh the page.")}</div>`; return; }
    host.innerHTML = `<div class="term-empty">${tx("Abrindo o contrato perpétuo…", "Opening the perpetual contract…")}</div>`;
    let r; try { r = await window.S7Perp.resolve(a || "BTC"); } catch (e) { r = { erro: 1 }; }
    if (!atual()) return;
    if (r.hl) { window.S7Perp.panel(host, r.hl, r.de); return; }
    const binance = () => {
      host.innerHTML = `<div class="pp-aviso mini"><p><span class="pp-selo">${tx("PERPÉTUO", "PERPETUAL")}</span> ${tx(`Contrato perpétuo de <b>${esc(a)}</b> na Binance. <b>Não é a ação nem o ETF</b>: é um derivativo que negocia 24 horas e pode sair do preço da bolsa.`, `<b>${esc(a)}</b> perpetual contract on Binance. <b>Not the stock or ETF itself</b>: a derivative that trades around the clock and can drift from the exchange price.`)}</p></div><div class="pp-tvh"></div>`;
      tv(host.querySelector(".pp-tvh"), "advanced-chart", { autosize: true, symbol: `BINANCE:${r.bin}USDT.P`, interval: "60", timezone: "America/Sao_Paulo", theme: "dark", backgroundColor: "#0a0c0f", gridColor: "rgba(255,255,255,0.05)", style: "1", allow_symbol_change: false, hide_volume: false, withdateranges: true });
    };
    const s = esc(a), i = host.closest(".term-panel") ? +host.closest(".term-panel").dataset.i : 0;
    host.innerHTML = `<div class="term-empty"><p>${r.erro ? tx("A Hyperliquid não respondeu agora. Tente de novo em instantes.", "Hyperliquid did not respond. Try again shortly.") : r.b3 || /^(IBOV|SMLL|IFIX|WIN|DOL|DI|BOI)$/.test(a) ? tx(`<b>${s}</b> é da B3, e nenhum ativo da B3 tem contrato perpétuo. O mais próximo é o do EWZ, o ETF de ações do Brasil em Nova York.`, `<b>${s}</b> trades on B3, and no B3 asset has a perpetual contract. The closest is EWZ, the Brazil equity ETF in New York.`) : tx(`A Hyperliquid não tem contrato perpétuo de <b>${s}</b>.`, `Hyperliquid has no perpetual contract on <b>${s}</b>.`)}</p>
      <div class="term-tools">${r.erro ? `<button class="term-chip on" data-go="${i + 1} ${s} 24H">${tx("Tentar de novo", "Try again")}</button>` : (r.bin ? `<button class="term-chip pp-bin">${tx("Abrir o contrato da Binance, pelo TradingView", "Open the Binance contract, via TradingView")}</button>` : "") + ["EWZ", "NVDA", "BTC"].map(x => `<button class="term-chip" data-go="${i + 1} ${x} 24H">${x} 24H</button>`).join("")}<button class="term-chip" data-go="PERP">${tx("Ver todos os perpétuos", "See all perpetuals")}</button></div></div>`;
    const bb = host.querySelector(".pp-bin"); if (bb) bb.onclick = binance;
  }

  const FN = {
    HELP: { g: 0, n: ["Ajuda — lista de funções", "Help — function list"], run: h => help(h) },
    WEI: { g: 1, n: ["Bolsas do mundo", "World equity indices"], run: h => quotes(h, [
      [tx("Américas", "Americas"), [["BMFBOVESPA:IBOV", "Ibovespa"], ["BMFBOVESPA:SMLL", "Small Caps"], ["BMFBOVESPA:WIN1!", tx("Mini-índice", "Ibov mini fut.")], ["FOREXCOM:SPXUSD", "S&P 500"], ["FOREXCOM:NSXUSD", "Nasdaq 100"], ["FOREXCOM:DJI", "Dow Jones"], ["CAPITALCOM:VIX", "VIX"]]],
      [tx("Europa", "Europe"), [["CAPITALCOM:EU50", "Euro Stoxx 50"], ["XETR:DAX", "DAX"], ["CAPITALCOM:UK100", "FTSE 100"], ["EURONEXT:PX1", "CAC 40"]]],
      [tx("Ásia-Pacífico", "Asia-Pacific"), [["CAPITALCOM:J225", "Nikkei 225"], ["CAPITALCOM:HK50", "Hang Seng"], ["SSE:000001", "Shanghai"], ["CAPITALCOM:CN50", "China A50"], ["PEPPERSTONE:AUS200", "ASX 200"]]]]) },
    FX: { g: 1, n: ["Câmbio — matriz de cruzamentos", "FX cross rates"], run: h => tv(h, "forex-cross-rates", { width: "100%", height: "100%", currencies: ["USD", "BRL", "EUR", "GBP", "JPY", "CHF", "CNY", "MXN"] }) },
    CMDTY: { g: 1, n: ["Commodities", "Commodities"], run: h => quotes(h, [
      [tx("Energia", "Energy"), [["TVC:USOIL", "WTI"], ["TVC:UKOIL", "Brent"], ["CAPITALCOM:NATURALGAS", tx("Gás natural", "Natural gas")]]],
      [tx("Metais", "Metals"), [["TVC:GOLD", tx("Ouro", "Gold")], ["TVC:SILVER", tx("Prata", "Silver")], ["CAPITALCOM:COPPER", tx("Cobre", "Copper")]]],
      [tx("Agrícolas", "Agriculture"), [["OANDA:SOYBNUSD", tx("Soja", "Soybeans")], ["OANDA:CORNUSD", tx("Milho", "Corn")], ["OANDA:WHEATUSD", tx("Trigo", "Wheat")], ["CAPITALCOM:COFFEEARABICA", tx("Café", "Coffee")], ["OANDA:SUGARUSD", tx("Açúcar", "Sugar")], ["BMFBOVESPA:BGI1!", tx("Boi gordo B3", "Live cattle B3")]]],
      [tx("Juros e câmbio B3", "B3 rates & FX"), [["BMFBOVESPA:DI1F2027", "DI jan/27"], ["BMFBOVESPA:DOL1!", tx("Mini-dólar", "USD/BRL mini fut.")], ["CAPITALCOM:DXY", "DXY"]]]]) },
    CRYPTO: { g: 1, n: ["Cripto", "Crypto"], run: h => quotes(h, [["Cripto", [["BITSTAMP:BTCUSD", "Bitcoin"], ["BITSTAMP:ETHUSD", "Ethereum"], ["BINANCE:SOLUSDT", "Solana"], ["BINANCE:XRPUSDT", "XRP"], ["BINANCE:BNBUSDT", "BNB"]]]]) },
    PERP: { g: 1, n: ["Aba dos contratos perpétuos: preço 24 h, funding e contratos em aberto", "Perpetual contracts tab: 24h price, funding and open interest"], run: () => aba("perp") },
    SECT: { g: 1, a: "BR|US", n: ["Setores: rotação, desempenho e ETFs setoriais (EUA)", "Sectors: rotation, performance and sector ETFs (US)"], run: sectFn },
    MOST: { g: 1, a: "BR|US", n: ["Maiores altas e quedas (universo Seven7)", "Top movers (Seven7 universe)"], run: most },
    MOV: { g: 1, a: "BR|US", n: ["Destaques da bolsa inteira", "Whole-exchange movers"], run: (h, a) => tv(h, "hotlists", { width: "100%", height: "100%", exchange: (a || "").toUpperCase() === "US" ? "US" : "BMFBOVESPA", dateRange: "12M", showChart: true, showSymbolLogo: true }) },
    HMAP: { g: 1, a: "BR|US", n: ["Mapa de calor por setor", "Sector heat map"], run: (h, a) => tv(h, "stock-heatmap", { width: "100%", height: "100%", dataSource: (a || "").toUpperCase() === "BR" ? "IBOV" : "SPX500", grouping: "sector", blockSize: "market_cap_basic", blockColor: "change", hasTopBar: true, isZoomEnabled: true, hasSymbolTooltip: true }) },
    EQS: { g: 1, a: "BR|US", n: ["Screener de ações", "Equity screener"], run: (h, a) => tv(h, "screener", { width: "100%", height: "100%", market: (a || "").toUpperCase() === "US" ? "america" : "brazil", defaultColumn: "overview", defaultScreen: "most_capitalized", showToolbar: true }) },
    TOP: { g: 2, n: ["Notícias — principais", "Top news"], run: newsFn("ALL") },
    BRN: { g: 2, n: ["Notícias do Brasil", "Brazil news"], run: newsFn("BR") },
    WN: { g: 2, n: ["Notícias globais", "World news"], run: newsFn("GLOBAL") },
    CB: { g: 2, n: ["Bancos centrais (Fed, BCE, BCB)", "Central banks (Fed, ECB, BCB)"], run: newsFn("BC") },
    ECO: { g: 2, a: "BR|US|EU|CN", n: ["Calendário econômico", "Economic calendar"], run: (h, a) => tv(h, "events", { width: "100%", height: "100%", importanceFilter: "0,1",
      countryFilter: a ? a.toLowerCase().split(/[ ,]+/).map(x => x === "eu" ? "eu" : x).join(",") : "br,us,eu,cn,gb,jp,de" }) },
    BTMM: { g: 3, n: ["Monitor de juros e macro (Selic, Focus, Fed, Treasuries)", "Rates & macro monitor"], run: btmm },
    GC: { g: 3, n: ["Curva de juros dos EUA", "US yield curve"], run: gc },
    GP: { g: 4, t: 1, n: ["Gráfico", "Price chart"], run: (h, a) => tv(h, "advanced-chart", { autosize: true, symbol: tvSym(a || "IBOV"), interval: "D", timezone: "America/Sao_Paulo",
      theme: "dark", backgroundColor: "#0a0c0f", gridColor: "rgba(255,255,255,0.05)", style: "1", allow_symbol_change: false, hide_volume: false, withdateranges: true, studies: ["STD;SMA"] }) },
    "24H": { g: 4, t: 1, n: ["Perpétuo, não é a ação", "Perpetual, not the stock"], run: perpFn },
    Q: { g: 4, t: 1, n: ["Cotação", "Quote"], run: (h, a) => tv(h, "symbol-info", { width: "100%", symbol: tvSym(a || "IBOV") }) },
    DES: { g: 4, t: 1, n: ["Descrição da empresa", "Company description"], run: (h, a) => {
      h.innerHTML = '<div class="term-stack"><div class="ts-a"></div><div class="ts-b"></div></div>';
      tv(h.querySelector(".ts-a"), "symbol-info", { width: "100%", symbol: tvSym(a) });
      tv(h.querySelector(".ts-b"), "symbol-profile", { width: "100%", height: "100%", symbol: tvSym(a) }); } },
    FA: { g: 4, t: 1, n: ["Fundamentos e balanços", "Financial analysis"], run: (h, a) => tv(h, "financials", { width: "100%", height: "100%", symbol: tvSym(a), displayMode: "regular" }) },
    TA: { g: 4, t: 1, n: ["Análise técnica (resumo)", "Technical summary"], run: (h, a) => tv(h, "technical-analysis", { width: "100%", height: "100%", symbol: tvSym(a), interval: "1D", showIntervalTabs: true }) },
    CN: { g: 4, t: 1, n: ["Notícias do ativo", "Company news"], run: (h, a) => (isB3(a) ? cnB3(h, a)
      : tv(h, "timeline", { width: "100%", height: "100%", feedMode: "symbol", symbol: tvSym(a), displayMode: "regular" })) },
    SIG: { g: 5, a: "BR|US", n: ["Sinais Seven7 do seu plano", "Your Seven7 signals"], run: sig },
    PORT: { g: 5, n: ["Seu portfólio", "Your portfolio"], run: port },
    PHLT: { g: 6, n: ["Saúde do portfólio (nota, semáforos, diagnóstico)", "Portfolio health (score, lights, diagnosis)"], run: qfn("health") },
    PRSK: { g: 6, n: ["Risco: quem carrega o risco + números", "Risk: who carries it + key numbers"], run: async h => {
      h.innerHTML = '<div class="term-scroll"><div class="pa"></div><div class="pb" style="margin-top:12px"></div></div>';
      const A = await pfA(); if (!window.S7Quant) return;
      window.S7Quant.metrics(h.querySelector(".pa"), A, { lang: API.lang }); window.S7Quant.risk(h.querySelector(".pb"), A, { lang: API.lang }); } },
    PDD: { g: 6, n: ["Drawdown do portfólio", "Portfolio drawdown"], run: qfn("dd") },
    FRONT: { g: 6, n: ["Fronteira eficiente — onde você está", "Efficient frontier — where you stand"], run: qfn("frontier") },
    OPT: { g: 6, n: ["Otimização HRP (López de Prado)", "HRP optimization (López de Prado)"], run: qfn("hrp") },
    PCOR: { g: 6, n: ["Correlação entre seus ativos", "Correlation between your assets"], run: qfn("corr") },
    REG: { g: 6, n: ["Regime do mercado: estresse, volatilidade, amplitude e proteção", "Market regime: stress, volatility, breadth and hedge"], run: regFn },
    RGM: { g: 7, t: 1, n: ["Regime de volatilidade do ativo (Markov oculto)", "Asset volatility regime (hidden Markov)"], run: rgmFn },
    RMAP: { g: 7, a: "BR|US", n: ["Mapa de regimes: o mercado inteiro", "Regime map: the whole market"], run: rmapFn },
    RGI: { g: 7, a: "BR|US", n: ["Regime ao vivo dos índices (barras de 5 min)", "Live index regime (5-min bars)"], run: rgiFn },
    VSUR: { g: 7, a: "SPY|QQQ|PETR4|NVDA|LISTA", n: ["Superfície de volatilidade implícita (opções, dado atrasado)", "Implied volatility surface (options, delayed data)"], run: vsurFn },
    CRED: { g: 7, a: "1A|3A|TUDO", n: ["Regime de crédito: calma, estresse ou crise (réplica Kroniq)", "Credit regime: calm, stress or crisis (Kroniq replication)"], run: credFn },
    RGD: { g: 7, n: ["Como o modelo de regimes funciona (hipótese e limites)", "How the regime model works (hypothesis and limits)"], run: rgHelp },
    STRAT: { g: 8, n: ["Todas as estratégias Seven7", "All Seven7 strategies"], run: stratFn },
    M3: { g: 8, a: "US|BR|GL", n: ["Markov 3: resultado, curva e retorno por ano", "Markov 3: results, curve and yearly returns"], run: m3Fn },
    DIV: { g: 8, a: "BR|US", n: ["Carteira de Dividendos: renda e retorno", "Dividend portfolio: income and return"], run: divFn },
    HDG: { g: 8, a: "US|BR", n: ["Sinal de Hedge: com e sem proteção", "Hedge signal: hedged vs unhedged"], run: hdgFn },
    IA: { g: 8, a: "US|BR", n: ["Carteiras de IA ao vivo", "Live AI portfolios"], run: iaFn },
  };
  const GROUPS = [["Geral", "General"], ["Mercados", "Markets"], ["Notícias e agenda", "News & calendar"], ["Juros e macro", "Rates & macro"], ["Ativo (digite o código antes)", "Security (type the ticker first)"], ["Seven7", "Seven7"], ["Seu portfólio — quant", "Your portfolio — quant"], ["Regimes de volatilidade", "Volatility regimes"], ["Estratégias Seven7", "Seven7 strategies"]];
  function help(host) {
    host.innerHTML = `<div class="term-scroll"><p class="term-hint">${tx("Comece pela sua carteira: <b>PHLT</b> (nota e exames), <b>PRSK</b> (quem carrega o risco), <b>OPT</b> (pesos sugeridos), <b>REG</b> (regime do mercado), <b>RMAP</b> e <b>PETR4 RGM</b> (regimes de volatilidade). Para o mercado: <b>PETR4 GP</b>, <b>AAPL FA</b>, <b>TOP</b>, <b>ECO BR</b>. Um ativo sozinho abre o gráfico. Atalhos: <b>/</b> foca a barra · <b>Alt+1…4</b> escolhe o painel · <b>Esc</b> sai.",
      "Start with your portfolio: <b>PHLT</b> (score and tests), <b>PRSK</b> (who carries the risk), <b>OPT</b> (suggested weights), <b>REG</b> (market regime), <b>RMAP</b> and <b>PETR4 RGM</b> (volatility regimes). For markets: <b>PETR4 GP</b>, <b>AAPL FA</b>, <b>TOP</b>, <b>ECO BR</b>. A ticker alone opens the chart. Keys: <b>/</b> command bar · <b>Alt+1…4</b> pick panel · <b>Esc</b> leave.")}</p>
      <div class="help-g">${[8, 6, 7, 5, 0, 1, 2, 3, 4].map(gi => [GROUPS[gi], gi]).map(([g, gi]) => `<section><div class="term-sub">${tx(g[0], g[1])}</div><table class="term-table term-help"><tbody>${Object.entries(FN).filter(([, f]) => f.g === gi)
        .map(([k, f]) => `<tr><td><a class="term-tk" data-go="${k === "24H" ? "NVDA " : f.t ? "PETR4 " : ""}${k}">${k}</a></td><td>${tx(f.n[0], f.n[1])}</td><td class="term-dim">${f.t ? tx("&lt;ativo&gt; ", "&lt;ticker&gt; ") + k : k + (f.a ? " [" + (PT() ? f.a : f.a.replace("LISTA", "LIST").replace("TUDO", "ALL").replace("1A", "1Y").replace("3A", "3Y")) + "]" : "")}</td></tr>`).join("")}</tbody></table></section>`).join("")}</div>
      <p class="term-foot">${tx("Limitações: ações da B3 e dos EUA com 15 min de atraso; cripto e contratos perpétuos ao vivo; notícias como manchete + link para o veículo, sem chat nem envio de ordens. Bolsa inteira e balanços vêm do TradingView.",
        "Limits: B3 and US stocks delayed 15 min; crypto and perpetual contracts live; news as headline + link to the outlet, no chat or order entry. Whole-exchange data and financials come from TradingView.")}</p></div>`;
  }

  // ---------------- painéis, comando, layouts ----------------
  const LAYOUTS = {
    QUANT: [["PHLT"], ["PRSK"], ["REG"], ["OPT"]],
    MERCADOS: [["WEI"], ["SECT", "BR"], ["TOP"], ["SECT", "US"]],
    ATIVO: [["GP", "PETR4"], ["DES", "PETR4"], ["FA", "PETR4"], ["CN", "PETR4"]],
    MACRO: [["BTMM"], ["ECO"], ["GC"], ["FX"]],
    SEVEN7: [["SIG"], ["REG"], ["PORT"], ["MOST"]],
    ESTRATEGIAS: [["STRAT"], ["M3", "US"], ["DIV", "BR"], ["IA", "BR"]],
    REGIME: [["CRED"], ["RGM", "SPY"], ["RGI"], ["RMAP", "BR"]],
  };
  let PANELS = null, FOCUS = 0, ABA = "painel", PINTADO = false;
  // abas do Terminal: os 4 painéis ou a página dos contratos perpétuos (a conexão com a Hyperliquid só existe enquanto ela está aberta)
  function aba(qual, coin) {
    ABA = qual; const perp = qual === "perp", a = $("#termPainel"), b = $("#termPerp"); a.hidden = perp; b.hidden = !perp;
    ROOT.querySelectorAll("[data-aba]").forEach(x => { const on = x.dataset.aba === qual; x.classList.toggle("on", on); if (on) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current"); });
    try { history.replaceState(null, "", location.pathname + location.search + (perp ? "#perpetuos" : "")); } catch (e) { /* sem histórico */ }
    if (perp) { ROOT.querySelectorAll(".term-panel.max").forEach(x => x.querySelector(".tp-max").click()); if (window.S7Perp) window.S7Perp.page(b, coin); else b.innerHTML = `<div class="term-empty">${tx("Módulo de perpétuos não carregou. Atualize a página.", "Perpetuals module did not load. Refresh the page.")}</div>`; }
    else { if (window.S7Perp) window.S7Perp.sai(); if (!PINTADO) paintAll(); }
  }
  const OWN = ["STRAT", "M3", "DIV", "HDG", "IA", "TOP", "BRN", "WN", "CB", "BTMM", "GC", "MOST", "SIG", "PORT", "HELP", "PHLT", "PRSK", "PDD", "FRONT", "OPT", "PCOR", "REG", "SECT", "RGM", "RMAP", "RGI", "RGD", "CRED", "VSUR"];   // painéis com dados Seven7
  const ownPanel = ([fn, a]) => OWN.includes(fn) || (fn === "CN" && isB3((a || "").toUpperCase()));
  function save() { LS.set("s7-term2", JSON.stringify({ p: PANELS, f: FOCUS })); }
  function shell() {
    ROOT.innerHTML = `<div class="term-top">
        <div class="term-brand">S7<span>QUANT TERMINAL</span></div>
        <form class="term-cmd" autocomplete="off"><span class="term-prompt">&gt;</span>
          <input id="termCmd" list="termFns" spellcheck="false" placeholder="${tx("PHLT · REG · PETR4 GP · HELP", "PHLT · REG · PETR4 GP · HELP")}" aria-label="${tx("Comando", "Command")}">
          <button type="submit">GO</button><datalist id="termFns">${Object.keys(FN).map(k => `<option value="${k}">`).join("")}</datalist></form>
        <div class="term-clocks" id="termClocks"></div></div>
      <nav class="term-abas" aria-label="${tx("Abas do Terminal", "Terminal tabs")}"><button data-aba="painel" class="on" aria-current="page">${tx("Painéis", "Panels")}</button><button data-aba="perp">${tx("Contratos perpétuos 24h", "Perpetual contracts 24h")}</button></nav>
      <div id="termPerp" hidden></div><div id="termPainel">
      <div class="term-quant" id="termQuant" aria-live="polite"></div>
      <div class="term-keys"><span class="tk-g">${tx("ESTRATÉGIAS", "STRATEGIES")}</span>${["STRAT", "M3 US", "M3 BR", "M3 GL", "DIV BR", "DIV US", "HDG US", "HDG BR", "IA US", "IA BR", "SIG"].map(k => `<button class="tk-q" data-go="${k}">${k}</button>`).join("")}
        <span class="tk-g">QUANT</span>${["PHLT", "PRSK", "PDD", "OPT", "FRONT", "PCOR", "REG", "PORT"].map(k => `<button class="tk-q" data-go="${k}">${k}</button>`).join("")}
        <span class="tk-g">REGIME</span>${["CRED", "VSUR", "RMAP BR", "RMAP US", "RGI", "BOVA11 RGM", "SPY RGM", "RGD"].map(k => `<button data-go="${k}">${k}</button>`).join("")}
        <span class="tk-g">${tx("MERCADO", "MARKET")}</span>${["SECT BR", "SECT US", "WEI", "TOP", "ECO", "BTMM", "MOST", "HMAP BR", "EQS", "FX", "CMDTY", "NVDA 24H", "PERP", "HELP"].map(k => `<button data-go="${k}">${k}</button>`).join("")}
        <span class="tk-g">LAYOUT</span>${Object.keys(LAYOUTS).map(k => `<button class="term-lay" data-lay="${k}">${k}</button>`).join("")}</div>
      <div class="term-tape" id="termTape"></div>
      <div class="term-status" id="termStatus"></div>
      <div class="term-grid" id="termGrid">${[0, 1, 2, 3].map(i => `<section class="term-panel" data-i="${i}">
        <header><span class="tp-n">${i + 1}</span><span class="tp-code"></span><span class="tp-title"></span>
        <form class="tp-tkf" hidden><input class="tp-tk" spellcheck="false" autocomplete="off" aria-label="${tx("Trocar ativo (muda todos os painéis ligados)", "Change ticker (updates all linked panels)")}" title="${tx("Trocar ativo: muda todos os painéis do mesmo ativo", "Change ticker: updates every panel on the same ticker")}"></form>
        <a class="tp-tv" hidden target="_blank" rel="noopener" title="${tx("Abrir este ativo no TradingView (nova aba). Se você tem conta lá, vê seu layout e seus dados.", "Open this ticker on TradingView (new tab). If you have an account there, you get your own layout and data.")}">${tx("Abrir no TradingView", "Open in TradingView")} ↗</a>
        <button class="tp-max" title="${tx("Tela cheia", "Full screen")}" aria-label="${tx("Tela cheia", "Full screen")}">⤢</button></header><div class="tp-body"></div></section>`).join("")}</div></div>`;
    tv($("#termTape"), "ticker-tape", { symbols: [["BMFBOVESPA:IBOV", "Ibovespa"], ["FOREXCOM:SPXUSD", "S&P 500"], ["FOREXCOM:NSXUSD", "Nasdaq"], ["FX_IDC:USDBRL", "USD/BRL"], ["CAPITALCOM:DXY", "DXY"],
      ["BMFBOVESPA:DI1F2027", "DI jan/27"], ["TVC:UKOIL", "Brent"], ["TVC:GOLD", tx("Ouro", "Gold")], ["BITSTAMP:BTCUSD", "BTC"], ["CAPITALCOM:VIX", "VIX"]].map(([proName, title]) => ({ proName, title })),
      showSymbolLogo: true, displayMode: "adaptive" });
    const form = ROOT.querySelector(".term-cmd"), inp = $("#termCmd");
    form.onsubmit = e => { e.preventDefault(); run(inp.value); inp.value = ""; };
    ROOT.querySelectorAll(".tp-tkf").forEach(f => f.onsubmit = e => {   // campo de ativo do painel: troca o ativo e leva junto os painéis ligados
      e.preventDefault(); const i = +f.closest(".term-panel").dataset.i, v = f.querySelector("input").value.trim().toUpperCase().split(/\s+/)[0];
      if (v && !FN[v]) run(v, i); f.querySelector("input").blur();
    });
    function tela(p, on) {                               // expandir: o painel ocupa a janela inteira do navegador (Esc ou o botão fecham)
      ROOT.querySelectorAll(".term-panel.max").forEach(x => { if (x !== p) x.classList.remove("max"); });
      p.classList.toggle("max", on); ROOT.querySelector("#termGrid").classList.toggle("max", on); document.body.classList.toggle("term-full", on);
      const b = p.querySelector(".tp-max"), t = on ? tx("Sair da tela cheia (Esc)", "Exit full screen (Esc)") : tx("Tela cheia", "Full screen");
      b.textContent = on ? "✕" : "⤢"; b.title = t; b.setAttribute("aria-label", t);
      paint(+p.dataset.i); if (on) b.focus();
    }
    ROOT.addEventListener("click", e => {
      const ab = e.target.closest("[data-aba]"); if (ab) { aba(ab.dataset.aba); return; }
      const pc = e.target.closest("[data-perp]"); if (pc) { e.preventDefault(); aba("perp", pc.dataset.perp); window.scrollTo(0, 0); return; }
      const go = e.target.closest("[data-go]");
      if (go) {                                          // ativo clicado num painel abre no PRÓXIMO painel; filtros ficam no mesmo
        e.preventDefault(); const p = go.closest(".term-panel");
        run(go.dataset.go, p ? (go.classList.contains("term-tk") && !p.classList.contains("max") ? (+p.dataset.i + 1) % 4 : +p.dataset.i) : null); return;
      }
      const lay = e.target.closest("[data-lay]"); if (lay) { PANELS = LAYOUTS[lay.dataset.lay].map(x => x.slice()); FOCUS = 0; paintAll(); save(); return; }
      const mx = e.target.closest(".tp-max"); if (mx) { const p = mx.closest(".term-panel"); tela(p, !p.classList.contains("max")); return; }
      const pn = e.target.closest(".term-panel"); if (pn) setFocus(+pn.dataset.i);
    });
    document.addEventListener("keydown", e => {
      if (!ROOT || ROOT.hidden) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
      if (e.key === "/" && !typing) { e.preventDefault(); inp.focus(); }
      else if (e.key === "Escape") { inp.blur(); const p = ROOT.querySelector(".term-panel.max"); if (p) tela(p, false); }
      else if (ABA === "painel" && e.altKey && /^[1-4]$/.test(e.key)) { e.preventDefault(); setFocus(+e.key - 1); }
    });
    clocks(); setInterval(clocks, 1000);
  }
  function clocks() {
    const el = $("#termClocks"); if (!el) return;
    const now = new Date();
    const z = (tz, l, open) => { const t = now.toLocaleTimeString("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }); return `<span class="${open ? "open" : ""}"><b>${l}</b> ${t}</span>`; };
    const hm = tz => { const p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(now);
      const g = k => (p.find(x => x.type === k) || {}).value; return { wd: g("weekday"), m: +g("hour") * 60 + +g("minute") }; };
    const b3 = hm("America/Sao_Paulo"), ny = hm("America/New_York"), wk = d => !["Sat", "Sun"].includes(d.wd);
    el.innerHTML = z("America/Sao_Paulo", "SP", wk(b3) && b3.m >= 600 && b3.m < 1075) + z("America/New_York", "NY", wk(ny) && ny.m >= 570 && ny.m < 960)
      + z("Europe/London", "LDN", false) + z("Asia/Tokyo", "TYO", false);
  }
  function setFocus(i) { FOCUS = i; ROOT.querySelectorAll(".term-panel").forEach(p => p.classList.toggle("focus", +p.dataset.i === i)); save(); }
  function status(msg, err) { const s = $("#termStatus"); if (s) { s.textContent = msg || ""; s.className = "term-status" + (err ? " err" : ""); } }
  function run(cmd, target) {
    const tok = String(cmd || "").trim().toUpperCase().split(/\s+/).filter(Boolean);
    if (!tok.length) return;
    let i = target != null ? target : FOCUS;
    const num = tok.length > 1 && /^[1-4]$/.test(tok[0]);
    if (/^[1-4]$/.test(tok[0])) { i = +tok.shift() - 1; }
    if (tok[0] === "?" || tok[0] === "AJUDA") tok[0] = "HELP";
    if (tok.includes("PERP")) { aba("perp", tok.find(x => x !== "PERP")); return; }
    if (ABA === "perp" && target == null && !num && tok.length && !tok.some(x => FN[x] && x !== "24H") && tok[0] !== "24H" && !/^(\?|AJUDA)$/.test(tok[0])) { aba("perp", tok.filter(x => x !== "24H").join(" ")); return; }   // código digitado com a aba aberta fica na aba
    if (ABA !== "painel") aba("painel");
    let fn = tok.find(x => FN[x]), rest = tok.filter(x => x !== fn);
    if (!fn) {                                           // só o ativo: reusa a função de ativo do painel ou abre o gráfico
      const cur = PANELS[i][0]; fn = FN[cur] && FN[cur].t ? cur : "GP";
    }
    if (FN[fn].t && !rest.length) rest = [PANELS[i][1] || "IBOV"];
    const antes = FN[PANELS[i][0]] && FN[PANELS[i][0]].t ? String(PANELS[i][1] || "").toUpperCase() : "", novo = rest.join(" ");
    PANELS[i] = [fn, novo];
    const ligados = [];                                   // painéis de ativo que mostravam o mesmo ativo seguem a troca (layout ATIVO)
    if (FN[fn].t && antes && novo && novo !== antes)
      PANELS.forEach((p, j) => { if (j !== i && FN[p[0]] && FN[p[0]].t && String(p[1] || "").toUpperCase() === antes) { p[1] = novo; ligados.push(j); } });
    setFocus(i); paint(i); ligados.forEach(paint); save();
    status(`${i + 1} ▸ ${fn}${rest.length ? " " + novo : ""}${ligados.length ? tx(` · painéis ${ligados.map(j => j + 1).join(", ")} também foram para ${novo}`, ` · panels ${ligados.map(j => j + 1).join(", ")} also moved to ${novo}`) : ""}`);
  }
  function paint(i) {
    const p = ROOT.querySelector(`.term-panel[data-i="${i}"]`); if (!p) return;
    const [fn, arg] = PANELS[i], f = FN[fn] || FN.HELP;
    p.querySelector(".tp-code").textContent = fn; p.querySelector(".tp-title").textContent = tx(f.n[0], f.n[1]) + (arg && !f.t ? " · " + arg : "");
    const tkf = p.querySelector(".tp-tkf"); if (tkf) { tkf.hidden = !f.t; tkf.querySelector("input").value = f.t ? (arg || "IBOV") : ""; }
    const tva = p.querySelector(".tp-tv"); if (tva) { tva.hidden = !f.t || fn === "24H"; if (f.t) tva.href = "https://www.tradingview.com/chart/?symbol=" + encodeURIComponent(tvSym(arg || "IBOV")); }
    const body = p.querySelector(".tp-body"); body.dataset.fn = fn;
    try { const r = f.run(body, arg || ""); if (r && r.catch) r.catch(e => { body.innerHTML = `<div class="term-empty">${esc(e.message || e)}</div>`; }); }
    catch (e) { body.innerHTML = `<div class="term-empty">${esc(e.message || e)}</div>`; }
  }
  const paintAll = () => { PINTADO = true; [0, 1, 2, 3].forEach(paint); setFocus(FOCUS); };

  window.S7Terminal = {
    async boot(api) {
      const first = !API; if (!first && api.lang !== API.lang) { location.reload(); return; }   // idioma trocado: remonta tudo no idioma novo (layout e aba ficam salvos)
      API = api; ROOT = $("#termRoot"); if (!ROOT) return;
      if (first) {
        let st = null; try { st = JSON.parse(LS.get("s7-term2") || "null"); } catch (e) { st = null; }
        PANELS = st && Array.isArray(st.p) && st.p.length === 4 ? st.p : LAYOUTS.QUANT.map(x => x.slice());
        FOCUS = st && st.f >= 0 && st.f < 4 ? st.f : 0;
        shell();
        if (window.S7Perp) window.S7Perp.config({ lang: API.lang, intra: () => INTRA.us });
        if (location.hash === "#perpetuos") aba("perp");
        window.addEventListener("hashchange", () => { const q = location.hash === "#perpetuos" ? "perp" : "painel"; if (q !== ABA) aba(q); });
        await loadFeeds(true); if (ABA === "painel") paintAll(); quantStrip();
        setInterval(async () => {                         // feeds próprios: a cada 5 min repinta só o que é Seven7
          await loadFeeds(true); SIGS = null; quantStrip();
          if (PINTADO) PANELS.forEach((p, i) => { if (ownPanel(p) && p[0] !== "PORT") paint(i); });
        }, 5 * 60 * 1000);
      } else {                                            // login/sessão mudou: só os painéis com dados Seven7 (não recria widgets)
        await loadFeeds(true); SIGS = null; PFA = undefined; quantStrip();
        if (PINTADO) PANELS.forEach((p, i) => { if (ownPanel(p)) paint(i); });
      }
    },
  };
  if (window.__S7_TERM_API) { const a = window.__S7_TERM_API; delete window.__S7_TERM_API; window.S7Terminal.boot(a); }
})();
