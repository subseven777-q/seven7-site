/* Seven7 — Laboratório de modelos sistemáticos.
   O site só PEDE o teste (linha em public.lab_jobs); o executor local roda o backtest López de Prado
   com dados da IB e grava o resultado. Nenhum código do usuário é executado: só escolhas do catálogo.

   Estrutura da página (rotas no #):
     #testes        lista comparável dos testes
     #teste=<id>    um resultado, com sub-abas (resumo, validação, contexto, meta-labeling, detalhes)
     #novo          formulário em 5 etapas + resumo do pedido
     #paper         paper trading dos modelos aprovados
     #metodo        como o laboratório testa */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = (v, d = 2) => v == null || !isFinite(v) ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  let CAT = null, IND = {}, JOBS = null, timer = null, PAPER = [], timerP = null, SUB = "resumo";
  // pré-visualização local (localhost?preview=1): sem banco, lê resultados de exemplo
  const PV = /[?&]preview=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  // ------------------------------------------------------------------ navegação
  const VISTAS = ["testes", "teste", "novo", "paper", "metodo"];
  function rota() {
    const h = location.hash.replace(/^#/, "");
    if (h.startsWith("teste=")) return { v: "teste", id: decodeURIComponent(h.slice(6)) };
    if (VISTAS.includes(h)) return { v: h };
    return { v: JOBS && JOBS.length ? "testes" : "novo" };
  }
  function vai(h) { if (location.hash === "#" + h) mostra(); else location.hash = h; }
  function mostra() {
    const r = rota();
    document.querySelectorAll("[data-painel]").forEach(p => { p.hidden = p.dataset.painel !== r.v; });
    document.querySelectorAll(".lab-nav [data-v]").forEach(b => {
      const on = b.dataset.v === r.v || (r.v === "teste" && b.dataset.v === "testes");
      b.classList.toggle("on", on); b.setAttribute("aria-current", on ? "page" : "false");
    });
    if (r.v === "teste") abre(r.id);
    if (r.v === "testes") listaJobs();
  }
  function contadores() {
    const nt = JOBS ? JOBS.length : 0, np = PAPER.filter(x => x.status === "ativo" || x.status === "novo").length;
    $("#labNT").textContent = nt ? nt : ""; $("#labNP").textContent = np ? np : "";
  }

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
  const curto = ind => ind ? ind.nome.split(" (")[0] : "";

  function sugestao(p, inteiro) {
    const [pad, lo, hi] = p;
    const vs = [pad * 0.6, pad, pad * 1.5].map(v => Math.min(hi, Math.max(lo, inteiro ? Math.round(v) : Math.round(v * 100) / 100)));
    return [...new Set(vs)].join(", ");
  }
  const lista = s => String(s || "").split(/[,;\s]+/).map(x => x.trim().replace(",", ".")).filter(Boolean).map(Number).filter(isFinite);
  const junta = a => (a || []).map(x => nf(x, Number.isInteger(x) ? 0 : 2)).join(", ");

  // ------------------------------------------------------------------ formulário (5 etapas)
  function form() {
    const f = $("#labForm");
    // o botão fica FORA do trecho redesenhado: redesenhar no "change" engoliria o clique
    $("#labResumo").innerHTML = `<div id="labResumoCorpo"></div>
      <button class="btn btn-primary btn-block" id="lfGo" type="submit" form="labForm" disabled>Rodar teste</button>
      <p class="lab-msg" id="lfMsg" role="status"></p>`;
    const P = CAT.premios || {};
    f.innerHTML = `
      <fieldset class="lab-etapa"><legend><span class="lab-n">1</span> Hipótese econômica</legend>
        <p class="lab-formula">Primeiro a ideia, depois o indicador. Um padrão que aparece no gráfico sem motivo econômico quase sempre é sorte. Escreva a hipótese antes de ver qualquer resultado: ela fica registrada no teste.</p>
        <label class="lab-l"><span class="lab-lt">De onde vem o retorno?</span>
          <select id="lfPremio"><option value="">Escolha a fonte do retorno</option>${Object.entries(P).map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join("")}</select></label>
        <label class="lab-l"><span class="lab-lt">Mecanismo <small>qual ineficiência ou prêmio você quer capturar, e por que ele existe?</small></span>
          <textarea id="lfMec" maxlength="400" rows="3" placeholder="Ex.: em ações grandes, quedas fortes de poucos dias costumam vir de vendas forçadas, não de notícia nova; o preço volta quando a pressão acaba."></textarea></label>
        <label class="lab-l"><span class="lab-lt">Quem está do outro lado? <small>quem perde na operação e por que aceita perder</small></span>
          <textarea id="lfContra" maxlength="300" rows="2" placeholder="Ex.: fundos que precisam vender por resgate ou por limite de risco, a qualquer preço."></textarea></label>
        <label class="lab-l"><span class="lab-lt">O que refutaria a hipótese? <small>defina antes de testar</small></span>
          <textarea id="lfFals" maxlength="300" rows="2" placeholder="Ex.: Sharpe fora da amostra ou na reserva menor ou igual a zero, ou resultado só em uma combinação isolada."></textarea></label>
        <label class="lab-l"><span class="lab-lt">Nome do teste <small>opcional</small></span><input id="lfNome" maxlength="80"></label>
      </fieldset>
      <fieldset class="lab-etapa"><legend><span class="lab-n">2</span> Dados</legend>
        <p class="lab-formula">Interactive Brokers, diário ajustado por desdobramentos e dividendos, cerca de 10 anos. Cada ativo é conferido contra uma segunda fonte; picos falsos são corrigidos e registrados, e ativo com dado duvidoso fica de fora. Os últimos 20% das datas ficam reservados e só são usados uma vez, no fim.</p>
        <div class="lab-row">
          <label class="lab-l"><span class="lab-lt">Universo</span><select id="lfUni">
            <optgroup label="Sem viés de sobrevivência">
              <option value="setores">Setores dos EUA (11 ETFs SPDR)</option>
              <option value="multiativos">Multiativos (8 ETFs: ações, títulos, ouro, emergentes)</option>
              <option value="etfs">Índices dos EUA (SPY, QQQ, IWM)</option></optgroup>
            <optgroup label="Com viés de sobrevivência">
              <option value="sp100" selected>Ações do S&amp;P 100 (lista de hoje)</option>
              <option value="lista">Escolher ativos</option></optgroup></select></label>
          <label class="lab-l"><span class="lab-lt">Custo por lado <small>em bps</small></span><input id="lfCusto" value="5"></label>
        </div>
        <label class="lab-l" id="lfListaBox" hidden><span class="lab-lt">Ativos <small>ex.: AAPL, MSFT, SPY</small></span><input id="lfLista"></label>
        <p class="lab-vies" id="lfVies"></p>
      </fieldset>
      <fieldset class="lab-etapa"><legend><span class="lab-n">3</span> Variável que mede a hipótese</legend>
        <p class="lab-formula">Escolha o indicador que traduz o mecanismo em número. Comece com poucas variáveis bem justificadas: cada uma a mais aumenta a chance de achar um padrão por sorte. Os fatores clássicos da literatura (momentum 12-1, reversão, volatilidade, máxima de 52 semanas, iliquidez) estão no grupo Fatores. Juros, curva, crédito, VIX e dólar estão no grupo Macro: são iguais para todos os ativos e dizem quando o mercado rende mais, não quais ativos.</p>
        <label class="lab-l"><span class="lab-lt">Indicador</span><select id="lfInd">${opcoesInd("rsi")}</select></label>
        <p class="lab-formula" id="lfFormula"></p>
        <label class="lab-l" id="lfTransfBox"><span class="lab-lt">Forma da variável <small>z-score e rank deixam a variável comparável entre ativos e épocas</small></span>
          <select id="lfTransf"><option value="bruto">Valor do indicador</option><option value="z">Z-score no histórico do próprio ativo (252 dias)</option><option value="rank">Rank entre os ativos do universo no dia (percentil 0 a 100)</option></select></label>
        <p class="lab-formula" id="lfTransfNota" hidden></p>
        <div class="lab-sub">Previsão <small>declare antes do teste; o relatório diz se os dados confirmam</small></div>
        <p class="lab-prev">Quanto maior a variável, <select id="lfSinal" aria-label="sentido do retorno"><option value="">escolha</option><option value="+">maior</option><option value="-">menor</option></select>
          o retorno nos próximos <select id="lfHor" aria-label="horizonte em dias">${((CAT.variavel && CAT.variavel.horizontes) || [1, 5, 20]).map(h => `<option value="${h}"${h === 5 ? " selected" : ""}>${h}</option>`).join("")}</select> dias.</p>
        <label class="lab-l"><span class="lab-lt">Regra de entrada</span><select id="lfRegra"></select></label>
        <div class="lab-row">
          <label class="lab-l" id="lfDirBox"><span class="lab-lt">Direção</span><select id="lfDir"><option value="acima">cruza para cima</option><option value="abaixo">cruza para baixo</option></select></label>
          <label class="lab-l"><span class="lab-lt">Operação</span><select id="lfLado"><option value="1">Compra</option><option value="-1">Venda</option></select></label>
        </div>
        <label class="lab-l" id="lfNivelBox"><span class="lab-lt">Níveis <small>separe por vírgula</small></span><input id="lfNivel"></label>
        <div class="lab-sub">Parâmetros <small>até 4 valores cada; cada valor é uma tentativa a mais</small></div>
        <div id="lfParams" class="lab-row3"></div>
      </fieldset>
      <fieldset class="lab-etapa"><legend><span class="lab-n">4</span> Modelo: saída e filtros</legend>
        <p class="lab-formula">Barreira tripla: sai no alvo, no stop ou no limite de dias, o que vier primeiro. Alvo e stop em múltiplos da volatilidade diária do ativo. O limite de dias deve combinar com o horizonte da hipótese.</p>
        <div class="lab-row3">
          <label class="lab-l"><span class="lab-lt">Alvo <small>× vol.</small></span><input id="lfPt" value="1, 2"></label>
          <label class="lab-l"><span class="lab-lt">Stop <small>× vol.</small></span><input id="lfSl" value="1"></label>
          <label class="lab-l"><span class="lab-lt">Máximo de dias</span><input id="lfMax" value="10, 20"></label>
        </div>
        <div class="lab-sub">Confluência <small>opcional, até 2 condições; não aumentam o número de tentativas</small></div>
        <div id="lfFiltros"></div>
        <button type="button" class="btn btn-ghost lab-add" id="lfAddF">Adicionar condição</button>
        <div class="lab-sub">Meta-labeling <small>opcional</small></div>
        <label class="lab-check"><input type="checkbox" id="lfMeta"> Descartar sinais com baixa chance, usando um segundo modelo treinado só no período de treino</label>
        <label class="lab-l" id="lfLimBox" hidden><span class="lab-lt">Chance mínima para manter o sinal</span><select id="lfLim">${(CAT.robusto ? CAT.robusto.limiares : [0.5, 0.55, 0.6]).map(x => `<option value="${x}">${Math.round(x * 100)}%</option>`).join("")}</select></label>
      </fieldset>`;
    $("#lfInd").onchange = troca; $("#lfRegra").onchange = trocaRegra; $("#lfTransf").onchange = () => trocaTransf();
    $("#lfUni").onchange = () => { $("#lfListaBox").hidden = $("#lfUni").value !== "lista"; vies(); trocaTransf(); };
    f.oninput = conta; f.onchange = conta; f.onsubmit = envia;
    $("#lfAddF").onclick = () => { addFiltro(); conta(); };
    $("#lfLista").addEventListener("input", () => trocaTransf(true));
    $("#lfMeta").onchange = () => { $("#lfLimBox").hidden = !$("#lfMeta").checked; conta(); };
    troca(); vies();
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
        <label class="lab-l" data-box="nivel">Nível <input data-f="nivel" value="${esc(i0.nivel ?? "")}"></label>
        <label class="lab-l" data-box="outra" hidden>Outra linha <select data-f="outra"></select></label></div>
      <div class="lab-row3" data-box="params"></div>
      <button type="button" class="lab-x">Remover condição</button>`;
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
      const mac = ind.categoria === "Macro", okM = ["acima_nivel", "abaixo_nivel", "subindo", "caindo"];
      [...q("cond").options].forEach(o => { o.disabled = mac && !okM.includes(o.value); });
      if (mac && !okM.includes(q("cond").value)) q("cond").value = "acima_nivel";
      if (mac) q("base").value = "ativo";
      q("base").disabled = mac;
      d.querySelector('[data-box="params"]').innerHTML = Object.entries(ind.params).map(([k, p]) =>
        `<label class="lab-l"><span class="lab-lt">${esc(k)} <small>${p[1]} a ${p[2]}</small></span><input data-fp="${esc(k)}" value="${(i0.ind === ind.id && i0.params && i0.params[k] != null) ? i0.params[k] : p[0]}"></label>`).join("");
      condMuda();
    };
    q("ind").onchange = indMuda; q("cond").onchange = condMuda;
    d.querySelector(".lab-x").onclick = () => { d.remove(); $("#lfAddF").hidden = false; conta(); };
    indMuda();
    if (i0.saida && [...q("saida").options].some(o => o.value === i0.saida)) q("saida").value = i0.saida;
    if (i0.outra && [...q("outra").options].some(o => o.value === i0.outra)) q("outra").value = i0.outra;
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

  const UNIS = { setores: "XLB, XLC, XLE, XLF, XLI, XLK, XLP, XLRE, XLU, XLV, XLY", multiativos: "SPY, QQQ, IWM, EFA, EEM, TLT, IEF, GLD", etfs: "SPY, QQQ, IWM" };
  function vies() {
    const u = $("#lfUni").value, el = $("#lfVies");
    el.className = "lab-vies " + (UNIS[u] ? "ok" : "no");
    el.innerHTML = UNIS[u] ? `<b>Sem viés de sobrevivência.</b> ${UNIS[u]}. Nenhum desses ETFs foi encerrado no período.`
      : u === "sp100" ? "<b>Com viés de sobrevivência.</b> É a lista de hoje aplicada aos 10 anos: empresas que saíram do índice não estão nos dados, e as que entraram depois de subir estão. O resultado tende a sair melhor do que seria. Use para explorar; para confirmar, repita num universo sem viés."
      : "<b>Atenção à seleção.</b> Ativos escolhidos hoje, com o conhecimento de hoje: a escolha pode carregar viés de sobrevivência.";
  }
  function troca() {
    const ind = IND[$("#lfInd").value];
    $("#lfFormula").innerHTML = esc(ind.formula) + (ind.atraso ? ` <b>Confirmado com ${ind.atraso} barra(s) de atraso (sem olhar o futuro).</b>` : "")
      + (ind.categoria === "Macro" ? " <b>Variável macro (FRED):</b> igual para todos os ativos; cada valor só é usado a partir do dia em que foi publicado. Em nível, essas séries mudam devagar e geram correlações por acaso: teste também a variação (n maior que 0)." : "");
    $("#lfRegra").innerHTML = regrasDe(ind).map((r, i) => `<option value="${i}">${esc(r.rot)}</option>`).join("");
    $("#lfParams").innerHTML = Object.entries(ind.params).map(([k, p]) =>
      `<label class="lab-l lab-param"><span class="lab-lt">${esc(k)} <small>${p[1]} a ${p[2]}</small></span><input data-p="${esc(k)}" value="${sugestao(p, (ind.inteiros || []).includes(k))}"></label>`).join("") || `<p class="muted-note">Sem parâmetros.</p>`;
    trocaRegra();
  }
  function trocaRegra() {
    const ind = IND[$("#lfInd").value], r = regrasDe(ind)[+$("#lfRegra").value];
    $("#lfNivelBox").hidden = r.tipo !== "cruza_nivel";
    if (r.tipo === "cruza_nivel") $("#lfNivel").value = $("#lfTransf").value === "z" ? "1" : $("#lfTransf").value === "rank" ? "80" : r.nivel;
    $("#lfDirBox").hidden = !!r.dirFixa;
    const ok = ((CAT.variavel && CAT.variavel.transf_tipos) || ["cruza_nivel", "inclinacao"]).includes(r.tipo);
    if (!ok) $("#lfTransf").value = "bruto";
    $("#lfTransf").disabled = !ok;
    trocaTransf(true);
  }
  // quantos ativos o universo tem: o rank entre ativos precisa de 10 ou mais
  function nAtivos() {
    const u = $("#lfUni").value;
    if (u === "lista") return $("#lfLista").value.split(/[,;\s]+/).filter(Boolean).length;
    return u === "sp100" ? 100 : (UNIS[u] || "").split(",").length;
  }
  function trocaTransf(semNivel) {
    const t = $("#lfTransf").value, el = $("#lfTransfNota"), min = (CAT.variavel && CAT.variavel.xs_min_ativos) || 10;
    const rank = $("#lfTransf").querySelector('[value="rank"]'); rank.disabled = nAtivos() < min || IND[$("#lfInd").value].categoria === "Macro";
    if (t === "rank" && rank.disabled) $("#lfTransf").value = "bruto";
    const tt = $("#lfTransf").value;
    el.hidden = tt === "bruto";
    el.textContent = tt === "z" ? "O nível passa a ser em desvios padrão: 1 = um desvio acima da média do último ano do próprio ativo."
      : tt === "rank" ? "O nível passa a ser um percentil: 80 = o ativo está entre os 20% com maior valor do universo naquele dia." : "";
    if (!semNivel || tt !== "bruto") {
      const ind = IND[$("#lfInd").value], r = regrasDe(ind)[+$("#lfRegra").value];
      if (r.tipo === "cruza_nivel" && !semNivel) $("#lfNivel").value = tt === "z" ? "1" : tt === "rank" ? "80" : r.nivel;
    }
    conta();
  }
  function pedido() {
    const ind = IND[$("#lfInd").value], r = regrasDe(ind)[+$("#lfRegra").value];
    const espaco = {};
    document.querySelectorAll("#lfParams input[data-p]").forEach(i => { espaco[i.dataset.p] = lista(i.value).slice(0, 4); });
    const p = { ind: ind.id, tipo: r.tipo, saida: r.saida, direcao: r.dirFixa || $("#lfDir").value, lado: +$("#lfLado").value,
      espaco, pt: lista($("#lfPt").value).slice(0, 4), sl: lista($("#lfSl").value).slice(0, 4), max_barras: lista($("#lfMax").value).slice(0, 4),
      universo: $("#lfUni").value, custo_bps: +($("#lfCusto").value || 5), transf: $("#lfTransf").value,
      variavel: { sinal: $("#lfSinal").value, horizonte: +$("#lfHor").value } };
    if (r.outra) p.outra = r.outra;
    const fs = filtros(); if (fs.length) p.filtros = fs;
    p.hipotese = { premio: $("#lfPremio").value, mecanismo: $("#lfMec").value.trim().slice(0, 400),
      contraparte: $("#lfContra").value.trim().slice(0, 300), falsificacao: $("#lfFals").value.trim().slice(0, 300) };
    if ($("#lfMeta").checked) p.meta = { limiar: +$("#lfLim").value };
    if (r.tipo === "cruza_nivel") p.nivel = lista($("#lfNivel").value).slice(0, 4);
    if (p.universo === "lista") p.tickers = $("#lfLista").value.split(/[,;\s]+/).map(s => s.trim().toUpperCase()).filter(Boolean).slice(0, 40);
    return p;
  }
  // carrega um pedido antigo no formulário ("usar como base")
  function preenche(p, nome) {
    const ind = IND[p.ind]; if (!ind) return;
    $("#lfInd").value = p.ind; $("#lfTransf").value = p.transf || "bruto"; troca();
    const i = regrasDe(ind).findIndex(r => r.tipo === p.tipo && r.saida === p.saida && (!r.dirFixa || r.dirFixa === p.direcao) && (!r.outra || r.outra === p.outra));
    if (i >= 0) $("#lfRegra").value = i;
    trocaRegra();
    if (p.direcao) $("#lfDir").value = p.direcao;
    $("#lfLado").value = String(p.lado || 1);
    if (p.nivel) $("#lfNivel").value = junta(p.nivel);
    if (p.variavel) { $("#lfSinal").value = p.variavel.sinal || ""; $("#lfHor").value = String(p.variavel.horizonte || 5); }
    document.querySelectorAll("#lfParams input[data-p]").forEach(el => { if (p.espaco && p.espaco[el.dataset.p]) el.value = junta(p.espaco[el.dataset.p]); });
    $("#lfPt").value = junta(p.pt); $("#lfSl").value = junta(p.sl); $("#lfMax").value = junta(p.max_barras);
    $("#lfUni").value = p.universo || "sp100"; $("#lfListaBox").hidden = $("#lfUni").value !== "lista"; vies();
    $("#lfLista").value = (p.tickers || []).join(", "); $("#lfCusto").value = p.custo_bps ?? 5;
    $("#lfFiltros").innerHTML = ""; $("#lfAddF").hidden = false; (p.filtros || []).forEach(f => addFiltro(f));
    $("#lfMeta").checked = !!p.meta; $("#lfLimBox").hidden = !p.meta; if (p.meta) $("#lfLim").value = String(p.meta.limiar);
    const h = typeof p.hipotese === "object" && p.hipotese ? p.hipotese : { mecanismo: p.hipotese || "" };
    $("#lfPremio").value = h.premio || ""; $("#lfMec").value = h.mecanismo || ""; $("#lfContra").value = h.contraparte || ""; $("#lfFals").value = h.falsificacao || "";
    $("#lfNome").value = nome ? (nome + " (variação)").slice(0, 80) : "";
    conta();
    $("#lfMsg").textContent = "Pedido carregado do teste anterior. Mude o que quiser e rode de novo.";
  }
  function faltaHip(h) {
    const C = CAT.hipotese_campos || { mecanismo: [30], contraparte: [15], falsificacao: [15] }, out = [];
    if (!h.premio) out.push("a fonte do retorno");
    if (h.mecanismo.length < C.mecanismo[0]) out.push(`o mecanismo (mín. ${C.mecanismo[0]} caracteres)`);
    if (h.contraparte.length < C.contraparte[0]) out.push(`quem está do outro lado (mín. ${C.contraparte[0]})`);
    if (h.falsificacao.length < C.falsificacao[0]) out.push(`o que refutaria a hipótese (mín. ${C.falsificacao[0]})`);
    return out;
  }
  const premioCurto = k => ((CAT.premios || {})[k] || "").split(":")[0];
  function combos(p) {
    let n = 1; Object.values(p.espaco).forEach(v => n *= Math.max(v.length, 1));
    [p.pt, p.sl, p.max_barras, p.nivel].forEach(v => { if (v) n *= Math.max(v.length, 1); });
    return n;
  }
  const TRF = { bruto: "a variável", z: "o z-score da variável", rank: "o rank da variável entre os ativos" };
  const UNI = { sp100: "ações do S&P 100 (lista de hoje)", etfs: "ETFs SPY, QQQ e IWM", setores: "11 ETFs de setores dos EUA", multiativos: "8 ETFs multiativos" };
  function frase(p) {
    const ind = IND[p.ind], r = regrasDe(ind).find(x => x.tipo === p.tipo && (x.saida === p.saida || !p.saida) && (!x.dirFixa || x.dirFixa === p.direcao)) || { rot: p.tipo };
    const dir = r.dirFixa ? "" : p.direcao === "acima" ? " para cima" : " para baixo";
    const niv = p.tipo === "cruza_nivel" && p.nivel && p.nivel.length ? ` ${junta(p.nivel)}${p.transf === "z" ? " desvio(s)" : p.transf === "rank" ? " (percentil)" : ""}` : "";
    const uni = p.universo === "lista" ? `${(p.tickers || []).length} ativo(s) escolhido(s)` : UNI[p.universo];
    const pre = p.transf === "z" ? "(em z-score) " : p.transf === "rank" ? "(em rank entre os ativos) " : "";
    return `<b>${p.lado > 0 ? "Compra" : "Venda"}</b> quando ${pre}${esc(/^[A-ZÁ-Ú][a-zá-ú]/.test(r.rot) ? r.rot.charAt(0).toLowerCase() + r.rot.slice(1) : r.rot)}${esc(niv)}${dir}. ` +
      `Sai no alvo de ${junta(p.pt)}× a volatilidade, no stop de ${junta(p.sl)}× ou em ${junta(p.max_barras)} dias. ` +
      `Em ${esc(uni)}, com custo de ${nf(p.custo_bps ?? 5, 0)} bps por lado.` +
      (p.filtros ? ` Só vale com ${p.filtros.length} condição(ões) de confluência.` : "") +
      (p.meta ? ` Meta-labeling descarta sinais com chance abaixo de ${nf(p.meta.limiar * 100, 0)}%.` : "");
  }
  function conta() {
    if (!$("#lfInd")) return;
    const p = pedido(), n = combos(p), max = CAT.limites.configs, R = CAT.veredito || {}, falta = faltaHip(p.hipotese);
    const faltaPrev = !p.variavel.sinal;
    $("#labResumoCorpo").innerHTML = `<h3 class="lab-h3">Resumo do pedido</h3>
      <div class="lab-sub">Hipótese</div>
      ${falta.length ? `<p class="lab-falta">Falta descrever ${falta.join(", ")}. Sem hipótese econômica o teste não roda.</p>`
        : `<p class="lab-frase"><b>${esc(premioCurto(p.hipotese.premio))}.</b> ${esc(p.hipotese.mecanismo)}</p>`}
      <div class="lab-sub">Previsão</div>
      ${faltaPrev ? `<p class="lab-falta">Falta declarar a previsão (etapa 3): quanto maior a variável, maior ou menor o retorno.</p>`
        : `<p class="lab-frase">Quanto maior ${esc(TRF[p.transf] || "a variável")}, <b>${p.variavel.sinal === "+" ? "maior" : "menor"}</b> o retorno nos próximos ${p.variavel.horizonte} dias.</p>`}
      <div class="lab-sub">Modelo</div>
      <p class="lab-frase">${frase(p)}</p>
      <div class="lab-tent ${n > max ? "neg" : ""}"><b>${n}</b> ${n === 1 ? "combinação" : "combinações"}${n > max ? ` (máximo ${max})` : ""}</div>
      <p class="lab-formula">Cada combinação conta como uma tentativa. Quanto mais tentativas, maior o Sharpe que aparece por sorte, e mais difícil aprovar.</p>
      <div class="lab-sub">Para ser aprovado</div>
      <ul class="lab-regras">
        <li>Sharpe deflacionado de pelo menos ${nf(R.dsr_min ?? 0.95, 2)}</li>
        <li>PBO de no máximo ${nf((R.pbo_max ?? 0.3) * 100, 0)}%</li>
        <li>Pelo menos ${R.trades_min ?? 30} operações</li>
        <li>Sharpe positivo em ${nf((R.caminhos_pos_min ?? 0.75) * 100, 0)}% dos caminhos fora da amostra</li>
        <li>Sharpe acima de zero na reserva final</li>
      </ul>
`;
    $("#lfGo").disabled = n > max || falta.length > 0 || faltaPrev;
  }
  async function envia(e) {
    e.preventDefault();
    const S = window.S7, p = pedido();
    if (combos(p) > CAT.limites.configs || faltaHip(p.hipotese).length || !p.variavel.sinal) return;
    if (PV) { $("#lfMsg").textContent = "Pré-visualização: pedido montado, não enviado."; return; }
    $("#lfGo").disabled = true; $("#lfMsg").textContent = "Enviando…";
    const { error } = await S.sb().from("lab_jobs").insert({ pedido: p, nome: $("#lfNome").value.trim().slice(0, 80) || null });
    $("#lfGo").disabled = false;
    if (error) { $("#lfMsg").textContent = error.message.includes("Limite") || error.message.includes("fila") ? error.message : "Não foi possível enviar. Confira se você está logado com o plano ativo."; return; }
    $("#lfMsg").textContent = "";
    await carregaJobs(); vai("testes");
  }

  // ------------------------------------------------------------------ meus testes
  const ST = { fila: "Na fila", rodando: "Rodando", pronto: "Pronto", erro: "Erro" };
  async function carregaJobs() {
    const { data } = PV ? { data: await fetch("data/lab_preview.json").then(r => r.ok ? r.json() : []).catch(() => []) }
      : await window.S7.sb().from("lab_jobs").select("id,nome,status,pedido,resultado,erro,created_at").order("created_at", { ascending: false }).limit(50);
    const antes = JOBS ? Object.fromEntries(JOBS.map(j => [j.id, j.status])) : {};
    JOBS = data || [];
    contadores();
    const r = rota();
    if (r.v === "testes") listaJobs();
    if (r.v === "teste" && antes[r.id] && antes[r.id] !== (JOBS.find(j => j.id === r.id) || {}).status) abre(r.id);
    clearTimeout(timer);
    if (JOBS.some(j => j.status === "fila" || j.status === "rodando")) timer = setTimeout(carregaJobs, 10000);
  }
  const tagJob = j => {
    if (j.status !== "pronto") return `<span class="lab-tag ${j.status}">${ST[j.status] || esc(j.status)}</span>`;
    const v = j.resultado && j.resultado.veredito;
    return v && v.aprovado ? `<span class="lab-tag ok">Aprovado</span>` : `<span class="lab-tag no">Reprovado</span>`;
  };
  const cel = (v, d = 2, suf = "", bom) => v == null ? `<td>—</td>` : `<td class="${bom == null ? "" : bom ? "pos" : "neg"}">${nf(v, d)}${suf}</td>`;
  function listaJobs() {
    const box = $("#labJobs");
    if (!JOBS) { box.innerHTML = `<p class="muted-note">Carregando…</p>`; return; }
    if (!JOBS.length) {
      box.innerHTML = `<div class="lab-vazio"><h3 class="lab-h3">Nenhum teste ainda</h3><p>Monte um modelo em cinco etapas. O teste leva de 1 a 5 minutos e diz se o resultado sobrevive fora da amostra.</p>
        <a class="btn btn-primary" href="#novo">Montar o primeiro teste</a></div>`;
      return;
    }
    const R = CAT.veredito || {};
    box.innerHTML = `<div class="lab-tab-wrap"><table class="lab-tab lab-lista">
      <thead><tr><th scope="col">Teste</th><th scope="col">Situação</th><th scope="col">Sharpe fora da amostra</th><th scope="col">Sharpe na reserva</th>
        <th scope="col">Sharpe deflacionado</th><th scope="col">PBO</th><th scope="col">Operações</th><th scope="col">Combinações</th><th scope="col">Data</th></tr></thead>
      <tbody>${JOBS.map(j => {
        const r = j.status === "pronto" ? j.resultado : null, ind = IND[j.pedido.ind];
        const nome = j.nome || curto(ind) || j.pedido.ind;
        const n = r ? null : combos({ espaco: j.pedido.espaco || {}, pt: j.pedido.pt, sl: j.pedido.sl, max_barras: j.pedido.max_barras, nivel: j.pedido.nivel });
        return `<tr><th scope="row"><a href="#teste=${encodeURIComponent(j.id)}" class="lab-link">${esc(nome)}</a>
            <small>${j.pedido.hipotese && j.pedido.hipotese.premio ? esc(premioCurto(j.pedido.hipotese.premio)) + " · " : ""}${esc(curto(ind))}${j.pedido.filtros ? " · confluência" : ""}${j.pedido.meta ? " · meta" : ""}</small></th>
          <td>${tagJob(j)}</td>
          ${r ? cel(r.oos.sharpe_medio, 2, "", r.oos.sharpe_medio > 0) : "<td>—</td>"}
          ${r ? cel(r.reserva && r.reserva.sharpe, 2, "", r.reserva ? r.reserva.sharpe > 0 : null) : "<td>—</td>"}
          ${r ? cel(r.dsr, 2, "", r.dsr >= (R.dsr_min ?? 0.95)) : "<td>—</td>"}
          ${r ? cel(r.pbo == null ? null : r.pbo * 100, 0, "%", r.pbo == null ? null : r.pbo <= (R.pbo_max ?? 0.3)) : "<td>—</td>"}
          ${r ? cel(r.trades.n, 0) : "<td>—</td>"}
          <td>${r ? r.n_configs : n}</td>
          <td>${new Date(j.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td></tr>`;
      }).join("")}</tbody></table></div>
      <p class="muted-note">Verde: passa na regra de aprovação. Sharpe na reserva: o trecho final de dados que nenhuma escolha usou.</p>`;
  }

  // ------------------------------------------------------------------ resultado de um teste
  const SUBS = [["resumo", "Resumo"], ["dados", "Dados"], ["variavel", "Variável"], ["validacao", "Validação"], ["contexto", "Contexto"], ["meta", "Meta-labeling"], ["detalhes", "Detalhes"]];
  function abre(id) {
    const h = $("#labResult");
    if (!JOBS) { h.innerHTML = `<p class="muted-note">Carregando…</p>`; return; }
    const j = JOBS.find(x => x.id === id);
    const volta = `<a href="#testes" class="lab-volta">← Meus testes</a>`;
    if (!j) { h.innerHTML = `${volta}<p>Teste não encontrado.</p>`; return; }
    const ind = IND[j.pedido.ind] || { nome: j.pedido.ind }, nome = esc(j.nome || curto(ind));
    if (j.status !== "pronto") {
      h.innerHTML = `${volta}<div class="lab-res-head"><div><h2 class="lab-h2">${nome}</h2><p class="lab-frase">${frase(j.pedido)}</p></div>${tagJob(j)}</div>
        <div class="chart-card lab-res">${j.status === "erro" ? `<p>${esc(j.erro)}</p>` : `<p>${ST[j.status]}. O resultado aparece aqui sozinho, em 1 a 5 minutos.</p>`}
        <button class="btn btn-ghost" id="lfBase">Usar como base para um novo teste</button></div>`;
      $("#lfBase").onclick = () => { preenche(j.pedido, j.nome); vai("novo"); };
      return;
    }
    const r = j.resultado, v = r.veredito;
    const subs = SUBS.filter(([k]) => (k !== "meta" || r.meta) && (k !== "dados" || r.dados_relatorio) && (k !== "variavel" || r.variavel));
    if (!subs.some(([k]) => k === SUB)) SUB = "resumo";
    h.innerHTML = `${volta}
      <div class="lab-res-head"><div><h2 class="lab-h2">${nome}</h2>
        <p class="lab-frase">${frase(j.pedido)}</p>
</div>
        <div class="lab-res-acoes"><div class="lab-verdict ${v.aprovado ? "ok" : "no"}">${v.aprovado ? "Aprovado" : "Reprovado"}</div>
          <button class="btn btn-ghost" id="lfBase">Usar como base</button></div></div>
      ${hipoteseHtml(r)}
      <div class="lab-subnav" role="tablist">${subs.map(([k, t]) => `<button role="tab" data-s="${k}" aria-selected="${k === SUB}" class="${k === SUB ? "on" : ""}">${t}</button>`).join("")}</div>
      <div class="chart-card lab-res" id="labSub"></div>`;
    h.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { SUB = b.dataset.s; abre(id); });
    $("#lfBase").onclick = () => { preenche(j.pedido, j.nome); vai("novo"); };
    const corpo = { resumo: resumoHtml, dados: dadosHtml, variavel: variavelHtml, validacao: validacaoHtml, contexto: contextoHtml, meta: metaHtml, detalhes: detalhesHtml }[SUB](r, j);
    $("#labSub").innerHTML = corpo;
    const pb = $("#lfPaper"); if (pb) pb.onclick = () => inscreve(j.id, pb);
  }
  function hipoteseHtml(r) {
    const h = r.hipotese, v = r.veredito;
    if (!h) return `<div class="lab-hip"><p class="muted-note">Teste feito antes da hipótese econômica obrigatória. Use como base e escreva a hipótese para testar de novo.</p></div>`;
    if (typeof h === "string") return `<div class="lab-hip"><p><b>Hipótese:</b> ${esc(h)}</p></div>`;
    const NOME = { dsr: "Sharpe deflacionado", pbo: "PBO", trades: "número de operações", caminhos: "caminhos positivos", reserva: "reserva final" };
    const falhou = Object.entries(v.checks).filter(([, ok]) => !ok).map(([k]) => NOME[k] || k);
    const concl = v.aprovado
      ? "Os dados não rejeitaram a hipótese nesta forma. Isso não prova que ela é verdadeira: o próximo passo é o paper trading."
      : `Os dados não sustentam a hipótese nesta forma. Falhou em: ${falhou.join(", ")}. Compare com o seu critério de refutação antes de mudar parâmetros: ajustar até passar é exatamente o que o Sharpe deflacionado pune.`;
    return `<div class="lab-hip ${v.aprovado ? "ok" : "no"}">
      <div class="lab-hip-g">
        <div><span>Fonte do retorno</span><p>${esc(h.premio_nome || premioCurto(h.premio))}</p></div>
        <div><span>Mecanismo</span><p>${esc(h.mecanismo)}</p></div>
        <div><span>Do outro lado</span><p>${esc(h.contraparte)}</p></div>
        <div><span>Critério de refutação</span><p>${esc(h.falsificacao)}</p></div>
      </div>
      <p class="lab-hip-c"><b>Conclusão sobre a hipótese.</b> ${concl}</p></div>`;
  }
  function resumoHtml(r, j) {
    const o = r.oos, v = r.veredito;
    const chk = { dsr: `Sharpe deflacionado ${nf(r.dsr, 2)} (mín. ${nf(v.regras.dsr_min, 2)})`, pbo: `PBO ${r.pbo == null ? "—" : nf(r.pbo * 100, 0) + "%"} (máx. ${nf(v.regras.pbo_max * 100, 0)}%)`,
      trades: `${r.trades.n} operações (mín. ${v.regras.trades_min})`, caminhos: `Sharpe positivo em ${o.sharpe_caminhos.filter(s => s > 0).length} de ${r.n_caminhos} caminhos`,
      reserva: `Sharpe ${r.reserva ? nf(r.reserva.sharpe) : "—"} na reserva final (mín. > ${nf(v.regras.reserva_sharpe_min ?? 0, 0)})` };
    const al = alertasDados(r);
    return `${al.length ? `<div class="lab-alertas"><b>Alertas de dados</b><ul>${al.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
      <ul class="lab-checks">${Object.entries(v.checks).map(([k, ok]) => `<li class="${ok ? "ok" : "no"}">${ok ? "✓" : "✗"} ${chk[k]}</li>`).join("")}</ul>
      <div class="lab-kpis">
        ${kpi(nf(o.sharpe_medio), "Sharpe fora da amostra", `faixa ${nf(o.sharpe_p10)} a ${nf(o.sharpe_p90)} nos caminhos`)}
        ${kpi(nf(r.sharpe_exigido_pela_grade), "Sharpe que a sorte daria", `melhor de ${r.n_configs} tentativas ao acaso`)}
        ${kpi(nf(o.cagr_vol10, 1) + "%", "Retorno anual", "com a volatilidade ajustada para 10% a.a.")}
        ${kpi(nf(o.max_dd_vol10, 1) + "%", "Queda máxima", "na mesma volatilidade de 10% a.a.")}
        ${kpi(nf(r.trades.acerto_pct, 1) + "%", "Acerto", `ganho médio ${nf(r.trades.ret_medio_pct, 2)}% por operação`)}
      </div>
      <h4 class="lab-h4">Curva fora da amostra (média dos ${r.n_caminhos} caminhos)${(r.curva_reserva || []).length ? " e, em seguida, a reserva final" : ""}</h4>
      <div class="lab-curve">${curva(r.curva, r.curva_reserva)}</div>
      ${reservaHtml(r)}
      ${paperBotao(j)}`;
  }
  function alertasDados(r) {
    const d = r.dados_relatorio; if (!d) return [];
    const a = [];
    if (d.sobrevivencia.vies) a.push("Universo com viés de sobrevivência: o resultado tende a sair melhor do que seria.");
    if (d.estacionariedade && d.estacionariedade.aviso) a.push(`Estacionariedade: ${d.estacionariedade.aviso}`);
    if (d.vazamento && !d.vazamento.ok) a.push(d.vazamento.texto);
    return a;
  }
  function dadosHtml(r) {
    const d = r.dados_relatorio, c = d.cobertura, q = d.qualidade, e = d.estacionariedade, v = d.vazamento, sv = d.sobrevivencia;
    const linha = (ok, tit, txt) => `<div class="lab-dado ${ok == null ? "" : ok ? "ok" : "no"}"><h4 class="lab-h4">${ok == null ? "" : ok ? "✓ " : "⚠ "}${tit}</h4>${txt}</div>`;
    const tab = (cab, ls) => `<div class="lab-tab-wrap"><table class="lab-tab"><thead><tr>${cab.map(x => `<th scope="col">${x}</th>`).join("")}</tr></thead><tbody>${ls.join("")}</tbody></table></div>`;
    return `<p class="muted-note lab-h4-1">Passo 2 do processo: de onde vêm os dados e o que foi feito com eles antes do teste. Base versão <code>${esc(d.versao)}</code>.</p>
      ${linha(true, "Fonte e ajustes", `<p class="lab-leitura">${esc(q.fonte)}. ${q.conferidos} ativo(s) conferidos dia a dia contra a segunda fonte (${esc(q.segunda_fonte)}).</p>`)}
      ${linha(q.correcoes.length ? null : true, "Outliers", q.correcoes.length
        ? `<p class="lab-leitura">${q.correcoes.length} pico(s) falso(s) corrigido(s): a IB mostrou um movimento que a segunda fonte não confirma e que voltou no dia seguinte. O arquivo original não foi alterado; a barra corrigida usa os movimentos da segunda fonte.</p>` +
          tab(["Ativo", "Data", "IB", "IB no dia seguinte", "Segunda fonte"], q.correcoes.map(x => `<tr><th scope="row">${esc(x.ticker)}</th><td>${esc(x.data)}</td><td>${nf(x.ret_ib_pct, 1)}%</td><td>${nf(x.ret_ib_seguinte_pct, 1)}%</td><td>${nf(x.ret_2a_fonte_pct, 1)}%</td></tr>`))
        : `<p class="lab-leitura">Nenhum pico falso nestes ativos. Movimentos extremos que aparecem nos dados foram confirmados pela segunda fonte.</p>`)}
      ${linha(c.comecam_depois.length ? null : true, "Cobertura", `<p class="lab-leitura">${c.historico_completo} de ${c.ativos} ativos têm o período inteiro.${c.comecam_depois.length ? ` Os demais entram só quando passam a existir: ${c.comecam_depois.map(x => `${esc(x.ticker)} (${esc(x.inicio)})`).join(", ")}.` : ""} Dias sem negociação não são preenchidos com preço inventado.</p>`)}
      ${linha(!sv.vies, "Viés de sobrevivência", `<p class="lab-leitura">${esc(sv.texto)}</p>`)}
      ${e && e.avaliados ? linha(!e.aviso, "Estacionariedade", `<p class="lab-leitura">Teste ${esc(e.teste)} sobre ${esc(e.serie)}: estacionária em ${e.estacionarios} de ${e.avaliados} ativos (${nf(e.pct, 0)}%, p mediano ${nf(e.p_mediano, 3)}).${e.aviso ? " " + esc(e.aviso) : " A regra compara uma série que oscila em torno de uma média estável, então o mesmo limite tem o mesmo significado ao longo dos 10 anos."}</p>`) : ""}
      ${linha(v.ok, "Sem olhar o futuro", `<p class="lab-leitura">${esc(v.texto)}</p>`)}`;
  }
  // passo 3: a variável tem poder preditivo antes de virar regra?
  function variavelHtml(r) {
    const v = r.variavel, e = v.expectativa, b = v.base, hd = e.horizonte;
    const tab = (cab, ls) => `<div class="lab-tab-wrap"><table class="lab-tab"><thead><tr>${cab.map(x => `<th scope="col">${x}</th>`).join("")}</tr></thead><tbody>${ls.join("")}</tbody></table></div>`;
    const sinal = e.sinal === "+" ? 1 : -1, cls = (x, t) => x == null ? "" : Math.sign(x) === sinal && Math.abs(t || 0) >= 2 ? "pos" : Math.sign(x) === -sinal && Math.abs(t || 0) >= 2 ? "neg" : "";
    const CON = { confirma: ["ok", "Os dados confirmam a previsão"], contradiz: ["no", "Os dados contradizem a previsão"],
      sem_evidencia: ["", "Sem evidência de poder preditivo"], insuficiente: ["", "Dados insuficientes"] }[v.conclusao] || ["", ""];
    const forma = { bruto: "valor do indicador", z: "z-score no histórico do ativo", rank: "rank entre os ativos no dia" }[v.variavel.transf] || "";
    const xs = v.ic.some(x => x.xs != null), agg = b === "agg";
    const linhasIc = v.ic.map(x => `<tr${x.h === hd ? ' class="lab-destaque"' : ""}><th scope="row">${x.h} ${x.h === 1 ? "dia" : "dias"}${x.h === hd ? " (declarado)" : ""}</th>
      ${agg ? `<td class="${cls(x.agg, x.agg_t)}">${nf(x.agg, 3)}</td><td>${nf(x.agg_t, 1)}</td><td>${nf(x.agg_datas, 0)}</td></tr>` : `${xs ? `<td class="${cls(x.xs, x.xs_t)}">${nf(x.xs, 3)}</td><td>${nf(x.xs_t, 1)}</td>` : ""}
      <td class="${cls(x.ts, x.ts_t)}">${nf(x.ts, 3)}</td><td>${nf(x.ts_t, 1)}</td><td>${x.ts_sinal_pct == null ? "—" : nf(x.ts_sinal_pct, 0) + "%"}</td></tr>`}`);
    const q = v.quintis, qm = q.q.reduce((a, x) => a + (x.ret_bps || 0), 0) / q.q.length;   // excesso sobre a média dos 5
    const qx = q.q.map(x => ({ ...x, ex: x.ret_bps == null ? null : x.ret_bps - qm })), qmax = Math.max(...qx.map(x => Math.abs(x.ex || 0)), 0.1);
    const red = v.redundancia || [];
    return `<p class="muted-note lab-h4-1">Passo 3 do processo: antes da regra, a variável carrega informação sobre o retorno futuro? ${esc(v.nota)}</p>
      <div class="lab-dado ${CON[0]}"><h4 class="lab-h4">${CON[0] === "ok" ? "✓ " : CON[0] === "no" ? "⚠ " : ""}${CON[1]}</h4>
        <p class="lab-leitura">Previsão registrada antes do teste: quanto maior ${esc(v.variavel.indicador)} (${esc(forma)}), <b>${e.sinal === "+" ? "maior" : "menor"}</b> o retorno nos próximos ${hd} dias. ${esc(v.texto)}</p>
        <p class="muted-note">Medida principal: ${agg ? "correlação ao longo do tempo entre a variável macro e o retorno médio do universo (a variável indica quando o mercado vai melhor?), uma data por período, sem sobreposição" : b === "xs" ? "correlação entre os ativos em cada data (a variável escolhe quais ativos vão melhor?)" : "correlação ao longo do tempo dentro de cada ativo (a variável indica quando o ativo vai melhor?)"}. ${v.variavel.ativos} ativos, ${esc(v.variavel.periodo ? v.variavel.periodo.join(" a ") : "")}.</p></div>
      <h4 class="lab-h4">Correlação com o retorno futuro (IC) por horizonte</h4>
      <p class="muted-note">IC é a correlação de postos entre a variável no fechamento e o retorno da abertura seguinte em diante. Em ações, um IC de 0,02 a 0,05 já é relevante; o que importa é ser consistente (t de 2 ou mais). Verde: no sentido declarado e significativo; vermelho: significativo no sentido oposto.</p>
      ${tab(agg ? ["Horizonte", "IC no tempo", "t", "Datas"] : [...["Horizonte"], ...(xs ? ["IC entre ativos", "t"] : []), "IC no tempo", "t", "Ativos no sentido"], linhasIc)}
      <h4 class="lab-h4">Retorno médio por quinto da variável (${q.h} dias)</h4>
      <p class="muted-note">A variável é dividida em cinco faixas ${esc(q.modo)}. Se a previsão estiver certa, o retorno ${e.sinal === "+" ? "sobe" : "cai"} da faixa 1 para a 5. ${q.passos_no_sentido == null ? "" : `${q.passos_no_sentido} de 4 passos no sentido declarado.`}</p>
      <p class="muted-note">Barras: diferença de cada faixa para a média das cinco (${nf(qm, 1)} bps), para tirar o efeito do mercado no período.</p>
      <div class="lab-quintis">${qx.map(x => `<div class="lab-qbar ${x.ex >= 0 ? "pos" : "neg"}"><span style="--w:${Math.abs(x.ex || 0) / qmax * 100}%"></span><b>Q${x.q}</b><em>${x.ex >= 0 ? "+" : ""}${nf(x.ex, 1)} bps <small>(${nf(x.ret_bps, 1)})</small></em></div>`).join("")}</div>
      ${v.anos && v.anos.length ? `<h4 class="lab-h4">Estabilidade ano a ano (${hd} dias)</h4>
        <p class="muted-note">Em ${nf(v.anos_no_sentido_pct, 0)}% dos anos o IC teve o sinal declarado. Uma relação real aparece na maioria dos anos, não em um ou dois.</p>
        <div class="lab-anos">${v.anos.map(a => `<span class="${Math.sign(a.ic) === sinal ? "pos" : "neg"}"><b>${a.ano}</b>${nf(a.ic, 3)}</span>`).join("")}</div>` : ""}
      ${red.length ? `<h4 class="lab-h4">${agg ? "Redundância com o estado do mercado" : "Redundância com fatores clássicos"}</h4>
        <p class="muted-note">${v.redundante ? `<b>A variável se parece muito com ${esc(v.redundante.fator)} (correlação ${nf(v.redundante.rho, 2)}).</b> Um resultado com ela provavelmente é esse fator conhecido, não uma descoberta nova.` : agg ? "Correlação entre a variável macro e o estado do próprio mercado (SPY). Acima de 0,7 a variável é basicamente esse estado com outro nome." : "Correlação média, dentro de cada ativo, entre a variável e fatores conhecidos. Acima de 0,7 a variável é basicamente o mesmo fator."}</p>
        ${tab(["Fator", "Correlação"], red.map(x => `<tr><th scope="row">${esc(x.fator)}${x.propria ? " <small>(a própria variável, sem transformação)</small>" : ""}</th><td>${nf(x.rho, 2)}</td></tr>`))}` : ""}
      ${v.evento ? `<h4 class="lab-h4">Depois do sinal da regra</h4>
        <p class="lab-leitura">Nos ${nf(v.evento.n, 0)} sinais da regra (parâmetros padrão), o retorno médio nos ${hd} dias seguintes foi de ${nf(v.evento.apos_sinal_bps, 1)} bps, contra ${nf(v.evento.qualquer_dia_bps, 1)} bps em um dia qualquer: diferença de ${nf(v.evento.diferenca_bps, 1)} bps (t = ${nf(v.evento.t, 1)}), ${esc(v.evento.nota)}.</p>` : ""}`;
  }
  function validacaoHtml(r) {
    const o = r.oos, e = r.estabilidade;
    const cfg = Object.entries(r.config_recomendada).map(([k, x]) => `${esc(k)} = ${esc(x)}`).join(" · ");
    return `<h4 class="lab-h4 lab-h4-1">Sharpe em cada caminho fora da amostra</h4>
      <p class="muted-note">A validação cruzada combinatória gera ${r.n_caminhos} históricos completos fora da amostra. Um modelo robusto é positivo na maioria deles.</p>
      <div class="lab-bars">${o.sharpe_caminhos.map((s, i) => `<div class="lab-bar ${s > 0 ? "pos" : "neg"}" style="--h:${Math.min(100, Math.abs(s) * 50)}%"><span>${nf(s)}</span><small>C${i + 1}</small></div>`).join("")}</div>
      <div class="lab-kpis">
        ${kpi(nf(r.dsr, 2), "Sharpe deflacionado", "chance de o Sharpe não ser sorte, dado o número de tentativas")}
        ${kpi(r.pbo == null ? "—" : nf(r.pbo * 100, 0) + "%", "PBO", "vezes em que a melhor do treino ficou abaixo da mediana no teste")}
        ${kpi(nf(o.psr * 100, 0) + "%", "PSR", "chance de o Sharpe real ser maior que zero")}
        ${kpi(nf(o.exposicao_pct, 0) + "%", "Exposição", "dias com alguma posição")}
      </div>
      <h4 class="lab-h4">Combinação recomendada</h4>
      <p class="lab-cfg">${cfg} <span class="muted-note">escolhida no treino em ${r.vezes_escolhida} de ${r.divisoes} divisões</span></p>
      ${e ? `<h4 class="lab-h4">Estabilidade dos parâmetros</h4>
      <p class="muted-note">${nf(e.configs_positivas_pct, 0)}% das ${r.n_configs} combinações tiveram Sharpe positivo no desenvolvimento (mediana ${nf(e.sharpe_mediano)}, faixa ${nf(e.sharpe_p10)} a ${nf(e.sharpe_p90)}). A combinação recomendada teve ${nf(e.sharpe_recomendada)}. ${e.configs_positivas_pct >= 75 ? "O resultado vem de uma faixa de parâmetros, não de um valor isolado." : e.configs_positivas_pct >= 50 ? "Parte da grade funciona e parte não: o resultado depende da escolha dos parâmetros." : "Poucas combinações funcionam: o resultado depende de um valor específico, o que é sinal de ajuste à amostra."}</p>` : ""}
      <h4 class="lab-h4">Operações</h4>
      <div class="lab-kpis">
        ${kpi(nf(r.trades.n, 0), "Operações", r.extra && r.extra.trades_por_ano ? `${nf(r.extra.trades_por_ano, 0)} por ano, somando os ativos` : "")}
        ${kpi(nf(r.trades.barras_medias, 1), "Dias por operação", Object.entries(r.trades.saidas).map(([k, x]) => `${k}: ${x}`).join(" · "))}
        ${r.extra ? kpi(nf(r.extra.sortino), "Sortino", `Calmar ${nf(r.extra.calmar)} · profit factor ${nf(r.extra.profit_factor)}`) : ""}
      </div>`;
  }
  function detalhesHtml(r, j) {
    const p = j.pedido, ind = IND[p.ind] || { nome: p.ind };
    const linhas = [["Indicador", esc(ind.nome)], ["Parâmetros testados", Object.entries(p.espaco || {}).map(([k, x]) => `${esc(k)}: ${junta(x)}`).join(" · ") || "—"],
      ["Níveis", p.nivel ? junta(p.nivel) : "—"], ["Alvo / stop / dias", `${junta(p.pt)} / ${junta(p.sl)} / ${junta(p.max_barras)}`],
      ["Confluência", (r.filtros || []).map(esc).join(" e ") || "nenhuma"], ["Meta-labeling", r.meta ? `chance mínima ${nf(r.meta.limiar * 100, 0)}%` : "não"],
      ["Ativos", `${r.universo.n}: ${esc(r.universo.tickers.join(", "))}`], ["Desenvolvimento", `${esc(r.periodo[0])} a ${esc(r.periodo[1])}`],
      ["Reserva final", r.reserva ? `${esc(r.reserva.periodo[0])} a ${esc(r.reserva.periodo[1])}` : "—"], ["Custos", `${esc(r.modelo.custo_bps)} bps por lado`],
      ["Dados", esc(r.dados)], ["Versão da base", r.dados_versao ? `<code>${esc(r.dados_versao)}</code>` : "anterior ao registro de versão"]];
    return `<div class="lab-tab-wrap"><table class="lab-tab lab-det-tab"><tbody>${linhas.map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join("")}</tbody></table></div>
      <h4 class="lab-h4">Limitações</h4>${(r.limitacoes || []).map(x => `<p class="muted-note">${esc(x)}</p>`).join("")}`;
  }
  function paperBotao(j) {
    const r = j.resultado, v = r.veredito;
    if (!v.aprovado) return `<p class="muted-note lab-paper-cta">Paper trading: só modelos aprovados em todas as regras podem ser acompanhados.</p>`;
    if (!("reserva" in v.checks)) return `<p class="muted-note lab-paper-cta">Este teste é anterior à regra da reserva final. Rode de novo para poder acompanhar em paper trading.</p>`;
    const ja = PAPER.find(x => x.job_id === j.id);
    return `<div class="lab-paper-cta"><p><b>Próximo passo: paper trading.</b> O modelo passa a rodar todo dia, sem dinheiro real, com as mesmas regras, e o laboratório compara o resultado com o backtest.</p>
      ${ja ? `<a class="btn btn-ghost" href="#paper">Ver no paper trading</a>` : `<button type="button" class="btn btn-primary" id="lfPaper">Acompanhar em paper trading</button>`}<p class="lab-msg" id="lfPaperMsg" role="status"></p></div>`;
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
    contadores();
    const box = $("#labPaper");
    box.innerHTML = PAPER.length ? PAPER.map(paperCard).join("")
      : `<div class="lab-vazio"><h3 class="lab-h3">Nenhum modelo em paper trading</h3><p>Quando um teste passar nas cinco regras de aprovação, o resultado mostra o botão “Acompanhar em paper trading”.</p>
        <a class="btn btn-ghost" href="#testes">Ver meus testes</a></div>`;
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
        <p class="muted-note">${x.inicio ? `Início em ${esc(x.inicio)} · ` : ""}${e ? `atualizado até ${esc(e.ate)}` : ""}${(m.filtros || []).length ? ` · com ${m.filtros.length} filtro(s)` : ""}${m.pedido && m.pedido.meta ? " · com meta-labeling" : ""}${x.job_id ? ` · <a href="#teste=${encodeURIComponent(x.job_id)}">ver o teste</a>` : ""}</p></div>
        <span class="lab-tag ${x.status === "erro" ? "erro" : x.status === "ativo" ? "ok" : ""}">${STP[x.status] || esc(x.status)}</span></div>`;
    if (x.status === "erro") return `<div class="chart-card lab-res lab-paper">${head}<p>${esc(x.erro || "")}</p><div class="lab-paper-acoes">${botoes}</div></div>`;
    if (!e) return `<div class="chart-card lab-res lab-paper">${head}<p class="muted-note">Preparando o modelo…</p></div>`;
    const a = e.alerta || {}, [cls, rt] = NIVEL[a.nivel] || ["", a.nivel];
    const tab = (cab, linhas) => linhas.length ? `<div class="lab-tab-wrap"><table class="lab-tab"><thead><tr>${cab.map((c, i) => `<th${i ? ' scope="col"' : ""}>${c}</th>`).join("")}</tr></thead><tbody>${linhas.join("")}</tbody></table></div>` : "";
    const sinal = v => `<td class="${v > 0 ? "pos" : v < 0 ? "neg" : ""}">${v > 0 ? "+" : ""}${nf(v, 2)}%</td>`;
    return `<div class="chart-card lab-res lab-paper">${head}
      <div class="lab-reserva ${cls}"><p class="lab-leitura"><b>${rt}.</b> ${(a.motivos || []).map(esc).join(" ")}</p></div>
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

  // ------------------------------------------------------------------ blocos do resultado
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
    const b = r.benchmark, g = r.regimes;
    if (b) h += `<h4 class="lab-h4 lab-h4-1">Comparado a comprar e segurar o SPY (mesmo período de desenvolvimento)</h4>
      <div class="lab-tab-wrap"><table class="lab-tab"><thead><tr><th></th><th scope="col">Modelo (fora da amostra)</th><th scope="col">SPY</th></tr></thead><tbody>
        <tr><th scope="row">Sharpe</th><td>${nf(r.oos.sharpe_medio)}</td><td>${nf(b.sharpe)}</td></tr>
        <tr><th scope="row">Retorno anual</th><td>${nf(r.oos.cagr, 1)}% <small>(${nf(r.oos.cagr_vol10, 1)}% com vol. 10%)</small></td><td>${nf(b.cagr, 1)}%</td></tr>
        <tr><th scope="row">Queda máxima</th><td>${nf(r.oos.max_dd, 1)}% <small>(${nf(r.oos.max_dd_vol10, 1)}%)</small></td><td>${nf(b.max_dd, 1)}%</td></tr>
        <tr><th scope="row">Correlação diária com o SPY</th><td colspan="2">${nf(b.correlacao)}</td></tr>
      </tbody></table></div>`;
    if (g && g.length) h += `<h4 class="lab-h4">Por regime de mercado (fora da amostra, vol. 10%)</h4>
      <div class="lab-tab-wrap"><table class="lab-tab"><thead><tr><th></th><th scope="col">Dias</th><th scope="col">Sharpe</th><th scope="col">Retorno anual</th></tr></thead><tbody>
        ${g.map(x => `<tr><th scope="row">${esc(x.regime)}</th><td>${nf(x.dias_pct, 0)}%</td><td class="${x.sharpe > 0 ? "pos" : "neg"}">${nf(x.sharpe)}</td><td>${nf(x.ret_anual_vol10, 1)}%</td></tr>`).join("")}
      </tbody></table></div>`;
    return h || `<p class="muted-note">Este teste é anterior ao relatório de contexto. Rode de novo para ver a comparação com o SPY e os regimes.</p>`;
  }
  function metaHtml(r) {
    const m = r.meta; if (!m) return "";
    if (!m.divisoes_com_meta) return `<p class="muted-note">${esc(m.aviso || "")}</p>`;
    const s = m.sem_meta, o = r.oos, pos = o.sharpe_caminhos.filter(x => x > 0).length / o.sharpe_caminhos.length * 100;
    const linha = (rt, a, b, d = 2, suf = "") => `<tr><th scope="row">${rt}</th><td>${nf(a, d)}${suf}</td><td>${nf(b, d)}${suf}</td><td class="${b - a > 0 ? "pos" : b - a < 0 ? "neg" : ""}">${b - a > 0 ? "+" : ""}${nf(b - a, d)}${suf}</td></tr>`;
    const auc = m.auc_oos;
    const leitura = auc == null ? "" : auc < 0.52 ? "O meta-modelo não conseguiu separar os sinais bons dos ruins fora da amostra (AUC perto de 0,50 é o mesmo que o acaso)."
      : auc < 0.56 ? "O meta-modelo separou os sinais um pouco melhor que o acaso. Vantagem pequena, que pode sumir com custos maiores."
      : "O meta-modelo separou os sinais bem acima do acaso fora da amostra.";
    const imp = Object.entries(m.importancia || {}).map(([k, v]) => `${esc(ATRIB[k] || k)} (${nf(v * 100, 0)}%)`).join(", ");
    return `<h4 class="lab-h4 lab-h4-1">Com e sem o filtro, nos mesmos caminhos fora da amostra</h4>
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
    $("#labPainelMetodo").appendChild($("#labMetodo"));          // o método vira uma aba para membros
    $("#labMetodoPublico").hidden = true;
    CAT = await fetch("data/lab_catalogo.json", { cache: "no-cache" }).then(r => r.json());
    CAT.indicadores.forEach(i => IND[i.id] = i);
    form();
    window.addEventListener("hashchange", mostra);
    mostra();
    await Promise.all([carregaJobs(), carregaPaper()]);
    mostra();
  }
  const gate = (t, href, cta) => `<div class="chart-card lab-gate"><p>${t}</p><a class="btn btn-primary" href="${href}">${cta}</a>
    <p class="muted-note"> 156 indicadores · validação cruzada combinatória purgada · Sharpe deflacionado · dados da Interactive Brokers</p></div>`;

  if (window.S7 && window.S7.pronto) inicia(); else document.addEventListener("s7:auth", inicia, { once: true });
})();
