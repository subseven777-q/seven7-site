/* Seven7 — Laboratório de modelos sistemáticos.
   O site só PEDE o teste (linha em public.lab_jobs); o executor local roda o backtest López de Prado
   com dados da IB e grava o resultado. Nenhum código do usuário é executado: só escolhas do catálogo. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = (v, d = 2) => v == null || !isFinite(v) ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  let CAT = null, IND = {}, JOBS = [], ABERTO = null, timer = null;
  // pré-visualização local (localhost?preview=1): sem banco, lê um resultado de exemplo
  const PV = /[?&]preview=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  // ------------------------------------------------------------------ regras do catálogo
  function regrasDe(ind) {
    const out = [];
    for (const r of ind.regras) {
      const [tipo, a, b] = r.split(":");
      if (tipo === "cruza_nivel") out.push({ tipo, saida: a, nivel: b, rot: `${rot(a, ind)} cruza o nível` });
      else if (tipo === "cruza_linhas") out.push({ tipo, saida: a, outra: b, rot: `${rot(a, ind)} cruza ${rot(b, ind)}` });
      else if (tipo === "preco_cruza_linha") out.push({ tipo, saida: a || ind.saidas[0], rot: `Preço cruza ${rot(a || ind.saidas[0], ind)}` });
      else if (tipo === "rompe") out.push({ tipo, saida: a, dirFixa: "acima", rot: `Máxima rompe ${rot(a, ind)}` });
      else if (tipo === "rompe_baixo") out.push({ tipo: "rompe", saida: a, dirFixa: "abaixo", rot: `Mínima perde ${rot(a, ind)}` });
      else if (tipo === "inclinacao") out.push({ tipo, saida: ind.saidas[0], rot: "Inclinação vira" });
    }
    if (!out.length) out.push({ tipo: "cruza_nivel", saida: ind.saidas[0], nivel: "0", rot: `${rot(ind.saidas[0], ind)} cruza o nível` });
    return out;
  }
  const rot = (s, ind) => s === "valor" ? ind.nome.split(" (")[0] : s.replace(/_/g, " ");

  function sugestao(p, inteiro) {
    const [pad, lo, hi] = p;
    const vs = [pad * 0.6, pad, pad * 1.5].map(v => Math.min(hi, Math.max(lo, inteiro ? Math.round(v) : Math.round(v * 100) / 100)));
    return [...new Set(vs)].join(", ");
  }
  const lista = s => String(s || "").split(/[,;\s]+/).map(x => x.trim().replace(",", ".")).filter(Boolean).map(Number).filter(isFinite);

  // ------------------------------------------------------------------ formulário
  function form() {
    const cats = {};
    CAT.indicadores.forEach(i => (cats[i.categoria] = cats[i.categoria] || []).push(i));
    const f = $("#labForm");
    f.innerHTML = `
      <h3 class="lab-h3">Novo modelo</h3>
      <label class="lab-l">Indicador
        <select id="lfInd">${Object.entries(cats).map(([c, is]) => `<optgroup label="${esc(c)}">${is.map(i => `<option value="${i.id}">${esc(i.nome)}</option>`).join("")}</optgroup>`).join("")}</select></label>
      <p class="lab-formula" id="lfFormula"></p>
      <label class="lab-l">Regra de entrada <select id="lfRegra"></select></label>
      <div class="lab-row">
        <label class="lab-l" id="lfDirBox">Direção <select id="lfDir"><option value="acima">cruza para cima</option><option value="abaixo">cruza para baixo</option></select></label>
        <label class="lab-l">Operação <select id="lfLado"><option value="1">Compra</option><option value="-1">Venda</option></select></label>
      </div>
      <label class="lab-l" id="lfNivelBox">Níveis (separe por vírgula) <input id="lfNivel"></label>
      <fieldset class="lab-fs"><legend>Parâmetros do indicador <small>(até 4 valores cada)</small></legend><div id="lfParams"></div></fieldset>
      <fieldset class="lab-fs"><legend>Saída: barreira tripla</legend>
        <div class="lab-row3">
          <label class="lab-l">Alvo (× vol.) <input id="lfPt" value="1, 2"></label>
          <label class="lab-l">Stop (× vol.) <input id="lfSl" value="1"></label>
          <label class="lab-l">Máx. dias <input id="lfMax" value="10, 20"></label>
        </div></fieldset>
      <div class="lab-row">
        <label class="lab-l">Ativos <select id="lfUni"><option value="sp100">Ações do S&amp;P 100</option><option value="etfs">ETFs (SPY, QQQ, IWM)</option><option value="lista">Escolher ativos</option></select></label>
        <label class="lab-l">Custo por lado (bps) <input id="lfCusto" value="5"></label>
      </div>
      <label class="lab-l" id="lfListaBox" hidden>Ativos (ex.: AAPL, MSFT, SPY) <input id="lfLista"></label>
      <label class="lab-l">Nome do teste <input id="lfNome" maxlength="80" placeholder="opcional"></label>
      <div class="lab-count" id="lfCount"></div>
      <button class="btn btn-primary btn-block" id="lfGo" type="submit">Rodar teste</button>
      <p class="lab-msg" id="lfMsg" role="status"></p>`;
    $("#lfInd").onchange = troca; $("#lfRegra").onchange = trocaRegra; $("#lfUni").onchange = () => { $("#lfListaBox").hidden = $("#lfUni").value !== "lista"; };
    f.oninput = conta; f.onsubmit = envia;
    $("#lfInd").value = "rsi"; troca();
  }
  function troca() {
    const ind = IND[$("#lfInd").value];
    $("#lfFormula").innerHTML = esc(ind.formula) + (ind.atraso ? ` <b>Confirmado com ${ind.atraso} barra(s) de atraso (sem olhar o futuro).</b>` : "");
    $("#lfRegra").innerHTML = regrasDe(ind).map((r, i) => `<option value="${i}">${esc(r.rot)}</option>`).join("");
    $("#lfParams").innerHTML = Object.entries(ind.params).map(([k, p]) =>
      `<label class="lab-l lab-param">${esc(k)} <small>[${p[1]}–${p[2]}]</small><input data-p="${esc(k)}" value="${sugestao(p, (ind.inteiros || []).includes(k))}"></label>`).join("") || `<p class="muted-note">Sem parâmetros.</p>`;
    trocaRegra();
  }
  function trocaRegra() {
    const ind = IND[$("#lfInd").value], r = regrasDe(ind)[+$("#lfRegra").value];
    $("#lfNivelBox").hidden = r.tipo !== "cruza_nivel";
    if (r.tipo === "cruza_nivel") $("#lfNivel").value = r.nivel;
    $("#lfDirBox").hidden = !!r.dirFixa;
    conta();
  }
  function pedido() {
    const ind = IND[$("#lfInd").value], r = regrasDe(ind)[+$("#lfRegra").value];
    const espaco = {};
    document.querySelectorAll("#lfParams input[data-p]").forEach(i => { espaco[i.dataset.p] = lista(i.value).slice(0, 4); });
    const p = { ind: ind.id, tipo: r.tipo, saida: r.saida, direcao: r.dirFixa || $("#lfDir").value, lado: +$("#lfLado").value,
      espaco, pt: lista($("#lfPt").value).slice(0, 4), sl: lista($("#lfSl").value).slice(0, 4), max_barras: lista($("#lfMax").value).slice(0, 4),
      universo: $("#lfUni").value, custo_bps: +($("#lfCusto").value || 5) };
    if (r.outra) p.outra = r.outra;
    if (r.tipo === "cruza_nivel") p.nivel = lista($("#lfNivel").value).slice(0, 4);
    if (p.universo === "lista") p.tickers = $("#lfLista").value.split(/[,;\s]+/).map(s => s.trim().toUpperCase()).filter(Boolean).slice(0, 40);
    return p;
  }
  function combos(p) {
    let n = 1; Object.values(p.espaco).forEach(v => n *= Math.max(v.length, 1));
    [p.pt, p.sl, p.max_barras, p.nivel].forEach(v => { if (v) n *= Math.max(v.length, 1); });
    return n;
  }
  function conta() {
    const n = combos(pedido()), max = CAT.limites.configs;
    $("#lfCount").innerHTML = `<b>${n}</b> combinações${n > max ? ` <span class="neg">(máximo ${max})</span>` : ""}. Cada uma conta como uma tentativa no Sharpe deflacionado: quanto mais, mais difícil aprovar.`;
    $("#lfGo").disabled = n > max;
  }
  async function envia(e) {
    e.preventDefault();
    const S = window.S7, msg = $("#lfMsg"), p = pedido();
    if (combos(p) > CAT.limites.configs) return;
    if (PV) { msg.textContent = "Pré-visualização: pedido montado (não enviado). " + JSON.stringify(p).slice(0, 160); return; }
    $("#lfGo").disabled = true; msg.textContent = "Enviando…";
    const { error } = await S.sb().from("lab_jobs").insert({ pedido: p, nome: $("#lfNome").value.trim().slice(0, 80) || null });
    $("#lfGo").disabled = false;
    if (error) { msg.textContent = error.message.includes("Limite") || error.message.includes("fila") ? error.message : "Não foi possível enviar. Confira se você está logado com o plano ativo."; return; }
    msg.textContent = "Teste na fila. Leva de 1 a 5 minutos.";
    carregaJobs();
  }

  // ------------------------------------------------------------------ lista de testes
  const ST = { fila: "Na fila", rodando: "Rodando", pronto: "Pronto", erro: "Erro" };
  async function carregaJobs() {
    const { data } = PV ? { data: await fetch("data/lab_preview.json").then(r => r.ok ? r.json() : []).catch(() => []) }
      : await window.S7.sb().from("lab_jobs").select("id,nome,status,pedido,resultado,erro,created_at").order("created_at", { ascending: false }).limit(20);
    JOBS = data || [];
    $("#labJobs").innerHTML = JOBS.length ? `<ul class="lab-jobs">${JOBS.map(j => {
      const v = j.resultado && j.resultado.veredito;
      const tag = j.status === "pronto" ? (v && v.aprovado ? `<span class="lab-tag ok">Aprovado</span>` : `<span class="lab-tag no">Reprovado</span>`) : `<span class="lab-tag ${j.status}">${ST[j.status]}</span>`;
      const ind = IND[j.pedido.ind];
      return `<li><button class="lab-job${ABERTO === j.id ? " on" : ""}" data-id="${j.id}" ${j.status === "pronto" || j.status === "erro" ? "" : "disabled"}>
        <span class="lab-job-n">${esc(j.nome || (ind ? ind.nome : j.pedido.ind))}</span>${tag}
        <small>${new Date(j.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</small></button></li>`;
    }).join("")}</ul>` : `<p class="muted-note">Nenhum teste ainda. Monte um modelo ao lado.</p>`;
    $("#labJobs").querySelectorAll(".lab-job").forEach(b => b.onclick = () => abre(b.dataset.id));
    clearTimeout(timer);
    if (JOBS.some(j => j.status === "fila" || j.status === "rodando")) timer = setTimeout(carregaJobs, 10000);
  }

  // ------------------------------------------------------------------ resultado
  function abre(id) {
    const j = JOBS.find(x => x.id === id); if (!j) return;
    ABERTO = id; carregaJobs();
    const h = $("#labResult");
    if (j.status === "erro") { h.innerHTML = `<div class="chart-card lab-res"><h3 class="lab-h3">Erro</h3><p>${esc(j.erro)}</p></div>`; return; }
    const r = j.resultado, o = r.oos, v = r.veredito, ind = IND[r.modelo.ind] || { nome: r.modelo.ind };
    const chk = { dsr: `Sharpe deflacionado ${nf(r.dsr, 2)} (mín. ${nf(v.regras.dsr_min, 2)})`, pbo: `PBO ${r.pbo == null ? "—" : nf(r.pbo * 100, 0) + "%"} (máx. ${nf(v.regras.pbo_max * 100, 0)}%)`,
      trades: `${r.trades.n} operações (mín. ${v.regras.trades_min})`, caminhos: `Sharpe positivo em ${o.sharpe_caminhos.filter(s => s > 0).length} de ${r.n_caminhos} caminhos` };
    const cfg = Object.entries(r.config_recomendada).map(([k, x]) => `${esc(k)} = ${esc(x)}`).join(" · ");
    h.innerHTML = `<div class="chart-card lab-res">
      <div class="lab-res-head"><div><h3 class="lab-h3">${esc(j.nome || ind.nome)}</h3>
        <p class="muted-note">${r.universo.n} ativos · ${esc(r.periodo[0])} a ${esc(r.periodo[1])} · ${r.n_configs} combinações · ${esc(r.dados)}</p></div>
        <div class="lab-verdict ${v.aprovado ? "ok" : "no"}">${v.aprovado ? "Aprovado" : "Reprovado"}</div></div>
      <ul class="lab-checks">${Object.entries(v.checks).map(([k, ok]) => `<li class="${ok ? "ok" : "no"}">${ok ? "✓" : "✗"} ${chk[k]}</li>`).join("")}</ul>
      <div class="lab-kpis">
        ${kpi(nf(o.sharpe_medio), "Sharpe fora da amostra", `faixa ${nf(o.sharpe_p10)} a ${nf(o.sharpe_p90)} nos caminhos`)}
        ${kpi(nf(r.sharpe_exigido_pela_grade), "Sharpe que a sorte daria", `melhor de ${r.n_configs} tentativas ao acaso`)}
        ${kpi(nf(o.cagr_vol10, 1) + "%", "Retorno anual", "com a volatilidade ajustada para 10% a.a.")}
        ${kpi(nf(o.max_dd_vol10, 1) + "%", "Queda máxima", "na mesma volatilidade de 10% a.a.")}
        ${kpi(nf(r.trades.acerto_pct, 1) + "%", "Acerto", `ganho médio ${nf(r.trades.ret_medio_pct, 2)}% por operação`)}
        ${kpi(nf(r.trades.barras_medias, 1), "Dias por operação", Object.entries(r.trades.saidas).map(([k, x]) => `${k}: ${x}`).join(" · "))}
      </div>
      <h4 class="lab-h4">Curva fora da amostra (média dos ${r.n_caminhos} caminhos)</h4>
      <div class="lab-curve">${curva(r.curva)}</div>
      <h4 class="lab-h4">Sharpe em cada caminho fora da amostra</h4>
      <div class="lab-bars">${o.sharpe_caminhos.map((s, i) => `<div class="lab-bar ${s > 0 ? "pos" : "neg"}" style="--h:${Math.min(100, Math.abs(s) * 50)}%"><span>${nf(s)}</span><small>C${i + 1}</small></div>`).join("")}</div>
      <p class="lab-cfg"><b>Combinação mais escolhida no treino</b> (${r.vezes_escolhida} de ${r.divisoes} divisões): ${cfg}</p>
      <p class="muted-note">PSR (chance de o Sharpe real ser > 0): ${nf(o.psr * 100, 0)}%. Exposição: ${nf(o.exposicao_pct, 0)}% dos dias com alguma posição. Custos de ${esc(r.modelo.custo_bps)} bps por lado incluídos.</p>
      ${(r.limitacoes || []).map(x => `<p class="muted-note">⚠ ${esc(x)}</p>`).join("")}
    </div>`;
    h.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const kpi = (v, l, s) => `<div class="lab-kpi"><b>${v}</b><span>${l}</span><small>${esc(s)}</small></div>`;
  function curva(pts) {
    if (!pts || pts.length < 2) return "";
    const W = 800, H = 220, ys = pts.map(p => Math.log(p[1])), lo = Math.min(...ys), hi = Math.max(...ys), sp = hi - lo || 1;
    const d = pts.map((p, i) => `${i ? "L" : "M"}${(i / (pts.length - 1) * W).toFixed(1)},${(H - 10 - (Math.log(p[1]) - lo) / sp * (H - 20)).toFixed(1)}`).join("");
    const y0 = H - 10 - (0 - lo) / sp * (H - 20);
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Curva de capital fora da amostra">
      <line x1="0" x2="${W}" y1="${y0}" y2="${y0}" class="lab-zero"/><path d="${d}" class="lab-line"/></svg>
      <div class="lab-axis"><span>${esc(pts[0][0])}</span><span>${esc(pts[pts.length - 1][0])}</span></div>`;
  }

  // ------------------------------------------------------------------ início
  async function inicia() {
    const S = window.S7;
    if (!PV && !S.user()) { $("#labGate").innerHTML = gate("Entre na sua conta para usar o laboratório.", "login.html", "Entrar"); return; }
    if (!PV && !S.isMember()) { $("#labGate").innerHTML = gate("O laboratório faz parte do Seven7 Completo.", "plans.html", "Ver o plano"); return; }
    $("#labGate").innerHTML = ""; $("#labApp").hidden = false;
    CAT = await fetch("data/lab_catalogo.json", { cache: "no-cache" }).then(r => r.json());
    CAT.indicadores.forEach(i => IND[i.id] = i);
    form(); carregaJobs();
  }
  const gate = (t, href, cta) => `<div class="chart-card lab-gate"><p>${t}</p><a class="btn btn-primary" href="${href}">${cta}</a>
    <p class="muted-note">151 indicadores · validação cruzada combinatória purgada · Sharpe deflacionado · dados da Interactive Brokers</p></div>`;

  if (window.S7 && window.S7.pronto) inicia(); else document.addEventListener("s7:auth", inicia, { once: true });
})();
