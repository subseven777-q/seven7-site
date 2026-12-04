/* Seven7 — NOME -> CÓDIGO no navegador (04/12/2026).
   Quem digita "Banco do Brasil", "itaú", "bbse3.sa", "bitcoin", "tesouro selic" ou "dólar" quer um ativo; aqui
   descobrimos qual. Dados: data/nomes_ativos.json (gerado por nomes_ativos.py junto com a matriz, todo dia).
   Mesma normalização do Python e do motor: minúsculas, sem acento, & -> e, só letras e números.

   S7Nomes.carrega()           Promise com os dados (uma vez por página)
   S7Nomes.acha(txt)           { s: "BBAS3", n: "Banco do Brasil", via: "nome"|"codigo" } ou null
   S7Nomes.sugere(txt, max)    lista de { s, n } para mostrar enquanto digita (também por pedaço do nome)
   S7Nomes.nome(s)             nome amigável de um código */
(function () {
  "use strict";
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "e").replace(/[^a-z0-9]/g, "");
  let D = null, P = null, POR_S = {};
  function carrega() {
    if (D) return Promise.resolve(D);
    if (!P) P = fetch("data/nomes_ativos.json?d=" + new Date().toISOString().slice(0, 10)).then(r => r.json()).then(d => {
      D = d; POR_S = {};
      (d.itens || []).concat(d.especiais || []).forEach(i => { POR_S[i.s] = i; });
      return D;
    }).catch(() => (D = { itens: [], especiais: [], alias: {} }));
    return P;
  }
  const curto = s => String(s).replace(/\.SA$/, "").replace(/-USD$/, "");
  function nome(s) { const i = POR_S[s] || POR_S[s + "-USD"]; return i ? i.n : ""; }
  function acha(txt) {
    if (!D) return null;
    const k = norm(txt); if (!k) return null;
    const s = D.alias[k] || D.alias[k.replace(/sa$/, "")];          // "bbse3.sa" -> "bbse3sa" -> "bbse3"
    if (!s) return null;
    return { s, cod: curto(s), n: nome(s), via: norm(curto(s)) === k || norm(s) === k ? "codigo" : "nome" };
  }
  function sugere(txt, max) {
    if (!D) return [];
    const k = norm(txt); if (k.length < 2) return [];
    const vistos = new Set(), out = [];
    const add = s => { if (!vistos.has(s) && out.length < (max || 6)) { vistos.add(s); out.push({ s, cod: curto(s), n: nome(s) }); } };
    const ex = D.alias[k]; if (ex) add(ex);
    for (const a in D.alias) if (a.startsWith(k)) add(D.alias[a]);       // começo do nome ou do código
    if (k.length >= 3) for (const a in D.alias) if (a.includes(k)) add(D.alias[a]);   // pedaço ("seguridade")
    return out;
  }
  window.S7Nomes = { carrega, acha, sugere, nome, norm };
})();
