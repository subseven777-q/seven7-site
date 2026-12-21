/* Home: abertura com o Terminal em destaque (imagem real do produto + balões com números ao vivo)
   e o check-up da carteira como segunda aba. Só dados públicos (data/*.json). */
(function () {
  "use strict";
  const $ = s => document.querySelector(s);
  const EN = () => ((window.S7App && window.S7App.lang) || "pt") === "en";
  const tx = (pt, en) => (EN() ? en : pt);
  const nf = (v, d = 1) => (v == null || isNaN(v) ? "—" : Number(v).toLocaleString(EN() ? "en-US" : "pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const D = {};

  // ---------------- abas ----------------
  function aba(qual, foco) {
    const t = qual === "checkup" ? "checkup" : "terminal";
    document.querySelectorAll(".hx-seg [data-vit-tab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.vitTab === t)));
    $("#vitTerm").hidden = t !== "terminal"; $("#vitCheck").hidden = t !== "checkup";
    document.querySelector(".hx").classList.toggle("hx-is-check", t === "checkup");
    if (foco && t === "checkup") { const i = $("#qqHost input"); if (i) setTimeout(() => i.focus({ preventScroll: true }), 50); }
  }
  function ligaAbas() {
    document.addEventListener("click", e => {
      const b = e.target.closest("[data-vit-tab]"); if (!b) return;
      e.preventDefault(); aba(b.dataset.vitTab, true);
      if (!b.closest(".hx-seg")) $(".hx").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    const tabs = [...document.querySelectorAll(".hx-seg [role=tab]")];
    tabs.forEach((t, i) => t.addEventListener("keydown", e => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); aba(n.dataset.vitTab);
    }));
    const porHash = () => { if (/^#(quantificar|checkup)/.test(location.hash)) aba("checkup"); };
    window.addEventListener("hashchange", porHash); porHash();
  }

  // ---------------- balões sobre a imagem (números do dia) ----------------
  async function dados() {
    const get = async f => { try { const r = await fetch(`data/${f}?t=${Math.floor(Date.now() / 600000)}`); return r.ok ? await r.json() : null; } catch (e) { return null; } };
    D.met = await get("metrics.json");
  }
  function baloes() {
    const h = $("#hxCalls"); if (!h) return;
    const us = D.met && D.met.books && D.met.books.US, cagr = us && us.headline && us.headline.cagr, ini = us && us.period && us.period.start;
    const b = [
      { c: "STRAT", x: 57, y: 31, t: cagr != null ? tx(`Markov 3 EUA: ${nf(cagr)}% ao ano desde ${String(ini).slice(0, 4)}`, `Markov 3 US: ${nf(cagr)}% a year since ${String(ini).slice(0, 4)}`) : tx("Todas as estratégias Seven7", "Every Seven7 strategy") },
      { c: "RMAP", x: 3, y: 69, t: tx("Baixa, média ou alta volatilidade: o regime de cada ação da B3", "Low, medium or high volatility: the regime of every B3 stock") },
      { c: "M3 US", x: 56, y: 80, t: tx("Curva, Sharpe e retorno de cada ano", "Curve, Sharpe and every year's return") },
    ];
    h.innerHTML = b.map(o => `<span class="hx-chip" style="--x:${o.x}%;--y:${o.y}%"><b>${o.c}</b>${o.t}</span>`).join("");
  }

  async function comeca() {
    if (!$(".hx")) return;
    ligaAbas(); baloes();
    await dados(); baloes();
    document.addEventListener("s7:lang", baloes);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", comeca); else comeca();
})();
