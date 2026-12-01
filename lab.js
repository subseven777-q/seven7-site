/* Seven7 — Laboratório de modelos sistemáticos.
   O site só PEDE o teste (linha em public.lab_jobs); o executor local roda o backtest López de Prado
   com dados da IB e grava o resultado. Nenhum código do usuário é executado: só escolhas do catálogo. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = (v, d = 2) => v == null || !isFinite(v) ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  let CAT = null, IND = {}, JOBS = [], ABERTO = null, timer = null, PAPER = [], timerP = null;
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
      <fieldset class="lab-fs"><legend>Confluência <small>(opcional, até 2 filtros)</small></legend>
        <p class="lab-formula">O sinal só vale se as condições abaixo forem verdadeiras no mesmo dia. Os parâmetros dos filtros são fixos e não aumentam o número de tentativas.</p>
        <div id="lfFiltros"></div>
        <button type="button" class="btn btn-ghost lab-add" id="lfAddF">Adicionar filtro</button></fieldset>
      <fieldset class="lab-fs"><legend>Meta-labeling <small>(opcional)</small></legend>
        <label class="lab-check"><input type="checkbox" id="lfMeta"> Filtrar os sinais com um segundo modelo (floresta aleatória)</label>
        <p class="lab-formula">Em cada divisão da validação, um modelo aprende só com as operações do treino quais sinais costumam dar certo, a partir de 15 medidas do ativo e do mercado no dia do sinal. No teste, só ficam os sinais com chance estimada acima do limite. O resultado mostra o modelo com e sem esse filtro.</p>
        <label class="lab-l" id="lfLimBox" hidden>Chance mínima para manter o sinal <select id="lfLim">${(CAT.robusto ? CAT.robusto.limiares : [0.5, 0.55, 0.6]).map(x => `<option value="${x}">${Math.round(x * 100)}%</option>`).join("")}</select></label></fieldset>
      <label class="lab-l" id="lfListaBox" hidden>Ativos (ex.: AAPL, MSFT, SPY) <input id="lfLista"></label>
      <label class="lab-l">Hipótese: por que isso deveria funcionar? <small>(opcional, aparece no resultado)</small>
        <textarea id="lfHip" maxlength="300" rows="2" placeholder="Ex.: queda forte de curto prazo em ações grandes tende a ser revertida por compradores de valor."></textarea></label>
      <label class="lab-l">Nome do teste <input id="lfNome" maxlength="80" placeholder="opcional"></label>
      <div class="lab-count" id="lfCount"></div>
      <button class="btn btn-primary btn-block" id="lfGo" type="submit">Rodar teste</button>
      <p class="lab-msg" id="lfMsg" role="status"></p>`;
    $("#lfInd").onchange = troca; $("#lfRegra").onchange = trocaRegra; $("#lfUni").onchange = () => { $("#lfListaBox").hidden = $("#lfUni").value !== "lista"; };
    f.oninput = conta; f.onsubmit = envia;
    $("#lfAddF").onclick = () => addFiltro(); $("#lfMeta").onchange = () => { $("#lfLimBox").hidden = !$("#lfMeta").checked; };
    $("#lfInd").value = "rsi"; troca();
  }
  // ------------------------------------------------------------------ filtros de confluência
  const CONDS = [["acima_nivel", "acima do nível"], ["abaixo_nivel", "abaixo do nível"], ["preco_acima", "preço acima da linha"],
    ["preco_abaixo", "preço abaixo da linha"], ["acima_linha", "acima de outra linha"], ["abaixo_linha", "abaixo de outra linha"],
    ["subindo", "subindo"], ["caindo", "caindo"]];
  function opcoesInd(sel) {
    const cats = {};
    CAT.indicadores.forEach(i => (cats[i.categoria] = cats[i.categoria] || []).push(i));
    return Object.entries(cats).map(([c, is]) => `<optgroup label="${esc(c)}">${is.map(i => `<option value="${i.id}"${i.id === sel ? " selected" : ""}>${esc(i.nome)}</option>`).join("")}</optgroup>`).join("");
  }
  function addFiltro(ini) {
    const box = $("#lfFiltros"), max = (CAT.robusto && CAT.robusto.max_filtros) || 2;
    if (box.children.length >= max) return;
    const d = document.createElement("div"); d.className = "lab-filtro";
    const i0 = ini || (box.children.length ? { ind: "adx", cond: "acima_nivel", nivel: 20 } : { ind: "sma", cond: "preco_acima", base: "mercado", params: { n: 200 } });
    d.innerHTML = `<div class="lab-row">
        <label class="lab-l">Onde <select data-f="base"><option value="ativo">No próprio ativo</option><option value="mercado"${i0.base === "mercado" ? " selected" : ""}>No mercado (SPY)</option></select></label>
        <label class="lab-l">Indicador <select data-f="ind">${opcoesInd(i0.ind)}</select></label></div>
      <div class="lab-row3"><label class="lab-l">Linha <select data-f="saida"></select></label>
        <label class="lab-l">Condição <select data-f="cond">${CONDS.map(([v, t]) => `<option value="${v}"${v === i0.cond ? " selected" : ""}>${t}</option>`).join("")}</select></label>
        <label class="lab-l" data-box="nivel">Nível <input data-f="nivel" value="${i0.nivel ?? ""}"></label>
        <label class="lab-l" data-box="outra" hidden>Outra linha <select data-f="outra"></select></label></div>
      <div class="lab-row3" data-box="params"></div>
      <button type="button" class="lab-x">Remover filtro</button>`;
    box.appendChild(d);
    const q = k => d.querySelector(`[data-f="${k}"]`);
    const condMuda = () => {
      const c = q("cond").value;
      d.querySelector('[data-box="nivel"]').hidden = !/_nivel$/.test(c);
      d.querySelector('[data-box="outra"]').hidden = !/_linha$/.test(c);
    };
    const indMuda = () => {
      const ind = IND[q("ind").value];
      const ops = ind.saidas.map(x => `<option value="${x}">${esc(rot(x, ind))}</option>`).join("");
      q("saida").innerHTML = ops; q("outra").innerHTML = ops;
      if (ind.saidas.length > 1) q("outra").value = ind.saidas[1];
      d.querySelector('[data-box="params"]').innerHTML = Object.entries(ind.params).map(([k, p]) =>
        `<label class="lab-l">${esc(k)} <small>[${p[1]}–${p[2]}]</small><input data-fp="${esc(k)}" value="${(i0.ind === ind.id && i0.params && i0.params[k] != null) ? i0.params[k] : p[0]}"></label>`).join("");
      condMuda();
    };
    q("ind").onchange = indMuda; q("cond").onchange = condMuda;
    d.querySelector(".lab-x").onclick = () => { d.remove(); $("#lfAddF").hidden = false; };
    indMuda();
    $("#lfAddF").hidden = box.children.length >= max;
  }
  function filtros() {
    return [...document.querySelectorAll("#lfFiltros .lab-filtro")].map(d => {
      const q = k => d.querySelector(`[data-f="${k}"]`);
      const f = { base: q("base").value, ind: q("ind").value, saida: q("saida").value, cond: q("cond").value, params: {} };
      d.querySelectorAll("[data-fp]").forEach(i => { const v = lista(i.value)[0]; if (v != null) f.params[i.dataset.fp] = v; });
      if (/_nivel$/.test(f.cond)) f.nivel = lista(q("nivel").value)[0] ?? 0;
      if (/_linha$/.test(f.cond)) f.outra = q("outra").value;
      return f;
    });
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
    const fs = filtros(); if (fs.length) p.filtros = fs;
    const hip = $("#lfHip").value.trim(); if (hip) p.hipotese = hip.slice(0, 300);
    if ($("#lfMeta").checked) p.meta = { limiar: +$("#lfLim").value };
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
      trades: `${r.trades.n} operações (mín. ${v.regras.trades_min})`, caminhos: `Sharpe positivo em ${o.sharpe_caminhos.filter(s => s > 0).length} de ${r.n_caminhos} caminhos`,
      reserva: `Sharpe ${r.reserva ? nf(r.reserva.sharpe) : "—"} na reserva final (mín. > ${nf(v.regras.reserva_sharpe_min ?? 0, 0)})` };
    const cfg = Object.entries(r.config_recomendada).map(([k, x]) => `${esc(k)} = ${esc(x)}`).join(" · ");
    h.innerHTML = `<div class="chart-card lab-res">
      <div class="lab-res-head"><div><h3 class="lab-h3">${esc(j.nome || ind.nome)}</h3>
        <p class="muted-note">${r.universo.n} ativos · ${esc(r.periodo[0])} a ${esc(r.periodo[1])} · ${r.n_configs} combinações · ${esc(r.dados)}</p>
        ${r.hipotese ? `<p class="lab-filtros-res"><b>Hipótese:</b> ${esc(r.hipotese)}</p>` : ""}
        ${(r.filtros || []).length ? `<p class="lab-filtros-res"><b>Confluência:</b> ${r.filtros.map(esc).join(" e ")}</p>` : ""}
        ${r.meta ? `<p class="lab-filtros-res"><b>Meta-labeling:</b> mantém sinais com chance ≥ ${nf(r.meta.limiar * 100, 0)}%. Os números abaixo já são com o filtro.</p>` : ""}</div>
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
      ${r.extra ? `<p class="muted-note">Sortino ${nf(r.extra.sortino)} · Calmar ${nf(r.extra.calmar)} · Profit factor ${nf(r.extra.profit_factor)} · ${nf(r.extra.trades_por_ano, 0)} operações por ano (somando os ativos)</p>` : ""}
      ${reservaHtml(r)}
      <h4 class="lab-h4">Curva fora da amostra (média dos ${r.n_caminhos} caminhos)${(r.curva_reserva || []).length ? " e, em seguida, a reserva final" : ""}</h4>
      <div class="lab-curve">${curva(r.curva, r.curva_reserva)}</div>
      <h4 class="lab-h4">Sharpe em cada caminho fora da amostra</h4>
      <div class="lab-bars">${o.sharpe_caminhos.map((s, i) => `<div class="lab-bar ${s > 0 ? "pos" : "neg"}" style="--h:${Math.min(100, Math.abs(s) * 50)}%"><span>${nf(s)}</span><small>C${i + 1}</small></div>`).join("")}</div>
      ${contextoHtml(r)}
      ${metaHtml(r)}
      ${paperBotao(j)}
      <p class="lab-cfg"><b>Combinação mais escolhida no treino</b> (${r.vezes_escolhida} de ${r.divisoes} divisões): ${cfg}</p>
      <p class="muted-note">PSR (chance de o Sharpe real ser > 0): ${nf(o.psr * 100, 0)}%. Exposição: ${nf(o.exposicao_pct, 0)}% dos dias com alguma posição. Custos de ${esc(r.modelo.custo_bps)} bps por lado incluídos.</p>
      ${(r.limitacoes || []).map(x => `<p class="muted-note">⚠ ${esc(x)}</p>`).join("")}
    </div>`;
    const pb = h.querySelector("#lfPaper"); if (pb) pb.onclick = () => inscreve(j.id, pb);
    h.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function paperBotao(j) {
    const r = j.resultado, v = r.veredito;
    if (!v.aprovado) return `<p class="muted-note lab-paper-cta">Paper trading: só modelos aprovados em todas as regras podem ser acompanhados.</p>`;
    if (!("reserva" in v.checks)) return `<p class="muted-note lab-paper-cta">Este teste é anterior à regra da reserva final. Rode de novo para poder acompanhar em paper trading.</p>`;
    const ja = PAPER.find(x => x.job_id === j.id);
    return `<div class="lab-paper-cta"><p><b>Próximo passo: paper trading.</b> O modelo passa a rodar todo dia, sem dinheiro real, com as mesmas regras, e o laboratório compara o resultado com o backtest.</p>
      ${ja ? `<p class="muted-note">Este modelo já está no paper trading (abaixo).</p>` : `<button type="button" class="btn btn-primary" id="lfPaper">Acompanhar em paper trading</button>`}<p class="lab-msg" id="lfPaperMsg" role="status"></p></div>`;
  }
  async function inscreve(jobId, btn) {
    const msg = $("#lfPaperMsg");
    if (PV) { msg.textContent = "Pré-visualização: inscrição não enviada."; return; }
    btn.disabled = true; msg.textContent = "Incluindo…";
    const { error } = await window.S7.sb().from("lab_paper").insert({ job_id: jobId });
    if (error) { btn.disabled = false; msg.textContent = error.message.includes("Limite") ? error.message : error.code === "23505" ? "Este modelo já está no paper trading." : "Não foi possível incluir. Confira se o plano está ativo."; return; }
    msg.textContent = "Incluído. O modelo começa no próximo pregão; os números aparecem em até 3 minutos.";
    btn.remove(); carregaPaper();
  }

  // ------------------------------------------------------------------ paper trading
  const NIVEL = { ok: ["ok", "Dentro do esperado"], atencao: ["meio", "Atenção"], desligar: ["no", "Desligar sugerido"], aguardando: ["", "Poucos dados"] };
  const STP = { novo: "Preparando", ativo: "Ativo", pausado: "Pausado", desligado: "Desligado", erro: "Erro" };
  async function carregaPaper() {
    const { data } = PV ? { data: await fetch("data/lab_paper_preview.json").then(r => r.ok ? r.json() : []).catch(() => []) }
      : await window.S7.sb().from("lab_paper").select("id,job_id,status,modelo,inicio,atualizado_ate,estado,erro,created_at").order("created_at", { ascending: false });
    PAPER = data || [];
    const box = $("#labPaper");
    box.innerHTML = PAPER.length ? `<h2 class="lab-paper-h">Paper trading</h2>
      <p class="muted-note">Modelos aprovados rodando todo dia sem dinheiro real. Os números são atualizados depois do fechamento de Nova York, com os dados da Interactive Brokers. Nenhuma ordem é enviada a corretora.</p>
      ${PAPER.map(paperCard).join("")}` : "";
    box.querySelectorAll("[data-acao]").forEach(b => b.onclick = () => acaoPaper(b.dataset.id, b.dataset.acao, b));
    clearTimeout(timerP);
    if (PAPER.some(x => x.status === "novo")) timerP = setTimeout(carregaPaper, 15000);
  }
  function paperCard(x) {
    const m = x.modelo || {}, e = x.estado, esp = m.esperado || {};
    const nome = esc(m.nome || "Modelo");
    const botoes = x.status === "ativo" ? `<button class="btn btn-ghost" data-id="${x.id}" data-acao="pausado">Pausar</button><button class="btn btn-ghost" data-id="${x.id}" data-acao="desligado">Desligar</button>`
      : x.status === "pausado" ? `<button class="btn btn-ghost" data-id="${x.id}" data-acao="ativo">Retomar</button><button class="btn btn-ghost" data-id="${x.id}" data-acao="desligado">Desligar</button>`
      : x.status === "novo" ? "" : `<button class="btn btn-ghost" data-id="${x.id}" data-acao="apagar">Remover</button>`;
    const head = `<div class="lab-res-head"><div><h3 class="lab-h3">${nome}</h3>
        <p class="muted-note">${x.inicio ? `Início em ${esc(x.inicio)} · ` : ""}${e ? `atualizado até ${esc(e.ate)}` : ""}${(m.filtros || []).length ? ` · com ${m.filtros.length} filtro(s)` : ""}${m.pedido && m.pedido.meta ? " · com meta-labeling" : ""}</p></div>
        <span class="lab-tag ${x.status === "erro" ? "erro" : x.status === "ativo" ? "ok" : ""}">${STP[x.status] || esc(x.status)}</span></div>`;
    if (x.status === "erro") return `<div class="chart-card lab-res lab-paper">${head}<p>${esc(x.erro || "")}</p><div class="lab-paper-acoes">${botoes}</div></div>`;
    if (!e) return `<div class="chart-card lab-res lab-paper">${head}<p class="muted-note">Preparando o modelo…</p></div>`;
    const a = e.alerta || {}, [cls, rot] = NIVEL[a.nivel] || ["", a.nivel];
    const tab = (cab, linhas) => linhas.length ? `<div class="lab-tab-wrap"><table class="lab-tab"><thead><tr>${cab.map((c, i) => `<th${i ? ' scope="col"' : ""}>${c}</th>`).join("")}</tr></thead><tbody>${linhas.join("")}</tbody></table></div>` : "";
    const sinal = v => `<td class="${v > 0 ? "pos" : v < 0 ? "neg" : ""}">${v > 0 ? "+" : ""}${nf(v, 2)}%</td>`;
    return `<div class="chart-card lab-res lab-paper">${head}
      <div class="lab-reserva ${cls}"><p class="lab-leitura"><b>${rot}.</b> ${(a.motivos || []).map(esc).join(" ")}</p></div>
      <div class="lab-kpis">
        ${kpi((e.ret_pct > 0 ? "+" : "") + nf(e.ret_pct, 2) + "%", "Resultado desde o início", `${e.dias} pregões`)}
        ${kpi(e.sharpe == null ? "—" : nf(e.sharpe), "Sharpe no paper", `esperado pelo backtest: ${nf(esp.sharpe)}`)}
        ${kpi(nf(e.max_dd_pct, 1) + "%", "Queda máxima", `limite para desligar: ${nf(a.dd_limite, 1)}%`)}
        ${kpi(nf(e.trades_fechados, 0), "Operações encerradas", e.acerto_pct == null ? "" : `acerto ${nf(e.acerto_pct, 1)}% (backtest ${nf(esp.acerto_pct, 1)}%)`)}
      </div>
      ${(e.curva || []).length > 1 ? `<div class="lab-curve">${curva(e.curva)}</div>` : ""}
      ${e.pendentes.length ? `<h4 class="lab-h4">Sinais para o próximo pregão (entrada na abertura)</h4>` + tab(["Ativo", "Fechamento", "Alvo aprox.", "Stop aprox.", "Chance (meta)"],
        e.pendentes.map(p => `<tr><th scope="row">${esc(p.ticker)}</th><td>${nf(p.fechamento)}</td><td>${nf(p.alvo_aprox)}</td><td>${nf(p.stop_aprox)}</td><td>${p.prob == null ? "—" : nf(p.prob * 100, 0) + "%"}</td></tr>`))
        + `<p class="muted-note">Alvo e stop aproximados pelo fechamento; no paper valem os calculados sobre a abertura.</p>` : `<p class="muted-note">Nenhum sinal novo para o próximo pregão.</p>`}
      ${e.abertas.length ? `<h4 class="lab-h4">Posições abertas</h4>` + tab(["Ativo", "Entrada", "Preço", "Alvo", "Stop", "Último", "Resultado"],
        e.abertas.map(p => `<tr><th scope="row">${esc(p.ticker)}</th><td>${esc(p.entrada)}</td><td>${nf(p.px)}</td><td>${nf(p.alvo)}</td><td>${nf(p.stop)}</td><td>${nf(p.ultimo)}</td>${sinal(p.ret_pct)}</tr>`)) : ""}
      ${e.ultimas.length ? `<details class="lab-det"><summary>Últimas operações encerradas (${e.ultimas.length})</summary>` + tab(["Ativo", "Entrada", "Saída", "Motivo", "Resultado"],
        e.ultimas.map(p => `<tr><th scope="row">${esc(p.ticker)}</th><td>${esc(p.entrada)}</td><td>${esc(p.saida)}</td><td>${esc(p.motivo)}</td>${sinal(p.ret_pct)}</tr>`)) + `</details>` : ""}
      ${e.meta ? `<p class="muted-note">Meta-labeling: treinado com ${nf(e.meta.treino, 0)} operações encerradas até o início, limite ${nf(e.meta.limiar * 100, 0)}%. ${esc(e.meta.aviso || "")}</p>` : ""}
      <div class="lab-paper-acoes">${botoes}</div></div>`;
  }
  async function acaoPaper(id, acao, btn) {
    if (PV) return;
    if (acao === "desligado" && !confirm("Desligar este modelo? Ele para de ser atualizado. O histórico fica salvo até você remover.")) return;
    if (acao === "apagar" && !confirm("Remover este modelo e o histórico do paper trading? Não dá para desfazer.")) return;
    btn.disabled = true;
    const sb = window.S7.sb();
    const { error } = acao === "apagar" ? await sb.from("lab_paper").delete().eq("id", id) : await sb.rpc("lab_paper_status", { p_id: id, p_status: acao });
    if (error) { btn.disabled = false; alert("Não foi possível concluir. Tente de novo."); return; }
    carregaPaper();
  }
  function reservaHtml(r) {
    const x = r.reserva; if (!x) return "";
    const o = r.oos, caiu = x.sharpe < o.sharpe_medio - 0.3, neg = x.sharpe <= 0;
    const leitura = neg ? "Na reserva o modelo não ganhou do zero. Pela regra do processo, um modelo assim não vai para o real."
      : caiu ? "O modelo continuou positivo na reserva, mas bem abaixo do desenvolvimento. Espere algo mais perto deste número."
      : "O resultado na reserva ficou parecido com o do desenvolvimento, um bom sinal de que não é só ajuste à amostra.";
    return `<div class="lab-reserva ${neg ? "no" : caiu ? "meio" : "ok"}">
      <h4 class="lab-h4">Reserva final: ${esc(x.periodo[0])} a ${esc(x.periodo[1])}, nunca usada em nenhuma escolha</h4>
      <div class="lab-kpis">
        ${kpi(nf(x.sharpe), "Sharpe na reserva", `no desenvolvimento: ${nf(o.sharpe_medio)}`)}
        ${kpi(nf(x.cagr_vol10, 1) + "%", "Retorno anual", "mesma alavancagem do desenvolvimento (vol. 10%)")}
        ${kpi(nf(x.max_dd_vol10, 1) + "%", "Queda máxima", "na reserva")}
        ${kpi(nf(x.trades, 0), "Operações", x.acerto_pct != null ? `acerto ${nf(x.acerto_pct, 1)}%` : "")}
        ${x.spy ? kpi(nf(x.spy.sharpe), "Sharpe do SPY", `comprar e segurar: ${nf(x.spy.cagr, 1)}% a.a.`) : ""}
      </div><p class="lab-leitura">${leitura}</p></div>`;
  }
  function contextoHtml(r) {
    let h = "";
    const b = r.benchmark, e = r.estabilidade, g = r.regimes;
    if (b) h += `<h4 class="lab-h4">Comparado a comprar e segurar o SPY (mesmo período de desenvolvimento)</h4>
      <div class="lab-tab-wrap"><table class="lab-tab"><thead><tr><th></th><th scope="col">Modelo (fora da amostra)</th><th scope="col">SPY</th></tr></thead><tbody>
        <tr><th scope="row">Sharpe</th><td>${nf(r.oos.sharpe_medio)}</td><td>${nf(b.sharpe)}</td></tr>
        <tr><th scope="row">Retorno anual</th><td>${nf(r.oos.cagr, 1)}% <small>(${nf(r.oos.cagr_vol10, 1)}% com vol. 10%)</small></td><td>${nf(b.cagr, 1)}%</td></tr>
        <tr><th scope="row">Queda máxima</th><td>${nf(r.oos.max_dd, 1)}% <small>(${nf(r.oos.max_dd_vol10, 1)}%)</small></td><td>${nf(b.max_dd, 1)}%</td></tr>
        <tr><th scope="row">Correlação diária com o SPY</th><td colspan="2">${nf(b.correlacao)}</td></tr>
      </tbody></table></div>`;
    if (e) h += `<h4 class="lab-h4">Estabilidade dos parâmetros</h4>
      <p class="muted-note">${nf(e.configs_positivas_pct, 0)}% das ${r.n_configs} combinações tiveram Sharpe positivo no desenvolvimento (mediana ${nf(e.sharpe_mediano)}, faixa ${nf(e.sharpe_p10)} a ${nf(e.sharpe_p90)}). A combinação recomendada teve ${nf(e.sharpe_recomendada)}. ${e.configs_positivas_pct >= 75 ? "O resultado vem de uma faixa de parâmetros, não de um valor isolado." : e.configs_positivas_pct >= 50 ? "Parte da grade funciona e parte não: o resultado depende da escolha dos parâmetros." : "Poucas combinações funcionam: o resultado depende de um valor específico, o que é sinal de ajuste à amostra."}</p>`;
    if (g && g.length) h += `<h4 class="lab-h4">Por regime de mercado (fora da amostra, vol. 10%)</h4>
      <div class="lab-tab-wrap"><table class="lab-tab"><thead><tr><th></th><th scope="col">Dias</th><th scope="col">Sharpe</th><th scope="col">Retorno anual</th></tr></thead><tbody>
        ${g.map(x => `<tr><th scope="row">${esc(x.regime)}</th><td>${nf(x.dias_pct, 0)}%</td><td class="${x.sharpe > 0 ? "pos" : "neg"}">${nf(x.sharpe)}</td><td>${nf(x.ret_anual_vol10, 1)}%</td></tr>`).join("")}
      </tbody></table></div>`;
    return h;
  }
  function metaHtml(r) {
    const m = r.meta; if (!m) return "";
    if (!m.divisoes_com_meta) return `<h4 class="lab-h4">Meta-labeling</h4><p class="muted-note">${esc(m.aviso || "")}</p>`;
    const s = m.sem_meta, o = r.oos, pos = o.sharpe_caminhos.filter(x => x > 0).length / o.sharpe_caminhos.length * 100;
    const linha = (rt, a, b, d = 2, suf = "") => `<tr><th scope="row">${rt}</th><td>${nf(a, d)}${suf}</td><td>${nf(b, d)}${suf}</td><td class="${b - a > 0 ? "pos" : b - a < 0 ? "neg" : ""}">${b - a > 0 ? "+" : ""}${nf(b - a, d)}${suf}</td></tr>`;
    const auc = m.auc_oos;
    const leitura = auc == null ? "" : auc < 0.52 ? "O meta-modelo não conseguiu separar os sinais bons dos ruins fora da amostra (AUC perto de 0,50 é o mesmo que o acaso)."
      : auc < 0.56 ? "O meta-modelo separou os sinais um pouco melhor que o acaso. Vantagem pequena, que pode sumir com custos maiores."
      : "O meta-modelo separou os sinais bem acima do acaso fora da amostra.";
    const imp = Object.entries(m.importancia || {}).map(([k, v]) => `${esc(ATRIB[k] || k)} (${nf(v * 100, 0)}%)`).join(", ");
    return `<h4 class="lab-h4">Meta-labeling: com e sem o filtro, nos mesmos caminhos fora da amostra</h4>
      <div class="lab-tab-wrap"><table class="lab-tab"><thead><tr><th></th><th scope="col">Sem meta</th><th scope="col">Com meta</th><th scope="col">Diferença</th></tr></thead><tbody>
        ${linha("Sharpe fora da amostra", s.sharpe_medio, o.sharpe_medio)}
        ${linha("Retorno anual (vol. 10%)", s.cagr_vol10, o.cagr_vol10, 1, "%")}
        ${linha("Queda máxima (vol. 10%)", s.max_dd_vol10, o.max_dd_vol10, 1, "%")}
        ${linha("Caminhos com Sharpe positivo", s.caminhos_positivos_pct, pos, 0, "%")}
        ${linha("Acerto das operações", m.acerto_base_pct, m.acerto_mantidos_pct, 1, "%")}
      </tbody></table></div>
      <p class="muted-note">AUC fora da amostra: <b>${nf(auc, 3)}</b>. ${leitura} Ficaram ${nf(m.mantidos_pct, 0)}% dos sinais (${nf(m.trades_por_caminho, 0)} operações por caminho). Cada meta-modelo treinou com ${nf(m.treino_medio, 0)} operações em média${m.divisoes_com_meta < m.divisoes ? `; em ${m.divisoes - m.divisoes_com_meta} de ${m.divisoes} divisões não havia operações suficientes e o sinal passou sem filtro` : ""}.</p>
      ${imp ? `<p class="muted-note">Medidas que o meta-modelo mais usou: ${imp}.</p>` : ""}`;
  }
  const ATRIB = { ret_5: "retorno de 5 dias", ret_20: "retorno de 20 dias", ret_60: "retorno de 60 dias", vol_20: "volatilidade de 20 dias",
    vol_razao: "volatilidade curta ÷ longa", dist_mm50: "distância da média de 50", dist_mm200: "distância da média de 200", ifr_14: "IFR 14",
    adx_14: "ADX 14", pct_b: "%B de Bollinger", vol_rel: "volume relativo", atr_pct: "ATR em % do preço", mkt_ret_20: "retorno do SPY em 20 dias",
    mkt_dist_mm200: "SPY vs média de 200", mkt_vol_20: "volatilidade do SPY" };
  const kpi = (v, l, s) => `<div class="lab-kpi"><b>${v}</b><span>${l}</span><small>${esc(s)}</small></div>`;
  function curva(pts, res) {
    if (!pts || pts.length < 2) return "";
    res = res || [];
    // eixo x por data, para dev e reserva ficarem na proporção real do tempo
    const t = p => new Date(p[0]).getTime(), all = pts.concat(res), t0 = t(all[0]), t1 = t(all[all.length - 1]) || t0 + 1;
    const W = 800, H = 220, ys = all.map(p => Math.log(p[1])), lo = Math.min(...ys, 0), hi = Math.max(...ys, 0), sp = hi - lo || 1;
    const X = p => ((t(p) - t0) / (t1 - t0) * W).toFixed(1), Y = v => (H - 10 - (Math.log(v) - lo) / sp * (H - 20)).toFixed(1);
    const path = a => a.map((p, i) => `${i ? "L" : "M"}${X(p)},${Y(p[1])}`).join("");
    const y0 = Y(1), xr = res.length ? X(res[0]) : null;
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Curva de capital fora da amostra${res.length ? " e na reserva final" : ""}">
      <line x1="0" x2="${W}" y1="${y0}" y2="${y0}" class="lab-zero"/>
      ${xr ? `<rect x="${xr}" y="0" width="${(W - xr).toFixed(1)}" height="${H}" class="lab-res-bg"/>` : ""}
      <path d="${path(pts)}" class="lab-line"/>${res.length ? `<path d="${path([pts[pts.length - 1], ...res])}" class="lab-line-res"/>` : ""}</svg>
      <div class="lab-axis"><span>${esc(pts[0][0])}</span>${res.length ? `<span class="lab-axis-res">reserva a partir de ${esc(res[0][0])}</span>` : ""}<span>${esc(all[all.length - 1][0])}</span></div>`;
  }

  // ------------------------------------------------------------------ início
  async function inicia() {
    const S = window.S7;
    if (!PV && !S.user()) { $("#labGate").innerHTML = gate("Entre na sua conta para usar o laboratório.", "login.html", "Entrar"); return; }
    if (!PV && !S.isMember()) { $("#labGate").innerHTML = gate("O laboratório faz parte do Seven7 Completo.", "plans.html", "Ver o plano"); return; }
    $("#labGate").innerHTML = ""; $("#labApp").hidden = false;
    CAT = await fetch("data/lab_catalogo.json", { cache: "no-cache" }).then(r => r.json());
    CAT.indicadores.forEach(i => IND[i.id] = i);
    form(); carregaJobs(); carregaPaper();
  }
  const gate = (t, href, cta) => `<div class="chart-card lab-gate"><p>${t}</p><a class="btn btn-primary" href="${href}">${cta}</a>
    <p class="muted-note">151 indicadores · validação cruzada combinatória purgada · Sharpe deflacionado · dados da Interactive Brokers</p></div>`;

  if (window.S7 && window.S7.pronto) inicia(); else document.addEventListener("s7:auth", inicia, { once: true });
})();
