/* Seven7: faixa do Hedge Fund Pessoal na página inicial. Dados públicos: data/hedge_publico.json. */
(function () {
  "use strict";
  const box = document.getElementById("hfHome"); if (!box) return;
  const EN = () => !!(window.S7App && window.S7App.lang === "en"), tx = (pt, en) => (EN() ? en : pt);
  const nf = (v, d = 2) => Number(v).toLocaleString(EN() ? "en-US" : "pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = v => (v > 0 ? "+" : "") + nf(v) + "%";
  let P = null;
  function desenha() {
    const f = P.fundo, raz = v => (v != null ? nf(v) : `<span class="es-falta">${tx(`com 20 pregões (hoje ${f.dias})`, `after 20 sessions (now ${f.dias})`)}</span>`);
    const k = (n, v, c) => `<div><dt>${n}</dt><dd class="${c || ""}">${v}</dd></div>`;
    const d = f.inicio.split("-"), ini = EN() ? `${d[1]}/${d[2]}/${d[0]}` : `${d[2]}/${d[1]}/${d[0]}`;
    box.innerHTML = `<dl class="hf-kpis">${k(tx("Retorno", "Return"), pct(f.total), f.total > 0 ? "es-pos" : "es-neg")}${k(tx("Maior queda", "Maximum drawdown"), pct(f.queda))}${k("Sharpe", raz(f.sharpe))}${k("Sortino", raz(f.sortino))}</dl>
      <p class="hf-nota">${tx("Desde", "Since")} ${ini}. ${f.gestor && f.gestor.n ? tx(`Saídas decididas pelo gestor durante o dia: ${pct(f.gestor.total).replace("%", "")} pontos percentuais do retorno.`, `Exits decided by the manager during the day: ${pct(f.gestor.total).replace("%", "")} percentage points of the return.`) : ""}</p>`;
  }
  async function inicia() { try { if (!P) { const r = await fetch("data/hedge_publico.json", { cache: "no-cache" }); if (!r.ok) return; P = await r.json(); } desenha(); } catch (e) { /* a faixa continua com o texto e o botão */ } }
  document.addEventListener("s7:lang", inicia);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", inicia, { once: true }); else inicia();
})();
