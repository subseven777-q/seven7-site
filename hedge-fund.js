/* Seven7: Hedge Fund Pessoal (hedge-fund.html).
   Público: data/hedge_publico.json (só números). Assinantes: member_payloads "hedge_fund" (curva, posições, regras, prompts). */
(function () {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const EN = () => !!(window.S7App && window.S7App.lang === "en");
  const tx = (pt, en) => (EN() ? en : pt), L = o => (o ? (EN() ? o.en : o.pt) : "");
  const nf = (v, d = 2) => Number(v).toLocaleString(EN() ? "en-US" : "pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = (v, d = 2) => { if (v == null || !isFinite(v)) return "—"; const r = Number(v.toFixed(d)); return (r > 0 ? "+" : "") + nf(r === 0 ? 0 : r, d) + "%"; };
  const cor = v => (v > 0.005 ? "es-pos" : v < -0.005 ? "es-neg" : "");
  const data = s => { const [a, m, d] = s.slice(0, 10).split("-"); return EN() ? `${m}/${d}/${a}` : `${d}/${m}/${a}`; };
  const isoDe = s => s.split("/").reverse().join("-");
  const PLATS = ["MetaTrader 5 (Python)", "MetaTrader 5 (MQL5)", "Interactive Brokers (Python)", "cTrader (C#)", "NinjaTrader 8 (C#)", "TradingView (Pine Script)", "QuantConnect (Python)"];
  const PV = /[?&]preview=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  let D = null, P = null, plat = PLATS[0], outra = "", capital = 100000;

  const pontos = r => [[r.inicio, 0], ...r.serie];
  function escala(ps, W, H) {
    const t = ps.map(p => Date.parse(p[0])), a = t[0], b = Math.max(t[t.length - 1], a + 864e5);
    const v = ps.map(p => p[1]); let lo = Math.min(0, ...v), hi = Math.max(0, ...v);
    if (hi - lo < 0.2) { const f = (0.2 - hi + lo) / 2; lo -= f; hi += f; }              // variação mínima: 0,2 ponto
    const m = (hi - lo) * 0.08; lo -= m; hi += m;
    return { X: i => (t[i] - a) / (b - a) * W, Y: y => H - (y - lo) / (hi - lo) * H };
  }
  function linha(r, W, H) {
    const ps = pontos(r), e = escala(ps, W, H);
    return `<line class="es-zero" x1="0" x2="${W}" y1="${e.Y(0).toFixed(1)}" y2="${e.Y(0).toFixed(1)}"/><path d="${ps.map((p, i) => `${i ? "L" : "M"}${e.X(i).toFixed(1)},${e.Y(p[1]).toFixed(1)}`).join("")}"/>`;
  }
  function prompt(e) {
    const txt = e.prompt.split("[[PLATAFORMA]]").join(plat === "outra" ? (outra.trim() || tx("[escreva a sua plataforma]", "[type your platform]")) : plat)
      .split("[[CAPITAL]]").join(Number(capital).toLocaleString("pt-BR"));
    return EN() ? "Answer me in English. The specification below is written in Portuguese and uses a comma as the decimal separator; follow it exactly.\n\n" + txt : txt;
  }
  const din = v => "US$ " + nf(v, 0);
  const falta = t => `<span class="es-falta">${t}</span>`;
  function grupo(titulo, itens) {
    return `<h4 class="es-gt">${titulo}</h4><dl class="es-met">${itens.filter(Boolean).map(x => `<div><dt>${x[0]}</dt><dd class="${x[2] || ""}">${x[1]}</dd></div>`).join("")}</dl>`;
  }
  const tempo = h => (h == null ? "—" : h < 1 ? nf(h * 60, 0) + " min" : h < 48 ? nf(h, 1) + " h" : nf(h / 24, 1) + tx(" dias", " days"));
  function metricas(r) {
    const p3 = v => pct(v, 3), esp = falta(tx(`com 20 pregões (hoje ${r.dias})`, `after 20 sessions (now ${r.dias})`)), sem = falta(tx("sem fechadas", "none closed"));
    const raz = v => (v != null ? nf(v) : r.dias >= 20 ? "—" : esp);
    return grupo(tx("Retorno", "Return"), [
      [tx("Capital virtual hoje", "Virtual capital today"), din(r.capital)], [tx("Retorno", "Return"), pct(r.total), cor(r.total)],
      [tx("Melhor dia", "Best day"), pct(r.melhor_dia)], [tx("Pior dia", "Worst day"), pct(r.pior_dia)], [tx("Dias positivos", "Positive days"), r.dias_pos == null ? "—" : nf(r.dias_pos, 0) + "%"]])
    + grupo(tx("Risco", "Risk"), [
      [tx("Maior queda", "Maximum drawdown"), pct(r.queda)], [tx("Maior tempo abaixo do pico", "Longest time below peak"), nf(r.dias_queda, 0) + tx(" dias", " days")],
      [tx("Volatilidade ao ano", "Annual volatility"), r.vol != null ? nf(r.vol, 1) + "%" : raz(null)], ["Sharpe", raz(r.sharpe)], ["Sortino", raz(r.sortino)]])
    + grupo(tx("Operações", "Trades"), [
      [tx("Fechadas", "Closed"), nf(r.fechadas, 0)], [tx("Abertas agora", "Open now"), nf(r.abertas, 0)]].concat(!r.fechadas ? [[tx("Acerto", "Win rate"), sem]] : [
      [tx("Acerto", "Win rate"), nf(r.acerto, 0) + "%"], [tx("Fator de lucro", "Profit factor"), r.fator == null ? "—" : nf(r.fator)],
      [tx("Média por operação", "Average trade"), p3(r.media)], [tx("Média sem as 3 melhores e 3 piores", "Average without the 3 best and 3 worst"), r.media_sem == null ? "—" : p3(r.media_sem)],
      [tx("Ganho médio", "Average win"), p3(r.media_ganho)], [tx("Perda média", "Average loss"), p3(r.media_perda)],
      [tx("Maior ganho", "Largest win"), p3(r.maior_ganho)], [tx("Maior perda", "Largest loss"), p3(r.maior_perda)],
      [tx("Perdas seguidas", "Losing streak"), nf(r.seq_perdas, 0)], [tx("Duração média", "Average duration"), tempo(r.horas)]],
      r.comissao == null ? [] : [[tx("Comissão", "Commission"), p3(r.comissao)], [tx("Financiamento e aluguel", "Financing and borrow"), p3(r.financiamento)]]));
  }
  function resultado(e) {
    const r = e.resultado, v = isoDe(e.versao);
    if (!r) return `<h3>${tx("Resultado ao vivo", "Live result")}</h3><p class="es-nota">${e.id === "markov3" ? tx("Ainda não houve operação. A estratégia só compra quando o S&P 500 fecha acima da média de 100 pregões.", "No trades yet. The strategy only buys when the S&P 500 closes above its 100-session average.") : tx("Ainda não houve operação.", "No trades yet.")}</p>`;
    const notas = [];
    if (r.gestor && r.gestor.n) notas.push(tx(`Inclui ${r.gestor.n} ${r.gestor.n > 1 ? "operações que o gestor encerrou" : "operação que o gestor encerrou"} antes da regra, com ${pct(r.gestor.total).replace("%", "")} pontos percentuais. O prompt não reproduz essas saídas.`, `Includes ${r.gestor.n} ${r.gestor.n > 1 ? "trades" : "trade"} the manager closed before the rule did, worth ${pct(r.gestor.total).replace("%", "")} percentage points. The prompt does not reproduce those exits.`));
    if (e.id === "kalman") notas.push(tx("Opera sempre 1 ação, então quase todo o capital fica parado e os números são muito pequenos.", "It always trades 1 share, so almost all the capital sits idle and the numbers are tiny."));
    if (r.inicio < D.inicio_diario && e.id !== "ia") notas.push(tx(`O registro diário começou em ${data(D.inicio_diario)}; antes dessa data o gráfico liga o início direto ao primeiro registro, e as métricas por dia não contam esse trecho.`, `Daily records began on ${data(D.inicio_diario)}; before that date the chart joins the start directly to the first record, and daily metrics leave that stretch out.`));
    if (v > r.inicio) notas.push(tx(`A regra atual vale desde ${data(v)}. Os dias anteriores usaram versões antigas da mesma estratégia.`, `The current rule has been in force since ${data(v)}. Earlier days used older versions of the same strategy.`));
    if (e.id === "tsmom") notas.push(tx("O acerto das fechadas engana aqui: a estratégia encerra cedo o que perde e mantém aberto o que ganha.", "The closed-trade win rate misleads here: the strategy closes losers early and keeps winners open."));
    return `<h3>${tx("Resultado ao vivo", "Live result")}</h3>
      <figure class="es-graf" data-graf="${e.id}"><div class="es-leit" aria-hidden="true">${tx("Retorno em %, sobre US$ 100 mil", "Return in %, on US$ 100,000")}</div>
        <svg viewBox="0 0 600 190" preserveAspectRatio="none" role="img" aria-label="${tx("Resultado acumulado", "Cumulative result")}: ${pct(r.total)} ${tx("desde", "since")} ${data(r.inicio)}">${linha(r, 600, 190)}</svg>
        <div class="es-eixo"><span>${data(r.inicio)}</span><span>${data(r.serie[r.serie.length - 1][0])}</span></div></figure>
      ${metricas(r)}${notas.map(n => `<p class="es-nota">${n}</p>`).join("")}`;
  }
  function campos() {
    return `<div class="es-campos"><label>${tx("Plataforma", "Platform")}<select data-plat>${PLATS.map(p => `<option${p === plat ? " selected" : ""}>${p}</option>`).join("")}<option value="outra"${plat === "outra" ? " selected" : ""}>${tx("Outra", "Other")}</option></select></label>
      <label data-outra${plat === "outra" ? "" : " hidden"}>${tx("Qual?", "Which one?")}<input data-outra-in maxlength="60" value="${esc(outra)}"></label>
      <label>${tx("Capital em US$", "Capital in US$")}<input data-cap inputmode="numeric" value="${Number(capital).toLocaleString(EN() ? "en-US" : "pt-BR")}"></label>
      <button type="button" class="btn btn-primary" data-copia>${tx("Copiar prompt", "Copy prompt")}</button></div>`;
  }
  function item(e) {
    const r = e.resultado;
    return `<details class="es-item" id="${e.id}"><summary><span><span class="es-nome">${esc(L(e.nome))}</span>${e.situacao === "pausada" ? `<span class="es-pausa">${tx("Pausada", "Paused")}</span>` : ""}<span class="es-ativo">${esc(L(e.ativo))}</span></span>
      ${r ? `<svg class="es-mini" viewBox="0 0 150 40" preserveAspectRatio="none" aria-hidden="true">${linha(r, 150, 40)}</svg>` : "<span class=\"es-mini\"></span>"}
      <span class="es-num">${r ? `<b class="${cor(r.total)}">${pct(r.total)}</b><small>${tx("desde", "since")} ${data(r.inicio).slice(0, 5)}</small>` : `<small>${tx("sem operações", "no trades")}</small>`}</span><i class="es-seta" aria-hidden="true"></i></summary>
      <div class="es-corpo" data-corpo="${e.id}"></div></details>`;
  }
  function corpo(e) {
    return `<p class="es-resumo">${esc(L(e.resumo))}</p>
      <div class="es-duas"><section><h3>${tx("Regra", "Rule")}</h3><dl class="es-regra">${L(e.regra).map(x => `<dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd>`).join("")}</dl></section><section>${resultado(e)}</section></div>
      <section class="es-evid"><h3>${tx("Posição agora", "Current position")}</h3>${tabela(D.fundo.posicoes.filter(p => p.e === e.id)) || `<p>${tx("Sem posição aberta neste momento.", "No open position right now.")}</p>`}</section>
      <section class="es-evid"><h3>${tx("O que os testes dizem", "What the tests say")}</h3><p>${esc(L(e.evid))}</p></section>
      <section class="es-evid"><h3>${tx("Fonte", "Source")}</h3><ul class="es-fontes">${e.fontes.map(f => `<li>${f[1] ? `<a href="${esc(f[1])}" target="_blank" rel="noopener">${esc(f[0])}</a>` : esc(f[0])}</li>`).join("")}</ul></section>
      <section class="es-prompt"><h3>${tx("Prompt para automatizar", "Prompt to automate it")}</h3>
        <p class="es-nota">${tx("Escolha a plataforma e o capital, copie e cole na sua IA. O robô nasce em simulação e traz testes para você conferir se ficou igual ao nosso.", "Pick your platform and capital, copy it and paste it into your AI. The bot starts in simulation and includes tests so you can check it matches ours.")}${e.aviso ? " " + esc(L(e.aviso)) : ""}</p>
        ${campos()}<pre class="es-txt" tabindex="0" aria-label="${tx("Texto do prompt", "Prompt text")}">${esc(prompt(e))}</pre></section>`;
  }
  // ---------------------------------------------------------------- posições
  const preco = (v, c) => nf(v, c);
  function tabela(ps) {
    if (!ps.length) return "";
    const st = ps.some(p => p.stop != null);
    const cab = [tx("Ativo", "Asset"), tx("Lado", "Side"), tx("Tamanho", "Size"), tx("Entrada", "Entry"), tx("Agora", "Now")].concat(st ? ["Stop"] : [], [tx("Variação", "Change"), tx("No fundo", "On the fund"), tx("Desde", "Since")]);
    return `<div class="hf-rola" tabindex="0" role="region" aria-label="${tx("Posições abertas", "Open positions")}"><table class="hf-tab hf-pos"><thead><tr>${cab.map(c => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>${ps.map(p => `<tr>
      <th scope="row">${esc(L(p.ativo))}</th><td><span class="hf-lado ${p.lado > 0 ? "hf-c" : "hf-v"}">${p.lado > 0 ? tx("Comprado", "Long") : tx("Vendido", "Short")}</span></td>
      <td>${nf(p.peso, 1)}%</td><td>${preco(p.entrada, p.casas)}</td><td>${preco(p.preco, p.casas)}</td>${st ? `<td>${p.stop != null ? preco(p.stop, p.casas) : "—"}</td>` : ""}
      <td class="${cor(p.var)}">${pct(p.var)}</td><td class="${cor(p.res)}">${pct(p.res, 3)}</td><td>${data(p.desde)}</td></tr>`).join("")}</tbody></table></div>`;
  }
  const kpi = (n, v, c) => `<div><dt>${n}</dt><dd class="${c || ""}">${v}</dd></div>`;
  const razao = (v, dias) => (v != null ? nf(v) : `<span class="es-falta">${tx(`com 20 pregões (hoje ${dias})`, `after 20 sessions (now ${dias})`)}</span>`);
  const gestorTxt = (g, t) => (!g || !g.n ? "" : `<p class="hf-aviso">${tx(`O gestor acompanha o mercado durante o dia e pode encerrar uma operação antes da regra. Foram ${g.n} saídas assim, com ${pct(g.total).replace("%", "")} pontos percentuais do retorno de ${pct(t)}. Elas contam para a estratégia que abriu a operação.`, `The manager follows the market during the day and may close a trade before the rule does. There were ${g.n} such exits, worth ${pct(g.total).replace("%", "")} percentage points of the ${pct(t)} return. They count toward the strategy that opened the trade.`)}</p>`);
  const quando = d => new Date(d).toLocaleString(EN() ? "en-US" : "pt-BR", { dateStyle: "short", timeStyle: "short" });
  // ---------------------------------------------------------------- visitante: só números
  function publico() {
    const f = P.fundo, ord = [...P.estrategias].sort((a, b) => (b.resultado ? b.resultado.total : -1e9) - (a.resultado ? a.resultado.total : -1e9));
    const curta = (v, dias) => (v != null ? nf(v) : `<span class="es-falta">${tx(`${dias} de 20 pregões`, `${dias} of 20 sessions`)}</span>`);
    return `<div class="hf-mesa"><div class="hf-topo"><div><h2>${tx("O fundo inteiro", "The whole fund")}</h2><p>${tx("Desde", "Since")} ${data(f.inicio)}. ${tx("Atualizado em", "Updated")} ${quando(P.atualizado)}.</p></div><b class="hf-grande ${cor(f.total)}">${pct(f.total)}</b></div>
        <dl class="hf-kpis">${kpi("Sharpe", razao(f.sharpe, f.dias))}${kpi("Sortino", razao(f.sortino, f.dias))}${kpi(tx("Maior queda", "Maximum drawdown"), pct(f.queda))}${kpi(tx("Volatilidade ao ano", "Annual volatility"), f.vol != null ? nf(f.vol, 1) + "%" : razao(null, f.dias))}</dl>${gestorTxt(f.gestor, f.total)}</div>
      <h2 class="hf-h2">${tx("Cada estratégia", "Each strategy")}</h2>
      <p class="es-info">${tx("Cada uma tem a própria carteira virtual de US$ 100 mil, medida em separado.", "Each one runs its own US$ 100,000 virtual portfolio, measured separately.")}</p>
      <div class="hf-rola hf-rola-p" tabindex="0" role="region" aria-label="${tx("Estratégias", "Strategies")}"><table class="hf-tab"><thead><tr>${[tx("Estratégia", "Strategy"), tx("Retorno", "Return"), "Sharpe", "Sortino", tx("Maior queda", "Max drawdown"), tx("Desde", "Since")].map(c => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>${ord.map(e => { const r = e.resultado; return `<tr><th scope="row">${esc(L(e.nome))}${e.situacao === "pausada" ? `<span class="es-pausa">${tx("Pausada", "Paused")}</span>` : ""}<small>${esc(L(e.ativo))}</small></th>${r ? `<td class="${cor(r.total)}"><b>${pct(r.total)}</b></td><td>${curta(r.sharpe, r.dias)}</td><td>${curta(r.sortino, r.dias)}</td><td>${pct(r.queda)}</td><td>${data(r.inicio)}</td>` : `<td colspan="5"><span class="es-falta">${tx("sem operações", "no trades")}</span></td>`}</tr>`; }).join("")}</tbody></table></div>`;
  }
  function porta() {
    const logado = window.S7 && window.S7.user();
    return `<div class="hf-porta"><div><h2>${tx("O que o assinante vê", "What subscribers see")}</h2><ul><li>${tx("Cada posição aberta do fundo, com entrada, preço atual, stop e tamanho", "Every open position in the fund, with entry, current price, stop and size")}</li><li>${tx("A curva do fundo e quanto cada estratégia somou ou tirou", "The fund's curve and how much each strategy added or took away")}</li><li>${tx("A regra completa de cada estratégia e a fonte", "The full rule of each strategy and its source")}</li><li>${tx("O prompt para a sua IA montar o mesmo robô", "The prompt for your AI to build the same bot")}</li></ul></div>
      <div class="hf-porta-b"><a class="btn btn-primary" href="plans.html">${tx("Ver planos", "See plans")}</a>${logado ? "" : `<a class="btn btn-ghost" href="login.html">${tx("Já assino: entrar", "I subscribe: log in")}</a>`}</div></div>`;
  }
  // ---------------------------------------------------------------- assinante: a mesa do fundo
  function mesa() {
    const f = D.fundo, nomes = Object.fromEntries(D.estrategias.map(e => [e.id, L(e.nome)]));
    Object.keys(f.grupos).forEach(k => { nomes[k] = L(f.grupos[k]); });
    const ids = Object.keys(f.contrib).filter(k => Math.abs(f.contrib[k]) >= 0.0005 || f.posicoes.some(p => p.e === k)).sort((a, b) => f.contrib[b] - f.contrib[a]);
    const mx = Math.max(...ids.map(k => Math.abs(f.contrib[k])), 0.1);
    const linhas = ids.map(k => {
      const ps = f.posicoes.filter(p => p.e === k), v = f.contrib[k], w = (Math.abs(v) / mx * 50).toFixed(1);
      const c = ps.reduce((a, p) => a + (p.lado > 0 ? p.peso : 0), 0), d = ps.reduce((a, p) => a + (p.lado < 0 ? p.peso : 0), 0);
      const dentro = `<span class="hf-n">${esc(nomes[k])}</span><span class="hf-barra" aria-hidden="true"><i class="${v >= 0 ? "hf-sobe" : "hf-desce"}" style="width:${w}%"></i></span><b class="hf-val">${pct(v)}</b><span class="hf-exp">${ps.length ? [c ? `<em class="hf-c">${nf(c, 1)}%</em> ${tx("comprado", "long")}` : "", d ? `<em class="hf-v">${nf(d, 1)}%</em> ${tx("vendido", "short")}` : ""].filter(Boolean).join(", ") : tx("sem posição", "no position")}</span>`;
      return ps.length ? `<details class="hf-li" data-hf="${k}"><summary>${dentro}<span class="hf-qt">${ps.length} ${ps.length > 1 ? tx("ativos", "assets") : tx("ativo", "asset")}</span></summary>${tabela(ps)}</details>` : `<div class="hf-li hf-sem"><div class="hf-sum">${dentro}<span class="hf-qt"></span></div></div>`;
    }).join("");
    return `<div class="hf-mesa"><div class="hf-topo"><div><h2>${tx("O fundo agora", "The fund now")}</h2><p>${tx("Atualizado em", "Updated")} ${quando(D.atualizado)}, ${tx("a cada 15 minutos", "every 15 minutes")}.</p></div><div class="hf-pat"><b class="hf-grande">${din(f.patrimonio)}</b><span class="${cor(f.total)}">${pct(f.total)}</span></div></div>
      <div class="hf-duas"><figure class="es-graf" data-graf="fundo"><div class="es-leit" aria-hidden="true">${tx("Retorno do fundo em %", "Fund return in %")}</div><svg viewBox="0 0 600 190" preserveAspectRatio="none" role="img" aria-label="${tx("Retorno do fundo", "Fund return")}: ${pct(f.total)}">${linha(f, 600, 190)}</svg><div class="es-eixo"><span>${data(f.inicio)}</span><span>${data(f.serie[f.serie.length - 1][0])}</span></div></figure>
      <dl class="hf-kpis">${kpi("Sharpe", razao(f.sharpe, f.dias))}${kpi("Sortino", razao(f.sortino, f.dias))}${kpi(tx("Maior queda", "Maximum drawdown"), pct(f.queda))}${kpi(tx("Volatilidade ao ano", "Annual volatility"), f.vol != null ? nf(f.vol, 1) + "%" : razao(null, f.dias))}${kpi(tx("Melhor dia", "Best day"), pct(f.melhor_dia))}${kpi(tx("Pior dia", "Worst day"), pct(f.pior_dia))}${kpi(tx("Comprado", "Long"), nf(f.comprado, 0) + "%", "hf-c")}${kpi(tx("Vendido", "Short"), nf(f.vendido, 0) + "%", "hf-v")}</dl></div>
      <h3>${tx("De onde veio o resultado, e as posições de agora", "Where the result came from, and current positions")}</h3><p class="hf-dica">${tx("Toque numa estratégia para ver as posições. Os percentuais somam o retorno do fundo.", "Tap a strategy to see its positions. The percentages add up to the fund's return.")}</p>
      <div class="hf-lista">${linhas}</div>${gestorTxt(f.gestor, f.total)}
      <p class="hf-dica">${tx("Comprado e vendido somam o valor das posições em relação ao patrimônio; acima de 100% há alavancagem. A lista mostra posições abertas, não ordens à espera de preço.", "Long and short add up position values relative to the fund's equity; above 100% means leverage. The list shows open positions, not orders waiting for a price.")} ${tx(`O patrimônio é registrado todo dia desde ${data(D.inicio_diario)}; antes disso a curva é uma linha reta até o primeiro registro.`, `Equity has been recorded daily since ${data(D.inicio_diario)}; before that the curve is a straight line to the first record.`)}</p></div>`;
  }
  const acha = id => D.estrategias.find(e => e.id === id);
  const preenche = el => { const b = el.querySelector("[data-corpo]"); if (b && !b.firstChild) b.innerHTML = corpo(acha(el.id)); };
  function atualizaTextos() {
    document.querySelectorAll(".es-item").forEach(el => { const t = el.querySelector(".es-txt"); if (t) t.textContent = prompt(acha(el.id)); });
  }
  function desenha() {
    const box = document.getElementById("esLista"), abertas = [...box.querySelectorAll(".es-item[open]")].map(x => x.id);
    const ord = [...D.estrategias].sort((a, b) => (b.resultado ? b.resultado.total : -1e9) - (a.resultado ? a.resultado.total : -1e9));
        painelSo();
    box.innerHTML = `<h2 class="hf-h2">${tx("Cada estratégia, com regra e prompt", "Each strategy, with its rule and prompt")}</h2><p class="es-info">${tx("Cada estratégia tem a própria carteira virtual de US$ 100 mil. O retorno inclui custos e posições abertas.", "Each strategy runs its own US$ 100,000 virtual portfolio. Returns include costs and open positions.")}</p>` + ord.map(item).join("");
    const alvo = location.hash.slice(1);
    abertas.concat(alvo).forEach(id => { const el = id && document.getElementById(id); if (el && el.classList.contains("es-item")) { el.open = true; preenche(el); } });
  }
  async function copia(botao, txt) {
    let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) {
      const p = botao.closest(".es-prompt").querySelector(".es-txt"), s = getSelection(), g = document.createRange(); g.selectNodeContents(p); s.removeAllRanges(); s.addRange(g);
      try { ok = document.execCommand("copy"); } catch (e2) { ok = false; }
    }
    botao.textContent = ok ? tx("Copiado", "Copied") : tx("Use Ctrl+C: o texto está selecionado", "Press Ctrl+C: the text is selected");
    setTimeout(() => { botao.textContent = tx("Copiar prompt", "Copy prompt"); }, 2500);
  }
  const box = document.getElementById("esLista"), painel = document.getElementById("hfPainel"), pagina = document.getElementById("hfPagina");
  box.addEventListener("toggle", ev => { const el = ev.target; if (el.open && el.classList && el.classList.contains("es-item")) { preenche(el); history.replaceState(null, "", "#" + el.id); } }, true);
  box.addEventListener("click", ev => { const b = ev.target.closest("[data-copia]"); if (b) copia(b, prompt(acha(b.closest(".es-item").id))); });
  box.addEventListener("input", ev => {
    const t = ev.target;
    if (t.matches("[data-plat]")) { plat = t.value; document.querySelectorAll("[data-plat]").forEach(s => { s.value = plat; }); document.querySelectorAll("[data-outra]").forEach(x => { x.hidden = plat !== "outra"; }); }
    else if (t.matches("[data-outra-in]")) { outra = t.value; }
    else if (t.matches("[data-cap]")) { const v = parseInt(t.value.replace(/\D/g, ""), 10); if (v > 0) capital = v; }
    else return;
    atualizaTextos();
  });
  box.addEventListener("change", ev => { if (ev.target.matches("[data-cap]")) document.querySelectorAll("[data-cap]").forEach(x => { x.value = Number(capital).toLocaleString(EN() ? "en-US" : "pt-BR"); }); });
  pagina.addEventListener("pointermove", ev => {
    const g = ev.target.closest("[data-graf]"); if (!g) return;
    const ps = pontos(g.dataset.graf === "fundo" ? D.fundo : acha(g.dataset.graf).resultado), sv = g.querySelector("svg").getBoundingClientRect(), e = escala(ps, sv.width, 1), x = ev.clientX - sv.left;
    let k = 0; ps.forEach((p, i) => { if (Math.abs(e.X(i) - x) <= Math.abs(e.X(k) - x)) k = i; });
    g.querySelector(".es-leit").textContent = `${data(ps[k][0])}: ${pct(ps[k][1])}`;
  });
  pagina.addEventListener("pointerout", ev => { const g = ev.target.closest("[data-graf]"); if (g && !g.contains(ev.relatedTarget)) g.querySelector(".es-leit").textContent = g.dataset.graf === "fundo" ? tx("Retorno do fundo em %", "Fund return in %") : tx("Retorno em %, sobre US$ 100 mil", "Return in %, on US$ 100,000"); });
  let lang = null;
  async function busca() {
    const S = window.S7;
    if (PV) { const r = await fetch("data/hedge_fund.json", { cache: "no-cache" }); return r.ok ? r.json() : null; }
    return S && S.user() && S.isMember() ? S.payload("hedge_fund") : null;
  }
  async function inicia() {
    lang = EN();
    document.title = tx("Hedge Fund Pessoal — Seven7", "Personal Hedge Fund — Seven7");
    const assina = PV || !!(window.S7 && window.S7.user() && window.S7.isMember());
    try { const d = assina ? await busca() : null; D = d && d.fundo ? d : null; } catch (e) { D = null; }
    if (D) { desenha(); return; }
    try { const r = await fetch("data/hedge_publico.json", { cache: "no-cache" }); if (!r.ok) throw new Error(r.status); P = await r.json(); painel.innerHTML = publico(); }
    catch (e) { painel.innerHTML = `<p class="es-info">${tx("Não foi possível carregar os números. Recarregue a página.", "Could not load the numbers. Reload the page.")}</p>`; }
    box.innerHTML = assina ? `<p class="es-info">${tx("Os dados de assinante não carregaram agora. Recarregue a página em alguns minutos.", "Subscriber data did not load right now. Reload the page in a few minutes.")}</p>` : porta();
  }
  document.addEventListener("s7:lang", () => { if (lang !== null && EN() !== lang) inicia(); });
  const renova = async () => { if (document.hidden || !D) return; try { const d = await busca(); if (d && d.fundo && d.atualizado !== D.atualizado) { D = d; painelSo(); } } catch (e) { /* fica o anterior */ } };
  function painelSo() { const ab = [...painel.querySelectorAll(".hf-li[open]")].map(x => x.dataset.hf); painel.innerHTML = mesa(); ab.forEach(k => { const el = painel.querySelector(`[data-hf="${k}"]`); if (el) el.open = true; }); }
  setInterval(renova, 3e5);                                   // não mexe nas fichas abertas embaixo, para não perder o que a pessoa escreveu
  if (window.S7 && window.S7.pronto) inicia(); else document.addEventListener("s7:auth", inicia, { once: true });
})();
