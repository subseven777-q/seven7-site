/* ============ Seven7 Quant — painéis de análise do portfólio (Minha mesa + Terminal) ============
   Lê o JSON de portfolio_analytics.py (portfolio_stats.data.analytics) e desenha: saúde (nota + semáforos +
   diagnóstico), risco por ativo, drawdown, fronteira eficiente, sugestão HRP, correlação e "como calculamos".
   Sem dependências; SVG próprio. Uso: S7Quant.full(host, A, {lang}) ou as peças (health, risk, dd, frontier, hrp, corr). */
(function () {
  "use strict";
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let L = "pt";
  const tx = (pt, en) => (L === "en" ? en : pt);
  const loc = () => (L === "en" ? "en-US" : "pt-BR");
  const nf = (v, d = 1) => (v == null || !isFinite(v) ? "—" : new Intl.NumberFormat(loc(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(v));
  const pc = (v, d = 1) => (v == null || !isFinite(v) ? "—" : nf(v * 100, d) + "%");
  const sp = (v, d = 1) => (v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : "") + pc(v, d));
  let CUR = "USD";
  const money = v => (v == null || !isFinite(v) ? "—" : (CUR === "BRL" ? "R$ " : "US$ ") + new Intl.NumberFormat(loc(), { maximumFractionDigits: 0 }).format(v));
  const LUZ = ["red", "amber", "green"];
  const set = (A, o) => { L = (o && o.lang) || "pt"; CUR = (A && A.base) || "USD"; };

  function empty(host, A) {
    if (!A) { host.innerHTML = `<div class="q-empty">${tx("A análise do seu portfólio é calculada todo dia às 19:00. Adicione posições e volte depois do próximo ciclo.", "Your portfolio analysis runs daily at 19:00. Add positions and check back after the next run.")}</div>`; return true; }
    if (A.vazio) { host.innerHTML = `<div class="q-empty">${tx("Ainda não há posições abertas com histórico suficiente para a análise.", "No open positions with enough history to analyze yet.")}${warns(A)}</div>`; return true; }
    return false;
  }
  const warns = A => (A.avisos && A.avisos.length ? `<ul class="q-warn">${A.avisos.map(x => `<li>⚠ ${esc(x)}</li>`).join("")}</ul>` : "");

  // ---------------- saúde: nota + semáforos + diagnóstico ----------------
  // frases do diagnóstico (usadas na saúde e no laudo)
  function dxText(d) {
    return ({
      concentra: tx(`<b>${esc(d.ativo)}</b> é ${pc(d.w, 0)} do valor, mas <b>${pc(d.rc, 0)} do risco</b> do portfólio.`, `<b>${esc(d.ativo)}</b> is ${pc(d.w, 0)} of value but <b>${pc(d.rc, 0)} of risk</b>.`),
      vs_bench: tx(`Seu portfólio oscila <b>${pc(d.sig)}</b> ao ano; o ${esc(d.bench)}, ${pc(d.sig_b)}.`, `Your portfolio moves <b>${pc(d.sig)}</b> a year; the ${esc(d.bench)}, ${pc(d.sig_b)}.`),
      em_queda: tx(`Está <b>${pc(d.dd)}</b> abaixo do pico há ${d.dias} pregões.`, `It is <b>${pc(d.dd)}</b> below its peak for ${d.dias} sessions.`),
      hrp_ganho: tx(`Redistribuindo entre os mesmos ativos (método HRP), a oscilação cairia de ${pc(d.vol)} para <b>${pc(d.vol_hrp)}</b> e a pior queda de ${pc(d.dd)} para ${pc(d.dd_hrp)}.`,
        `Spreading across the same assets (HRP) would cut volatility from ${pc(d.vol)} to <b>${pc(d.vol_hrp)}</b> and the worst drawdown from ${pc(d.dd)} to ${pc(d.dd_hrp)}.`),
      livre: tx(`${pc(d.pct, 0)} do valor está em posições livres (sem sinal Seven7).`, `${pc(d.pct, 0)} of value is in free positions (no Seven7 signal).`),
      cambio: tx(`${pc(d.pct, 0)} do valor está em ${esc(d.ccy)} — o câmbio faz parte do seu risco.`, `${pc(d.pct, 0)} of value is in ${esc(d.ccy)} — FX is part of your risk.`),
    }[d.t] || "");
  }

  // ---------------- LAUDO (tema "laudo"): cada semáforo vira um exame com régua de referência ----------------
  function laudo(host, A, o) {
    set(A, o); if (empty(host, A)) return;
    const m = A.metricas || {}, SIT = ["al", "at", "ok"];
    const SITT = [tx("Alto", "High"), tx("Atenção", "Watch"), tx("Normal", "Normal")];
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    // régua: zonas [verde até g1, âmbar até g2, vermelho] numa escala 0..max; inv = verde fica do lado alto
    const regua = (pos, g1, g2, max, inv) => {
      const a = g1 / max * 100, b = g2 / max * 100, V = "var(--pos)", M = "var(--warn)", R = "var(--neg)";
      const grad = inv ? `linear-gradient(90deg,${R} 0 ${a}%,${M} ${a}% ${b}%,${V} ${b}% 100%)` : `linear-gradient(90deg,${V} 0 ${a}%,${M} ${a}% ${b}%,${R} ${b}% 100%)`;
      return `<div class="lau-ref" style="background:${grad}"><i style="left:${cl(pos / max * 100, 1, 99)}%"></i></div>`;
    };
    const L = {}; (A.luzes || []).forEach(x => { L[x.k] = x; });
    const linhas = [];
    if (L.risco) { const x = L.risco, ref = x.ref || 0.2, lim = 0.8 * ref;
      linhas.push([tx("Risco", "Risk"), tx("Quanto o valor sobe e desce num ano", "How much the value swings in a year"), pc(x.valor, 0),
        regua(x.valor, lim, 1.2 * ref, 2 * ref), tx(`Saudável até ${pc(lim, 0)} (o ${esc(m.bench || "índice")} oscila ${pc(ref, 0)})`, `Healthy up to ${pc(lim, 0)} (the ${esc(m.bench || "index")} moves ${pc(ref, 0)})`), x.nivel]); }
    if (L.queda) { const x = L.queda, q = Math.abs(x.valor || 0);
      linhas.push([tx("Queda atual", "Current drawdown"), tx("Quanto está abaixo do último topo", "How far below its last high"), pc(x.valor, 1),
        regua(q, 0.05, 0.15, 0.30), tx(`Saudável até −5% (pior queda em 2 anos: ${pc(x.ref, 0)})`, `Healthy up to −5% (worst in 2 years: ${pc(x.ref, 0)})`), x.nivel]); }
    if (L.concentracao) { const x = L.concentracao;
      linhas.push([tx("Concentração", "Concentration"), tx(`Quanto do risco vem de ${esc(x.ativo || "um ativo")}`, `How much risk comes from ${esc(x.ativo || "one asset")}`), pc(x.valor, 0),
        regua(x.valor, 0.25, 0.40, 1), tx("Saudável até 25%", "Healthy up to 25%"), x.nivel]); }
    if (L.diversificacao) { const x = L.diversificacao;
      linhas.push([tx("Diversificação", "Diversification"), tx(`Fontes de risco realmente diferentes entre ${x.n} ativos`, `Truly independent bets across ${x.n} assets`), nf(x.valor, 1),
        regua(x.valor, 2, 3.5, 6, true), tx("Saudável a partir de 3,5", "Healthy from 3.5"), x.nivel]); }
    if (L.eficiencia) { const x = L.eficiencia, gan = x.valor > 0 ? Math.max(0, 1 - (x.ref || x.valor) / x.valor) : 0;
      linhas.push([tx("Eficiência", "Efficiency"), tx("Quanto do risco dá para tirar só redistribuindo", "Risk you could remove just by rebalancing"), pc(gan, 0),
        regua(gan, 0.10, 0.25, 0.5), tx("Saudável até 10%", "Healthy up to 10%"), x.nivel]); }
    const atn = linhas.filter(l => l[5] < 2).length, cor = SIT[A.nota >= 75 ? 2 : A.nota >= 50 ? 1 : 0];
    const resumo = atn === 0 ? tx("Saúde boa. Nenhum exame fora da faixa.", "Good health. Every test in range.")
      : atn === 1 ? tx("Um ponto pede atenção.", "One point needs attention.") : tx(`${atn} pontos pedem atenção.`, `${atn} points need attention.`);
    const quando = new Date(A.asof).toLocaleDateString(loc(), { day: "2-digit", month: "2-digit", year: "numeric" });
    host.innerHTML = `<article class="lau">
      <div class="lau-cab"><div class="lau-nota ${cor}">${A.nota}<small>/100</small></div>
        <div><h3>${tx("Laudo da carteira", "Portfolio report")}</h3><p>${resumo}</p></div>
        <div class="lau-meta">${A.n_pos} ${tx("ativos", "assets")}, ${money(A.valor_total)}<br>${tx("analisado em", "analyzed on")} ${quando}</div></div>
      <table><thead><tr><th>${tx("Exame", "Test")}</th><th>${tx("Resultado", "Result")}</th><th>${tx("Valor de referência", "Reference range")}</th><th>${tx("Situação", "Status")}</th></tr></thead><tbody>
      ${linhas.map(l => `<tr><td class="lau-ex"><b>${l[0]}</b><span>${l[1]}</span></td><td class="lau-res">${l[2]}</td>
        <td>${l[3]}<div class="lau-ref-t">${l[4]}</div></td><td class="lau-sit ${SIT[l[5]]}">${SITT[l[5]]}</td></tr>`).join("")}
      </tbody></table>
      ${A.dx && A.dx.length ? `<div class="lau-obs"><b>${tx("Observações", "Notes")}</b><ul>${A.dx.map(d => `<li>${dxText(d)}</li>`).join("")}</ul></div>` : ""}
    </article>${warns(A)}`;
  }

  function health(host, A, o) {
    set(A, o); if (empty(host, A)) return;
    const m = A.metricas || {}, cor = A.nota >= 75 ? "green" : A.nota >= 50 ? "amber" : "red";
    const T = {
      risco: [tx("Risco", "Risk"), x => tx(`Oscila ${pc(x.valor)} ao ano${x.ref ? ` · ${esc(m.bench)} ${pc(x.ref)}` : ""}`, `Moves ${pc(x.valor)} a year${x.ref ? ` · ${esc(m.bench)} ${pc(x.ref)}` : ""}`),
        [tx("acima do mercado", "above the market"), tx("parecido com o mercado", "similar to the market"), tx("abaixo do mercado", "below the market")]],
      queda: [tx("Queda atual", "Current drawdown"), x => tx(`${pc(x.valor)} do pico · pior em 2 anos ${pc(x.ref)}`, `${pc(x.valor)} from peak · worst in 2y ${pc(x.ref)}`),
        [tx("queda forte", "deep drawdown"), tx("em correção", "correcting"), tx("perto do topo", "near the high")]],
      concentracao: [tx("Concentração", "Concentration"), x => tx(`${esc(x.ativo)} = ${pc(x.valor, 0)} do risco`, `${esc(x.ativo)} = ${pc(x.valor, 0)} of risk`),
        [tx("um ativo domina", "one asset dominates"), tx("atenção", "watch"), tx("risco bem distribuído", "risk well spread")]],
      diversificacao: [tx("Diversificação", "Diversification"), x => tx(`${nf(x.valor)} fontes de risco independentes em ${x.n} ativos`, `${nf(x.valor)} independent bets across ${x.n} assets`),
        [tx("pouca", "low"), tx("razoável", "fair"), tx("boa", "good")]],
      eficiencia: [tx("Eficiência", "Efficiency"), x => tx(`vol ${pc(x.valor)} · HRP ${pc(x.ref)}`, `vol ${pc(x.valor)} · HRP ${pc(x.ref)}`),
        [tx("dá para reduzir bem o risco", "risk can drop a lot"), tx("dá para melhorar", "room to improve"), tx("perto do eficiente", "near efficient")]],
    };
    const dxt = dxText;
    host.innerHTML = `<div class="q-health">
      <div class="q-score q-${cor}"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" class="q-ring-bg"/>
        <circle cx="60" cy="60" r="50" class="q-ring" style="stroke-dasharray:${(A.nota / 100 * 314).toFixed(1)} 314"/></svg>
        <div class="q-score-v">${A.nota}<small>/100</small></div><div class="q-score-l">${tx("saúde do portfólio", "portfolio health")}</div></div>
      <div class="q-lights">${(A.luzes || []).map(x => { const t = T[x.k]; return t ? `<div class="q-light q-${LUZ[x.nivel]}">
        <span class="q-dot"></span><div><b>${t[0]}</b> <span class="q-tag">${t[2][x.nivel]}</span><small>${t[1](x)}</small></div></div>` : ""; }).join("")}</div>
      </div>
      ${A.dx && A.dx.length ? `<ul class="q-dx">${A.dx.map(d => `<li>${dxt(d)}</li>`).join("")}</ul>` : ""}
      <div class="q-meta">${tx("Valor analisado", "Value analyzed")} <b>${money(A.valor_total)}</b> · ${A.n_pos} ${tx("ativos", "assets")} · ${tx("moeda", "currency")} ${A.base}
        · ${tx("janela", "window")} ${m.janela || "—"} ${tx("pregões", "sessions")} · ${tx("atualizado", "updated")} ${new Date(A.asof).toLocaleString(loc(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</div>${warns(A)}`;
  }

  // ---------------- métricas ----------------
  // ---------------- dividendos/rendimentos (últimos 12 meses, pela quantidade de hoje) ----------------
  const money2 = v => (v == null || !isFinite(v) ? "—" : (CUR === "BRL" ? "R$ " : "US$ ") + new Intl.NumberFormat(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v));
  function dividends(host, A, o) {
    set(A, o);
    const D = A.dividendos;
    if (!D || !D.n) {
      host.innerHTML = `<p class="q-empty">${tx("Nenhum ativo da sua carteira pagou dividendos ou rendimentos nos últimos 12 meses. Ações de empresas maduras e FIIs costumam pagar; cripto, renda fixa e muitos ETFs não.", "None of your assets paid dividends in the last 12 months. Mature companies and REITs usually pay; crypto, fixed income and many ETFs don't.")}</p>`;
      return;
    }
    const mx = Math.max(...D.meses.map(m => m.v), 1e-9);
    const nomeMes = m => new Date(m + "-15").toLocaleDateString(loc(), { month: "short" }).replace(".", "");
    const barras = D.meses.map(m => `<div class="q-divbar" title="${esc(nomeMes(m.m))}: ${money2(m.v)}"><i style="height:${Math.max(2, m.v / mx * 100)}%"></i><span>${esc(nomeMes(m.m))}</span></div>`).join("");
    const linhas = D.ativos.map(a => `<tr><td>${esc(a.label)}</td><td class="num">${pc(a.dy, 1)}</td><td class="num">${money2(a.anual)}</td>
      <td class="num">${a.n}×</td><td class="num">${new Date(a.ultimo_d + "T12:00:00").toLocaleDateString(loc(), { day: "2-digit", month: "2-digit", year: "2-digit" })}</td></tr>`).join("");
    host.innerHTML = `<div class="q-divtop">
        <div><div class="q-divv">${money2(D.anual)}</div><div class="q-divl">${tx("por ano", "per year")}</div></div>
        <div><div class="q-divv">${money2(D.mensal)}</div><div class="q-divl">${tx("por mês, em média", "per month, on average")}</div></div>
        <div><div class="q-divv">${pc(D.yield, 1)}</div><div class="q-divl">${tx("do valor da carteira (dividend yield)", "of portfolio value (dividend yield)")}</div></div>
      </div>
      ${D.recebido > 0 ? `<p class="q-divtxt">${tx(`Desde que você comprou, já recebeu <b>${money2(D.recebido)}</b> em dividendos, JCP e rendimentos. Esse dinheiro já está somado no valor e no resultado da carteira.`, `Since you bought, you've received <b>${money2(D.recebido)}</b> in dividends and income. It's already included in your portfolio value and result.`)}</p>` : ""}
      <p class="q-divtxt">${tx(`Com a quantidade que você tem hoje, sua carteira teria recebido cerca de <b>${money2(D.anual)}</b> em dividendos e rendimentos nos últimos 12 meses — <b>${D.n}</b> ativo(s) pagaram.`, `With what you hold today, your portfolio would have received about <b>${money2(D.anual)}</b> in dividends over the last 12 months — <b>${D.n}</b> asset(s) paid.`)}</p>
      <div class="q-divbars" role="img" aria-label="${tx("Proventos por mês nos últimos 12 meses", "Income per month over the last 12 months")}">${barras}</div>
      <div class="q-tablewrap"><table class="q-table"><thead><tr><th>${tx("Ativo", "Asset")}</th><th class="num">${tx("Rende ao ano", "Yield")}</th><th class="num">${tx("Você recebe/ano", "You get/yr")}</th><th class="num">${tx("Pagamentos", "Payments")}</th><th class="num">${tx("Último", "Last")}</th></tr></thead><tbody>${linhas}</tbody></table></div>
      <p class="q-note">${tx("Estimativa: proventos pagos por cota nos últimos 12 meses × a quantidade que você tem hoje. Valores passados não garantem pagamentos futuros; impostos não descontados.", "Estimate: per-share payouts over the last 12 months × what you hold today. Past payouts don't guarantee future ones; before taxes.")}</p>`;
  }

  function metrics(host, A, o) {
    set(A, o); if (empty(host, A)) return;
    const m = A.metricas;
    const it = [[tx("Volatilidade anual", "Annual volatility"), pc(m.vol), `${esc(m.bench)} ${pc(m.vol_bench)}`], [tx("Retorno anual (2a)", "Annual return (2y)"), sp(m.ret_ann), tx("com os pesos de hoje", "at today's weights")],
      [tx("Pior queda (2a)", "Max drawdown (2y)"), pc(m.max_dd), tx(`atual ${pc(m.dd_atual)}`, `now ${pc(m.dd_atual)}`)], ["VaR 95% (1 dia)", pc(m.var95, 2), tx("perda em 1 de cada 20 dias", "loss on 1 in 20 days")],
      ["ES 97,5% (1 dia)", pc(m.es975, 2), tx("média dos piores 2,5% dos dias", "avg of worst 2.5% days")], ["Beta", nf(m.beta, 2), tx(`vs ${m.bench}`, `vs ${m.bench}`)],
      [tx("Fontes de risco independentes", "Independent bets"), nf(m.enb), tx("(Σ wᵢσᵢ / σₚ)², no máximo o nº de ativos", "(Σ wᵢσᵢ / σₚ)², at most the number of assets")], [tx("Correlação média", "Avg correlation"), nf(m.corr_media, 2), tx("entre os ativos", "between assets")]];
    host.innerHTML = `<div class="q-metrics">${it.map(([l, v, s]) => `<div class="q-m"><div class="q-ml">${l}</div><div class="q-mv">${v}</div><div class="q-ms">${s}</div></div>`).join("")}</div>`;
  }

  // ---------------- risco por ativo: peso vs contribuição ao risco ----------------
  function risk(host, A, o) {
    set(A, o); if (empty(host, A)) return;
    const as = (A.assets || []).slice(0, 18), mx = Math.max(...as.map(a => Math.max(a.w, a.rc)), 0.01);
    host.innerHTML = `<div class="q-legend"><span class="q-sw w"></span>${tx("peso no valor", "weight")}<span class="q-sw r"></span>${tx("parte do risco", "share of risk")}</div>
      <div class="q-risk">${as.map(a => `<div class="q-rrow ${a.rc > 1.5 * a.w && a.rc > 0.1 ? "hot" : ""}">
        <div class="q-rl"><b>${esc(a.label)}</b><small>${esc(a.cls)}${a.livre ? " · " + tx("livre", "free") : ""}</small></div>
        <div class="q-rbars"><span class="q-bw" style="width:${(a.w / mx * 100).toFixed(1)}%"></span><span class="q-br" style="width:${(Math.max(a.rc, 0) / mx * 100).toFixed(1)}%"></span></div>
        <div class="q-rv">${pc(a.w, 0)} / <b>${pc(a.rc, 0)}</b></div><div class="q-rx">σ ${pc(a.vol, 0)} · DD ${pc(a.max_dd, 0)}</div></div>`).join("")}</div>
      ${(A.assets || []).length > 18 ? `<div class="q-note">+${A.assets.length - 18} ${tx("ativos com menos risco", "lower-risk assets")}</div>` : ""}`;
  }

  // ---------------- drawdown (curva do portfólio de hoje nos últimos 2 anos) ----------------
  function dd(host, A, o) {
    set(A, o); if (empty(host, A)) return;
    const c = A.curva || []; if (c.length < 3) { host.innerHTML = ""; return; }
    const W = 640, H1 = 150, H2 = 90, P = 30, n = c.length;
    const X = i => P + i / (n - 1) * (W - P - 6);
    const vmin = Math.min(...c.map(x => x.v)), vmax = Math.max(...c.map(x => x.v)), dmin = Math.min(...c.map(x => x.dd), -0.01);
    const Y1 = v => 8 + (vmax - v) / (vmax - vmin || 1) * (H1 - 16), Y2 = d => H1 + 8 + (d / dmin) * (H2 - 16);
    const lineV = c.map((x, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y1(x.v).toFixed(1)}`).join("");
    const area = `M${X(0)},${H1 + 8}` + c.map((x, i) => `L${X(i).toFixed(1)},${Y2(x.dd).toFixed(1)}`).join("") + `L${X(n - 1)},${H1 + 8}Z`;
    const mi = c.reduce((b, x, i) => (x.dd < c[b].dd ? i : b), 0);
    host.innerHTML = `<svg class="q-dd" viewBox="0 0 ${W} ${H1 + H2}" role="img" aria-label="drawdown">
      <text x="2" y="14">${tx("valor (base 1)", "value (base 1)")}</text><path d="${lineV}" class="q-eq"/>
      <line x1="${P}" x2="${W - 6}" y1="${H1 + 8}" y2="${H1 + 8}" class="q-ax"/><path d="${area}" class="q-uw"/>
      <text x="2" y="${H1 + 22}">${tx("queda", "drawdown")}</text><text x="${X(mi)}" y="${Y2(c[mi].dd) + 12}" text-anchor="middle" class="q-min">${pc(c[mi].dd)}</text>
      <text x="${P}" y="${H1 + H2 - 2}">${esc(c[0].d)}</text><text x="${W - 6}" y="${H1 + H2 - 2}" text-anchor="end">${esc(c[n - 1].d)}</text></svg>
      <div class="q-note">${tx("Como o portfólio de HOJE (mesmos pesos) teria se comportado nos últimos 2 anos.", "How TODAY's portfolio (same weights) would have behaved over the last 2 years.")}</div>`;
  }

  // ---------------- fronteira eficiente ----------------
  function frontier(host, A, o) {
    set(A, o); if (empty(host, A)) return;
    const F = A.fronteira || {}; const pts = F.pts || [];
    if (pts.length < 2) { host.innerHTML = `<div class="q-empty">${tx("A fronteira precisa de pelo menos 2 ativos.", "The frontier needs at least 2 assets.")}</div>`; return; }
    // zoom na região que importa (os 4 pontos-chave), não no ativo mais volátil
    const key = [F.atual, F.hrp, F.minvar, F.maxsharpe].filter(Boolean);
    const vmax = Math.max(...key.map(p => p.vol)) * 2.4;
    const vis = p => p.vol <= vmax;
    const inView = [...pts.map(p => ({ vol: p[0], ret: p[1] })), ...(F.ativos || []), ...key].filter(vis);
    const rmin = Math.min(...inView.map(p => p.ret)), rmax = Math.max(...inView.map(p => p.ret));
    const W = 640, H = 300, P = 44, X = v => P + v / vmax * (W - P - 10), Y = r => 12 + (rmax - r) / (rmax - rmin || 1) * (H - P - 12);
    const curve = pts.filter(p => p[0] <= vmax).map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
    // rótulos em posições fixas diferentes para não se sobreporem quando os pontos ficam próximos
    const OFF = { you: [12, -10, "start"], hrp: [12, 16, "start"], mv: [-12, 16, "end"], ms: [-12, -10, "end"] };
    const big = (p, cls, l) => { const [dx, dy, an] = OFF[cls]; return `<g class="q-pt ${cls}"><circle cx="${X(p.vol)}" cy="${Y(p.ret)}" r="7"/>
      <text x="${X(p.vol) + dx}" y="${Y(p.ret) + dy}" text-anchor="${an}">${l}</text></g>`; };
    const fora = (F.ativos || []).filter(a => !vis(a)).length;
    const ticks = [0, .25, .5, .75, 1].map(f => f * vmax);
    host.innerHTML = `<svg class="q-front" viewBox="0 0 ${W} ${H}" role="img" aria-label="efficient frontier">
      ${ticks.map(v => `<line x1="${X(v)}" x2="${X(v)}" y1="12" y2="${H - P}" class="q-grid"/><text x="${X(v)}" y="${H - P + 16}" text-anchor="middle">${pc(v, 0)}</text>`).join("")}
      <text x="${W / 2}" y="${H - 6}" text-anchor="middle">${tx("risco (volatilidade anual)", "risk (annual volatility)")}</text>
      <text x="12" y="${H / 2}" transform="rotate(-90 12 ${H / 2})" text-anchor="middle">${tx("retorno esperado", "expected return")}</text>
      ${(F.ativos || []).filter(vis).map(a => `<circle cx="${X(a.vol)}" cy="${Y(a.ret)}" r="3" class="q-asset"><title>${esc(a.label)}: σ ${pc(a.vol)} · μ ${pc(a.ret)}</title></circle>`).join("")}
      <path d="${curve}" class="q-fcurve"/>
      ${big(F.minvar, "mv", tx("mín. variância", "min variance"))}${big(F.maxsharpe, "ms", tx("máx. Sharpe", "max Sharpe"))}
      ${big(F.hrp, "hrp", "HRP")}${big(F.atual, "you", tx("VOCÊ", "YOU"))}</svg>
      <div class="q-legend q-fleg"><span class="q-sw" style="background:#ff4d5e"></span>${tx("você hoje", "you today")} ${pc(F.atual.vol)}
        <span class="q-sw" style="background:var(--pos)"></span>HRP ${pc(F.hrp.vol)}<span class="q-sw" style="background:#9b8cff"></span>${tx("mín. variância", "min variance")} ${pc(F.minvar.vol)}
        <span class="q-sw" style="background:var(--warn)"></span>${tx("máx. Sharpe", "max Sharpe")} ${pc(F.maxsharpe.vol)}${fora ? ` · ${fora} ${tx("ativos mais voláteis fora da tela", "more volatile assets off-chart")}` : ""}</div>
      <div class="q-note">${tx("Curva = melhores combinações dos seus ativos (só compra). Os retornos esperados são estimativas ruidosas e foram encolhidos para a média: use a fronteira para ver <b>onde você está</b>, não como previsão. A sugestão de alocação é o HRP, que não depende de prever retorno.",
        "Curve = best long-only mixes of your assets. Expected returns are noisy estimates shrunk toward the mean: use it to see <b>where you stand</b>, not as a forecast. The allocation suggestion is HRP, which needs no return forecast.")}</div>`;
  }

  // ---------------- sugestão HRP ----------------
  // PLANO DE AJUSTE (autofinanciado): devolve o valor-alvo de cada ativo SEM mudar o total da carteira.
  //  - todos (ids = null): cada ativo vai ao peso HRP.
  //  - um ativo: ele vai ao peso HRP e o dinheiro sai dos ativos que estão ACIMA do peso HRP (ou, se ele for vendido, vai
  //    para os que estão ABAIXO), na proporção da distância de cada um até o HRP. Todo movimento aproxima a carteira do HRP.
  function hrpPlan(A, ids) {
    const as = (A.assets || []).filter(a => a.valor > 0 && a.w_hrp != null && a.delta_hrp != null);
    const atual = {}, alvoHrp = {};
    as.forEach(a => { atual[a.id] = Number(a.valor); alvoHrp[a.id] = Math.max(0, Number(a.valor) + Number(a.delta_hrp)); });
    const T = as.reduce((t, a) => t + atual[a.id], 0), TH = as.reduce((t, a) => t + alvoHrp[a.id], 0);
    if (TH > 0) as.forEach(a => { alvoHrp[a.id] *= T / TH; });            // garante soma = total de hoje
    const alvo = { ...atual };
    if (!ids) { as.forEach(a => { alvo[a.id] = alvoHrp[a.id]; }); return { alvo, atual, T }; }
    for (const id of ids) {
      if (!(id in alvo)) continue;
      const d = alvoHrp[id] - alvo[id];
      if (Math.abs(d) < 0.01) continue;
      const sinal = d > 0 ? -1 : 1;                                     // contrapartes vendem (d>0) ou compram (d<0)
      const cps = as.filter(a => a.id !== id).map(a => ({ id: a.id, gap: (alvoHrp[a.id] - alvo[a.id]) * (d > 0 ? -1 : 1) })).filter(x => x.gap > 1e-9);
      const tot = cps.reduce((t, x) => t + x.gap, 0);
      let feito = 0;
      if (tot > 0) {
        const usa = Math.min(Math.abs(d), tot);
        cps.forEach(x => { alvo[x.id] += sinal * usa * x.gap / tot; });
        feito = usa;
      }
      const resto = Math.abs(d) - feito;                                // (não acontece se a soma dos ajustes do HRP for zero)
      if (resto > 0.01) {
        const outros = as.filter(a => a.id !== id), S = outros.reduce((t, a) => t + alvo[a.id], 0);
        if (S > 0) outros.forEach(a => { alvo[a.id] += sinal * resto * alvo[a.id] / S; });
      }
      alvo[id] = alvoHrp[id];
    }
    return { alvo, atual, T };
  }

  let HRP_TODOS = false;
  function hrpView(host, A, o) {
    set(A, o); if (empty(host, A)) return;
    const H = A.hrp || {}, a = H.atual || {}, h = H.hrp || {};
    const pode = o && typeof o.onApply === "function";
    const todas = (A.assets || []).slice().sort((x, y) => Math.abs(y.delta_hrp) - Math.abs(x.delta_hrp));
    const rows = HRP_TODOS ? todas : todas.slice(0, 15);
    const cmp = (l, x, y) => `<tr><td>${l}</td><td class="num">${x}</td><td class="num"><b>${y}</b></td></tr>`;
    // "no peso": diferença menor que 0,5% da carteira ou que meia cota do ativo (não dá para comprar fração de cota na B3)
    const tot = Number(A.valor_total) || 0, unid = id => (o && typeof o.unit === "function" ? Number(o.unit(id)) || 0 : 0);
    const soM3 = r => r.m3 != null && r.m3 >= r.valor - 0.01;      // posição 100% Markov 3: fora do HRP
    const ajusta = r => r.w > 0 && !soM3(r) && Math.abs(r.delta_hrp) >= Math.max(1, 0.005 * tot, 0.5 * unid(r.id));
    const nAj = todas.filter(ajusta).length;
    host.innerHTML = `<table class="q-tbl q-cmp"><thead><tr><th></th><th class="num">${tx("Hoje", "Today")}</th><th class="num">HRP</th></tr></thead><tbody>
      ${cmp(tx("Volatilidade", "Volatility"), pc(a.vol), pc(h.vol))}${cmp(tx("Pior queda (2a)", "Max drawdown"), pc(a.max_dd), pc(h.max_dd))}
      ${cmp("ES 97,5%", pc(a.es975, 2), pc(h.es975, 2))}${cmp(tx("Fontes de risco independentes", "Independent bets"), nf(a.enb), nf(h.enb))}</tbody></table>
      ${pode ? `<p class="q-adj-hint">${tx("Escolha o que seguir. O ajuste usa só o dinheiro que já está na carteira, ao preço de hoje: o total não muda. Ao ajustar um ativo, o valor sai dos ativos que estão acima do peso do HRP (ou vai para os que estão abaixo). A nota é recalculada na hora. Não envia ordens: a compra e a venda você faz na sua corretora.", "Pick what to follow. Adjusting only uses the money already in the portfolio, at today's price: the total does not change. Adjusting one asset takes the money from assets above their HRP weight (or sends it to those below). The score is recalculated at once. No orders are sent: you trade at your broker.")}</p>
        <span role="status" aria-live="polite" class="add-msg" id="qHrpMsg"></span>` : ""}
      <table class="q-tbl q-hrp"><thead><tr><th>${tx("Ativo", "Asset")}</th><th class="num">${tx("Hoje", "Today")}</th><th class="num">HRP</th><th class="num">${tx("Ajuste", "Change")}</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><b>${esc(r.label)}</b>${r.sinal ? ` <small class="q-sig">${tx("sinal Seven7", "Seven7 signal")}</small>` : ""}</td><td class="num">${pc(r.w)}</td><td class="num">${pc(r.w_hrp)}</td>
        ${soM3(r) ? `<td class="num"><span class="q-ok q-m3">${tx("Markov 3: fora do HRP", "Markov 3: outside HRP")}</span></td></tr>` : `<td class="num ${r.delta_hrp > 0 ? "pos" : "neg"}">${r.delta_hrp > 0 ? tx("+ comprar ", "+ buy ") : tx("− vender ", "− sell ")}${money(Math.abs(r.delta_hrp))}
        ${pode ? `<div class="q-adj-c">${ajusta(r) ? `<button class="btn btn-ghost q-adj" data-id="${esc(r.id)}" aria-label="${tx("Ajustar", "Adjust")} ${esc(r.label)}">${tx("Ajustar", "Adjust")}</button>` : `<span class="q-ok">${tx("no peso", "on weight")}</span>`}</div>` : ""}</td></tr>`}`).join("")}</tbody></table>
      ${todas.length > 15 ? `<button class="btn btn-ghost q-mais" id="qHrpMais">${HRP_TODOS ? tx("Mostrar só os 15 maiores ajustes", "Show the 15 largest changes") : tx(`Ver todos os ${todas.length} ativos`, `See all ${todas.length} assets`)}</button>` : ""}
      ${pode && nAj > 1 ? `<div class="q-todos"><button class="btn btn-ghost" id="qHrpTodos">${tx(`Ajustar todos (${nAj} ativos)`, `Adjust all (${nAj} assets)`)}</button></div>` : ""}
      ${h.vol > a.vol * 1.03 ? `<div class="q-alert">${tx(`<b>Atenção:</b> aqui o HRP <b>aumentaria</b> a volatilidade (${pc(a.vol)} → ${pc(h.vol)}). Ele espalha o risco entre mais fontes independentes (${nf(a.enb)} → ${nf(h.enb)}), mas seu portfólio de hoje já é menos volátil — normalmente porque um ativo de baixa volatilidade e baixa correlação (como o hedge) pesa muito. Se a sua prioridade é oscilar menos, mantenha; se é não depender de poucos ativos, siga o HRP.`,
        `<b>Note:</b> here HRP would <b>raise</b> volatility (${pc(a.vol)} → ${pc(h.vol)}). It spreads risk across more bets (${nf(a.enb)} → ${nf(h.enb)}), but today's portfolio is already less volatile — usually because a low-vol, low-correlation asset (like the hedge) weighs a lot. If your priority is lower swings, keep it; if it is not depending on few assets, follow HRP.`)}</div>` : ""}
      <div class="q-note">${tx("HRP (López de Prado): agrupa ativos parecidos e divide o risco entre os grupos — não usa previsão de retorno, por isso é estável. As posições da estratégia Markov 3 ficam de fora: o tamanho delas vem da regra de risco da própria estratégia, e o HRP redistribui só o resto. É uma sugestão, não uma recomendação individual.",
        "HRP (López de Prado): clusters similar assets and splits risk across clusters — no return forecast, hence stable. Markov 3 positions stay out: their size comes from the strategy's own risk rule, and HRP only redistributes the rest. A suggestion, not individual advice.")}</div>`;
    const msg = host.querySelector("#qHrpMsg");
    const mais = host.querySelector("#qHrpMais");
    if (mais) mais.onclick = () => { HRP_TODOS = !HRP_TODOS; hrpView(host, A, o); };
    host.querySelectorAll(".q-adj").forEach(b => b.onclick = () => o.onApply(A, [b.dataset.id], msg, b));
    const td = host.querySelector("#qHrpTodos");
    if (td) td.onclick = () => {                       // confirmação na própria página (dois toques), sem janela do navegador
      if (!td.classList.contains("confirma")) {
        td.classList.add("confirma"); td.textContent = tx(`Confirmar: ajustar os ${nAj} ativos`, `Confirm: adjust all ${nAj} assets`);
        setTimeout(() => { if (td.isConnected && td.classList.contains("confirma")) { td.classList.remove("confirma"); td.textContent = tx(`Ajustar todos (${nAj} ativos)`, `Adjust all (${nAj} assets)`); } }, 6000);
        return;
      }
      o.onApply(A, null, msg, td);
    };
  }

  // ---------------- correlação ----------------
  let CORR_JAN = "2a";                                 // janela da correlação: "2a" (2 anos) | "3m" (últimos 3 meses)
  function corr(host, A, o) {
    set(A, o); if (empty(host, A)) return;
    const C = A.corr || {}, lb = C.labels || [];
    if (lb.length < 2) { host.innerHTML = ""; return; }
    const tem3m = Array.isArray(C.m3m) && C.m3m.length === lb.length;
    if (!tem3m) CORR_JAN = "2a";
    const M = CORR_JAN === "3m" ? C.m3m : (C.m || []);
    const media = X => { let sm = 0, n = 0; X.forEach((r, a) => r.forEach((v, b) => { if (a !== b) { sm += v; n++; } })); return n ? sm / n : null; };
    const col = v => v >= 0 ? `rgba(255,77,94,${Math.min(1, v).toFixed(2)})` : `rgba(38,208,124,${Math.min(1, -v).toFixed(2)})`;
    const num = v => (v >= 0.995 ? "1" : (v < 0 ? "−" : "") + nf(Math.abs(v), 2).replace(/^0/, ""));   // ",45" / "−,12" — cabe na célula
    const quando = A.asof ? new Date(A.asof).toLocaleDateString(loc(), { day: "2-digit", month: "2-digit", year: "numeric" }) : "";
    const m2 = media(C.m || []), m3 = tem3m ? media(C.m3m) : null;
    host.innerHTML = `<div class="q-corr-top">
        ${tem3m ? `<div class="seg q-corr-jan" role="tablist">${[["2a", tx("2 anos", "2 years")], ["3m", tx("Últimos 3 meses", "Last 3 months")]].map(([k, l]) => `<button role="tab" aria-selected="${CORR_JAN === k}" class="${CORR_JAN === k ? "on" : ""}" data-j="${k}">${l}</button>`).join("")}</div>` : ""}
        <span class="q-corr-med">${tx("Correlação média", "Average correlation")}: <b>${nf(m2, 2)}</b>${m3 != null ? ` ${tx("em 2 anos", "over 2 years")} · <b class="${m3 > m2 + 0.05 ? "neg" : m3 < m2 - 0.05 ? "pos" : ""}">${nf(m3, 2)}</b> ${tx("nos últimos 3 meses", "in the last 3 months")}` : ""}</span></div>
      <div class="q-corr-wrap"><div class="q-corr q-corr-n" style="grid-template-columns:84px repeat(${lb.length},minmax(36px,1fr))">
      <span></span>${lb.map(l => `<span class="q-ch">${esc(l)}</span>`).join("")}
      ${M.map((r, i) => `<span class="q-cl">${esc(lb[i])}</span>${r.map((v, j) => `<span class="q-cc ${Math.abs(v) >= 0.55 ? "forte" : ""}" style="background:${col(v)}" title="${esc(lb[i])} × ${esc(lb[j])}: ${nf(v, 2)}">${i === j ? "" : num(v)}</span>`).join("")}`).join("")}</div></div>
      <div class="q-note">${tx("De −1 a +1. Vermelho = andam juntos (diversificam pouco) · verde = andam em direções opostas (protegem). ", "From −1 to +1. Red = move together (little diversification) · green = move oppositely (hedge). ")}
        ${tx(`Medida com retornos diários e recalculada todo dia (última: ${quando}). Se a média dos últimos 3 meses sobe, seus ativos passaram a cair juntos — comum em crises.`, `Measured on daily returns and recalculated every day (latest: ${quando}). If the 3-month average rises, your assets started falling together — common in crises.`)}</div>`;
    host.querySelectorAll(".q-corr-jan button").forEach(b => b.onclick = () => { CORR_JAN = b.dataset.j; corr(host, A, o); });
  }

  function formulas(host) {
    host.innerHTML = `<details class="q-form"><summary>${tx("Como calculamos (fórmulas)", "How we calculate (formulas)")}</summary><ul>
      <li><b>${tx("Retornos", "Returns")}</b>: ${tx("diários, na moeda do portfólio (câmbio pela PTAX/BCB), últimos 504 pregões, pesos de hoje.", "daily, in portfolio currency (FX by BCB PTAX), last 504 sessions, today's weights.")}</li>
      <li><b>${tx("Volatilidade", "Volatility")}</b>: σ = σ<sub>d</sub>·√252</li>
      <li><b>Drawdown</b>: DD<sub>t</sub> = V<sub>t</sub> / max<sub>s≤t</sub> V<sub>s</sub> − 1</li>
      <li><b>VaR 95% / ES 97,5%</b>: ${tx("históricos de 1 dia — quantil de 5% e média abaixo do quantil de 2,5%", "1-day historical — 5% quantile and mean below the 2.5% quantile")}</li>
      <li><b>${tx("Covariância", "Covariance")}</b>: Σ = δ·m·I + (1−δ)·S ${tx("(Ledoit-Wolf, δ ótimo)", "(Ledoit-Wolf, optimal δ)")}</li>
      <li><b>${tx("Contribuição ao risco", "Risk contribution")}</b>: RC<sub>i</sub> = w<sub>i</sub>(Σw)<sub>i</sub> / (wᵀΣw) · ${tx("fontes de risco independentes", "independent bets")} = (Σ w<sub>i</sub>σ<sub>i</sub> / σ<sub>p</sub>)² ${tx("— a razão de diversificação ao quadrado: desconta os ativos que andam juntos", "— the squared diversification ratio: discounts assets that move together")}</li>
      <li><b>Beta</b>: β = cov(r<sub>p</sub>, r<sub>b</sub>) / var(r<sub>b</sub>)</li>
      <li><b>${tx("Fronteira", "Frontier")}</b>: min wᵀΣw ${tx("sujeito a", "s.t.")} wᵀμ = alvo, Σw = 1, w ≥ 0 · μ ${tx("encolhido 50% para a média", "shrunk 50% to the mean")}</li>
      <li><b>HRP</b>: ${tx("distância", "distance")} d = √(½(1−ρ)) → ${tx("árvore (single linkage) → ordem quase-diagonal → bissecção recursiva com variância inversa", "tree (single linkage) → quasi-diagonal order → recursive bisection by inverse variance")}</li>
      <li><b>${tx("Renda fixa", "Fixed income")}</b>: ${tx("acúmulo pelo indexador (CDI/Selic/IPCA do BCB) ou taxa pré — sem marcação a mercado (o risco de juros de títulos longos não aparece).", "accrual by index (BCB CDI/Selic/IPCA) or fixed rate — no mark-to-market (long-bond rate risk not shown).")}</li></ul></details>`;
  }

  function full(host, A, o) {
    set(A, o);
    if (empty(host, A)) return;
    const eLaudo = document.documentElement.getAttribute("data-theme") === "laudo";
    host.innerHTML = (eLaudo ? `<div id="qHealth"></div>` : `<div class="q-card"><div class="q-h">${tx("Saúde do portfólio", "Portfolio health")}</div><div id="qHealth"></div></div>`) + `
      ${A.dividendos ? `<div class="q-card"><div class="q-h">${tx("Dividendos e rendimentos", "Dividends and income")}</div><div id="qDiv"></div></div>` : ""}
      <div class="q-card"><div class="q-h">${tx("Números de risco", "Risk numbers")}</div><div id="qMetrics"></div></div>
      <div class="q-2col"><div class="q-card"><div class="q-h">${tx("Quem carrega o risco", "Who carries the risk")}</div><div id="qRisk"></div></div>
        <div class="q-card"><div class="q-h">${tx("Fronteira eficiente — onde você está", "Efficient frontier — where you stand")}</div><div id="qFront"></div></div></div>
      <div class="q-2col"><div class="q-card"><div class="q-h">${tx("Drawdown", "Drawdown")}</div><div id="qDD"></div></div>
        <div class="q-card"><div class="q-h">${tx("Otimização sugerida (HRP)", "Suggested optimization (HRP)")}</div><div id="qHRP"></div></div></div>
      <div class="q-card"><div class="q-h">${tx("Correlação entre os ativos", "Correlation between assets")}</div><div id="qCorr"></div></div><div id="qForm"></div>`;
    const g = id => host.querySelector("#" + id);
    (eLaudo ? laudo : health)(g("qHealth"), A, o); if (A.dividendos) dividends(g("qDiv"), A, o); metrics(g("qMetrics"), A, o); risk(g("qRisk"), A, o); frontier(g("qFront"), A, o);
    dd(g("qDD"), A, o); hrpView(g("qHRP"), A, o); corr(g("qCorr"), A, o); formulas(g("qForm"));
  }


  // ---------------- imagem da nota p/ redes sociais (Stories 1080×1920 · Feed 1080×1350) ----------------
  // Só a nota e os 5 semáforos — SEM nome de ativo e SEM valores: dá para postar sem expor a carteira.
  const IMG_T = {
    risco: [["Risco", "Risk"], [["acima do mercado", "above the market"], ["parecido com o mercado", "similar to the market"], ["abaixo do mercado", "below the market"]]],
    queda: [["Queda atual", "Drawdown"], [["queda forte", "deep"], ["em correção", "correcting"], ["perto do topo", "near the high"]]],
    concentracao: [["Concentração", "Concentration"], [["um ativo domina", "one asset dominates"], ["atenção", "watch"], ["risco bem distribuído", "well spread"]]],
    diversificacao: [["Diversificação", "Diversification"], [["pouca", "low"], ["razoável", "fair"], ["boa", "good"]]],
    eficiencia: [["Eficiência", "Efficiency"], [["dá para reduzir o risco", "risk can drop"], ["dá para melhorar", "room to improve"], ["perto do eficiente", "near efficient"]]],
  };
  function scoreCanvas(A, o) {
    L = (o && o.lang) || "pt";
    const story = !o || o.format !== "feed", W = 1080, H = story ? 1920 : 1350, en = L === "en" ? 1 : 0;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"), F = (w, px) => `${w} ${px}px "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;
    const COL = ["#f87171", "#fbbf24", "#34d399"], cor = A.nota >= 75 ? COL[2] : A.nota >= 50 ? COL[1] : COL[0];
    g.fillStyle = "#070b14"; g.fillRect(0, 0, W, H);
    const glow = (x, y, r, col) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, "rgba(7,11,20,0)"); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
    glow(W * 0.85, H * 0.18, 720, "rgba(14,84,120,.55)"); glow(W * 0.08, H * 0.92, 760, "rgba(60,40,130,.5)");
    g.textBaseline = "alphabetic"; g.textAlign = "left";
    const y0 = story ? 270 : 110;
    g.fillStyle = "#fff"; g.font = F(700, 54); g.fillText("Seven7", 80, y0);
    g.fillStyle = "#7f8ea8"; g.font = F(400, 30); g.fillText(tx("plataforma quant", "quant platform"), 80 + g.measureText("Seven7").width * 1.8 + 26, y0 - 2);
    g.textAlign = "center"; g.fillStyle = "#cbd5e1"; g.font = F(600, story ? 50 : 44);
    g.fillText(tx("A nota de saúde da minha carteira", "My portfolio health score"), W / 2, y0 + (story ? 170 : 110));
    // anel
    const cy = y0 + (story ? 470 : 330), R = story ? 220 : 165;
    g.lineWidth = story ? 38 : 30; g.lineCap = "round";
    g.strokeStyle = "#1b2740"; g.beginPath(); g.arc(W / 2, cy, R, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = cor; g.beginPath(); g.arc(W / 2, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, A.nota / 100)); g.stroke();
    g.fillStyle = "#fff"; g.font = F(800, story ? 190 : 140); g.fillText(String(A.nota), W / 2, cy + (story ? 52 : 38));
    g.fillStyle = "#7f8ea8"; g.font = F(400, story ? 40 : 34); g.fillText("/100", W / 2, cy + (story ? 112 : 88));
    // semáforos
    const luzes = (A.luzes || []).filter(x => IMG_T[x.k]), rowH = story ? 88 : 66, x0 = 150;
    let y = cy + R + (story ? 130 : 95);
    g.textAlign = "left";
    luzes.forEach(x => {
      const t = IMG_T[x.k];
      g.fillStyle = COL[x.nivel] || COL[1]; g.beginPath(); g.arc(x0, y - (story ? 15 : 12), story ? 17 : 14, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fff"; g.font = F(700, story ? 44 : 36); g.fillText(t[0][en], x0 + 48, y);
      const w = g.measureText(t[0][en]).width;
      g.fillStyle = "#94a3b8"; g.font = F(400, story ? 38 : 31); g.fillText("  " + t[1][x.nivel][en], x0 + 48 + w, y);
      y += rowH;
    });
    // chamada
    const yb = H - (story ? 360 : 190);
    g.textAlign = "center"; g.fillStyle = "#fff"; g.font = F(800, story ? 68 : 56); g.fillText(tx("E a sua, tira quanto?", "What does yours score?"), W / 2, yb);
    const bw = 640, bh = story ? 96 : 84, bx = (W - bw) / 2, by = yb + (story ? 44 : 34), rr = 26;
    g.fillStyle = "#38d6f5"; g.beginPath(); g.moveTo(bx + rr, by); g.arcTo(bx + bw, by, bx + bw, by + bh, rr); g.arcTo(bx + bw, by + bh, bx, by + bh, rr); g.arcTo(bx, by + bh, bx, by, rr); g.arcTo(bx, by, bx + bw, by, rr); g.fill();
    g.fillStyle = "#04121a"; g.font = F(700, story ? 44 : 40); g.fillText("seven7invest.com", W / 2, by + bh / 2 + 15);
    g.fillStyle = "#7f8ea8"; g.font = F(400, story ? 30 : 26); g.fillText(tx("grátis · leva 1 minuto · sem cadastro", "free · takes 1 minute · no sign-up"), W / 2, by + bh + (story ? 54 : 44));
    return c;
  }
  // gera e entrega: no celular abre o menu de compartilhar (Instagram, WhatsApp…); no computador baixa o PNG
  async function shareImage(A, o) {
    const c = scoreCanvas(A, o), nome = `seven7-nota-${A.nota}-${o && o.format === "feed" ? "feed" : "stories"}.png`;
    const blob = await new Promise(r => c.toBlob(r, "image/png"));
    const file = new File([blob], nome, { type: "image/png" });
    if (/Android|iPhone|iPad/i.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: tx("Minha carteira tirou " + A.nota + "/100 na Seven7. E a sua? seven7invest.com", "My portfolio scored " + A.nota + "/100 on Seven7. Yours? seven7invest.com") }); return "share"; }
      catch (e) { if (e && e.name === "AbortError") return "cancel"; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    return "download";
  }
  // botões prontos (home e Minha mesa): onUse(formato, modo) p/ o analytics
  function shareButtons(host, A, o) {
    L = (o && o.lang) || "pt";
    if (!host || !A || A.nota == null) return;
    host.innerHTML = `<span>${tx("Postar minha nota:", "Post my score:")}</span>
      <button class="btn btn-primary" data-f="story">${tx("Imagem p/ Stories", "Image for Stories")}</button>
      <button class="btn btn-ghost" data-f="feed">${tx("Imagem p/ Feed", "Image for Feed")}</button>`;
    host.querySelectorAll("button").forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { const m = await shareImage(A, { lang: (o && o.lang) || "pt", format: b.dataset.f }); if (o && o.onUse) o.onUse(b.dataset.f, m); } finally { b.disabled = false; }
    });
  }

  window.S7Quant = { full, laudo, health, dividends, metrics, risk, dd, frontier, hrp: hrpView, hrpPlan, corr, formulas, scoreCanvas, shareImage, shareButtons };
  if (window.__s7QuantPending) { const f = window.__s7QuantPending; delete window.__s7QuantPending; f(); }
})();
