/* ============ Seven7 — contratos perpétuos 24 h (fonte: API pública da Hyperliquid) ============
   Usado pelo Terminal em dois lugares: a aba "Perpétuos 24h" (S7Perp.page) e o comando "NVDA 24H" (S7Perp.panel).
   · O navegador fala DIRETO com a Hyperliquid (REST + WebSocket). Nada passa pelo nosso servidor, e a conexão só abre
     quando a pessoa entra num desses lugares; fecha sozinha quando ninguém está olhando.
   · É preço de DERIVATIVO. Nunca entra em sinal, métrica, patrimônio ou carteira.
   · Só terminal.html tem permissão (CSP) para este endereço: ver EXTRA em seguranca_html.py. */
(function (G) {
  "use strict";
  const REST = "https://api.hyperliquid.xyz/info", WSS = "wss://api.hyperliquid.xyz/ws";
  let LANG = "pt", INTRA = () => null, NOMES = null;
  const PT = () => LANG !== "en", tx = (p, e) => (PT() ? p : e), loc = () => (PT() ? "pt-BR" : "en-US");
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = (v, d = 2) => (v == null || !isFinite(v) ? "—" : new Intl.NumberFormat(loc(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(v));
  const pct = (v, d = 2) => (v == null || !isFinite(v) ? "—" : Math.abs(v) < 0.5 / 10 ** d ? nf(0, d) + "%" : (v > 0 ? "+" : "") + nf(v, d) + "%");
  const cls = v => (v > 0 ? "up" : v < 0 ? "dn" : "");
  const casas = v => (v > 0 && isFinite(v) ? Math.min(8, Math.max(0, 4 - Math.floor(Math.log10(v)))) : 2);   // 5 algarismos, como na Hyperliquid
  const preco = v => nf(v, casas(Math.abs(v)));
  // unidade de cada contrato (descrição oficial da Hyperliquid): índice em pontos, juro e dominância em %, JPY em iene por dólar,
  // pré-IPO e os agregados de cripto em bilhões de dólares (valor total, não preço de uma ação); io:ANTH não informa a unidade
  const unid = a => (a.cat === "indices" ? "pts" : a.cat === "rates" || a.c === "para:BTCD" ? "%" : a.cat === "preipo" || a.c === "para:TOTAL2" || a.c === "para:OTHERS" ? "bi" : a.c === "io:ANTH" ? "" : a.cat === "fx" && a.n === "JPY" ? "¥" : "$");
  const cota = (a, v) => { const u = unid(a), p = preco(v); return u === "pts" ? p + tx(" pontos", " points") : u === "%" ? p + "%" : u === "bi" ? `US$ ${p}${tx(" bi", "B")}` : u === "¥" ? "¥ " + p : u ? "US$ " + p : p; };
  const curta = (a, v) => { const u = unid(a), p = preco(v); return u === "pts" ? p + " pts" : u === "%" ? p + "%" : u === "bi" ? p + tx(" bi", "B") : u === "¥" ? "¥ " + p : p; };
  const vari = a => (unid(a) === "%" ? (x => (x > 0 ? "+" : "") + nf(x, 2) + tx(" p.p.", " pp"))(Math.round((a.px - a.prev) * 100) / 100 || 0) : pct((a.px / a.prev - 1) * 100));   // o que já é % varia em pontos percentuais
  const grande = v => { if (v == null || !isFinite(v)) return "—"; const [d, s] = v >= 1e9 ? [1e9, tx(" bi", "B")] : v >= 1e6 ? [1e6, tx(" mi", "M")] : v >= 1e3 ? [1e3, tx(" mil", "K")] : [1, ""]; return nf(v / d, v / d < 10 && d > 1 ? 1 : 0) + s; };
  const TZ = "America/Sao_Paulo";
  const limpo = s => String(s || "").trim().toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");   // busca sem acento
  const PAR = { JPY: "USD/JPY", EUR: "EUR/USD", GBP: "GBP/USD" }, rot = a => (a.cat === "fx" && PAR[a.n]) || a.n;   // o contrato JPY sobe quando o DÓLAR sobe

  // ---------------- contratos ----------------
  const CATS = { crypto: ["Cripto", "Crypto"], stocks: ["Ações e ETFs", "Stocks & ETFs"], indices: ["Índices", "Indices"], commodities: ["Commodities", "Commodities"], fx: ["Moedas", "FX"], rates: ["Juros", "Rates"], preipo: ["Pré-IPO", "Pre-IPO"], outros: ["Outros", "Other"] };
  const FIXO = {   // nomes que não estão no catálogo de ativos
    SP500: ["S&P 500", "S&P 500"], XYZ100: ["100 maiores da Nasdaq", "Nasdaq's top 100"], JP225: ["Japão (225 ações)", "Japan 225"], KR200: ["Coreia (200 ações)", "Korea 200"], NIFTY: ["Índia (Nifty 50)", "India (Nifty 50)"],
    CL: ["Petróleo WTI", "WTI crude oil"], BRENTOIL: ["Petróleo Brent", "Brent crude oil"], GOLD: ["Ouro", "Gold"], SILVER: ["Prata", "Silver"], COPPER: ["Cobre", "Copper"], NATGAS: ["Gás natural", "Natural gas"],
    PLATINUM: ["Platina", "Platinum"], PALLADIUM: ["Paládio", "Palladium"], HO: ["Óleo de aquecimento", "Heating oil"], EUR: ["Euro em dólar", "Euro in US dollars"], GBP: ["Libra em dólar", "Pound in US dollars"], JPY: ["Dólar em ienes", "US dollar in yen"],
    EWZ: ["ETF de ações do Brasil", "Brazil equity ETF"], BTC: ["Bitcoin", "Bitcoin"], ETH: ["Ethereum", "Ethereum"], SOL: ["Solana", "Solana"], HYPE: ["Hyperliquid", "Hyperliquid"], XRP: ["XRP", "XRP"], BNB: ["BNB", "BNB"], DOGE: ["Dogecoin", "Dogecoin"], ADA: ["Cardano", "Cardano"],
    "2Y": ["Juro dos EUA, 2 anos", "US 2-year yield"], "10Y": ["Juro dos EUA, 10 anos", "US 10-year yield"], "30Y": ["Juro dos EUA, 30 anos", "US 30-year yield"], BTCD: ["Fatia do Bitcoin", "Bitcoin dominance"], TOTAL2: ["Cripto sem Bitcoin", "Crypto ex-Bitcoin"], OTHERS: ["Cripto fora do top 10", "Crypto ex-top 10"],
    HYPE2: ["HYPE ao quadrado", "HYPE squared"], DRV: ["Derive", "Derive"], VAR: ["Variational", "Variational"], TREAD: ["Tread.fi", "Tread.fi"],
  };
  // ações e ETFs de Nova York fora do nosso catálogo (nomes conferidos na descrição oficial de cada contrato em 01/01/2027)
  const NY = Object.fromEntries("HOOD:Robinhood|COIN:Coinbase|MSTR:Strategy|CRCL:Circle|TSM:TSMC|RIVN:Rivian|BABA:Alibaba|USAR:USA Rare Earth|CRWV:CoreWeave|URNM:ETF Sprott Uranium Miners|GME:GameStop|EWY:ETF iShares Korea|EWJ:ETF iShares Japan|HIMS:Hims & Hers|DKNG:DraftKings|LITE:Lumentum|BX:Blackstone|PURRDAT:Hyperliquid Strategies|MRVL:Marvell|RKLB:Rocket Lab|BIRD:Smartbird|DRAM:ETF Roundhill Memory|CBRS:Cerebras|EWZ:ETF iShares Brazil|ZM:Zoom|EBAY:eBay|ARM:Arm|EWT:ETF iShares Taiwan|SPCX:SpaceX|ASML:ASML|BB:BlackBerry|QNT:Quantinuum|NBIS:Nebius|WDC:Western Digital|NOK:Nokia|SMH:ETF VanEck Semiconductor|BE:Bloom Energy|STRC:Strategy (STRC)|BOT:RoboStrategy|SHAZ:SharonAI|SKHY:SK hynix (ADR)|KSTR:ETF KraneShares STAR 50|KORU:ETF Korea 3x|LYTE:ETF Roundhill Photonics|NCLD:ETF Roundhill Neocloud|SOXL:ETF Semiconductor 3x|MAGS:ETF Magnificent Seven|IREN:IREN|NET:Cloudflare|CRWD:CrowdStrike|RDDT:Reddit|AAOI:Applied Optoelectronics|MRNA:Moderna|XBI:ETF SPDR Biotech|BMNR:BitMine|SNXX:ETF Sandisk 2x|UMC:United Microelectronics|TWST:Twist Bioscience|GLW:Corning|TTWO:Take-Two|MUU:ETF Micron 2x|ANT:Anthropic|STX:Seagate|SNOW:Snowflake|SMCI:Supermicro|SOXS:ETF Semiconductor -3x|TQQQ:ETF Nasdaq 3x|RBLX:Roblox|WULF:TeraWulf|COHR:Coherent|APP:AppLovin|KRE:ETF SPDR Regional Banks|U:Unity|IONQ:IonQ|GPRO:GoPro|NVDL:ETF Nvidia 2x|LMT:Lockheed Martin|BA:Boeing|UVXY:ETF VIX 1.5x|CRDO:Credo|VST:Vistra|TER:Teradyne|CIEN:Ciena|IGV:ETF iShares Software|SOFI:SoFi|CIFR:Cipher Digital|GDX:ETF Gold Miners|ANTH:Anthropic".split("|").map(x => x.split(/:(.*)/s).slice(0, 2)));
  const FORA = { SKHX: ["SK hynix", "Coreia", "Korea"], SMSN: ["Samsung", "Coreia", "Korea"], HYUNDAI: ["Hyundai", "Coreia", "Korea"], SOFTBANK: ["SoftBank", "Japão", "Japan"], KIOXIA: ["Kioxia", "Japão", "Japan"], IBIDEN: ["Ibiden", "Japão", "Japan"], ADVANTEST: ["Advantest", "Japão", "Japan"],
    MINIMAX: ["MiniMax", "Hong Kong", "Hong Kong"], ZHIPU: ["Zhipu", "Hong Kong", "Hong Kong"], SHEIN: ["Shein", "Hong Kong", "Hong Kong"], TENCENT: ["Tencent", "Hong Kong", "Hong Kong"], XIAOMI: ["Xiaomi", "Hong Kong", "Hong Kong"], GIGADEV: ["GigaDevice", "China", "China"], CXMT: ["CXMT", "China", "China"], UNITREE: ["Unitree", "China", "China"], CAMBRICON: ["Cambricon", "China", "China"], AMEC: ["AMEC", "China", "China"],
    RELIANCE: ["Reliance", "Índia", "India"], JIO: ["Jio", "Índia", "India"] };
  const PRE = { OPENAI: "OpenAI", OAI: "OpenAI", ANDURIL: "Anduril", STRIPE: "Stripe", RAMP: "Ramp", KALSHI: "Kalshi", KLSH: "Kalshi", POLY: "Polymarket", KRAKEN: "Kraken", KRAK: "Kraken", PERP: "Perplexity", COGNITION: "Cognition", THINK: "Thinking Machines", SSI: "Safe Superintelligence", REVOLUT: "Revolut", CRUSOE: "Crusoe" };
  // ETFs que a Hyperliquid não tem, mas cujo ativo de referência ela tem: abre esse contrato e DIZ que é outro
  const IGUAL = { SPY: "xyz:SP500", IVV: "xyz:SP500", VOO: "xyz:SP500", QQQ: "xyz:XYZ100", QQQM: "xyz:XYZ100", GLD: "xyz:GOLD", IAU: "xyz:GOLD", SLV: "xyz:SILVER", USO: "xyz:CL", IBIT: "BTC", ETHA: "ETH" };
  const APELIDO = { BITCOIN: "BTC", ETHEREUM: "ETH", OURO: "xyz:GOLD", XAU: "xyz:GOLD", PRATA: "xyz:SILVER", OIL: "xyz:CL", WTI: "xyz:CL", PETROLEO: "xyz:CL", BRENT: "xyz:BRENTOIL", COBRE: "xyz:COPPER", SPX: "xyz:SP500", ES: "xyz:SP500",
    NDX: "xyz:XYZ100", NQ: "xyz:XYZ100", NKY: "xyz:JP225", EURUSD: "xyz:EUR", GBPUSD: "xyz:GBP", USDJPY: "xyz:JPY" };
  // contrato existe na Binance e não na Hyperliquid (conferido em 01/01/2027; tipo EQUITY, para não confundir com a moeda de mesmo código)
  const SO_BINANCE = ["ABBV", "ADBE", "AMGN", "ANET", "BAC", "BRK-B", "CAT", "CRM", "CSCO", "DIS", "ETN", "GS", "HD", "IWM", "JNJ", "JPM", "KO", "MCD", "MDT", "MRK", "PFE", "QQQ", "SPY", "TXN", "UBER", "UNH", "V", "WMT", "XOM"];
  const ehB3 = s => /^[A-Z]{4}\d{1,2}F?$/.test(s);

  const M = { by: new Map(), ok: 0, erro: false, cat: null, p: null, dex: null };
  // a Hyperliquid limita pedidos por minuto (HTTP 429): espera e tenta de novo sozinho, a não ser que a pessoa já tenha trocado de contrato
  async function post(body, ms, vale) {
    for (let i = 0; ; i++) {
      try { return await pede(body, ms); } catch (e) { if (e.status !== 429 || i > 3) throw e; await new Promise(r => setTimeout(r, [3000, 6000, 12000, 20000][i])); if (vale && !vale()) throw e; }
    }
  }
  async function pede(body, ms = 12000) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try { const r = await fetch(REST, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: c.signal }); if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status }); return await r.json(); }
    finally { clearTimeout(t); }
  }
  function junta(dex, r) {
    r[0].universe.forEach((u, i) => {
      const c = r[1][i]; if (!c || u.isDelisted) { M.by.delete(u.name); return; }
      const n = u.name.replace(/^\w+:/, ""), k = dex ? (M.cat[u.name] || "").toLowerCase().replace(/^stock$/, "stocks") : "crypto", cat = CATS[k] ? k : n in NY ? "stocks" : "outros";
      const px = +c.midPx || +c.markPx, a = M.by.get(u.name) || { c: u.name, n, cat, dex };
      a.px = px; a.mark = +c.markPx; a.prev = +c.prevDayPx; a.vol = +c.dayNtlVlm; a.f = +c.funding; a.oi = +c.openInterest; a.or = +c.oraclePx;
      M.by.set(u.name, a);
    });
  }
  function carrega(force) {                                 // lista inteira; no máximo um pedido por vez e um a cada 45 s
    if (M.p) return M.p;
    if (!force && M.ok && Date.now() - M.ok < 45000) return Promise.resolve(M);
    M.p = (async () => {
      try {
        if (!M.cat) { const [c, d] = await Promise.all([post({ type: "perpCategories" }), post({ type: "perpDexs" })]); M.cat = Object.fromEntries(c); M.dex = d.map(x => (x ? { k: x.name, n: x.fullName || x.name } : { k: "", n: "Hyperliquid" })); }
        // todos os mercados da Hyperliquid (o principal e os criados por terceiros); mercado vazio sai da próxima leitura
        const rs = await Promise.allSettled(M.dex.map(d => post(d.k ? { type: "metaAndAssetCtxs", dex: d.k } : { type: "metaAndAssetCtxs" }, d.k && d.k !== "xyz" ? 6000 : 12000)));
        const ruim = rs.find((r, i) => r.status === "rejected" && (M.dex[i].k === "" || M.dex[i].k === "xyz")); if (ruim) throw ruim.reason;
        rs.forEach((r, i) => { if (r.status === "fulfilled") junta(M.dex[i].k, r.value); });
        M.dex = M.dex.filter((d, i) => rs[i].status === "rejected" || rs[i].value[0].universe.some(u => !u.isDelisted)); M.ok = Date.now(); M.erro = false;
      } catch (e) { M.erro = true; if (!M.ok) throw e; }
      finally { M.p = null; }
      return M;
    })();
    return M.p;
  }
  async function nomes() {
    if (!NOMES) NOMES = fetch("data/nomes_ativos.json?d=" + new Date().toISOString().slice(0, 10)).then(r => r.json()).then(d => new Map(d.itens.map(x => [x.s, x]))).catch(() => { NOMES = null; return new Map(); });
    return NOMES;
  }
  let NM = new Map();
  const ehAcaoUS = a => a.cat === "stocks" && (/_us$/.test((NM.get(a.n) || {}).c || "") || a.n in NY);
  const ehNY = a => ehAcaoUS(a) || a.n === "SP500" || a.n === "XYZ100";
  const ehBR = s => { if (ehB3(s) || /^(IBOV|IBOVESPA|B3|BOVESPA|IFIX|SMLL|WIN|DOL|MINI ?INDICE|MINI ?DOLAR)$/.test(s)) return true; for (const x of NM.values()) if (/_br$/.test(x.c || "") && s.length > 3 && limpo(x.n).startsWith(s)) return true; return false; };
  const merc = a => (a.dex && a.dex !== "xyz" ? ((M.dex || []).find(d => d.k === a.dex) || { n: a.dex }).n : "");   // mercados menores repetem ativos: mostrar de qual é
  const nome = a => { if (a.cat === "preipo") return PRE[a.n] || ""; const f = FIXO[a.n]; if (f) return tx(f[0], f[1]); const n = a.cat === "stocks" ? NM.get(a.n) : a.cat === "crypto" ? NM.get(a.n + "-USD") : null; return n ? n.n : a.cat !== "stocks" ? "" : a.n in NY ? NY[a.n] : a.n in FORA ? `${FORA[a.n][0]} (${tx(FORA[a.n][1], FORA[a.n][2])})` : ""; };
  function acha(txt) {                                      // "NVDA", "BTC-USD", "xyz:GOLD", "ouro" → código da Hyperliquid (ou null)
    let s = String(txt || "").trim(); if (s.includes(":") && M.by.has(s)) return s;
    s = limpo(s).replace(/^(XYZ|HYPERLIQUID|BINANCE|BITSTAMP|NASDAQ|NYSE|AMEX):/, "").replace(/(USDC|USDT)?\.P$/, "").replace(/-USD$/, "");
    for (const m of [APELIDO, IGUAL]) if (m[s] && M.by.has(m[s])) return m[s];
    const em = () => (M.by.has("xyz:" + s) ? "xyz:" + s : ([...M.by.values()].filter(a => a.dex && a.n === s).sort((a, b) => b.vol - a.vol)[0] || { c: null }).c);   // o mercado principal de ações primeiro; depois, o de maior volume
    if (/_us$/.test((NM.get(s) || {}).c || "") || s in NY) return em();   // ação nossa nunca vira moeda de mesmo código
    return M.by.has(s) ? s : em();
  }
  async function resolve(txt) {
    const s = String(txt || "").trim().toUpperCase();
    if (ehB3(s)) return { b3: s };
    NM = await nomes(); await carrega();
    const c = acha(s); if (c) return { hl: c, de: IGUAL[s] === c ? s : "" };
    return { nada: s, bin: SO_BINANCE.includes(s) ? s.replace(/[.-]/g, "") : "" };
  }

  // ---------------- pregão de Nova York (para mostrar quando só o contrato negocia) ----------------
  const FERIADO = new Set("2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26 2026-12-25 2027-01-01 2027-01-18 2027-02-15 2027-03-26 2027-05-31 2027-06-18 2027-07-05 2027-09-06 2027-11-25 2027-12-24".split(" "));
  const MEIO = new Set(["2026-11-27", "2026-12-24", "2027-11-26"]);
  const NYF = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" });
  function pregao(t, dur = 0) {                             // true se [t, t+dur] toca o pregão regular de NY
    const p = {}; NYF.formatToParts(t).forEach(x => { p[x.type] = x.value; });
    const d = `${p.year}-${p.month}-${p.day}`; if (p.weekday === "Sat" || p.weekday === "Sun" || FERIADO.has(d)) return false;
    const m = +p.hour * 60 + +p.minute, fim = MEIO.has(d) ? 780 : 960; return m < fim && m + dur / 60000 > 570 - (dur ? 0 : 1);
  }

  // ---------------- conexão única, com reconexão ----------------
  const C = { ws: null, subs: new Map(), last: 0, tent: 0, prox: 0, ping: 0, sobra: 0, oculto: 0, abriu: 0, ouvintes: new Set(), timer: null };
  const chave = s => JSON.stringify(s);
  function assina(sub, cb) {
    const k = chave(sub); let e = C.subs.get(k);
    if (!e) { e = { sub, cbs: new Set() }; C.subs.set(k, e); if (C.ws && C.ws.readyState === 1) C.ws.send(JSON.stringify({ method: "subscribe", subscription: sub })); }
    e.cbs.add(cb); liga();
    return () => { e.cbs.delete(cb); if (!e.cbs.size && C.subs.get(k) === e) { C.subs.delete(k); if (C.ws && C.ws.readyState === 1) C.ws.send(JSON.stringify({ method: "unsubscribe", subscription: sub })); } };
  }
  const vivo = () => !!(C.ws && C.ws.readyState === 1 && C.last && Date.now() - C.last < 8000);
  const avisa = ev => C.ouvintes.forEach(f => { try { f(ev); } catch (e) { /* uma tela com erro não derruba as outras */ } });
  function liga() {
    if (!C.timer) C.timer = setInterval(vigia, 1000);
    if (C.ws || Date.now() < C.prox || (document.hidden && C.oculto)) return;
    let ws; try { ws = new WebSocket(WSS); } catch (e) { caiu(); return; }
    C.ws = ws; C.ini = Date.now();
    ws.onopen = () => { if (C.ws !== ws) return; C.last = C.ping = Date.now(); C.subs.forEach(e => ws.send(JSON.stringify({ method: "subscribe", subscription: e.sub }))); const re = C.abriu++ > 0; avisa(re ? "voltou" : "abriu"); };
    ws.onmessage = m => {
      if (C.ws !== ws) return; C.last = Date.now(); let d; try { d = JSON.parse(m.data); } catch (e) { return; }
      if (d.channel === "subscriptionResponse") { C.tent = 0; return; }
      const x = d.data; if (x == null) return;
      C.subs.forEach(e => { const s = e.sub; if (s.type !== d.channel) return; if (s.coin && s.coin !== (x.coin || x.s)) return; if (s.interval && s.interval !== x.i) return; e.cbs.forEach(f => f(x)); });
    };
    ws.onclose = () => { if (C.ws === ws) caiu(); };
  }
  function caiu() { const w = C.ws; C.ws = null; if (w) { w.onclose = w.onmessage = null; try { w.close(); } catch (e) { /* já fechada */ } } C.tent++; C.prox = Date.now() + Math.min(30000, 1000 * 2 ** Math.min(C.tent - 1, 5)) * (0.7 + Math.random() * 0.6); avisa("caiu"); }
  function desliga() { const w = C.ws; C.ws = null; if (w) { w.onclose = w.onmessage = null; try { w.close(); } catch (e) { /* já fechada */ } } }
  function vigia() {
    const t = Date.now();
    TELAS.forEach(v => { if (!v.raiz.isConnected) v.fecha(); else v.tique(t); });
    if (!C.subs.size) { if (!C.sobra) C.sobra = t; if (t - C.sobra > 8000) { desliga(); clearInterval(C.timer); C.timer = null; C.sobra = 0; } return; }
    C.sobra = 0;
    if (document.hidden) { if (!C.oculto) C.oculto = t; if (t - C.oculto > 60000) { desliga(); return; } } else C.oculto = 0;
    const w = C.ws; if (!w) { liga(); return; }
    if (w.readyState === 0) { if (t - C.ini > 12000) caiu(); return; }
    if (w.readyState === 1 && t - C.ping > 20000) { C.ping = t; w.send('{"method":"ping"}'); }
    if (t - C.last > 30000) caiu();
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && C.subs.size) { C.oculto = 0; C.prox = 0; liga(); } });

  // preços de todos os contratos ao vivo (mensagens comprimidas; navegador antigo cai na lista a cada 10 s)
  const podeZip = (() => { try { return !!new DecompressionStream("deflate-raw"); } catch (e) { return false; } })();
  let fila = Promise.resolve();
  async function abreZip(b64) { const by = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); return JSON.parse(await new Response(new Blob([by]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()); }
  const precosVivos = cb => assina({ type: "fastAssetCtxs" }, x => { fila = fila.then(async () => {
    const d = typeof x === "string" ? await abreZip(x) : x, mud = [];
    for (const k in d) { const a = M.by.get(k), v = +(d[k].midPx || d[k].markPx); if (a && v) { a.px = v; if (d[k].markPx) a.mark = +d[k].markPx; mud.push(k); } }
    if (mud.length) cb(mud); }).catch(() => { /* quadro corrompido: o próximo corrige */ }); });

  // ---------------- gráfico de velas (canvas) ----------------
  const INTER = { "1m": 6e4, "5m": 3e5, "15m": 9e5, "1h": 36e5, "4h": 144e5, "1d": 864e5 };
  const VELAS = new Map();                                  // cache curto: trocar de intervalo e voltar não repete o pedido
  async function velas(coin, iv, force, vale) {
    const k = coin + "|" + iv, c = VELAS.get(k); if (!force && c && Date.now() - c.t < 30000) return c.v;
    const fim = Date.now() + 60000, r = await post({ type: "candleSnapshot", req: { coin, interval: iv, startTime: fim - INTER[iv] * 600, endTime: fim } }, 12000, vale);
    const v = (r || []).map(vela); VELAS.set(k, { t: Date.now(), v }); if (VELAS.size > 24) VELAS.delete(VELAS.keys().next().value); return v;
  }
  const vela = x => ({ t: x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v });
  function encaixa(v, n) {                                  // põe a vela ao vivo na série (atualiza a última ou acrescenta)
    const u = v[v.length - 1]; if (!u || n.t > u.t) { v.push(n); return 1; }
    for (let i = v.length - 1; i >= 0 && v[i].t >= n.t; i--) if (v[i].t === n.t) { v[i] = n; return 0; } return 0;
  }
  const passo = (r, n) => { const b = r / n, p = 10 ** Math.floor(Math.log10(b)), m = b / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
  const fH = new Map(); const quando = (t, o, utc) => { const k = JSON.stringify(o) + utc + LANG; if (!fH.has(k)) fH.set(k, new Intl.DateTimeFormat(PT() ? "pt-BR" : "en-GB", { timeZone: utc ? "UTC" : TZ, ...o })); return fH.get(k).format(t); };
  function Grafico(caixa, leitura) {
    caixa.innerHTML = `<canvas tabindex="0" role="img"></canvas>`;
    const cv = caixa.firstChild, g = cv.getContext("2d"), css = getComputedStyle(document.body), cor = n => css.getPropertyValue(n).trim() || "#888";
    const K = { up: cor("--t-up"), dn: cor("--t-dn"), dim: cor("--t-dim"), ink: cor("--t-ink"), amb: cor("--t-amber"), fundo: cor("--t-panel") };
    let D = [], iv = "1h", vis = 120, off = 0, mira = null, sombra = false, W = 0, H = 0, pend = 0, arr = null;
    const AX = 66, AY = 22;
    const pede = () => { if (!pend) pend = requestAnimationFrame(() => { pend = 0; pinta(); }); };
    const ro = new ResizeObserver(() => { const r = caixa.getBoundingClientRect(), q = Math.min(3, window.devicePixelRatio || 1); W = Math.round(r.width); H = Math.round(r.height); cv.width = W * q; cv.height = H * q; cv.style.width = W + "px"; cv.style.height = H + "px"; g.setTransform(q, 0, 0, q, 0, 0); pinta(); });
    ro.observe(caixa);
    const faixa = () => { const n = Math.min(vis, D.length), fim = Math.max(n, D.length - Math.round(off)); return [Math.max(0, fim - n), fim]; };
    const larg = () => (W - AX) / Math.max(1, Math.min(vis, Math.max(D.length, 20)));
    function pinta() {
      if (W < 40 || H < 40) return; g.clearRect(0, 0, W, H); if (!D.length) return;
      const [i0, i1] = faixa(), w = larg(), pw = W - AX, hv = Math.round((H - AY) * 0.16), hp = H - AY - hv - 6, S = D.slice(i0, i1);
      let lo = Infinity, hi = -Infinity, mv = 0; S.forEach(c => { lo = Math.min(lo, c.l); hi = Math.max(hi, c.h); mv = Math.max(mv, c.v); });
      const fg = (hi - lo || hi * 0.002) * 0.07; lo -= fg; hi += fg;
      const y = v => 6 + (hi - v) / (hi - lo) * (hp - 12), x = i => (i - i0 + 0.5) * w;
      g.font = "11px ui-monospace,Menlo,Consolas,monospace"; g.textBaseline = "middle";
      if (sombra) { g.fillStyle = "rgba(76,195,255,.07)"; let a = -1; S.forEach((c, j) => { if (c.ab === undefined) c.ab = pregao(c.t, INTER[iv]); if (!c.ab && a < 0) a = j; if ((c.ab || j === S.length - 1) && a >= 0) { const b = c.ab ? j : j + 1; g.fillRect(a * w, 0, (b - a) * w, H - AY); a = -1; } }); }
      // grade e eixo de preço
      const st = passo(hi - lo, Math.max(3, Math.round(hp / 60))), dec = Math.max(0, Math.min(8, Math.ceil(-Math.log10(st) + 0.001) + (String(st).includes("25") ? 1 : 0)));
      const yU = y(D[D.length - 1].c); g.textAlign = "left"; for (let v = Math.ceil(lo / st) * st; v < hi; v += st) { const yy = Math.round(y(v)) + 0.5; g.strokeStyle = "rgba(255,255,255,.055)"; g.beginPath(); g.moveTo(0, yy); g.lineTo(pw, yy); g.stroke(); g.fillStyle = K.dim; if (Math.abs(yy - yU) > 15) g.fillText(nf(v, dec), pw + 6, yy); }
      // eixo do tempo
      const cada = Math.max(1, Math.ceil(92 / w)), largo = iv === "1d", dia = c => quando(c.t, { day: "2-digit", month: "2-digit" }, largo); let ult = "", fx = -99;
      g.textAlign = "center"; for (let i = Math.ceil(i0 / cada) * cada; i < i1; i += cada) { const X = x(i); if (X < 30 || X > pw - 24 || X - fx < 60) continue; const d = dia(D[i]); g.fillStyle = K.dim; g.fillText(largo ? quando(D[i].t, { day: "2-digit", month: "2-digit", year: "2-digit" }, true) : d !== ult ? d + " " + quando(D[i].t, { hour: "2-digit", minute: "2-digit" }) : quando(D[i].t, { hour: "2-digit", minute: "2-digit" }), X, H - AY / 2); ult = d; fx = X + (d !== ult ? 30 : 0); }
      // velas: alta vazada, baixa cheia (não depende só da cor)
      const b = Math.max(1, Math.min(13, Math.floor(w * 0.68)));
      S.forEach((c, j) => { const X = Math.round((j + 0.5) * w), a = c.c >= c.o, k = a ? K.up : K.dn, yo = y(c.o), yc = y(c.c), t = Math.min(yo, yc), h = Math.max(1, Math.abs(yo - yc));
        g.strokeStyle = g.fillStyle = k; g.beginPath(); g.moveTo(X + 0.5, y(c.h)); g.lineTo(X + 0.5, t); g.moveTo(X + 0.5, t + h); g.lineTo(X + 0.5, y(c.l)); g.stroke();
        if (b < 3 || !a) g.fillRect(X - (b >> 1), t, b, h); else g.strokeRect(X - (b >> 1) + 0.5, t + 0.5, b - 1, Math.max(0.5, h - 1));
        if (mv) { g.globalAlpha = 0.38; const hh = c.v / mv * hv; g.fillRect(X - (b >> 1), H - AY - hh, b, hh); g.globalAlpha = 1; } });
      // último preço
      const u = D[D.length - 1], yu = y(u.c); if (yu > 0 && yu < hp) { const k = u.c >= u.o ? K.up : K.dn; g.strokeStyle = k; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(0, yu); g.lineTo(pw, yu); g.stroke(); g.setLineDash([]); g.fillStyle = k; g.fillRect(pw, yu - 9, AX, 18); g.fillStyle = "#000"; g.textAlign = "left"; g.font = "700 11px ui-monospace,Menlo,Consolas,monospace"; g.fillText(preco(u.c), pw + 6, yu); g.font = "11px ui-monospace,Menlo,Consolas,monospace"; }
      g.textAlign = "left"; g.fillStyle = "rgba(255,255,255,.30)"; g.fillText(tx("Contrato perpétuo · Hyperliquid", "Perpetual contract · Hyperliquid"), 8, H - AY - hv - 12);
      // mira
      if (mira != null) { const i = Math.max(i0, Math.min(i1 - 1, mira)), X = Math.round(x(i)) + 0.5; g.strokeStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.moveTo(X, 0); g.lineTo(X, H - AY); g.stroke(); ler(D[i]); } else ler(u);
    }
    function ler(c) {
      const q = iv === "1d" ? quando(c.t, { day: "2-digit", month: "2-digit", year: "numeric" }, true) : quando(c.t, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      leitura.innerHTML = `<span>${q}</span><span>${tx("Abre", "O")} <b>${preco(c.o)}</b></span><span>${tx("Máx", "H")} <b>${preco(c.h)}</b></span><span>${tx("Mín", "L")} <b>${preco(c.l)}</b></span><span>${tx("Fecha", "C")} <b class="${cls(c.c - c.o)}">${preco(c.c)}</b></span><span>Vol <b>US$ ${grande(c.v * c.c)}</b></span>`;
    }
    const idx = e => { const r = cv.getBoundingClientRect(); return faixa()[0] + Math.floor((e.clientX - r.left) / larg()); };
    const limita = () => { off = Math.max(0, Math.min(Math.max(0, D.length - vis), off)); };
    const zoom = f => { vis = Math.round(Math.max(20, Math.min(600, D.length || 600, vis * f))); limita(); pede(); };
    cv.onpointerdown = e => { arr = { x: e.clientX, off, m: false }; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ponteiro já solto */ } };
    cv.onpointermove = e => { if (arr) { const d = e.clientX - arr.x; if (Math.abs(d) > 4) arr.m = true; if (arr.m) { off = arr.off + d / larg(); limita(); mira = null; pede(); return; } } mira = idx(e); pede(); };
    cv.onpointerup = e => { const a = arr; arr = null; if (a && !a.m) { mira = idx(e); pede(); } }; cv.onpointercancel = () => { arr = null; };
    cv.onpointerleave = e => { if (e.pointerType === "mouse") { mira = null; pede(); } };
    cv.addEventListener("wheel", e => { if (document.activeElement !== cv && !e.ctrlKey) return; e.preventDefault(); zoom(e.deltaY > 0 ? 1.15 : 0.87); }, { passive: false });   // só com o gráfico clicado: não prende a rolagem da página
    cv.onkeydown = e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); mira = Math.max(0, Math.min(D.length - 1, (mira == null ? D.length - 1 : mira) + k)); const [a, b] = faixa(); if (mira < a) off += a - mira; if (mira >= b) off -= mira - b + 1; limita(); pede(); } else if (e.key === "+" || e.key === "=") zoom(0.8); else if (e.key === "-") zoom(1.25); };
    cv.onblur = () => { mira = null; pede(); };
    return { zoom, dados(v, i, s, rot) { const novo = i !== iv || D !== v; D = v; iv = i; sombra = s; if (novo) { off = 0; mira = null; vis = Math.min((W || caixa.clientWidth) < 520 ? 60 : 120, Math.max(20, v.length)); } cv.setAttribute("aria-label", rot); pede(); }, mais(n) { if (encaixa(D, n) && off > 0) off += 1; pede(); }, limpa() { D = []; leitura.innerHTML = ""; pede(); }, fecha() { ro.disconnect(); } };
  }

  // ---------------- detalhe de um contrato (usado na aba e no painel) ----------------
  const TELAS = new Set();
  const FH = new Map();
  async function funding7(coin) {
    const c = FH.get(coin); if (c && Date.now() - c.t < 6e5) return c.v;
    const v = (await post({ type: "fundingHistory", coin, startTime: Date.now() - 7 * 864e5 })).map(x => ({ t: x.time, r: +x.fundingRate * 100 })); FH.set(coin, { t: Date.now(), v }); return v;
  }
  const aviso = de => (de ? tx(`A Hyperliquid não tem contrato de <b>${esc(de)}</b>. Este é o contrato ${/^(SPY|IVV|VOO|QQQ|QQQM)$/.test(de) ? "do índice que ele segue" : "do ativo que ele acompanha"}, e o preço está em outra escala.`, `Hyperliquid has no <b>${esc(de)}</b> contract. This is the contract on ${/^(SPY|IVV|VOO|QQQ|QQQM)$/.test(de) ? "the index it tracks" : "the asset it follows"}, and the price is on a different scale.`) : "");
  const sinal = c => `<span class="pp-selo">${tx("PERPÉTUO", "PERPETUAL")}</span><span class="pp-nome">${esc(c)}</span>`;
  const estado = () => { const s = C.last ? Math.round((Date.now() - C.last) / 1000) : 0;
    return vivo() ? ["ok", tx("Ao vivo", "Live")] : C.ws && C.ws.readyState === 1 && s >= 8 ? ["at", tx(`Sem atualização há ${s} s`, `No update for ${s}s`)] : C.abriu ? ["at", tx("Reconectando… preço parado", "Reconnecting… price frozen")] : C.tent > 2 ? ["al", tx("Sem conexão com a Hyperliquid", "No connection to Hyperliquid")] : ["at", tx("Conectando…", "Connecting…")]; };
  function Detalhe(raiz, coin0, op) {
    let coin = null, iv = op.iv || "1h", solta = [], morto = false, ped = 0, G1 = null, V = null, ult = null;
    raiz.innerHTML = `<div class="pp-det${op.compacto ? " mini" : ""}">
      <div class="pp-cab"><div class="pp-tit"></div><div class="pp-px"><b class="pp-v">—</b> <span class="pp-ch"></span></div><span class="pp-st" role="status"></span></div>
      <div class="pp-igual" hidden></div><div class="pp-alerta" hidden></div><div class="pp-obs"></div>
      <div class="pp-ferr"><div class="pp-ivs" role="group" aria-label="${tx("Intervalo", "Interval")}">${Object.keys(INTER).map(k => `<button class="term-chip" data-iv="${k}" aria-pressed="false">${k === "1d" ? tx("1 dia", "1D") : k.replace("m", " min").replace("h", " h")}</button>`).join("")}</div>
        <div class="pp-zm"><button class="term-chip" data-z="0.75" aria-label="${tx("Aproximar", "Zoom in")}">+</button><button class="term-chip" data-z="1.33" aria-label="${tx("Afastar", "Zoom out")}">−</button></div><div class="pp-ler"></div></div>
      <div class="pp-graf"></div><div class="pp-leg"></div><dl class="pp-kpi"></dl>${op.compacto ? `<p class="term-foot">${op.rodape || ""}</p>` : `<div class="pp-fund"></div>`}</div>`;
    const corpo = raiz.firstElementChild, q = s => corpo.querySelector(s), A = () => M.by.get(coin);   // preso ao próprio corpo: se o painel trocar de conteúdo, não escreve no novo
    G1 = Grafico(q(".pp-graf"), q(".pp-ler"));
    corpo.querySelectorAll("[data-iv]").forEach(b => b.onclick = () => { iv = b.dataset.iv; if (op.aoIv) op.aoIv(iv); abreVelas(); });
    corpo.querySelectorAll("[data-z]").forEach(b => b.onclick = () => G1.zoom(+b.dataset.z));
    let antes = null;
    function pxs() {
      const a = A(); if (!a) return; const e = q(".pp-v"), d = (a.px / a.prev - 1) * 100;
      if (antes != null && a.px !== antes) { e.classList.remove("sobe", "desce"); void e.offsetWidth; e.classList.add(a.px > antes ? "sobe" : "desce"); } antes = a.px;
      e.textContent = cota(a, a.px); const c = q(".pp-ch"); c.className = "pp-ch " + cls(d); c.textContent = vari(a) + tx(" em 24 h", " in 24h");
    }
    function kpis() {
      const a = A(); if (!a) return; const pr = (a.px / a.or - 1) * 100, r = 3600 - Math.floor(Date.now() / 1000) % 3600, paga = Math.abs(a.f) < 5e-7 ? tx("agora, ninguém paga", "right now, no one pays") : a.f > 0 ? tx("agora, comprados pagam aos vendidos", "right now, longs pay shorts") : tx("agora, vendidos pagam aos comprados", "right now, shorts pay longs");
      const it = [[op.compacto ? tx("Referência", "Reference") : tx("Referência da Hyperliquid", "Hyperliquid reference"), cota(a, a.or), a.cat === "preipo" ? tx(`empresa fora da bolsa; contrato ${pct(pr)}`, `company not listed; contract ${pct(pr)}`) : a.cat === "rates" ? tx(`não é a taxa oficial; contrato ${pct(pr)}`, `not the official yield; contract ${pct(pr)}`) : a.cat === "crypto" ? tx(`contrato ${pct(pr)} em relação a ela`, `contract ${pct(pr)} versus it`) : a.cat === "fx" ? tx(`não é a cotação oficial do câmbio; contrato ${pct(pr)}`, `not the official exchange rate; contract ${pct(pr)}`) : tx(`não é o preço da bolsa; contrato ${pct(pr)}`, `not the exchange price; contract ${pct(pr)}`), tx("Média de preços de mercado (oráculo) que serve de âncora ao contrato", "Market price feed (oracle) the contract is anchored to")],
        [tx("Funding por hora", "Hourly funding"), nf(Math.abs(a.f) * 100, 4) + "%", paga, tx("Taxa que um lado paga ao outro a cada hora, para manter o contrato perto da referência", "Fee one side pays the other every hour to keep the contract close to the reference")],
        [tx("Próxima cobrança", "Next charge"), `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`, tx("a cada hora cheia", "on the hour"), ""],
        [tx("Contratos em aberto", "Open interest"), "US$ " + grande(a.oi * a.px), tx("posições que ainda não foram encerradas", "positions still open"), ""],
        [tx("Volume em 24 h", "24h volume"), "US$ " + grande(a.vol), tx("negociado no contrato", "traded in the contract"), ""]];
      const el = q(".pp-kpi"); if (!el.children.length) el.innerHTML = it.map(x => `<div title="${esc(x[3])}"><dt>${x[0]}</dt><dd><b></b><small></small></dd></div>`).join("");
      it.forEach((x, i) => { const d = el.children[i]; d.querySelector("b").textContent = x[1]; d.querySelector("small").textContent = x[2]; });
    }
    const parado = () => ult && Date.now() - ult.t > 15 * 6e4;
    function alerta() {                                    // pouca negociação: o número grande é cotação (meio entre compra e venda), não negócio
      const a = A(), e = q(".pp-alerta"); if (!a) return; const pouco = a.vol < 1e6, d = ult && Date.now() - ult.t > 72e6;
      e.hidden = !pouco && !parado(); if (e.hidden) { e.textContent = ""; return; }
      e.innerHTML = (pouco ? tx(`Pouca negociação: só US$ ${grande(a.vol)} em 24 h. Preço menos confiável. `, `Thin trading: only US$ ${grande(a.vol)} in 24h. Less reliable price. `) : "")
        + (parado() ? tx(`Último negócio: ${quando(ult.t, d ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" } : { hour: "2-digit", minute: "2-digit" })}, a <b>${cota(a, ult.p)}</b>. O preço acima é o meio entre as ofertas de compra e venda.`, `Last trade: ${quando(ult.t, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}, at <b>${cota(a, ult.p)}</b>. The price above is the midpoint between buy and sell offers.`) : "");
    }
    function status() { let [k, t] = estado(); if (k === "ok" && parado()) [k, t] = ["at", tx(`Sem negócios desde ${quando(ult.t, { hour: "2-digit", minute: "2-digit" })}`, `No trades since ${quando(ult.t, { hour: "2-digit", minute: "2-digit" })}`)]; const e = q(".pp-st"); if (e.dataset.k !== k + t) { e.dataset.k = k + t; e.className = "pp-st " + k; e.textContent = t; } raiz.firstElementChild.classList.toggle("parado", estado()[0] !== "ok" && C.abriu > 0); }
    function obs() {
      const a = A(), us = ehNY(a), ab = us && pregao(Date.now()), I = us && INTRA(), c = I && I.quotes && I.quotes[a.n], h = c && I.asof_local;
      const ht = (a.cat === "preipo" ? `<span>${tx("Empresa <b>fora da bolsa</b>: não existe preço oficial. O contrato acompanha uma estimativa do valor total da empresa, em bilhões de dólares.", "Company <b>not listed</b>: there is no official price. The contract follows an estimate of the company's total value, in billions of dollars.")}</span>` : "") + (merc(a) ? `<span>${tx("Contrato do mercado", "Contract from the")} <b>${esc(merc(a))}</b>${tx(", menor, dentro da Hyperliquid.", " market, a smaller one inside Hyperliquid.")}</span>` : "") + (us ? `<span class="${ab ? "" : "fech"}">${ab ? tx("Bolsa de Nova York aberta.", "New York market open.") : tx("Bolsa de Nova York fechada: só o contrato está negociando.", "New York market closed: only the contract is trading.")}</span>` : "")
        + (c ? `<span>${tx("Última cotação da ação que temos", "Our latest quote for the stock itself")}: <b>US$ ${nf(c.last)}</b> (${h.slice(8, 10)}/${h.slice(5, 7)} ${h.slice(11)} NY, ${tx("15 min de atraso", "15-min delay")})${ab || Math.abs(a.px / c.last - 1) > 0.25 ? "" : tx(`. O contrato está <b>${pct((a.px / c.last - 1) * 100)}</b> em relação a ela.`, `. The contract is <b>${pct((a.px / c.last - 1) * 100)}</b> versus it.`)}</span>` : "");
      const ob = q(".pp-obs"); if (ob._h !== ht) { ob._h = ht; ob.innerHTML = ht; }
    }
    async function abreVelas(quieto) {
      const k = ++ped, co = coin, i = iv, a = A(); corpo.querySelectorAll("[data-iv]").forEach(b => { b.classList.toggle("on", b.dataset.iv === iv); b.setAttribute("aria-pressed", b.dataset.iv === iv); });
      if (solta.v) solta.v(); let fica = [];
      const rec = x => { if (x.n && co === coin && V && (!ult || +x.c !== ult.p || x.n !== ult.n)) { ult = { t: Math.min(Date.now(), x.T), p: +x.c, n: x.n }; alerta(); } if (V && k === ped) G1.mais(vela(x)); else fica.push(vela(x)); };
      solta.v = assina({ type: "candle", coin: co, interval: i }, rec);
      const cx = q(".pp-graf"); if (!quieto) { V = null; G1.limpa(); cx.classList.add("carrega"); } cx.querySelectorAll(".pp-erro").forEach(x => x.remove());
      try {
        const v = (await velas(co, i, quieto, () => !morto && k === ped)).slice(); if (morto || k !== ped) return; fica.forEach(n => encaixa(v, n)); V = v;
        const sm = ehNY(a) && INTER[i] <= 36e5; G1.dados(v, i, sm, tx(`Gráfico de velas do contrato perpétuo de ${rot(a)}`, `Candlestick chart of the ${rot(a)} perpetual contract`));
        q(".pp-leg").innerHTML = `<span>${tx("Verde vazada: alta. Vermelha cheia: baixa.", "Hollow green: up. Filled red: down.")}</span>${sm ? `<span><i class="pp-sb"></i>${tx("bolsa de NY fechada", "NY market closed")}</span>` : ""}<span>${i === "1d" ? tx("o dia fecha às 21h de Brasília", "day closes at 00:00 UTC") : tx("horário de Brasília", "São Paulo time")}</span>`;
        if (!v.length) cx.insertAdjacentHTML("beforeend", `<div class="pp-erro">${tx("Ainda não há negócios neste intervalo.", "No trades in this interval yet.")}</div>`);
      } catch (e) { if (morto || k !== ped || quieto) return; cx.insertAdjacentHTML("beforeend", `<div class="pp-erro">${tx("Não consegui carregar o gráfico agora.", "Could not load the chart right now.")} <button class="term-chip on">${tx("Tentar de novo", "Try again")}</button></div>`); cx.querySelector(".pp-erro button").onclick = () => abreVelas(); }
      finally { if (k === ped) cx.classList.remove("carrega"); }
    }
    async function fund() {
      const el = q(".pp-fund"); if (!el) return; const co = coin; el.innerHTML = "";
      try { const v = await funding7(co); if (morto || co !== coin || v.length < 2) return; const s = v.reduce((t, x) => t + x.r, 0), mx = Math.max(...v.map(x => Math.abs(x.r))) || 1, w = 1000 / v.length, neg = Math.min(0, ...v.map(x => x.r)), pos = Math.max(0, ...v.map(x => x.r)), T = pos - neg || 1, y0 = pos / T * 100;
        el.innerHTML = `<div class="term-sub">${tx("Funding dos últimos 7 dias", "Funding over the last 7 days")}</div><p>${s >= 0 ? tx(`Em 7 dias, quem ficou <b>comprado</b> (ganha se o preço sobe) pagou`, `Over 7 days, staying <b>long</b> (gains if the price rises) cost`) : tx(`Em 7 dias, quem ficou <b>vendido</b> (ganha se o preço cai) pagou`, `Over 7 days, staying <b>short</b> (gains if the price falls) cost`)} <b>${nf(Math.abs(s), 3)}%</b> ${tx("do valor da posição.", "of the position value.")} <span class="term-dim pp-fl">${tx("Passe o mouse ou toque nas barras.", "Hover or tap the bars.")}</span></p>
          <div class="pp-fb"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label="${tx("Funding por hora nos últimos 7 dias", "Hourly funding, last 7 days")}">${v.map((x, i) => { const h = Math.max(0.8, Math.abs(x.r) / T * 100); return `<rect x="${(i * w + w * 0.12).toFixed(2)}" width="${(w * 0.76).toFixed(2)}" y="${(x.r >= 0 ? y0 - h : y0).toFixed(2)}" height="${h.toFixed(2)}" class="${x.r >= 0 ? "p" : "n"}"/>`; }).join("")}<line x1="0" x2="1000" y1="${y0}" y2="${y0}"/></svg>
          ${pos ? `<span class="y" style="top:0">${pct(pos, 4)}</span>` : ""}${neg ? `<span class="y" style="bottom:0">${pct(neg, 4)}</span>` : ""}</div><div class="pp-fx"><span>${quando(v[0].t, { day: "2-digit", month: "2-digit" })}</span><span>${tx("azul, acima da linha: comprados pagam · laranja, abaixo: vendidos pagam", "blue, above the line: longs pay · orange, below: shorts pay")}</span><span>${quando(v[v.length - 1].t, { day: "2-digit", month: "2-digit" })}</span></div>`;
        const b = el.querySelector(".pp-fb"), r = el.querySelectorAll("rect"); let on = null; b.onpointermove = b.onpointerdown = e => { const z = b.getBoundingClientRect(), i = Math.max(0, Math.min(v.length - 1, Math.floor((e.clientX - z.left) / z.width * v.length))); if (on) on.classList.remove("on"); on = r[i]; on.classList.add("on"); el.querySelector(".pp-fl").textContent = `${quando(v[i].t, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}: ${pct(v[i].r, 4)}`; };
      } catch (e) { el.innerHTML = ""; }
    }
    function troca(c, de) {
      const a = M.by.get(c); if (!a) return; const ig = q(".pp-igual"); ig.innerHTML = aviso(de); ig.hidden = !de; if (c === coin) return; coin = c; antes = null; if (solta.c) solta.c(); V = null; G1.limpa();
      q(".pp-tit").innerHTML = `<span class="pp-tk">${esc(rot(a))}</span>${sinal(nome(a) || tx(...CATS[a.cat]))}`; q(".pp-kpi").innerHTML = ""; ult = null;
      setTimeout(() => { if (morto || coin !== c) return; fund();         // espera um instante: clicar rápido na lista não gasta pedido à toa
      post({ type: "recentTrades", coin: c }, 12000, () => coin === c).then(r => { if (coin === c && !ult && r && r[0]) { ult = { t: r[0].time, p: +r[0].px }; alerta(); status(); } }).catch(() => { /* sem a hora do último negócio: segue sem o aviso */ }); }, 500);
      solta.c = assina({ type: "activeAssetCtx", coin: c }, x => { const k = x.ctx, b = M.by.get(c); if (!b || !k) return; b.px = +k.midPx || +k.markPx || b.px; b.mark = +k.markPx; b.or = +k.oraclePx; b.f = +k.funding; b.oi = +k.openInterest; b.prev = +k.prevDayPx; b.vol = +k.dayNtlVlm; if (coin === c) { pxs(); kpis(); obs(); } });
      pxs(); kpis(); obs(); alerta(); status(); abreVelas(); const ef = q(".pp-fund"); if (ef) ef.innerHTML = "";
    }
    const ouve = ev => { if (ev === "voltou" && coin) { abreVelas(true); } status(); }; C.ouvintes.add(ouve);
    const tela = { raiz: corpo, tique(t) { status(); kpis(); if (Math.floor(t / 1000) % 15 === 0) { obs(); alerta(); } }, fecha() { if (morto) return; morto = true; TELAS.delete(tela); C.ouvintes.delete(ouve); G1.fecha(); if (solta.v) solta.v(); if (solta.c) solta.c(); } };
    TELAS.add(tela); troca(coin0, op.de);
    return { troca, pxs, fecha: tela.fecha, get coin() { return coin; } };
  }

  // ---------------- a aba ----------------
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sem storage */ } } };
  const falha = (host, de) => { host.innerHTML = `<div class="term-empty">${tx("A Hyperliquid não respondeu agora. O resto do Terminal funciona normalmente.", "Hyperliquid did not respond. The rest of the Terminal works normally.")} <button class="term-chip on">${tx("Tentar de novo", "Try again")}</button></div>`; host.querySelector("button").onclick = de; };
  let PG = null;
  async function page(host, pedido) {
    if (PG && PG.host === host && PG.tela.raiz.isConnected) { if (pedido) PG.vai(pedido); return; }
    host.innerHTML = `<div class="term-empty">${tx("Abrindo os contratos perpétuos…", "Opening perpetual contracts…")}</div>`;
    try { [NM] = await Promise.all([nomes(), carrega()]); } catch (e) { falha(host, () => page(host, pedido)); return; }
    let cat = "", txt = "", ord = ["vol", -1];
    const ps = limpo(pedido), ini = (pedido && acha(pedido)) || (M.by.has(LS.get("s7-perp")) && LS.get("s7-perp")) || "BTC", iv = INTER[LS.get("s7-perp-iv")] ? LS.get("s7-perp-iv") : "1h";
    const COL = [["n", tx("Contrato", "Contract")], ["px", tx("Preço US$", "Price US$")], ["d", "24 h"], ["vol", tx("Volume 24 h", "24h volume")], ["f", tx("Funding/h", "Funding/h")]];
    host.innerHTML = `<div class="pp"><div class="pp-aviso"><h1>${tx("Contratos perpétuos", "Perpetual contracts")}</h1><p>${tx("Isto é o preço de um <b>derivativo</b> negociado 24 horas na Hyperliquid. <b>Não é a ação, o ETF nem a moeda em si</b>, e pode valer mais ou menos que o preço da bolsa.", "This is the price of a <b>derivative</b> traded around the clock on Hyperliquid. <b>It is not the stock, ETF or coin itself</b>, and it can be worth more or less than the exchange price.")}</p><a href="#pp-oque" class="pp-lk">${tx("Entenda em 1 minuto", "Understand it in 1 minute")}</a><button class="term-chip pp-troca">${tx("Buscar outro contrato", "Find another contract")}</button></div>
      <div class="pp-grid"><aside class="pp-lista"><div class="pp-busca"><input type="search" class="term-search" placeholder="${tx("Buscar: NVDA, ouro, bitcoin…", "Search: NVDA, gold, bitcoin…")}" aria-label="${tx("Buscar contrato", "Search contracts")}"><div class="pp-cats" role="group" aria-label="${tx("Tipo de ativo", "Asset type")}">${[["", ["Todos", "All"]], ...Object.entries(CATS).filter(([k]) => [...M.by.values()].some(a => a.cat === k))].map(([k, n]) => `<button class="term-chip${k ? "" : " on"}" data-c="${k}" aria-pressed="${!k}">${tx(...n)}</button>`).join("")}</div><p class="pp-conta" role="status"></p></div>
        <div class="pp-rola"><table class="term-table pp-tb"><thead><tr>${COL.map(([k, n]) => `<th class="${k === "n" ? "" : "num"}" aria-sort="none"><button data-o="${k}">${n}</button></th>`).join("")}</tr></thead><tbody></tbody></table><div class="pp-mais"></div></div></aside>
        <section class="pp-main"></section></div>
      <section class="pp-oque" id="pp-oque"><h2>${tx("O que é um contrato perpétuo", "What a perpetual contract is")}</h2><div>${[
        [tx("Você não vira dono do ativo", "You never own the asset"), tx("O contrato só acompanha o preço. Quem compra o perpétuo de NVDA não tem ação da Nvidia, não recebe dividendos e não vota.", "The contract only tracks the price. Buying the NVDA perpetual gives you no Nvidia share, no dividends and no vote.")],
        [tx("Não tem vencimento", "It never expires"), tx("Um contrato futuro comum acaba numa data. Este não. Para o preço não se soltar do ativo, um lado paga uma taxa ao outro a cada hora: é o funding.", "An ordinary future ends on a date. This one does not. To keep the price close to the asset, one side pays the other a fee every hour: that is funding.")],
        [tx("Negocia 24 horas", "It trades around the clock"), tx("Com a bolsa fechada, o preço continua andando com menos gente negociando. Serve como termômetro, mas a bolsa pode abrir em outro preço.", "When the exchange is closed the price keeps moving with fewer people trading. It is a gauge, but the exchange may open at a different price.")],
        [tx("O risco é alto", "The risk is high"), tx("É comum operar com dinheiro emprestado. Uma oscilação pequena contra a posição pode zerar todo o valor depositado.", "People often trade it with borrowed money. A small move against the position can wipe out the whole deposit.")]].map(x => `<article><h3>${x[0]}</h3><p>${x[1]}</p></article>`).join("")}</div>
        <p class="term-foot">${tx("A Seven7 só mostra os dados: não oferece, não intermedeia e não recomenda contratos perpétuos, e este preço não entra nos nossos sinais, métricas ou na sua carteira. Em ações e ETFs, o contrato é criado por terceiros na Hyperliquid, sem vínculo com a empresa. Não há contrato de ativos da B3. Dados: API pública da Hyperliquid, sem vínculo com a Seven7; seu navegador busca os preços direto lá, e eles recebem o seu endereço IP.",
          "Seven7 only displays the data: we do not offer, broker or recommend perpetual contracts, and this price never enters our signals, metrics or your portfolio. Stock and ETF contracts are created by third parties on Hyperliquid, with no link to the company. There are no contracts on B3 assets. Data: Hyperliquid public API, not affiliated with Seven7; your browser fetches prices directly from them, so they receive your IP address.")}</p></section></div>`;
    const q = s => host.querySelector(s), tb = q("tbody");
    const det = Detalhe(q(".pp-main"), ini, { iv, de: IGUAL[ps] === ini ? ps : "", aoIv: v => LS.set("s7-perp-iv", v) });
    const val = (a, k) => (k === "n" ? a.n : k === "d" ? a.px / a.prev - 1 : a[k]);
    function lista() {
      const s = limpo(txt), al = s && acha(s); let L = [...M.by.values()].filter(a => (!cat || a.cat === cat) && (!s || a.c === al || limpo(rot(a)).includes(s) || a.n.includes(s) || limpo(nome(a)).includes(s) || limpo(tx(...CATS[a.cat])).includes(s)));
      const k = ord[0]; L.sort((a, b) => { if (s && (a.c === al) !== (b.c === al)) return a.c === al ? -1 : 1; const x = val(a, k), y = val(b, k); return (x < y ? -1 : x > y ? 1 : 0) * ord[1]; });
      const n = L.length, tt = M.by.size; q(".pp-conta").innerHTML = n === tt ? tx(`<b>${tt}</b> contratos perpétuos, todos com dados da Hyperliquid`, `<b>${tt}</b> perpetual contracts, all with Hyperliquid data`) : tx(`<b>${n}</b> de ${tt} contratos`, `<b>${n}</b> of ${tt} contracts`);
      tb.innerHTML = L.map(a => `<tr data-k="${esc(a.c)}" class="${a.c === det.coin ? "sel" : ""}"><td><button class="pp-ir" aria-label="${tx("Abrir contrato perpétuo de", "Open perpetual contract on")} ${esc(a.n)}"><b>${esc(rot(a))}</b><small title="${esc(merc(a))}">${esc((nome(a) || tx(...CATS[a.cat])) + (merc(a) ? " · " + merc(a) : ""))}</small></button></td><td class="num"></td><td class="num"></td><td class="num${a.vol < 1e6 ? " term-dim" : ""}">${grande(a.vol)}</td><td class="num term-dim">${pct(a.f * 100, 4)}</td></tr>`).join("");
      [...tb.rows].forEach(linha);
      q(".pp-mais").innerHTML = !n ? `<p class="term-empty">${ehBR(s) ? tx(`${esc(s)} é da B3, e a B3 não tem contrato perpétuo aqui. O mais próximo é <a href="#" data-v="EWZ">EWZ</a>, o ETF de ações do Brasil.`, `${esc(s)} trades on B3, which has no perpetuals here. The closest is <a href="#" data-v="EWZ">EWZ</a>, the Brazil equity ETF.`) : tx(`A Hyperliquid não tem contrato com o nome <b>${esc(txt.trim())}</b>.`, `Hyperliquid has no contract named <b>${esc(txt.trim())}</b>.`)}</p>` : IGUAL[s] && al ? `<p class="pp-eq">${aviso(s)}</p>` : "";
      const e = q(".pp-mais a"); if (e) e.onclick = x => { x.preventDefault(); vai("EWZ"); };
      host.querySelectorAll("th").forEach(h => h.setAttribute("aria-sort", h.firstChild.dataset.o === ord[0] ? (ord[1] > 0 ? "ascending" : "descending") : "none"));
    }
    function linha(r) { const a = M.by.get(r.dataset.k); if (!a) return; const d = (a.px / a.prev - 1) * 100, p = curta(a, a.px), c = r.cells; if (c[1].textContent !== p) c[1].textContent = p; const t = vari(a); if (c[2].textContent !== t) { c[2].textContent = t; c[2].className = "num " + cls(Math.round(d * 100)); } }
    function vai(c, exato) { const k = exato ? c : acha(c), l = exato ? limpo(txt) : limpo(c); if (!k) { q(".pp-busca input").value = txt = String(c); lista(); q(".pp-lista").scrollIntoView({ block: "nearest" }); return; } if (!exato && txt) { q(".pp-busca input").value = txt = ""; lista(); } det.troca(k, IGUAL[l] === k ? l : ""); LS.set("s7-perp", k); tb.querySelectorAll("tr").forEach(r => r.classList.toggle("sel", r.dataset.k === k)); if (host.clientWidth < 900) q(".pp-main").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); }
    tb.onclick = e => { const r = e.target.closest("tr"); if (r) vai(r.dataset.k, true); };
    const inp = q(".pp-busca input"); inp.oninput = () => { txt = inp.value; lista(); }; inp.onkeydown = e => { if (e.key === "Enter" && tb.rows[0]) vai(tb.rows[0].dataset.k, true); };
    host.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { cat = b.dataset.c; host.querySelectorAll("[data-c]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); lista(); q(".pp-rola").scrollTop = 0; });
    host.querySelectorAll("[data-o]").forEach(b => b.onclick = () => { ord = ord[0] === b.dataset.o ? [ord[0], -ord[1]] : [b.dataset.o, b.dataset.o === "n" ? 1 : -1]; lista(); });
    q(".pp-troca").onclick = () => { q(".pp-lista").scrollIntoView({ block: "start" }); inp.focus({ preventScroll: true }); };
    q(".pp-lk").onclick = e => { e.preventDefault(); q("#pp-oque").scrollIntoView({ block: "start", behavior: "smooth" }); };
    lista();
    const pv = k => { const s = new Set(k); [...tb.rows].forEach(r => { if (s.has(r.dataset.k)) linha(r); }); };
    const solta = podeZip ? precosVivos(pv) : null; let prox = Date.now() + 60000;
    const tela = { raiz: host.firstElementChild, tique(t) { if (t > prox && !document.hidden) { prox = t + (podeZip ? 60000 : 10000); carrega(!podeZip).then(() => { if (tela.raiz.isConnected && !tb.contains(document.activeElement) && !tb.matches(":hover")) lista(); else [...tb.rows].forEach(linha); }).catch(() => {}); } }, fecha() { TELAS.delete(tela); if (solta) solta(); det.fecha(); if (PG && PG.tela === tela) PG = null; } };
    TELAS.add(tela); PG = { host, tela, vai }; if (pedido && !acha(pedido)) vai(pedido);
  }
  function sai() { if (PG) { const h = PG.host; PG.tela.fecha(); h.innerHTML = ""; } }

  // painel do Terminal: "NVDA 24H"
  function panel(host, coin, de) {
    Detalhe(host, coin, { compacto: true, de, rodape: tx(`Preço do contrato perpétuo (derivativo), não do ativo. Dados ao vivo: Hyperliquid. <a href="#perpetuos" data-perp="${esc(coin)}">Ver na aba Perpétuos</a>`, `Price of the perpetual contract (a derivative), not of the asset. Live data: Hyperliquid. <a href="#perpetuos" data-perp="${esc(coin)}">See it in the Perpetuals tab</a>`) });
  }
  G.S7Perp = { config(o) { LANG = o.lang || LANG; INTRA = o.intra || INTRA; }, resolve, page, sai, panel, _t: { pregao, acha, encaixa, casas, passo, limpo, ehBR, unid, junta, M, C, SO_BINANCE, poeNomes: m => { NM = m; } } };
})(window);
