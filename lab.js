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
  // idioma: o site troca PT/EN no app.js (S7App.lang); textos do catálogo em inglês vêm de data/lab_catalogo_en.json
  const EN = () => !!(window.S7App && window.S7App.lang === "en");
  const tx = (pt, en) => (EN() ? en : pt);
  const LOC = () => (EN() ? "en-US" : "pt-BR");
  const nf = (v, d = 2) => v == null || !isFinite(v) ? "—" : Number(v).toLocaleString(LOC(), { minimumFractionDigits: d, maximumFractionDigits: d });
  let CAT_EN = null;
  const nomeInd = i => (EN() && CAT_EN && CAT_EN.ind[i.id] ? CAT_EN.ind[i.id].nome : i.nome);
  const formulaInd = i => (EN() && CAT_EN && CAT_EN.ind[i.id] ? CAT_EN.ind[i.id].formula : i.formula);
  const catNome = c => (EN() && CAT_EN && CAT_EN.categorias[c]) || c;
  const premioTxt = k => (EN() && CAT_EN && CAT_EN.premios[k]) || (CAT.premios || {})[k] || "";
  // nomes de linhas e parâmetros do catálogo (as chaves continuam em português no pedido)
  const PALAVRA_EN = { baixo: "down", chao: "floor", cima: "up", curta: "short", curto: "short", dentes: "teeth", di_mais: "DI+", di_menos: "DI−",
    fundo: "bottom", inclinacao: "slope", inf: "lower", inferior: "lower", labios: "lips", lenta: "slow", longa: "long", longo: "long",
    mais: "plus", mandibula: "jaw", media: "average", meio: "middle", menos: "minus", nvi_media: "NVI average", saida_compra: "long exit",
    saida_venda: "short exit", sinal: "signal", stop_compra: "long stop", stop_venda: "short stop", sup: "upper", superior: "upper",
    teto: "ceiling", topo: "top", touro: "bull", urso: "bear", vol_fin: "dollar volume", valor: "value",
    alisamento: "smoothing", anual: "annual", atraso: "lag", caixas: "bins", corte_alto: "high cutoff", deslocamento: "offset",
    desvios: "deviations", dsuave: "d smoothing", faixas: "bands", lento: "slow", maximo: "max", mult: "mult", passo: "step", pct: "pct",
    periodo: "period", pulo: "skip", rapida: "fast", rapido: "fast", segundo: "second", suave: "smoothing", suavidade: "smoothness",
    suavizacao: "smoothing", tolerancia: "tolerance", variacao: "change", pt: "target", sl: "stop", max_barras: "max days", nivel: "level" };
  const palavra = k => (EN() && PALAVRA_EN[k]) || k.replace(/_/g, " ");
  // textos que o executor grava em português dentro do resultado (lab/dados_relatorio.py, features.py, executor.py,
  // paper.py, robusto.py): em inglês, frase fixa por dicionário e frase com número por padrão. O que não casar fica como veio.
  const TXT_EN = {
    "Lista de HOJE do S&P 100 aplicada aos 10 anos: empresas que saíram do índice (por queda, aquisição ou falência) não estão nos dados, e as que entraram depois de subir estão. Isso tende a melhorar o resultado. Para testar sem esse viés, use um universo de ETFs.":
      "TODAY's S&P 100 list applied to all 10 years: companies that left the index (after falling, being acquired or going bankrupt) are not in the data, and those that joined after rising are. This tends to improve the result. To test without this bias, use an ETF universe.",
    "Ativos escolhidos hoje, com o conhecimento de hoje: a escolha pode carregar viés de sobrevivência e de seleção.":
      "Assets chosen today, with today's knowledge: the choice may carry survivorship and selection bias.",
    "Nenhum ETF deste universo foi encerrado no período: não há viés de sobrevivência. Os que foram lançados depois do início entram só a partir do lançamento.":
      "No ETF in this universe closed during the period: there is no survivorship bias. Those launched after the start enter only from their launch.",
    "A regra compara o indicador com um nível fixo, mas o indicador não é estacionário na maioria dos ativos: o mesmo nível significa coisas diferentes em épocas diferentes. Prefira um indicador que oscile em torno de uma média estável (IFR, estocástico, z-score) ou uma regra relativa (cruzamento de linhas).":
      "The rule compares the indicator with a fixed level, but the indicator is not stationary in most assets: the same level means different things in different periods. Prefer an indicator that oscillates around a stable mean (RSI, stochastic, z-score) or a relative rule (line crossover).",
    "A série comparada pela regra não é estacionária na maioria dos ativos; o sinal pode mudar de natureza ao longo do tempo.":
      "The series the rule compares is not stationary in most assets; the signal may change nature over time.",
    "ADF (Dickey-Fuller aumentado), 5% de significância": "ADF (augmented Dickey-Fuller), 5% significance",
    "o próprio indicador (comparado com um nível fixo)": "the indicator itself (compared with a fixed level)",
    "a distância entre as duas linhas": "the distance between the two lines",
    "a distância do preço até a linha": "the distance from price to the line",
    "a distância da máxima até a linha": "the distance from the high to the line",
    "a variação diária do indicador": "the daily change of the indicator",
    "O indicador mudou valores passados quando a série foi cortada: usa dado do futuro.":
      "The indicator changed past values when the series was cut: it uses future data.",
    "Interactive Brokers (ADJUSTED_LAST: ajustado por desdobramentos e dividendos)": "Interactive Brokers (ADJUSTED_LAST: adjusted for splits and dividends)",
    "Dados insuficientes para medir o poder preditivo da variável.": "Not enough data to measure the variable's predictive power.",
    "Os dados confirmam a previsão declarada: a relação tem o sinal esperado e é estatisticamente distinguível de zero.":
      "The data confirm the declared prediction: the relationship has the expected sign and is statistically distinguishable from zero.",
    "Os dados CONTRADIZEM a previsão: a relação é significativa, mas no sentido oposto ao declarado. Reveja a hipótese econômica antes de seguir para a regra.":
      "The data CONTRADICT the prediction: the relationship is significant, but in the opposite direction. Revisit the economic hypothesis before moving on to the rule.",
    "Sem evidência: o poder preditivo da variável não se distingue de zero no horizonte declarado. Uma regra construída sobre ela tende a capturar ruído.":
      "No evidence: the variable's predictive power is indistinguishable from zero at the declared horizon. A rule built on it tends to capture noise.",
    "datas de sinal (iguais para todos os ativos), retorno médio do universo, antes de custos": "signal dates (the same for all assets), universe average return, before costs",
    "na direção da operação (compra ou venda), antes de custos e sem as barreiras de saída": "in the direction of the trade (buy or sell), before costs and without the exit barriers",
    "no histórico (datas), contra o retorno médio do universo": "over time (dates), against the universe's average return",
    "entre os ativos em cada data": "across assets on each date",
    "no histórico de cada ativo": "within each asset's history",
    "Variável macro: igual para todos os ativos, então mede QUANDO o universo rende mais, não QUAIS ativos. Uma observação por data (retorno médio do universo, sem sobreposição): somar ativos inflaria a significância. Variáveis macro em nível são muito persistentes e geram correlações espúrias; prefira testar a variação (n > 0). Calculado só no período de desenvolvimento, com os parâmetros padrão. É informativo: o veredito continua sendo o do backtest.":
      "Macro variable: the same for all assets, so it measures WHEN the universe pays more, not WHICH assets. One observation per date (universe average return, no overlap): adding assets would inflate significance. Macro variables in levels are very persistent and create spurious correlations; prefer testing the change (n > 0). Computed only on the development period, with default parameters. It is informative: the verdict is still the backtest's.",
    "Calculado só no período de desenvolvimento, com os parâmetros padrão do indicador. IC = correlação de postos (Spearman); t com datas sem sobreposição. É informativo: o veredito do modelo continua sendo o do backtest.":
      "Computed only on the development period, with the indicator's default parameters. IC = rank correlation (Spearman); t uses non-overlapping dates. It is informative: the model's verdict is still the backtest's.",
    "momentum 12-1": "12-1 momentum", "reversão de 5 dias": "5-day reversal", "volatilidade de 60 dias": "60-day volatility",
    "distância da máxima de 52 semanas": "distance from 52-week high", "beta ao mercado": "market beta",
    "Os últimos 20% das datas ficaram reservados: nenhuma escolha (grade, validação, meta-modelo) usou esse trecho. O resultado nele é a melhor estimativa do que esperar.":
      "The last 20% of the dates were held out: no choice (grid, validation, meta-model) used that stretch. The result there is the best estimate of what to expect.",
    "Variáveis macro: FRED, só séries de mercado (sem revisão), cada valor usado a partir da data em que foi publicado (1 a 6 dias úteis de atraso conforme a série).":
      "Macro variables: FRED, market series only (no revisions), each value used from the date it was published (1 to 6 business days of lag depending on the series).",
    "Backtest não garante resultado futuro; custos reais podem ser maiores que os simulados.": "A backtest does not guarantee future results; real costs may be higher than simulated.",
    "O meta-modelo não teve trades suficientes no treino em nenhuma divisão; resultado igual ao sem meta.":
      "The meta-model did not have enough training trades in any split; the result is the same as without meta.",
    "poucas operações para treinar; sinais sem filtro": "too few trades to train; signals unfiltered",
    "Dentro do esperado pelo backtest.": "Within what the backtest expects.",
    "Interactive Brokers, diário ajustado por dividendos e splits (ADJUSTED_LAST)": "Interactive Brokers, daily bars adjusted for dividends and splits (ADJUSTED_LAST)",
  };
  const TXT_RE = [
    [/^Recalculado com a série cortada em 3 datas: nenhum valor passado mudou\. O sinal usa o fechamento e a entrada é na abertura do dia seguinte\.(?: Confirmado com (\d+) barra\(s\) de atraso\.)?$/,
      (m, a) => "Recomputed with the series cut at 3 dates: no past value changed. The signal uses the close and entry is at the next day's open." + (a ? ` Confirmed with a ${a}-bar lag.` : "")],
    [/^(.+) do mercado \(SPY\)$/, (m, f) => `market ${trS(f)} (SPY)`],
    [/^(\d+) pregão\(ões\) até agora; as comparações começam com (\d+)\.$/, (m, a, b) => `${a} session(s) so far; comparisons start at ${b}.`],
    [/^Queda de (-?[\d.]+)%, pior que 1,5 × a do backtest \((-?[\d.]+)%\)\.$/, (m, a, b) => `Drawdown of ${a}%, worse than 1.5 × the backtest's (${b}%).`],
    [/^Retorno médio bem abaixo do esperado \(t = (-?[\d.]+)\)\.$/, (m, t) => `Average return well below expectations (t = ${t}).`],
    [/^Retorno médio abaixo do esperado \(t = (-?[\d.]+)\), ainda dentro do acaso\.$/, (m, t) => `Average return below expectations (t = ${t}), still within chance.`],
    [/^O teste do retorno médio começa com (\d+) pregões\.$/, (m, n) => `The average-return test starts at ${n} sessions.`],
  ];
  function trS(x) {
    if (!EN() || typeof x !== "string") return x;
    if (TXT_EN[x]) return TXT_EN[x];
    for (const [re, f] of TXT_RE) { const m = x.match(re); if (m) return f(...m); }
    // nome de indicador em português -> inglês pelo catálogo
    if (CAT && CAT_EN) { const i = CAT.indicadores.find(z => z.nome === x); if (i && CAT_EN.ind[i.id]) return CAT_EN.ind[i.id].nome; }
    return x;
  }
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
      if (tipo === "cruza_nivel") out.push({ tipo, saida: a, nivel: b, rot: tx(`${rot(a, ind)} cruza o nível`, `${rot(a, ind)} crosses the level`) });
      else if (tipo === "cruza_linhas") out.push({ tipo, saida: a, outra: b, rot: tx(`${rot(a, ind)} cruza ${rot(b, ind)}`, `${rot(a, ind)} crosses ${rot(b, ind)}`) });
      else if (tipo === "preco_cruza_linha") out.push({ tipo, saida: a || ind.saidas[0], rot: tx(`Preço cruza ${rot(a || ind.saidas[0], ind)}`, `Price crosses ${rot(a || ind.saidas[0], ind)}`) });
      else if (tipo === "rompe") out.push({ tipo, saida: a, dirFixa: "acima", rot: tx(`Máxima rompe ${rot(a, ind)}`, `High breaks ${rot(a, ind)}`) });
      else if (tipo === "rompe_baixo") out.push({ tipo: "rompe", saida: a, dirFixa: "abaixo", rot: tx(`Mínima perde ${rot(a, ind)}`, `Low breaks below ${rot(a, ind)}`) });
      else if (tipo === "inclinacao") out.push({ tipo, saida: ind.saidas[0], rot: tx("Inclinação vira", "Slope turns") });
    }
    if (!out.length) out.push({ tipo: "cruza_nivel", saida: ind.saidas[0], nivel: "0", rot: tx(`${rot(ind.saidas[0], ind)} cruza o nível`, `${rot(ind.saidas[0], ind)} crosses the level`) });
    return out;
  }
  const rot = (s, ind) => s === "valor" ? nomeInd(ind).split(" (")[0] : palavra(s);
  const curto = ind => ind ? (ind.id ? nomeInd(ind) : ind.nome).split(" (")[0] : "";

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
      <button class="btn btn-primary btn-block" id="lfGo" type="submit" form="labForm" disabled>${tx("Rodar teste", "Run test")}</button>
      <p class="lab-msg" id="lfMsg" role="status"></p>`;
    const P = CAT.premios || {};
    f.innerHTML = EN() ? formEn(P) : `
      <fieldset class="lab-etapa"><legend><span class="lab-n">1</span> Hipótese econômica</legend>
        <p class="lab-formula">Primeiro a ideia, depois o indicador. Um padrão que aparece no gráfico sem motivo econômico quase sempre é sorte. Escreva a hipótese antes de ver qualquer resultado: ela fica registrada no teste.</p>
        <label class="lab-l"><span class="lab-lt">De onde vem o retorno?</span>
          <select id="lfPremio"><option value="">Escolha a fonte do retorno</option>${Object.keys(P).map(k => `<option value="${k}">${esc(premioTxt(k))}</option>`).join("")}</select></label>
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

  // formulário em inglês: mesma estrutura e os mesmos ids do português
  function formEn(P) {
    return `
      <fieldset class="lab-etapa"><legend><span class="lab-n">1</span> Economic hypothesis</legend>
        <p class="lab-formula">Idea first, indicator second. A pattern that shows up on a chart with no economic reason is almost always luck. Write the hypothesis before you see any result: it is recorded with the test.</p>
        <label class="lab-l"><span class="lab-lt">Where does the return come from?</span>
          <select id="lfPremio"><option value="">Choose the source of return</option>${Object.keys(P).map(k => `<option value="${k}">${esc(premioTxt(k))}</option>`).join("")}</select></label>
        <label class="lab-l"><span class="lab-lt">Mechanism <small>which inefficiency or premium do you want to capture, and why does it exist?</small></span>
          <textarea id="lfMec" maxlength="400" rows="3" placeholder="E.g.: in large caps, sharp drops over a few days usually come from forced selling, not new information; price recovers when the pressure ends."></textarea></label>
        <label class="lab-l"><span class="lab-lt">Who is on the other side? <small>who loses on the trade and why they accept losing</small></span>
          <textarea id="lfContra" maxlength="300" rows="2" placeholder="E.g.: funds that must sell because of redemptions or risk limits, at any price."></textarea></label>
        <label class="lab-l"><span class="lab-lt">What would refute the hypothesis? <small>define it before testing</small></span>
          <textarea id="lfFals" maxlength="300" rows="2" placeholder="E.g.: out-of-sample or holdout Sharpe at or below zero, or a result found in only one isolated combination."></textarea></label>
        <label class="lab-l"><span class="lab-lt">Test name <small>optional</small></span><input id="lfNome" maxlength="80"></label>
      </fieldset>
      <fieldset class="lab-etapa"><legend><span class="lab-n">2</span> Data</legend>
        <p class="lab-formula">Interactive Brokers, daily bars adjusted for splits and dividends, about 10 years. Each asset is checked against a second source; false spikes are corrected and logged, and assets with doubtful data are left out. The last 20% of the dates are held out and used only once, at the end.</p>
        <div class="lab-row">
          <label class="lab-l"><span class="lab-lt">Universe</span><select id="lfUni">
            <optgroup label="No survivorship bias">
              <option value="setores">US sectors (11 SPDR ETFs)</option>
              <option value="multiativos">Multi-asset (8 ETFs: stocks, bonds, gold, emerging markets)</option>
              <option value="etfs">US indexes (SPY, QQQ, IWM)</option></optgroup>
            <optgroup label="With survivorship bias">
              <option value="sp100" selected>S&amp;P 100 stocks (today's list)</option>
              <option value="lista">Choose assets</option></optgroup></select></label>
          <label class="lab-l"><span class="lab-lt">Cost per side <small>in bps</small></span><input id="lfCusto" value="5"></label>
        </div>
        <label class="lab-l" id="lfListaBox" hidden><span class="lab-lt">Assets <small>e.g. AAPL, MSFT, SPY</small></span><input id="lfLista"></label>
        <p class="lab-vies" id="lfVies"></p>
      </fieldset>
      <fieldset class="lab-etapa"><legend><span class="lab-n">3</span> Variable that measures the hypothesis</legend>
        <p class="lab-formula">Choose the indicator that turns the mechanism into a number. Start with a few well-justified variables: each extra one raises the chance of finding a pattern by luck. The classic factors from the literature (12-1 momentum, reversal, volatility, 52-week high, illiquidity) are in the Factors group. Rates, the yield curve, credit, VIX and the dollar are in the Macro group: they are the same for every asset and say when the market pays more, not which assets.</p>
        <label class="lab-l"><span class="lab-lt">Indicator</span><select id="lfInd">${opcoesInd("rsi")}</select></label>
        <p class="lab-formula" id="lfFormula"></p>
        <label class="lab-l" id="lfTransfBox"><span class="lab-lt">Form of the variable <small>z-score and rank make the variable comparable across assets and periods</small></span>
          <select id="lfTransf"><option value="bruto">Indicator value</option><option value="z">Z-score over the asset's own history (252 days)</option><option value="rank">Rank among the universe's assets that day (percentile 0 to 100)</option></select></label>
        <p class="lab-formula" id="lfTransfNota" hidden></p>
        <div class="lab-sub">Prediction <small>declare it before the test; the report says whether the data confirm it</small></div>
        <p class="lab-prev">The higher the variable, the <select id="lfSinal" aria-label="direction of the return"><option value="">choose</option><option value="+">higher</option><option value="-">lower</option></select>
          the return over the next <select id="lfHor" aria-label="horizon in days">${((CAT.variavel && CAT.variavel.horizontes) || [1, 5, 20]).map(h => `<option value="${h}"${h === 5 ? " selected" : ""}>${h}</option>`).join("")}</select> days.</p>
        <label class="lab-l"><span class="lab-lt">Entry rule</span><select id="lfRegra"></select></label>
        <div class="lab-row">
          <label class="lab-l" id="lfDirBox"><span class="lab-lt">Direction</span><select id="lfDir"><option value="acima">crosses upward</option><option value="abaixo">crosses downward</option></select></label>
          <label class="lab-l"><span class="lab-lt">Trade</span><select id="lfLado"><option value="1">Buy</option><option value="-1">Sell</option></select></label>
        </div>
        <label class="lab-l" id="lfNivelBox"><span class="lab-lt">Levels <small>separate with commas</small></span><input id="lfNivel"></label>
        <div class="lab-sub">Parameters <small>up to 4 values each; each value is one more trial</small></div>
        <div id="lfParams" class="lab-row3"></div>
      </fieldset>
      <fieldset class="lab-etapa"><legend><span class="lab-n">4</span> Model: exit and filters</legend>
        <p class="lab-formula">Triple barrier: exits at the target, the stop or the day limit, whichever comes first. Target and stop in multiples of the asset's daily volatility. The day limit should match the hypothesis horizon.</p>
        <div class="lab-row3">
          <label class="lab-l"><span class="lab-lt">Target <small>× vol.</small></span><input id="lfPt" value="1, 2"></label>
          <label class="lab-l"><span class="lab-lt">Stop <small>× vol.</small></span><input id="lfSl" value="1"></label>
          <label class="lab-l"><span class="lab-lt">Max days</span><input id="lfMax" value="10, 20"></label>
        </div>
        <div class="lab-sub">Confluence <small>optional, up to 2 conditions; they do not add trials</small></div>
        <div id="lfFiltros"></div>
        <button type="button" class="btn btn-ghost lab-add" id="lfAddF">Add condition</button>
        <div class="lab-sub">Meta-labeling <small>optional</small></div>
        <label class="lab-check"><input type="checkbox" id="lfMeta"> Discard low-probability signals using a second model trained only on the training period</label>
        <label class="lab-l" id="lfLimBox" hidden><span class="lab-lt">Minimum probability to keep the signal</span><select id="lfLim">${(CAT.robusto ? CAT.robusto.limiares : [0.5, 0.55, 0.6]).map(x => `<option value="${x}">${Math.round(x * 100)}%</option>`).join("")}</select></label>
      </fieldset>`;
  }

  // ------------------------------------------------------------------ filtros de confluência
  const CONDS = [["acima_nivel", "acima do nível", "above the level"], ["abaixo_nivel", "abaixo do nível", "below the level"],
    ["preco_acima", "preço acima da linha", "price above the line"], ["preco_abaixo", "preço abaixo da linha", "price below the line"],
    ["acima_linha", "acima de outra linha", "above another line"], ["abaixo_linha", "abaixo de outra linha", "below another line"],
    ["subindo", "subindo", "rising"], ["caindo", "caindo", "falling"]];
  function opcoesInd(sel) {
    const cats = {};
    CAT.indicadores.forEach(i => (cats[i.categoria] = cats[i.categoria] || []).push(i));
    return Object.entries(cats).map(([c, is]) => `<optgroup label="${esc(catNome(c))}">${is.map(i => `<option value="${i.id}"${i.id === sel ? " selected" : ""}>${esc(nomeInd(i))}</option>`).join("")}</optgroup>`).join("");
  }
  function addFiltro(ini) {
    const box = $("#lfFiltros"), max = (CAT.robusto && CAT.robusto.max_filtros) || 2;
    if (box.children.length >= max) return;
    const d = document.createElement("div"); d.className = "lab-filtro";
    const i0 = ini || (box.children.length ? { ind: "adx", cond: "acima_nivel", nivel: 20 } : { ind: "sma", cond: "preco_acima", base: "mercado", params: { n: 200 } });
    d.innerHTML = `<div class="lab-row">
        <label class="lab-l">${tx("Onde", "Where")} <select data-f="base"><option value="ativo">${tx("No próprio ativo", "On the asset itself")}</option><option value="mercado"${i0.base === "mercado" ? " selected" : ""}>${tx("No mercado (SPY)", "On the market (SPY)")}</option></select></label>
        <label class="lab-l">${tx("Indicador", "Indicator")} <select data-f="ind">${opcoesInd(i0.ind)}</select></label></div>
      <div class="lab-row3"><label class="lab-l">${tx("Linha", "Line")} <select data-f="saida"></select></label>
        <label class="lab-l">${tx("Condição", "Condition")} <select data-f="cond">${CONDS.map(([v, t, te]) => `<option value="${v}"${v === i0.cond ? " selected" : ""}>${tx(t, te)}</option>`).join("")}</select></label>
        <label class="lab-l" data-box="nivel">${tx("Nível", "Level")} <input data-f="nivel" value="${esc(i0.nivel ?? "")}"></label>
        <label class="lab-l" data-box="outra" hidden>${tx("Outra linha", "Other line")} <select data-f="outra"></select></label></div>
      <div class="lab-row3" data-box="params"></div>
      <button type="button" class="lab-x">${tx("Remover condição", "Remove condition")}</button>`;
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
        `<label class="lab-l"><span class="lab-lt">${esc(palavra(k))} <small>${p[1]} ${tx("a", "to")} ${p[2]}</small></span><input data-fp="${esc(k)}" value="${(i0.ind === ind.id && i0.params && i0.params[k] != null) ? i0.params[k] : p[0]}"></label>`).join("");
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
    el.innerHTML = UNIS[u] ? tx(`<b>Sem viés de sobrevivência.</b> ${UNIS[u]}. Nenhum desses ETFs foi encerrado no período.`, `<b>No survivorship bias.</b> ${UNIS[u]}. None of these ETFs closed during the period.`)
      : u === "sp100" ? tx("<b>Com viés de sobrevivência.</b> É a lista de hoje aplicada aos 10 anos: empresas que saíram do índice não estão nos dados, e as que entraram depois de subir estão. O resultado tende a sair melhor do que seria. Use para explorar; para confirmar, repita num universo sem viés.",
        "<b>With survivorship bias.</b> It is today's list applied to all 10 years: companies that left the index are not in the data, and those that joined after rising are. The result tends to look better than it would have been. Use it to explore; to confirm, repeat on a universe without bias.")
      : tx("<b>Atenção à seleção.</b> Ativos escolhidos hoje, com o conhecimento de hoje: a escolha pode carregar viés de sobrevivência.", "<b>Mind the selection.</b> Assets chosen today, with today's knowledge: the choice may carry survivorship bias.");
  }
  function troca() {
    const ind = IND[$("#lfInd").value];
    $("#lfFormula").innerHTML = esc(formulaInd(ind)) + (ind.atraso ? tx(` <b>Confirmado com ${ind.atraso} barra(s) de atraso (sem olhar o futuro).</b>`, ` <b>Confirmed with a ${ind.atraso}-bar lag (no look-ahead).</b>`) : "")
      + (ind.categoria === "Macro" ? tx(" <b>Variável macro (FRED):</b> igual para todos os ativos; cada valor só é usado a partir do dia em que foi publicado. Em nível, essas séries mudam devagar e geram correlações por acaso: teste também a variação (n maior que 0).",
        " <b>Macro variable (FRED):</b> the same for every asset; each value is used only from the day it was published. In levels, these series move slowly and create chance correlations: also test the change (n greater than 0).") : "");
    $("#lfRegra").innerHTML = regrasDe(ind).map((r, i) => `<option value="${i}">${esc(r.rot)}</option>`).join("");
    $("#lfParams").innerHTML = Object.entries(ind.params).map(([k, p]) =>
      `<label class="lab-l lab-param"><span class="lab-lt">${esc(palavra(k))} <small>${p[1]} ${tx("a", "to")} ${p[2]}</small></span><input data-p="${esc(k)}" value="${sugestao(p, (ind.inteiros || []).includes(k))}"></label>`).join("") || `<p class="muted-note">${tx("Sem parâmetros.", "No parameters.")}</p>`;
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
    el.textContent = tt === "z" ? tx("O nível passa a ser em desvios padrão: 1 = um desvio acima da média do último ano do próprio ativo.", "The level is now in standard deviations: 1 = one deviation above the asset's own one-year average.")
      : tt === "rank" ? tx("O nível passa a ser um percentil: 80 = o ativo está entre os 20% com maior valor do universo naquele dia.", "The level is now a percentile: 80 = the asset is among the top 20% of the universe that day.") : "";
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
    $("#lfNome").value = nome ? (nome + tx(" (variação)", " (variation)")).slice(0, 80) : "";
    conta();
    $("#lfMsg").textContent = tx("Pedido carregado do teste anterior. Mude o que quiser e rode de novo.", "Request loaded from the previous test. Change what you want and run it again.");
  }
  function faltaHip(h) {
    const C = CAT.hipotese_campos || { mecanismo: [30], contraparte: [15], falsificacao: [15] }, out = [];
    if (!h.premio) out.push(tx("a fonte do retorno", "the source of return"));
    if (h.mecanismo.length < C.mecanismo[0]) out.push(tx(`o mecanismo (mín. ${C.mecanismo[0]} caracteres)`, `the mechanism (min. ${C.mecanismo[0]} characters)`));
    if (h.contraparte.length < C.contraparte[0]) out.push(tx(`quem está do outro lado (mín. ${C.contraparte[0]})`, `who is on the other side (min. ${C.contraparte[0]})`));
    if (h.falsificacao.length < C.falsificacao[0]) out.push(tx(`o que refutaria a hipótese (mín. ${C.falsificacao[0]})`, `what would refute the hypothesis (min. ${C.falsificacao[0]})`));
    return out;
  }
  const premioCurto = k => premioTxt(k).split(":")[0];
  function combos(p) {
    let n = 1; Object.values(p.espaco).forEach(v => n *= Math.max(v.length, 1));
    [p.pt, p.sl, p.max_barras, p.nivel].forEach(v => { if (v) n *= Math.max(v.length, 1); });
    return n;
  }
  const TRF = { bruto: ["a variável", "the variable"], z: ["o z-score da variável", "the variable's z-score"], rank: ["o rank da variável entre os ativos", "the variable's rank among the assets"] };
  const UNI = { sp100: ["ações do S&P 100 (lista de hoje)", "S&P 100 stocks (today's list)"], etfs: ["ETFs SPY, QQQ e IWM", "SPY, QQQ and IWM ETFs"],
    setores: ["11 ETFs de setores dos EUA", "11 US sector ETFs"], multiativos: ["8 ETFs multiativos", "8 multi-asset ETFs"] };
  function frase(p) {
    const ind = IND[p.ind], r = regrasDe(ind).find(x => x.tipo === p.tipo && (x.saida === p.saida || !p.saida) && (!x.dirFixa || x.dirFixa === p.direcao)) || { rot: p.tipo };
    if (EN()) return fraseEn(p, r);
    const dir = r.dirFixa ? "" : p.direcao === "acima" ? " para cima" : " para baixo";
    const niv = p.tipo === "cruza_nivel" && p.nivel && p.nivel.length ? ` ${junta(p.nivel)}${p.transf === "z" ? " desvio(s)" : p.transf === "rank" ? " (percentil)" : ""}` : "";
    const uni = p.universo === "lista" ? `${(p.tickers || []).length} ativo(s) escolhido(s)` : UNI[p.universo][0];
    const pre = p.transf === "z" ? "(em z-score) " : p.transf === "rank" ? "(em rank entre os ativos) " : "";
    return `<b>${p.lado > 0 ? "Compra" : "Venda"}</b> quando ${pre}${esc(/^[A-ZÁ-Ú][a-zá-ú]/.test(r.rot) ? r.rot.charAt(0).toLowerCase() + r.rot.slice(1) : r.rot)}${esc(niv)}${dir}. ` +
      `Sai no alvo de ${junta(p.pt)}× a volatilidade, no stop de ${junta(p.sl)}× ou em ${junta(p.max_barras)} dias. ` +
      `Em ${esc(uni)}, com custo de ${nf(p.custo_bps ?? 5, 0)} bps por lado.` +
      (p.filtros ? ` Só vale com ${p.filtros.length} condição(ões) de confluência.` : "") +
      (p.meta ? ` Meta-labeling descarta sinais com chance abaixo de ${nf(p.meta.limiar * 100, 0)}%.` : "");
  }
  function fraseEn(p, r) {
    const dir = r.dirFixa ? "" : p.direcao === "acima" ? " upward" : " downward";
    const niv = p.tipo === "cruza_nivel" && p.nivel && p.nivel.length ? ` ${junta(p.nivel)}${p.transf === "z" ? " deviation(s)" : p.transf === "rank" ? " (percentile)" : ""}` : "";
    const uni = p.universo === "lista" ? `${(p.tickers || []).length} chosen asset(s)` : UNI[p.universo][1];
    const pre = p.transf === "z" ? "(as a z-score) " : p.transf === "rank" ? "(as a rank among the assets) " : "";
    return `<b>${p.lado > 0 ? "Buy" : "Sell"}</b> when ${pre}${esc(/^[A-Z][a-z]/.test(r.rot) ? r.rot.charAt(0).toLowerCase() + r.rot.slice(1) : r.rot)}${esc(niv)}${dir}. ` +
      `Exits at a target of ${junta(p.pt)}× volatility, a stop of ${junta(p.sl)}× or after ${junta(p.max_barras)} days. ` +
      `On ${esc(uni)}, with a cost of ${nf(p.custo_bps ?? 5, 0)} bps per side.` +
      (p.filtros ? ` Valid only with ${p.filtros.length} confluence condition(s).` : "") +
      (p.meta ? ` Meta-labeling discards signals with probability below ${nf(p.meta.limiar * 100, 0)}%.` : "");
  }
  function conta() {
    if (!$("#lfInd")) return;
    const p = pedido(), n = combos(p), max = CAT.limites.configs, R = CAT.veredito || {}, falta = faltaHip(p.hipotese);
    const faltaPrev = !p.variavel.sinal;
    $("#labResumoCorpo").innerHTML = EN() ? `<h3 class="lab-h3">Request summary</h3>
      <div class="lab-sub">Hypothesis</div>
      ${falta.length ? `<p class="lab-falta">Still missing: ${falta.join(", ")}. Without an economic hypothesis the test does not run.</p>`
        : `<p class="lab-frase"><b>${esc(premioCurto(p.hipotese.premio))}.</b> ${esc(p.hipotese.mecanismo)}</p>`}
      <div class="lab-sub">Prediction</div>
      ${faltaPrev ? `<p class="lab-falta">Declare the prediction (step 3): the higher the variable, the higher or lower the return.</p>`
        : `<p class="lab-frase">The higher ${esc((TRF[p.transf] || TRF.bruto)[1])}, the <b>${p.variavel.sinal === "+" ? "higher" : "lower"}</b> the return over the next ${p.variavel.horizonte} days.</p>`}
      <div class="lab-sub">Model</div>
      <p class="lab-frase">${frase(p)}</p>
      <div class="lab-tent ${n > max ? "neg" : ""}"><b>${n}</b> ${n === 1 ? "combination" : "combinations"}${n > max ? ` (max ${max})` : ""}</div>
      <p class="lab-formula">Each combination counts as one trial. The more trials, the higher the Sharpe that shows up by luck, and the harder it is to pass.</p>
      <div class="lab-sub">To pass</div>
      <ul class="lab-regras">
        <li>Deflated Sharpe of at least ${nf(R.dsr_min ?? 0.95, 2)}</li>
        <li>PBO of at most ${nf((R.pbo_max ?? 0.3) * 100, 0)}%</li>
        <li>At least ${R.trades_min ?? 30} trades</li>
        <li>Positive Sharpe in ${nf((R.caminhos_pos_min ?? 0.75) * 100, 0)}% of the out-of-sample paths</li>
        <li>Sharpe above zero on the final holdout</li>
      </ul>
` : `<h3 class="lab-h3">Resumo do pedido</h3>
      <div class="lab-sub">Hipótese</div>
      ${falta.length ? `<p class="lab-falta">Falta descrever ${falta.join(", ")}. Sem hipótese econômica o teste não roda.</p>`
        : `<p class="lab-frase"><b>${esc(premioCurto(p.hipotese.premio))}.</b> ${esc(p.hipotese.mecanismo)}</p>`}
      <div class="lab-sub">Previsão</div>
      ${faltaPrev ? `<p class="lab-falta">Falta declarar a previsão (etapa 3): quanto maior a variável, maior ou menor o retorno.</p>`
        : `<p class="lab-frase">Quanto maior ${esc((TRF[p.transf] || TRF.bruto)[0])}, <b>${p.variavel.sinal === "+" ? "maior" : "menor"}</b> o retorno nos próximos ${p.variavel.horizonte} dias.</p>`}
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
    if (PV) { $("#lfMsg").textContent = tx("Pré-visualização: pedido montado, não enviado.", "Preview: request built, not sent."); return; }
    $("#lfGo").disabled = true; $("#lfMsg").textContent = tx("Enviando…", "Sending…");
    const { error } = await S.sb().from("lab_jobs").insert({ pedido: p, nome: $("#lfNome").value.trim().slice(0, 80) || null });
    $("#lfGo").disabled = false;
    if (error) { $("#lfMsg").textContent = error.message.includes("Limite") || error.message.includes("fila") ? error.message : tx("Não foi possível enviar. Confira se você está logado com o plano ativo.", "Could not send. Check that you are signed in with an active plan."); return; }
    $("#lfMsg").textContent = "";
    await carregaJobs(); vai("testes");
  }

  // ------------------------------------------------------------------ meus testes
  const ST_ = { fila: ["Na fila", "Queued"], rodando: ["Rodando", "Running"], pronto: ["Pronto", "Done"], erro: ["Erro", "Error"] };
  const ST = new Proxy({}, { get: (_, k) => ST_[k] && tx(...ST_[k]) });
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
    return v && v.aprovado ? `<span class="lab-tag ok">${tx("Aprovado", "Passed")}</span>` : `<span class="lab-tag no">${tx("Reprovado", "Failed")}</span>`;
  };
  const cel = (v, d = 2, suf = "", bom) => v == null ? `<td>—</td>` : `<td class="${bom == null ? "" : bom ? "pos" : "neg"}">${nf(v, d)}${suf}</td>`;
  function listaJobs() {
    const box = $("#labJobs");
    if (!JOBS) { box.innerHTML = `<p class="muted-note">${tx("Carregando…", "Loading…")}</p>`; return; }
    if (!JOBS.length) {
      box.innerHTML = `<div class="lab-vazio"><h3 class="lab-h3">${tx("Nenhum teste ainda", "No tests yet")}</h3><p>${tx("Monte um modelo em cinco etapas. O teste leva de 1 a 5 minutos e diz se o resultado sobrevive fora da amostra.", "Build a model in five steps. The test takes 1 to 5 minutes and tells you whether the result survives out of sample.")}</p>
        <a class="btn btn-primary" href="#novo">${tx("Montar o primeiro teste", "Build your first test")}</a></div>`;
      return;
    }
    const R = CAT.veredito || {};
    box.innerHTML = `<div class="lab-tab-wrap"><table class="lab-tab lab-lista">
      <thead><tr>${(EN() ? ["Test", "Status", "Out-of-sample Sharpe", "Holdout Sharpe", "Deflated Sharpe", "PBO", "Trades", "Combinations", "Date"]
        : ["Teste", "Situação", "Sharpe fora da amostra", "Sharpe na reserva", "Sharpe deflacionado", "PBO", "Operações", "Combinações", "Data"]).map(x => `<th scope="col">${x}</th>`).join("")}</tr></thead>
      <tbody>${JOBS.map(j => {
        const r = j.status === "pronto" ? j.resultado : null, ind = IND[j.pedido.ind];
        const nome = j.nome || curto(ind) || j.pedido.ind;
        const n = r ? null : combos({ espaco: j.pedido.espaco || {}, pt: j.pedido.pt, sl: j.pedido.sl, max_barras: j.pedido.max_barras, nivel: j.pedido.nivel });
        return `<tr><th scope="row"><a href="#teste=${encodeURIComponent(j.id)}" class="lab-link">${esc(nome)}</a>
            <small>${j.pedido.hipotese && j.pedido.hipotese.premio ? esc(premioCurto(j.pedido.hipotese.premio)) + " · " : ""}${esc(curto(ind))}${j.pedido.filtros ? tx(" · confluência", " · confluence") : ""}${j.pedido.meta ? " · meta" : ""}</small></th>
          <td>${tagJob(j)}</td>
          ${r ? cel(r.oos.sharpe_medio, 2, "", r.oos.sharpe_medio > 0) : "<td>—</td>"}
          ${r ? cel(r.reserva && r.reserva.sharpe, 2, "", r.reserva ? r.reserva.sharpe > 0 : null) : "<td>—</td>"}
          ${r ? cel(r.dsr, 2, "", r.dsr >= (R.dsr_min ?? 0.95)) : "<td>—</td>"}
          ${r ? cel(r.pbo == null ? null : r.pbo * 100, 0, "%", r.pbo == null ? null : r.pbo <= (R.pbo_max ?? 0.3)) : "<td>—</td>"}
          ${r ? cel(r.trades.n, 0) : "<td>—</td>"}
          <td>${r ? r.n_configs : n}</td>
          <td>${new Date(j.created_at).toLocaleString(LOC(), { dateStyle: "short", timeStyle: "short" })}</td></tr>`;
      }).join("")}</tbody></table></div>
      <p class="muted-note">${tx("Verde: passa na regra de aprovação. Sharpe na reserva: o trecho final de dados que nenhuma escolha usou.", "Green: meets the pass rule. Holdout Sharpe: the final stretch of data that no choice used.")}</p>`;
  }

  // ------------------------------------------------------------------ resultado de um teste
  const SUBS_ = [["resumo", "Resumo", "Summary"], ["dados", "Dados", "Data"], ["variavel", "Variável", "Variable"], ["validacao", "Validação", "Validation"],
    ["contexto", "Contexto", "Context"], ["meta", "Meta-labeling", "Meta-labeling"], ["detalhes", "Detalhes", "Details"]];
  function abre(id) {
    const h = $("#labResult");
    if (!JOBS) { h.innerHTML = `<p class="muted-note">${tx("Carregando…", "Loading…")}</p>`; return; }
    const j = JOBS.find(x => x.id === id);
    const volta = `<a href="#testes" class="lab-volta">← ${tx("Meus testes", "My tests")}</a>`;
    if (!j) { h.innerHTML = `${volta}<p>${tx("Teste não encontrado.", "Test not found.")}</p>`; return; }
    const ind = IND[j.pedido.ind] || { nome: j.pedido.ind }, nome = esc(j.nome || curto(ind));
    if (j.status !== "pronto") {
      h.innerHTML = `${volta}<div class="lab-res-head"><div><h2 class="lab-h2">${nome}</h2><p class="lab-frase">${frase(j.pedido)}</p></div>${tagJob(j)}</div>
        <div class="chart-card lab-res">${j.status === "erro" ? `<p>${esc(j.erro)}</p>` : `<p>${ST[j.status]}. ${tx("O resultado aparece aqui sozinho, em 1 a 5 minutos.", "The result shows up here on its own, in 1 to 5 minutes.")}</p>`}
        <button class="btn btn-ghost" id="lfBase">${tx("Usar como base para um novo teste", "Use as a base for a new test")}</button></div>`;
      $("#lfBase").onclick = () => { preenche(j.pedido, j.nome); vai("novo"); };
      return;
    }
    const r = j.resultado, v = r.veredito;
    const subs = SUBS_.map(([k, pt, en]) => [k, tx(pt, en)]).filter(([k]) => (k !== "meta" || r.meta) && (k !== "dados" || r.dados_relatorio) && (k !== "variavel" || r.variavel));
    if (!subs.some(([k]) => k === SUB)) SUB = "resumo";
    h.innerHTML = `${volta}
      <div class="lab-res-head"><div><h2 class="lab-h2">${nome}</h2>
        <p class="lab-frase">${frase(j.pedido)}</p>
</div>
        <div class="lab-res-acoes"><div class="lab-verdict ${v.aprovado ? "ok" : "no"}">${v.aprovado ? tx("Aprovado", "Passed") : tx("Reprovado", "Failed")}</div>
          <button class="btn btn-ghost" id="lfBase">${tx("Usar como base", "Use as a base")}</button></div></div>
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
    if (!h) return `<div class="lab-hip"><p class="muted-note">${tx("Teste feito antes da hipótese econômica obrigatória. Use como base e escreva a hipótese para testar de novo.", "Test run before the economic hypothesis became mandatory. Use it as a base and write the hypothesis to test again.")}</p></div>`;
    if (typeof h === "string") return `<div class="lab-hip"><p><b>${tx("Hipótese:", "Hypothesis:")}</b> ${esc(h)}</p></div>`;
    const NOME = EN() ? { dsr: "deflated Sharpe", pbo: "PBO", trades: "number of trades", caminhos: "positive paths", reserva: "final holdout" }
      : { dsr: "Sharpe deflacionado", pbo: "PBO", trades: "número de operações", caminhos: "caminhos positivos", reserva: "reserva final" };
    const falhou = Object.entries(v.checks).filter(([, ok]) => !ok).map(([k]) => NOME[k] || k);
    const concl = v.aprovado
      ? tx("Os dados não rejeitaram a hipótese nesta forma. Isso não prova que ela é verdadeira: o próximo passo é o paper trading.", "The data did not reject the hypothesis in this form. That does not prove it true: the next step is paper trading.")
      : tx(`Os dados não sustentam a hipótese nesta forma. Falhou em: ${falhou.join(", ")}. Compare com o seu critério de refutação antes de mudar parâmetros: ajustar até passar é exatamente o que o Sharpe deflacionado pune.`,
        `The data do not support the hypothesis in this form. Failed on: ${falhou.join(", ")}. Compare with your refutation criterion before changing parameters: tweaking until it passes is exactly what the deflated Sharpe penalizes.`);
    return `<div class="lab-hip ${v.aprovado ? "ok" : "no"}">
      <div class="lab-hip-g">
        <div><span>${tx("Fonte do retorno", "Source of return")}</span><p>${esc(EN() ? premioCurto(h.premio) || h.premio_nome : h.premio_nome || premioCurto(h.premio))}</p></div>
        <div><span>${tx("Mecanismo", "Mechanism")}</span><p>${esc(h.mecanismo)}</p></div>
        <div><span>${tx("Do outro lado", "On the other side")}</span><p>${esc(h.contraparte)}</p></div>
        <div><span>${tx("Critério de refutação", "Refutation criterion")}</span><p>${esc(h.falsificacao)}</p></div>
      </div>
      <p class="lab-hip-c"><b>${tx("Conclusão sobre a hipótese.", "Conclusion on the hypothesis.")}</b> ${concl}</p></div>`;
  }
  function resumoHtml(r, j) {
    const o = r.oos, v = r.veredito;
    const chk = EN() ? { dsr: `Deflated Sharpe ${nf(r.dsr, 2)} (min. ${nf(v.regras.dsr_min, 2)})`, pbo: `PBO ${r.pbo == null ? "—" : nf(r.pbo * 100, 0) + "%"} (max. ${nf(v.regras.pbo_max * 100, 0)}%)`,
      trades: `${r.trades.n} trades (min. ${v.regras.trades_min})`, caminhos: `Positive Sharpe in ${o.sharpe_caminhos.filter(s => s > 0).length} of ${r.n_caminhos} paths`,
      reserva: `Sharpe ${r.reserva ? nf(r.reserva.sharpe) : "—"} on the final holdout (min. > ${nf(v.regras.reserva_sharpe_min ?? 0, 0)})` }
      : { dsr: `Sharpe deflacionado ${nf(r.dsr, 2)} (mín. ${nf(v.regras.dsr_min, 2)})`, pbo: `PBO ${r.pbo == null ? "—" : nf(r.pbo * 100, 0) + "%"} (máx. ${nf(v.regras.pbo_max * 100, 0)}%)`,
      trades: `${r.trades.n} operações (mín. ${v.regras.trades_min})`, caminhos: `Sharpe positivo em ${o.sharpe_caminhos.filter(s => s > 0).length} de ${r.n_caminhos} caminhos`,
      reserva: `Sharpe ${r.reserva ? nf(r.reserva.sharpe) : "—"} na reserva final (mín. > ${nf(v.regras.reserva_sharpe_min ?? 0, 0)})` };
    const al = alertasDados(r);
    return `${al.length ? `<div class="lab-alertas"><b>${tx("Alertas de dados", "Data warnings")}</b><ul>${al.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
      <ul class="lab-checks">${Object.entries(v.checks).map(([k, ok]) => `<li class="${ok ? "ok" : "no"}">${ok ? "✓" : "✗"} ${chk[k]}</li>`).join("")}</ul>
      <div class="lab-kpis">
        ${kpi(nf(o.sharpe_medio), tx("Sharpe fora da amostra", "Out-of-sample Sharpe"), tx(`faixa ${nf(o.sharpe_p10)} a ${nf(o.sharpe_p90)} nos caminhos`, `range ${nf(o.sharpe_p10)} to ${nf(o.sharpe_p90)} across paths`))}
        ${kpi(nf(r.sharpe_exigido_pela_grade), tx("Sharpe que a sorte daria", "Sharpe luck would give"), tx(`melhor de ${r.n_configs} tentativas ao acaso`, `best of ${r.n_configs} random trials`))}
        ${kpi(nf(o.cagr_vol10, 1) + "%", tx("Retorno anual", "Annual return"), tx("com a volatilidade ajustada para 10% a.a.", "with volatility scaled to 10% p.a."))}
        ${kpi(nf(o.max_dd_vol10, 1) + "%", tx("Queda máxima", "Max drawdown"), tx("na mesma volatilidade de 10% a.a.", "at the same 10% p.a. volatility"))}
        ${kpi(nf(r.trades.acerto_pct, 1) + "%", tx("Acerto", "Hit rate"), tx(`ganho médio ${nf(r.trades.ret_medio_pct, 2)}% por operação`, `average gain ${nf(r.trades.ret_medio_pct, 2)}% per trade`))}
      </div>
      <h4 class="lab-h4">${tx(`Curva fora da amostra (média dos ${r.n_caminhos} caminhos)`, `Out-of-sample curve (average of ${r.n_caminhos} paths)`)}${(r.curva_reserva || []).length ? tx(" e, em seguida, a reserva final", " followed by the final holdout") : ""}</h4>
      <div class="lab-curve">${curva(r.curva, r.curva_reserva)}</div>
      ${reservaHtml(r)}
      ${paperBotao(j)}`;
  }
  function alertasDados(r) {
    const d = r.dados_relatorio; if (!d) return [];
    const a = [];
    if (d.sobrevivencia.vies) a.push(tx("Universo com viés de sobrevivência: o resultado tende a sair melhor do que seria.", "Universe with survivorship bias: the result tends to look better than it would have been."));
    if (d.estacionariedade && d.estacionariedade.aviso) a.push(`${tx("Estacionariedade", "Stationarity")}: ${trS(d.estacionariedade.aviso)}`);
    if (d.vazamento && !d.vazamento.ok) a.push(trS(d.vazamento.texto));
    return a;
  }
  function dadosHtml(r) {
    const d = r.dados_relatorio, c = d.cobertura, q = d.qualidade, e = d.estacionariedade, v = d.vazamento, sv = d.sobrevivencia;
    const linha = (ok, tit, txt) => `<div class="lab-dado ${ok == null ? "" : ok ? "ok" : "no"}"><h4 class="lab-h4">${ok == null ? "" : ok ? "✓ " : "⚠ "}${tit}</h4>${txt}</div>`;
    const tab = (cab, ls) => `<div class="lab-tab-wrap"><table class="lab-tab"><thead><tr>${cab.map(x => `<th scope="col">${x}</th>`).join("")}</tr></thead><tbody>${ls.join("")}</tbody></table></div>`;
    return `<p class="muted-note lab-h4-1">${tx("Passo 2 do processo: de onde vêm os dados e o que foi feito com eles antes do teste. Base versão", "Step 2 of the process: where the data come from and what was done to them before the test. Dataset version")} <code>${esc(d.versao)}</code>.</p>
      ${linha(true, tx("Fonte e ajustes", "Source and adjustments"), `<p class="lab-leitura">${esc(trS(q.fonte))}. ${tx(`${q.conferidos} ativo(s) conferidos dia a dia contra a segunda fonte`, `${q.conferidos} asset(s) checked day by day against the second source`)} (${esc(q.segunda_fonte)}).</p>`)}
      ${linha(q.correcoes.length ? null : true, "Outliers", q.correcoes.length
        ? `<p class="lab-leitura">${tx(`${q.correcoes.length} pico(s) falso(s) corrigido(s): a IB mostrou um movimento que a segunda fonte não confirma e que voltou no dia seguinte. O arquivo original não foi alterado; a barra corrigida usa os movimentos da segunda fonte.`,
            `${q.correcoes.length} false spike(s) corrected: IB showed a move the second source does not confirm and that reversed the next day. The original file was not changed; the corrected bar uses the second source's moves.`)}</p>` +
          tab(EN() ? ["Asset", "Date", "IB", "IB next day", "Second source"] : ["Ativo", "Data", "IB", "IB no dia seguinte", "Segunda fonte"], q.correcoes.map(x => `<tr><th scope="row">${esc(x.ticker)}</th><td>${esc(x.data)}</td><td>${nf(x.ret_ib_pct, 1)}%</td><td>${nf(x.ret_ib_seguinte_pct, 1)}%</td><td>${nf(x.ret_2a_fonte_pct, 1)}%</td></tr>`))
        : `<p class="lab-leitura">${tx("Nenhum pico falso nestes ativos. Movimentos extremos que aparecem nos dados foram confirmados pela segunda fonte.", "No false spikes in these assets. Extreme moves in the data were confirmed by the second source.")}</p>`)}
      ${linha(c.comecam_depois.length ? null : true, tx("Cobertura", "Coverage"), `<p class="lab-leitura">${tx(`${c.historico_completo} de ${c.ativos} ativos têm o período inteiro.`, `${c.historico_completo} of ${c.ativos} assets cover the whole period.`)}${c.comecam_depois.length ? tx(" Os demais entram só quando passam a existir: ", " The others enter only once they exist: ") + `${c.comecam_depois.map(x => `${esc(x.ticker)} (${esc(x.inicio)})`).join(", ")}.` : ""} ${tx("Dias sem negociação não são preenchidos com preço inventado.", "Days without trading are not filled with made-up prices.")}</p>`)}
      ${linha(!sv.vies, tx("Viés de sobrevivência", "Survivorship bias"), `<p class="lab-leitura">${esc(trS(sv.texto))}</p>`)}
      ${e && e.avaliados ? linha(!e.aviso, tx("Estacionariedade", "Stationarity"), `<p class="lab-leitura">${tx(`Teste ${esc(e.teste)} sobre ${esc(e.serie)}: estacionária em ${e.estacionarios} de ${e.avaliados} ativos (${nf(e.pct, 0)}%, p mediano ${nf(e.p_mediano, 3)}).`, `${esc(trS(e.teste))}, applied to ${esc(trS(e.serie))}: stationary in ${e.estacionarios} of ${e.avaliados} assets (${nf(e.pct, 0)}%, median p ${nf(e.p_mediano, 3)}).`)}${e.aviso ? " " + esc(trS(e.aviso)) : tx(" A regra compara uma série que oscila em torno de uma média estável, então o mesmo limite tem o mesmo significado ao longo dos 10 anos.", " The rule compares a series that oscillates around a stable mean, so the same threshold means the same thing across all 10 years.")}</p>`) : ""}
      ${linha(v.ok, tx("Sem olhar o futuro", "No look-ahead"), `<p class="lab-leitura">${esc(trS(v.texto))}</p>`)}`;
  }
  // passo 3: a variável tem poder preditivo antes de virar regra?
  function variavelHtml(r) {
    const v = r.variavel, e = v.expectativa, b = v.base, hd = e.horizonte;
    const tab = (cab, ls) => `<div class="lab-tab-wrap"><table class="lab-tab"><thead><tr>${cab.map(x => `<th scope="col">${x}</th>`).join("")}</tr></thead><tbody>${ls.join("")}</tbody></table></div>`;
    const sinal = e.sinal === "+" ? 1 : -1, cls = (x, t) => x == null ? "" : Math.sign(x) === sinal && Math.abs(t || 0) >= 2 ? "pos" : Math.sign(x) === -sinal && Math.abs(t || 0) >= 2 ? "neg" : "";
    const CON = { confirma: ["ok", tx("Os dados confirmam a previsão", "The data confirm the prediction")], contradiz: ["no", tx("Os dados contradizem a previsão", "The data contradict the prediction")],
      sem_evidencia: ["", tx("Sem evidência de poder preditivo", "No evidence of predictive power")], insuficiente: ["", tx("Dados insuficientes", "Insufficient data")] }[v.conclusao] || ["", ""];
    const forma = (EN() ? { bruto: "indicator value", z: "z-score over the asset's history", rank: "rank among the assets that day" }
      : { bruto: "valor do indicador", z: "z-score no histórico do ativo", rank: "rank entre os ativos no dia" })[v.variavel.transf] || "";
    const xs = v.ic.some(x => x.xs != null), agg = b === "agg";
    const linhasIc = v.ic.map(x => `<tr${x.h === hd ? ' class="lab-destaque"' : ""}><th scope="row">${x.h} ${x.h === 1 ? tx("dia", "day") : tx("dias", "days")}${x.h === hd ? tx(" (declarado)", " (declared)") : ""}</th>
      ${agg ? `<td class="${cls(x.agg, x.agg_t)}">${nf(x.agg, 3)}</td><td>${nf(x.agg_t, 1)}</td><td>${nf(x.agg_datas, 0)}</td></tr>` : `${xs ? `<td class="${cls(x.xs, x.xs_t)}">${nf(x.xs, 3)}</td><td>${nf(x.xs_t, 1)}</td>` : ""}
      <td class="${cls(x.ts, x.ts_t)}">${nf(x.ts, 3)}</td><td>${nf(x.ts_t, 1)}</td><td>${x.ts_sinal_pct == null ? "—" : nf(x.ts_sinal_pct, 0) + "%"}</td></tr>`}`);
    const q = v.quintis, qm = q.q.reduce((a, x) => a + (x.ret_bps || 0), 0) / q.q.length;   // excesso sobre a média dos 5
    const qx = q.q.map(x => ({ ...x, ex: x.ret_bps == null ? null : x.ret_bps - qm })), qmax = Math.max(...qx.map(x => Math.abs(x.ex || 0)), 0.1);
    const red = v.redundancia || [];
    if (EN()) return variavelEn(r, { v, e, b, hd, tab, cls, CON, forma, xs, agg, linhasIc, q, qm, qx, qmax, red, sinal });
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
  function variavelEn(r, o) {
    const { v, e, b, hd, tab, CON, forma, xs, agg, linhasIc, q, qm, qx, qmax, red, sinal } = o;
    return `<p class="muted-note lab-h4-1">Step 3 of the process: before the rule, does the variable carry information about future returns? ${esc(trS(v.nota))}</p>
      <div class="lab-dado ${CON[0]}"><h4 class="lab-h4">${CON[0] === "ok" ? "✓ " : CON[0] === "no" ? "⚠ " : ""}${CON[1]}</h4>
        <p class="lab-leitura">Prediction recorded before the test: the higher ${esc(trS(v.variavel.indicador))} (${esc(forma)}), the <b>${e.sinal === "+" ? "higher" : "lower"}</b> the return over the next ${hd} days. ${esc(trS(v.texto))}</p>
        <p class="muted-note">Main measure: ${agg ? "correlation over time between the macro variable and the universe's average return (does the variable tell when the market does better?), one date per period, no overlap" : b === "xs" ? "correlation across assets on each date (does the variable pick which assets do better?)" : "correlation over time within each asset (does the variable tell when the asset does better?)"}. ${v.variavel.ativos} assets, ${esc(v.variavel.periodo ? v.variavel.periodo.join(" to ") : "")}.</p></div>
      <h4 class="lab-h4">Correlation with future returns (IC) by horizon</h4>
      <p class="muted-note">IC is the rank correlation between the variable at the close and the return from the next open onward. In stocks, an IC of 0.02 to 0.05 already matters; what counts is consistency (t of 2 or more). Green: in the declared direction and significant; red: significant in the opposite direction.</p>
      ${tab(agg ? ["Horizon", "IC over time", "t", "Dates"] : [...["Horizon"], ...(xs ? ["IC across assets", "t"] : []), "IC over time", "t", "Assets in direction"], linhasIc)}
      <h4 class="lab-h4">Average return by quintile of the variable (${q.h} days)</h4>
      <p class="muted-note">The variable is split into five bands ${esc(trS(q.modo))}. If the prediction is right, the return ${e.sinal === "+" ? "rises" : "falls"} from band 1 to band 5. ${q.passos_no_sentido == null ? "" : `${q.passos_no_sentido} of 4 steps in the declared direction.`}</p>
      <p class="muted-note">Bars: difference of each band from the average of the five (${nf(qm, 1)} bps), to remove the market effect over the period.</p>
      <div class="lab-quintis">${qx.map(x => `<div class="lab-qbar ${x.ex >= 0 ? "pos" : "neg"}"><span style="--w:${Math.abs(x.ex || 0) / qmax * 100}%"></span><b>Q${x.q}</b><em>${x.ex >= 0 ? "+" : ""}${nf(x.ex, 1)} bps <small>(${nf(x.ret_bps, 1)})</small></em></div>`).join("")}</div>
      ${v.anos && v.anos.length ? `<h4 class="lab-h4">Year-by-year stability (${hd} days)</h4>
        <p class="muted-note">In ${nf(v.anos_no_sentido_pct, 0)}% of the years the IC had the declared sign. A real relationship shows up in most years, not in one or two.</p>
        <div class="lab-anos">${v.anos.map(a => `<span class="${Math.sign(a.ic) === sinal ? "pos" : "neg"}"><b>${a.ano}</b>${nf(a.ic, 3)}</span>`).join("")}</div>` : ""}
      ${red.length ? `<h4 class="lab-h4">${agg ? "Overlap with the market state" : "Overlap with classic factors"}</h4>
        <p class="muted-note">${v.redundante ? `<b>The variable looks a lot like ${esc(trS(v.redundante.fator))} (correlation ${nf(v.redundante.rho, 2)}).</b> A result with it is probably that known factor, not a new discovery.` : agg ? "Correlation between the macro variable and the state of the market itself (SPY). Above 0.7 the variable is basically that state under another name." : "Average correlation, within each asset, between the variable and known factors. Above 0.7 the variable is basically the same factor."}</p>
        ${tab(["Factor", "Correlation"], red.map(x => `<tr><th scope="row">${esc(trS(x.fator))}${x.propria ? " <small>(the variable itself, untransformed)</small>" : ""}</th><td>${nf(x.rho, 2)}</td></tr>`))}` : ""}
      ${v.evento ? `<h4 class="lab-h4">After the rule's signal</h4>
        <p class="lab-leitura">Across the rule's ${nf(v.evento.n, 0)} signals (default parameters), the average return over the next ${hd} days was ${nf(v.evento.apos_sinal_bps, 1)} bps, versus ${nf(v.evento.qualquer_dia_bps, 1)} bps on any day: a difference of ${nf(v.evento.diferenca_bps, 1)} bps (t = ${nf(v.evento.t, 1)}), ${esc(trS(v.evento.nota))}.</p>` : ""}`;
  }
  function validacaoHtml(r) {
    const o = r.oos, e = r.estabilidade;
    const cfg = Object.entries(r.config_recomendada).map(([k, x]) => `${esc(palavra(k))} = ${esc(x)}`).join(" · ");
    return `<h4 class="lab-h4 lab-h4-1">${tx("Sharpe em cada caminho fora da amostra", "Sharpe on each out-of-sample path")}</h4>
      <p class="muted-note">${tx(`A validação cruzada combinatória gera ${r.n_caminhos} históricos completos fora da amostra. Um modelo robusto é positivo na maioria deles.`, `Combinatorial cross-validation builds ${r.n_caminhos} complete out-of-sample histories. A robust model is positive in most of them.`)}</p>
      <div class="lab-bars">${o.sharpe_caminhos.map((s, i) => `<div class="lab-bar ${s > 0 ? "pos" : "neg"}" style="--h:${Math.min(100, Math.abs(s) * 50)}%"><span>${nf(s)}</span><small>C${i + 1}</small></div>`).join("")}</div>
      <div class="lab-kpis">
        ${kpi(nf(r.dsr, 2), tx("Sharpe deflacionado", "Deflated Sharpe"), tx("chance de o Sharpe não ser sorte, dado o número de tentativas", "probability the Sharpe is not luck, given the number of trials"))}
        ${kpi(r.pbo == null ? "—" : nf(r.pbo * 100, 0) + "%", "PBO", tx("vezes em que a melhor do treino ficou abaixo da mediana no teste", "how often the best in training fell below the median in testing"))}
        ${kpi(nf(o.psr * 100, 0) + "%", "PSR", tx("chance de o Sharpe real ser maior que zero", "probability the true Sharpe is above zero"))}
        ${kpi(nf(o.exposicao_pct, 0) + "%", tx("Exposição", "Exposure"), tx("dias com alguma posição", "days with a position"))}
      </div>
      <h4 class="lab-h4">${tx("Combinação recomendada", "Recommended combination")}</h4>
      <p class="lab-cfg">${cfg} <span class="muted-note">${tx(`escolhida no treino em ${r.vezes_escolhida} de ${r.divisoes} divisões`, `chosen in training in ${r.vezes_escolhida} of ${r.divisoes} splits`)}</span></p>
      ${e ? `<h4 class="lab-h4">${tx("Estabilidade dos parâmetros", "Parameter stability")}</h4>
      <p class="muted-note">${EN() ? `${nf(e.configs_positivas_pct, 0)}% of the ${r.n_configs} combinations had a positive Sharpe in development (median ${nf(e.sharpe_mediano)}, range ${nf(e.sharpe_p10)} to ${nf(e.sharpe_p90)}). The recommended combination had ${nf(e.sharpe_recomendada)}. ${e.configs_positivas_pct >= 75 ? "The result comes from a range of parameters, not an isolated value." : e.configs_positivas_pct >= 50 ? "Part of the grid works and part does not: the result depends on the parameter choice." : "Few combinations work: the result depends on a specific value, a sign of fitting to the sample."}`
        : `${nf(e.configs_positivas_pct, 0)}% das ${r.n_configs} combinações tiveram Sharpe positivo no desenvolvimento (mediana ${nf(e.sharpe_mediano)}, faixa ${nf(e.sharpe_p10)} a ${nf(e.sharpe_p90)}). A combinação recomendada teve ${nf(e.sharpe_recomendada)}. ${e.configs_positivas_pct >= 75 ? "O resultado vem de uma faixa de parâmetros, não de um valor isolado." : e.configs_positivas_pct >= 50 ? "Parte da grade funciona e parte não: o resultado depende da escolha dos parâmetros." : "Poucas combinações funcionam: o resultado depende de um valor específico, o que é sinal de ajuste à amostra."}`}</p>` : ""}
      <h4 class="lab-h4">${tx("Operações", "Trades")}</h4>
      <div class="lab-kpis">
        ${kpi(nf(r.trades.n, 0), tx("Operações", "Trades"), r.extra && r.extra.trades_por_ano ? tx(`${nf(r.extra.trades_por_ano, 0)} por ano, somando os ativos`, `${nf(r.extra.trades_por_ano, 0)} per year, across all assets`) : "")}
        ${kpi(nf(r.trades.barras_medias, 1), tx("Dias por operação", "Days per trade"), Object.entries(r.trades.saidas).map(([k, x]) => `${saidaNome(k)}: ${x}`).join(" · "))}
        ${r.extra ? kpi(nf(r.extra.sortino), "Sortino", `Calmar ${nf(r.extra.calmar)} · profit factor ${nf(r.extra.profit_factor)}`) : ""}
      </div>`;
  }
  function detalhesHtml(r, j) {
    const p = j.pedido, ind = IND[p.ind] || { nome: p.ind };
    const a_ = tx("a", "to");
    const linhas = [[tx("Indicador", "Indicator"), esc(ind.id ? nomeInd(ind) : ind.nome)], [tx("Parâmetros testados", "Parameters tested"), Object.entries(p.espaco || {}).map(([k, x]) => `${esc(palavra(k))}: ${junta(x)}`).join(" · ") || "—"],
      [tx("Níveis", "Levels"), p.nivel ? junta(p.nivel) : "—"], [tx("Alvo / stop / dias", "Target / stop / days"), `${junta(p.pt)} / ${junta(p.sl)} / ${junta(p.max_barras)}`],
      [tx("Confluência", "Confluence"), (r.filtros || []).map(esc).join(tx(" e ", " and ")) || tx("nenhuma", "none")], ["Meta-labeling", r.meta ? tx(`chance mínima ${nf(r.meta.limiar * 100, 0)}%`, `minimum probability ${nf(r.meta.limiar * 100, 0)}%`) : tx("não", "no")],
      [tx("Ativos", "Assets"), `${r.universo.n}: ${esc(r.universo.tickers.join(", "))}`], [tx("Desenvolvimento", "Development"), `${esc(r.periodo[0])} ${a_} ${esc(r.periodo[1])}`],
      [tx("Reserva final", "Final holdout"), r.reserva ? `${esc(r.reserva.periodo[0])} ${a_} ${esc(r.reserva.periodo[1])}` : "—"], [tx("Custos", "Costs"), tx(`${esc(r.modelo.custo_bps)} bps por lado`, `${esc(r.modelo.custo_bps)} bps per side`)],
      [tx("Dados", "Data"), esc(trS(r.dados))], [tx("Versão da base", "Dataset version"), r.dados_versao ? `<code>${esc(r.dados_versao)}</code>` : tx("anterior ao registro de versão", "before version tracking")]];
    return `<div class="lab-tab-wrap"><table class="lab-tab lab-det-tab"><tbody>${linhas.map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join("")}</tbody></table></div>
      <h4 class="lab-h4">${tx("Limitações", "Limitations")}</h4>${(r.limitacoes || []).map(x => `<p class="muted-note">${esc(trS(x))}</p>`).join("")}`;
  }
  function paperBotao(j) {
    const r = j.resultado, v = r.veredito;
    if (!v.aprovado) return `<p class="muted-note lab-paper-cta">${tx("Paper trading: só modelos aprovados em todas as regras podem ser acompanhados.", "Paper trading: only models that pass every rule can be tracked.")}</p>`;
    if (!("reserva" in v.checks)) return `<p class="muted-note lab-paper-cta">${tx("Este teste é anterior à regra da reserva final. Rode de novo para poder acompanhar em paper trading.", "This test predates the final holdout rule. Run it again to track it in paper trading.")}</p>`;
    const ja = PAPER.find(x => x.job_id === j.id);
    return `<div class="lab-paper-cta"><p><b>${tx("Próximo passo: paper trading.", "Next step: paper trading.")}</b> ${tx("O modelo passa a rodar todo dia, sem dinheiro real, com as mesmas regras, e o laboratório compara o resultado com o backtest.", "The model runs every day, with no real money and the same rules, and the lab compares the result with the backtest.")}</p>
      ${ja ? `<a class="btn btn-ghost" href="#paper">${tx("Ver no paper trading", "View in paper trading")}</a>` : `<button type="button" class="btn btn-primary" id="lfPaper">${tx("Acompanhar em paper trading", "Track in paper trading")}</button>`}<p class="lab-msg" id="lfPaperMsg" role="status"></p></div>`;
  }
  async function inscreve(jobId, btn) {
    const msg = $("#lfPaperMsg");
    if (PV) { msg.textContent = tx("Pré-visualização: inscrição não enviada.", "Preview: not submitted."); return; }
    btn.disabled = true; msg.textContent = tx("Incluindo…", "Adding…");
    const { error } = await window.S7.sb().from("lab_paper").insert({ job_id: jobId });
    if (error) { btn.disabled = false; msg.textContent = error.message.includes("Limite") ? error.message : error.code === "23505" ? tx("Este modelo já está no paper trading.", "This model is already in paper trading.") : tx("Não foi possível incluir. Confira se o plano está ativo.", "Could not add it. Check that your plan is active."); return; }
    msg.textContent = tx("Incluído. O modelo começa no próximo pregão; os números aparecem em até 3 minutos.", "Added. The model starts at the next session; the numbers show up within 3 minutes.");
    btn.remove(); carregaPaper();
  }

  // ------------------------------------------------------------------ paper trading
  const NIVEL_ = { ok: ["ok", "Dentro do esperado", "Within expectations"], atencao: ["meio", "Atenção", "Warning"], desligar: ["no", "Desligar sugerido", "Shutdown suggested"], aguardando: ["", "Poucos dados", "Not enough data"] };
  const STP_ = { novo: ["Preparando", "Preparing"], ativo: ["Ativo", "Active"], pausado: ["Pausado", "Paused"], desligado: ["Desligado", "Off"], erro: ["Erro", "Error"] };
  const STP = new Proxy({}, { get: (_, k) => STP_[k] && tx(...STP_[k]) });
  const NIVEL = new Proxy({}, { get: (_, k) => NIVEL_[k] && [NIVEL_[k][0], tx(NIVEL_[k][1], NIVEL_[k][2])] });
  // motivos de saída gravados pelo executor (barreira tripla)
  const SAIDA_EN = { alvo: "target", stop: "stop", tempo: "time", prazo: "time", fim: "end", vertical: "time" };
  const saidaNome = k => (EN() && SAIDA_EN[k]) || k;
  async function carregaPaper() {
    const { data } = PV ? { data: await fetch("data/lab_paper_preview.json").then(r => r.ok ? r.json() : []).catch(() => []) }
      : await window.S7.sb().from("lab_paper").select("id,job_id,status,modelo,inicio,atualizado_ate,estado,erro,created_at").order("created_at", { ascending: false });
    PAPER = data || [];
    contadores();
    const box = $("#labPaper");
    box.innerHTML = PAPER.length ? PAPER.map(paperCard).join("")
      : `<div class="lab-vazio"><h3 class="lab-h3">${tx("Nenhum modelo em paper trading", "No models in paper trading")}</h3><p>${tx("Quando um teste passar nas cinco regras de aprovação, o resultado mostra o botão “Acompanhar em paper trading”.", "When a test passes all five rules, the result shows a “Track in paper trading” button.")}</p>
        <a class="btn btn-ghost" href="#testes">${tx("Ver meus testes", "See my tests")}</a></div>`;
    box.querySelectorAll("[data-acao]").forEach(b => b.onclick = () => acaoPaper(b.dataset.id, b.dataset.acao, b));
    clearTimeout(timerP);
    if (PAPER.some(x => x.status === "novo")) timerP = setTimeout(carregaPaper, 15000);
  }
  function paperCard(x) {
    const m = x.modelo || {}, e = x.estado, esp = m.esperado || {};
    const nome = esc(m.nome || tx("Modelo", "Model"));
    const B = (acao, pt, en) => `<button class="btn btn-ghost" data-id="${x.id}" data-acao="${acao}">${tx(pt, en)}</button>`;
    const botoes = x.status === "ativo" ? B("pausado", "Pausar", "Pause") + B("desligado", "Desligar", "Turn off")
      : x.status === "pausado" ? B("ativo", "Retomar", "Resume") + B("desligado", "Desligar", "Turn off")
      : x.status === "novo" ? "" : B("apagar", "Remover", "Remove");
    const head = `<div class="lab-res-head"><div><h3 class="lab-h3">${nome}</h3>
        <p class="muted-note">${x.inicio ? tx(`Início em ${esc(x.inicio)} · `, `Started ${esc(x.inicio)} · `) : ""}${e ? tx(`atualizado até ${esc(e.ate)}`, `updated through ${esc(e.ate)}`) : ""}${(m.filtros || []).length ? tx(` · com ${m.filtros.length} filtro(s)`, ` · with ${m.filtros.length} filter(s)`) : ""}${m.pedido && m.pedido.meta ? tx(" · com meta-labeling", " · with meta-labeling") : ""}${x.job_id ? ` · <a href="#teste=${encodeURIComponent(x.job_id)}">${tx("ver o teste", "see the test")}</a>` : ""}</p></div>
        <span class="lab-tag ${x.status === "erro" ? "erro" : x.status === "ativo" ? "ok" : ""}">${STP[x.status] || esc(x.status)}</span></div>`;
    if (x.status === "erro") return `<div class="chart-card lab-res lab-paper">${head}<p>${esc(x.erro || "")}</p><div class="lab-paper-acoes">${botoes}</div></div>`;
    if (!e) return `<div class="chart-card lab-res lab-paper">${head}<p class="muted-note">${tx("Preparando o modelo…", "Preparing the model…")}</p></div>`;
    const a = e.alerta || {}, [cls, rt] = NIVEL[a.nivel] || ["", a.nivel];
    const tab = (cab, linhas) => linhas.length ? `<div class="lab-tab-wrap"><table class="lab-tab"><thead><tr>${cab.map((c, i) => `<th${i ? ' scope="col"' : ""}>${c}</th>`).join("")}</tr></thead><tbody>${linhas.join("")}</tbody></table></div>` : "";
    const sinal = v => `<td class="${v > 0 ? "pos" : v < 0 ? "neg" : ""}">${v > 0 ? "+" : ""}${nf(v, 2)}%</td>`;
    return `<div class="chart-card lab-res lab-paper">${head}
      <div class="lab-reserva ${cls}"><p class="lab-leitura"><b>${rt}.</b> ${(a.motivos || []).map(x => esc(trS(x))).join(" ")}</p></div>
      <div class="lab-kpis">
        ${kpi((e.ret_pct > 0 ? "+" : "") + nf(e.ret_pct, 2) + "%", tx("Resultado desde o início", "Return since start"), tx(`${e.dias} pregões`, `${e.dias} sessions`))}
        ${kpi(e.sharpe == null ? "—" : nf(e.sharpe), tx("Sharpe no paper", "Paper Sharpe"), tx(`esperado pelo backtest: ${nf(esp.sharpe)}`, `expected from backtest: ${nf(esp.sharpe)}`))}
        ${kpi(nf(e.max_dd_pct, 1) + "%", tx("Queda máxima", "Max drawdown"), tx(`limite para desligar: ${nf(a.dd_limite, 1)}%`, `shutdown limit: ${nf(a.dd_limite, 1)}%`))}
        ${kpi(nf(e.trades_fechados, 0), tx("Operações encerradas", "Closed trades"), e.acerto_pct == null ? "" : tx(`acerto ${nf(e.acerto_pct, 1)}% (backtest ${nf(esp.acerto_pct, 1)}%)`, `hit rate ${nf(e.acerto_pct, 1)}% (backtest ${nf(esp.acerto_pct, 1)}%)`))}
      </div>
      ${(e.curva || []).length > 1 ? `<div class="lab-curve">${curva(e.curva)}</div>` : ""}
      ${e.pendentes.length ? `<h4 class="lab-h4">${tx("Sinais para o próximo pregão (entrada na abertura)", "Signals for the next session (entry at the open)")}</h4>` + tab(EN() ? ["Asset", "Close", "Approx. target", "Approx. stop", "Probability (meta)"] : ["Ativo", "Fechamento", "Alvo aprox.", "Stop aprox.", "Chance (meta)"],
        e.pendentes.map(p => `<tr><th scope="row">${esc(p.ticker)}</th><td>${nf(p.fechamento)}</td><td>${nf(p.alvo_aprox)}</td><td>${nf(p.stop_aprox)}</td><td>${p.prob == null ? "—" : nf(p.prob * 100, 0) + "%"}</td></tr>`))
        + `<p class="muted-note">${tx("Alvo e stop aproximados pelo fechamento; no paper valem os calculados sobre a abertura.", "Target and stop approximated from the close; in paper trading the ones computed from the open apply.")}</p>` : `<p class="muted-note">${tx("Nenhum sinal novo para o próximo pregão.", "No new signals for the next session.")}</p>`}
      ${e.abertas.length ? `<h4 class="lab-h4">${tx("Posições abertas", "Open positions")}</h4>` + tab(EN() ? ["Asset", "Entry", "Price", "Target", "Stop", "Last", "Return"] : ["Ativo", "Entrada", "Preço", "Alvo", "Stop", "Último", "Resultado"],
        e.abertas.map(p => `<tr><th scope="row">${esc(p.ticker)}</th><td>${esc(p.entrada)}</td><td>${nf(p.px)}</td><td>${nf(p.alvo)}</td><td>${nf(p.stop)}</td><td>${nf(p.ultimo)}</td>${sinal(p.ret_pct)}</tr>`)) : ""}
      ${e.ultimas.length ? `<details class="lab-det"><summary>${tx("Últimas operações encerradas", "Latest closed trades")} (${e.ultimas.length})</summary>` + tab(EN() ? ["Asset", "Entry", "Exit", "Reason", "Return"] : ["Ativo", "Entrada", "Saída", "Motivo", "Resultado"],
        e.ultimas.map(p => `<tr><th scope="row">${esc(p.ticker)}</th><td>${esc(p.entrada)}</td><td>${esc(p.saida)}</td><td>${esc(saidaNome(p.motivo))}</td>${sinal(p.ret_pct)}</tr>`)) + `</details>` : ""}
      ${e.meta ? `<p class="muted-note">${tx(`Meta-labeling: treinado com ${nf(e.meta.treino, 0)} operações encerradas até o início, limite ${nf(e.meta.limiar * 100, 0)}%.`, `Meta-labeling: trained on ${nf(e.meta.treino, 0)} trades closed before the start, threshold ${nf(e.meta.limiar * 100, 0)}%.`)} ${esc(trS(e.meta.aviso || ""))}</p>` : ""}
      <div class="lab-paper-acoes">${botoes}</div></div>`;
  }
  async function acaoPaper(id, acao, btn) {
    if (PV) return;
    if (acao === "desligado" && !confirm(tx("Desligar este modelo? Ele para de ser atualizado. O histórico fica salvo até você remover.", "Turn off this model? It stops updating. The history stays saved until you remove it."))) return;
    if (acao === "apagar" && !confirm(tx("Remover este modelo e o histórico do paper trading? Não dá para desfazer.", "Remove this model and its paper trading history? This cannot be undone."))) return;
    btn.disabled = true;
    const sb = window.S7.sb();
    const { error } = acao === "apagar" ? await sb.from("lab_paper").delete().eq("id", id) : await sb.rpc("lab_paper_status", { p_id: id, p_status: acao });
    if (error) { btn.disabled = false; alert(tx("Não foi possível concluir. Tente de novo.", "Could not complete. Try again.")); return; }
    carregaPaper();
  }

  // ------------------------------------------------------------------ blocos do resultado
  function reservaHtml(r) {
    const x = r.reserva; if (!x) return "";
    const o = r.oos, caiu = x.sharpe < o.sharpe_medio - 0.3, neg = x.sharpe <= 0;
    const leitura = neg ? tx("Na reserva o modelo não ganhou do zero. Pela regra do processo, um modelo assim não vai para o real.", "On the holdout the model did not beat zero. By the process rule, a model like this does not go live.")
      : caiu ? tx("O modelo continuou positivo na reserva, mas bem abaixo do desenvolvimento. Espere algo mais perto deste número.", "The model stayed positive on the holdout, but well below development. Expect something closer to this number.")
      : tx("O resultado na reserva ficou parecido com o do desenvolvimento, um bom sinal de que não é só ajuste à amostra.", "The holdout result was similar to development, a good sign it is not just fitting to the sample.");
    return `<div class="lab-reserva ${neg ? "no" : caiu ? "meio" : "ok"}">
      <h4 class="lab-h4">${tx(`Reserva final: ${esc(x.periodo[0])} a ${esc(x.periodo[1])}, nunca usada em nenhuma escolha`, `Final holdout: ${esc(x.periodo[0])} to ${esc(x.periodo[1])}, never used in any choice`)}</h4>
      <div class="lab-kpis">
        ${kpi(nf(x.sharpe), tx("Sharpe na reserva", "Holdout Sharpe"), tx(`no desenvolvimento: ${nf(o.sharpe_medio)}`, `in development: ${nf(o.sharpe_medio)}`))}
        ${kpi(nf(x.cagr_vol10, 1) + "%", tx("Retorno anual", "Annual return"), tx("mesma alavancagem do desenvolvimento (vol. 10%)", "same leverage as development (10% vol.)"))}
        ${kpi(nf(x.max_dd_vol10, 1) + "%", tx("Queda máxima", "Max drawdown"), tx("na reserva", "on the holdout"))}
        ${kpi(nf(x.trades, 0), tx("Operações", "Trades"), x.acerto_pct != null ? tx(`acerto ${nf(x.acerto_pct, 1)}%`, `hit rate ${nf(x.acerto_pct, 1)}%`) : "")}
        ${x.spy ? kpi(nf(x.spy.sharpe), tx("Sharpe do SPY", "SPY Sharpe"), tx(`comprar e segurar: ${nf(x.spy.cagr, 1)}% a.a.`, `buy and hold: ${nf(x.spy.cagr, 1)}% p.a.`)) : ""}
      </div><p class="lab-leitura">${leitura}</p></div>`;
  }
  function contextoHtml(r) {
    let h = "";
    const b = r.benchmark, g = r.regimes;
    if (b) h += `<h4 class="lab-h4 lab-h4-1">${tx("Comparado a comprar e segurar o SPY (mesmo período de desenvolvimento)", "Compared with buying and holding SPY (same development period)")}</h4>
      <div class="lab-tab-wrap"><table class="lab-tab"><thead><tr><th></th><th scope="col">${tx("Modelo (fora da amostra)", "Model (out of sample)")}</th><th scope="col">SPY</th></tr></thead><tbody>
        <tr><th scope="row">Sharpe</th><td>${nf(r.oos.sharpe_medio)}</td><td>${nf(b.sharpe)}</td></tr>
        <tr><th scope="row">${tx("Retorno anual", "Annual return")}</th><td>${nf(r.oos.cagr, 1)}% <small>(${nf(r.oos.cagr_vol10, 1)}% ${tx("com vol. 10%", "at 10% vol.")})</small></td><td>${nf(b.cagr, 1)}%</td></tr>
        <tr><th scope="row">${tx("Queda máxima", "Max drawdown")}</th><td>${nf(r.oos.max_dd, 1)}% <small>(${nf(r.oos.max_dd_vol10, 1)}%)</small></td><td>${nf(b.max_dd, 1)}%</td></tr>
        <tr><th scope="row">${tx("Correlação diária com o SPY", "Daily correlation with SPY")}</th><td colspan="2">${nf(b.correlacao)}</td></tr>
      </tbody></table></div>`;
    if (g && g.length) h += `<h4 class="lab-h4">${tx("Por regime de mercado (fora da amostra, vol. 10%)", "By market regime (out of sample, 10% vol.)")}</h4>
      <div class="lab-tab-wrap"><table class="lab-tab"><thead><tr><th></th><th scope="col">${tx("Dias", "Days")}</th><th scope="col">Sharpe</th><th scope="col">${tx("Retorno anual", "Annual return")}</th></tr></thead><tbody>
        ${g.map(x => `<tr><th scope="row">${esc(regimeNome(x.regime))}</th><td>${nf(x.dias_pct, 0)}%</td><td class="${x.sharpe > 0 ? "pos" : "neg"}">${nf(x.sharpe)}</td><td>${nf(x.ret_anual_vol10, 1)}%</td></tr>`).join("")}
      </tbody></table></div>`;
    return h || `<p class="muted-note">${tx("Este teste é anterior ao relatório de contexto. Rode de novo para ver a comparação com o SPY e os regimes.", "This test predates the context report. Run it again to see the comparison with SPY and the regimes.")}</p>`;
  }
  function metaHtml(r) {
    const m = r.meta; if (!m) return "";
    if (!m.divisoes_com_meta) return `<p class="muted-note">${esc(trS(m.aviso || ""))}</p>`;
    const s = m.sem_meta, o = r.oos, pos = o.sharpe_caminhos.filter(x => x > 0).length / o.sharpe_caminhos.length * 100;
    const linha = (rt, a, b, d = 2, suf = "") => `<tr><th scope="row">${rt}</th><td>${nf(a, d)}${suf}</td><td>${nf(b, d)}${suf}</td><td class="${b - a > 0 ? "pos" : b - a < 0 ? "neg" : ""}">${b - a > 0 ? "+" : ""}${nf(b - a, d)}${suf}</td></tr>`;
    const auc = m.auc_oos;
    const leitura = auc == null ? "" : auc < 0.52 ? tx("O meta-modelo não conseguiu separar os sinais bons dos ruins fora da amostra (AUC perto de 0,50 é o mesmo que o acaso).", "The meta-model could not separate good signals from bad ones out of sample (an AUC near 0.50 is the same as chance).")
      : auc < 0.56 ? tx("O meta-modelo separou os sinais um pouco melhor que o acaso. Vantagem pequena, que pode sumir com custos maiores.", "The meta-model separated signals a little better than chance. A small edge that may vanish with higher costs.")
      : tx("O meta-modelo separou os sinais bem acima do acaso fora da amostra.", "The meta-model separated signals well above chance out of sample.");
    const imp = Object.entries(m.importancia || {}).map(([k, v]) => `${esc((EN() ? ATRIB_EN[k] : ATRIB[k]) || k)} (${nf(v * 100, 0)}%)`).join(", ");
    return `<h4 class="lab-h4 lab-h4-1">${tx("Com e sem o filtro, nos mesmos caminhos fora da amostra", "With and without the filter, on the same out-of-sample paths")}</h4>
      <div class="lab-tab-wrap"><table class="lab-tab"><thead><tr><th></th><th scope="col">${tx("Sem meta", "Without meta")}</th><th scope="col">${tx("Com meta", "With meta")}</th><th scope="col">${tx("Diferença", "Difference")}</th></tr></thead><tbody>
        ${linha(tx("Sharpe fora da amostra", "Out-of-sample Sharpe"), s.sharpe_medio, o.sharpe_medio)}
        ${linha(tx("Retorno anual (vol. 10%)", "Annual return (10% vol.)"), s.cagr_vol10, o.cagr_vol10, 1, "%")}
        ${linha(tx("Queda máxima (vol. 10%)", "Max drawdown (10% vol.)"), s.max_dd_vol10, o.max_dd_vol10, 1, "%")}
        ${linha(tx("Caminhos com Sharpe positivo", "Paths with positive Sharpe"), s.caminhos_positivos_pct, pos, 0, "%")}
        ${linha(tx("Acerto das operações", "Trade hit rate"), m.acerto_base_pct, m.acerto_mantidos_pct, 1, "%")}
      </tbody></table></div>
      <p class="muted-note">${EN() ? `Out-of-sample AUC: <b>${nf(auc, 3)}</b>. ${leitura} ${nf(m.mantidos_pct, 0)}% of the signals were kept (${nf(m.trades_por_caminho, 0)} trades per path). Each meta-model trained on ${nf(m.treino_medio, 0)} trades on average${m.divisoes_com_meta < m.divisoes ? `; in ${m.divisoes - m.divisoes_com_meta} of ${m.divisoes} splits there were not enough trades and the signal passed unfiltered` : ""}.`
        : `AUC fora da amostra: <b>${nf(auc, 3)}</b>. ${leitura} Ficaram ${nf(m.mantidos_pct, 0)}% dos sinais (${nf(m.trades_por_caminho, 0)} operações por caminho). Cada meta-modelo treinou com ${nf(m.treino_medio, 0)} operações em média${m.divisoes_com_meta < m.divisoes ? `; em ${m.divisoes - m.divisoes_com_meta} de ${m.divisoes} divisões não havia operações suficientes e o sinal passou sem filtro` : ""}.`}</p>
      ${imp ? `<p class="muted-note">${tx("Medidas que o meta-modelo mais usou:", "Measures the meta-model used most:")} ${imp}.</p>` : ""}`;
  }
  const ATRIB = { ret_5: "retorno de 5 dias", ret_20: "retorno de 20 dias", ret_60: "retorno de 60 dias", vol_20: "volatilidade de 20 dias",
    vol_razao: "volatilidade curta ÷ longa", dist_mm50: "distância da média de 50", dist_mm200: "distância da média de 200", ifr_14: "IFR 14",
    adx_14: "ADX 14", pct_b: "%B de Bollinger", vol_rel: "volume relativo", atr_pct: "ATR em % do preço", mkt_ret_20: "retorno do SPY em 20 dias",
    mkt_dist_mm200: "SPY vs média de 200", mkt_vol_20: "volatilidade do SPY" };
  const ATRIB_EN = { ret_5: "5-day return", ret_20: "20-day return", ret_60: "60-day return", vol_20: "20-day volatility",
    vol_razao: "short ÷ long volatility", dist_mm50: "distance from the 50-day average", dist_mm200: "distance from the 200-day average", ifr_14: "RSI 14",
    adx_14: "ADX 14", pct_b: "Bollinger %B", vol_rel: "relative volume", atr_pct: "ATR as % of price", mkt_ret_20: "SPY 20-day return",
    mkt_dist_mm200: "SPY vs 200-day average", mkt_vol_20: "SPY volatility" };
  // regimes do relatório de contexto (gravados em português pelo executor)
  const REGIME_EN = { "Mercado em alta (SPY acima da média de 200)": "Market up (SPY above its 200-day average)",
    "Mercado em baixa (SPY abaixo da média de 200)": "Market down (SPY below its 200-day average)",
    "Volatilidade alta (acima da mediana)": "High volatility (above the median)", "Volatilidade baixa (abaixo da mediana)": "Low volatility (below the median)" };
  const regimeNome = x => (EN() && REGIME_EN[x]) || x;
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
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${tx("Curva de capital fora da amostra", "Out-of-sample equity curve")}${res.length ? tx(" e na reserva final", " and on the final holdout") : ""}">
      <line x1="0" x2="${W}" y1="${y0}" y2="${y0}" class="lab-zero"/>
      ${xr ? `<rect x="${xr}" y="0" width="${(W - xr).toFixed(1)}" height="${H}" class="lab-res-bg"/>` : ""}
      <path d="${path(pts)}" class="lab-line"/>${res.length ? `<path d="${path([pts[pts.length - 1], ...res])}" class="lab-line-res"/>` : ""}</svg>
      <div class="lab-axis"><span>${esc(pts[0][0])}</span>${res.length ? `<span class="lab-axis-res">${tx("reserva a partir de", "holdout from")} ${esc(res[0][0])}</span>` : ""}<span>${esc(all[all.length - 1][0])}</span></div>`;
  }

  // ------------------------------------------------------------------ início
  async function inicia() {
    document.title = tx("Laboratório de modelos — Seven7", "Model lab — Seven7");
    const S = window.S7;
    if (!PV && !S.user()) { $("#labGate").innerHTML = gate(tx("Entre na sua conta para usar o laboratório.", "Sign in to use the lab."), "login.html", tx("Entrar", "Sign in")); return; }
    if (!PV && !S.isMember()) { $("#labGate").innerHTML = gate(tx("O laboratório faz parte do Seven7 Completo.", "The lab is part of Seven7 Complete."), "plans.html", tx("Ver o plano", "See the plan")); return; }
    $("#labGate").innerHTML = ""; $("#labApp").hidden = false;
    $("#labPainelMetodo").appendChild($("#labMetodo"));          // o método vira uma aba para membros
    $("#labMetodoPublico").hidden = true;
    [CAT, CAT_EN] = await Promise.all([fetch("data/lab_catalogo.json", { cache: "no-cache" }).then(r => r.json()),
      fetch("data/lab_catalogo_en.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).catch(() => null)]);
    CAT.indicadores.forEach(i => IND[i.id] = i);
    form();
    window.addEventListener("hashchange", mostra);
    mostra();
    await Promise.all([carregaJobs(), carregaPaper()]);
    mostra();
  }
  const gate = (t, href, cta) => `<div class="chart-card lab-gate"><p>${t}</p><a class="btn btn-primary" href="${href}">${cta}</a>
    <p class="muted-note">${tx("156 indicadores · validação cruzada combinatória purgada · Sharpe deflacionado · dados da Interactive Brokers", "156 indicators · purged combinatorial cross-validation · deflated Sharpe · Interactive Brokers data")}</p></div>`;

  // troca de idioma (app.js dispara "s7:lang"): redesenha o que está na tela; o formulário guarda o pedido em andamento
  let LANG_ATUAL = null, INICIADO = false;
  function trocaIdioma() {
    const l = EN() ? "en" : "pt";
    if (l === LANG_ATUAL) return;
    LANG_ATUAL = l;
    if (!INICIADO) return;
    document.title = tx("Laboratório de modelos — Seven7", "Model lab — Seven7");
    if (!CAT) { if ($("#labApp").hidden) inicia(); return; }
    const p = $("#lfInd") ? pedido() : null, nome = $("#lfNome") ? $("#lfNome").value : "";
    form();
    if (p) { preenche(p); $("#lfNome").value = nome; $("#lfMsg").textContent = ""; }
    if (JOBS) { contadores(); mostra(); }
    carregaPaper();
  }
  document.addEventListener("s7:lang", trocaIdioma);
  const comeca = () => { INICIADO = true; LANG_ATUAL = EN() ? "en" : "pt"; inicia(); };
  if (window.S7 && window.S7.pronto) comeca(); else document.addEventListener("s7:auth", comeca, { once: true });
})();
