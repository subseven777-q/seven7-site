/* ============ Seven7 — multi-page app (bilingual EN/PT) ============ */
/* Static multi-page site. Shared nav/footer are injected here so they live in
   ONE place. Each page renders only the sections whose containers exist.
   Public data only (metrics.json): no signal levels, no method, no ETF name. */
(function () {
  "use strict";
  // HTTPS sempre: quem chegar por http:// no domínio público vai para https:// (o login nunca trafega aberto)
  if (location.protocol === "http:" && /(^|\.)seven7invest\.com$/.test(location.hostname)) {
    location.replace("https://" + location.host + location.pathname + location.search + location.hash);
  }
  // anti-clickjacking: o site não roda dentro de quadro (iframe) de outro domínio — leva a página inteira para fora
  if (window.top !== window.self) {
    let alheio = true; try { alheio = window.top.location.hostname !== location.hostname; } catch (e) { alheio = true; }
    if (alheio) { document.documentElement.style.display = "none"; try { window.top.location.href = location.href; } catch (e) { /* bloqueado */ } }
  }
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // escapa texto vindo do usuário (nome/e-mail) antes de entrar em innerHTML
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const elh = (tag, c, h) => { const e = document.createElement(tag); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };

  // Supabase (chaves PÚBLICAS — seguras no cliente; a segurança vem das regras RLS)
  const SUPABASE_URL = "https://ehqxuveyprrmjfcqmkhs.supabase.co";
  // Cloudflare Turnstile (anti-robô no login/cadastro). Chave PÚBLICA do site; vazia = desligado.
  // A chave secreta fica só no painel do Supabase (Auth > Bot and Abuse Protection).
  const TURNSTILE_SITEKEY = "0x4AAAAAAGHnxCNEO8-rp817";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVocXh1dmV5cHJybWpmY3Fta2hzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU1ODcwNDgsImV4cCI6MjEwMTE2MzA0OH0.KB2mXvqiFgc7SgKDLQU4uvplC-UGcFgE9SaauCQDAhU";
  let sb = null, USER = null, PROFILE = null, PREVIEW = false;
  const trialEnd = () => (PROFILE && PROFILE.status === "trial" && PROFILE.trial_end) ? new Date(PROFILE.trial_end) : null;
  const isTrial = () => { const e = trialEnd(); return !!e && e > new Date(); };
  const trialExpired = () => { const e = trialEnd(); return !!e && e <= new Date(); };
  const trialDaysLeft = () => { const e = trialEnd(); return e ? Math.max(0, Math.ceil((e - new Date()) / 86400000)) : 0; };
  // Pix (Stripe BR = pagamento avulso por ciclo): o acesso vale até paid_until + 3 dias de tolerância
  const PIX_GRACE_DAYS = 3, PIX_MAX_BRL = 3000;
  const PIX_ENABLED = true;
  const PIX_FN = "bright-action";   // nome da Edge Function no Supabase (código: supabase/functions/create-pix-checkout)
  const pixUntil = () => (PROFILE && PROFILE.billing === "pix" && PROFILE.paid_until) ? new Date(PROFILE.paid_until) : null;
  const pixDaysLeft = () => { const e = pixUntil(); return e ? Math.ceil((e - new Date()) / 86400000) : null; };   // < 0 = vencido
  const pixExpired = () => { const e = pixUntil(); return !!e && e.getTime() + PIX_GRACE_DAYS * 86400000 <= Date.now(); };
  // ---- analytics próprio, sem cookies (tabela site_events no Supabase; ver supabase/analytics_migration.sql) ----
  // sem IP, e-mail ou id de usuário; 'sid' vive só enquanto a aba está aberta. Respeita "Do Not Track". Não roda em localhost.
  const SRC_MAP = [[/instagram/, "instagram"], [/tiktok/, "tiktok"], [/youtube|youtu\.be/, "youtube"], [/(^|\.)t\.co$|twitter|x\.com/, "x"],
    [/facebook|fb\./, "facebook"], [/whatsapp|wa\.me/, "whatsapp"], [/google\./, "google"], [/bing\./, "bing"], [/linkedin|lnkd/, "linkedin"], [/t\.me|telegram/, "telegram"]];
  function trackCtx() {
    let sid = sessionStorage.getItem("s7-sid"), src = sessionStorage.getItem("s7-src");
    if (!sid) {
      sid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);
      const q = new URLSearchParams(location.search);
      let host = ""; try { host = document.referrer ? new URL(document.referrer).hostname : ""; } catch (e) { /* referrer inválido */ }
      if (host === location.hostname) host = "";
      const m = SRC_MAP.find(x => x[0].test(host));
      src = (q.get("utm_source") || (m ? m[1] : host.replace(/^www\./, "")) || "direto").toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 40) || "direto";
      sessionStorage.setItem("s7-sid", sid); sessionStorage.setItem("s7-src", src);
    }
    return { sid, src };
  }
  function track(name, props) {
    try {
      const test = localStorage.getItem("s7-track-test") === "1";       // só p/ testar em localhost
      if ((/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !test) || navigator.webdriver || navigator.doNotTrack === "1") return;
      const c = trackCtx();
      fetch(`${SUPABASE_URL}/rest/v1/site_events`, {
        method: "POST", keepalive: true,
        headers: { apikey: SUPABASE_ANON_KEY, authorization: "Bearer " + SUPABASE_ANON_KEY, "content-type": "application/json", prefer: "return=minimal" },
        body: JSON.stringify({ name, path: location.pathname.replace(/\/index\.html$/, "/").slice(0, 120), src: c.src, sid: c.sid, dev: innerWidth < 768 ? "m" : "d", props: props || null }),
      }).catch(() => {});
    } catch (e) { /* analytics nunca quebra a página */ }
  }
  // ---- app instalável (PWA): service worker + convite para instalar ----
  const STANDALONE = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  let INSTALL_EVT = null;
  function initApp() {
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if ("serviceWorker" in navigator && (!local || localStorage.getItem("s7-sw-test") === "1")) {
      navigator.serviceWorker.register("sw.js").then(reg => reg.update()).catch(() => {});   // sempre busca a versão nova (iPhone demora a atualizar sozinho)
    }
    window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); INSTALL_EVT = e; renderAppCard(); });
    window.addEventListener("appinstalled", () => { track("app_installed"); INSTALL_EVT = null; const h = $("#appHost"); if (h) h.innerHTML = ""; });
    renderAppCard();
  }
  // destaque "Instale o app" na página inicial (#appHost). Três situações:
  //   · o navegador oferece instalação (Chrome/Edge, Android e computador) -> botão Instalar
  //   · iPhone/iPad no Safari -> passo a passo manual (a Apple não permite botão)
  //   · navegador que não instala (ex.: o navegador interno do Instagram) -> manda abrir no Chrome/Safari
  let APP_SEEN = false;
  function renderAppCard() {
    const host = $("#appHost"); if (!host) return;
    if (STANDALONE) { host.innerHTML = ""; return; }           // já está dentro do app
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua);
    const inapp = /Instagram|FBAN|FBAV|TikTok|musical_ly|Line\//.test(ua);
    const modo = INSTALL_EVT ? "botao" : ios && !inapp && !/CriOS|FxiOS|EdgiOS/.test(ua) ? "ios" : "abrir";
    const passo = { botao: t("app.installD"), ios: t("app.iosD"), abrir: t(ios ? "app.openIos" : "app.openAndroid") }[modo];
    host.innerHTML = `<div class="app-card">
      <img src="icons/icon-192.png" alt="" width="56" height="56">
      <div class="app-card-t"><span class="app-card-k">${t("app.new")}</span><b>${t("app.installT")}</b><small>${passo}</small></div>
      ${modo === "botao" ? `<button class="btn btn-primary btn-lg" id="appInstall">${t("app.installBtn")}</button>` : ""}
    </div>`;
    if (!APP_SEEN) { APP_SEEN = true; track("app_prompt", { modo }); }
    const ib = $("#appInstall");
    if (ib) ib.onclick = async () => {
      if (!INSTALL_EVT) return;
      INSTALL_EVT.prompt();
      const r = await INSTALL_EVT.userChoice.catch(() => null);
      track("app_install_click", { ok: !!(r && r.outcome === "accepted") });
      if (r && r.outcome === "accepted") { INSTALL_EVT = null; host.innerHTML = ""; }
    };
  }
  // ---- notificações do app (Web Push). Chave PÚBLICA abaixo; a privada fica só no pipeline (.env) ----
  const VAPID_PUB = "BKv-fs61zarJK_73Ltcs7aLMJi6cwVCpXCC5k_zHZcjKJXmlkcyIPmn1MR8SoFeoR5c75SuGmOpGJBeeb-uaAoI";
  const b64u = x => Uint8Array.from(atob(x.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - x.length % 4) % 4)), c => c.charCodeAt(0));
  async function renderPushCard() {
    const host = $("#pushHost"); if (!host) return;
    if (!USER || PREVIEW && !localStorage.getItem("s7-sw-test")) { host.innerHTML = PREVIEW ? pushHtml("off") : ""; return; }
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      host.innerHTML = ios && !STANDALONE ? pushHtml("ios") : ""; return;                 // navegador sem suporte: não mostra nada
    }
    if (Notification.permission === "denied") { host.innerHTML = pushHtml("denied"); return; }
    let sub = null;
    try { const reg = await navigator.serviceWorker.getRegistration(); sub = reg ? await reg.pushManager.getSubscription() : null; } catch (e) { sub = null; }
    host.innerHTML = pushHtml(sub ? "on" : "off");
    if (sub && sb && USER && USER.id !== "preview" && !window.__pushSync) {   // reconfirma o aparelho no banco (o endereço pode ter mudado)
      window.__pushSync = true; const j = sub.toJSON();
      sb.from("push_subs").upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, ua: navigator.userAgent.slice(0, 200) }, { onConflict: "endpoint" }).then(() => {}, () => {});
    }
    const bt = $("#pushBtn"); if (!bt) return;
    bt.onclick = async () => {
      bt.disabled = true;
      try {
        const reg = await navigator.serviceWorker.ready;
        if (sub) {
          await sb.from("push_subs").delete().eq("endpoint", sub.endpoint);
          await sub.unsubscribe(); track("push_off");
        } else {
          if ((await Notification.requestPermission()) !== "granted") { renderPushCard(); return; }
          const ns = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID_PUB) });
          const j = ns.toJSON();
          const { error } = await sb.from("push_subs").upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, ua: navigator.userAgent.slice(0, 200) }, { onConflict: "endpoint" });
          if (error) { await ns.unsubscribe(); throw error; }
          track("push_on", { app: STANDALONE ? 1 : 0 });
          reg.showNotification(t("push.hello"), { body: t("push.helloB"), icon: "icons/icon-192.png", badge: "icons/favicon-32.png", tag: "seven7" });
        }
        renderPushCard();
      } catch (e) { console.error("push", e); const m = $("#pushMsg"); if (m) m.textContent = t("push.err"); bt.disabled = false; }
    };
  }
  function pushHtml(estado) {
    const txt = { on: t("push.active"), off: t("push.d"), denied: t("push.denied"), ios: t("push.ios") }[estado];
    const btn = estado === "off" ? `<button class="btn btn-primary" id="pushBtn">${t("push.on")}</button>`
      : estado === "on" ? `<button class="btn btn-ghost" id="pushBtn">${t("push.off")}</button>` : "";
    return `<div class="push-card ${estado}"><span class="push-ic">${ic("live")}</span>
      <div class="push-t"><b>${t("push.t")}</b><small>${txt}</small><em id="pushMsg"></em></div>${btn}</div>`;
  }
  // ---- confirmação de e-mail PRÓPRIA (o Supabase Auth não trava mais o login): 7 dias de prazo a partir do cadastro ----
  const VERIF_DIAS = 7;
  const verifPendente = () => !!(USER && PROFILE && USER.id !== "preview" && !PROFILE.email_verified_at && PROFILE.created_at);
  const verifDiasRest = () => verifPendente() ? Math.ceil((new Date(PROFILE.created_at).getTime() + VERIF_DIAS * 864e5 - Date.now()) / 864e5) : null;
  const verifVencida = () => verifPendente() && verifDiasRest() <= 0;
  async function reenviaVerif(btn, msgEl) {
    if (!sb) return;
    if (btn) btn.disabled = true;
    try {
      const { data } = await sb.auth.getSession(), tk = data && data.session && data.session.access_token;
      const r = await fetch(`${SUPABASE_URL}/functions/v1/send-verify`, { method: "POST", headers: { authorization: "Bearer " + tk, apikey: SUPABASE_ANON_KEY, "content-type": "application/json" }, body: "{}" });
      const j = await r.json().catch(() => ({}));
      if (msgEl) msgEl.textContent = t(r.ok ? "ver.sent" : j.error === "wait" ? "ver.wait" : "ver.err");
      if (r.ok) track("verify_send");
    } catch (e) { if (msgEl) msgEl.textContent = t("ver.err"); }
    if (btn) setTimeout(() => { btn.disabled = false; }, 60000);
  }
  function verifGateHtml() {
    return `<section class="section"><div class="div-siglock" style="max-width:640px;margin:0 auto"><p>${interp(t("ver.gate"), { e: esc(USER.email) })}</p>
      <button class="btn btn-primary" id="verGateBtn">${t("ver.resend")}</button> <span class="add-msg" role="status" aria-live="polite" id="verGateMsg"></span></div></section>`;
  }
  const wireVerifGate = () => { const b = $("#verGateBtn"); if (b) b.onclick = () => reenviaVerif(b, $("#verGateMsg")); };
  let PV_SENT = false;
  const isMember = () => !!PROFILE && ((PROFILE.status === "active" && !pixExpired()) || isTrial());
  const isElite = () => isMember();                       // plano único: todo assinante tem acesso completo
  const hasHedge = () => isMember();                      // plano único: o hedge é de todo assinante

  /* Idioma inicial: ?lang=en|pt no link > escolha já salva > navegador. Só entra em inglês quem NÃO tem português no navegador
     e não está em fuso do Brasil ou de Portugal. Buscadores ficam em português (o Googlebot se diz en-US e trocaria o texto indexado);
     os guias (guia-*.html) só existem em português. A detecção não é gravada: o botão EN/PT continua mandando. */
  const LANG_URL = (new URLSearchParams(location.search).get("lang") || "").toLowerCase();
  if (LANG_URL === "en" || LANG_URL === "pt") localStorage.setItem("seven7-lang", LANG_URL);
  const idiomaNavegador = () => {
    try {
      if (/bot|crawl|spider|slurp|lighthouse/i.test(navigator.userAgent) || /\/guia-/.test(location.pathname)) return "pt";
      const ls = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "pt"];
      if (ls.some(l => /^pt/i.test(l))) return "pt";
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      return /^(Brazil\/|America\/(Sao_Paulo|Bahia|Fortaleza|Recife|Maceio|Belem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Araguaina|Santarem|Eirunepe|Noronha)|Europe\/Lisbon|Atlantic\/(Madeira|Azores))/.test(tz) ? "pt" : "en";
    } catch (e) { return "pt"; }
  };
  let LANG = localStorage.getItem("seven7-lang") || idiomaNavegador();
  const locale = () => (LANG === "en" ? "en-US" : "pt-BR");
  const MONTHS = { en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], pt: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"] };
  const nf = (v, d = 1) => new Intl.NumberFormat(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const fmtPct = v => (v == null ? "—" : (v > 0 ? "+" : "") + nf(v, Math.abs(v) >= 100 ? 0 : 1) + "%");
  const fmtNum = v => (v == null ? "—" : new Intl.NumberFormat(locale()).format(v));
  const interp = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => (o[k] != null ? o[k] : ""));
  const t = k => (T[k] && T[k][LANG] != null ? T[k][LANG] : k);

  /* Preencha quando o Stripe estiver pronto: links de checkout hospedado.
     Ex.: STRIPE_LINKS.PRO.monthly = "https://buy.stripe.com/xxxx". Vazio => vai ao registro. */
  // PLANO ÚNICO desde 25/11/2026: "Seven7 Completo" = acesso completo, pelo preço do antigo Pro (links do Pro no Stripe;
  // os de Beginner e Elite foram desativados). No banco o acesso completo continua com o código 'elite'.
  const STRIPE_LINKS = {   // USD (site em EN)
    PRO: { monthly: "https://buy.stripe.com/14A3cxfcD11R0zk3jC8Ra04", annual: "https://buy.stripe.com/fZu8wR0hJeSH2HsdYg8Ra06" },
  };
  const STRIPE_LINKS_BRL = {   // BRL (site em PT)
    PRO: { monthly: "https://buy.stripe.com/dRmdRbggHcKz2Hs07q8Ra0c", annual: "https://buy.stripe.com/4gM4gB3tV39Z2Hsf2k8Ra0b" },
  };
  /* Preços em R$ p/ o site em PT — PREENCHER com os valores dos links BRL (mensal e
     anual cobrado/ano). Enquanto null, PT continua em US$ (evita mostrar $ e cobrar R$). */
  const BRL_PRICES = {
    PRO: { monthly: 150, annual: 1300 },
  };
  const brlOn = () => LANG === "pt" && BRL_PRICES.PRO.monthly != null;
  const stripeLinks = () => (brlOn() ? STRIPE_LINKS_BRL : STRIPE_LINKS);
  /* Link "no-code" do Portal do Cliente Stripe (Settings -> Billing -> Customer portal).
     Formato https://billing.stripe.com/p/login/... — deixe vazio p/ cair no suporte por e-mail. */
  const STRIPE_PORTAL = "https://billing.stripe.com/p/login/6oU3cxaWndOD95Q4nG8Ra00";

  /* Vídeos da área de membros (YouTube "não listado"). Preencha com {id, title}.
     id = o código do vídeo (youtu.be/<id> ou watch?v=<id>). Ex.:
     { id: "dQw4w9WgXcQ", title: { en: "Weekly outlook", pt: "Expectativas da semana" } } */
  const VIDEOS = [];

  /* Sizing por Kelly — full Kelly f* = W - (1-W)/payoff, do track record real 10a
     (payoff = ganho médio / perda média). US: W65.1% payoff .96 -> 28.8%;
     BR: W55.5% payoff .97 -> 9.7%. Ladder 1 / ½ / ¼ / ⅛. Padrão ¼ Kelly
     (posicionamento institucional conservador, coerente com o alvo de 6.5% VaR). */
  /* Sizing por RISCO/trade, normalizado a 6,5% VaR (= risco do S&P 500). Para esta
     estratégia, o livro a 6,5% VaR corresponde a ~0,15% de risco por trade. Sem Kelly. */
  // risco por operação (% do depósito). Liberdade total: o usuário escolhe — o painel "Quanto arriscar"
  // mostra o que cada nível fez em 10 anos (conta à vista e alavancada). 0,15% = padrão.
  const RISK_LEVELS = [0.10, 0.15, 0.20, 0.25, 0.5, 1, 2];
  const RISK_DEFAULT = 0.15;
  const savedRisk = () => { const v = parseFloat(localStorage.getItem("seven7-risk")); return RISK_LEVELS.includes(v) ? v : RISK_DEFAULT; };

  /* ---------------- i18n dictionary ---------------- */
  const T = {
    "brand.tag": { en: "QUANTIFIED INVESTING", pt: "INVESTIMENTOS QUANTIFICADOS" },
    "nav.perf": { en: "Results", pt: "Resultados" },
    "nav.metrics": { en: "Metrics", pt: "Métricas" },
    "nav.signals": { en: "Live", pt: "Ao vivo" },
    "nav.ia": { en: "AI portfolios", pt: "Carteiras de IA" },
    "nav.hedge": { en: "Quant Hedge Fund", pt: "Quant Hedge Fund" },
    "nav.dividends": { en: "Dividends", pt: "Dividendos" },
    "nav.members": { en: "Members", pt: "Membros" },
    "legal.kicker": { en: "LEGAL", pt: "LEGAL" },
    "legal.updated": { en: "Last updated: August 2026", pt: "Última atualização: agosto de 2026" },
    "terms.title": { en: "Terms of Use", pt: "Termos de Uso" },
    "privacy.title": { en: "Privacy Policy", pt: "Política de Privacidade" },
    "disc.title": { en: "Risk Disclosure", pt: "Aviso de Risco" },
    "disc.sub": { en: "Please read before subscribing.", pt: "Leia com atenção antes de assinar." },
    "nav.replay": { en: "Replay", pt: "Replay" },
    "nav.portfolio": { en: "Portfolio", pt: "Portfólio" },
    "nav.plans": { en: "Plans", pt: "Planos" },
    "nav.login": { en: "Log in", pt: "Entrar" },
    "nav.trial": { en: "Free trial", pt: "Teste grátis" },
    "hero.eyebrow": { en: "Quantified investing · US + Brazil stocks", pt: "Investimentos quantificados · Ações EUA + Brasil" },
    "hero.h1": { en: 'Less promise.<br>More <span class="accent">proof.</span>', pt: 'Menos promessa.<br>Mais <span class="accent">prova.</span>' },
    "hero.lede": {
      en: "A mathematical model picks the stocks and sets the <strong>entry, stop and target</strong> of every trade. No opinions, no guesses — and every result is on the record, updated daily.",
      pt: "Um modelo matemático escolhe as ações e define <strong>entrada, stop e alvo</strong> de cada operação. Sem opinião, sem palpite — e cada resultado fica registrado, atualizado todo dia."
    },
    "hero.cta1": { en: "Start 7-day free trial", pt: "Começar teste de 7 dias" },
    "hero.cta2": { en: "See the results →", pt: "Ver os resultados →" },
    "hero.perk1": { en: "7 days free", pt: "7 dias grátis" },
    "hero.perk2": { en: "Cancel anytime", pt: "Cancele quando quiser" },
    "hero.perk3": { en: "US + Brazil", pt: "EUA + Brasil" },
    "nav.desk": { en: "My desk", pt: "Minha mesa" },
    "nav.terminal": { en: "Terminal", pt: "Terminal" },
    "nav.quant": { en: "Check-up", pt: "Fazer o check-up" },
    "auth.created": { en: "Account created! Opening your desk… We sent a confirmation link to your email (you have 7 days).", pt: "Conta criada! Abrindo sua mesa… Enviamos um link de confirmação para o seu e-mail (você tem 7 dias)." },
    "ver.bar": { en: "Confirm your email: <b>{n} day(s) left</b>. Check your inbox (and spam).", pt: "Confirme seu e-mail: <b>faltam {n} dia(s)</b>. Veja sua caixa de entrada (e o spam)." },
    "ver.resend": { en: "Resend link", pt: "Reenviar link" },
    "ver.sent": { en: "Sent ✓ — check your inbox", pt: "Enviado ✓ — veja sua caixa de entrada" },
    "ver.wait": { en: "Wait a minute before resending", pt: "Aguarde um minuto para reenviar" },
    "ver.err": { en: "Couldn't send now — try again later", pt: "Não foi possível enviar agora — tente mais tarde" },
    "ver.gate": { en: "The 7 days to confirm your email are over. Click the link we sent to {e} to keep using your account — or resend it below.", pt: "Os 7 dias para confirmar seu e-mail terminaram. Clique no link que enviamos para {e} para continuar usando sua conta — ou reenvie abaixo." },
    "ver.ok": { en: "Email confirmed ✓ Thank you!", pt: "E-mail confirmado ✓ Obrigado!" },
    "ver.bad": { en: "This confirmation link is not valid. Log in and resend it from the notice at the top of the page.", pt: "Este link de confirmação não é válido. Entre na sua conta e reenvie pelo aviso no topo da página." },
    "ui.skip": { en: "Skip to content", pt: "Pular para o conteúdo" },
    "ui.close": { en: "Close", pt: "Fechar" },
    "acct.mailH": { en: "Weekly e-mail", pt: "E-mail semanal" },
    "acct.mailD": { en: "Once a week: your portfolio score, what changed and what carries the risk.", pt: "Uma vez por semana: a nota da sua carteira, o que mudou e quem carrega o risco." },
    "acct.mailOn": { en: "Receive the weekly summary", pt: "Receber o resumo semanal" },
    "acct.mailSaved": { en: "Saved ✓", pt: "Salvo ✓" },
    "acct.unsubOk": { en: "Done — you will no longer receive the weekly e-mail. You can turn it back on in your account.", pt: "Pronto — você não vai mais receber o e-mail semanal. Dá para religar na sua conta." },
    "acct.unsubErr": { en: "This unsubscribe link is not valid. Log in and turn the weekly e-mail off in your account.", pt: "Este link não é válido. Entre na sua conta e desligue o e-mail semanal por lá." },
    "nav.tools": { en: "Tools", pt: "Ferramentas" },
    "nav.learn": { en: "Learn", pt: "Aprenda" },
    "app.installT": { en: "Install the Seven7 app", pt: "Instale o app Seven7" },
    "app.installD": { en: "Icon on your home screen, opens full screen, no app store needed.", pt: "Ícone na tela inicial, abre em tela cheia, sem precisar de loja." },
    "app.installBtn": { en: "Install", pt: "Instalar" },
    "app.iosD": { en: "On iPhone: tap Share and then “Add to Home Screen”.", pt: "No iPhone: toque em Compartilhar e depois em “Adicionar à Tela de Início”." },
    "app.new": { en: "NEW · FREE", pt: "NOVO · GRÁTIS" },
    "push.t": { en: "Tell me when my score changes", pt: "Avise-me quando minha nota mudar" },
    "push.d": { en: "A notification on this device when your portfolio score goes up or down. At most one a day.", pt: "Uma notificação neste aparelho quando a nota da sua carteira subir ou cair. No máximo uma por dia." },
    "push.on": { en: "Turn on notifications", pt: "Ativar notificações" },
    "push.off": { en: "Turn off", pt: "Desativar" },
    "push.active": { en: "Notifications are on for this device.", pt: "Notificações ativadas neste aparelho." },
    "push.denied": { en: "Notifications are blocked for this site in your browser settings. Allow them there to turn this on.", pt: "As notificações deste site estão bloqueadas nas configurações do navegador. Libere por lá para ativar." },
    "push.ios": { en: "On iPhone, install the app first (Share → Add to Home Screen) and open it from the icon to turn on notifications.", pt: "No iPhone, instale o app primeiro (Compartilhar → Adicionar à Tela de Início) e abra pelo ícone para ativar as notificações." },
    "push.err": { en: "Couldn't turn on. Try again.", pt: "Não foi possível ativar. Tente de novo." },
    "push.hello": { en: "Notifications on", pt: "Notificações ativadas" },
    "push.helloB": { en: "We'll let you know when your portfolio score changes.", pt: "Avisamos quando a nota da sua carteira mudar." },
    "app.openAndroid": { en: "Open seven7invest.com in Chrome on your phone and tap “Install”.", pt: "Abra seven7invest.com no Chrome do seu celular e toque em “Instalar”." },
    "app.openIos": { en: "Open seven7invest.com in Safari, tap Share and then “Add to Home Screen”.", pt: "Abra seven7invest.com no Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”." },
    "nav.strats": { en: "Investment Strategies", pt: "Estratégias de Investimento" },
    "nav.stratM3": { en: "Markov 3 — results", pt: "Markov 3 — resultados" },
    "nav.free": { en: "Create free account", pt: "Criar conta grátis" },
    "term.gateLogin": { en: "The Seven7 Terminal is free: news, macro, quotes and your portfolio quant. Create your account (or log in) to open it.", pt: "O Terminal Seven7 é grátis: notícias, macro, cotações e a quantificação da sua carteira. Crie sua conta (ou entre) para abrir." },
    "mem.stratLock": { en: "This area belongs to the paid strategies (Markov 3, Dividends, Hedge, options and videos). Your portfolio quant, the Terminal and the Tools are free.", pt: "Esta área é das estratégias pagas (Markov 3, Dividendos, Hedge, opções e vídeos). A quantificação da sua carteira, o Terminal e as Ferramentas são grátis." },
    "plan.freeTier": { en: "FREE", pt: "GRATUITO" },
    "plan.freePrice": { en: "forever", pt: "para sempre" },
    "plan.freeCta": { en: "Create free account", pt: "Criar conta grátis" },
    "plan.freeIn": { en: "You're on it ✓", pt: "Você já tem ✓" },
    "plan.allFree": { en: "Everything in Free, plus:", pt: "Tudo do Gratuito, mais:" },
    "desk.termT": { en: "Seven7 Terminal", pt: "Terminal Seven7" },
    "desk.termD": { en: "Markets, news, economic calendar, charts, fundamentals and your signals — in one keyboard-driven screen.", pt: "Mercados, notícias, calendário econômico, gráficos, fundamentos e seus sinais — numa tela só, operada pelo teclado." },
    "desk.termOpen": { en: "Open terminal", pt: "Abrir terminal" },
    "grow.k": { en: "If you had invested", pt: "Se você tivesse investido" },
    "grow.in": { en: "in", pt: "em" },
    "grow.today": { en: "today it would be", pt: "hoje seriam" },
    "grow.strat": { en: "Seven7 · US stocks", pt: "Seven7 · ações EUA" },
    "grow.bench": { en: "S&P 500", pt: "S&P 500" },
    "grow.note": { en: "Historical simulation with costs · past results don't guarantee future ones.", pt: "Simulação histórica com custos · resultado passado não garante futuro." },
    "hs.sharpeH": { en: "return per unit of risk", pt: "retorno por unidade de risco" },
    "hs.cagrH": { en: "average per year", pt: "média por ano" },
    "hs.winH": { en: "of trades closed in profit", pt: "das operações fecharam no lucro" },
    "hs.assetsH": { en: "stocks scanned every day", pt: "ações analisadas todo dia" },
    "how.kicker": { en: "HOW IT WORKS", pt: "COMO FUNCIONA" },
    "how.h2": { en: "Three steps. Zero guesswork.", pt: "Três passos. Zero palpite." },
    "how.s1t": { en: "The model scans the market", pt: "O modelo varre o mercado" },
    "how.s1d": { en: "Every day, {n} US and Brazilian stocks go through the same fixed rules. No opinions.", pt: "Todo dia, {n} ações dos EUA e do Brasil passam pelas mesmas regras fixas. Sem opinião." },
    "how.s2t": { en: "You get the trade, ready", pt: "Você recebe a operação pronta" },
    "how.s2d": { en: "Each signal comes with entry, stop and target — and the right size for your risk.", pt: "Cada sinal vem com entrada, stop e alvo — e o tamanho certo para o seu risco." },
    "how.s3t": { en: "Track it in your portfolio", pt: "Acompanhe no seu portfólio" },
    "how.s3d": { en: "Log your positions and compare your result with the S&P 500 and Ibovespa, live.", pt: "Registre suas posições e compare seu resultado com o S&P 500 e o Ibovespa, ao vivo." },
    "home.explore": { en: "EXPLORE", pt: "EXPLORE" },
    "res.kicker": { en: "RESULTS", pt: "RESULTADOS" },
    "res.sub": { en: "Simulated over 10 years of real daily data, with costs. Pick what you want to see:", pt: "Simulado sobre 10 anos de dados diários reais, com custos. Escolha o que quer ver:" },
    "res.overviewIntro": { en: "How the money grew and how deep the falls were — for each strategy.", pt: "Como o dinheiro cresceu e quão fundas foram as quedas — em cada estratégia." },
    "res.tabOverview": { en: "Overview", pt: "Visão geral" },
    "res.tabOverviewD": { en: "Growth and falls", pt: "Crescimento e quedas" },
    "res.tabMetrics": { en: "Metrics", pt: "Métricas" },
    "res.tabMetricsD": { en: "Risk and return in detail", pt: "Risco e retorno em detalhe" },
    "res.tabReplay": { en: "Month by month", pt: "Mês a mês" },
    "res.tabReplayD": { en: "Every closed month, no filter", pt: "Cada mês fechado, sem filtro" },
    "card.perfT": { en: "Results", pt: "Resultados" },
    "card.metricsT": { en: "Metrics", pt: "Métricas" },
    "card.divT": { en: "Dividends", pt: "Dividendos" },
    "card.replayT": { en: "Month by month", pt: "Mês a mês" },
    "card.div.d": { en: "A long-term dividend-income strategy, normalized to the S&P 500 risk level.", pt: "Uma estratégia de renda com dividendos de longo prazo, normalizada ao risco do S&P 500." },
    "home.exploreH": { en: "Everything, on the record.", pt: "Tudo, registrado." },
    "card.perf.d": { en: "10-year equity curve, win rate and drawdown — with the tail hedge applied.", pt: "Curva de 10 anos, win rate e drawdown — já com o hedge de cauda aplicado." },
    "card.metrics.d": { en: "Sharpe, Sortino, monthly returns and the robustness checks behind the simulated data.", pt: "Sharpe, Sortino, retornos mensais e as verificações de robustez por trás dos dados simulados." },
    "card.signals.d": { en: "What the system sees right now — live signals across US + BR.", pt: "O que o sistema vê agora — sinais ao vivo em US + BR." },
    "card.replay.d": { en: "Closed results month by month — wins and losses, no filter.", pt: "Resultados fechados mês a mês — ganhos e perdas, sem filtro." },
    "card.open": { en: "Open →", pt: "Abrir →" },
    "track.kicker": { en: "TRACK RECORD", pt: "TRACK RECORD" },
    "track.h2": { en: "Numbers that don't have feelings.", pt: "Números que não têm sentimento." },
    "track.sub": { en: "Simulated over 10 years of real daily data, with costs. Three strategies, one portfolio:", pt: "Simulado sobre 10 anos de dados diários reais, com custos. Três estratégias, uma carteira:" },
    "chart.equity.title": { en: "Equity curve — 10 years", pt: "Evolução do capital — 10 anos" },
    "chart.dd.title": { en: "Underwater drawdown", pt: "Drawdown submerso" },
    "metrics.kicker": { en: "METRICS · THE DIFFERENCE", pt: "MÉTRICAS · O DIFERENCIAL" },
    "metrics.h2": { en: "Proof, not promise.", pt: "A prova, não a promessa." },
    "metrics.sub": { en: "Performance over <em>10 years of real data</em>, with costs — everything normalized to <em>6.5% monthly VaR, the same risk as holding the S&P 500</em>, so every number compares like-for-like.", pt: "Desempenho sobre <em>10 anos de dados reais</em>, com custos — tudo normalizado a <em>6,5% de VaR mensal, o mesmo risco de segurar o S&P 500</em>, para todos os números compararem de igual para igual." },
    "heatmap.title": { en: "Monthly returns (%)", pt: "Retornos mensais (%)" },
    "heatmap.sub": { en: "Green = positive month · red = negative. YTD column on the right.", pt: "Verde = mês positivo · vermelho = negativo. Coluna do ano à direita." },
    "heatmap.year": { en: "Year", pt: "Ano" },
    "hedge.kicker": { en: "PROTECTION · TAIL HEDGE · SEVEN7 COMPLETE", pt: "PROTEÇÃO · HEDGE DE CAUDA · SEVEN7 COMPLETO" },
    "hedge.h2": { en: "Insurance that pays for itself.", pt: "Um seguro que se paga." },
    "hedge.sub": { en: "Under market stress, the portfolio automatically raises protection in an <em>uncorrelated asset</em>. Which asset? Included in Seven7 Complete.", pt: "Em estresse de mercado, a carteira eleva a proteção em um <em>ativo descorrelacionado</em>. Qual é o ativo? Incluso no Seven7 Completo." },
    "radar.kicker": { en: "QUANTITATIVE STRATEGY", pt: "ESTRATÉGIA QUANTITATIVA" },
    "radar.h2": { en: "The strategy, live.", pt: "A estratégia, ao vivo." },
    "radar.subA": { en: "Members-only.", pt: "Exclusivo para membros." },
    "radar.gateT": { en: "The live strategy is for members", pt: "A estratégia ao vivo é para membros" },
    "radar.gateS": { en: "Subscribers follow the systematic strategy's live positions, updated every day. First, judge it by the numbers — 10 years of real, auditable performance.", pt: "Assinantes acompanham as posições ao vivo da estratégia sistemática, atualizadas todo dia. Primeiro, julgue pelos números — 10 anos de desempenho real e auditável." },
    "radar.gateCta": { en: "See plans", pt: "Ver planos" },
    "radar.fScan": { en: "stocks scanned every day", pt: "ações analisadas todo dia" },
    "radar.fWin": { en: "of trades closed in profit (10y)", pt: "das operações no lucro (10 anos)" },
    "radar.fUpd": { en: "last update", pt: "última atualização" },
    "radar.b1": { en: "Entry, stop and target for every trade", pt: "Entrada, stop e alvo de cada operação" },
    "radar.b2": { en: "Chart with the levels marked", pt: "Gráfico com os níveis marcados" },
    "radar.b3": { en: "US + Brazil, updated every day", pt: "EUA + Brasil, atualizado todo dia" },
    "radar.mockNote": { en: "Illustrative preview — the numbers behind the blur are not real signals.", pt: "Prévia ilustrativa — os números atrás do desfoque não são sinais reais." },
    "radar.gateAlt": { en: "See the 10-year performance first →", pt: "Ver o desempenho de 10 anos primeiro →" },
    "replay.kicker": { en: "LIVE REPLAY", pt: "LIVE REPLAY" },
    "replay.h2": { en: "Closed results, month by month.", pt: "Resultados concluídos, mês a mês." },
    "replay.sub": { en: "Average performance of the trades closed each month — activity, win rate, and result.", pt: "Desempenho médio das operações fechadas em cada mês — atividade, acerto e resultado." },
    "trust.kicker": { en: "WHY TRUST US", pt: "POR QUE CONFIAR" },
    "trust.h2": { en: "You don't believe. You check.", pt: "Você não acredita. Você confere." },
    "trust.sub": { en: "Quantified investing: every decision comes from a model, every result is on the record.", pt: "Investimentos quantificados: cada decisão vem de um modelo, cada resultado fica registrado." },
    "trust.b1": { en: "10 years of real data, with costs — not a marketing curve.", pt: "10 anos de dados reais, com custos — não é curva de marketing." },
    "trust.b2": { en: "100% fixed rules: no discretion, no guessing, no after-the-fact heroes.", pt: "Regras 100% fixas: zero discricionário, zero palpite, zero herói pós-fato." },
    "trust.b3": { en: "Every trade recorded and marked to market — numbers, not narrative.", pt: "Toda operação registrada e marcada a mercado — números, não narrativa." },
    "trust.b4": { en: "Validated against 10,000 random strategies before going live.", pt: "Validado contra 10 mil estratégias aleatórias antes de ir ao ar." },
    "pricing.kicker": { en: "PLANS", pt: "PLANOS" },
    "pricing.h2": { en: "The platform is free. Strategies, when you want them.", pt: "A plataforma é grátis. As estratégias, quando você quiser." },
    "pricing.sub": { en: "Portfolio quant, Terminal and Tools: free forever. Strategies, hedge and options: paid plans with a 7-day free trial — no card.", pt: "Quantificação, Terminal e Ferramentas: grátis para sempre. Estratégias, hedge e opções: planos pagos com 7 dias grátis — sem cartão." },
    "billing.monthly": { en: "Monthly", pt: "Mensal" },
    "billing.annual": { en: "Annual", pt: "Anual" },
    "billing.save": { en: "save 21%", pt: "economize 28%" },
    "price.cancel": { en: "Cancel anytime", pt: "Cancele quando quiser" },
    "price.billed": { en: "billed", pt: "cobrado" },
    "price.year": { en: "yr", pt: "ano" },
    "price.perMonth": { en: "/ mo", pt: "/ mês" },
    "hs.sharpe": { en: "Sharpe ratio", pt: "Índice Sharpe" },
    "hs.cagr": { en: "Return per year", pt: "Retorno ao ano" },
    "hs.win": { en: "Win rate", pt: "Taxa de acerto" },
    "hs.assets": { en: "Stocks tracked", pt: "Ações monitoradas" },
    "hs.years": { en: "of real data", pt: "de dados reais" },
    "updated": { en: "Data updated through", pt: "Dados atualizados até" },
    "stat.win": { en: "Win rate", pt: "Win rate" },
    "stat.trades": { en: "Trades (10y)", pt: "Trades (10a)" },
    "stat.cumret": { en: "Cumulative return", pt: "Retorno acumulado" },
    "stat.pf": { en: "Profit factor", pt: "Profit factor" },
    "stat.cagr": { en: "CAGR", pt: "CAGR" },
    "stat.sharpe": { en: "Sharpe", pt: "Sharpe" },
    "stat.maxdd": { en: "Max drawdown", pt: "Max drawdown" },
    "stat.vol": { en: "Annual vol", pt: "Vol anual" },
    "legend.stratBench": { en: "index (buy & hold)", pt: "índice (buy & hold)" },
    "legend.stratBenchBR": { en: "BR index (buy & hold)", pt: "índice BR (buy & hold)" },
    "m.totalRet": { en: "Total return", pt: "Retorno total" },
    "m.maxDD": { en: "MaxDD", pt: "MaxDD" },
    "m.bench": { en: "Benchmark", pt: "Benchmark" },
    "dd.worst": { en: "Worst peak-to-trough:", pt: "Pior queda de pico a vale:" },
    "mt.cagr.l": { en: "CAGR (10 years)", pt: "CAGR (10 anos)" },
    "mt.cagr.d": { en: "The average yearly return, already compounded — what your money grew, per year.", pt: "O retorno médio ao ano, já composto — o quanto seu dinheiro rendeu por ano." },
    "mt.sharpe.l": { en: "Annualized Sharpe", pt: "Sharpe anualizado" },
    "mt.sharpe.d": { en: "Return earned for each unit of risk. Above 1 is good, above 2 is excellent.", pt: "Retorno obtido para cada unidade de risco. Acima de 1 é bom, acima de 2 é excelente." },
    "mt.sortino.l": { en: "Sortino", pt: "Sortino" },
    "mt.sortino.d": { en: "Like Sharpe, but only counts the risk of losing — it ignores 'good' upside swings.", pt: "Como o Sharpe, mas só conta o risco de perder — ignora as oscilações 'boas' para cima." },
    "mt.maxdd.l": { en: "Max drawdown", pt: "Max drawdown" },
    "mt.maxdd.d": { en: "The worst fall from a peak to a low — how deep the pain got at its worst.", pt: "A pior queda de um topo até um fundo — o quanto doeu no pior momento." },
    "mt.win.l": { en: "Win rate", pt: "Win rate" },
    "mt.win.d": { en: "Share of trades that ended in profit.", pt: "Fração das operações que terminaram no lucro." },
    "mt.vol.l": { en: "Annual volatility", pt: "Volatilidade anual" },
    "mt.vol.d": { en: "How much returns swing in a year — lower means a smoother ride.", pt: "O quanto os retornos oscilam no ano — menor significa trajetória mais suave." },
    "mt.drag.l": { en: "Vol drag / year", pt: "Vol drag / ano" },
    "mt.drag.d": { en: "Return quietly lost to volatility — choppier returns compound to less. Lower is better.", pt: "Retorno perdido silenciosamente para a volatilidade — retornos mais irregulares compõem menos. Menor é melhor." },
    "mt.beta.l": { en: "Beta (market)", pt: "Beta (mercado)" },
    "mt.beta.d": { en: "Sensitivity of the book to the {bench}. Below 1 = moves less than the market.", pt: "Sensibilidade do livro ao {bench}. Abaixo de 1 = oscila menos que o mercado." },
    "mt.pct.v": { en: "top {x}%", pt: "top {x}%" },
    "mt.pct.l": { en: "vs. 10,000 random", pt: "vs. 10 mil aleatórias" },
    "mt.pct.d": { en: "Beats {y}% of random strategies — evidence it's skill, not luck.", pt: "Supera {y}% de estratégias aleatórias — evidência de skill, não sorte." },
    "mt.adv.l": { en: "Adverse scenario (p95)", pt: "Cenário adverso (p95)" },
    "mt.adv.d": { en: "The loss to expect in a really bad year — the worst 5% of scenarios.", pt: "A perda a esperar num ano bem ruim — os piores 5% dos cenários." },
    "radar.asof": { en: "Close of", pt: "Fechamento de" },
    "radar.on": { en: "System operating.", pt: "Sistema operando." },
    "radar.off": { en: "System in defensive mode (cash) right now.", pt: "Sistema em modo defensivo (caixa) neste momento." },
    "radar.active": { en: "active signals", pt: "sinais ativos" },
    "radar.total": { en: "assets on radar", pt: "ativos no radar" },
    "radar.waiting": { en: "awaiting trigger", pt: "aguardando gatilho" },
    "radar.buy": { en: "▲ BUY", pt: "▲ COMPRA" },
    "radar.hAsset": { en: "Asset", pt: "Ativo" },
    "radar.hDir": { en: "Direction", pt: "Direção" },
    "radar.hEntry": { en: "Entry", pt: "Entrada" },
    "radar.hStop": { en: "Stop", pt: "Stop" },
    "radar.hTarget": { en: "Target", pt: "Alvo" },
    "radar.lockT": { en: "Entry, stop and target levels are for subscribers only.", pt: "Os níveis de entrada, stop e alvo são exclusivos para assinantes." },
    "radar.lockS": { en: "See where to enter, protect and take profit — across {n} assets, updated daily.", pt: "Veja onde entrar, proteger e realizar — em {n} ativos, atualizado todo dia." },
    "radar.lockCta": { en: "Subscribe and see the signals", pt: "Assinar e ver os sinais" },
    "sig.loading": { en: "Loading signals…", pt: "Carregando sinais…" },
    "sig.err": { en: "Couldn't load signals. Please refresh.", pt: "Não foi possível carregar os sinais. Atualize a página." },
    "sig.all": { en: "All", pt: "Todos" },
    "sig.active": { en: "active", pt: "ativos" },
    "sig.monitoring": { en: "monitoring", pt: "em monitoração" },
    "sig.total": { en: "on radar", pt: "no radar" },
    "sig.flat": { en: "in cash", pt: "em caixa" },
    "sig.none": { en: "No assets in this view right now.", pt: "Nenhum ativo nesta visão no momento." },
    "sig.updated": { en: "updated", pt: "atualizado" },
    "sig.state": { en: "State", pt: "Estado" },
    "sig.ticker": { en: "Asset", pt: "Ativo" },
    "sig.price": { en: "Price", pt: "Preço" },
    "sig.entry": { en: "Entry", pt: "Entrada" },
    "sig.stop": { en: "Stop", pt: "Stop" },
    "sig.tp": { en: "Target", pt: "Alvo" },
    "sig.cc": { en: "Covered call", pt: "Covered call" },
    "sig.ccExp": { en: "exp.", pt: "venc." },
    "sig.ccBal": { en: "earnings before expiry", pt: "balanço antes do vencimento" },
    "sig.ccCap": { en: "1 contract (100 shares) from a {c} portfolio at 0.5% risk", pt: "1 contrato (100 ações) a partir de uma carteira de {c} com risco de 0,5%" },
    "sig.ccNo": { en: "no call now", pt: "sem call agora" },
    "sig.trail": { en: "Trail stop", pt: "Stop do trailing" },
    "sig.dEntry": { en: "To entry", pt: "Até entrada" },
    "sig.dStop": { en: "To stop", pt: "Até stop" },
    "sig.dTp": { en: "To target", pt: "Até alvo" },
    "sig.intraUS": { en: "US price · NY time", pt: "Preço EUA · hora NY" },
    "sig.intraBR": { en: "Brazil price · Brasília time", pt: "Preço Brasil · hora de Brasília" },
    "intra.delay": { en: "{n}-min delayed", pt: "atraso de {n} min" },
    "intra.rt": { en: "real-time", pt: "tempo real" },
    "intra.title": { en: "US market now", pt: "Mercado americano agora" },
    "intra.titleBR": { en: "Brazilian market now", pt: "Mercado brasileiro agora" },
    "intra.sub": { en: "Prices of the {n} US stocks in the strategy's universe · {t} New York · {d} · updated every 15 min during the session. No signal or level is shown here.", pt: "Preços das {n} ações americanas do universo da estratégia · {t} Nova York · {d} · atualizado a cada 15 min no pregão. Nenhum sinal ou nível aparece aqui." },
    "intra.subBR": { en: "Prices of the {n} Brazilian stocks in the strategy's universe · {t} Brasília · {d} · updated every 15 min during the B3 session. No signal or level is shown here.", pt: "Preços das {n} ações brasileiras do universo da estratégia · {t} Brasília · {d} · atualizado a cada 15 min no pregão da B3. Nenhum sinal ou nível aparece aqui." },
    "intra.last": { en: "last session", pt: "último pregão" },
    "intra.chg": { en: "Day", pt: "Dia" },
    "sig.trailNote": { en: "Enhanced dynamic: when price reaches {old} (the original target), move the stop up to {trail} — this halves your risk — and let it run to the target {tp}. ", pt: "Dinâmica aprimorada: ao atingir {old} (o alvo original), suba o stop para {trail} — isso corta o risco pela metade — e deixe correr até o alvo {tp}." },
    "sig.upgradeNote": { en: "Strategy enhanced on 2026-09-02 (extended target + trailing). Historical track record reflects the rules in force at the time — we never rewrite past results.", pt: "Estratégia aprimorada em 02/09/2026 (alvo estendido + trailing). O histórico reflete as regras vigentes à época — nunca reescrevemos resultados passados." },
    "sig.stActive": { en: "ACTIVE", pt: "ATIVO" },
    "sig.stMon": { en: "MONITORING", pt: "MONITORANDO" },
    "sig.stFlat": { en: "CASH", pt: "CAIXA" },
    "sig.openTV": { en: "Open in TradingView", pt: "Abrir no TradingView" },
    "sig.riskLbl": { en: "Risk per trade", pt: "Risco por trade" },
    "sig.spLevel": { en: "default", pt: "padrão" },
    "risk.high": { en: "high risk", pt: "risco alto" },
    "risk.note": { en: "At <b>{lv}%</b> per trade, over 10 years: <b>{cagr}/yr</b> with a max drop of <b>-{dd}%</b> in a cash account.", pt: "Com <b>{lv}%</b> por operação, em 10 anos: <b>{cagr} ao ano</b> e queda máxima de <b>-{dd}%</b> na conta à vista." },
    "risk.noteLev": { en: "With leverage: {cagr}/yr and -{dd}%.", pt: "Com alavancagem: {cagr} ao ano e -{dd}%." },
    "risk.noteRuin": { en: "With leverage, <b>the account was wiped out ({d})</b>.", pt: "Com alavancagem, <b>a conta zerou ({d})</b>." },
    "risk.compare": { en: "Compare risk levels", pt: "Comparar níveis de risco" },
    "risk.title": { en: "How much to risk per trade?", pt: "Quanto arriscar por operação?" },
    "risk.sub": { en: "What each level did over 10 years following the signals. The choice is yours.", pt: "O que cada nível fez em 10 anos seguindo os sinais. A escolha é sua." },
    "risk.f1": { en: "<b>More risk always means bigger drops.</b> Return does not always follow.", pt: "<b>Mais risco sempre traz quedas maiores.</b> O retorno nem sempre acompanha." },
    "risk.f2": { en: "<b>Cash account:</b> above ~0.25% the money runs out and most signals don't fit — risk grows, return doesn't.", pt: "<b>Conta à vista:</b> acima de ~0,25% o dinheiro acaba e a maioria dos sinais não cabe — o risco cresce, o retorno não." },
    "risk.f3": { en: "<b>With leverage (CFD/margin):</b> return grows, but drops get much bigger — and the highest levels wiped the account out.", pt: "<b>Com alavancagem (CFD/margem):</b> o retorno cresce, mas as quedas ficam muito maiores — e os níveis mais altos zeraram a conta." },
    "risk.cash": { en: "Cash account", pt: "Conta à vista" },
    "risk.lev": { en: "With leverage", pt: "Com alavancagem" },
    "risk.hLevel": { en: "Risk/trade", pt: "Risco/operação" },
    "risk.hCagr": { en: "Return/yr", pt: "Retorno/ano" },
    "risk.hDD": { en: "Max drop", pt: "Queda máxima" },
    "risk.hWorst": { en: "Worst year", pt: "Pior ano" },
    "risk.hVol": { en: "Volatility", pt: "Volatilidade" },
    "risk.hExpo": { en: "Avg exposure", pt: "Exposição média" },
    "risk.hFit": { en: "Signals followed", pt: "Sinais seguidos" },
    "risk.ruinRow": { en: "Account wiped out in {d} — lost everything", pt: "Conta zerada em {d} — perdeu tudo" },
    "risk.footCash": { en: "Cash account: no leverage; when money runs out the position is partial or skipped (signals followed = taken in full).", pt: "Conta à vista: sem alavancagem; quando o dinheiro acaba, a posição é parcial ou fica de fora (sinais seguidos = os tomados por inteiro)." },
    "risk.footLev": { en: "With leverage: follows every signal at full size; borrowed money pays {fin}%/yr interest. Exposure above 100% = leverage.", pt: "Com alavancagem: segue todos os sinais no tamanho cheio; o dinheiro emprestado paga {fin}% a.a. de juros. Exposição acima de 100% = alavancagem." },
    "risk.foot": { en: "Simulation over 10 years of real prices, costs included, following only the stock signals with a fixed risk per trade — without the book's beta sleeve, hedge and volatility target, so it differs from the Results page. Past results do not guarantee future ones.", pt: "Simulação de 10 anos com preços reais e custos, seguindo só os sinais de ações com risco fixo por operação — sem o sleeve de beta, o hedge e o alvo de volatilidade do livro, por isso difere da página Resultados. Resultado passado não garante futuro." },
    "sig.riskHint": { en: "Sized by <b>risk</b>: each trade risks this % of your deposit and the stop caps the loss. We compute how many shares to buy from the stop distance. 0.15% is the default; higher levels are open to you — see what each did below. Fractional shares/lots work on MT5 brokers (e.g. Exness, from 0.01).", pt: "Dimensionado por <b>risco</b>: cada operação arrisca essa % do seu depósito e o stop limita a perda. Calculamos quantas ações comprar a partir da distância do stop. 0,15% é o padrão; níveis maiores estão liberados — veja abaixo o que cada um fez. Frações de ação/lote funcionam em corretoras MT5 (ex.: Exness, a partir de 0,01)." },
    "sig.buyCalc": { en: "Buy ≈ <b>{shares}</b> shares · {notional} ({consumed}% of portfolio) · <b>risk {risk} ({riskpct}% of deposit)</b>, capped by the stop", pt: "Comprar ≈ <b>{shares}</b> ações · {notional} ({consumed}% do portfólio) · <b>risco {risk} ({riskpct}% do depósito)</b>, limitado pelo stop" },
    "sig.buyCalcBR": { en: "Buy <b>{shares}</b> whole share(s) · {notional} ({consumed}% of portfolio) · <b>risk {risk} ({riskpct}%)</b>, capped by the stop. B3 trades whole shares only.", pt: "Comprar <b>{shares}</b> ação(ões) inteira(s) · {notional} ({consumed}% do portfólio) · <b>risco {risk} ({riskpct}%)</b>, limitado pelo stop. A B3 negocia só ações inteiras." },
    "sig.buyNoDep": { en: "Add your assets in My desk to see exactly how much to buy.", pt: "Adicione seus ativos em Minha mesa para ver exatamente quanto comprar." },

    "div.kicker": { en: "DIVIDENDS · INCOME-FIRST", pt: "DIVIDENDOS · INCOME-FIRST" },
    "div.h1": { en: "Your growing dividend salary", pt: "Seu salário de dividendos crescente" },
    "div.sub": { en: "A long-term income portfolio built from the most consistent dividend payers — bought only on weakness, <b>never sold</b>, every payout reinvested. Brazil and the US, in Seven7 Complete. Real, auditable data over 10 years.", pt: "Uma carteira de renda de longo prazo com as pagadoras de dividendos mais consistentes — compradas só na queda, <b>nunca vendidas</b>, cada provento reinvestido. Brasil e EUA, no Seven7 Completo. Dados reais e auditáveis de 10 anos." },
    "div.mkt.BR": { en: "Brazil", pt: "Brasil" },
    "div.mkt.US": { en: "United States", pt: "Estados Unidos" },
    "div.tier.beginner": { en: "Included in Seven7 Complete", pt: "Incluído no Seven7 Completo" },
    "div.tier.pro": { en: "Included in Seven7 Complete", pt: "Incluído no Seven7 Completo" },
    "div.tile.yoc": { en: "Yield on cost", pt: "Yield on cost" },
    "div.tile.yocD": { en: "Annual income today vs. what you originally put in.", pt: "Renda anual hoje sobre o que você aportou." },
    "div.tile.income": { en: "Income per {cur}100k", pt: "Renda por {cur}100 mil" },
    "div.tile.incomeD": { en: "Estimated annual dividends for every R$100k invested.", pt: "Dividendos anuais estimados para cada R$100 mil aportados." },
    "div.tile.returned": { en: "Cash returned", pt: "Caixa devolvido" },
    "div.tile.returnedD": { en: "Share of everything invested already paid back as cash dividends.", pt: "Parte de tudo o que foi aportado já devolvida em dividendos." },
    "div.tile.drip": { en: "Total return (reinvested)", pt: "Retorno total (reinvestido)" },
    "div.tile.dripD": { en: "Total return with every dividend reinvested (DRIP).", pt: "Retorno total reinvestindo cada dividendo (DRIP)." },
    "div.salaryTitle": { en: "Dividend income per year, per {cur}100k invested", pt: "Renda de dividendos por ano, por {cur}100 mil aportados" },
    "div.salarySub": { en: "The income stream compounds as you accumulate more shares and payouts grow.", pt: "A renda cresce à medida que você acumula mais ações e os proventos aumentam." },
    "div.fbKicker": { en: "QUANT LENSES", pt: "LENTES QUANTITATIVAS" },
    "div.fbH": { en: "Investing only in the top 5 by each formula", pt: "Aportando só nas 5 melhores por cada fórmula" },
    "div.fbSub": { en: "Three fundamental formulas, three baskets. Each holds only its <b>5 best-ranked</b> names, bought under our <b>buy-zone rule</b> and reinvested (DRIP). Nominal return and dividend yield, updated whenever the formula reranks.", pt: "Três fórmulas fundamentalistas, três cestas. Cada uma carrega só as <b>5 melhores</b> pelo seu critério, compradas dentro da nossa <b>zona de compra</b> e reinvestidas (DRIP). Retorno nominal e yield, atualizados sempre que a fórmula reordena." },
    "div.fb.fscore": { en: "F-Score", pt: "F-Score" },
    "div.fb.fscoreD": { en: "Piotroski financial strength — the 5 healthiest balance sheets.", pt: "Força financeira de Piotroski — os 5 balanços mais saudáveis." },
    "div.fb.magic": { en: "Magic Formula", pt: "Fórmula Mágica" },
    "div.fb.magicD": { en: "Greenblatt — cheapest × highest return on capital.", pt: "Greenblatt — mais barata × maior retorno sobre o capital." },
    "div.fb.cons": { en: "Conservative Formula", pt: "Fórmula Conservadora" },
    "div.fb.consD": { en: "van Vliet/Blitz — low volatility, high payout, momentum.", pt: "van Vliet/Blitz — baixa volatilidade, alto payout, momentum." },
    "div.fb.topn": { en: "Top {n} · in the buy zone", pt: "Top {n} · na zona de compra" },
    "div.fb.drip": { en: "Total return (DRIP)", pt: "Retorno total (DRIP)" },
    "div.fb.cy": { en: "Current yield", pt: "Yield atual" },
    "div.fb.incomeFoot": { en: "≈ {v}/yr income per 100k invested", pt: "≈ {v}/ano de renda por 100k aportados" },
    "div.fb.note": { en: "Illustrative: today's top 5 by each formula, backtested under the buy-zone rule (10y, reinvested). Not live signals — the current picks are for members. Updates automatically when the formulas rerank.", pt: "Ilustrativo: as 5 melhores de hoje por cada fórmula, testadas sob a regra da zona de compra (10a, reinvestido). Não são sinais ao vivo — as escolhas atuais são para membros. Atualiza sozinho quando as fórmulas reordenam." },
    "div.benchKicker": { en: "HONEST COMPARISON", pt: "COMPARAÇÃO HONESTA" },
    "div.benchH": { en: "How it stacks up", pt: "Como se compara" },
    "div.benchSub": { en: "Same money, same dates, reinvested. An <b>income-first</b> strategy that pays far more cash than the risk-free rate — and, in the US, has beaten the index outright over the last decade.", pt: "Mesmo dinheiro, mesmas datas, reinvestido. Uma estratégia <b>income-first</b> que paga muito mais caixa que o risk-free — e, nos EUA, superou o próprio índice na última década." },
    "div.bench.you": { en: "Seven7 Dividends (reinvested)", pt: "Seven7 Dividendos (reinvestido)" },
    "div.bench.divo": { en: "DIVO11 (dividend ETF)", pt: "DIVO11 (ETF de dividendos)" },
    "div.bench.bova": { en: "BOVA11 (index)", pt: "BOVA11 (índice)" },
    "div.bench.cdi": { en: "CDI (risk-free)", pt: "CDI (risk-free)" },
    "div.coreKicker": { en: "THE CORE", pt: "O NÚCLEO" },
    "div.coreH": { en: "The payers we accumulate", pt: "As pagadoras que acumulamos" },
    "div.coreSub": { en: "Only proven payers qualify — a track record of paying every year, at a healthy yield. <b id='divZone'></b>", pt: "Só pagadoras provadas entram — histórico de pagar todo ano, com yield saudável. <b id='divZone'></b>" },
    "div.core.yoc": { en: "yield on cost", pt: "yield on cost" },
    "div.core.yld": { en: "current yield", pt: "yield atual" },
    "div.zone": { en: "{n} of {total} are in the buy zone right now — members see the live signals.", pt: "{n} de {total} estão na zona de compra agora — membros veem os sinais ao vivo." },
    "div.coreMembers": { en: "The specific holdings and the live buy zone are exclusive to members. The strategy's 10-year results above are open to everyone.", pt: "As posições específicas e a zona de compra ao vivo são exclusivas para membros. Os resultados de 10 anos da estratégia, acima, são abertos a todos." },
    "div.sigKicker": { en: "LIVE SIGNALS · MEMBERS", pt: "SINAIS AO VIVO · MEMBROS" },
    "div.sigH": { en: "In the buy zone right now", pt: "Na zona de compra agora" },
    "div.sigSub": { en: "Which proven payers have dipped into value today — the moment our rule adds to the position. Updated daily.", pt: "Quais pagadoras provadas caíram para região de valor hoje — o momento em que nossa regra reforça a posição. Atualizado diariamente." },
    "div.sig.loginTeaser": { en: "Log in to see which stocks are in the buy zone right now.", pt: "Entre para ver quais ações estão na zona de compra agora." },
    "div.sig.upgradeTeaser": { en: "Subscribe to unlock the live dividend buy-zone signals.", pt: "Assine para liberar os sinais de dividendos na zona de compra ao vivo." },
    "div.sig.proTeaser": { en: "US dividend signals are part of Seven7 Complete.", pt: "Sinais de dividendos dos EUA fazem parte do Seven7 Completo." },
    "div.sig.login": { en: "Log in", pt: "Entrar" },
    "div.sig.upgrade": { en: "See plans", pt: "Ver planos" },
    "div.sig.none": { en: "No payer is in the buy zone right now — check back tomorrow.", pt: "Nenhuma pagadora na zona de compra agora — volte amanhã." },
    "div.sig.loading": { en: "Loading live signals…", pt: "Carregando sinais ao vivo…" },
    "div.sig.buyzone": { en: "BUY ZONE", pt: "ZONA DE COMPRA" },
    "div.sig.watch": { en: "MONITORING", pt: "MONITORANDO" },
    "div.sig.hTicker": { en: "Ticker", pt: "Ativo" },
    "div.sig.hState": { en: "Status", pt: "Situação" },
    "div.sig.hPrice": { en: "Price", pt: "Preço" },
    "div.sig.hYield": { en: "Yield (12m)", pt: "Yield (12m)" },
    "div.sig.hYoc": { en: "Yield on cost", pt: "Yield on cost" },
    "div.sig.hF": { en: "F-Score", pt: "F-Score" },
    "fs.clickHint": { en: "click for detail", pt: "clique p/ detalhe" },
    "fs.title": { en: "Piotroski F-Score (9 signals)", pt: "F-Score de Piotroski (9 sinais)" },
    "fs.financial": { en: "financial · some signals N/A", pt: "financeira · alguns sinais N/A" },
    "fs.mAnnual": { en: "Annual", pt: "Anual" },
    "fs.mTTM": { en: "TTM", pt: "TTM" },
    "fs.hintAnnual": { en: "last audited fiscal year", pt: "último exercício anual (auditado)" },
    "fs.hintTTM": { en: "trailing 12 months · not always audited", pt: "últimos 12 meses · nem sempre auditado" },
    "fs.footAnnual": { en: "Last audited fiscal year: FY{y}.", pt: "Último exercício anual: FY{y} (auditado)." },
    "fs.footTTM": { en: "Trailing 12 months to {d}, vs the last fiscal year. Quarterly data — not always audited.", pt: "Últimos 12 meses até {d}, vs o último exercício. Dados trimestrais — nem sempre auditados." },
    "fs.gProf": { en: "PROFITABILITY", pt: "RENTABILIDADE" },
    "fs.gLev": { en: "LEVERAGE & LIQUIDITY", pt: "ALAVANCAGEM & LIQUIDEZ" },
    "fs.gEff": { en: "EFFICIENCY", pt: "EFICIÊNCIA" },
    "fs.roa": { en: "Positive return on assets (ROA > 0)", pt: "Retorno sobre ativos positivo (ROA > 0)" },
    "fs.cfo": { en: "Positive operating cash flow", pt: "Fluxo de caixa operacional positivo" },
    "fs.droa": { en: "ROA improved vs last year", pt: "ROA melhorou vs ano anterior" },
    "fs.accr": { en: "Earnings backed by cash (CFO > net income)", pt: "Lucro lastreado em caixa (FCO > lucro líquido)" },
    "fs.dlev": { en: "Leverage did not increase", pt: "Alavancagem não aumentou" },
    "fs.dliq": { en: "Current ratio improved", pt: "Liquidez corrente melhorou" },
    "fs.dshr": { en: "No new shares issued", pt: "Não emitiu novas ações" },
    "fs.dgm": { en: "Gross margin improved", pt: "Margem bruta melhorou" },
    "fs.dturn": { en: "Asset turnover improved", pt: "Giro do ativo melhorou" },
    "fm.title": { en: "Fundamentals — three complementary lenses (informational, not a signal)", pt: "Fundamentos — três lentes complementares (informativo, não é sinal)" },
    "fm.hMagic": { en: "Magic", pt: "Mágica" },
    "fm.hCons": { en: "Conserv.", pt: "Conserv." },
    "fm.magic": { en: "Magic Formula (Greenblatt) — rank in the universe", pt: "Fórmula Mágica (Greenblatt) — rank no universo" },
    "fm.cons": { en: "Conservative Formula (van Vliet/Blitz) — rank in the universe", pt: "Fórmula Conservadora (van Vliet/Blitz) — rank no universo" },
    "fm.ey": { en: "Earnings yield (EBIT/EV) — cheapness", pt: "Earnings yield (EBIT/EV) — barateza" },
    "fm.roc": { en: "Return on capital (EBIT/tangible capital) — quality", pt: "Retorno sobre o capital (EBIT/capital tangível) — qualidade" },
    "fm.vol": { en: "Volatility (36-mo monthly) — lower is better", pt: "Volatilidade (mensal, 36m) — quanto menor, melhor" },
    "fm.npy": { en: "Net payout yield (dividend + buyback)", pt: "Net payout yield (dividendo + recompra)" },
    "fm.mom": { en: "Momentum (11-mo, skip 1)", pt: "Momentum (11 meses, pula 1)" },
    "fm.magFoot": { en: "Rank = rank(EY) + rank(ROC); lower rank = better (good business at a bargain). Annual accounting.", pt: "Rank = rank(EY) + rank(ROC); rank menor = melhor (boa empresa a preço de barganha). Contabilidade anual." },
    "fm.consFoot": { en: "Rank = ⅓ volatility + ⅓ net payout yield + ⅓ momentum; lower rank = better. Price/dividend data only.", pt: "Rank = ⅓ volatilidade + ⅓ net payout yield + ⅓ momentum; rank menor = melhor. Só preço/dividendos." },
    "fm.magNA": { en: "Not applicable to banks/insurers (no operating EBIT / capital employed à la Greenblatt).", pt: "Não se aplica a bancos/seguradoras (sem EBIT operacional / capital empregado à la Greenblatt)." },
    "fm.na": { en: "no data", pt: "sem dados" },
    "div.sig.tv": { en: "Chart ↗", pt: "Gráfico ↗" },
    "div.addTitle": { en: "Add to portfolio (Dividends)", pt: "Adicionar ao portfólio (Dividendos)" },
    "div.addPrompt": { en: "% of your deposit to allocate to {tk}?", pt: "% do seu depósito para alocar em {tk}?" },
    "div.sig.count": { en: "{a} in the buy zone · {m} monitoring", pt: "{a} na zona de compra · {m} monitorando" },
    "div.howKicker": { en: "HOW IT WORKS", pt: "COMO FUNCIONA" },
    "div.howH": { en: "Simple, disciplined, hands-off", pt: "Simples, disciplinado, sem esforço" },
    "div.how1t": { en: "Only proven payers", pt: "Só pagadoras provadas" },
    "div.how1d": { en: "We track Brazil's most consistent dividend stocks — those with a real history of paying every year at a strong yield.", pt: "Acompanhamos as ações mais consistentes em dividendos do Brasil — com histórico real de pagar todo ano, com yield forte." },
    "div.how2t": { en: "Buy only on weakness", pt: "Compra só na queda" },
    "div.how2d": { en: "We add only when a name dips into value territory — never chasing highs. Better entry, higher yield on your cost.", pt: "Só compramos quando o papel cai para região de valor — nunca correndo atrás do topo. Entrada melhor, yield maior sobre o custo." },
    "div.how3t": { en: "Never sell", pt: "Nunca vende" },
    "div.how3d": { en: "A true long-term portfolio. Positions are held for the income — the paycheck grows as payouts rise and you own more shares.", pt: "Uma carteira de longo prazo de verdade. As posições são mantidas pela renda — o contracheque cresce conforme os proventos sobem e você tem mais ações." },
    "div.how4t": { en: "Reinvest every payout", pt: "Reinveste cada provento" },
    "div.how4d": { en: "Dividends buy more shares automatically (DRIP), compounding your income year after year — or take the cash if you prefer.", pt: "Os dividendos compram mais ações automaticamente (DRIP), compondo sua renda ano após ano — ou receba em caixa, se preferir." },
    "div.ctaH": { en: "Start building your dividend salary", pt: "Comece a construir seu salário de dividendos" },
    "div.ctaSub": { en: "Brazil and the US in Seven7 Complete. Live dividend signals, updated daily.", pt: "Brasil e EUA no Seven7 Completo. Sinais de dividendos ao vivo, atualizados diariamente." },
    "div.ctaBtn": { en: "See plans", pt: "Ver planos" },
    "div.note": { en: "Illustrative, from real 10-year simulated data with point-in-time selection (no hindsight), a curated blue-chip universe and full dividend + interest-on-equity data. Past results don't guarantee the future.", pt: "Ilustrativo, de dados simulados reais de 10 anos com seleção point-in-time (sem retrovisor), universo curado de blue chips e dados completos de dividendos + JCP. Resultados passados não garantem o futuro." },
    "mem.kicker": { en: "MY DESK", pt: "MINHA MESA" },
    "mem.h1": { en: "Your quant desk", pt: "Sua mesa quant" },
    "mem.sub": { en: "Your portfolio quantified every day, the Terminal and — on paid plans — the live strategies.", pt: "Sua carteira quantificada todo dia, o Terminal e — nos planos pagos — as estratégias ao vivo." },
    "mem.p1kicker": { en: "STRATEGY 1 · STOP & TARGET", pt: "ESTRATÉGIA 1 · STOP E ALVO" },
    "mem.p1h": { en: "Markov 3 — full quant panel", pt: "Markov 3 — painel quant completo" },
    "mem.p1sub": { en: "The active strategy: every trade has an entry, a stop and a target. Complete risk & return metrics, 10 years, updated daily.", pt: "A estratégia ativa: cada operação tem entrada, stop e alvo. Métricas completas de risco e retorno, 10 anos, atualizadas diariamente." },
    "mem.p2kicker": { en: "STRATEGY 2 · DIVIDENDS", pt: "ESTRATÉGIA 2 · DIVIDENDOS" },
    "mem.p2h": { en: "Dividend strategy — full quant panel", pt: "Estratégia de dividendos — painel quant completo" },
    "mem.p2sub": { en: "The long-term income strategy: buy on weakness, never sell, reinvest. Yield, income and total return vs the benchmarks.", pt: "A estratégia de renda de longo prazo: compra na queda, nunca vende, reinveste. Yield, renda e retorno total vs os benchmarks." },
    "mem.equity": { en: "Equity curve vs benchmark", pt: "Curva de capital vs benchmark" },
    "mem.dd": { en: "Drawdown", pt: "Drawdown" },
    "mem.heat": { en: "Monthly returns", pt: "Retornos mensais" },
    "mem.heatHint": { en: "Click a month to see its trades", pt: "Clique num mês para ver os trades" },
    "mem.expectancy": { en: "Expectancy", pt: "Expectativa" },
    "mem.leadersWin": { en: "Top contributors", pt: "Mais lucrativas" },
    "mem.leadersLose": { en: "Biggest drags", pt: "Maiores perdas" },
    "mem.blotter": { en: "Trade blotter", pt: "Livro de operações" },
    "mem.all": { en: "All", pt: "Todos" },
    "mem.wins": { en: "Wins", pt: "Ganhos" },
    "mem.losses": { en: "Losses", pt: "Perdas" },
    "mem.searchTk": { en: "Search ticker…", pt: "Buscar ativo…" },
    "mem.showing": { en: "{n} of {total}", pt: "{n} de {total}" },
    "mem.noTradesMonth": { en: "No closed trades this month.", pt: "Nenhum trade fechado neste mês." },
    "mem.monthSummary": { en: "{n} trades · {w} wins ({p}%)", pt: "{n} trades · {w} ganhos ({p}%)" },
    "mem.avgShort": { en: "avg", pt: "méd" },
    "term.strat": { en: "STRATEGY", pt: "ESTRATÉGIA" },
    "term.universe": { en: "UNIVERSE", pt: "UNIVERSO" },
    "term.tickers": { en: "tickers", pt: "ativos" },
    "term.open": { en: "OPEN", pt: "ABERTAS" },
    "term.trades": { en: "TRADES", pt: "TRADES" },
    "term.window": { en: "WINDOW", pt: "PERÍODO" },
    "term.mapTitle": { en: "Ticker performance map", pt: "Mapa de desempenho por ativo" },
    "term.mapHint": { en: "Tile size = weight in P&L · click to drill in", pt: "Tamanho do bloco = peso no P&L · clique para detalhar" },
    "term.byR": { en: "By R", pt: "Por R" },
    "term.byWin": { en: "By win%", pt: "Por acerto%" },
    "term.screener": { en: "Ticker screener", pt: "Screener de ativos" },
    "term.totR": { en: "Total R", pt: "R total" },
    "term.avgR": { en: "Avg R", pt: "R méd" },
    "term.best": { en: "Best", pt: "Melhor" },
    "term.worst": { en: "Worst", pt: "Pior" },
    "term.beta": { en: "β 5y", pt: "β 5a" },
    "divterm.stratName": { en: "Dividends · DRIP", pt: "Dividendos · DRIP" },
    "divterm.holdings": { en: "holdings", pt: "ativos" },
    "divterm.mapTitle": { en: "Holdings yield map", pt: "Mapa de yield dos ativos" },
    "divterm.mapHint": { en: "Tile size = yield · green = in buy zone now · click to open chart", pt: "Tamanho do bloco = yield · verde = em zona de compra · clique p/ abrir o gráfico" },
    "divterm.byYoc": { en: "By yield-on-cost", pt: "Por yield-on-cost" },
    "divterm.byYld": { en: "By current yield", pt: "Por yield atual" },
    "divterm.benchTitle": { en: "You vs benchmarks", pt: "Você vs benchmarks" },
    "mon.login": { en: "Sign in to access the monitor.", pt: "Entre para acessar o monitor." },
    "mon.restricted": { en: "🔒 Restricted area — this monitor is private to the account owner.", pt: "🔒 Área restrita — este monitor é privado do dono da conta." },
    "mon.nodata": { en: "Monitor data not available yet.", pt: "Dados do monitor ainda não disponíveis." },
    "mon.bannerH": { en: "CONTINUOUS STRATEGY MONITORING", pt: "MONITORAÇÃO CONTÍNUA DA ESTRATÉGIA" },
    "mon.foot": { en: "Strategy = Markov 3 daily managed composite. Benchmark = daily close. GARCH(1,1) Gaussian MLE. Updated {updated}.", pt: "Estratégia = composto diário gerido da Markov 3. Benchmark = fechamento diário. GARCH(1,1) gaussiano (MLE). Atualizado {updated}." },
    "mem.window": { en: "Window", pt: "Janela" },
    "mem.hold": { en: "Hold", pt: "Duração" },
    "mem.outcome": { en: "Outcome", pt: "Resultado" },
    "mem.entry": { en: "In", pt: "Entrada" },
    "mem.exit": { en: "Out", pt: "Saída" },
    "mem.vidKicker": { en: "VIDEOS & COMMUNITY", pt: "VÍDEOS E COMUNIDADE" },
    "mem.vidH": { en: "Weekly videos", pt: "Vídeos semanais" },
    "mem.vidSub": { en: "Market reads, outlook and strategy walkthroughs — new videos every week.", pt: "Leitura de mercado, expectativas e explicações da estratégia — vídeos novos toda semana." },
    "mem.vidSoon": { en: "The first videos are being produced — they'll appear here.", pt: "Os primeiros vídeos estão sendo produzidos — aparecerão aqui." },
    "mem.hedgeKicker": { en: "TAIL HEDGE", pt: "HEDGE DE CAUDA" },
    "mem.hedgeH": { en: "Protection overlay — live status", pt: "Overlay de proteção — estado ao vivo" },
    "mem.hedgeSub": { en: "How much of the book should sit in the uncorrelated protection asset right now. The asset itself is named in your strategy pack.", pt: "Quanto da carteira deve estar no ativo de proteção descorrelacionado agora. O ativo é revelado no seu material de estratégia." },
    "mem.hedgeNormal": { en: "NORMAL", pt: "NORMAL" },
    "mem.hedgeStress": { en: "STRESS — protection raised", pt: "ESTRESSE — proteção elevada" },
    "mem.hedgeDesc": { en: "Current market regime for the hedge.", pt: "Regime de mercado atual para o hedge." },
    "mem.hedgeTarget": { en: "target weight", pt: "peso-alvo" },
    "kmlm.sub": { en: "Tail hedge · managed-futures (uncorrelated)", pt: "Hedge de cauda · managed futures (descorrelacionado)" },
    "kmlm.recommended": { en: "Recommended now", pt: "Recomendado agora" },
    "kmlm.current": { en: "Your portfolio", pt: "No seu portfólio" },
    "kmlm.under": { en: "Below target: bring {tk} up to {rec}% to match the current regime.", pt: "Abaixo do alvo: leve o {tk} a {rec}% para acompanhar o regime atual." },
    "dola.sub": { en: "Brazil hedge · US dollar futures (moves against the Ibovespa)", pt: "Hedge do Brasil · dólar futuro (anda contra o Ibovespa)" },
    "dola.desc": { en: "DOLA11 tracks US dollar futures, which tend to rise when Brazilian stocks fall. We hold 15% normally and 30% when the market turns defensive.", pt: "O DOLA11 acompanha o dólar futuro, que costuma subir quando a bolsa brasileira cai. Mantemos 15% no normal e 30% quando o mercado fica defensivo." },
    "kmlm.onTarget": { en: "On target — your hedge matches the current regime.", pt: "No alvo — seu hedge acompanha o regime atual." },
    "kmlm.desc": { en: "KMLM rises when stocks fall. We hold 15% normally, 30% when the market turns defensive — cutting drawdowns without killing returns.", pt: "O KMLM sobe quando as ações caem. Mantemos 15% no normal e 30% quando o mercado fica defensivo — cortando o drawdown sem matar o retorno." },
    "kmlm.addBtn": { en: "Add {tk} at {rec}%", pt: "Adicionar {tk} a {rec}%" },
    "hg.alvoHoje": { en: "Should have today", pt: "Deveria ter hoje" },
    "hg.deCarteira": { en: "of your portfolio", pt: "da sua carteira de" },
    "hg.voceTem": { en: "You have", pt: "Você tem" },
    "hg.falta": { en: "Still to buy", pt: "Falta comprar" },
    "hg.sobra": { en: "Above target", pt: "Acima do alvo" },
    "hg.cotas": { en: "shares of", pt: "cotas de" },
    "hg.a": { en: "at", pt: "a" },
    "hg.addCotas": { en: "Add {q} shares of {tk} to my portfolio", pt: "Adicionar {q} cotas de {tk} na minha carteira" },
    "hg.added": { en: "{q} shares of {tk} added. Score recalculated within 15 minutes. Place the order at your broker.", pt: "{q} cotas de {tk} adicionadas. A nota é recalculada em até 15 minutos. Faça a compra na sua corretora." },
    "hg.semCarteira": { en: "Add your assets to My desk to see how much this should be in dollars and reais.", pt: "Adicione seus ativos em Minha mesa para ver quanto isso dá em dólares e reais." },
    "kmlm.added": { en: "Added to your portfolio.", pt: "Adicionado ao seu portfólio." },
    "mcc.kicker": { en: "COVERED CALL", pt: "COVERED CALL" },
    "mcc.h": { en: "The income layer — covered calls", pt: "A camada de renda — covered calls" },
    "mcc.sub": { en: "An optional tool. Here's how it works, what it really added over 10 years and when it's worth using.", pt: "Uma ferramenta opcional. Veja como funciona, o que ela somou de verdade em 10 anos e quando vale usar." },
    "mcc.explain": { en: "A covered call means: while you hold the stock, you sell a call option above the price and get paid a premium. You keep all of the stock's downside; the premium only cushions it. In exchange, the gain above the strike goes to the option buyer. When the stock leaves the trade (stop or target), you buy the call back, and that buyback can cost more than the premium.", pt: "Um covered call significa: enquanto você segura a ação, você vende uma opção de compra acima do preço e recebe um prêmio. Todo o risco de queda da ação continua com você; o prêmio só amortece. Em troca, a alta acima do strike fica com quem comprou a opção. Quando a ação sai da operação (stop ou alvo), você recompra a call, e essa recompra pode custar mais que o prêmio." },
    "mcc.how1": { en: "Buy the stock on the signal as usual. Only use the call if you have at least 100 shares (1 contract).", pt: "Compre a ação no sinal, como sempre. Só use a call se tiver pelo menos 100 ações (1 contrato)." },
    "mcc.how2": { en: "Sell the call shown on the signal: listed strike, monthly expiry 25–45 days out, delta between 0.15 and 0.40. Never a strike below your cost.", pt: "Venda a call que aparece no sinal: strike listado, vencimento mensal de 25 a 45 dias, delta entre 0,15 e 0,40. Nunca strike abaixo do seu custo." },
    "mcc.how3": { en: "If the stock hits the stop or the target, buy the call back the same day. If it expires with the position still open, sell the next month. If the call's delta goes above 0.70 with more than 10 days left, roll up and out only for a credit.", pt: "Se a ação bater o stop ou o alvo, recompre a call no mesmo dia. Se vencer com a posição aberta, venda a do mês seguinte. Se o delta passar de 0,70 com mais de 10 dias para vencer, role para cima e para frente só se der crédito." },
    "mcc.premium": { en: "Typical premium: 0.7–1.9% of the position per month (US) and 1.0–2.6% (Brazil), before the buyback.", pt: "Prêmio típico: 0,7–1,9% da posição por mês (EUA) e 1,0–2,6% (Brasil), antes da recompra." },
    "mcc.real": { en: "What it really added (10 years, priced daily with Black-Scholes, buyback on every exit, option spreads included): US 16.3% → 16.9% a year; Brazil 9.1% → 8.9%. The result depends almost entirely on trading costs: with wide spreads it subtracts. That's why the site's main numbers do NOT include it.", pt: "O que ela somou de verdade (10 anos, preço calculado todo dia pelo Black-Scholes, recompra em toda saída, spread das opções incluído): EUA 16,3% → 16,9% ao ano; Brasil 9,1% → 8,9%. O resultado depende quase só do custo de negociar: com spread largo, ela tira retorno. Por isso os números principais do site NÃO a incluem." },
    "mcc.when": { en: "When it's worth it: liquid options (US large caps; in Brazil only PETR4, VALE3, BOVA11 and a few others), tight spreads and a portfolio big enough for 100 shares at 0.5% risk. Each signal shows the minimum capital.", pt: "Quando vale: opções líquidas (grandes empresas dos EUA; no Brasil só PETR4, VALE3, BOVA11 e poucas outras), spread apertado e carteira grande o bastante para 100 ações com risco de 0,5%. Cada sinal mostra o capital mínimo." },
    "mcc.colStocks": { en: "Stocks only", pt: "Só ações" },
    "mcc.colWith": { en: "With covered call", pt: "Com covered call" },
    "mcc.note": { en: "10 years of simulated data on the same trades, with the covered-call premium modelled on each position.", pt: "Dados simulados de 10 anos das mesmas operações, com o prêmio do covered call modelado em cada posição." },
    "mem.pfH": { en: "Your portfolio", pt: "Seu portfólio" },
    "desk.tabPf": { en: "My portfolio", pt: "Meu portfólio" },
    "desk.tabPfD": { en: "Your positions and result", pt: "Suas posições e resultado" },
    "desk.tabM3": { en: "Markov 3", pt: "Markov 3" },
    "desk.tabM3D": { en: "Stocks: entry, stop, target", pt: "Ações: entrada, stop e alvo" },
    "desk.tabDiv": { en: "Dividends", pt: "Dividendos" },
    "desk.tabDivD": { en: "Long-term income", pt: "Renda de longo prazo" },
    "desk.tabVid": { en: "Videos", pt: "Vídeos" },
    "desk.tabVidD": { en: "Weekly market read", pt: "Leitura semanal do mercado" },
    "desk.pfIntro": { en: "Log the trades you take and compare your result with the S&P 500 and the Ibovespa.", pt: "Registre as operações que você fizer e compare seu resultado com o S&P 500 e o Ibovespa." },
    "mem.gateLogin": { en: "My desk is free: log in or create your account to save and quantify your portfolio.", pt: "A Minha mesa é grátis: entre ou crie sua conta para salvar e quantificar sua carteira." },
    "mem.gateUpgrade": { en: "Subscribe to unlock the members area — live panels, videos and your portfolio.", pt: "Assine para liberar a área de membros — painéis ao vivo, vídeos e seu portfólio." },
    "mem.login": { en: "Log in", pt: "Entrar" },
    "mem.plans": { en: "See plans", pt: "Ver planos" },
    "sig.addBtn": { en: "＋ Portfolio", pt: "＋ Portfólio" },
    "sig.addOrder": { en: "＋ Add buy-stop order", pt: "＋ Adicionar ordem buy stop" },
    "sig.addLate": { en: "Enter anyway (at market)", pt: "Entrar mesmo assim (a mercado)" },
    "sig.orderHint": { en: "Place a <b>BUY STOP order at {entry}</b> (stop {stop} · target {tp}). In your portfolio it stays <b>pending</b> and only opens when the price closes above the entry.", pt: "Coloque uma <b>ordem BUY STOP em {entry}</b> (stop {stop} · alvo {tp}). No seu portfólio ela fica <b>pendente</b> e só abre quando o preço fechar acima da entrada." },
    "sig.lateWarn": { en: "<b>Entry already reached.</b> The price passed {entry} and is at {price} ({pct}% above). The ideal is <b>not to enter</b> and wait for the next signal — entering late worsens the risk/return. It's your call: if you enter, it is at market, at the current price.", pt: "<b>Entrada já atingida.</b> O preço passou de {entry} e está em {price} ({pct}% acima). O ideal é <b>não entrar</b> e esperar o próximo sinal — entrar atrasado piora o risco/retorno. A decisão é sua: se entrar, é a mercado, no preço atual." },
    "sig.lateConfirm": { en: "This signal already passed its entry. Entering now is at market, at a worse price than the strategy's. Enter anyway?", pt: "Este sinal já passou da entrada. Entrar agora é a mercado, num preço pior que o da estratégia. Entrar mesmo assim?" },
    "sig.added": { en: "Added ✓", pt: "Adicionado ✓" },
    "held.tag": { en: "In portfolio", pt: "No portfólio" },
    "held.box": { en: "Already in your portfolio — added on {d}.", pt: "Já está no seu portfólio — adicionado em {d}." },
    "held.go": { en: "See portfolio", pt: "Ver no portfólio" },
    "held.hide": { en: "Hide the ones already in my portfolio ({n})", pt: "Ocultar os que já estão no meu portfólio ({n})" },
    "sig.goPortfolio": { en: "view portfolio →", pt: "ver portfólio →" },
    "sig.addErr": { en: "Couldn't add.", pt: "Não deu para adicionar." },
    "pf.needLoginSub": { en: "Log in to build and track your portfolio.", pt: "Entre para montar e acompanhar seu portfólio." },
    "pf.deposit": { en: "Initial deposit", pt: "Depósito inicial" },
    "pf.valAuto": { en: "Portfolio value", pt: "Valor da carteira" },
    "pf.valAutoS": { en: "automatic: the sum of the assets you added", pt: "automático: a soma dos ativos que você adicionou" },
    "pf.curSaved": { en: "Currency saved. Values are converted within 15 minutes.", pt: "Moeda salva. Os valores são convertidos em até 15 minutos." },
    "pf.currency": { en: "Portfolio currency", pt: "Moeda do portfólio" },
    "pf.freeAdd": { en: "Add an asset", pt: "Adicionar ativo" },
    "pf.kAtivo": { en: "Stock, REIT, ETF or crypto", pt: "Ação, FII, ETF ou cripto" },
    "pf.kRf": { en: "Fixed income", pt: "Renda fixa" },
    "add.btn": { en: "Add to portfolio", pt: "Adicionar à carteira" },
    "add.cancel": { en: "Cancel", pt: "Cancelar" },
    "xl.gerando": { en: "Building the spreadsheet…", pt: "Montando a planilha…" },
    "xl.erro": { en: "Couldn't build the spreadsheet. Try again.", pt: "Não deu para montar a planilha. Tente de novo." },
    "bf.titulo": { en: "Seven7 Complete for life, for half the annual price", pt: "Seven7 Completo vitalício pela metade do anual" },
    "bf.sub": { en: "Pay once and keep the plan forever: no renewal, no monthly fee. Card or Pix.", pt: "Pague uma vez e fique com o plano para sempre: sem renovação e sem mensalidade. Cartão ou Pix." },
    "bf.faltam": { en: "Ends Nov 30, 11:59 pm (Brasília) · {d}d {h}h {m}min left", pt: "Termina em 30/11 às 23:59 · faltam {d}d {h}h {m}min" },
    "bf.encerrada": { en: "The Black Friday offer has ended.", pt: "A oferta da Black Friday terminou." },
    "bf.de": { en: "annual plan: {v}/year", pt: "plano anual: {v}/ano" },
    "bf.umaVez": { en: "once, for life", pt: "uma vez, para sempre" },
    "bf.f1": { en: "Full access: every strategy, hedge and tool, forever", pt: "Acesso completo: todas as estratégias, o hedge e as ferramentas, para sempre" },
    "bf.f2": { en: "No renewal and no automatic charge", pt: "Sem renovação e sem cobrança automática" },
    "bf.f3": { en: "Includes every update to the plan", pt: "Inclui as atualizações do plano" },
    "bf.pix": { en: "Pay with Pix", pt: "Pagar com Pix" },
    "bf.cartao": { en: "Pay by card", pt: "Pagar com cartão" },
    "bf.abrindo": { en: "Opening payment…", pt: "Abrindo o pagamento…" },
    "bf.nota": { en: "Single payment processed by Stripe. Lifetime = for as long as Seven7 operates the plan. Already subscribed by card? The renewal is cancelled automatically after the purchase.", pt: "Pagamento único processado pelo Stripe. Vitalício = enquanto a Seven7 oferecer o plano. Já assina no cartão? A renovação é cancelada sozinha depois da compra." },
    "bf.faixa": { en: "lifetime access for 50% of the annual plan · until Nov 30", pt: "acesso vitalício por 50% do plano anual · até 30/11" },
    "bf.fechar": { en: "Close", pt: "Fechar" },
    "bf.statusConta": { en: "Lifetime access (Black Friday)", pt: "Acesso vitalício (Black Friday)" },
    "bf.ativo": { en: "Payment confirmed: your access is now lifetime.", pt: "Pagamento confirmado: seu acesso agora é vitalício." },
    "bf.esperando": { en: "Waiting for the payment confirmation (Pix can take 1–2 minutes)…", pt: "Aguardando a confirmação do pagamento (o Pix pode levar 1 a 2 minutos)…" },
    "sub.h": { en: "Your card subscription", pt: "Sua assinatura no cartão" },
    "sub.loading": { en: "Checking your subscription…", pt: "Verificando sua assinatura…" },
    "sub.err": { en: "Couldn't check your subscription right now. Try again in a minute, or manage it in the Stripe portal.", pt: "Não deu para verificar sua assinatura agora. Tente de novo em instantes ou use o portal do Stripe." },
    "sub.none": { en: "No card subscription found for {e}.", pt: "Nenhuma assinatura no cartão encontrada para {e}." },
    "sub.portalOutro": { en: "Paid with another e-mail? Open the Stripe portal", pt: "Pagou com outro e-mail? Abrir o portal do Stripe" },
    "sub.portal": { en: "Change card or see invoices (Stripe portal)", pt: "Trocar cartão ou ver faturas (portal do Stripe)" },
    "sub.mes": { en: "month", pt: "mês" },
    "sub.ano": { en: "year", pt: "ano" },
    "sub.proxima": { en: "Active. Next charge on {d}.", pt: "Ativa. Próxima cobrança em {d}." },
    "sub.teste": { en: "Free trial. The first charge is on {d} — cancel before that and you won't be charged.", pt: "Teste grátis. A primeira cobrança é em {d}: cancele antes e você não paga nada." },
    "sub.atraso": { en: "Payment failed. Update your card in the Stripe portal.", pt: "O pagamento falhou. Atualize o cartão no portal do Stripe." },
    "sub.canceladaFim": { en: "Cancelled: no new charges. You keep access until {d}.", pt: "Cancelada: sem novas cobranças. Você mantém o acesso até {d}." },
    "sub.cancelar": { en: "Cancel subscription", pt: "Cancelar assinatura" },
    "sub.confirma": { en: "Confirm: cancel (no new charges; access until {d})", pt: "Confirmar: cancelar (sem novas cobranças; acesso até {d})" },
    "sub.reativar": { en: "Undo cancellation", pt: "Desfazer o cancelamento" },
    "sub.aguarde": { en: "One moment…", pt: "Um instante…" },
    "add.titulo": { en: "Add {tk} to your portfolio", pt: "Adicionar {tk} à sua carteira" },
    "add.modoVal": { en: "By amount", pt: "Por valor" },
    "add.qtd": { en: "Shares", pt: "Quantidade de ações/cotas" },
    "add.val": { en: "Amount ({s})", pt: "Valor ({s})" },
    "add.prev": { en: "{q} shares × {px} = {tot}", pt: "{q} unidades × {px} = {tot}" },
    "add.semQtd": { en: "Enter the quantity or the amount.", pt: "Informe a quantidade ou o valor." },
    "add.sugRisco": { en: "Suggested size by the risk rule (% of portfolio risked per trade):", pt: "Tamanho sugerido pela regra de risco (% da carteira arriscado por operação):" },
    "pf.fModo": { en: "How to enter", pt: "Como informar" },
    "pf.fModoQtd": { en: "By quantity", pt: "Por quantidade" },
    "pf.fModoVal": { en: "By amount invested", pt: "Por valor investido" },
    "pf.fVal": { en: "Amount invested (asset currency)", pt: "Quanto investiu (na moeda do ativo)" },
    "pf.fDateBuy": { en: "Purchase date", pt: "Data da compra" },
    "pf.fValPrev": { en: "the quantity comes from the closing price of {d}", pt: "a quantidade sai do preço de fechamento de {d}" },
    "pf.fBadVal": { en: "Enter how much you invested.", pt: "Informe quanto você investiu." },
    "pf.fOkVal": { en: "Added: {q} units at {p} (close of {d}). Score recalculated within 15 minutes.", pt: "Adicionado: {q} unidades a {p} (fechamento de {d}). A nota é recalculada em até 15 minutos." },
    "pf.fOkValLater": { en: "Added. The quantity is calculated from the close of {d} within 15 minutes.", pt: "Adicionado. A quantidade é calculada pelo fechamento de {d} em até 15 minutos." },
    "pf.rfHoje": { en: "p.a. today", pt: "a.a. hoje" },
    "pf.rfHojeT": { en: "Follows the index automatically (Central Bank of Brazil, updated daily)", pt: "Acompanha o índice sozinho (Banco Central, atualizado todo dia)" },
    "pf.fOwn": { en: "I want to enter the price I paid", pt: "Quero informar o preço que paguei" },
    "pf.fNeedPx": { en: "We couldn't find the price on that date. Tick \"enter the price I paid\" to add to the position you already have.", pt: "Não achamos o preço nessa data. Marque \"informar o preço que paguei\" para somar à posição que você já tem." },
    "pf.fOkSoma": { en: "Added to your {tk}: now {q} units at an average price of {p}.", pt: "Somado ao seu {tk}: agora {q} unidades a preço médio de {p}." },
    "pf.fLast": { en: "last price", pt: "último preço" },
    "pf.fTotal": { en: "total", pt: "total" },
    "pf.fPxLater": { en: "we'll fetch the price within 15 minutes", pt: "o preço entra em até 15 minutos" },
    "pf.fNotCode": { en: "We didn't recognize this ticker. Examples: PETR4, HGLG11, AAPL, BTC, USD (dollar), SAP.DE", pt: "Não reconhecemos esse código. Exemplos: PETR4, HGLG11, AAPL, BTC, USD (dólar), SAP.DE" },
    "pf.fBadQty": { en: "Enter how many units you have.", pt: "Informe quantas unidades você tem." },
    "pf.fBadPx": { en: "Enter your average price, or uncheck the option to use today's price.", pt: "Informe seu preço médio, ou desmarque a opção para usar o preço de hoje." },
    "pf.fBadRf": { en: "Fill in name, amount and rate.", pt: "Preencha nome, valor aplicado e taxa." },
    "pf.fDateRf": { en: "Investment date", pt: "Data da aplicação" },
    "pf.freeHint": { en: "Just the ticker and quantity — we find the rest. Brazil, US, other markets, crypto, dollars/euros (USD, EUR) and fixed income.", pt: "Só o código e a quantidade — o resto a gente descobre. Brasil, EUA, outros países, cripto, dólar/euro (USD, EUR) e renda fixa." },
    "pf.fEx": { en: "Country / exchange", pt: "País / bolsa" },
    "pf.fExNote": { en: "Type the ticker as it trades on that exchange (e.g. SAP in Germany, 7203 in Japan). Price and currency are picked up automatically; quantity × price is converted to your portfolio currency. Can't find it? Choose “Other exchange” and type the Yahoo Finance code.", pt: "Digite o código como é negociado naquela bolsa (ex.: SAP na Alemanha, 7203 no Japão). Preço e moeda entram sozinhos; quantidade × preço é convertido para a moeda da sua carteira. Não achou? Escolha “Outra bolsa” e digite o código do Yahoo Finance." },
    "pf.showAll": { en: "Show all {n} positions", pt: "Ver todas as {n} posições" },
    "pf.showLess": { en: "Show fewer", pt: "Mostrar menos" },
    "pf.freeNote": { en: "Positions outside Seven7 strategies: no signal from us — they enter your risk analysis (volatility, drawdown, frontier, HRP). Prices update daily; fixed income accrues by its index/rate.", pt: "Posições fora das estratégias Seven7: não damos sinal — elas entram na sua análise de risco (volatilidade, drawdown, fronteira, HRP). Preços atualizam diariamente; renda fixa rende pelo indexador/taxa." },
    "pf.fType": { en: "Type", pt: "Tipo" },
    "pf.fCode": { en: "Ticker or name", pt: "Código ou nome" },
    "pf.fCodePh": { en: "PETR4, Apple, Bitcoin, Banco do Brasil…", pt: "PETR4, Banco do Brasil, Apple, bitcoin, dólar…" },
    "pf.fSug": { en: "Did you mean:", pt: "Você quis dizer:" },
    "pf.fIsRf": { en: "\"{n}\" is fixed income: fill in the amount and the rate below.", pt: "\"{n}\" é renda fixa: preencha abaixo quanto investiu e a taxa." },
    "pf.fQty": { en: "Quantity", pt: "Quantidade" },
    "pf.fPrice": { en: "Average price", pt: "Preço médio" },
    "pf.fDate": { en: "Date", pt: "Data" },
    "pf.fName": { en: "Name (e.g. CDB Bank X)", pt: "Nome (ex.: CDB Banco X)" },
    "pf.fInvested": { en: "Amount invested", pt: "Valor aplicado" },
    "pf.fIndex": { en: "Index", pt: "Indexador" },
    "pf.fRate": { en: "Rate", pt: "Taxa" },
    "pf.fRateH": { en: "CDI/Selic: % of the index · IPCA: real rate % p.a. · fixed/Treasury: % p.a.", pt: "CDI/Selic: % do índice · IPCA: taxa real % a.a. · pré/Treasury: % a.a." },
    "pf.fMat": { en: "Maturity", pt: "Vencimento" },
    "pf.fCcy": { en: "Currency", pt: "Moeda" },
    "pf.fAdd": { en: "Add to portfolio", pt: "Adicionar ao portfólio" },
    "pf.fBad": { en: "Fill in the fields correctly.", pt: "Preencha os campos corretamente." },
    "pf.fMig": { en: "This type of asset is not enabled yet (database update pending).", pt: "Este tipo de ativo ainda não está habilitado (atualização do banco pendente)." },
    "hrp.working": { en: "Adjusting…", pt: "Ajustando…" },
    "hrp.adjust": { en: "Adjust", pt: "Ajustar" },
    "hg.opCapT": { en: "With the money already in the portfolio", pt: "Com o dinheiro que já está na carteira" },
    "hg.opCapS": { en: "Moves {v} from your stocks in this market into {tk}, at today's prices. The portfolio total does not change.", pt: "Passa {v} das suas ações deste mercado para o {tk}, ao preço de hoje. O total da carteira não muda." },
    "hg.opCapRed": { en: "Moves {v} from {tk} back to your stocks in this market, at today's prices. The total does not change.", pt: "Devolve {v} do {tk} para as suas ações deste mercado, ao preço de hoje. O total não muda." },
    "hg.opCapS2": { en: "Moves {v} from your {mkt} stocks (not the Markov 3 ones) into {tk}, so {tk} becomes {pct}% of your {mkt} part. The total does not change.", pt: "Passa {v} das suas ações {mkt} (menos as do Markov 3) para o {tk}, para o {tk} virar {pct}% da sua parte {mkt}. O total não muda." },
    "hg.opCapRed2": { en: "Sells {v} of {tk} and returns it to your {mkt} stocks, so {tk} goes back to {pct}% of your {mkt} part. The total does not change.", pt: "Vende {v} do {tk} e devolve para as suas ações {mkt}, para o {tk} voltar a {pct}% da sua parte {mkt}. O total não muda." },
    "hg.opNovoT": { en: "Adding new money", pt: "Colocando dinheiro novo" },
    "hg.opNovoS": { en: "Buys {v} of {tk} with new money; nothing is sold.", pt: "Compra {v} de {tk} com dinheiro novo; nada é vendido." },
    "hg.opNovoS2": { en: "Buys {v} of {tk} with new money; nothing is sold. Then {tk} becomes {pct}% of your {mkt} part.", pt: "Compra {v} de {tk} com dinheiro novo; nada é vendido. Assim o {tk} vira {pct}% da sua parte {mkt}." },
    "hg.daParte": { en: "{pct}% of your {mkt} part ({v})", pt: "{pct}% da sua parte {mkt} ({v})" },
    "hg.parteUS": { en: "US", pt: "EUA" },
    "hg.parteBR": { en: "Brazil", pt: "Brasil" },
    "hg.semMercado": { en: "You have no {mkt} stocks or ETFs: {tk} protects only that part of the portfolio.", pt: "Você não tem ações nem ETFs {mkt}: o {tk} protege só essa parte da carteira." },
    "hg.btnCap": { en: "Adjust {tk} to {pct}% with current capital", pt: "Ajustar {tk} para {pct}% com o capital atual" },
    "hg.btnNovo": { en: "Buy {v} with new money", pt: "Comprar {v} com dinheiro novo" },
    "hg.feito": { en: "{tk} adjusted. Place the trades at your broker.", pt: "{tk} ajustado. Agora faça as operações na sua corretora." },
    "hg.feitoNota": { en: "{tk} adjusted. Score {n0} → {n1}. Place the trades at your broker.", pt: "{tk} ajustado. Nota {n0} → {n1}. Agora faça as operações na sua corretora." },
    "hg.semGrupo": { en: "There are no other assets to fund this adjustment. Use the new-money option.", pt: "Não há outros ativos para financiar o ajuste. Use a opção com dinheiro novo." },
    "hrp.doneOne": { en: "{a} adjusted to the HRP weight using money already in the portfolio. Score {n0} → {n1}. Now place the trades at your broker.", pt: "{a} ajustado ao peso do HRP com o dinheiro que já está na carteira. Nota {n0} → {n1}. Agora faça as operações na sua corretora." },
    "hrp.doneOneLater": { en: "{a} adjusted to the HRP weight using money already in the portfolio. The new score arrives within 15 minutes.", pt: "{a} ajustado ao peso do HRP com o dinheiro que já está na carteira. A nota nova chega em até 15 minutos." },
    "hrp.done": { en: "Done: portfolio on the HRP weights, same total. Score {n0} → {n1}. Now place the trades at your broker.", pt: "Pronto: carteira nos pesos do HRP, com o mesmo total. Nota {n0} → {n1}. Agora faça as compras e vendas na sua corretora." },
    "hrp.doneLater": { en: "Done: {n} positions adjusted. Some asset is outside the instant engine, so the new score arrives within 15 minutes.", pt: "Pronto: {n} posições ajustadas. Algum ativo está fora do cálculo instantâneo, então a nota nova chega em até 15 minutos." },
    "hrp.preview": { en: "Sign in to apply it to your portfolio.", pt: "Entre na sua conta para aplicar na sua carteira." },
    "hrp.pendente": { en: "The previous adjustment was already applied at {h}. These suggestions are from before it; the new analysis arrives within 15 minutes. Adjust again only after it.", pt: "O ajuste anterior já foi aplicado às {h}. As sugestões na tela são de antes dele; a análise nova chega em até 15 minutos. Ajuste de novo só depois dela." },
    "pf.fOk": { en: "Added ✓ — your score is recalculated within 15 minutes on weekdays (weekends: at 7 pm).", pt: "Adicionado ✓ — a nota é recalculada em até 15 minutos nos dias úteis (fim de semana: às 19:00)." },
    "pf.tAcaoBr": { en: "Brazilian stock / ETF (B3)", pt: "Ação / ETF Brasil (B3)" },
    "pf.tFii": { en: "Real estate fund (FII)", pt: "Fundo imobiliário (FII)" },
    "pf.tAcaoUs": { en: "US stock / ETF", pt: "Ação / ETF EUA" },
    "pf.tCripto": { en: "Crypto", pt: "Cripto" },
    "pf.tRfBr": { en: "Brazilian fixed income (CDB, Tesouro, LCI…)", pt: "Renda fixa Brasil (CDB, Tesouro, LCI…)" },
    "pf.tRfUs": { en: "US fixed income (Treasury, T-bill)", pt: "Renda fixa EUA (Treasury, T-bill)" },
    "pf.tOutro": { en: "Stock / ETF from another country", pt: "Ação / ETF de outro país" },
    "pf.stratFree": { en: "Free", pt: "Livres" },
    "pf.free": { en: "FREE", pt: "LIVRE" },
    "pf.noSignal": { en: "NO SIGNAL", pt: "SEM SINAL" },
    "pf.quantH": { en: "Quant analysis of your portfolio", pt: "Análise quant do seu portfólio" },
    "pf.quantSub": { en: "Everything you hold — Seven7 strategies and free positions — consolidated in your currency.", pt: "Tudo o que você tem — estratégias Seven7 e posições livres — consolidado na sua moeda." },
    "pf.save": { en: "Save", pt: "Salvar" },
    "pf.export": { en: "Download spreadsheet (Excel)", pt: "Baixar planilha (Excel)" },
    "pf.saved": { en: "Saved ✓ (metrics update at the next daily run)", pt: "Salvo ✓ (as métricas atualizam no próximo ciclo diário)" },
    "pf.value": { en: "Portfolio value", pt: "Valor do portfólio" },
    "pf.return": { en: "Total return", pt: "Retorno total" },
    "pf.win": { en: "Win rate", pt: "Taxa de acerto" },
    "pf.dd": { en: "Max drawdown", pt: "Queda máxima" },
    "pf.drag": { en: "Vol drag", pt: "Vol drag" },
    "pf.beta": { en: "Beta", pt: "Beta" },
    "pf.clearPos": { en: "Clear positions", pt: "Zerar posições" },
    "pf.resetAll": { en: "Reset portfolio", pt: "Zerar portfólio" },
    "pf.clearConfirm": { en: "Remove ALL {n} positions? Your deposit is kept. This cannot be undone.", pt: "Remover TODAS as {n} posições? O depósito é mantido. Isso não pode ser desfeito." },
    "pf.resetConfirm": { en: "Full reset: remove all positions, clear history, and reset the deposit to the default. This cannot be undone. Continue?", pt: "Reinício total: remove todas as posições, limpa o histórico e volta o depósito ao padrão. Isso não pode ser desfeito. Continuar?" },
    "pf.frozenNote": { en: "Positions cleared — the metrics below are kept from your portfolio history. Use “Reset portfolio” to zero everything.", pt: "Posições zeradas — as métricas abaixo são mantidas do histórico do portfólio. Use “Zerar portfólio” para zerar tudo." },
    "pf.noOpenPos": { en: "No open positions.", pt: "Nenhuma posição aberta." },
    "beta.title": { en: "Portfolio protection", pt: "Proteção da carteira" },
    "beta.sub": { en: "Reduce how much your portfolio moves with this market using {tk}, the Seven7 Complete protection asset.", pt: "Reduza o quanto sua carteira oscila junto com este mercado usando o {tk}, o ativo de proteção do Seven7 Completo." },
    "beta.mktUS": { en: "US stocks", pt: "ações americanas" },
    "beta.mktBR": { en: "Brazilian stocks", pt: "ações brasileiras" },
    "beta.net": { en: "Market sensitivity now", pt: "Sensibilidade ao mercado hoje" },
    "beta.book": { en: "Stocks only", pt: "Só as ações" },
    "beta.kmlm": { en: "KMLM β", pt: "β do KMLM" },
    "beta.curk": { en: "In protection ({tk})", pt: "Em proteção ({tk})" },
    "beta.neutro": { en: "Full (0)", pt: "Total (0)" },
    "beta.half": { en: "Half", pt: "Metade" },
    "beta.moderate": { en: "Light", pt: "Leve" },
    "beta.custom": { en: "Custom", pt: "Personalizado" },
    "beta.noteUS": { en: "KMLM moves only slightly against the market (≈ {b}), so full protection needs a large slice of it. Measured over 5 years, updated daily.", pt: "O KMLM anda só um pouco contra o mercado (≈ {b}), então proteção total exige uma fatia grande dele. Medido em 5 anos, atualizado todo dia." },
    "beta.noteBR": { en: "DOLA11 (US dollar futures) tends to rise when the Brazilian market falls (≈ {b}). Measured since it started trading in Sep/2025, updated daily.", pt: "O DOLA11 (dólar futuro) costuma subir quando a bolsa brasileira cai (≈ {b}). Medido desde o início das negociações, em set/2025, atualizado todo dia." },
    "beta.recLine": { en: "To reach <b>{b}</b>: {tk} should be <b>{pct}%</b> of the portfolio (stocks ~{eq}%).", pt: "Para chegar a <b>{b}</b>: o {tk} deve ser <b>{pct}%</b> da carteira (ações ~{eq}%)." },
    "beta.addLine": { en: "Add {d} percentage points of {tk}.", pt: "Adicionar {d} pontos percentuais de {tk}." },
    "beta.trimLine": { en: "Trim {d} percentage points of {tk}.", pt: "Reduzir {d} pontos percentuais de {tk}." },
    "beta.onTarget": { en: "Already at target.", pt: "Já está no alvo." },
    "beta.aggressive": { en: "Aggressive: this {tk} weight heavily dilutes the strategy's return.", pt: "Agressivo: esse peso de {tk} dilui muito o retorno da estratégia." },
    "beta.apply": { en: "Set {tk} to {pct}%", pt: "Definir {tk} em {pct}%" },
    "beta.applyConfirm": { en: "Set your {tk} position to {pct}% of the portfolio? (Trim your equity positions to make room.)", pt: "Definir a posição de {tk} em {pct}% da carteira? (Reduza as posições de ações para abrir espaço.)" },
    "beta.applied": { en: "{tk} updated.", pt: "{tk} atualizado." },
    "beta.noPrice": { en: "{tk} price unavailable. Try again after the daily update.", pt: "Preço do {tk} indisponível. Tente de novo depois da atualização diária." },
    "pf.open": { en: "Open positions", pt: "Posições abertas" },
    "pf.you": { en: "You", pt: "Você" },
    "pf.chart": { en: "You vs Buy & Hold (SPY · BOVA11)", pt: "Você vs Buy & Hold (SPY · BOVA11)" },
    "pf.added": { en: "Added", pt: "Adicionado" },
    "pf.alloc": { en: "% portfolio", pt: "% carteira" },
    "pf.current": { en: "Current", pt: "Atual" },
    "pf.pl": { en: "P&L", pt: "Resultado" },
    "pf.won": { en: "WON", pt: "GANHOU" },
    "pf.lost": { en: "LOST", pt: "PERDEU" },
    "pf.openst": { en: "OPEN", pt: "ABERTA" },
    "pf.pending": { en: "BUY STOP", pt: "ORDEM BUY STOP" },
    "pf.remove": { en: "Remove", pt: "Remover" },
    "pf.sell": { en: "Sell", pt: "Vender" },
    "pf.sellT": { en: "Sell", pt: "Vender" },
    "pf.redeemT": { en: "Redeem", pt: "Resgatar" },
    "pf.sellQty": { en: "Quantity to sell", pt: "Quantidade a vender" },
    "pf.sellHave": { en: "you have", pt: "você tem" },
    "pf.sellAll": { en: "All", pt: "Tudo" },
    "pf.sellPx": { en: "Sale price", pt: "Preço de venda" },
    "pf.sellVal": { en: "Amount to redeem", pt: "Valor a resgatar" },
    "pf.sellDate": { en: "Sale date", pt: "Data da venda" },
    "pf.sellGo": { en: "Confirm sale", pt: "Confirmar venda" },
    "pf.redeemGo": { en: "Confirm redemption", pt: "Confirmar resgate" },
    "pf.sellPrev": { en: "You receive {v} · realized result {r} ({p})", pt: "Você recebe {v} · resultado realizado {r} ({p})" },
    "pf.sellBadQ": { en: "Enter a quantity greater than zero and up to what you have.", pt: "Informe uma quantidade maior que zero e até o que você tem." },
    "pf.sellBadP": { en: "Enter the sale price.", pt: "Informe o preço de venda." },
    "pf.sellBadV": { en: "Enter an amount greater than zero and up to the current value.", pt: "Informe um valor maior que zero e até o valor atual." },
    "pf.sellBadD": { en: "The sale date can't be before the purchase date.", pt: "A data da venda não pode ser antes da data da compra." },
    "pf.sellPxLoad": { en: "fetching the close of that day…", pt: "buscando o fechamento desse dia…" },
    "pf.sold": { en: "SOLD", pt: "VENDIDA" },
    "pf.removeConfirm": { en: "Remove {tk} from your portfolio?", pt: "Remover {tk} do seu portfólio?" },
    "pf.more": { en: "More options", pt: "Mais opções" },
    "pf.clearPosD": { en: "Removes every position; keeps your deposit and history.", pt: "Remove todas as posições; mantém o depósito e o histórico." },
    "pf.resetAllD": { en: "Starts from scratch: positions, history and deposit.", pt: "Começa do zero: posições, histórico e depósito." },
    "pf.valueH": { en: "value today", pt: "valor de hoje" },
    "pf.returnH": { en: "since your first trade", pt: "desde a primeira operação" },
    "pf.winH": { en: "of trades closed in profit", pt: "das operações fecharam no lucro" },
    "pf.ddH": { en: "biggest fall from a peak", pt: "maior queda a partir de um topo" },
    "pf.openH": { en: "trades running now", pt: "operações em andamento" },
    "pf.tech": { en: "Technical", pt: "Técnico" },
    "pf.dragH": { en: "return lost to bumpiness", pt: "retorno perdido pelas oscilações" },
    "pf.betaH": { en: "1.0 = moves like the market", pt: "1,0 = oscila igual ao mercado" },
    "beta.explain": { en: "1.0 = your portfolio rises and falls like the market · 0 = it no longer depends on the market.", pt: "1,0 = sua carteira sobe e cai igual ao mercado · 0 = ela deixa de depender do mercado." },
    "beta.ask": { en: "How much protection do you want?", pt: "Quanta proteção você quer?" },
    "beta.target": { en: "Target", pt: "Alvo" },
    "pf.computing": { en: "Full metrics (drawdown, vol drag, benchmark curve) are computed daily — they'll appear after the next update.", pt: "As métricas completas (drawdown, vol drag, curva comparativa) são calculadas diariamente — aparecem após a próxima atualização." },
    "pf.curveSoon": { en: "Drawdown, vol drag and the benchmark curve for this view are computed daily — they appear after the next update.", pt: "O drawdown, o vol drag e a curva comparativa desta visão são calculados diariamente — aparecem após a próxima atualização." },
    "pf.stratAll": { en: "Combined", pt: "Conjunto" },
    "pf.stratPo3": { en: "Markov 3", pt: "Markov 3" },
    "pf.stratDiv": { en: "Dividends", pt: "Dividendos" },
    "pf.emptyT": { en: "Your portfolio is empty", pt: "Seu portfólio está vazio" },
    "pf.emptyS": { en: "Add a signal to your portfolio to track it — deposit, allocation, P&L, drawdown, all vs SPY & BOVA11.", pt: "Adicione um sinal ao portfólio para acompanhar — depósito, alocação, resultado, drawdown, tudo vs SPY e BOVA11." },
    "pf.emptyCta": { en: "Go to Signals", pt: "Ir para Sinais" },
    "rep.month": { en: "Month", pt: "Mês" },
    "rep.trades": { en: "Trades", pt: "Operações" },
    "rep.win": { en: "Win rate", pt: "Acerto" },
    "rep.avg": { en: "Avg result", pt: "Resultado médio" },
    "rep.trend": { en: "Trend", pt: "Tendência" },
    "hg.ddRed": { en: "max drawdown reduction", pt: "redução do drawdown máximo" },
    "hg.worst": { en: "worst year (12 months)", pt: "pior ano (12 meses)" },
    "hg.sharpe": { en: "Sharpe (risk × return)", pt: "Sharpe (risco × retorno)" },
    "hg.metric": { en: "Metric", pt: "Métrica" },
    "hg.years": { en: "years", pt: "anos" },
    "hg.without": { en: "Without hedge", pt: "Sem hedge" },
    "hg.with": { en: "With hedge", pt: "Com hedge" },
    "hg.rMaxdd": { en: "Max drawdown", pt: "Max drawdown" },
    "hg.rWorst": { en: "Worst year", pt: "Pior ano" },
    "hg.rSharpe": { en: "Sharpe", pt: "Sharpe" },
    "hg.rVol": { en: "Annual volatility", pt: "Volatilidade anual" },
    "hg.rCagr": { en: "CAGR", pt: "CAGR" },
    "hg.eliteT": { en: "The asset is for Seven7 Complete members", pt: "O ativo é dos assinantes do Seven7 Completo" },
    "hg.eliteS": { en: "{base}% of capital in protection at all times, raised to {stress}% under stress. Seven7 Complete members get which asset it is and the signal to switch.", pt: "{base}% do capital em proteção sempre, elevado a {stress}% em estresse. Assinantes do Seven7 Completo recebem qual é o ativo e o sinal de quando alternar." },
    "hg.mktUS": { en: "US stocks", pt: "Ações americanas" },
    "hg.mktBR": { en: "Brazilian stocks", pt: "Ações brasileiras" },
    "hg.noteBR": { en: "Measured over {years} year, since the Brazilian protection asset started trading ({desde}). Short window: the numbers get more reliable over time. Correlation to the portfolio: {corr}.", pt: "Avaliado em {years} ano, desde que o ativo de proteção brasileiro começou a ser negociado ({desde}). Janela curta: os números ficam mais confiáveis com o tempo. Correlação com a carteira: {corr}." },
    "hg.eliteCta": { en: "See Seven7 Complete", pt: "Ver o Seven7 Completo" },
    "hg.note": { en: "Measured over {years} years — a window that includes the 2022 stress. Correlation to the portfolio: {corr}.", pt: "Avaliado ao longo de {years} anos — janela que inclui o estresse de 2022. Correlação com a carteira: {corr}." },
    // cherry on top (mistério — mecanismo oculto, só métricas)
    "cc.kicker": { en: "THE CHERRY ON TOP", pt: "A CEREJA DO BOLO" },
    "cc.h2": { en: "The cherry on top.", pt: "A cereja do bolo." },
    "cc.sub": { en: "An exclusive subscriber layer lifts every metric that matters — more return, better risk-adjusted — on the very same trades, with no extra risk. What it is stays with subscribers. The numbers don't.", pt: "Uma camada exclusiva dos assinantes eleva cada métrica que importa — mais retorno, melhor risco-retorno — nas mesmas operações, sem risco a mais. O que é fica para os assinantes. Os números, não." },
    "cc.hCagr": { en: "extra CAGR / year", pt: "CAGR extra / ano" },
    "cc.hSharpe": { en: "Sharpe (risk × return)", pt: "Sharpe (risco × retorno)" },
    "cc.hSortino": { en: "Sortino (downside risk)", pt: "Sortino (risco de queda)" },
    "cc.hPrem": { en: "extra return / trade", pt: "retorno extra / operação" },
    "cc.metric": { en: "Metric (10 years)", pt: "Métrica (10 anos)" },
    "cc.stocks": { en: "Stocks only", pt: "Só ações" },
    "cc.withcc": { en: "+ The cherry", pt: "+ A cereja" },
    "cc.rCagr": { en: "CAGR", pt: "CAGR" },
    "cc.rSharpe": { en: "Sharpe", pt: "Sharpe" },
    "cc.rSortino": { en: "Sortino", pt: "Sortino" },
    "cc.rMaxdd": { en: "Max drawdown", pt: "Max drawdown" },
    "cc.eliteT": { en: "The cherry is for subscribers", pt: "A cereja é exclusiva dos assinantes" },
    "cc.eliteS": { en: "Same trades, no extra risk taken — just a bigger result. Subscribers get the full recipe and the live signal.", pt: "As mesmas operações, sem risco a mais — só um resultado maior. Assinantes recebem a receita completa e o sinal ao vivo." },
    "cc.eliteCta": { en: "Get Seven7 Complete", pt: "Assinar o Seven7 Completo" },
    "cc.note": { en: "These figures are modeled and conservative, over 10 years of real prices — to be validated live. The recipe is revealed to subscribers.", pt: "Números modelados e conservadores, sobre 10 anos de preços reais — a validar ao vivo. A receita é revelada aos assinantes." },
    // home teaser
    "cherry.teaserH": { en: "There's a cherry on top.", pt: "Tem uma cereja no bolo." },
    "cherry.teaserSub": { en: "A subscriber-only layer that lifts every number — on the same trades, no extra risk. See the difference.", pt: "Uma camada só dos assinantes que eleva cada número — nas mesmas operações, sem risco a mais. Veja a diferença." },
    "cherry.teaserCta": { en: "See the cherry →", pt: "Ver a cereja →" },
    "tick.buy": { en: "BUY", pt: "COMPRA" },
    "tick.live": { en: "LIVE", pt: "AO VIVO" },
    "book.us": { en: "US · S&P 100", pt: "EUA · S&P 100" },
    "book.br": { en: "Brazil · Ibovespa", pt: "Brasil · Ibovespa" },
    "book.global": { en: "🌐 Global 50/50", pt: "🌐 Global 50/50" },
    "perf.markov3": { en: "Markov 3", pt: "Markov 3" },
    "perf.dividends": { en: "Dividends", pt: "Dividendos" },
    "perf.portfolio": { en: "Portfolio 50/50", pt: "Carteira 50/50" },
    "perf.markov3D": { en: "The systematic breakout strategy — stop, target, regime filter and tail hedge. Combined US + Brazil portfolio: how much each $1 became in 10 years.", pt: "A estratégia sistemática de rompimento — stop, alvo, filtro de regime e hedge de cauda. Carteira combinada EUA + Brasil: quanto cada R$1 virou em 10 anos." },
    "perf.dividendsD": { en: "Dividend payers bought only in the buy zone, every dividend reinvested — never sold. US + Brazil, 50/50: how much each $1 became.", pt: "Pagadoras de dividendos compradas só na zona de compra, cada provento reinvestido — nunca vende. EUA + Brasil, 50/50: quanto cada R$1 virou." },
    "perf.portfolioD": { en: "50% Markov 3 + 50% Dividends, rebalanced daily. The blend lifts return per unit of risk and cuts the dividend book's drawdown.", pt: "50% Markov 3 + 50% Dividendos, rebalanceado diariamente. O blend eleva o retorno por risco e corta o drawdown do livro de dividendos." },
    "disclaimer": { en: "Simulated results over 10 years of real data. A mostly-bull-market window; the Sharpe is optimistic. Software and market information — not investment advice. Past performance does not guarantee future results.", pt: "Resultados simulados sobre 10 anos de dados reais. Janela majoritariamente de bull market; o Sharpe é otimista. Software e informação de mercado — não é recomendação de investimento. Rentabilidade passada não garante resultado futuro." },
    "footer.copy": { en: "© 2026 Seven7 · Quantified Investing. All rights reserved.", pt: "© 2026 Seven7 · Investimentos Quantificados. Todos os direitos reservados." },
    // auth
    "auth.login.title": { en: "Log in", pt: "Entrar" },
    "auth.login.sub": { en: "Access your portfolio, the Terminal and your desk.", pt: "Acesse sua carteira, o Terminal e a sua mesa." },
    "auth.email": { en: "Email", pt: "E-mail" },
    "auth.password": { en: "Password", pt: "Senha" },
    "auth.login.submit": { en: "Log in", pt: "Entrar" },
    "auth.login.no": { en: "Don't have an account?", pt: "Não tem conta?" },
    "auth.login.signup": { en: "Create one", pt: "Criar conta" },
    "auth.register.title": { en: "Create your account", pt: "Crie sua conta" },
    "auth.register.sub": { en: "Free forever: saved portfolio, daily quant, Terminal and Tools. You also get a 7-day trial of the strategies — no card.", pt: "Grátis para sempre: carteira salva, quantificação diária, Terminal e Ferramentas. Você ainda ganha 7 dias de teste das estratégias — sem cartão." },
    "auth.name": { en: "Full name", pt: "Nome completo" },
    "auth.register.submit": { en: "Create account", pt: "Criar conta" },
    "auth.register.have": { en: "Already have an account?", pt: "Já tem conta?" },
    "auth.register.login": { en: "Log in", pt: "Entrar" },
    "auth.soon": { en: "Accounts are launching soon — we saved your interest. We'll email you the moment sign-ups open.", pt: "As contas estão sendo lançadas — registramos seu interesse. Avisaremos por e-mail assim que abrir." },
    "auth.checkEmail": { en: "Account created! Your 7-day free trial of Seven7 Complete is on. Confirm your email, then log in.", pt: "Conta criada! Seu teste grátis de 7 dias do Seven7 Completo já está liberado. Confirme o e-mail e depois é só entrar." },
    "trial.tag": { en: "TRIAL", pt: "TESTE" },
    "pix.pay": { en: "Pay with Pix", pt: "Pagar com Pix" },
    "pix.subM": { en: "One Pix = 30 days of access. Renew when it's due.", pt: "Um Pix = 30 dias de acesso. Você renova quando vencer." },
    "pix.subA": { en: "One Pix = 12 months of access (same date next year).", pt: "Um Pix = 12 meses de acesso (mesma data no ano seguinte)." },
    "pix.limitNote": { en: "Pix is capped at R$ 3,000 per payment — this plan is card-only.", pt: "O Pix tem limite de R$ 3.000 por pagamento — este plano é só no cartão." },
    "pix.opening": { en: "Opening Pix…", pt: "Abrindo o Pix…" },
    "pix.err": { en: "Couldn't open the Pix payment. Try again in a moment.", pt: "Não deu para abrir o pagamento Pix. Tente de novo em instantes." },
    "pix.renew": { en: "Renew with Pix", pt: "Renovar com Pix" },
    "pix.renewAcct": { en: "Renew with Pix · {p} {c}", pt: "Renovar com Pix · {p} {c}" },
    "pix.renewHint": { en: "Paying early adds to the current due date — you don't lose days.", pt: "Pagar antes do vencimento soma ao prazo atual — você não perde dias." },
    "pix.bar": { en: "Your plan (Pix) is due in <b>{n} days</b> ({d}).", pt: "Seu plano (Pix) vence em <b>{n} dias</b> ({d})." },
    "pix.barLast": { en: "Your plan (Pix) is <b>due tomorrow</b>.", pt: "Seu plano (Pix) <b>vence amanhã</b>." },
    "pix.barGrace": { en: "Your plan was due on {d}. Renew by <b>{g}</b> to keep access.", pt: "Seu plano venceu em {d}. Renove até <b>{g}</b> para não perder o acesso." },
    "pix.barEnded": { en: "Your plan (Pix) expired on {d}. Renew to unlock it again.", pt: "Seu plano (Pix) venceu em {d}. Renove para liberar de novo." },
    "pix.statusOn": { en: "Paid with Pix ({c}) until {d} ({n} day(s) left)", pt: "Pago com Pix ({c}) até {d} (faltam {n} dia(s))" },
    "pix.statusGrace": { en: "Pix plan due on {d} — renew within the grace period", pt: "Plano Pix venceu em {d} — renove dentro da tolerância" },
    "pix.statusOff": { en: "Pix plan expired on {d}", pt: "Plano Pix vencido em {d}" },
    "pix.waiting": { en: "Payment received! Access is unlocked as soon as the bank confirms the Pix (usually seconds). This page updates by itself.", pt: "Pagamento recebido! O acesso é liberado assim que o banco confirmar o Pix (normalmente em segundos). Esta página se atualiza sozinha." },
    "pix.ended": { en: "Your Pix plan expired. Renew to unlock the members area again.", pt: "Seu plano Pix venceu. Renove para liberar a área de membros de novo." },
    "trial.bar": { en: "Free trial of Seven7 Complete: <b>{n} day(s) left</b>. The quant platform stays free forever.", pt: "Teste grátis do Seven7 Completo: <b>faltam {n} dia(s)</b>. A plataforma quant é grátis para sempre." },
    "trial.barLast": { en: "Your free trial <b>ends today</b>.", pt: "Seu teste grátis <b>termina hoje</b>." },
    "trial.barEnded": { en: "Your strategies trial has ended — the quant platform is still free. Subscribe to get the signals back.", pt: "Seu teste das estratégias terminou — a plataforma quant continua grátis. Assine para voltar a ver os sinais." },
    "trial.cta": { en: "Subscribe", pt: "Assinar" },
    "trial.statusOn": { en: "Free trial until {d} ({n} day(s) left)", pt: "Teste grátis até {d} (faltam {n} dia(s))" },
    "trial.statusOff": { en: "Free trial ended on {d}", pt: "Teste grátis encerrado em {d}" },
    "trial.ended": { en: "Your 7-day strategies trial has ended. Your portfolio quant, the Terminal and the Tools remain free — subscribe to unlock the strategies again.", pt: "Seu teste de 7 dias das estratégias terminou. A quantificação da carteira, o Terminal e as Ferramentas continuam grátis — assine para liberar as estratégias de novo." },
    "auth.captcha": { en: "Wait a second for the security check below to finish, then try again.", pt: "Aguarde um instante a verificação de segurança abaixo terminar e tente de novo." },
    "auth.pwShort": { en: "Use at least 8 characters for your password.", pt: "Use pelo menos 8 caracteres na senha." },
    "auth.loginOk": { en: "Logged in. Welcome back!", pt: "Login feito. Bem-vindo de volta!" },
    "auth.err": { en: "Couldn't complete: {msg}", pt: "Não deu certo: {msg}" },
    "auth.logout": { en: "Log out", pt: "Sair" },
    "auth.unavailable": { en: "Sign-in is temporarily unavailable. Please try again shortly.", pt: "O acesso está temporariamente indisponível. Tente novamente em instantes." },
    "acct.kicker": { en: "ACCOUNT", pt: "CONTA" },
    "acct.title": { en: "Your account", pt: "Sua conta" },
    "acct.name": { en: "Name", pt: "Nome" },
    "acct.email": { en: "Email", pt: "E-mail" },
    "acct.plan": { en: "Plan", pt: "Plano" },
    "acct.status": { en: "Status", pt: "Situação" },
    "acct.free": { en: "Free", pt: "Grátis" },
    "acct.active": { en: "Active subscriber", pt: "Assinante ativo" },
    "acct.inactive": { en: "No active subscription", pt: "Sem assinatura ativa" },
    "acct.upsell": { en: "Unlock the live signal levels, the hedge asset and the optional income layer.", pt: "Libere os níveis dos sinais ao vivo, o ativo do hedge e a camada de renda opcional." },
    "acct.subscribe": { en: "See plans", pt: "Ver planos" },
    "acct.manage": { en: "Manage subscription", pt: "Gerenciar assinatura" },
    "acct.needLogin": { en: "You're not logged in", pt: "Você não está logado" },
    "acct.needLoginSub": { en: "Log in to see your account and subscription.", pt: "Entre para ver sua conta e assinatura." },
    "acct.redeemH": { en: "Redeem a code", pt: "Resgatar um código" },
    "acct.redeemSub": { en: "Got a code from @seven7_quant on Instagram? Enter it below.", pt: "Recebeu um código do @seven7_quant no Instagram? Digite abaixo." },
    "acct.redeemPh": { en: "e.g. IG-XXXX-XXXX", pt: "ex.: IG-XXXX-XXXX" },
    "acct.redeemBtn": { en: "Redeem", pt: "Resgatar" },
    "acct.redeemOkEl": { en: "Done! Your account is now {p}{v}.", pt: "Pronto! Sua conta agora é {p}{v}." },
    "acct.redeemErrInvalid": { en: "That code isn't valid.", pt: "Esse código não é válido." },
    "acct.redeemErrUsed": { en: "This code has already been redeemed.", pt: "Esse código já foi resgatado." },
    "acct.redeemErrUsedYou": { en: "You've already redeemed this code.", pt: "Você já resgatou esse código." },
    "acct.redeemErrGeneric": { en: "Couldn't redeem the code. Try again.", pt: "Não foi possível resgatar o código. Tente de novo." },
    "auth.orTrial": { en: "or start a free trial", pt: "ou comece um teste grátis" },
    "page.plans.trial": { en: "Paid plans include a 7-day free trial · cancel anytime", pt: "Planos pagos incluem teste grátis de 7 dias · cancele quando quiser" },
  };

  /* ---------------- plans (USD) ---------------- */
  const PLANS = [
    {
      tier: "PRO", nome: { en: "Seven7 Complete", pt: "Seven7 Completo" }, monthly: 29, disc: 0.20, featured: true,
      badge: { en: "FULL ACCESS", pt: "ACESSO COMPLETO" },
      cycleFeat: {
        annual: [
          [true, { en: "Automated MT5 robot — trades the signals for you", pt: "Robô automatizado em MT5 — opera os sinais sozinho" }],
        ],
        monthly: [
          [false, { en: "Automated MT5 robot — annual plan only", pt: "Robô automatizado em MT5 — só no plano anual" }],
        ],
      },
      feats: [
        [true, { en: "Markov 3 strategy — US (S&P 100) + Brazil (Ibovespa), live", pt: "Estratégia Markov 3 ao vivo — EUA (S&P 100) + Brasil (Ibovespa)" }],
        [true, { en: "Quantitative day-trade model for the Mini Index (WIN) using interest rates and implied volatility — video + step-by-step PDF", pt: "Modelo Quantitativo Day Trade para o Mini Índice com juros e volatilidade implícita — vídeo + PDF passo a passo" }, "hot"],
        [true, { en: "💰 Both dividend income portfolios (US + Brazil)", pt: "💰 As duas carteiras de renda com dividendos (EUA + Brasil)" }],
        [true, { en: "Exclusive Hedge signal — KMLM (US) and DOLA11 (Brazil) for market stress", pt: "Sinal de Hedge exclusivo — KMLM (EUA) e DOLA11 (Brasil) para o estresse de mercado" }, "hot"],
        [true, { en: "🍒 Optional income layer on the signals, for larger portfolios", pt: "🍒 Camada de renda opcional nos sinais, para carteiras maiores" }],
        [true, { en: "Personal Hedge Fund: every live position of 10 automated strategies, with full rules and AI prompts", pt: "Hedge Fund Pessoal: cada posição ao vivo de 10 estratégias automáticas, com a regra completa e o prompt para a sua IA" }, "hot"],
        [true, { en: "Live positions + watchlist and complete strategy metrics", pt: "Posições ao vivo + watchlist e métricas completas das estratégias" }],
        [true, { en: "Full portfolio spreadsheet in Excel (charts + risk)", pt: "Planilha completa da carteira em Excel (gráficos + risco)" }],
        [true, { en: "YouTube members area — weekly videos & community", pt: "Área de membros no YouTube — vídeos semanais e comunidade" }],
        [true, { en: "Priority support", pt: "Suporte prioritário" }],
      ],
      cta: { en: "Get Seven7 Complete", pt: "Assinar o Seven7 Completo" },
    },
  ];

  /* ---------------- shared chrome ---------------- */
  const MARK_SVG = `<svg viewBox="0 0 44 44" aria-hidden="true"><defs><linearGradient id="s7g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#43d8f6"/><stop offset="1" stop-color="#12a6cf"/></linearGradient></defs><path d="M7 7 H37 V15 H20 V21 H12 V15 H7 Z" fill="url(#s7g)"/><path d="M25 17 H37 L20 40 H9 Z" fill="url(#s7g)"/><path d="M7 7 L20 21 M37 7 L12 21 M25 17 L9 40 M37 17 L20 40" stroke="#06131d" stroke-width="0.9" opacity=".35" fill="none"/><g fill="#8fecfb"><circle cx="7" cy="7" r="1.7"/><circle cx="37" cy="7" r="1.7"/><circle cx="12" cy="21" r="1.7"/><circle cx="25" cy="17" r="1.7"/><circle cx="9" cy="40" r="1.7"/><circle cx="20" cy="40" r="1.7"/></g></svg>`;
  // Ícones de traço (estilo Lucide, ISC) — inline, sem dependência externa
  const ICONS = {
    trend: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
    gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>',
    live: '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>',
    tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1"/>',
    history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
    desk: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
    cpu: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
    receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
    dice: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M16 8h.01M8 8h.01M8 16h.01M16 16h.01M12 12h.01"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    radar: '<path d="M19.07 4.93A10 10 0 0 0 6.99 3.34"/><path d="M4 6h.01"/><path d="M2.29 9.62A10 10 0 1 0 21.31 8.35"/><path d="M16.24 7.76A6 6 0 1 0 8.23 16.67"/><path d="M12 18h.01"/><path d="M17.99 11.66A6 6 0 0 1 15.77 16.67"/><circle cx="12" cy="12" r="2"/><path d="m13.41 10.59 5.66-5.66"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    pulse: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
    sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
    sprout: '<path d="M7 20h10"/><path d="M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"/>',
    rocket: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
    crown: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    down: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
    fall: '<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>',
    layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  };
  const ic = (n, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ""}</svg>`;
  const NAV_HTML = `
    <header class="nav">
      <a class="brand" href="index.html">
        <span class="brand-mark">${MARK_SVG}</span>
        <span class="brand-wrap"><span class="brand-name">Seven7</span><span class="brand-tag" data-i18n="brand.tag"></span></span>
      </a>
      <button class="nav-burger" id="navBurger" aria-label="Menu" aria-expanded="false"><span></span><span></span><span></span></button>
      <div class="nav-collapse" id="navCollapse">
        <nav class="nav-links">
          <a href="index.html#quantificar" data-page="home" style="--tone:var(--c-cyan)">${ic("gauge")}<span data-i18n="nav.quant"></span></a>
          <a href="terminal.html" data-page="terminal" style="--tone:var(--c-amber)">${ic("pulse")}<span data-i18n="nav.terminal"></span></a>
          <a href="ferramentas.html" data-page="tools" style="--tone:var(--c-green)">${ic("target")}<span data-i18n="nav.tools"></span></a>
          <a href="hedge-fund.html" data-page="hedge" style="--tone:var(--c-blue)">${ic("layers")}<span data-i18n="nav.hedge"></span></a>
          <div class="nav-drop" data-pages="performance dividends signals ia">
            <a href="performance.html" class="nav-drop-btn" style="--tone:var(--c-violet)">${ic("trend")}<span data-i18n="nav.strats"></span><span class="nav-caret">▾</span></a>
            <div class="nav-drop-menu">
              <a href="performance.html" data-page="performance">${ic("trend")}<span data-i18n="nav.stratM3"></span></a>
              <a href="dividends.html" data-page="dividends">${ic("coins")}<span data-i18n="nav.dividends"></span></a>
              <a href="signals.html" data-page="signals">${ic("live")}<span data-i18n="nav.signals"></span></a>
              <a href="carteira-ia.html" data-page="ia">${ic("pulse")}<span data-i18n="nav.ia"></span></a>
            </div>
          </div>
          <a href="plans.html" data-page="plans" style="--tone:var(--c-rose)">${ic("tag")}<span data-i18n="nav.plans"></span></a>
        </nav>
        <div class="nav-cta">
          <div class="lang-toggle" id="langToggle">
            <button class="lang-opt" data-lang="en">EN</button>
            <button class="lang-opt" data-lang="pt">PT</button>
          </div>
          <button class="theme-toggle" id="themeToggle" title="Theme" aria-label="Theme">◐</button>
          <span class="nav-auth" id="navAuth">
            <a class="btn btn-ghost" href="login.html" data-i18n="nav.login"></a>
            <a class="btn btn-primary" href="register.html" data-i18n="nav.free"></a>
          </span>
        </div>
      </div>
    </header>`;
  const FOOTER_HTML = `
    <footer class="footer">
      <div class="footer-top">
        <div class="brand"><span class="brand-mark">${MARK_SVG}</span><span class="brand-name">Seven7</span></div>
        <div class="footer-links">
          <a href="index.html#quantificar" data-i18n="nav.quant"></a><a href="terminal.html" data-i18n="nav.terminal"></a><a href="ferramentas.html" data-i18n="nav.tools"></a><a href="aprenda.html" data-i18n="nav.learn"></a><a href="performance.html" data-i18n="nav.perf"></a><a href="performance.html#metrics" data-i18n="nav.metrics"></a><a href="performance.html#replay" data-i18n="card.replayT"></a><a href="dividends.html" data-i18n="nav.dividends"></a><a href="plans.html" data-i18n="nav.plans"></a>
          <a href="terms.html" data-i18n="terms.title"></a><a href="privacy.html" data-i18n="privacy.title"></a><a href="disclosures.html" data-i18n="disc.title"></a>
        </div>
      </div>
      <p class="disclaimer" id="disclaimer"></p>
      <p class="copy" id="copy"></p>
    </footer>`;

  let DATA = null, DIVDATA = null, TRADES = null, BETAS = null, PERFDATA = null;
  function loadPerf(cb) {
    if (PERFDATA) { if (cb) cb(); return; }
    fetch("data/performance.json?d=" + new Date().toISOString().slice(0, 10))
      .then(r => r.json()).then(d => { PERFDATA = d; if (cb) cb(); })
      .catch(() => { PERFDATA = {}; if (cb) cb(); });
  }
  function loadBetas(cb) {
    if (BETAS) { if (cb) cb(); return; }
    fetch("data/betas.json?d=" + new Date().toISOString().slice(0, 10))
      .then(r => r.json()).then(d => { BETAS = d; if (cb) cb(); })
      .catch(() => { BETAS = {}; if (cb) cb(); });
  }
  const betaOf = (mkt, tk) => (BETAS && BETAS[mkt] && BETAS[mkt][tk] != null) ? BETAS[mkt][tk] : null;
  // Dados SÓ-DE-MEMBROS: lidos da tabela member_payloads (RLS). Nunca mais como arquivo público.
  // retorna undefined = ainda não há sessão (não cacheia); null = sem permissão/sem dado.
  async function fetchMemberPayload(key) {
    if (PREVIEW) {   // só localhost: arquivo local (gitignored — nunca publicado)
      try { return await (await fetch(`data/${key}.json?d=${new Date().toISOString().slice(0, 10)}`)).json(); }
      catch (e) { return null; }
    }
    if (!sb || !USER) return undefined;
    try {
      const { data, error } = await sb.from("member_payloads").select("payload").eq("key", key).maybeSingle();
      if (error) throw error;
      return data ? data.payload : null;
    } catch (e) { console.error("member payload", key, e); return null; }
  }
  let FSCORES = null;
  function loadFscores(cb) {
    if (FSCORES) { if (cb) cb(); return; }
    fetchMemberPayload("fscores").then(d => { if (d === undefined) return; FSCORES = d || {}; if (cb) cb(); });
  }
  // --- Fórmula Mágica (Greenblatt) + Conservadora (van Vliet/Blitz): ranks relativos ao mercado ---
  let FORMULAS = null;
  function loadFormulas(cb) {
    if (FORMULAS) { if (cb) cb(); return; }
    fetchMemberPayload("formulas").then(d => { if (d === undefined) return; FORMULAS = d || {}; if (cb) cb(); });
  }
  const formulaOf = (mkt, tk) => (FORMULAS && FORMULAS[mkt] && FORMULAS[mkt][tk]) || null;
  function rankTier(rank, n) {   // rank BAIXO = melhor; topo 1/3 verde, base 1/3 vermelho
    if (!rank || !n) return { txt: "—", cls: "" };
    const cls = rank <= Math.ceil(n / 3) ? "pos" : rank > Math.ceil(2 * n / 3) ? "neg" : "o";
    return { txt: `${rank}/${n}`, cls };
  }
  function magicBadge(mkt, tk) {
    const m = (formulaOf(mkt, tk) || {}).magic;
    if (!m || !m.rank) return `<span class="fscore-badge" title="${m && m.fin ? t("fm.magNA") : t("fm.na")}">—${m && m.fin ? "*" : ""}</span>`;
    const ft = rankTier(m.rank, m.n);
    return `<span class="fscore-badge ${ft.cls} fs-clk" data-fs-mkt="${mkt}" data-fs-tk="${tk}" title="${t("fm.magic")} #${m.rank}/${m.n} · ${t("fs.clickHint")}">${ft.txt}</span>`;
  }
  function consBadge(mkt, tk) {
    const c = (formulaOf(mkt, tk) || {}).cons;
    if (!c || !c.rank) return `<span class="fscore-badge" title="${t("fm.na")}">—</span>`;
    const ft = rankTier(c.rank, c.n);
    return `<span class="fscore-badge ${ft.cls} fs-clk" data-fs-mkt="${mkt}" data-fs-tk="${tk}" title="${t("fm.cons")} #${c.rank}/${c.n} · ${t("fs.clickHint")}">${ft.txt}</span>`;
  }
  let FS_MODE = "annual";   // "annual" (auditado) | "ttm" (não auditado)
  const fscoreOf = (mkt, tk) => {
    const e = FSCORES && FSCORES[mkt] && FSCORES[mkt][tk];
    if (!e) return null;
    return (e.annual || e.ttm) ? (e[FS_MODE] || null) : e;   // novo formato aninhado (fallback p/ formato antigo plano)
  };
  function fscoreTier(fs) {   // Forte ≥67% · Média · Fraca <40% (Piotroski: fraca = evitar)
    if (!fs) return { txt: "—", cls: "", pct: null };
    const cls = fs.pct >= 67 ? "pos" : fs.pct < 40 ? "neg" : "o";
    return { txt: `${fs.f}/${fs.avail}${fs.fin ? "*" : ""}`, cls, pct: fs.pct };
  }
  function fsBadge(mkt, tk) {
    const fs = fscoreOf(mkt, tk);
    const ft = fscoreTier(fs);
    if (!fs || !fs.signals) return `<span class="fscore-badge ${ft.cls}">${ft.txt}</span>`;
    return `<span class="fscore-badge ${ft.cls} fs-clk" data-fs-mkt="${mkt}" data-fs-tk="${tk}" title="F-Score ${ft.pct}% · ${t("fs.clickHint")}">${ft.txt}</span>`;
  }
  let FS_SEL = null;
  function renderFDrill(mkt, tk) {   // painel unificado de fundamentos: F-Score + Mágica + Conservadora
    const host = $("#divFDrill"); if (!host) return;
    const key = mkt + ":" + tk;
    if (FS_SEL === key) { FS_SEL = null; host.innerHTML = ""; return; }   // toggle
    const fs = fscoreOf(mkt, tk);
    const fo = formulaOf(mkt, tk) || {};
    const mg = fo.magic, cs = fo.cons;
    if ((!fs || !fs.signals) && !mg && !cs) { FS_SEL = null; host.innerHTML = ""; return; }
    FS_SEL = key;
    const pctf = v => v == null ? "—" : (v * 100).toFixed(1) + "%";
    // --- F-Score (9 sinais) ---
    let fsBlock = "";
    if (fs && fs.signals) {
      const sg = fs.signals, ft = fscoreTier(fs);
      const item = k => { const v = sg[k]; const ic = v == null ? "—" : v ? "✓" : "✗"; const cl = v == null ? "na" : v ? "yes" : "no";
        return `<div class="fs-item ${cl}"><span class="fs-ic">${ic}</span><span class="fs-lbl">${t("fs." + k)}</span></div>`; };
      const groups = [["fs.gProf", ["roa", "cfo", "droa", "accr"]], ["fs.gLev", ["dlev", "dliq", "dshr"]], ["fs.gEff", ["dgm", "dturn"]]];
      fsBlock = `<div class="fund-sec"><div class="fund-sh"><span class="fscore-badge ${ft.cls}">${ft.txt}</span> ${t("fs.title")}${fs.fin ? ` · <span class="o">${t("fs.financial")}</span>` : ""}</div>
        <div class="fs-groups">${groups.map(g => `<div class="fs-group"><div class="fs-gh">${t(g[0])}</div>${g[1].map(item).join("")}</div>`).join("")}</div>
        <div class="foot fs-foot">${FS_MODE === "ttm" ? interp(t("fs.footTTM"), { d: fs.asof }) : interp(t("fs.footAnnual"), { y: (fs.asof || "").slice(0, 4) })}</div></div>`;
    }
    // --- Fórmula Mágica (EY + ROC) ---
    let mgBlock = "";
    if (mg && mg.rank) {
      const ft = rankTier(mg.rank, mg.n);
      mgBlock = `<div class="fund-sec"><div class="fund-sh"><span class="fscore-badge ${ft.cls}">#${mg.rank}/${mg.n}</span> ${t("fm.magic")}</div>
        <div class="fund-rows">
          <div class="fund-row"><span class="fr-l">${t("fm.ey")}</span><b>${pctf(mg.ey)}</b><span class="rk">#${mg.ey_rank}</span></div>
          <div class="fund-row"><span class="fr-l">${t("fm.roc")}</span><b>${pctf(mg.roc)}</b><span class="rk">#${mg.roc_rank}</span></div>
        </div><div class="foot">${t("fm.magFoot")}</div></div>`;
    } else if (mg && mg.fin) {
      mgBlock = `<div class="fund-sec"><div class="fund-sh">${t("fm.magic")}</div><div class="foot">${t("fm.magNA")}</div></div>`;
    }
    // --- Fórmula Conservadora (Vol + NPY + Momentum) ---
    let csBlock = "";
    if (cs && cs.rank) {
      const ft = rankTier(cs.rank, cs.n);
      csBlock = `<div class="fund-sec"><div class="fund-sh"><span class="fscore-badge ${ft.cls}">#${cs.rank}/${cs.n}</span> ${t("fm.cons")}</div>
        <div class="fund-rows">
          <div class="fund-row"><span class="fr-l">${t("fm.vol")}</span><b>${pctf(cs.vol)}</b><span class="rk">#${cs.vol_rank}</span></div>
          <div class="fund-row"><span class="fr-l">${t("fm.npy")}</span><b>${pctf(cs.npy)}</b><span class="rk">#${cs.npy_rank}</span></div>
          <div class="fund-row"><span class="fr-l">${t("fm.mom")}</span><b>${pctf(cs.mom)}</b><span class="rk">#${cs.mom_rank}</span></div>
        </div><div class="foot">${t("fm.consFoot")}</div></div>`;
    }
    host.innerHTML = `<div class="drill-card fs-drill">
      <div class="drill-head"><div><b>${tk}</b> <span class="mkt">${mkt}</span> <span class="muted-note">${t("fm.title")}</span></div><button class="drill-close" id="fsDrillClose" aria-label="${t("ui.close")}">✕</button></div>
      <div class="fund-secs">${fsBlock}${mgBlock}${csBlock}</div></div>`;
    const cl = $("#fsDrillClose"); if (cl) cl.onclick = () => { FS_SEL = null; host.innerHTML = ""; };
    host.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  const boot = window.__DATA__ ? Promise.resolve(window.__DATA__) : fetch("data/metrics.json?d=" + new Date().toISOString().slice(0, 10)).then(r => r.json());
  boot.then(d => { DATA = d; render(); }).catch(e => { render(); console.error(e); });

  function render() {
    if (!PV_SENT) { PV_SENT = true; track("pageview", STANDALONE ? { lang: LANG, app: 1 } : { lang: LANG }); initApp(); }
    // preview localhost GLOBAL (vale em todas as páginas, não só members/monitor)
    if (/[?&]preview=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      PREVIEW = true; USER = USER || { id: "preview" };
      // &pvtrial=N simula conta em teste com N dias restantes (N<=0 = teste encerrado) — só localhost
      const pv = location.search.match(/[?&]pvtrial=(-?\d+)/);
      const pp = location.search.match(/[?&]pvpix=(-?\d+)/);
      const pvv = location.search.match(/[?&]pvverif=(-?\d+)/);   // &pvverif=N: conta criada há N dias, e-mail não confirmado (só localhost)
      if (pvv) { USER = { id: "preview-verif", email: "teste@exemplo.com" }; PROFILE = { status: "active", plan: "elite", email_verified_at: null, created_at: new Date(Date.now() - (+pvv[1]) * 864e5).toISOString() }; }
      if (pp) PROFILE = PROFILE || { status: "active", plan: "pro", billing: "pix", billing_cycle: "monthly", paid_until: new Date(Date.now() + (+pp[1]) * 86400000 - 3600000).toISOString() };
      PROFILE = PROFILE || (pv ? { status: "trial", plan: "elite", trial_end: new Date(Date.now() + (+pv[1]) * 86400000 - 3600000).toISOString() }
                               : { status: "active", plan: "elite", is_admin: true });
    }
    injectChrome();
    applyStatic();
    loadBetas();
    loadFscores();
    loadFormulas();
    initToggles();
    if (DATA) {
      buildTicker(); buildHero();
      const dc = $("#disclaimer"); if (dc) dc.textContent = t("disclaimer");
      guard("#bookTabs", () => loadPerf(() => initSection(["MARKOV3", "DIVIDENDS", "PORTFOLIO"], "#bookTabs", renderTrack)));
      guard("#quantHost", () => initSection(["US", "BR"], "#quantTabsHost", renderMetrics, "#quantHost"));
      guard("#cherryHost", renderCherry);
      guard("#cherryTeaser", buildCherryTeaser);
      guard("#hedgeHost", renderHedge);
      guard("#radarHost", renderRadar);   // público: portão sem dados; membros: renderMemberSignals sobrescreve
      guard("#replayTabs", () => initSection(["US", "BR"], "#replayTabs", renderReplay));
      guard("#trustGrid", buildTrust);
      guard("#homeCards", buildHomeCards);
    }
    guard("#viewTabs", initViews);
    guard("#divTiles", renderDividends);
    guard("#memberGate", renderMembers);
    guard("#termGate", renderTerminal);
    guard("#monitorGate", renderMonitor);
    guard("#pricingGrid", () => { renderPricing(); initBilling(); });
    initAuth();
    const cp = $("#copy"); if (cp) cp.textContent = t("footer.copy");
    if (window.S7Platform) window.S7Platform.lang();
    document.dispatchEvent(new Event("s7:lang"));       // páginas com script próprio (lab.js, ia.js) redesenham no idioma novo
    if (PV_SENT) renderAppCard();
  }
  function guard(sel, fn) { if ($(sel)) fn(); }
  document.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest('a[href^="register.html"]');
    if (a) track("cta_signup", { de: a.closest(".nav") ? "menu" : a.closest(".qq-cta") ? "resultado" : a.closest(".price-card") ? "planos" : "outro" });
  });
  // platform.js (quantificação pública, ferramentas) lê o estado daqui — só leitura
  window.S7App = {
    get sb() { return sb; }, get user() { return USER; }, get lang() { return LANG; }, get preview() { return PREVIEW; },
    get member() { return isMember(); }, track, url: SUPABASE_URL, anon: SUPABASE_ANON_KEY, ic: (n) => ic(n), t: (k) => t(k),
  };

  const BASE_THEME = document.documentElement.getAttribute("data-theme");
  if (BASE_THEME === "laudo" && !document.getElementById("fonte-laudo")) {        // letra do tema laudo (Google Fonts)
    const f = document.createElement("link"); f.id = "fonte-laudo"; f.rel = "stylesheet";
    f.href = "https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@400;600;800&display=swap";
    document.head.appendChild(f);
  }
  function injectChrome() {
    const n = $("#nav-root"); if (n) n.innerHTML = `<a class="skip-link" href="#conteudo">${t("ui.skip")}</a>` + NAV_HTML;
    const alvo = n && n.nextElementSibling;
    if (alvo && !$("#conteudo")) { alvo.id = alvo.id || "conteudo"; if (alvo.id !== "conteudo") alvo.setAttribute("data-skip", "1"); alvo.setAttribute("tabindex", "-1"); }
    const sk = n && n.querySelector(".skip-link"); if (sk && alvo) sk.href = "#" + alvo.id;
    const f = $("#footer-root"); if (f) f.innerHTML = FOOTER_HTML;
    const page = document.body.dataset.page;
    if (n && bfAtiva() && page !== "plans" && !(PROFILE && PROFILE.billing === "vitalicio")) {   // faixa da Black Friday
      let fechada = false; try { fechada = sessionStorage.getItem("s7-bf-off") === "1"; } catch (e) { /* sem storage */ }
      if (!fechada) {
        n.insertAdjacentHTML("afterbegin", `<div class="bf-strip" role="region" aria-label="Black Friday"><a href="plans.html#black-friday"><b>Black Friday</b> ${t("bf.faixa")}</a><button class="bf-x" aria-label="${t("bf.fechar")}">×</button></div>`);
        const x = n.querySelector(".bf-x"); if (x) x.onclick = () => { try { sessionStorage.setItem("s7-bf-off", "1"); } catch (e) { /* sem storage */ } x.parentNode.remove(); };
      }
    }
    $$(".nav-links a[data-page]").forEach(a => a.classList.toggle("active", a.dataset.page === page));
    $$(".nav-drop").forEach(d => d.querySelector(".nav-drop-btn").classList.toggle("active", d.dataset.pages.split(" ").includes(page)));
    const burger = $("#navBurger"), nav = n && n.querySelector(".nav");
    if (burger && nav) {
      const close = () => { nav.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); };
      burger.onclick = e => {
        e.stopPropagation();
        const open = nav.classList.toggle("open");
        burger.setAttribute("aria-expanded", open ? "true" : "false");
      };
      nav.querySelectorAll(".nav-links a").forEach(a => a.addEventListener("click", close));
      document.addEventListener("click", e => { if (nav.classList.contains("open") && !nav.contains(e.target)) close(); });
    }
  }
  function applyStatic() {
    $$("[data-i18n]").forEach(el => { const v = t(el.getAttribute("data-i18n")); if (v != null) el.textContent = v; });
    $$("[data-i18n-html]").forEach(el => { const v = t(el.getAttribute("data-i18n-html")); if (v != null) el.innerHTML = v; });
    $$("[data-langsec]").forEach(el => { el.hidden = el.getAttribute("data-langsec") !== LANG; });   // blocos legais por idioma
    $$("[data-pt]").forEach(el => { el.textContent = el.getAttribute(LANG === "en" ? "data-en" : "data-pt"); });   // textos bilíngues no próprio HTML
    $$("[data-pt-html]").forEach(el => { el.innerHTML = el.getAttribute(LANG === "en" ? "data-en-html" : "data-pt-html"); });
    document.documentElement.lang = LANG;
  }

  const labelOf = k => ({ US: t("book.us"), BR: t("book.br"), GLOBAL: t("book.global"),
    MARKOV3: t("perf.markov3"), DIVIDENDS: t("perf.dividends"), PORTFOLIO: t("perf.portfolio") }[k] || k);
  function initSection(keys, hostSel, fn, insertAfter) {
    let host = $(hostSel);
    if (!host && insertAfter) { host = elh("div", "book-tabs"); host.id = hostSel.slice(1); $(insertAfter).after(host); }
    if (!host) return;
    host.innerHTML = "";
    keys.forEach((k, i) => {
      const b = elh("button", "book-tab" + (i === 0 ? " on" : ""), labelOf(k));
      b.onclick = () => { [...host.children].forEach(c => c.classList.remove("on")); b.classList.add("on"); fn(k); };
      host.appendChild(b);
    });
    fn(keys[0]);
  }

  function buildTicker() {
    const host = $("#tickerTrack"); if (!host) return;
    const names = [];
    ["US", "BR"].forEach(r => (DATA.books[r]?.signals_summary?.sample || []).forEach(tk => names.push(tk)));
    const one = () => names.map(tk => `<span class="tick"><span class="tk">${tk}</span><span class="badge buy">${t("tick.buy")}</span><span class="badge active">${t("tick.live")}</span></span>`).join("");
    host.innerHTML = one() + one();
  }
  function buildHero() {
    const host = $("#heroStats"); if (!host) return;
    const us = DATA.books.US;
    const nSym = Object.values(DATA.books).reduce((a, b) => a + b.n_symbols_traded, 0);
    const stats = [
      { v: us?.headline.sharpe != null ? nf(us.headline.sharpe, 2) : "—", l: t("hs.sharpe"), h: t("hs.sharpeH"), i: "pulse", c: "var(--c-cyan)" },
      { v: fmtPct(us?.headline.cagr), l: t("hs.cagr"), h: t("hs.cagrH"), i: "trend", c: "var(--c-green)" },
      { v: nf(us?.track_record.win_rate ?? 0, 1) + "%", l: t("hs.win"), h: t("hs.winH"), i: "trophy", c: "var(--c-amber)" },
      { v: fmtNum(nSym), l: t("hs.assets"), h: t("hs.assetsH"), i: "radar", c: "var(--c-violet)" },
    ];
    host.innerHTML = stats.map(s => `<div class="hstat" style="--tone:${s.c}">
      <div class="hstat-ic">${ic(s.i)}</div>
      <div><div class="v">${s.v}</div><div class="l">${s.l}</div><div class="h">${s.h}</div></div></div>`).join("");
    const dt = /^\d{4}-\d{2}-\d{2}$/.test(DATA.data_through || "") ? new Date(DATA.data_through + "T12:00:00").toLocaleDateString(locale()) : DATA.data_through;
    const up = $("#updated"); if (up) up.innerHTML = `<span class="dot"></span> ${t("updated")} <b style="color:var(--ink-2);margin-left:4px">${dt}</b>`;
    const pk = $("#heroPerks");
    if (pk) pk.innerHTML = ["hero.perk1", "hero.perk2", "hero.perk3"].map(k => `<li>${ic("check")}${t(k)}</li>`).join("");
    buildHeroGrowth(us);
    buildSteps(nSym);
  }
  // Cartão-herói: quanto US$10 mil viraram (curva do livro EUA vs S&P 500). Simulação — rotulada.
  function buildHeroGrowth(us) {
    const host = $("#heroGrowth"); if (!host || !us || !us.equity_curve) return;
    const ec = us.equity_curve, n = ec.length;
    const step = Math.max(1, Math.floor(n / 160));
    const pts = ec.filter((_, i) => i % step === 0 || i === n - 1);
    const W = 520, H = 210, P = 6;
    const vals = pts.flatMap(p => [p.e, p.b ?? p.e]);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const x = i => P + (i / (pts.length - 1)) * (W - 2 * P);
    const y = v => H - P - ((v - lo) / (hi - lo || 1)) * (H - 2 * P);
    const line = k => pts.map((p, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p[k] ?? p.e).toFixed(1)).join("");
    const area = line("e") + `L${x(pts.length - 1).toFixed(1)} ${H} L${x(0).toFixed(1)} ${H}Z`;
    const base = 10000, cur = LANG === "pt" ? "US$" : "$";
    const fin = Math.round(base * ec[n - 1].e / ec[0].e), bfin = Math.round(base * (ec[n - 1].b ?? 1) / (ec[0].b ?? 1));
    const yr0 = ec[0].d.slice(0, 4);
    const money = v => cur + " " + fmtNum(v);
    host.innerHTML = `<div class="grow-card">
      <div class="grow-top">
        <div class="grow-k">${t("grow.k")} <b>${money(base)}</b> ${t("grow.in")} ${yr0},<br>${t("grow.today")}</div>
        <div class="grow-v">${money(fin)}</div>
        <div class="grow-chips">
          <span class="gchip pos">${ic("trend")}${fmtPct((fin / base - 1) * 100)}</span>
          <span class="gchip">${t("grow.bench")}: ${money(bfin)}</span>
        </div>
      </div>
      <svg class="grow-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="ggA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--c-cyan);stop-opacity:.42"/><stop offset="1" style="stop-color:var(--c-violet);stop-opacity:0"/></linearGradient>
          <linearGradient id="ggL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:var(--c-cyan)"/><stop offset="1" style="stop-color:var(--c-violet)"/></linearGradient>
        </defs>
        <path d="${area}" fill="url(#ggA)"/>
        <path d="${line("b")}" fill="none" style="stroke:var(--bench)" stroke-width="1.6" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>
        <path d="${line("e")}" fill="none" stroke="url(#ggL)" stroke-width="2.6" vector-effect="non-scaling-stroke"/>
      </svg>
      <div class="grow-legend"><span><i class="sw sw-s"></i>${t("grow.strat")}</span><span><i class="sw sw-b"></i>${t("grow.bench")}</span></div>
      <div class="grow-note">${t("grow.note")}</div>
    </div>`;
  }
  function buildSteps(nSym) {
    const host = $("#howSteps"); if (!host) return;
    const steps = [
      { i: "radar", c: "var(--c-cyan)", tt: "how.s1t", d: interp(t("how.s1d"), { n: fmtNum(nSym) }) },
      { i: "target", c: "var(--c-violet)", tt: "how.s2t", d: t("how.s2d") },
      { i: "wallet", c: "var(--c-amber)", tt: "how.s3t", d: t("how.s3d") },
    ];
    host.innerHTML = steps.map((s, k) => `<div class="step" style="--tone:${s.c}">
      <div class="step-n">${k + 1}</div>
      <div class="step-ic">${ic(s.i)}</div>
      <div class="step-t">${t(s.tt)}</div><div class="step-d">${s.d}</div></div>`).join("");
  }
  // Resultados: 3 abas (Visão geral · Métricas · Mês a mês) numa página só; #hash = aba (link compartilhável)
  // Abas grandes reutilizáveis: views = [{v, i, c, l, d}], hashMap = #hash → aba (a 1ª aba é a padrão)
  function setupViews(bar, views, hashMap) {
    const dflt = views[0].v;
    bar.innerHTML = views.map(x => `<button class="view-tab" role="tab" data-v="${x.v}" style="--tone:${x.c}">
      <span class="vt-ic">${ic(x.i)}</span><span class="vt-txt"><b>${t(x.l)}</b><small>${t(x.d)}</small></span></button>`).join("");
    const show = (v, scrollEl) => {
      $$(".view[data-view]").forEach(el => { el.hidden = el.dataset.view !== v; });
      $$(".view-tab", bar).forEach(b => { const on = b.dataset.v === v; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
      redrawCharts();
      if (scrollEl) setTimeout(() => scrollEl.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    };
    $$(".view-tab", bar).forEach(b => b.onclick = () => {
      history.replaceState(null, "", b.dataset.v === dflt ? location.pathname : "#" + b.dataset.v);
      show(b.dataset.v, bar);
    });
    const h = location.hash.slice(1);
    const v = hashMap[h] || dflt;
    const target = h && hashMap[h] && h !== v ? document.getElementById(h) : null;   // âncora dentro da aba (#cherry)
    show(v, target);
  }
  function initViews() {
    const bar = $("#viewTabs"); if (!bar) return;
    setupViews(bar, [
      { v: "overview", i: "trend", c: "var(--c-cyan)", l: "res.tabOverview", d: "res.tabOverviewD" },
      { v: "metrics", i: "gauge", c: "var(--c-violet)", l: "res.tabMetrics", d: "res.tabMetricsD" },
      { v: "replay", i: "history", c: "var(--c-rose)", l: "res.tabReplay", d: "res.tabReplayD" },
    ], { overview: "overview", metrics: "metrics", cherry: "metrics", hedge: "metrics", replay: "replay" });
  }
  function initDeskViews() {
    const bar = $("#deskTabs"); if (!bar) return;
    setupViews(bar, [
      { v: "portfolio", i: "wallet", c: "var(--c-cyan)", l: "desk.tabPf", d: "desk.tabPfD" },
      { v: "markov3", i: "trend", c: "var(--c-violet)", l: "desk.tabM3", d: "desk.tabM3D" },
      { v: "dividends", i: "coins", c: "var(--c-amber)", l: "desk.tabDiv", d: "desk.tabDivD" },
      { v: "videos", i: "play", c: "var(--c-rose)", l: "desk.tabVid", d: "desk.tabVidD" },
    ], { portfolio: "portfolio", markov3: "markov3", dividends: "dividends", videos: "videos" });
  }
  function buildHomeCards() {
    const cards = [
      { p: "performance.html", k: "card.perfT", d: "card.perf.d", i: "trend", c: "var(--c-cyan)" },
      { p: "performance.html#metrics", k: "card.metricsT", d: "card.metrics.d", i: "gauge", c: "var(--c-violet)" },
      { p: "dividends.html", k: "card.divT", d: "card.div.d", i: "coins", c: "var(--c-amber)" },
      { p: "performance.html#replay", k: "card.replayT", d: "card.replay.d", i: "history", c: "var(--c-rose)" },
    ];
    $("#homeCards").innerHTML = cards.map(c => `<a class="home-card" href="${c.p}" style="--tone:${c.c}">
      <div class="hc-ic">${ic(c.i)}</div>
      <div class="hc-title">${t(c.k)}</div><div class="hc-desc">${t(c.d)}</div>
      <div class="hc-open">${t("card.open").replace(" →", "")}${ic("arrow")}</div></a>`).join("");
  }

  function bookOrCombined(k) {
    if (k === "GLOBAL") return { headline: DATA.combined.headline, equity_curve: DATA.combined.equity_curve, combined: true };
    return DATA.books[k];
  }
  function renderTrack(k) {
    const b = (PERFDATA || {})[String(k).toLowerCase()];
    if (!b) { const sr = $("#statRow"); if (sr) sr.innerHTML = `<p class="muted-note">—</p>`; return; }
    const h = b.headline;
    const cards = [[t("stat.cagr"), fmtPct(h.cagr), h.cagr >= 0 ? "pos" : "neg"], [t("stat.sharpe"), h.sharpe, ""],
      [t("stat.maxdd"), "-" + nf(Math.abs(h.max_dd)) + "%", "neg"], [t("stat.vol"), nf(h.ann_vol) + "%", ""]];
    $("#statRow").innerHTML = cards.map(c => `<div class="stat"><div class="v ${c[2]}">${c[1]}</div><div class="l">${c[0]}</div></div>`).join("");
    const sub = $("#trackSub"); if (sub) sub.textContent = t("perf." + String(k).toLowerCase() + "D");
    $("#equitySub").textContent = `${h.total_return != null ? t("m.totalRet") + " " + fmtPct(h.total_return) + " · " : ""}CAGR ${fmtPct(h.cagr)} · Sharpe ${h.sharpe} · ${t("m.maxDD")} -${nf(Math.abs(h.max_dd))}%`;
    $("#equityLegend").innerHTML = `<span class="lg"><span class="sw" style="background:var(--series)"></span>${labelOf(k)}</span>`;
    lineChart($("#equityChart"), b.equity_curve, { keys: ["e"], colors: ["var(--series)"], labels: [labelOf(k)], dash: [false], asPctGrowth: true });
    let dd = b.drawdown_curve;
    if (!dd) { let pk = -Infinity; dd = b.equity_curve.map(p => { pk = Math.max(pk, p.e); return { d: p.d, e: p.e / pk - 1 }; }); }
    $("#ddSub").textContent = `${t("dd.worst")} -${nf(Math.abs(h.max_dd != null ? h.max_dd : Math.min(...dd.map(p => p.e)) * 100))}%`;
    areaChart($("#ddChart"), dd, { color: "var(--neg)" });
  }
  function renderMetrics(k) {
    const b = DATA.books[k], h = b.headline, vp = b.validation_public, tr = b.track_record;
    const tiles = [
      { v: fmtPct(h.cagr), l: t("mt.cagr.l"), d: t("mt.cagr.d") },
      { v: h.sharpe, l: t("mt.sharpe.l"), d: t("mt.sharpe.d") },
      { v: h.sortino, l: t("mt.sortino.l"), d: t("mt.sortino.d") },
      { v: "-" + nf(Math.abs(h.max_dd)) + "%", l: t("mt.maxdd.l"), d: t("mt.maxdd.d") },
      { v: nf(tr.win_rate) + "%", l: t("mt.win.l"), d: t("mt.win.d") },
      { v: nf(h.ann_vol) + "%", l: t("mt.vol.l"), d: t("mt.vol.d") },
      { v: nf(h.vol_drag, 2) + "%", l: t("mt.drag.l"), d: t("mt.drag.d") },
      { v: h.beta_mkt != null ? nf(h.beta_mkt, 2) : "—", l: t("mt.beta.l"), d: interp(t("mt.beta.d"), { bench: k === "BR" ? "Ibovespa" : "S&P 500" }) },
      { v: interp(t("mt.pct.v"), { x: Math.max(1, Math.round(100 - vp.pf_percentile)) }), l: t("mt.pct.l"), d: interp(t("mt.pct.d"), { y: nf(vp.pf_percentile, 0) }) },
      { v: "-" + nf(vp.mc_p95_dd) + "%", l: t("mt.adv.l"), d: t("mt.adv.d") },
    ];
    $("#quantGrid").innerHTML = tiles.map(x => `<div class="qcard"><div class="qv">${x.v}</div><div class="ql">${x.l}</div><div class="qd">${x.d}</div></div>`).join("");
    guard("#monthlyHeatmap", () => heatmap($("#monthlyHeatmap"), b.monthly_returns));
  }
  function renderCherry() {
    const c = DATA.cherry; if (!c) { const s = $("#cherryHost")?.closest("section"); if (s) s.style.display = "none"; return; }
    const so = c.stocks_only, w = c.with;
    const hero = [
      { v: `+${nf(w.cagr - so.cagr, 1)}pp`, l: t("cc.hCagr"), good: true },
      { v: `${so.sharpe}<span class="arrow">→</span><b class="pos">${w.sharpe}</b>`, l: t("cc.hSharpe") },
      { v: `${so.sortino}<span class="arrow">→</span><b class="pos">${w.sortino}</b>`, l: t("cc.hSortino") },
      { v: `${nf(c.extra_lo, 1)}–${nf(c.extra_hi, 1)}%`, l: t("cc.hPrem"), good: true },
    ];
    const pct = v => (v > 0 ? "+" : "") + nf(v) + "%", dd = v => "-" + nf(Math.abs(v)) + "%";
    const rows = [
      [t("cc.rCagr"), pct(so.cagr), pct(w.cagr)],
      [t("cc.rSharpe"), nf(so.sharpe, 2), nf(w.sharpe, 2)],
      [t("cc.rSortino"), nf(so.sortino, 2), nf(w.sortino, 2)],
      [t("cc.rMaxdd"), dd(so.max_dd), dd(w.max_dd)],
    ];
    const body = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td class="col-h hc-better">${r[2]}</td></tr>`).join("");
    $("#cherryHost").innerHTML = `
      <div class="hedge-head">${hero.map(x => `<div class="hedge-hero"><div class="v ${x.good ? "good" : ""}">${x.v}</div><div class="l">${x.l}</div></div>`).join("")}</div>
      <div class="hedge-wrap">
        <div class="hedge-table-card"><table class="hedge-table">
          <thead><tr><th>${t("cc.metric")}</th><th>${t("cc.stocks")}</th><th>${t("cc.withcc")}</th></tr></thead>
          <tbody>${body}</tbody></table></div>
        <div class="hedge-elite">
          <div class="he-lock">🍒</div><div class="he-t">${t("cc.eliteT")}</div>
          <div class="he-s">${t("cc.eliteS")}</div>
          <a class="btn btn-primary" href="plans.html">${t("cc.eliteCta")}</a>
        </div>
      </div>
      <p class="hedge-note">${t("cc.note")}</p>`;
  }

  function buildCherryTeaser() {
    const c = DATA.cherry; const host = $("#cherryTeaser"); if (!c || !host) return;
    const so = c.stocks_only, w = c.with;
    const chips = [
      [`+${nf(w.cagr - so.cagr, 1)}pp`, t("cc.hCagr")],
      [`${so.sharpe}→${w.sharpe}`, "Sharpe"],
      [`${so.sortino}→${w.sortino}`, "Sortino"],
    ];
    host.innerHTML = `<div class="cherry-teaser">
      <div class="ct-emoji">🍒</div>
      <div class="ct-body">
        <div class="ct-h">${t("cherry.teaserH")}</div>
        <div class="ct-sub">${t("cherry.teaserSub")}</div>
        <div class="ct-chips">${chips.map(c => `<span class="ct-chip"><b>${c[0]}</b>${c[1]}</span>`).join("")}</div>
      </div>
      <a class="btn btn-primary" href="performance.html#cherry">${t("cherry.teaserCta")}</a>
    </div>`;
  }

  function renderHedge() {
    const blocos = [["US", DATA.hedge], ["BR", DATA.hedge_br]].filter(x => x[1]);
    if (!blocos.length) { $("#hedgeHost").closest("section")?.style && ($("#hedgeHost").closest("section").style.display = "none"); return; }
    const pct = v => (v > 0 ? "+" : "") + nf(v) + "%", dd = v => "-" + nf(Math.abs(v)) + "%";
    const um = (m, h) => {
      const u = h.unhedged, hh = h.hedged;
      const hero = [
        { v: `−${nf(h.dd_reduction)}pp`, l: t("hg.ddRed"), good: true },
        { v: `${nf(u.worst_year)}%<span class="arrow">→</span><b class="pos">${nf(hh.worst_year)}%</b>`, l: t("hg.worst") },
        { v: `${u.sharpe}<span class="arrow">→</span><b class="pos">${hh.sharpe}</b>`, l: t("hg.sharpe") },
      ];
      const rows = [
        [t("hg.rMaxdd"), dd(u.max_dd), dd(hh.max_dd), hh.max_dd < u.max_dd],
        [t("hg.rWorst"), pct(u.worst_year), pct(hh.worst_year), hh.worst_year > u.worst_year],
        [t("hg.rSharpe"), nf(u.sharpe, 2), nf(hh.sharpe, 2), hh.sharpe > u.sharpe],
        [t("hg.rVol"), nf(u.ann_vol) + "%", nf(hh.ann_vol) + "%", hh.ann_vol < u.ann_vol],
        [t("hg.rCagr"), pct(u.cagr), pct(hh.cagr), hh.cagr > u.cagr],
      ];
      const body = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td class="col-h ${r[3] ? "hc-better" : ""}">${r[2]}</td></tr>`).join("");
      const desde = h.period && h.period.start ? h.period.start.slice(5, 7) + "/" + h.period.start.slice(0, 4) : "";
      return `${blocos.length > 1 ? `<h3 class="hedge-mkt">${t("hg.parte" + m)}</h3>` : ""}
      <div class="hedge-head">${hero.map(x => `<div class="hedge-hero"><div class="v ${x.good ? "good" : ""}">${x.v}</div><div class="l">${x.l}</div></div>`).join("")}</div>
      <div class="hedge-wrap">
        <div class="hedge-table-card"><table class="hedge-table">
          <thead><tr><th>${t("hg.metric")} (${nf(h.period.years)} ${t("hg.years")})</th><th>${t("hg.without")}</th><th>${t("hg.with")}</th></tr></thead>
          <tbody>${body}</tbody></table></div>
        <div class="hedge-elite">
          <div class="he-lock">🔒</div><div class="he-t">${t("hg.eliteT")}</div>
          <div class="he-s">${interp(t("hg.eliteS"), { base: h.base_weight, stress: h.stress_weight })}</div>
          <a class="btn btn-primary" href="plans.html">${t("hg.eliteCta")}</a>
        </div>
      </div>
      <p class="hedge-note">${interp(t(m === "BR" ? "hg.noteBR" : "hg.note"), { years: nf(h.period.years), corr: h.corr_to_equity, desde })}</p>`;
    };
    $("#hedgeHost").innerHTML = blocos.map(([m, h]) => um(m, h)).join("");
  }
  // ---- Intraday EUA (intraday_us.py via IB Gateway, a cada 15 min no pregão) ----
  // Público: só preço + variação do universo (sem estado nem níveis). Membros: o preço vem da tabela
  // signals (RLS por plano); este arquivo só informa o horário e o atraso.
  // INTRA = { US: {...}, BR: {...} } — arquivos data/intraday_us.json (IBKR) e data/intraday_br.json (Yahoo)
  let INTRA = null;
  const INTRA_TZ = { US: "America/New_York", BR: "America/Sao_Paulo" };
  function loadIntraday() {
    if (INTRA) return Promise.resolve(INTRA);
    const bucket = Math.floor(Date.now() / 60000);   // fura o cache do navegador a cada minuto
    const one = m => fetch(`data/intraday_${m.toLowerCase()}.json?t=${bucket}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
    return Promise.all([one("US"), one("BR")]).then(([us, br]) => (INTRA = { US: us, BR: br }));
  }
  function intraStamp(d, mkt) {
    const [day, hm] = String(d.asof_local || d.asof_ny || "").split(" ");
    const isToday = day === new Intl.DateTimeFormat("en-CA", { timeZone: INTRA_TZ[mkt] }).format(new Date());
    const lbl = isToday ? hm
      : `${new Date(day + "T12:00:00").toLocaleDateString(locale(), { day: "2-digit", month: "2-digit" })} ${hm} · ${t("intra.last")}`;
    const delay = d.delay_min ? interp(t("intra.delay"), { n: d.delay_min }) : t("intra.rt");
    return { lbl, delay, isToday };
  }
  function intraCard(d, mkt) {
    if (!d || !d.quotes) return "";
    const q = Object.entries(d.quotes).sort((a, b) => a[0].localeCompare(b[0]));
    const st = intraStamp(d, mkt);
    return `<div class="chart-card">
        <div class="chart-title">${t(mkt === "BR" ? "intra.titleBR" : "intra.title")}</div>
        <div class="chart-sub">${interp(t(mkt === "BR" ? "intra.subBR" : "intra.sub"), { n: q.length, t: st.lbl, d: st.delay })}</div>
        <div class="table-wrap blotter-scroll" style="margin-top:14px"><table class="sig-table"><thead><tr>
          <th>${t("sig.ticker")}</th><th class="num">${t("sig.price")}</th><th class="num">${t("intra.chg")}</th></tr></thead>
          <tbody>${q.map(([tk, v]) => `<tr><td class="tk-cell">${tk} <span class="mkt">${mkt}</span></td><td class="num">${fmtNum(v.last)}</td>
            <td class="num ${v.chg_pct > 0 ? "pos" : v.chg_pct < 0 ? "neg" : ""}">${v.chg_pct != null ? fmtPct(v.chg_pct) : "—"}</td></tr>`).join("")}</tbody></table></div>
      </div>`;
  }
  function renderIntraPublic() {
    const host = $("#intraHost"); if (!host) return;
    loadIntraday().then(d => {
      if (!document.getElementById("intraHost")) return;
      host.innerHTML = intraCard(d.US, "US") + intraCard(d.BR, "BR");
    });
  }

  function renderRadar() {
    const host = $("#radarHost"); if (!host) return;
    const asof = $("#radarAsOf"); if (asof) asof.textContent = "";
    // Prévia BORRADA com dados 100% FICTÍCIOS (tickers mascarados, números sintéticos) — nenhum sinal real
    // sai daqui; os reais vêm do Supabase (RLS) em renderMemberSignals, que sobrescreve este host p/ membros.
    let seed = 7;
    const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    const rows = Array.from({ length: 7 }, (_, i) => {
      const px = 40 + rnd() * 260, entry = px * (0.97 + rnd() * 0.04), stop = entry * (0.9 + rnd() * 0.04), tp = entry * (1.06 + rnd() * 0.06);
      return { mkt: i % 3 === 2 ? "BR" : "US", px, entry, stop, tp, rr: (tp - entry) / (entry - stop) };
    });
    const W = 600, H = 170;
    const pts = Array.from({ length: 60 }, (_, i) => 95 - i * 0.55 + Math.sin(i / 4) * 9 + Math.sin(i / 1.7) * 3);
    const path = pts.map((y, i) => (i ? "L" : "M") + (i * W / 59).toFixed(1) + " " + y.toFixed(1)).join("");
    const lvl = (y, c, lab) => `<line x1="0" x2="${W}" y1="${y}" y2="${y}" style="stroke:${c}" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${W - 4}" y="${y - 5}" text-anchor="end" style="fill:${c}" font-size="11" font-weight="700">${lab}</text>`;
    const us = DATA && DATA.books && DATA.books.US;
    const nSym = DATA ? Object.values(DATA.books).reduce((a, b) => a + (b.n_symbols_traded || 0), 0) : null;
    const dt = DATA && /^\d{4}-\d{2}-\d{2}$/.test(DATA.data_through || "") ? new Date(DATA.data_through + "T12:00:00").toLocaleDateString(locale()) : "";
    const facts = [
      nSym ? [ic("radar"), fmtNum(nSym), t("radar.fScan"), "var(--c-violet)"] : null,
      us ? [ic("trophy"), nf(us.track_record.win_rate, 1) + "%", t("radar.fWin"), "var(--c-amber)"] : null,
      dt ? [ic("history"), dt, t("radar.fUpd"), "var(--c-cyan)"] : null,
    ].filter(Boolean);
    host.innerHTML = `
      ${facts.length ? `<div class="rp-facts">${facts.map(f => `<div class="rp-fact" style="--tone:${f[3]}"><span class="rp-fic">${f[0]}</span><b>${f[1]}</b><small>${f[2]}</small></div>`).join("")}</div>` : ""}
      <div id="intraHost"></div>
      <div class="rp-wrap">
        <div class="rp-mock" aria-hidden="true">
          <div class="rp-pills"><span class="rp-pill on"><b>●●</b> ${t("sig.active")}</span><span class="rp-pill"><b>●●</b> ${t("sig.monitoring")}</span></div>
          <div class="rp-chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
            <path d="${path}" fill="none" style="stroke:var(--c-cyan)" stroke-width="2.4"/>
            ${lvl(40, "var(--pos)", t("sig.tp"))}${lvl(78, "var(--c-cyan)", t("sig.entry"))}${lvl(128, "var(--neg)", t("sig.stop"))}
          </svg></div>
          <table class="sig-table rp-table"><thead><tr><th>${t("sig.ticker")}</th><th class="num">${t("sig.price")}</th><th class="num">${t("sig.entry")}</th><th class="num">${t("sig.stop")}</th><th class="num">${t("sig.tp")}</th><th class="num">R:R</th></tr></thead>
          <tbody>${rows.map(r => `<tr><td class="tk-cell">▮▮▮▮ <span class="mkt">${r.mkt}</span></td><td class="num">${nf(r.px, 2)}</td><td class="num">${nf(r.entry, 2)}</td><td class="num neg">${nf(r.stop, 2)}</td><td class="num pos">${nf(r.tp, 2)}</td><td class="num">${nf(r.rr, 2)}</td></tr>`).join("")}</tbody></table>
        </div>
        <div class="rp-overlay">
          <div class="rp-card">
            <div class="rp-lock">${ic("lock")}</div>
            <div class="rg-title">${t("radar.gateT")}</div>
            <ul class="rp-list">
              <li>${ic("target")}${t("radar.b1")}</li>
              <li>${ic("trend")}${t("radar.b2")}</li>
              <li>${ic("globe")}${t("radar.b3")}</li>
            </ul>
            <a class="btn btn-primary btn-lg" href="plans.html">${t("radar.gateCta")}</a>
            <a class="rg-alt" href="performance.html">${t("radar.gateAlt")}</a>
            <div class="rp-note">${t("radar.mockNote")}</div>
          </div>
        </div>
      </div>`;
    renderIntraPublic();
  }
  function moLabel(ym) { const [y, m] = ym.split("-"); return `${MONTHS[LANG][+m - 1]}/${y.slice(2)}`; }
  function renderReplay(k) {
    const rows = (DATA.books[k].monthly_results || []).slice().reverse();
    const val = r => (r.ret_pct != null ? r.ret_pct : 0);
    const maxAbs = Math.max(0.01, ...rows.map(r => Math.abs(val(r))));
    const body = rows.map(r => {
      const v = val(r), pos = v >= 0, w = Math.round(Math.abs(v) / maxAbs * 90) + 6;
      return `<tr><td class="mr-mo">${moLabel(r.month)}</td><td class="num">${r.n_trades}</td><td class="num">${nf(r.win_rate, 0)}%</td>
        <td class="num"><span class="mr-r ${pos ? "pos" : "neg"}">${pos ? "+" : ""}${nf(v, 1)}%</span></td>
        <td><span class="mr-bar" style="width:${w}px;background:${pos ? "var(--pos)" : "var(--neg)"}"></span></td></tr>`;
    }).join("");
    $("#replayHost").innerHTML = `<table class="mr-table">
      <thead><tr><th>${t("rep.month")}</th><th class="num">${t("rep.trades")}</th><th class="num">${t("rep.win")}</th><th class="num">${t("rep.avg")}</th><th>${t("rep.trend")}</th></tr></thead>
      <tbody>${body}</tbody></table>`;
  }
  function buildTrust() {
    const tr = [["trust.b1", "database", "var(--c-cyan)"], ["trust.b2", "cpu", "var(--c-violet)"],
                ["trust.b3", "receipt", "var(--c-amber)"], ["trust.b4", "dice", "var(--c-green)"]];
    $("#trustGrid").innerHTML = tr.map(([k, i, c]) => `<div class="rule" style="--tone:${c}"><div class="n">${ic(i)}</div><p>${t(k)}</p></div>`).join("");
  }

  /* ---- pricing (USD, Stripe-ready) ---- */
  let CYCLE = "monthly";
  function subscribe(tier) {
    track("plan_click", { tier, cycle: CYCLE, via: "card" });
    const link = stripeLinks()[tier] && stripeLinks()[tier][CYCLE];
    if (!USER) { localStorage.setItem("seven7-intent", tier + ":" + CYCLE); location.href = "register.html"; return; }
    if (!link) { location.href = "account.html"; return; }          // checkout ainda não configurado
    const u = new URL(link);
    u.searchParams.set("client_reference_id", USER.id + ":" + tier.toLowerCase());
    if (USER.email) u.searchParams.set("prefilled_email", USER.email);
    location.href = u.toString();
  }
  const PIX_SVG = `<svg class="ic pix-ic" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.6 9.2 5.4l2.1 2.1a1 1 0 0 0 1.4 0l2.1-2.1L12 2.6Zm6.6 6.6-2.1 2.1a1 1 0 0 0 0 1.4l2.1 2.1 2.8-2.8-2.8-2.8Zm-13.2 0L2.6 12l2.8 2.8 2.1-2.1a1 1 0 0 0 0-1.4L5.4 9.2Zm6.6 6.6a1 1 0 0 0-.7.3l-2.1 2.1 2.8 2.8 2.8-2.8-2.1-2.1a1 1 0 0 0-.7-.3Zm-2.3-6.9a2 2 0 0 1 1.4-.6h1.8a2 2 0 0 1 1.4.6l2.6 2.6a.8.8 0 0 1 0 1.1l-2.6 2.6a2 2 0 0 1-1.4.6h-1.8a2 2 0 0 1-1.4-.6l-2.6-2.6a.8.8 0 0 1 0-1.1l2.6-2.6Z"/></svg>`;
  // ===== BLACK FRIDAY 2026: acesso VITALÍCIO = pagamento único de 50% do plano anual (cartão ou Pix), até 30/11 23:59 =====
  // O valor e o prazo valem no servidor (função "vitalicio"); aqui é só a vitrine.
  const BF_FIM = Date.parse("2026-12-01T02:59:59Z");
  const bfAtiva = () => Date.now() < BF_FIM;
  const BF_PRECO = { BRL: { PRO: 650 }, USD: { PRO: 138 } };      // plano único: 50% do anual
  const BF_CHEIO = { BRL: { PRO: 1300 }, USD: { PRO: 276 } };
  // depois de entrar/criar conta com uma compra pendente: volta para a oferta certa
  const destinoIntent = () => { let i = null; try { i = localStorage.getItem("seven7-intent"); } catch (e) { /* sem storage */ }
    return i ? (/:vitalicio$/.test(i) && bfAtiva() ? "plans.html#black-friday" : "plans.html") : null; };
  async function payVitalicio(tier, metodo, btn) {
    track("plan_click", { tier, cycle: "vitalicio", via: metodo });
    if (!USER || PREVIEW) { lsSet("seven7-intent", String(tier).toUpperCase() + ":vitalicio"); location.href = PREVIEW ? "plans.html#black-friday" : "register.html"; return; }
    if (!sb) return;
    const { data } = await sb.auth.getSession(), token = data && data.session && data.session.access_token;
    if (!token) { location.href = "login.html"; return; }
    const old = btn ? btn.innerHTML : ""; if (btn) { btn.disabled = true; btn.innerHTML = t("bf.abrindo"); }
    try {
      const r = await fetch(`${SUPABASE_URL}/functions/v1/vitalicio`, { method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + token, apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({ tier: String(tier).toLowerCase(), metodo, moeda: brlOn() ? "brl" : "usd" }) });
      const j = await r.json().catch(() => ({}));
      if (j.url) { location.href = j.url; return; }
      if (btn) { btn.insertAdjacentHTML("afterend", `<p class="bf-err">${t(j.error === "encerrada" ? "bf.encerrada" : "pix.err")}</p>`); }
    } catch (e) { if (btn) btn.insertAdjacentHTML("afterend", `<p class="bf-err">${t("pix.err")}</p>`); }
    if (btn) { btn.disabled = false; btn.innerHTML = old; }
  }
  function bfContagem(el) {
    const tick = () => {
      if (!el.isConnected) return;
      const ms = BF_FIM - Date.now();
      if (ms <= 0) { el.textContent = t("bf.encerrada"); return; }
      const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
      el.textContent = interp(t("bf.faltam"), { d, h, m });
      setTimeout(tick, 30000);
    };
    tick();
  }
  function renderBlackFriday() {
    const grid = $("#pricingGrid"); if (!grid) return;
    let host = $("#black-friday");
    if (!bfAtiva()) { if (host) host.remove(); return; }
    if (!host) { host = document.createElement("div"); host.id = "black-friday"; host.className = "bf-wrap"; grid.parentNode.insertBefore(host, grid.previousElementSibling && grid.previousElementSibling.id === "billingToggle" ? grid.previousElementSibling : grid); }
    const moeda = brlOn() ? "BRL" : "USD", sym = moeda === "BRL" ? "R$ " : "US$ ";
    const num = v => sym + v.toLocaleString(locale());
    const ui = { BEGINNER: ["sprout", "var(--c-green)"], PRO: ["rocket", "var(--c-cyan)"], ELITE: ["crown", "var(--c-amber)"] };
    host.innerHTML = `<div class="bf-head">
        <p class="bf-kicker">Black Friday</p>
        <h2 class="bf-title">${t("bf.titulo")}</h2>
        <p class="bf-sub">${t("bf.sub")}</p>
        <p class="bf-tempo" id="bfTempo"></p>
      </div>
      <div class="bf-grid bf-uno">${["PRO"].map(tier => `
        <div class="bf-card bf-top" style="--tone:${ui[tier][1]}">
          <div class="price-tier"><span class="pt-ic">${ic(ui[tier][0])}</span>${PLANS[0].nome[LANG]}</div>
          <div class="bf-de">${interp(t("bf.de"), { v: num(BF_CHEIO[moeda][tier]) })}</div>
          <div class="bf-por">${num(BF_PRECO[moeda][tier])}</div>
          <div class="bf-uma">${t("bf.umaVez")}</div>
          <ul class="bf-feats"><li>${t("bf.f1")}</li><li>${t("bf.f2")}</li><li>${t("bf.f3")}</li></ul>
          ${moeda === "BRL" ? `<button class="btn btn-pix btn-block" data-bf="${tier}" data-m="pix">${PIX_SVG}${t("bf.pix")}</button>` : ""}
          <button class="btn btn-primary btn-block" data-bf="${tier}" data-m="card">${t("bf.cartao")}</button>
        </div>`).join("")}</div>
      <p class="bf-nota">${t("bf.nota")}</p>`;
    host.querySelectorAll("button[data-bf]").forEach(b => b.onclick = () => payVitalicio(b.dataset.bf, b.dataset.m, b));
    bfContagem($("#bfTempo"));
  }
  async function payPix(tier, cycle, btn) {
    track("plan_click", { tier, cycle, via: "pix" });
    if (!USER || PREVIEW) { lsSet("seven7-intent", String(tier).toUpperCase() + ":" + cycle); location.href = PREVIEW ? "plans.html" : "register.html"; return; }
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    const token = data && data.session && data.session.access_token;
    if (!token) { location.href = "login.html"; return; }
    const old = btn ? btn.innerHTML : ""; if (btn) { btn.disabled = true; btn.innerHTML = t("pix.opening"); }
    try {
      const r = await fetch(`${SUPABASE_URL}/functions/v1/${PIX_FN}`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + token, apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({ tier: String(tier).toLowerCase(), cycle }),
      });
      const j = await r.json().catch(() => ({}));
      if (j.url) { location.href = j.url; return; }
      alert(t(j.error === "pix_limit" ? "pix.limitNote" : "pix.err"));
    } catch (e) { alert(t("pix.err")); }
    if (btn) { btn.disabled = false; btn.innerHTML = old; }
  }
  function renderPricing() {
    const brl = brlOn();
    const cur = brl ? "R$" : "$";
    const FREE_FEATS = [
      { en: "Full portfolio quant — volatility, drawdown, VaR/ES, beta, risk contribution", pt: "Quantificação completa da carteira — volatilidade, drawdown, VaR/ES, beta, contribuição ao risco" },
      { en: "HRP (López de Prado) allocation + efficient frontier", pt: "Alocação HRP (López de Prado) + fronteira eficiente" },
      { en: "Any asset: BR/US stocks, FIIs, ETFs, crypto, fixed income (CDI, IPCA+, fixed rate)", pt: "Qualquer ativo: ações BR/EUA, FIIs, ETFs, cripto, renda fixa (CDI, IPCA+, Pré)" },
      { en: "Seven7 Terminal — news, macro, curves, quotes, heatmaps", pt: "Terminal Seven7 — notícias, macro, curvas, cotações, mapas de calor" },
      { en: "Quant tools — position size, VaR, Kelly, drawdown, diversification", pt: "Ferramentas quant — tamanho de posição, VaR, Kelly, drawdown, diversificação" },
      { en: "Portfolio in BRL or USD, updated daily", pt: "Carteira em BRL ou USD, atualizada todo dia" },
    ];
    const freeCard = `<div class="price-card price-free" style="--tone:var(--c-green)">
        <div class="price-tier"><span class="pt-ic">${ic("gauge")}</span>${t("plan.freeTier")}</div>
        <div class="price-amt">${cur}0 <span>${t("plan.freePrice")}</span></div>
        <div class="price-sub">${t("price.cancel")}</div>
        <ul class="price-feats">${FREE_FEATS.map(f => `<li>${f[LANG]}</li>`).join("")}</ul>
        ${USER && USER.id !== "preview" ? `<a class="btn btn-ghost btn-block" href="members.html">${t("plan.freeIn")}</a>` : `<a class="btn btn-ghost btn-block" href="register.html">${t("plan.freeCta")}</a>`}
      </div>`;
    $("#pricingGrid").innerHTML = freeCard + PLANS.map(p => {
      const bp = brl ? BRL_PRICES[p.tier] : null;
      const mo = brl ? bp.monthly : p.monthly;
      const annualBilled = brl ? bp.annual : Math.round(p.monthly * (1 - p.disc)) * 12;
      const annualMo = Math.round(annualBilled / 12);
      const price = CYCLE === "annual" ? annualMo : mo;
      const discPct = mo > 0 ? Math.round((1 - annualBilled / (mo * 12)) * 100) : 0;
      const sub = CYCLE === "annual" ? `<span class="price-strike">${cur}${mo}</span> ${t("price.billed")} ${cur}${annualBilled.toLocaleString(locale())}/${t("price.year")}` : t("price.cancel");
      const save = CYCLE === "annual" ? `<div class="price-save">−${discPct}%</div>` : "";
      let featList = p.feats.slice();
      if (p.cycleFeat) featList = [featList[0], ...p.cycleFeat[CYCLE], ...featList.slice(1)];
      const feats = featList.map(f => `<li class="${f[0] ? "" : "off"} ${f[2] || ""}">${f[1][LANG]}</li>`).join("");
      const tierUi = { BEGINNER: ["sprout", "var(--c-green)"], PRO: ["rocket", "var(--c-cyan)"], ELITE: ["crown", "var(--c-amber)"] }[p.tier] || ["star", "var(--accent)"];
      return `<div class="price-card ${p.featured ? "featured" : ""}" style="--tone:${tierUi[1]}">
        ${p.badge ? `<div class="price-badge">${p.badge[LANG]}</div>` : ""}${save}
        <div class="price-tier"><span class="pt-ic">${ic(tierUi[0])}</span>${p.nome ? p.nome[LANG] : p.tier}</div>
        <div class="price-amt">${cur}${price} <span>${t("price.perMonth")}</span></div>
        <div class="price-sub">${sub}</div>
        <ul class="price-feats"><li class="all-free">${t("plan.allFree")}</li>${feats}</ul>
        <a class="btn ${p.featured ? "btn-primary" : "btn-ghost"} btn-block" data-tier="${p.tier}" href="#">${p.cta[LANG]}</a>
        ${brl && PIX_ENABLED ? ((CYCLE === "annual" ? annualBilled : mo) > PIX_MAX_BRL
          ? `<div class="pix-note">${PIX_SVG}${t("pix.limitNote")}</div>`
          : `<button class="btn btn-pix btn-block" data-pix="${p.tier}">${PIX_SVG}${t("pix.pay")}</button>
             <div class="pix-sub">${t(CYCLE === "annual" ? "pix.subA" : "pix.subM")}</div>`) : ""}
      </div>`;
    }).join("");
    renderBlackFriday();
    $$("#pricingGrid a[data-tier]").forEach(a => a.onclick = ev => { ev.preventDefault(); subscribe(a.dataset.tier); });
    $$("#pricingGrid button[data-pix]").forEach(b => b.onclick = () => payPix(b.dataset.pix, CYCLE, b));
  }
  function initBilling() {
    const tg = $("#billingToggle"); if (!tg) return;
    tg.querySelectorAll(".bt-opt").forEach(b => b.onclick = () => {
      tg.querySelectorAll(".bt-opt").forEach(x => x.classList.remove("on")); b.classList.add("on"); CYCLE = b.dataset.cycle; renderPricing();
    });
  }

  /* ---- auth (Supabase) ---- */
  async function initAuth() {
    try {
      const mod = await import("https://esm.sh/@supabase/supabase-js@2.117.2");
      sb = mod.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      const { data } = await sb.auth.getSession();
      // preserva o USER semeado pelo preview localhost (sem sessao real) — nao afeta producao
      USER = data?.session?.user || (PREVIEW ? USER : null);
      await loadProfile();
      if (STANDALONE && USER && document.body.dataset.page === "home" && !location.hash && /utm_source=app/.test(location.search)) { location.replace("members.html"); return; }
      updateAuthUI(); renderAccount(); renderMemberSignals(); renderPortfolio(); renderDivSignals(); renderMembers(); renderKmlmCard(); renderMonitor(); renderTerminal();
      // Ao voltar para a aba o Supabase reconfere a sessão e emite SIGNED_IN / TOKEN_REFRESHED de novo com o MESMO usuário.
      // Redesenhar nesses casos apagava o que a pessoa estava digitando (ex.: formulário de adicionar ativo). Só redesenha
      // quando a pessoa realmente entra, sai ou troca de conta.
      let quem = USER ? USER.id : null;
      sb.auth.onAuthStateChange(async (_ev, session) => {
        const novo = session?.user || (PREVIEW ? USER : null);
        if ((novo ? novo.id : null) === quem) { if (novo) USER = novo; return; }
        quem = novo ? novo.id : null;
        USER = novo; await loadProfile(); updateAuthUI(); renderAccount(); renderMemberSignals(); renderPortfolio(); renderDivSignals(); renderMembers(); renderKmlmCard(); renderMonitor(); renderTerminal();
      });
    } catch (e) { console.error("auth init failed", e); renderAccount(); }
    // ponte mínima para páginas com script próprio (lab.js): cliente, usuário e acesso
    window.S7 = { pronto: true, sb: () => sb, user: () => USER, isMember, payload: fetchMemberPayload, carteira: pfCarteira };
    document.dispatchEvent(new Event("s7:auth"));
    wireAuthForms();
  }
  async function loadProfile() {
    if (PREVIEW) return;            // preview localhost: mantém o perfil simulado (sem consultar o banco)
    PROFILE = null;
    if (!sb || !USER) return;
    try { const { data } = await sb.from("profiles").select("*").eq("id", USER.id).single(); PROFILE = data || null; } catch (e) { PROFILE = null; }
  }
  // faixa do teste grátis (abaixo do menu): dias restantes ou aviso de encerramento
  function renderTrialBar() {
    const root = $("#nav-root"); if (!root) return;
    let vb = $("#verifBar");
    if (verifPendente() && !verifVencida()) {
      if (!vb) { vb = document.createElement("div"); vb.id = "verifBar"; vb.className = "trial-bar verif-bar"; root.appendChild(vb); }
      vb.innerHTML = `<span class="tb-ic">${ic("lock")}</span><span class="tb-msg">${interp(t("ver.bar"), { n: verifDiasRest() })} <em id="verBarMsg" role="status" aria-live="polite"></em></span>
        <button class="btn btn-ghost tb-cta" id="verBarBtn">${t("ver.resend")}</button>`;
      $("#verBarBtn").onclick = e => reenviaVerif(e.currentTarget, $("#verBarMsg"));
    } else if (vb) vb.remove();
    let bar = $("#trialBar");
    const pd = USER ? pixDaysLeft() : null;
    if (pd != null && pd <= 5) {
      if (!bar) { bar = document.createElement("div"); bar.id = "trialBar"; root.appendChild(bar); }
      const until = pixUntil().toLocaleDateString(locale());
      const graceEnd = new Date(pixUntil().getTime() + PIX_GRACE_DAYS * 86400000).toLocaleDateString(locale());
      const msg = pixExpired() ? interp(t("pix.barEnded"), { d: until })
        : pd <= 0 ? interp(t("pix.barGrace"), { d: until, g: graceEnd })
        : pd === 1 ? t("pix.barLast") : interp(t("pix.bar"), { n: pd, d: until });
      bar.className = "trial-bar" + (pd <= 0 ? " ended" : "");
      bar.innerHTML = `<span class="tb-ic">${PIX_SVG}</span><span class="tb-msg">${msg}</span>
        <button class="btn btn-primary tb-cta" id="pixRenewBar">${t("pix.renew")}</button>`;
      $("#pixRenewBar").onclick = e => payPix(PROFILE.plan, PROFILE.billing_cycle || "monthly", e.currentTarget);
      return;
    }
    const on = USER && isTrial(), ended = USER && trialExpired();
    if (!on && !ended) { if (bar) bar.remove(); return; }
    if (!bar) { bar = document.createElement("div"); bar.id = "trialBar"; root.appendChild(bar); }
    const n = trialDaysLeft();
    const msg = ended ? t("trial.barEnded") : n <= 1 ? t("trial.barLast") : interp(t("trial.bar"), { n });
    bar.className = "trial-bar" + (ended ? " ended" : "");
    bar.innerHTML = `<span class="tb-ic">${ic(ended ? "lock" : "sparkles")}</span><span class="tb-msg">${msg}</span>
      <a class="btn btn-primary tb-cta" href="plans.html">${t("trial.cta")}</a>`;
  }
  function updateAuthUI() {
    renderTrialBar();
    const host = $("#navAuth"); if (!host) return;
    if (USER) {
      const name = USER.user_metadata?.name || USER.email;
      const badge = isMember() ? `<span class="nav-plan">${LANG === "pt" ? "COMPLETO" : "COMPLETE"}${isTrial() ? " · " + t("trial.tag") : ""}</span>` : "";
      const desk = `<a class="btn btn-desk" href="members.html">${ic("desk")}${t("nav.desk")}</a>`;
      host.innerHTML = `${desk}<a class="nav-user" href="account.html" title="${esc(USER.email)}">${ic("user")}<span class="nav-name">${esc(name)}</span>${badge}</a><button class="btn btn-ghost" id="logoutBtn">${t("auth.logout")}</button>`;
      const lb = $("#logoutBtn"); if (lb) lb.onclick = async () => { if (sb) await sb.auth.signOut(); location.href = "index.html"; };
    } else {
      host.innerHTML = `<a class="btn btn-ghost" href="login.html">${t("nav.login")}</a><a class="btn btn-primary" href="register.html">${t("nav.free")}</a>`;
    }
  }
  // ---- Turnstile: verificação anti-robô (normalmente invisível; só pede um clique se desconfiar) ----
  let TS_TOKEN = null, TS_ID = null;
  function initTurnstile(form) {
    if (!TURNSTILE_SITEKEY) return;
    const box = document.createElement("div"); box.className = "cf-ts";
    const msg = form.querySelector(".auth-msg"); form.insertBefore(box, msg || form.querySelector("button[type=submit]"));
    window.s7TsLoad = () => {
      TS_ID = window.turnstile.render(box, {
        sitekey: TURNSTILE_SITEKEY, theme: "auto", size: "flexible", language: LANG === "pt" ? "pt-br" : "en",
        callback: tk => { TS_TOKEN = tk; }, "expired-callback": () => { TS_TOKEN = null; }, "error-callback": () => { TS_TOKEN = null; },
      });
    };
    const sc = document.createElement("script");
    sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=s7TsLoad"; sc.async = true; sc.defer = true;
    document.head.appendChild(sc);
  }
  const tsReset = () => { TS_TOKEN = null; try { if (window.turnstile && TS_ID != null) window.turnstile.reset(TS_ID); } catch (e) {} };
  function wireAuthForms() {
    const f = $(".auth-form"); if (!f) return;
    const page = document.body.dataset.page;
    const msg = f.querySelector(".auth-msg");
    const show = (txt, ok) => { if (!msg) return; msg.textContent = txt; msg.classList.add("show"); msg.classList.toggle("err", !ok); };
    initTurnstile(f);
    f.onsubmit = async ev => {
      ev.preventDefault();
      if (!sb) { show(t("auth.unavailable"), false); return; }
      if (TURNSTILE_SITEKEY && !TS_TOKEN) { show(t("auth.captcha"), false); return; }
      const captchaToken = TS_TOKEN || undefined;
      const btn = f.querySelector("button[type=submit]"); if (btn) btn.disabled = true;
      try {
        if (page === "register") {
          const name = ($("#rg-name") || {}).value?.trim() || "";
          const email = $("#rg-email").value.trim(), pass = $("#rg-pass").value;
          if (pass.length < 8) { show(t("auth.pwShort"), false); return; }   // mínimo 8 caracteres
          const { data: su, error } = await sb.auth.signUp({ email, password: pass, options: { data: { name }, emailRedirectTo: new URL(".", location.href).href, captchaToken } });
          if (error) throw error;
          track("signup");
          if (su && su.session) {                                    // conta liberada na hora; a confirmação vai por e-mail (7 dias)
            show(t("auth.created"), true);
            USER = su.session.user;
            await reenviaVerif(null, null);
            setTimeout(() => location.href = destinoIntent() || "members.html", 1200);
          } else {
            show(t("auth.checkEmail"), true);
          }
          f.querySelectorAll("input").forEach(i => i.value = "");
        } else {
          const email = $("#li-email").value.trim(), pass = $("#li-pass").value;
          const { error } = await sb.auth.signInWithPassword({ email, password: pass, options: { captchaToken } });
          if (error) throw error;
          show(t("auth.loginOk"), true);
          const intent = localStorage.getItem("seven7-intent");
          track("login");
          setTimeout(() => location.href = intent ? destinoIntent() : "members.html", 900);
        }
      } catch (e) {
        show(interp(t("auth.err"), { msg: (e && e.message) || e }), false);
      } finally { if (btn) btn.disabled = false; f.querySelectorAll('input[type="password"]').forEach(i => i.value = ""); tsReset(); }
    };
  }

  /* ---- members signals dashboard ---- */
  let SIGNALS = [], SIG_FILTER = "ALL", SIG_SEL = null, STATE_VIEW = "ACTIVE", tvLoading = false;
  // ---- o que o usuário JÁ TEM no portfólio (p/ marcar "No portfólio" e deixar só o novo em destaque) ----
  // Só posições em aberto contam: operação encerrada (ganhou/perdeu) não bloqueia um sinal novo no mesmo ativo.
  let HELD = null;   // Map "estratégia:mercado:ticker" -> posição
  const heldKey = (strategy, market, tk) => `${strategy || "po3"}:${market}:${String(tk).replace(/\.SA$/, "")}`;
  const heldInfo = (strategy, market, tk) => (HELD && HELD.get(heldKey(strategy, market, tk))) || null;
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  function setHeld(positions) {
    HELD = new Map();
    (positions || []).forEach(p => { if (p.status === "won" || p.status === "lost") return; HELD.set(heldKey(p.strategy, p.market, p.ticker), p); });
  }
  async function loadHeld(force) {
    if (HELD && !force) return HELD;
    if (PREVIEW) { setHeld(previewPortfolio().positions); return HELD; }
    if (!sb || !USER || !isMember()) { HELD = new Map(); return HELD; }
    try { const { data } = await sb.from("portfolio_positions").select("ticker,market,strategy,status,added_at"); setHeld(data); }
    catch (e) { HELD = new Map(); }
    return HELD;
  }
  const heldDate = p => p && p.added_at ? new Date(String(p.added_at).slice(0, 10) + "T12:00:00").toLocaleDateString(locale()) : "";
  const heldTag = () => `<span class="held-tag">${ic("check")}${t("held.tag")}</span>`;
  const onlyNewToggle = (id, on, n) => `<label class="only-new"><input type="checkbox" id="${id}" ${on ? "checked" : ""}> ${interp(t("held.hide"), { n })}</label>`;
  const stClass = s => (s === "ACTIVE" ? "active" : s === "MONITORING" ? "wait" : "flat");
  const stLabel = s => (s === "ACTIVE" ? t("sig.stActive") : s === "MONITORING" ? t("sig.stMon") : t("sig.stFlat"));

  async function renderMemberSignals() {
    if (document.body.dataset.page !== "signals") return;
    const host = $("#radarHost"), tabsHost = $("#radarTabs");
    if (!host) return;
    let data = null, error = null;
    if (PREVIEW) {
      data = previewSignals();                 // localhost preview only (nunca lê o banco com o id falso)
    } else if (sb && isMember()) {
      host.innerHTML = `<p class="muted-note">${t("sig.loading")}</p>`;
      ({ data, error } = await sb.from("signals").select("*"));
    } else { return; }
    if (error) { host.innerHTML = `<p class="muted-note">${t("sig.err")}</p>`; return; }
    SIGNALS = (data || []).filter(s => !s.ticker.startsWith("__")).sort((a, b) => a.ticker.localeCompare(b.ticker));  // ordem alfabética; exclui meta (__HEDGE__)
    const filters = [["ALL", t("sig.all")], ["US", "US"], ["BR", "BR"]];
    if (tabsHost) {
      tabsHost.innerHTML = filters.map(f => `<button class="book-tab ${SIG_FILTER === f[0] ? "on" : ""}" data-f="${f[0]}">${f[1]}</button>`).join("");
      tabsHost.querySelectorAll(".book-tab").forEach(b => b.onclick = () => {
        tabsHost.querySelectorAll(".book-tab").forEach(x => x.classList.remove("on")); b.classList.add("on");
        SIG_FILTER = b.dataset.f; SIG_SEL = null; paintSignals();
      });
    }
    host.innerHTML = `
      <div class="sig-upgradenote">${t("sig.upgradeNote")}</div>
      <div class="sig-viewbar" id="sigViewbar"></div>
      <div class="sig-chartcard">
        <div class="sig-charthead" id="sigChartHead"></div>
        <div class="tvchart" id="tvChart"></div>
        <div class="sig-levels" id="sigLevels"></div>
        <div class="sig-trailnote" id="sigTrailNote"></div>
        <div class="sig-add" id="sigAdd"></div>
      </div>
      <div class="sig-tablewrap"><table class="sig-table" id="sigTable"></table></div>
      <div id="riskCmp"></div>`;
    await Promise.all([loadHeld(), loadIntraday()]);
    paintSignals();
    renderRiskCmp();
  }

  // ---- Quanto arriscar por operação: métricas completas por nível (risk_levels.json, 10 anos) ----
  let RISKLV = null, RC_MKT = "US", RC_ACC = "cash";
  function loadRiskLevels(cb) {
    if (RISKLV) { if (cb) cb(); return; }
    fetch("data/risk_levels.json?d=" + new Date().toISOString().slice(0, 10))
      .then(r => r.json()).then(d => { RISKLV = d; if (cb) cb(); }).catch(() => { RISKLV = {}; if (cb) cb(); });
  }
  const fmtMonth = d => { const [y, m] = String(d).split("-"); return `${MONTHS[LANG][+m - 1]}/${y}`; };
  function renderRiskCmp() {
    const host = $("#riskCmp"); if (!host) return;
    loadRiskLevels(() => {
      const b = RISKLV && RISKLV.books && RISKLV.books[RC_MKT]; if (!b) { host.innerHTML = ""; return; }
      const sel = parseFloat(lsGet("seven7-risk")) || RISK_DEFAULT;
      const rows = (RISKLV.levels || []).map(lv => {
        const m = b[RC_ACC][String(lv)]; if (!m) return "";
        const cls = [lv === sel ? "sel" : "", lv >= 1 ? "high" : lv >= 0.5 ? "mid" : ""].join(" ");
        const lvl = `<td class="rc-lv">${nf(lv, 2)}%${lv === RISK_DEFAULT ? `<small>${t("sig.spLevel")}</small>` : ""}</td>`;
        if (m.ruin) return `<tr class="${cls} ruin">${lvl}<td colspan="7" class="rc-ruin">${ic("x")}${interp(t("risk.ruinRow"), { d: fmtMonth(m.ruin) })}</td></tr>`;
        const fit = RC_ACC === "cash" ? `${nf((m.taken - m.partial) / b.n_trades * 100, 0)}%` : "100%";
        return `<tr class="${cls}">${lvl}
          <td class="num ${m.cagr >= 0 ? "pos" : "neg"}">${fmtPct(m.cagr)}</td>
          <td class="num neg">${nf(m.max_dd, 1)}%</td>
          <td class="num ${m.worst_year >= 0 ? "" : "neg"}">${nf(m.worst_year, 1)}%</td>
          <td class="num">${m.vol != null ? nf(m.vol, 1) + "%" : "—"}</td>
          <td class="num">${m.sharpe != null ? nf(m.sharpe, 2) : "—"}</td>
          <td class="num">${m.expo_avg != null ? nf(m.expo_avg, 0) + "%" : "—"}</td>
          <td class="num">${fit}</td></tr>`;
      }).join("");
      const seg = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(o => `<button data-v="${o[0]}" class="${cur === o[0] ? "on" : ""}">${o[1]}</button>`).join("")}</div>`;
      host.innerHTML = `<div class="chart-card rc-card">
        <div class="rc-head"><span class="rc-ic">${ic("gauge")}</span><div>
          <div class="chart-title">${t("risk.title")}</div><div class="chart-sub">${t("risk.sub")}</div></div></div>
        <ul class="rc-facts">
          <li>${ic("fall")}<span>${t("risk.f1")}</span></li>
          <li>${ic("wallet")}<span>${t("risk.f2")}</span></li>
          <li>${ic("trend")}<span>${t("risk.f3")}</span></li>
        </ul>
        <div class="rc-controls">${seg("rcMkt", [["US", t("book.us")], ["BR", t("book.br")]], RC_MKT)}
          ${seg("rcAcc", [["cash", t("risk.cash")], ["lev", t("risk.lev")]], RC_ACC)}</div>
        <div class="table-wrap"><table class="sig-table rc-table"><thead><tr>
          <th>${t("risk.hLevel")}</th><th class="num">${t("risk.hCagr")}</th><th class="num">${t("risk.hDD")}</th>
          <th class="num">${t("risk.hWorst")}</th><th class="num">${t("risk.hVol")}</th><th class="num">Sharpe</th>
          <th class="num">${t("risk.hExpo")}</th><th class="num">${t("risk.hFit")}</th></tr></thead><tbody>${rows}</tbody></table></div>
        <p class="rc-foot">${interp(t(RC_ACC === "cash" ? "risk.footCash" : "risk.footLev"), { fin: nf(((RISKLV.fin || {})[RC_MKT] || 0) * 100, 0) })} ${t("risk.foot")}</p>
      </div>`;
      $$("#rcMkt button").forEach(bt => bt.onclick = () => { RC_MKT = bt.dataset.v; renderRiskCmp(); });
      $$("#rcAcc button").forEach(bt => bt.onclick = () => { RC_ACC = bt.dataset.v; renderRiskCmp(); });
    });
  }
  function paintSignals() {
    const mkt = SIGNALS.filter(s => SIG_FILTER === "ALL" || s.market === SIG_FILTER);
    const cnt = st => mkt.filter(s => s.state === st).length;
    const views = [["ACTIVE", t("sig.active"), cnt("ACTIVE"), "pos"], ["MONITORING", t("sig.monitoring"), cnt("MONITORING"), "wait"]];
    if (cnt("FLAT") > 0) views.push(["FLAT", t("sig.flat"), cnt("FLAT"), ""]);
    if (!views.find(v => v[0] === STATE_VIEW && v[2] > 0)) STATE_VIEW = (views.find(v => v[2] > 0) || views[0])[0];
    const vb = $("#sigViewbar");
    if (vb) {
      vb.innerHTML = views.map(v => `<button class="sig-vpill ${STATE_VIEW === v[0] ? "on" : ""}" data-v="${v[0]}"><span class="vn ${v[3]}">${v[2]}</span><span class="vl">${v[1]}</span></button>`).join("")
        + `<div class="sig-vupd"><span class="vn">${DATA && /^\d{4}-\d{2}-\d{2}$/.test(DATA.data_through || "") ? new Date(DATA.data_through + "T12:00:00").toLocaleDateString(locale()) : (DATA ? DATA.data_through : "")}</span><span class="vl">${t("sig.updated")}</span></div>`
        + ["US", "BR"].map(m => {
          const d = INTRA && INTRA[m];
          if (!d || (SIG_FILTER !== "ALL" && SIG_FILTER !== m)) return "";
          const st = intraStamp(d, m);
          return st.isToday ? `<div class="sig-vupd"><span class="vn">${st.lbl}</span><span class="vl">${t(m === "BR" ? "sig.intraBR" : "sig.intraUS")} · ${st.delay}</span></div>` : "";
        }).join("");
      vb.querySelectorAll(".sig-vpill").forEach(b => b.onclick = () => { STATE_VIEW = b.dataset.v; SIG_SEL = null; paintSignals(); });
    }
    // já no portfólio -> marcado e no fim da lista (ou oculto, se o usuário pedir)
    const isHeld = s => !!heldInfo("po3", s.market, s.ticker);
    const allRows = mkt.filter(s => s.state === STATE_VIEW);
    const nHeld = allRows.filter(isHeld).length;
    const onlyNew = lsGet("seven7-onlynew-sig") === "1";
    const rows = allRows.filter(s => !(onlyNew && isHeld(s))).sort((a, b) => isHeld(a) - isHeld(b));
    if (vb && nHeld) {
      vb.insertAdjacentHTML("beforeend", onlyNewToggle("sigOnlyNew", onlyNew, nHeld));
      $("#sigOnlyNew").onchange = e => { lsSet("seven7-onlynew-sig", e.target.checked ? "1" : "0"); SIG_SEL = null; paintSignals(); };
    }
    const elite = isElite();
    // distância do preço atual (intraday p/ US no pregão) até cada nível, em %
    const dist = (lvl, px) => (lvl && px ? fmtPct((lvl / px - 1) * 100) : "—");
    const head = `<thead><tr><th>${t("sig.ticker")}</th><th class="num">${t("sig.price")}</th><th class="num">${t("sig.dEntry")}</th><th class="num">${t("sig.dStop")}</th><th class="num">${t("sig.dTp")}</th><th class="num">${t("sig.entry")}</th><th class="num">${t("sig.stop")}</th><th class="num">${t("sig.tp")}</th><th class="num">R:R</th>${elite ? `<th class="num">${t("sig.cc")}</th>` : ""}</tr></thead>`;
    const body = rows.map(s => `<tr data-tk="${s.ticker}" class="${SIG_SEL === s.ticker ? "sel" : ""} ${isHeld(s) ? "held" : ""}">
        <td class="tk-cell">${s.ticker} <span class="mkt">${s.market}</span>${isHeld(s) ? heldTag() : ""}</td>
        <td class="num">${fmtNum(s.price)}</td>
        <td class="num">${dist(s.entry, s.price)}</td>
        <td class="num neg">${dist(s.stop, s.price)}</td>
        <td class="num pos">${dist(s.tp, s.price)}</td>
        <td class="num">${fmtNum(s.entry)}</td>
        <td class="num neg">${fmtNum(s.stop)}</td>
        <td class="num pos">${fmtNum(s.tp)}</td>
        <td class="num">${s.rr != null ? nf(s.rr, 2) : "—"}</td>
        ${elite ? `<td class="num">${ccTxt(s)}</td>` : ""}
      </tr>`).join("");
    const cols = elite ? 10 : 9;
    const tbl = $("#sigTable");
    if (tbl) {
      tbl.innerHTML = head + `<tbody>${body || `<tr><td colspan="${cols}" class="muted-note" style="padding:22px;text-align:center">${t("sig.none")}</td></tr>`}</tbody>`;
      tbl.querySelectorAll("tbody tr[data-tk]").forEach(tr => tr.onclick = () => selectSignal(tr.dataset.tk));
    }
    if (rows.length && (!SIG_SEL || !rows.find(s => s.ticker === SIG_SEL))) selectSignal(rows[0].ticker);
    else if (!rows.length) { ["sigChartHead", "sigLevels", "tvChart"].forEach(id => { const e = document.getElementById(id); if (e) e.innerHTML = ""; }); }
    else selectSignal(SIG_SEL);
  }

  // cereja (covered call) de um sinal: strike · venc. dd/mm · Δ · prêmio (bid) [· ⚠ balanço]
  function ccTxt(s, longo) {
    if (s.cc_strike == null) return `<span class="muted">${t("sig.ccNo")}</span>`;
    const ven = s.cc_expiry ? s.cc_expiry.slice(8, 10) + "/" + s.cc_expiry.slice(5, 7) : "—";
    let x = `@${fmtNum(s.cc_strike)} · ${t("sig.ccExp")} ${ven} · Δ${nf(s.cc_delta, 2)} · ${nf(s.cc_premium_pct, 1)}%`;
    if (s.cc_earnings) x += ` · <span title="${t("sig.ccBal")}">⚠</span>`;
    if (longo && s.cc_capital_min) x += `<br><small class="muted">${interp(t("sig.ccCap"), { c: (s.market === "BR" ? "R$ " : "US$ ") + fmtNum(Math.round(s.cc_capital_min)) })}</small>`;
    return x;
  }
  function selectSignal(ticker) {
    const s = SIGNALS.find(x => x.ticker === ticker); if (!s) return;
    SIG_SEL = ticker;
    document.querySelectorAll("#sigTable tbody tr").forEach(tr => tr.classList.toggle("sel", tr.dataset.tk === ticker));
    const elite = isElite();
    const head = $("#sigChartHead");
    if (head) head.innerHTML = `<div><span class="sig-tk">${s.ticker}</span> <span class="st ${stClass(s.state)}">${stLabel(s.state)}</span></div>
      <a class="sig-tv" href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(s.tv_symbol)}" target="_blank" rel="noopener">${t("sig.openTV")} ↗</a>`;
    // NOVA dinamica: TP estendido + trailing. TP antigo (+1R) = gatilho do trail e strike do covered call.
    const r2 = v => v == null ? null : Math.round(v * 100) / 100;
    const tpOld = (s.entry != null && s.stop != null) ? r2(2 * s.entry - s.stop) : null;   // alvo original (+1R)
    const trailStop = (s.entry != null && s.stop != null) ? r2((s.entry + s.stop) / 2) : null;
    const lv = $("#sigLevels");
    if (lv) lv.innerHTML = `
      <div class="lvl"><span class="lk">${t("sig.entry")}</span><span class="lv-v">${fmtNum(s.entry)}</span></div>
      <div class="lvl"><span class="lk">${t("sig.stop")}</span><span class="lv-v neg">${fmtNum(s.stop)}</span></div>
      <div class="lvl"><span class="lk">${t("sig.tp")}</span><span class="lv-v pos">${fmtNum(s.tp)}</span></div>
      <div class="lvl"><span class="lk">R:R</span><span class="lv-v">${s.rr != null ? nf(s.rr, 2) : "—"}</span></div>
      ${trailStop != null ? `<div class="lvl trail"><span class="lk">↗ ${t("sig.trail")}</span><span class="lv-v">${fmtNum(trailStop)}</span></div>` : ""}
      ${elite ? `<div class="lvl cc"><span class="lk">🍒 ${t("sig.cc")}</span><span class="lv-v">${ccTxt(s, true)}</span></div>` : ""}`;
    const tn = $("#sigTrailNote");
    if (tn && trailStop != null && tpOld != null) tn.innerHTML = interp(t("sig.trailNote"), { old: fmtNum(tpOld), trail: fmtNum(trailStop), tp: fmtNum(s.tp) });
    const add = $("#sigAdd");
    const held = heldInfo("po3", s.market, s.ticker);
    if (add && held) {
      // já está no portfólio: mostra a data e o atalho, sem botão de adicionar (evita duplicar)
      add.innerHTML = `<div class="held-box">${ic("check")}<span>${interp(t("held.box"), { d: heldDate(held) })}</span>
        <a href="members.html#portfolio">${t("held.go")} →</a></div>`;
    } else if (add) {
      const cur = s.market === "BR" ? "R$" : "$";
      // Sequência: MONITORANDO = ordem BUY STOP na entrada (fica pendente até o preço chegar);
      // ATIVO = a entrada já passou -> só a mercado, no preço atual (o ideal é não entrar; a escolha é do usuário).
      const late = s.state === "ACTIVE";
      const fillPx = late ? (s.price || s.entry) : s.entry;
      const dep = PROFILE && PROFILE.portfolio_deposit ? Number(PROFILE.portfolio_deposit) : null;
      const chosen = savedRisk();
      const opts = RISK_LEVELS.map(r =>
        `<option value="${r}" ${r === chosen ? "selected" : ""}>${nf(r, 2)}%${r === RISK_DEFAULT ? " · " + t("sig.spLevel") : r >= 1 ? " · " + t("risk.high") : ""}</option>`).join("");
      const moneyLvl = v => (s.market === "BR" ? "R$ " : "$") + fmtNum(v);
      const upPct = (late && s.entry > 0 && s.price) ? (s.price / s.entry - 1) * 100 : null;
      const flow = late
        ? `<div class="late-box">${ic("lock")}<div>${interp(t("sig.lateWarn"), { entry: moneyLvl(s.entry), price: moneyLvl(fillPx), pct: upPct != null ? nf(upPct, 1) : "—" })}</div></div>`
        : `<div class="order-box">${ic("target")}<div>${interp(t("sig.orderHint"), { entry: moneyLvl(s.entry), stop: moneyLvl(s.stop), tp: moneyLvl(s.tp) })}</div></div>`;
      add.innerHTML = `${flow}
        ${addFormHTML("sigAddForm", s.market === "BR" ? "R$" : "US$", "")}
        <div class="add-sug"><span class="alloc-lbl">${t("add.sugRisco")}</span>
        <select id="riskSel" class="alloc-in alloc-sel">${opts}</select></div>
        <button class="btn ${late ? "btn-ghost" : "btn-primary"} add-go" id="addPortfolioBtn">${late ? t("sig.addLate") : t("sig.addOrder")}</button>
        <span role="status" aria-live="polite" class="add-msg" id="addMsg"></span>
        <div class="buy-calc" id="buyCalc"></div>
        <div class="risk-note" id="riskNote"></div>
        <div class="kelly-hint">${t("sig.riskHint")}</div>`;
      const money = v => cur + Number(v).toLocaleString(locale(), { maximumFractionDigits: v >= 1000 ? 0 : 2 });
      // sizing por RISCO: ações = (risco% × depósito) / (entry − stop). BR = ação inteira.
      const sizeTrade = riskPct => {
        const px = fillPx;                                  // ordem: entrada do sinal; atrasado: preço atual
        const whole = s.market === "BR";
        const perShare = (px > 0 && s.stop > 0 && px > s.stop) ? (px - s.stop) : null;
        if (!perShare || !dep || px <= 0) return { riskPct, shares: 0, whole, notional: 0, consumedPct: null, realRiskPct: null };
        let shares = (dep * riskPct / 100) / perShare;
        if (whole) shares = Math.max(1, Math.floor(shares));
        const notional = shares * px;
        const consumedPct = notional / dep * 100;             // % do portfólio consumido
        const realRiskPct = shares * perShare / dep * 100;    // risco real ($ / depósito)
        return { riskPct, px, shares, whole, notional, consumedPct, realRiskPct };
      };
      const paintBuy = () => {
        const bc = $("#buyCalc"); if (!bc) return;
        if (!dep) { bc.innerHTML = t("sig.buyNoDep"); return; }
        const z = sizeTrade(parseFloat($("#riskSel").value));
        bc.innerHTML = interp(t(z.whole ? "sig.buyCalcBR" : "sig.buyCalc"), {
          shares: z.whole ? nf(z.shares, 0) : nf(z.shares, z.shares >= 100 ? 0 : 2),
          notional: money(z.notional), consumed: z.consumedPct != null ? nf(z.consumedPct, 1) : "—",
          risk: z.realRiskPct != null ? money(dep * z.realRiskPct / 100) : "—",
          riskpct: z.realRiskPct != null ? nf(z.realRiskPct, 2) : "—",
        });
      };
      const paintRiskNote = () => {
        const el = $("#riskNote"); if (!el) return;
        const lv = parseFloat($("#riskSel").value);
        loadRiskLevels(() => {
          const b = RISKLV && RISKLV.books && RISKLV.books[s.market]; if (!b) { el.innerHTML = ""; return; }
          const c = b.cash[String(lv)], l = b.lev[String(lv)]; if (!c || !l) { el.innerHTML = ""; return; }
          const levTxt = l.ruin ? interp(t("risk.noteRuin"), { d: fmtMonth(l.ruin) })
            : (l.expo_max != null && l.expo_max > 100) ? interp(t("risk.noteLev"), { cagr: fmtPct(l.cagr), dd: nf(Math.abs(l.max_dd), 0) }) : "";
          el.className = "risk-note" + (lv >= 1 ? " high" : lv >= 0.5 ? " mid" : "");
          el.innerHTML = `${ic(lv >= 0.5 ? "fall" : "shield")}<div>${interp(t("risk.note"), { lv: nf(lv, 2), cagr: fmtPct(c.cagr), dd: nf(Math.abs(c.max_dd), 0) })} ${levTxt}
            <a href="#riskCmp" class="risk-cmp-link">${t("risk.compare")} ↓</a></div>`;
        });
      };
      const F = wireAddForm($("#sigAddForm"), fillPx, s.market === "BR" ? "R$" : "US$", s.market === "BR"); F.marca();
      const sugere = () => { const z = sizeTrade(parseFloat($("#riskSel").value)); F.setSug(z.shares > 0 ? (z.whole ? z.shares : Math.round(z.shares * 100) / 100) : ""); };
      paintBuy(); paintRiskNote(); sugere();
      $("#riskSel").onchange = () => { localStorage.setItem("seven7-risk", $("#riskSel").value); paintBuy(); paintRiskNote(); renderRiskCmp(); sugere(); };
      $("#addPortfolioBtn").onclick = async () => {
        // (entrada atrasada: o aviso já aparece no painel, sem janela do navegador)
        const rk = parseFloat($("#riskSel").value) || RISK_DEFAULT;
        localStorage.setItem("seven7-risk", String(rk));
        const n = F.qtd(), msg = $("#addMsg");
        if (!(n > 0)) { msg.textContent = t("add.semQtd"); msg.className = "add-msg err"; return; }
        // grava o % da carteira equivalente (o motor reconstrói as mesmas ações)
        const pct = pctDaCarteira(n * fillPx, s.market);
        const btn = $("#addPortfolioBtn"); btn.disabled = true;
        const err = await addPosition(s, pct, late ? "market" : "stop", fillPx);
        if (err) { msg.textContent = t("sig.addErr"); msg.className = "add-msg err"; btn.disabled = false; return; }
        await loadHeld(true);       // passa a constar como "No portfólio" na lista e no painel
        paintSignals();
      };
    }
    showTVChart(s.tv_symbol);
  }
  // ---- adicionar posição de ESTRATÉGIA por quantidade ou por valor (Markov 3 e Dividendos) ----
  // posições de estratégia ficam em "% da carteira" (alloc_pct); a carteira = valor automático do perfil (moeda base).
  function pctDaCarteira(notionalAtivo, mercado) {
    const dep = PROFILE && PROFILE.portfolio_deposit ? Number(PROFILE.portfolio_deposit) : 10000;
    const base = (PROFILE && PROFILE.portfolio_currency) || "USD", moedaAtivo = mercado === "BR" ? "BRL" : "USD";
    const fx = JUROS && JUROS.usdbrl ? Number(JUROS.usdbrl.valor) : null;
    const emBase = moedaAtivo === base || !fx ? notionalAtivo : base === "BRL" ? notionalAtivo * fx : notionalAtivo / fx;
    return Math.min(100, Math.max(0.01, emBase / dep * 100));
  }
  function addFormHTML(id, sym, qSug) {
    return `<div class="add-form" id="${id}">
      <div class="seg add-modo" role="tablist" aria-label="${t("pf.fModo")}">
        <button type="button" class="on" data-m="qtd" role="tab" aria-selected="true">${t("pf.fModoQtd")}</button>
        <button type="button" data-m="valor" role="tab" aria-selected="false">${t("add.modoVal")}</button>
      </div>
      <label class="add-in add-q">${t("add.qtd")}<input type="number" inputmode="decimal" min="0" step="any" value="${qSug || ""}" class="add-qtd"></label>
      <label class="add-in add-v" hidden>${interp(t("add.val"), { s: sym })}<input type="number" inputmode="decimal" min="0" step="any" class="add-val"></label>
      <p class="add-prev" aria-live="polite"></p></div>`;
  }
  // devolve () => quantidade escolhida (inteira na B3)
  function wireAddForm(root, px, sym, whole) {
    let modo = "qtd";
    const q = root.querySelector(".add-qtd"), v = root.querySelector(".add-val"), pv = root.querySelector(".add-prev");
    const qtd = () => {
      let n = modo === "qtd" ? parseFloat(q.value) : (parseFloat(v.value) > 0 && px > 0 ? parseFloat(v.value) / px : 0);
      if (!(n > 0)) return 0;
      return whole ? Math.max(1, Math.floor(n)) : Math.round(n * 1e4) / 1e4;
    };
    const paint = () => {
      const n = qtd(), fmt = x => sym + " " + Number(x).toLocaleString(locale(), { maximumFractionDigits: 2 });
      pv.textContent = n > 0 && px > 0 ? interp(t("add.prev"), { q: n.toLocaleString(locale(), { maximumFractionDigits: 4 }), px: fmt(px), tot: fmt(n * px) }) : "";
    };
    root.querySelectorAll(".add-modo button").forEach(b => b.onclick = () => {
      modo = b.dataset.m;
      root.querySelectorAll(".add-modo button").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b ? "true" : "false"); });
      root.querySelector(".add-q").hidden = modo !== "qtd"; root.querySelector(".add-v").hidden = modo !== "valor";
      if (modo === "valor" && !v.value && parseFloat(q.value) > 0) v.value = Math.round(parseFloat(q.value) * px * 100) / 100;
      paint();
    });
    q.oninput = v.oninput = paint; paint();
    return { qtd, setSug: n => { if (!q.dataset.mexeu) { q.value = n || ""; paint(); } }, marca: () => { q.addEventListener("input", () => { q.dataset.mexeu = "1"; }); } };
  }
  // grava a posição já com o status certo: ordem buy stop = PENDENTE; a mercado = ABERTA
  async function insertPosition(row) {
    let { error } = await sb.from("portfolio_positions").insert(row);
    if (error && /entry_type/i.test(error.message || "")) {     // banco ainda sem a coluna (migração pendente)
      const { entry_type, ...rest } = row;
      ({ error } = await sb.from("portfolio_positions").insert(rest));
    }
    return error;
  }
  // ---- posições LIVRES (fora das estratégias) ----
  // Ação, FII, ETF ou cripto: só CÓDIGO + QUANTIDADE. O tipo, a bolsa e a moeda saem do próprio código; o preço vem das
  // cotações que o site já tem (intraday) — senão o pipeline preenche em até 15 min. Preço médio e data são opcionais.
  // Renda fixa: formulário completo (nome, valor, indexador, taxa, vencimento) — essencial p/ o cálculo.
  // sufixos de bolsa (padrão Yahoo Finance) -> [país PT, país EN, moeda]. Londres cota em pence (GBX).
  const SUFIXOS = {
    DE: ["Alemanha", "Germany", "EUR"], BA: ["Argentina", "Argentina", "ARS"], AX: ["Austrália", "Australia", "AUD"], TO: ["Canadá", "Canada", "CAD"],
    SS: ["China", "China", "CNY"], SZ: ["China", "China", "CNY"], KS: ["Coreia do Sul", "South Korea", "KRW"], MC: ["Espanha", "Spain", "EUR"],
    PA: ["França", "France", "EUR"], AS: ["Holanda", "Netherlands", "EUR"], HK: ["Hong Kong", "Hong Kong", "HKD"], NS: ["Índia", "India", "INR"],
    MI: ["Itália", "Italy", "EUR"], T: ["Japão", "Japan", "JPY"], MX: ["México", "Mexico", "MXN"], LS: ["Portugal", "Portugal", "EUR"],
    L: ["Reino Unido", "United Kingdom", "GBX"], SW: ["Suíça", "Switzerland", "CHF"], ST: ["Suécia", "Sweden", "SEK"], OL: ["Noruega", "Norway", "NOK"],
    CO: ["Dinamarca", "Denmark", "DKK"], SI: ["Singapura", "Singapore", "SGD"], JO: ["África do Sul", "South Africa", "ZAR"], SN: ["Chile", "Chile", "CLP"],
  };
  const CLS_NOME = { acao_br: ["Ação Brasil", "Brazilian stock"], fii: ["Fundo imobiliário (FII)", "Real estate fund (FII)"], etf_br: ["ETF Brasil", "Brazilian ETF"],
    acao_us: ["Ação EUA", "US stock"], etf_us: ["ETF EUA", "US ETF"], cripto: ["Cripto", "Crypto"], outro: ["Ação no exterior", "Foreign stock"],
    moeda: ["Moeda estrangeira (preço em reais)", "Foreign currency (priced in BRL)"] };
  let PF_CAT = null, PF_NOMES = null;
  // nomes dos ativos ("Banco do Brasil" -> BBAS3): nomes.js + data/nomes_ativos.json, carregados junto com o catálogo
  const pfNomes = () => PF_NOMES || (PF_NOMES = new Promise(res => {
    if (window.S7Nomes) return window.S7Nomes.carrega().then(res);
    const sc = document.createElement("script"); sc.src = "nomes.js?v=1";
    sc.onload = () => window.S7Nomes.carrega().then(res); sc.onerror = () => res(null);
    document.head.appendChild(sc);
  }));
  const pfCatalogo = () => Promise.all([pfNomes(), PF_CAT ? PF_CAT
    : fetch("data/quant_catalog.json").then(r => r.json()).then(c => (PF_CAT = c)).catch(() => (PF_CAT = []))]).then(() => PF_CAT);
  // dólar/euro comprado no Brasil: quantidade = unidades da moeda; "preço" = cotação em reais (o pipeline usa a PTAX)
  const MOEDAS_BR = { USD: ["BRL=X", "FX_IDC:USDBRL"], DOLAR: "USD", DOLARES: "USD", "US$": "USD", USDBRL: "USD", DOLLAR: "USD",
                      EUR: ["EURBRL=X", "FX_IDC:EURBRL"], EURO: "EUR", EUROS: "EUR", EURBRL: "EUR" };
  // código digitado -> o que é. Ex.: PETR4, HGLG11, AAPL, BTC, SAP.DE, 7203.T, USD (dólar), EUR (euro)
  function resolveTicker(raw, _nome) {
    let u = String(raw || "").trim().toUpperCase().replace(/\s+/g, "");
    const semAcento = u.normalize("NFD").replace(/[̀-ͯ]/g, "");
    // 1º o código exato do catálogo; depois o NOME como a pessoa escreve ("Banco do Brasil", "itaú", "tesouro selic", ELET3)
    const cat0 = PF_CAT || [], u0 = u.replace(/\.SA$/, "");
    if (!_nome && !cat0.some(c => c.s === u0 || c.s === u0 + "-USD") && window.S7Nomes) {
      const nm = window.S7Nomes.acha(raw);
      if (nm && nm.s.startsWith("RF:")) return { rf: nm.s.slice(3), nomeAtivo: nm.n };
      if (nm && nm.s === "FX:USD") return resolveTicker("USD", true);
      if (nm && nm.cod !== u0) { const r = resolveTicker(nm.cod, true); if (r) { r.nomeAtivo = nm.n; r.via = "nome"; } return r; }
    }
    if (MOEDAS_BR[semAcento]) {
      const cod = typeof MOEDAS_BR[semAcento] === "string" ? MOEDAS_BR[semAcento] : semAcento, m = MOEDAS_BR[cod];
      return { ticker: cod, market: "FX", currency: "BRL", price_symbol: m[0], tv_symbol: m[1], asset_class: "moeda", quote: null, chave: cod === "USD" ? "USD" : m[0] };
    }
    if (!u || !/^[A-Z0-9.\-^=]{1,20}$/.test(u)) return null;
    u = u.replace(/\.SA$/, "");
    const cat = PF_CAT || [], hit = cat.find(c => c.s === u) || cat.find(c => c.s === u + "-USD");
    const br = (cls, nome) => ({ ticker: u, market: "BR", currency: "BRL", price_symbol: u + ".SA", tv_symbol: "BMFBOVESPA:" + u, asset_class: cls, cls: nome || cls, quote: ["BR", u] });
    if (hit) {
      const c = hit.c;
      if (c === "cripto") { const b = hit.s.replace(/-USD$/, ""); return { ticker: b, market: "CRYPTO", currency: "USD", price_symbol: hit.y, tv_symbol: b + "USD", asset_class: "cripto", quote: null, chave: hit.s }; }
      if (/_br$|^fii$/.test(c)) return br(c === "etf_br" ? "acao_br" : c, c);
      return { ticker: u, market: "US", currency: "USD", price_symbol: hit.y, tv_symbol: u, asset_class: "acao_us", quote: ["US", u], cls: c };
    }
    const m = u.match(/^([A-Z0-9\-]+)\.([A-Z]{1,2})$/);
    if (m && SUFIXOS[m[2]]) return { ticker: m[1], market: "OUTRO", currency: SUFIXOS[m[2]][2], price_symbol: u, tv_symbol: m[1], asset_class: "outro", quote: null, pais: SUFIXOS[m[2]] };
    if (/^[A-Z]{4}\d{1,2}[A-Z]?$/.test(u)) return br(/11$/.test(u) ? "fii" : "acao_br");          // padrão B3 (11 fora do catálogo: quase sempre FII)
    if (/^[A-Z][A-Z0-9.\-]{0,9}$/.test(u) && !u.includes(".")) return { ticker: u, market: "US", currency: "USD", price_symbol: u, tv_symbol: u, asset_class: "acao_us", quote: ["US", u] };
    return null;
  }
  const PX_CACHE = {};
  async function precoAgora(r) {
    if (!r) return null;
    if (r.quote && INTRA) { const q = INTRA[r.quote[0]] && INTRA[r.quote[0]].quotes && INTRA[r.quote[0]].quotes[r.quote[1]]; if (q && q.last > 0) return q.last; }
    const k = r.chave || r.price_symbol;
    if (k in PX_CACHE) return PX_CACHE[k];
    if (!sb || !USER || USER.id === "preview") return null;
    try {
      const { data } = await sb.auth.getSession(), tk = data && data.session && data.session.access_token;
      if (!tk) return null;
      const res = await (await fetch(`${SUPABASE_URL}/functions/v1/hyper-function`, { method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + tk, apikey: SUPABASE_ANON_KEY }, body: JSON.stringify({ precos: [k] }) })).json();
      const q = res && res.precos && res.precos[k];
      PX_CACHE[k] = q && q.p > 0 && q.m === r.currency ? q.p : null;
    } catch (e) { PX_CACHE[k] = null; }
    return PX_CACHE[k];
  }
  const SIMB = { BRL: "R$", USD: "US$", EUR: "€", GBP: "£", GBX: "GBp", JPY: "¥" };
  let VAL_MSG = null;
  async function precoNaData(r, dia) {
    if (!sb || !USER || USER.id === "preview") return null;
    try {
      const { data } = await sb.auth.getSession(), tk = data && data.session && data.session.access_token;
      if (!tk) return null;
      const res = await (await fetch(`${SUPABASE_URL}/functions/v1/hyper-function`, { method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + tk, apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({ preco_data: { s: r.chave || r.price_symbol || r.ticker, d: dia } }) })).json();
      const q = res && res.preco;
      return q && q.p > 0 && q.m === r.currency ? q.p : null;
    } catch (e) { return null; }
  }
  // juros de hoje (Banco Central, data/juros.json do pipeline): "100% do CDI" vira a taxa anual de hoje, sozinha
  let JUROS = null;
  fetch(`data/juros.json?t=${Math.floor(Date.now() / 3600000)}`).then(r => (r.ok ? r.json() : null)).then(j => { JUROS = j; }).catch(() => {});
  async function cambioHoje() {                       // R$ por US$ do dia (Banco Central, data/juros.json)
    if (!JUROS) { try { JUROS = await (await fetch(`data/juros.json?t=${Math.floor(Date.now() / 3600000)}`)).json(); } catch (e) { JUROS = null; } }
    return JUROS && JUROS.usdbrl ? Number(JUROS.usdbrl.valor) : null;
  }
  // valor da carteira na moeda escolhida: a análise vem na moeda em que foi calculada (A.base); converte pelo câmbio do dia
  function valorNaMoeda(A, cur, reserva) {
    if (!A || !A.valor_total) return reserva;
    const v = Number(A.valor_total), fx = JUROS && JUROS.usdbrl ? Number(JUROS.usdbrl.valor) : null;
    if (!A.base || A.base === cur || !fx) return v;
    return cur === "BRL" ? v * fx : v / fx;
  }
  function taxaHoje(p) {
    const k = p.rf_rate == null ? null : Number(p.rf_rate), J = JUROS;
    if (k == null || !J) return null;
    const anual = (base, pctDoIndice) => (Math.pow(Math.pow(1 + base / 100, 1 / 252) - 1 + 0, 1) * pctDoIndice / 100 + 1) ** 252 - 1;
    if (p.rf_index === "CDI" && J.cdi) return anual(J.cdi.valor, k) * 100;
    if (p.rf_index === "SELIC" && J.selic) return anual(J.selic.valor, k) * 100;
    if (p.rf_index === "IPCA" && J.ipca12) return ((1 + J.ipca12.valor / 100) * (1 + k / 100) - 1) * 100;
    return k;                                                     // pré e Treasury: a própria taxa
  }
  function freePositionForm() {
    const today = new Date().toISOString().slice(0, 10);
    return `<details class="pf-free" id="pfFree" ${PF_FORM_OPEN ? "open" : ""}><summary><span class="btn btn-primary">＋ ${t("pf.freeAdd")}</span><small class="pf-free-hint">${t("pf.freeHint")}</small></summary>
      <div class="pf-free-body">
        <div class="seg ff-kind" role="tablist">
          <button type="button" class="on" data-k="ativo" role="tab" aria-selected="true">${t("pf.kAtivo")}</button>
          <button type="button" data-k="rf" role="tab" aria-selected="false">${t("pf.kRf")}</button>
        </div>
        <div class="ff-mkt">
          <div class="seg ff-modo" role="tablist" aria-label="${t("pf.fModo")}">
            <button type="button" class="on" data-m="qtd" role="tab" aria-selected="true">${t("pf.fModoQtd")}</button>
            <button type="button" data-m="valor" role="tab" aria-selected="false">${t("pf.fModoVal")}</button>
          </div>
          <div class="ff-grid ff-main">
            <label>${t("pf.fCode")}<input id="ffCode" placeholder="${t("pf.fCodePh")}" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="40"></label>
            <label class="ff-q">${t("pf.fQty")}<input id="ffQty" type="number" inputmode="decimal" min="0" step="any" placeholder="100"></label>
            <label class="ff-v" hidden>${t("pf.fVal")}<input id="ffVal" type="number" inputmode="decimal" min="0" step="any" placeholder="5000"></label>
            <label class="ff-q">${t("pf.fDateBuy")}<input id="ffDate" type="date" value="${today}" max="${today}"></label>
            <label class="ff-v" hidden>${t("pf.fDateBuy")}<input id="ffDateV" type="date" value="${today}" max="${today}"></label>
          </div>
          <p class="ff-preview" id="ffPrev" aria-live="polite"></p>
          <label class="ff-check ff-q"><input type="checkbox" id="ffOwn"> <span>${t("pf.fOwn")}</span></label>
          <div class="ff-grid" id="ffOwnBox" hidden>
            <label>${t("pf.fPrice")}<input id="ffPrice" type="number" inputmode="decimal" min="0" step="any"></label>
          </div>
        </div>
        <div class="ff-rf" hidden>
          <div class="ff-grid">
            <label>${t("pf.fType")}<select id="ffType"><option value="rf_br">${t("pf.tRfBr")}</option><option value="rf_us">${t("pf.tRfUs")}</option></select></label>
            <label>${t("pf.fName")}<input id="ffName" autocomplete="off"></label>
            <label>${t("pf.fInvested")}<input id="ffInv" type="number" inputmode="decimal" min="0" step="any"></label>
            <label>${t("pf.fIndex")}<select id="ffIdx"></select></label>
            <label title="${t("pf.fRateH")}">${t("pf.fRate")} <small>(${t("pf.fRateH")})</small><input id="ffRate" type="number" inputmode="decimal" step="any"></label>
            <label>${t("pf.fMat")}<input id="ffMat" type="date"></label>
            <label>${t("pf.fDateRf")}<input id="ffDateRf" type="date" value="${today}" max="${today}"></label>
          </div>
        </div>
        <div><button class="btn btn-primary" id="ffSave">${t("pf.fAdd")}</button> <span role="status" aria-live="polite" class="add-msg" id="ffMsg"></span></div>
      </div></details>`;
  }
  function wireFreePositionForm() {
    const code = $("#ffCode"); if (!code) return;
    let kind = "ativo";
    pfCatalogo(); loadIntraday();
    $$(".ff-kind button").forEach(b => b.onclick = () => {
      kind = b.dataset.k;
      $$(".ff-kind button").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b ? "true" : "false"); });
      $(".ff-mkt").hidden = kind !== "ativo"; $(".ff-rf").hidden = kind !== "rf";
    });
    const ty = $("#ffType"), syncRf = () => { $("#ffIdx").innerHTML = (ty.value === "rf_us" ? ["UST"] : ["CDI", "SELIC", "IPCA", "PRE"]).map(x => `<option>${x}</option>`).join(""); };
    ty.onchange = syncRf; syncRf();
    $("#ffOwn").onchange = e => { $("#ffOwnBox").hidden = !e.target.checked; };
    let modo = "qtd";
    const setModo = m => {
      modo = m;
      $$(".ff-modo button").forEach(x => { x.classList.toggle("on", x.dataset.m === m); x.setAttribute("aria-selected", x.dataset.m === m ? "true" : "false"); });
      $$(".ff-q").forEach(e => { e.hidden = m !== "qtd"; }); $$(".ff-v").forEach(e => { e.hidden = m !== "valor"; });
      $("#ffOwnBox").hidden = m !== "qtd" || !$("#ffOwn").checked;
      prev(); guarda();
    };
    $$(".ff-modo button").forEach(b => b.onclick = () => setModo(b.dataset.m));
    const dt = $("#pfFree"); if (dt) dt.ontoggle = () => { PF_FORM_OPEN = dt.open; };
    // pré-visualização: o que entendemos do código + preço atual
    const prev = async () => {
      await Promise.all([pfCatalogo(), loadIntraday()]);
      const raw = code.value.trim(), r = resolveTicker(raw), el = $("#ffPrev");
      if (!raw) { el.textContent = ""; el.className = "ff-preview"; return; }
      const sug = window.S7Nomes ? window.S7Nomes.sugere(raw, 5) : [];
      const chips = lst => lst.length ? `<span class="ff-sug">${t("pf.fSug")} ${lst.map(x => `<button type="button" class="chip" data-cod="${esc(x.cod)}">${esc(x.cod)}${x.n && x.n !== x.cod ? ` · ${esc(x.n)}` : ""}</button>`).join(" ")}</span>` : "";
      const ligaChips = () => $$(".ff-sug .chip", el).forEach(b => b.onclick = () => { code.value = b.dataset.cod; guarda(); prev(); });
      if (r && r.rf) {                                       // "tesouro selic", "CDB", "LCI": é renda fixa, vai para a outra aba
        $('.ff-kind button[data-k="rf"]').click();
        ty.value = r.rf === "UST" ? "rf_us" : "rf_br"; syncRf(); $("#ffIdx").value = r.rf;
        if (!$("#ffName").value) $("#ffName").value = raw;
        const m = $("#ffMsg"); m.textContent = interp(t("pf.fIsRf"), { n: r.nomeAtivo || raw }); m.className = "add-msg ok";
        code.value = ""; el.textContent = ""; guarda(); return;
      }
      if (!r) { el.innerHTML = esc(t("pf.fNotCode")) + (sug.length ? "<br>" + chips(sug) : ""); el.className = "ff-preview err"; ligaChips(); return; }
      const en = LANG === "en" ? 1 : 0, nome = (CLS_NOME[r.cls || r.asset_class] || CLS_NOME.outro)[en] + (r.pais ? " · " + r.pais[en] : "");
      const px = await precoAgora(r), q = parseFloat($("#ffQty").value);
      if (code.value.trim() !== raw) return;                     // o usuário continuou digitando
      const fmt = v => (SIMB[r.currency] || r.currency + " ") + " " + Number(v).toLocaleString(locale(), v < 1 ? { maximumFractionDigits: 6 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      el.className = "ff-preview ok";
      const val = parseFloat(($("#ffVal") || {}).value), dv = ($("#ffDateV") || {}).value || "";
      const outros = sug.filter(x => x.cod !== r.ticker && !x.s.startsWith("RF:") && x.s !== "FX:USD").slice(0, 3);
      const apelido = r.nomeAtivo || (window.S7Nomes ? window.S7Nomes.nome(r.ticker) : "");
      el.innerHTML = `<b>${esc(r.ticker)}</b>${apelido && apelido !== r.ticker ? " · " + esc(apelido) : ""} · ${esc(nome)} · ` + (px ? `${t("pf.fLast")} <b>${fmt(px)}</b>` : esc(t("pf.fPxLater")))
        + (modo === "qtd" && px && q > 0 ? ` · ${t("pf.fTotal")} <b>${fmt(px * q)}</b>` : "")
        + (modo === "valor" && val > 0 ? ` · ${interp(t("pf.fValPrev"), { d: dv ? dv.split("-").reverse().join("/") : "" })}` : "")
        + (r.via === "nome" && outros.length ? "<br>" + chips(outros) : "");
      ligaChips();
      if (px && !$("#ffOwn").checked) $("#ffPrice").value = px;
    };
    // rascunho: se a página for redesenhada ou recarregada (o iPhone descarta abas em segundo plano), o que foi digitado volta
    const CAMPOS = ["ffCode", "ffQty", "ffPrice", "ffDate", "ffName", "ffInv", "ffRate", "ffMat", "ffDateRf", "ffVal", "ffDateV"];
    const guarda = () => {
      try {
        const r = { kind, modo, own: $("#ffOwn").checked, rf: ty.value, idx: $("#ffIdx").value };
        CAMPOS.forEach(i => { const e = $("#" + i); if (e) r[i] = e.value; });
        sessionStorage.setItem("s7-ff", JSON.stringify(r));
      } catch (e) { /* navegador sem storage */ }
    };
    try {
      const r = JSON.parse(sessionStorage.getItem("s7-ff") || "null");
      if (r) {
        if (r.rf) { ty.value = r.rf; syncRf(); }
        CAMPOS.forEach(i => { const e = $("#" + i); if (e && r[i]) e.value = r[i]; });
        if (r.idx) $("#ffIdx").value = r.idx;
        if (r.own) { $("#ffOwn").checked = true; $("#ffOwnBox").hidden = false; }
        if (r.kind === "rf") $('.ff-kind button[data-k="rf"]').click();
        if (r.modo === "valor") setTimeout(() => setModo("valor"), 0);
        if (r.ffCode || r.ffName) { PF_FORM_OPEN = true; if (dt) dt.open = true; }
        if (r.ffCode) setTimeout(prev, 50);
      }
    } catch (e) { /* rascunho inválido */ }
    $$(".pf-free-body input, .pf-free-body select").forEach(e => { e.addEventListener("input", guarda); e.addEventListener("change", guarda); });
    $$(".ff-kind button").forEach(b => b.addEventListener("click", guarda));
    let tm; code.oninput = $("#ffQty").oninput = $("#ffVal").oninput = $("#ffDateV").onchange = () => { clearTimeout(tm); tm = setTimeout(prev, 250); };
    $("#ffSave").onclick = async () => {
      const msg = $("#ffMsg"), say = (k, ok) => { msg.textContent = t(k); msg.className = "add-msg " + (ok ? "ok" : "err"); };
      if (!sb || !USER || USER.id === "preview") return say("sig.addErr");
      let row, today = new Date().toISOString().slice(0, 10), date = today;
      if (kind === "rf") {
        const v = ty.value, name = ($("#ffName").value || "").trim(), inv = parseFloat($("#ffInv").value), rate = parseFloat($("#ffRate").value);
        if (!name || !(inv > 0) || !isFinite(rate)) return say("pf.fBadRf");
        date = $("#ffDateRf").value || today;
        row = { ticker: name.slice(0, 40), market: "RF", asset_class: v, currency: v === "rf_us" ? "USD" : "BRL", invested: inv,
                rf_index: $("#ffIdx").value, rf_rate: rate, rf_maturity: $("#ffMat").value || null, entry: inv, current_price: inv };
      } else {
        await Promise.all([pfCatalogo(), loadIntraday()]);
        const r = resolveTicker(code.value);
        if (!r) return say("pf.fNotCode");
        if (r.rf) { await prev(); return; }
        if (modo === "valor") {
          const val = parseFloat($("#ffVal").value), dia = ($("#ffDateV").value || today) > today ? today : ($("#ffDateV").value || today);
          if (!(val > 0)) return say("pf.fBadVal");
          const px = await precoAgora(r), pdia = dia === today ? px : await precoNaData(r, dia);
          date = dia;
          row = { ticker: r.ticker, market: r.market, currency: r.currency, price_symbol: r.price_symbol, tv_symbol: r.tv_symbol, asset_class: r.asset_class,
                  invested: val, quantity: pdia ? Math.round(val / pdia * 1e6) / 1e6 : null, entry: pdia || null, current_price: px || pdia || null };
          VAL_MSG = pdia ? { k: "pf.fOkVal", v: { q: Number(row.quantity).toLocaleString(locale(), { maximumFractionDigits: 6 }), p: (SIMB[r.currency] || r.currency) + " " + Number(pdia).toLocaleString(locale(), { maximumFractionDigits: 4 }), d: dia.split("-").reverse().join("/") } }
                         : { k: "pf.fOkValLater", v: { d: dia.split("-").reverse().join("/") } };
        }
        const qty = parseFloat($("#ffQty").value);
        if (modo !== "valor" && !(qty > 0)) return say("pf.fBadQty");
        const own = modo !== "valor" && $("#ffOwn").checked, mine = parseFloat($("#ffPrice").value), px = modo !== "valor" ? await precoAgora(r) : null;
        if (own && !(mine > 0)) return say("pf.fBadPx");
        if (modo !== "valor") date = $("#ffDate").value || today;
        if (date > today) date = today;                        // data no futuro digitada à mão: vale hoje
        // preço da compra = o informado, ou o fechamento do dia da compra (hoje: o preço atual); sem preço, o pipeline grava em até 15 min
        const entrada = own ? mine : modo === "valor" ? null : date === today ? px : await precoNaData(r, date);
        if (modo !== "valor") {
        row = { ticker: r.ticker, market: r.market, currency: r.currency, price_symbol: r.price_symbol, tv_symbol: r.tv_symbol, asset_class: r.asset_class,
                quantity: qty, entry: entrada || null, current_price: px || entrada || null };
        }
      }
      Object.assign(row, { strategy: "livre", status: "open", entry_type: "market", alloc_pct: 0, added_at: date, ret_pct: 0 });
      const btn = $("#ffSave"); btn.disabled = true;
      // mesmo ativo já na carteira: soma na posição (quantidade total e preço médio), em vez de criar outra linha
      const soma = kind === "rf" ? null : await somaNaPosicao(row, date);
      if (soma && soma.erro) { btn.disabled = false; VAL_MSG = null; return say(soma.erro); }
      const { error } = soma ? { error: soma.error } : await sb.from("portfolio_positions").insert(row);
      btn.disabled = false;
      if (!error && soma) VAL_MSG = { k: "pf.fOkSoma", v: { tk: row.ticker, q: Number(soma.q).toLocaleString(locale(), { maximumFractionDigits: 6 }), p: (SIMB[row.currency] || row.currency + " ") + " " + Number(soma.e).toLocaleString(locale(), { maximumFractionDigits: 4 }) } };
      if (error) return say(/column|asset_class|strategy|check constraint/i.test(error.message || "") ? "pf.fMig" : "sig.addErr");
      try { sessionStorage.setItem("s7-ff", "null"); } catch (e) { /* navegador sem storage */ }     // salvo: descarta o rascunho
      {                                                   // dinheiro novo na carteira: as posições do sinal mantêm o valor em dinheiro
        const vNovo = kind === "rf" ? Number(row.invested) || 0 : (Number(row.quantity) || 0) * (Number(row.current_price) || 0);
        if (vNovo > 0) await rebaseSinais(vNovo, row.currency || (row.market === "BR" ? "BRL" : "USD"), !soma);
      }
      track("pos_add", { tipo: row.asset_class, ccy: row.currency, preco: row.entry ? (kind === "rf" ? "rf" : $("#ffOwn").checked ? "meu" : "mercado") : "depois" });
      if (VAL_MSG) { const m = VAL_MSG; VAL_MSG = null; msg.textContent = interp(t(m.k), m.v); msg.className = "add-msg ok"; } else say("pf.fOk", true);
      renderPortfolio();
    };
  }
  // compra de um ativo que já está na carteira: uma posição só, com quantidade somada e preço médio ponderado.
  // A data de entrada fica a da 1ª compra; o histórico (portfolio_moves) guarda o aumento no dia da compra, para a curva
  // do passado não contar o dinheiro novo como ganho. Devolve null quando não há posição para somar (insere uma nova).
  const moedaDe = x => x.currency || (x.market === "BR" ? "BRL" : "USD");
  async function somaNaPosicao(row, date) {
    const { data, error } = await sb.from("portfolio_positions").select("*").eq("user_id", USER.id).eq("strategy", "livre").eq("status", "open");
    if (error || !data) return null;
    const k = chaveAtivo(row), ex = data.find(x => !ehRF(x) && chaveAtivo(x) === k && moedaDe(x) === moedaDe(row));
    if (!ex) return null;
    const q0 = Number(ex.quantity) || 0, e0 = Number(ex.entry) || 0, qn = Number(row.quantity) || 0, en = Number(row.entry) || 0;
    if (!(q0 > 0 && e0 > 0)) return null;                 // posição antiga sem preço ainda: entra separada e o pipeline completa
    if (!(qn > 0 && en > 0)) return { erro: "pf.fNeedPx" };
    const q1 = r6(q0 + qn), e1 = r6((q0 * e0 + qn * en) / q1), px = Number(row.current_price || ex.current_price) || e1;
    const d0 = String(ex.added_at || date).slice(0, 10), antes = date < d0;
    const patch = { quantity: q1, entry: e1, current_price: px, ret_pct: r2((px / e1 - 1) * 100), added_at: antes ? date : d0 };
    if (ex.invested != null || row.invested != null) patch.invested = r2((Number(ex.invested) || q0 * e0) + (Number(row.invested) || qn * en));
    const { error: e2 } = await sb.from("portfolio_positions").update(patch).eq("id", ex.id);
    if (e2) return { error: e2 };
    // compra anterior à 1ª registrada: até a data antiga só existia o lote novo; senão, a posição cresce no dia da compra
    const mv = antes ? { dia: d0, fator: r6(q1 / qn), v_antes: r2(qn * px), v_depois: r2(q1 * px) }
                     : { dia: date, fator: r6(q1 / q0), v_antes: r2(q0 * px), v_depois: r2(q1 * px) };
    try { await sb.from("portfolio_moves").insert({ position_id: ex.id, chave: String(k).slice(0, 60), origem: "compra", ...mv }); } catch (e) { /* histórico nunca bloqueia */ }
    return { q: q1, e: e1 };
  }
  // ---- VENDA (parcial ou total) de posição livre ----
  // Ação/FII/ETF/cripto: quantidade e preço; o preço médio das que ficam não muda; lucro da parte vendida vai para "realized"
  // e o dinheiro recebido para "withdrawn" (saiu da carteira). Venda total: status "closed" com data e preço de saída
  // (a posição continua listada e na curva até o dia da venda). Renda fixa: resgate por valor.
  function abreVenda(btn, p) {
    if (!p) return;
    const tr = btn.closest("tr"), nx = tr.nextElementSibling;
    if (nx && nx.classList.contains("pf-sell-row")) { nx.remove(); return; }
    document.querySelectorAll(".pf-sell-row").forEach(e => e.remove());
    const rf = ehRF(p), hoje = new Date().toISOString().slice(0, 10), q0 = Number(p.quantity) || 0;
    const cp = Number(p.current_price ?? (rf ? p.invested : p.entry)) || 0, e0 = Number(p.entry) || cp, d0 = String(p.added_at || hoje).slice(0, 10);
    const cm = SIMB[moedaDe(p)] || moedaDe(p) + " ", fmt = v => cm + " " + Number(v).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: v < 1 ? 6 : 2 });
    const fq = v => Number(v).toLocaleString(locale(), { maximumFractionDigits: 8 });
    const row = document.createElement("tr"); row.className = "pf-sell-row";
    row.innerHTML = `<td colspan="8"><div class="pf-sell-box">
      <b class="pf-sell-h">${rf ? t("pf.redeemT") : t("pf.sellT")} ${esc(p.ticker)}</b>
      <div class="ff-grid">
        ${rf ? `<label>${t("pf.sellVal")} <small>(${fmt(cp)})</small><input id="psV" type="number" inputmode="decimal" min="0" step="any"></label>`
             : `<label>${t("pf.sellQty")} <small>(${t("pf.sellHave")} ${fq(q0)})</small><input id="psQ" type="number" inputmode="decimal" min="0" step="any"></label>
                <label>${t("pf.sellPx")}<input id="psP" type="number" inputmode="decimal" min="0" step="any" value="${cp || ""}"></label>`}
        <label>${t("pf.sellDate")}<input id="psD" type="date" value="${hoje}" min="${d0}" max="${hoje}"></label>
      </div>
      <p class="ff-preview" id="psPrev" aria-live="polite"></p>
      <div><button type="button" class="btn btn-ghost" id="psAll">${t("pf.sellAll")}</button> <button type="button" class="btn btn-primary" id="psGo">${rf ? t("pf.redeemGo") : t("pf.sellGo")}</button>
        <span role="status" aria-live="polite" class="add-msg" id="psMsg"></span></div></div></td>`;
    tr.after(row);
    const $r = s2 => row.querySelector(s2), msg = $r("#psMsg"), say = k => { msg.textContent = t(k); msg.className = "add-msg err"; };
    const prev = () => {
      const el = $r("#psPrev");
      if (rf) { const a = parseFloat($r("#psV").value); if (!(a > 0)) { el.textContent = ""; return; }
        const inv = Number(p.invested) || cp, rr = a / cp * (cp - inv);
        el.textContent = interp(t("pf.sellPrev"), { v: fmt(a), r: fmt(rr), p: fmtPct(inv > 0 ? (cp / inv - 1) * 100 : 0) }); return; }
      const q = parseFloat($r("#psQ").value), px = parseFloat($r("#psP").value);
      if (!(q > 0 && px > 0)) { el.textContent = ""; return; }
      el.textContent = interp(t("pf.sellPrev"), { v: fmt(q * px), r: fmt(q * (px - e0)), p: fmtPct((px / e0 - 1) * 100) });
    };
    row.querySelectorAll("input").forEach(i => i.addEventListener("input", prev));
    $r("#psAll").onclick = () => { if (rf) $r("#psV").value = r2(cp); else $r("#psQ").value = q0; prev(); };
    if (!rf) $r("#psD").onchange = async () => {             // venda em data passada: fechamento daquele dia (dá para editar)
      const d = $r("#psD").value;
      if (!d || d === hoje) { $r("#psP").value = cp || ""; prev(); return; }
      if (p.asset_class === "moeda") return;
      $r("#psPrev").textContent = t("pf.sellPxLoad");
      const px = await precoNaData({ chave: p.price_symbol || p.ticker, price_symbol: p.price_symbol, ticker: p.ticker, currency: moedaDe(p) }, d);
      if (px > 0 && $r("#psD").value === d) $r("#psP").value = r6(px);
      prev();
    };
    $r("#psGo").onclick = async () => {
      if (!sb || !USER || USER.id === "preview") return say("sig.addErr");
      let dia = $r("#psD").value || hoje; if (dia > hoje) dia = hoje;
      if (dia < d0) return say("pf.sellBadD");
      const real0 = Number(p.realized) || 0, wd0 = Number(p.withdrawn) || 0;
      let patch, fator = null;
      if (rf) {
        const a = parseFloat($r("#psV").value);
        if (!(a > 0) || a > cp + 0.005) return say("pf.sellBadV");
        const inv = Number(p.invested) || cp, fr = Math.min(1, a / cp), real = real0 + fr * (cp - inv);
        if (a >= cp - 0.005) patch = { status: "closed", exit_at: dia, exit_price: r2(cp), realized: r6(real), withdrawn: r2(wd0 + cp) };
        else { patch = { invested: r2(inv * (1 - fr)), current_price: r2(cp - a), entry: r6(Number(p.entry ?? inv) * (1 - fr)), realized: r6(real), withdrawn: r2(wd0 + a) }; fator = 1 - fr; }
      } else {
        const q = parseFloat($r("#psQ").value), px = parseFloat($r("#psP").value);
        if (!(q > 0) || q > q0 * (1 + 1e-9)) return say("pf.sellBadQ");
        if (!(px > 0)) return say("pf.sellBadP");
        const real = real0 + q * (px - e0), wd = r2(wd0 + q * px);
        if (q >= q0 - 1e-9) patch = { status: "closed", exit_at: dia, exit_price: r6(px), current_price: r6(px), ret_pct: r2((px / e0 - 1) * 100), realized: r6(real), withdrawn: wd };
        else { patch = { quantity: r6(q0 - q), realized: r6(real), withdrawn: wd }; fator = (q0 - q) / q0; }
      }
      $r("#psGo").disabled = true;
      const { error } = await sb.from("portfolio_positions").update(patch).eq("id", p.id);
      if (error) { $r("#psGo").disabled = false; return say("sig.addErr"); }
      if (fator != null) {                                  // venda parcial: a posição encolhe nesse dia (curva do passado)
        try { await sb.from("portfolio_moves").insert({ position_id: p.id, chave: String(chaveAtivo(p)).slice(0, 60), origem: "venda", dia, fator: r6(fator) }); } catch (e) { /* histórico nunca bloqueia */ }
      }
      // o dinheiro da venda saiu da carteira: as posições do sinal mantêm o valor em dinheiro
      if (rf) { const a = parseFloat($r("#psV").value); await rebaseSinais(-Math.min(a, cp), moedaDe(p), false); }
      else await rebaseSinais(-parseFloat($r("#psQ").value) * cp, moedaDe(p), false);
      track("pos_sell", { tipo: p.asset_class, total: patch.status === "closed" ? 1 : 0 });
      renderPortfolio();
    };
  }
  // compra/venda de posição LIVRE muda a base (valor automático = soma das livres) e as posições do sinal são % dessa base:
  // sem reescalar, o cálculo oficial (15 min depois) as encolheria ou aumentaria sem o mercado ter mexido. Mantém o valor em
  // dinheiro delas (como no ajuste do HRP) e grava a base nova. dNat: quanto as livres mudaram, na moeda da posição.
  async function rebaseSinais(dNat, moeda, novaLinha) {
    if (!sb || !USER || USER.id === "preview" || !(Math.abs(dNat) > 0.005)) return;
    try {
      const [po, pr, fx] = await Promise.all([
        sb.from("portfolio_positions").select("id,strategy,status,alloc_pct").eq("user_id", USER.id),
        sb.from("profiles").select("portfolio_deposit,portfolio_currency").eq("id", USER.id).maybeSingle(), cambioHoje()]);
      if (po.error || !po.data || pr.error || !pr.data) return;
      const livres = po.data.filter(x => ehLivre(x) && x.status === "open").length;
      if (livres < (novaLinha ? 2 : 1)) return;            // base ainda não era (ou deixou de ser) a soma das livres: o pipeline decide
      const dep = Number(pr.data.portfolio_deposit) || 0, f = fxPara(moeda, pr.data.portfolio_currency || "USD", fx);
      if (!(dep > 0) || !f) return;
      const dep1 = dep + dNat * f;
      if (!(dep1 > 1)) return;
      const sinais = po.data.filter(x => !ehLivre(x) && Number(x.alloc_pct) > 0);
      await Promise.all([
        ...sinais.map(x => sb.from("portfolio_positions").update({ alloc_pct: r6(Math.min(100, Number(x.alloc_pct) * dep / dep1)) }).eq("id", x.id)),
        sb.from("profiles").update({ portfolio_deposit: r2(dep1) }).eq("id", USER.id)]);
      if (PROFILE) PROFILE.portfolio_deposit = r2(dep1);
    } catch (e) { /* nunca bloqueia a compra/venda; o pipeline corrige em até 15 min */ }
  }
  let PF_FORM_OPEN = false;
  const PF_N = () => (innerWidth < 768 ? 4 : 8);   // no celular cada posição é um cartão alto
  let PF_ALL = false;          // tabela de posições: mostra só as 8 primeiras até pedir "ver todas"
  let PF_QUANT_PREVIEW = null, PF_POS = [];
  // valor de UMA cota/unidade de cada ativo, na moeda da análise (o HRP não pede ajuste menor que meia cota)
  function unidadeDe(A) {
    const fx = JUROS && JUROS.usdbrl ? Number(JUROS.usdbrl.valor) : null, base = (A && A.base) || "USD", u = {};
    PF_POS.filter(x => x.status === "open" && ehLivre(x) && !ehRF(x)).forEach(x => {
      const px = Number(x.current_price ?? x.entry) || 0, f = fxPara(x.currency || (x.market === "BR" ? "BRL" : "USD"), base, fx);
      if (px > 0 && f) u[chaveAtivo(x)] = Math.max(u[chaveAtivo(x)] || 0, px * f);
    });
    return id => u[id] || 0;
  }
  async function renderPortfolioQuant(d) {
    const host = $("#pfQuant"); if (!host) return;
    if (!window.S7Quant) { window.__s7QuantPending = () => renderPortfolioQuant(d); return; }   // quant.js ainda chegando
    let A = d && d.analytics;
    if (PREVIEW && !A) {
      if (PF_QUANT_PREVIEW === null) { try { PF_QUANT_PREVIEW = await (await fetch("data/pf_analytics_preview.json")).json(); } catch (e) { PF_QUANT_PREVIEW = false; } }
      A = PF_QUANT_PREVIEW || null;
    }
    host.innerHTML = `<div class="section-head"><h2>${t("pf.quantH")}</h2><p class="sub">${t("pf.quantSub")}</p></div><div class="qq-share qq-img" id="pfShare"></div><div id="pfQuantBody"></div>`;
    window.S7Quant.full($("#pfQuantBody"), A, { lang: LANG, onApply: applyHrp, unit: unidadeDe(A) });
    try {                                                 // mensagem do último ajuste do HRP (a tela foi redesenhada)
      const m = JSON.parse(sessionStorage.getItem("s7-hrp-msg") || "null"); sessionStorage.removeItem("s7-hrp-msg");
      const el = $("#qHrpMsg"); if (m && el) { el.textContent = interp(t(m.k), m.v || {}); el.className = "add-msg ok"; el.scrollIntoView({ block: "center" }); }
    } catch (e) { /* sem storage */ }
    if (A && !A.vazio) window.S7Quant.shareButtons($("#pfShare"), A, { lang: LANG, onUse: (f, m) => track("share", { via: "imagem_" + f, modo: m, de: "mesa" }) });
  }
  // ================= CONTABILIDADE DA MINHA MESA (uma regra só para tudo) =================
  // Cada posição aberta tem VALOR de hoje (V) e CUSTO (C), na moeda dela; "realized" guarda o lucro já realizado em ajustes.
  //  - livre (ação/ETF/FII/cripto/moeda): V = quantidade × preço de hoje; C = quantidade × preço médio (entry)
  //  - livre renda fixa: V = valor atualizado (current_price); C = valor aplicado (invested)
  //  - estratégia (Markov 3 / Dividendos): V = base × alloc% × (1 + ret); C = base × alloc%   (moeda da carteira)
  //    base = "valor automático" (soma das posições livres), ou o depósito de quem só tem posições de estratégia.
  // Resultado = Σ(V − C) + Σ realizado. Os ajustes (HRP e proteção) trocam ativos AO PREÇO DE HOJE, com o dinheiro que já
  // está na carteira: não mudam o total nem o resultado. Compra entra no preço médio; venda realiza o lucro daquela parte.
  const ehLivre = x => (x.strategy || "po3") === "livre";
  const ehRF = x => /^rf_/.test(x.asset_class || "");
  const r2 = v => Math.round(v * 100) / 100, r4 = v => Math.round(v * 1e4) / 1e4, r6 = v => Math.round(v * 1e6) / 1e6;
  function chaveAtivo(x) {                                // mesma chave do portfolio_analytics.py (símbolo / FX: / id da renda fixa)
    const livre = ehLivre(x), cls = x.asset_class || "";
    if (livre && /^rf_/.test(cls)) return x.id;
    if (livre && cls === "moeda") return "FX:" + x.ticker;
    if (!livre) return x.market === "BR" ? x.ticker + ".SA" : x.ticker;
    return x.price_symbol || x.ticker;
  }
  // posição da estratégia Markov 3 (tamanho dado pela regra de risco dela): o HRP não mexe. KMLM/DOLA11 são proteção, não Markov 3.
  const ehM3 = x => (x.strategy || "po3") === "po3" && !["KMLM", "DOLA11"].includes(String(x.ticker || "").toUpperCase());
  const cotaInteira = x => x.market === "BR" && !/cripto|moeda|outro|^rf_/.test(x.asset_class || "");   // B3: só cota inteira
  function vcNativo(x, dep) {
    if (!ehLivre(x)) { const N = dep * (Number(x.alloc_pct) || 0) / 100; return { V: N * (1 + (Number(x.ret_pct) || 0) / 100), C: N, moeda: null }; }
    if (ehRF(x)) return { V: Number(x.current_price ?? x.invested) || 0, C: Number(x.invested) || 0, moeda: x.currency || "BRL" };
    const q = Number(x.quantity) || 0, px = Number(x.current_price ?? x.entry) || 0, e = Number(x.entry ?? px) || 0;
    return { V: q * px, C: q * e, moeda: x.currency || (x.market === "BR" ? "BRL" : "USD") };
  }
  function fxPara(moeda, base, fx) {
    if (!moeda || moeda === base) return 1;
    if (!fx) return null;
    if (moeda === "USD" && base === "BRL") return fx;
    if (moeda === "BRL" && base === "USD") return 1 / fx;
    return null;                                           // outras moedas: usa a proporção da análise (abaixo)
  }
  // fator "moeda da posição -> moeda da carteira"; sem câmbio direto, deduz da análise (valor do ativo ÷ valor nativo)
  function fatorBase(x, pos, dep, base, fx, A) {
    const m = vcNativo(x, dep).moeda, f = m ? fxPara(m, base, fx) : 1;
    if (f != null) return f;
    const k = chaveAtivo(x), a = A && (A.assets || []).find(z => z.id === k);
    const nat = pos.filter(y => y.status === "open" && ehLivre(y) && chaveAtivo(y) === k).reduce((t, y) => t + vcNativo(y, dep).V, 0);
    return a && nat > 0 ? Number(a.valor) / nat : 1;
  }
  // números do topo da Minha mesa (valor, resultado, acertos) — mesma conta para todas as visões
  function pfContabil(pos, dep, base, fx, A) {
    const temLivre = pos.some(x => ehLivre(x) && (x.status === "open" || (Number(x.withdrawn) || 0) > 0));
    let V = 0, C = 0, R = 0, P = 0, fech = 0, won = 0, lost = 0, open = 0, D = 0, Dab = 0;
    pos.forEach(x => {
      const f = fatorBase(x, pos, dep, base, fx, A);
      // DIVIDENDOS/JCP/rendimentos recebidos (portfolio_analytics.py, por data-com e cotas do dia): dinheiro que entrou.
      // Posição aberta: o provento está na carteira (soma no valor). Encerrada: saiu junto com a venda (só no resultado).
      const dv = (Number(x.dividends) || 0) * f;
      D += dv; if (x.status === "open") Dab += dv;
      R += (Number(x.realized) || 0) * f;
      P += (Number(x.withdrawn) || 0) * f;                // vendido pelo usuário: o dinheiro saiu da carteira
      if (x.status === "won") won++; else if (x.status === "lost") lost++;
      if (x.status === "open") { const v = vcNativo(x, dep); V += v.V * f; C += v.C * f; open++; }
      else if ((x.status === "won" || x.status === "lost" || x.status === "closed") && !ehLivre(x))
        fech += dep * (Number(x.alloc_pct) || 0) / 100 * (Number(x.ret_pct) || 0) / 100;     // operação encerrada da estratégia
    });
    const res = V - C + R + fech + D, closed = won + lost;
    let value, total_return;
    // K = capital aplicado: custo do que está aberto − lucro realizado que ficou na carteira (HRP) + dinheiro que saiu nas vendas
    if (temLivre) { value = V + fech + Dab; const K = C - R + P; total_return = K > 0 ? res / K * 100 : null; }
    else { value = dep + res; total_return = dep > 0 ? res / dep * 100 : null; }                      // só estratégias: sobre o depósito
    return { value, total_return, resultado: res, dividendos: D, win_rate: closed ? won / closed * 100 : null, n_open: open };
  }

  // números do topo (Minha mesa E Terminal PORT): uma função só, para as duas telas nunca divergirem
  async function pfNumeros(positions, deposit, cur, d) {
    positions.forEach(p => {
      if (!p.strategy) p.strategy = "po3";
      if (p.status === "pending" && p.stop == null && p.tp == null) p.status = "open";   // buy-and-hold: ativa na hora
    });
    const A = d && d.analytics, base = (A && A.base) || cur, fx = await cambioHoje();
    const cs = pfContabil(positions, deposit, base, fx, A), k = base !== cur && fx ? (cur === "BRL" ? fx : 1 / fx) : 1;
    const frozen = positions.length === 0 && d && d.value != null;          // posições zeradas: métricas do motor mantidas
    const peso = {}, abertas = positions.filter(p => p.status === "open");
    const vb = abertas.map(p => vcNativo(p, deposit).V * fatorBase(p, positions, deposit, base, fx, A)), tot = vb.reduce((a, b) => a + b, 0);
    abertas.forEach((p, i) => { peso[p.id] = tot > 0 ? vb[i] / tot * 100 : null; });
    return { cs, frozen, base, fx, peso,
      value: frozen ? d.value : cs.value * k, ret: frozen ? d.total_return : positions.length ? cs.total_return : null,
      win: frozen ? d.win_rate : cs.win_rate, n_open: cs.n_open };
  }
  async function pfCarteira() {                       // lê tudo da pessoa logada e devolve os mesmos números da Minha mesa
    if (!sb || !USER || USER.id === "preview") return null;
    const [pr, po, st] = await Promise.all([
      sb.from("profiles").select("portfolio_deposit,portfolio_currency").eq("id", USER.id).maybeSingle(),
      sb.from("portfolio_positions").select("*").eq("user_id", USER.id).order("added_at", { ascending: false }),
      sb.from("portfolio_stats").select("data").eq("user_id", USER.id).maybeSingle(),
    ]);
    const deposit = (pr.data && pr.data.portfolio_deposit) || 10000, cur = (pr.data && pr.data.portfolio_currency) || "USD";
    const positions = po.data || [], d = (st.data && st.data.data) || null;
    return { deposit, cur, positions, d, ...(await pfNumeros(positions, deposit, cur, d)) };
  }

  // ---- MOTOR DE AJUSTE (HRP e proteção): leva cada ativo ao valor-alvo, ao preço de hoje.
  //  alvo:  { chave do ativo: valor-alvo na moeda da carteira }   (ativos fora do alvo ficam como estão)
  //  novas: [{ k, vb, px, livre:{...linha}, estr:{...linha} }]   posição nova (ex.: proteção que o usuário ainda não tem)
  // Livres primeiro (definem o novo valor automático); depois as de estratégia, reescaladas para manter o valor em dinheiro.
  let PF_A_OVR = null;                                    // análise instantânea quando o motor não pôde gravar
  async function rebalancear(A, alvo, novas, origem = "outro") {
    // TRAVA: um ajuste feito DEPOIS da análise na tela já moveu as posições; aplicar de novo os mesmos fatores dobraria o ajuste
    try {
      const { data: ult } = await sb.from("portfolio_moves").select("at").in("origem", ["hrp", "protecao"]).order("at", { ascending: false }).limit(1);
      const tA = Date.parse(A.analisado_em || A.asof || 0);
      if (ult && ult[0] && Number.isFinite(tA) && Date.parse(ult[0].at) > tA) return { erro: false, pendente: ult[0].at };
    } catch (e) { /* sem leitura do histórico: segue (o pior caso é o comportamento antigo) */ }
    const base = A.base || "USD", fx = await cambioHoje();
    const [po, pr] = await Promise.all([
      sb.from("portfolio_positions").select("*"),
      sb.from("profiles").select("portfolio_deposit").eq("id", USER.id).maybeSingle(),
    ]);
    if (po.error || !po.data) return { erro: true };
    const todas = po.data, pos = todas.filter(x => x.status === "open");
    const dep = Number(pr.data && pr.data.portfolio_deposit) || 10000;
    const valorDe = {}, m3De = {}; (A.assets || []).forEach(a => { valorDe[a.id] = Number(a.valor) || 0; m3De[a.id] = Number(a.m3) || 0; });
    // o alvo vale para o ativo inteiro, mas a parte Markov 3 fica parada: o fator incide só sobre o resto
    const fatorK = {}; Object.keys(alvo || {}).forEach(k => {
      const resto = valorDe[k] - m3De[k];
      if (resto > 0.01) fatorK[k] = Math.max(0, alvo[k] - m3De[k]) / resto;
    });
    const temLivre = pos.some(ehLivre);
    const upd = [], novoK = {}, novoM3 = {}, ins = [], hist = [];        // hist: o que mudou de tamanho (curva do passado)
    const marca = (x, k, v0, v1) => { if (v0 > 0 && Math.abs(v1 / v0 - 1) > 1e-6) hist.push({ position_id: x.id, chave: String(k).slice(0, 60), origem, fator: r6(v1 / v0), v_antes: r2(v0), v_depois: r2(v1) }); };
    let dLivre = 0;
    const soma = (k, v) => { novoK[k] = (novoK[k] || 0) + v; };
    // renda fixa: a análise oficial (Python) identifica cada aplicação pelo id; a instantânea (Edge Function) junta por
    // indexador e taxa ("RF:SELIC:100"). Aceita as duas — senão o ajuste perderia a parte destinada à renda fixa
    const rfMotor = x => "RF:" + String(x.rf_index || (x.asset_class === "rf_us" ? "UST" : "PRE")).toUpperCase() + ":" + Number(x.rf_rate || 0);
    for (const x of pos.filter(ehLivre)) {
      const k = chaveAtivo(x), sF = fatorK[k] ?? (ehRF(x) ? fatorK[rfMotor(x)] : undefined), f = fatorBase(x, pos, dep, base, fx, A), v0 = vcNativo(x, dep);
      if (sF == null || Math.abs(sF - 1) < 1e-4) { soma(k, v0.V * f); continue; }
      let patch = null, v1 = v0.V;
      if (ehRF(x)) {                                      // renda fixa: escala o valor aplicado (o rendimento segue a mesma taxa)
        const inv = Number(x.invested) || 0, cp = Number(x.current_price ?? inv) || 0;
        patch = { invested: r2(inv * sF), current_price: r2(cp * sF), entry: r6(Number(x.entry ?? inv) * sF),
                  realized: r6((Number(x.realized) || 0) + (1 - sF) * (cp - inv)) };
        v1 = cp * sF;
      } else {
        const q = Number(x.quantity) || 0, px = Number(x.current_price ?? x.entry) || 0, e = Number(x.entry ?? px) || px;
        if (q > 0 && px > 0) {
          let q1 = q * sF;
          q1 = cotaInteira(x) ? Math.max(1, Math.round(q1)) : Math.max(1e-6, r6(q1));
          if (q1 > q) { const e1 = (q * e + (q1 - q) * px) / q1; patch = { quantity: q1, entry: r6(e1), ret_pct: r2((px / e1 - 1) * 100) }; }
          else if (q1 < q) patch = { quantity: q1, realized: r6((Number(x.realized) || 0) + (q - q1) * (px - e)) };
          v1 = q1 * px;
        }
      }
      if (patch) { upd.push({ id: x.id, patch }); marca(x, k, v0.V * f, v1 * f); }
      dLivre += (v1 - v0.V) * f; soma(k, v1 * f);
    }
    for (const n of novas || []) {                        // posição nova comprada ao preço de hoje
      const f = fxPara(n.moeda, base, fx) || 1, natV = n.vb / f;
      if (temLivre) {
        const q = n.inteira ? Math.floor(natV / n.px) : r6(natV / n.px);
        if (!(q > 0)) continue;
        ins.push({ ...n.livre, quantity: q, entry: n.px, current_price: n.px, alloc_pct: 0, ret_pct: 0, added_at: new Date().toISOString().slice(0, 10) });
        dLivre += q * n.px * f; soma(n.k, q * n.px * f);
      } else {
        ins.push({ ...n.estr, entry: n.px, alloc_pct: r4(Math.min(100, n.vb / dep * 100)) });
        soma(n.k, n.vb);
      }
    }
    const dep1 = temLivre ? Math.max(1, dep + dLivre) : dep;
    for (const x of todas.filter(y => !ehLivre(y))) {
      const k = chaveAtivo(x), aberta = x.status === "open", m3 = ehM3(x), sF = aberta && !m3 ? fatorK[k] : null;
      const N = dep * (Number(x.alloc_pct) || 0) / 100, r = (Number(x.ret_pct) || 0) / 100, V = N * (1 + r);
      let N1 = N, r1 = r, real = Number(x.realized) || 0, mudou = false;
      if (sF != null && Math.abs(sF - 1) >= 1e-4 && N > 0) {
        const V1 = V * sF;
        if (sF > 1) { N1 = N + (V1 - V); r1 = V1 / N1 - 1; }         // compra: custo novo no preço de hoje
        else { N1 = N * sF; real += (V - V1) - (N - N1); }          // venda: realiza o lucro da parte vendida
        mudou = true; if (aberta) soma(k, V1); marca(x, k, V, V1);
      } else if (aberta) { soma(k, V); if (m3) novoM3[k] = (novoM3[k] || 0) + V; }
      if (mudou || Math.abs(dep1 - dep) > 0.005) {                   // base mudou: mantém o valor em dinheiro de cada posição
        const patch = { alloc_pct: r6(Math.min(100, N1 / dep1 * 100)) };          // 6 casas: o valor em dinheiro fica exato
        if (mudou) {
          patch.realized = r6(real);
          const px = Number(x.current_price ?? x.entry) || 0;
          if (sF > 1 && px > 0) { patch.entry = r6(px / (1 + r1)); patch.ret_pct = r6(r1 * 100); }
        }
        upd.push({ id: x.id, patch });
      }
    }
    const rs = await Promise.all([
      ...upd.map(u => sb.from("portfolio_positions").update(u.patch).eq("id", u.id)),
      ...ins.map(r => insertPosition(r).then(error => ({ error }))),
      ...(temLivre && Math.abs(dep1 - dep) > 0.005 ? [sb.from("profiles").update({ portfolio_deposit: r2(dep1) }).eq("id", USER.id)] : []),
    ]);
    if (rs.some(r => r && r.error)) return { erro: true };
    if (hist.length) { try { await sb.from("portfolio_moves").insert(hist); } catch (e) { /* histórico nunca bloqueia o ajuste */ } }
    // nota NA HORA: a Edge Function analisa os valores novos e grava (o pipeline confirma o cálculo oficial em até 15 min)
    let salvo = false, nota1 = null;
    try {
      const rfPos = {}; pos.forEach(x => { if (ehLivre(x) && ehRF(x)) rfPos[x.id] = x; });
      const rot = {}; (A.assets || []).forEach(a => { rot[a.id] = a.label; });
      const lista = [], livreK = new Set(pos.filter(ehLivre).map(chaveAtivo));
      Object.keys(novoK).forEach(k => {
        const m3v = novoM3[k] || 0, v = r2(novoK[k] - m3v), sinal = livreK.has(k) ? {} : { sinal: true };   // só do sinal: sem câmbio
        if (rfPos[k]) { const x = rfPos[k]; if (v > 0.005) lista.push({ s: "RF:" + String(x.rf_index || (x.asset_class === "rf_us" ? "UST" : "PRE")).toUpperCase(), taxa: Number(x.rf_rate || 0), v, label: rot[k] }); return; }
        if (v > 0.005) lista.push({ s: k, v, label: rot[k], ...sinal });
        if (m3v > 0.005) lista.push({ s: k, v: r2(m3v), label: rot[k], m3: true, ...sinal });       // parcela Markov 3: o motor não mexe
      });
      const { data } = await sb.auth.getSession(), tk = data && data.session && data.session.access_token;
      if (tk && lista.length) {
        const res = await (await fetch(`${SUPABASE_URL}/functions/v1/hyper-function`, { method: "POST",
          headers: { "content-type": "application/json", authorization: "Bearer " + tk, apikey: SUPABASE_ANON_KEY },
          body: JSON.stringify({ base, pos: lista, salvar: true }) })).json();
        salvo = !!(res && res.salvo); nota1 = res && res.nota != null ? res.nota : null;
        PF_A_OVR = !salvo && res && res.assets ? { at: Date.now(), A: { ...res, analisado_em: res.analisado_em || new Date().toISOString() } } : null;   // sem gravar: mostra a análise nova mesmo assim
      }
    } catch (e) { salvo = false; }
    return { erro: false, salvo, nota0: A.nota, nota1, n: upd.length + ins.length };
  }
  // ---- seguir o HRP: ajusta um ativo (ou todos) ao peso do HRP, sem dinheiro novo; a nota sai na hora.
  async function applyHrp(A, ids, msg, btn) {          // ids = ativos escolhidos (null = todos)
    const say = (k, ok, v) => { if (msg) { msg.textContent = interp(t(k), v || {}); msg.className = "add-msg " + (ok ? "ok" : "err"); } };
    if (!sb || !USER || USER.id === "preview") return say("hrp.preview");
    if (!window.S7Quant || !window.S7Quant.hrpPlan) return;
    const { alvo } = window.S7Quant.hrpPlan(A, ids);
    if (btn) { btn.disabled = true; btn.textContent = t("hrp.working"); }
    const r = await rebalancear(A, alvo, [], "hrp");
    if (r.pendente) { if (btn) { btn.disabled = false; btn.textContent = t("hrp.adjust"); } return say("hrp.pendente", false, { h: new Date(r.pendente).toLocaleTimeString(LANG === "en" ? "en-US" : "pt-BR", { hour: "2-digit", minute: "2-digit" }) }); }
    if (r.erro) { if (btn) { btn.disabled = false; btn.textContent = t("hrp.adjust"); } return say("sig.addErr"); }
    track("hrp_aplicar", { n: ids ? ids.length : (A.assets || []).length, todos: !ids });
    const nome = ids && ids.length === 1 ? ((A.assets || []).find(a => a.id === ids[0]) || {}).label : null;
    const temNota = r.nota1 != null && r.nota0 != null;
    try { sessionStorage.setItem("s7-hrp-msg", JSON.stringify({ k: temNota ? (nome ? "hrp.doneOne" : "hrp.done") : (nome ? "hrp.doneOneLater" : "hrp.doneLater"),
      v: { n: r.n, a: nome, n0: r.nota0, n1: r.nota1 } })); } catch (e) { /* sem storage */ }
    renderPortfolio(true);
  }
  async function addPosition(sig, allocPct, entryType = "stop", fillPx = null) {
    if (!sb || !USER) return "no-auth";
    const market = entryType === "market";
    return insertPosition({
      ticker: sig.ticker, tv_symbol: sig.tv_symbol, market: sig.market,
      entry: market && fillPx ? fillPx : sig.entry, stop: sig.stop, tp: sig.tp, alloc_pct: allocPct,
      status: market ? "open" : "pending", entry_type: entryType,
    });
  }

  function ensureTV() {
    return new Promise(res => {
      if (window.TradingView) return res();
      if (tvLoading) { const i = setInterval(() => { if (window.TradingView) { clearInterval(i); res(); } }, 120); return; }
      tvLoading = true;
      const sc = document.createElement("script"); sc.src = "https://s3.tradingview.com/tv.js"; sc.onload = () => res();
      document.head.appendChild(sc);
    });
  }
  async function showTVChart(symbol) {
    await ensureTV();
    const el = $("#tvChart"); if (!el || !window.TradingView) return;
    el.innerHTML = "";
    new window.TradingView.widget({
      container_id: "tvChart", symbol, interval: "D", autosize: true,
      theme: ["light", "laudo"].includes(document.documentElement.getAttribute("data-theme")) ? "light" : "dark",
      style: "1", locale: LANG === "pt" ? "br" : "en",
      hide_side_toolbar: true, allow_symbol_change: false, save_image: false,
    });
  }

  /* ---- portfolio page ---- */
  let PF_STRAT = "all";
  function previewPortfolio() {
    const mkCurve = g => { const a = []; for (let i = 0; i <= 24; i++) { const f = i / 24, yr = 2024 + Math.floor(i / 12), mo = (i % 12) + 1; a.push({ d: yr + "-" + String(mo).padStart(2, "0") + "-01", p: 1 + g * f + 0.015 * Math.sin(i), spy: 1 + 0.10 * f, bova: 1 + 0.05 * f }); } return a; };
    const positions = [
      { id: "p1", ticker: "NVDA", market: "US", tv_symbol: "NVDA", entry: 120, current_price: 140, alloc_pct: 8, status: "open", ret_pct: 16.7, added_at: "2025-11-01", strategy: "po3" },
      { id: "p2", ticker: "AAPL", market: "US", tv_symbol: "AAPL", entry: 210, current_price: 205, alloc_pct: 6, status: "lost", ret_pct: -2.4, added_at: "2025-10-15", strategy: "po3" },
      { id: "p3", ticker: "KMLM", market: "US", tv_symbol: "AMEX:KMLM", entry: 28.8, current_price: 29.5, alloc_pct: 15, status: "open", ret_pct: 2.4, added_at: "2025-09-01", strategy: "po3" },
      { id: "p4", ticker: "TAEE11", market: "BR", tv_symbol: "BMFBOVESPA:TAEE11", entry: 34, current_price: 36, alloc_pct: 10, status: "open", ret_pct: 5.9, added_at: "2025-08-01", strategy: "dividends" },
      { id: "p5", ticker: "BBSE3", market: "BR", tv_symbol: "BMFBOVESPA:BBSE3", entry: 38, current_price: 40, alloc_pct: 7, status: "open", ret_pct: 5.3, added_at: "2025-07-01", strategy: "dividends" },
      { id: "p6", ticker: "META", market: "US", tv_symbol: "META", entry: 735, stop: 661.5, tp: 845, current_price: 712, alloc_pct: 4, status: "pending", ret_pct: 0, added_at: "2026-10-05", strategy: "po3", entry_type: "stop" },
    ];
    if (/[?&]pvlivre=1/.test(location.search)) positions.push(      // só localhost: posições livres p/ testar compra/venda
      { id: "p7", ticker: "ITUB4", market: "BR", currency: "BRL", price_symbol: "ITUB4.SA", asset_class: "acao_br", quantity: 100, entry: 32, current_price: 36, status: "open", ret_pct: 12.5, added_at: "2026-08-10", strategy: "livre", alloc_pct: 0, realized: 0, withdrawn: 0 },
      { id: "p8", ticker: "CDB Banco X", market: "RF", currency: "BRL", asset_class: "rf_br", rf_index: "CDI", rf_rate: 110, invested: 1000, entry: 1000, current_price: 1040, status: "open", ret_pct: 4, added_at: "2026-06-01", strategy: "livre", alloc_pct: 0, realized: 0, withdrawn: 0 });
    const stats = {
      value: 11800, total_return: 18.0, win_rate: 62, max_dd: 9.2, vol_drag: 1.1, spy_return: 10, bova_return: 5, curve: mkCurve(0.18),
      by_strategy: {
        po3: { max_dd: 11.0, vol_drag: 1.4, spy_return: 10, bova_return: 5, curve: mkCurve(0.12) },
        dividends: { max_dd: 5.0, vol_drag: 0.5, spy_return: 10, bova_return: 5, curve: mkCurve(0.26) },
      },
    };
    if (/[?&]pfempty=1/.test(location.search)) return { deposit: 10000, cur: "USD", positions: [], stats };  // testa "posições zeradas, métricas mantidas"
    return { deposit: 10000, cur: "USD", positions, stats };
  }
  /* ---- controle de beta por mercado: EUA com KMLM, Brasil com DOLA11 (neutralização de risco sistemático) ---- */
  const HEDGE_CFG = {
    US: { tk: "KMLM", tv: "AMEX:KMLM", sig: "__HEDGE__", fb: -0.137 },
    BR: { tk: "DOLA11", tv: "BMFBOVESPA:DOLA11", sig: "__HEDGE_BR__", fb: -0.377 },
  };
  const HEDGE_TKS = Object.values(HEDGE_CFG).map(c => c.tk);
  const BETA_ST = { US: { mode: "half", custom: null }, BR: { mode: "half", custom: null } };
  function betaTargetVal(m, betaL) {
    const st = BETA_ST[m];
    if (st.mode === "neutro") return 0;
    if (st.mode === "moderate") return Math.min(0.5, betaL);
    if (st.mode === "custom" && st.custom != null) return st.custom;
    return betaL / 2;   // "metade" (padrão)
  }
  // mercado de um ativo da análise: B3 (.SA) = BR; ação/ETF em dólar = US; renda fixa, câmbio e cripto ficam de fora
  function mercadoDoAtivo(a) {
    const id = String(a.id || "");
    if (id.startsWith("FX:") || id.startsWith("RF:") || /^[0-9a-f-]{36}$/.test(id) || /cripto/i.test(a.cls || "")) return null;
    if (id.endsWith(".SA")) return "BR";
    return a.ccy === "USD" ? "US" : null;
  }
  const chaveHedge = m => (m === "BR" ? "DOLA11.SA" : "KMLM");
  // linha de posição nova da proteção (livre, ou de estratégia para quem só tem posições de estratégia)
  function novaHedge(m, vb, px) {
    const c = HEDGE_CFG[m];
    return { k: chaveHedge(m), vb, px, moeda: m === "US" ? "USD" : "BRL", inteira: true,
      livre: { ticker: c.tk, tv_symbol: c.tv, market: m, currency: m === "US" ? "USD" : "BRL", price_symbol: m === "US" ? "KMLM" : "DOLA11.SA",
               asset_class: m === "US" ? "etf_us" : "etf_br", strategy: "livre", status: "open", entry_type: "market" },
      estr: { ticker: c.tk, tv_symbol: c.tv, market: m, stop: null, tp: null, status: "open", entry_type: "market" } };
  }
  // proteção com o CAPITAL ATUAL: a proteção vai ao valor-alvo e o grupo `grupo` (ids) é reescalado para o total não mudar
  function alvoHedgeCapital(A, m, alvoH, grupo) {
    const k = chaveHedge(m), val = {}, m3 = {}; (A.assets || []).forEach(a => { val[a.id] = Number(a.valor) || 0; m3[a.id] = Number(a.m3) || 0; });
    const H = val[k] || 0, livre = id => Math.max(0, (val[id] || 0) - (m3[id] || 0));
    const G = grupo.reduce((t, id) => t + livre(id), 0);          // só a parte que não é Markov 3 financia a proteção
    if (!(G > 0)) return null;
    const sG = (G + H - alvoH) / G;                       // o dinheiro que entra na proteção sai do grupo (ou volta para ele)
    if (sG < 0) return null;
    const alvo = {}; grupo.forEach(id => { alvo[id] = (m3[id] || 0) + livre(id) * sG; });
    if (H > 0) alvo[k] = alvoH;
    return { alvo, novaVb: H > 0 ? 0 : alvoH };
  }
  async function precoHedge(m) {
    try { const { data } = await sb.from("signals").select("price").eq("ticker", HEDGE_CFG[m].sig).maybeSingle(); return data && Number(data.price) || null; } catch (e) { return null; }
  }
  // aplica a proteção: modo "novo" (compra com dinheiro novo) ou "capital" (com o dinheiro que já está na carteira)
  async function aplicaHedge(A, m, modo, alvoH, grupo, msg, btn) {
    if (!sb || !USER || USER.id === "preview") { if (msg) { msg.textContent = t("hrp.preview"); msg.className = "add-msg err"; } return; }
    const px = await precoHedge(m), tk = HEDGE_CFG[m].tk;
    if (!px) { if (msg) { msg.textContent = interp(t("beta.noPrice"), { tk }); msg.className = "add-msg err"; } return; }
    if (btn) btn.disabled = true;
    let r;
    if (modo === "novo") {
      const H = Number(((A.assets || []).find(a => a.id === chaveHedge(m)) || {}).valor) || 0;
      const x = Math.max(0, alvoH - H);
      r = await rebalancear(A, {}, [novaHedge(m, x, px)], "protecao");
    } else {
      const pl = alvoHedgeCapital(A, m, alvoH, grupo);
      if (!pl) { if (btn) btn.disabled = false; if (msg) { msg.textContent = t("hg.semGrupo"); msg.className = "add-msg err"; } return; }
      r = await rebalancear(A, pl.alvo, pl.novaVb > 0 ? [novaHedge(m, pl.novaVb, px)] : [], "protecao");
    }
    if (btn) btn.disabled = false;
    if (r.pendente) { if (msg) { msg.textContent = interp(t("hrp.pendente"), { h: new Date(r.pendente).toLocaleTimeString(LANG === "en" ? "en-US" : "pt-BR", { hour: "2-digit", minute: "2-digit" }) }); msg.className = "add-msg err"; } return; }
    if (r.erro) { if (msg) { msg.textContent = t("sig.addErr"); msg.className = "add-msg err"; } return; }
    track("hedge_aplicar", { m, modo });
    const temNota = r.nota1 != null && r.nota0 != null;
    if (msg) { msg.textContent = temNota ? interp(t("hg.feitoNota"), { tk, n0: r.nota0, n1: r.nota1 }) : interp(t("hg.feito"), { tk }); msg.className = "add-msg ok"; }
    if (document.body.dataset.page === "members") { renderPortfolio(true); renderKmlmCard(); }
  }
  function renderBetaControl(A) {
    const host = $("#betaCtrlHost"); if (!host) return;
    if (!A || A.vazio) { host.innerHTML = ""; return; }
    const cards = [], ctx = {};
    for (const m of ["US", "BR"]) {
      const c = HEDGE_CFG[m], k = chaveHedge(m);
      const bK = betaOf(m, c.tk); const betaK = bK != null ? bK : c.fb;
      // ações do mercado m, pesadas pelo VALOR em dinheiro (posições livres e de estratégia)
      const eq = (A.assets || []).filter(a => a.id !== k && mercadoDoAtivo(a) === m && betaOf(m, String(a.id).replace(/\.SA$/, "")) != null);
      const we = eq.reduce((t, a) => t + Number(a.valor), 0);
      if (we <= 0) continue;
      const wbe = eq.reduce((t, a) => t + Number(a.valor) * betaOf(m, String(a.id).replace(/\.SA$/, "")), 0);
      const betaL = wbe / we;
      const H = Number(((A.assets || []).find(a => a.id === k) || {}).valor) || 0;
      const sleeve = we + H, betaNet = (wbe + H * betaK) / sleeve, curPct = H / sleeve * 100;
      ctx[m] = { betaL, betaK, curPct, sleeve, H, grupo: eq.map(a => a.id) };
      const st = BETA_ST[m];
      const presets = [["neutro", t("beta.neutro")], ["half", t("beta.half")], ["moderate", t("beta.moderate")], ["custom", t("beta.custom")]];
      cards.push(`<div class="chart-card beta-card" data-mkt="${m}">
      <div class="chart-head"><div class="beta-head"><span class="beta-hic">${ic("shield")}</span><div><div class="chart-title">${t("beta.title")}: ${t("beta.mkt" + m)}</div><div class="chart-sub">${interp(t("beta.sub"), { tk: c.tk })}</div></div></div></div>
      <div class="beta-now">
        <div class="beta-metric"><div class="bm-v">${nf(betaNet, 2)}</div><div class="bm-l">${t("beta.net")}</div></div>
        <div class="beta-metric"><div class="bm-v">${nf(betaL, 2)}</div><div class="bm-l">${t("beta.book")}</div></div>
        <div class="beta-metric"><div class="bm-v">${nf(curPct, 0)}%</div><div class="bm-l">${interp(t("beta.curk"), { tk: c.tk })}</div></div>
      </div>
      <div class="beta-explain">${t("beta.explain")}</div>
      <div class="beta-ask">${t("beta.ask")}</div>
      <div class="seg beta-presets" id="betaPresets${m}">${presets.map(p => `<button data-m="${p[0]}" class="${st.mode === p[0] ? "on" : ""}">${p[1]}</button>`).join("")}</div>
      <div class="beta-slider ${st.mode === "custom" ? "" : "off"}" id="betaSliderWrap${m}">
        <input type="range" id="betaSlider${m}" aria-label="${t("beta.target")}" min="0" max="${Math.max(0.1, betaL).toFixed(2)}" step="0.01" value="${(st.custom != null ? st.custom : betaL / 2).toFixed(2)}">
        <span class="beta-slider-v" id="betaSliderV${m}"></span>
      </div>
      <div id="betaRec${m}"></div>
      <div class="beta-note">${interp(t("beta.note" + m), { b: nf(betaK, 2) })}</div>
    </div>`);
    }
    host.innerHTML = cards.join("");
    for (const m of Object.keys(ctx)) {
      const st = BETA_ST[m];
      const rec = () => paintBetaRec(A, m, ctx[m]);
      const pres = $("#betaPresets" + m);
      (pres?.querySelectorAll("button") || []).forEach(b => b.onclick = () => {
        st.mode = b.dataset.m;
        pres.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
        $("#betaSliderWrap" + m).classList.toggle("off", st.mode !== "custom");
        rec();
      });
      const sl = $("#betaSlider" + m);
      if (sl) sl.oninput = () => {
        st.mode = "custom"; st.custom = parseFloat(sl.value);
        (pres?.querySelectorAll("button") || []).forEach(x => x.classList.toggle("on", x.dataset.m === "custom"));
        $("#betaSliderWrap" + m).classList.remove("off"); rec();
      };
      rec();
    }
  }
  function paintBetaRec(A, m, cx) {
    const host = $("#betaRec" + m); if (!host) return;
    const { betaL, betaK, curPct, sleeve, H, grupo } = cx;
    const tk = HEDGE_CFG[m].tk, sym = (A.base || "USD") === "BRL" ? "R$" : "US$";
    const din = v => sym + " " + Math.round(v).toLocaleString(locale());
    const tgt = Math.max(betaK, Math.min(betaL, betaTargetVal(m, betaL)));
    const w = betaL > betaK ? (betaL - tgt) / (betaL - betaK) : 0;   // fração do bloco (ações do mercado + proteção) na proteção
    const hPct = Math.max(0, Math.min(100, w * 100)), h = hPct / 100;
    const delta = hPct - curPct;
    const alvoCap = h * sleeve;                                     // com o capital atual: o bloco não muda de tamanho
    const novo = h < 1 ? Math.max(0, (h * sleeve - H) / (1 - h)) : 0;   // com dinheiro novo: compra até a proteção ser h do bloco
    const sv = $("#betaSliderV" + m); if (sv) sv.textContent = t("beta.target") + " " + nf(tgt, 2);
    host.innerHTML = `<div class="beta-rec">
      <div class="br-line">${interp(t("beta.recLine"), { tk, pct: nf(hPct, 0), eq: nf(100 - hPct, 0), b: nf(tgt, 2) })}</div>
      ${Math.abs(delta) < 1 ? `<div class="br-ok">${t("beta.onTarget")}</div>` : `
        ${hPct > 55 ? `<div class="br-warn">⚠ ${interp(t("beta.aggressive"), { tk })}</div>` : ""}
        <div class="hg-opcoes">
          <div class="hg-op"><b>${t("hg.opCapT")}</b><small>${interp(t(delta > 0 ? "hg.opCapS" : "hg.opCapRed"), { tk, v: din(Math.abs(alvoCap - H)) })}</small>
            <button class="btn btn-primary" id="betaCap${m}">${interp(t("hg.btnCap"), { tk, pct: nf(hPct, 0) })}</button></div>
          ${delta > 0 && novo > 0 ? `<div class="hg-op"><b>${t("hg.opNovoT")}</b><small>${interp(t("hg.opNovoS"), { tk, v: din(novo) })}</small>
            <button class="btn btn-ghost" id="betaNovo${m}">${interp(t("hg.btnNovo"), { v: din(novo) })}</button></div>` : ""}
        </div>`}
      <span role="status" aria-live="polite" class="add-msg" id="betaMsg${m}"></span>
    </div>`;
    const msg = $("#betaMsg" + m), bc = $("#betaCap" + m), bn = $("#betaNovo" + m);
    if (bc) bc.onclick = () => aplicaHedge(A, m, "capital", alvoCap, grupo, msg, bc);
    if (bn) bn.onclick = () => aplicaHedge(A, m, "novo", H + novo, grupo, msg, bn);
  }
  // ---- Minha mesa ao vivo: o pipeline marca as posições a cada 15 min; a página confere a cada 5 min (e ao voltar para a aba)
  //      se há números novos e redesenha SEM a tela de "carregando". O formulário em edição volta pelo rascunho (s7-ff).
  let PF_STAMP = null, PF_TIMER = null;
  async function pfCarimbo() {
    if (!sb || !USER || USER.id === "preview") return null;
    const [st, po] = await Promise.all([
      sb.from("portfolio_stats").select("i:data->>intraday_at,a:data->analytics->>asof").eq("user_id", USER.id).maybeSingle(),
      sb.from("portfolio_positions").select("updated_at", { count: "exact" }).order("updated_at", { ascending: false }).limit(1),
    ]);
    const s = st.data || {}, u = (po.data && po.data[0] && po.data[0].updated_at) || "";
    return [s.i || "", s.a || "", u, po.count || 0].join("|");
  }
  async function pfConfere() {
    if (document.hidden || !$("#portfolioHost") || PF_STAMP === null) return;
    const ae = document.activeElement;
    if (ae && ae.closest && ae.closest("#portfolioHost") && /INPUT|SELECT|TEXTAREA/.test(ae.tagName)) return;   // digitando: espera
    try { const c = await pfCarimbo(); if (c && c !== PF_STAMP) renderPortfolio(true); } catch (e) { /* sem rede: tenta depois */ }
  }
  function pfAoVivo() {
    if (PF_TIMER || !["portfolio", "members"].includes(document.body.dataset.page)) return;
    PF_TIMER = setInterval(pfConfere, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) pfConfere(); });
  }
  async function renderPortfolio(silencioso = false) {
    const host = $("#portfolioHost"); if (!host || !["portfolio", "members"].includes(document.body.dataset.page)) return;
    await cambioHoje();                               // câmbio do dia antes de desenhar valores em R$/US$
    if (!USER) {
      host.innerHTML = `<div class="auth-card" style="margin:0 auto"><h1>${t("acct.needLogin")}</h1><p class="auth-sub">${t("pf.needLoginSub")}</p><a class="btn btn-primary btn-block" href="login.html">${t("nav.login")}</a></div>`;
      return;
    }
    if (!silencioso) host.innerHTML = `<p class="muted-note">${t("sig.loading")}</p>`;
    pfAoVivo();
    pfCarimbo().then(c => { PF_STAMP = c; }, () => {});
    let pr, po, st;
    if (sb && USER && USER.id !== "preview") {
      [pr, po, st] = await Promise.all([
        sb.from("profiles").select("portfolio_deposit,portfolio_currency").eq("id", USER.id).maybeSingle(),
        sb.from("portfolio_positions").select("*").order("added_at", { ascending: false }),
        sb.from("portfolio_stats").select("data").eq("user_id", USER.id).maybeSingle(),
      ]);
    } else if (PREVIEW) {
      const pv = previewPortfolio();
      try { pv.stats.analytics = await (await fetch("data/pf_analytics_preview.json")).json(); } catch (e) { /* prévia sem análise */ }
      pr = { data: { portfolio_deposit: pv.deposit, portfolio_currency: pv.cur } };
      po = { data: pv.positions }; st = { data: { data: pv.stats } };
    } else { pr = po = st = { data: null }; }
    const deposit = (pr.data && pr.data.portfolio_deposit) || 10000;
    const cur = (pr.data && pr.data.portfolio_currency) || "USD";
    const positions = po.data || [];
    let d = (st.data && st.data.data) || null;
    if (PF_A_OVR && Date.now() - PF_A_OVR.at < 20 * 60 * 1000 && !(d && d.analytics && Date.parse(d.analytics.asof) > PF_A_OVR.at))
      d = { ...(d || {}), analytics: PF_A_OVR.A };
    else PF_A_OVR = null;
    PF_POS = positions;
    setHeld(positions);
    if (DIV_ROWS && DIV_ROWS.length && $("#divSignals")) { paintDivSignals(); drawDivHeat(); }
    const sym = cur === "BRL" ? "R$" : "$";
    const money = v => v == null ? "—" : sym + Number(v).toLocaleString(locale(), { maximumFractionDigits: 0 });
    const isEliteNow = isElite();
    // buy-and-hold (KMLM / dividendos: sem stop/TP) é compra no preço atual → ATIVO na hora,
    // nunca "pendente" (efeito imediato mesmo antes do motor recomputar).
    positions.forEach(p => {
      if (!p.strategy) p.strategy = "po3";
      if (p.status === "pending" && p.stop == null && p.tp == null) p.status = "open";
    });
    const hasPo3 = positions.some(p => p.strategy === "po3");
    const hasDiv = positions.some(p => p.strategy === "dividends");
    const hasFree = positions.some(p => p.strategy === "livre");
    if (PF_STRAT !== "all" && !((PF_STRAT === "po3" && hasPo3) || (PF_STRAT === "dividends" && hasDiv) || (PF_STRAT === "livre" && hasFree))) PF_STRAT = "all";
    const viewPos = PF_STRAT === "all" ? positions : positions.filter(p => p.strategy === PF_STRAT);
    const eng = PF_STRAT === "all" ? d : (d && d.by_strategy && d.by_strategy[PF_STRAT]) || null;
    await new Promise(res => loadBetas(res));
    const N = await pfNumeros(viewPos, deposit, cur, d), cs = N.cs, baseA = N.base, fxHoje = N.fx;   // mesma conta do Terminal
    const spy = eng ? eng.spy_return : null, bova = eng ? eng.bova_return : null;
    const curve = eng && eng.curve;
    // beta do portfólio (ponderado por alocação) da visão atual, betas 5a por ativo
    let bW = 0, bA = 0;
    viewPos.filter(p => p.status === "open").forEach(p => {          // pesos pelo valor em dinheiro (livres e estratégias)
      const bt = betaOf(p.market, p.ticker); if (bt == null) return;
      const a = vcNativo(p, deposit).V * fatorBase(p, viewPos, deposit, baseA, fxHoje, d && d.analytics); bA += a; bW += a * bt; });
    const pfBeta = bA > 0 ? bW / bA : null;
    // posições zeradas, mas métricas do motor mantidas ("Zerar posições" preserva o histórico)
    const frozen = positions.length === 0 && d && d.value != null;
    const dispVal = N.value, dispRet = N.ret, dispWin = N.win;

    // barra: depósito em destaque; ações destrutivas escondidas em "Mais opções" (não competem com Salvar)
    const danger = (positions.length || frozen) ? `<details class="pf-more">
        <summary>${ic("more")}${t("pf.more")}</summary>
        <div class="pf-more-body">
          ${positions.length ? `<div class="pf-more-row"><div><b>${t("pf.clearPos")}</b><small>${t("pf.clearPosD")}</small></div><button class="btn btn-danger" id="pfClear">${t("pf.clearPos")}</button></div>` : ""}
          <div class="pf-more-row"><div><b>${t("pf.resetAll")}</b><small>${t("pf.resetAllD")}</small></div><button class="btn btn-danger" id="pfReset">${t("pf.resetAll")}</button></div>
        </div></details>` : "";
    let html = `<div class="pf-toolbar">
      <div class="pf-deposit">
        <span class="pf-auto">${ic("wallet")}<span>${t("pf.valAuto")}</span> <b>${sym} ${Number(valorNaMoeda(d && d.analytics, cur, deposit)).toLocaleString(locale(), { maximumFractionDigits: 0 })}</b>
          <small>${t("pf.valAutoS")}</small></span>
        <select id="pfCur" class="pf-cur" title="${t("pf.currency")}" aria-label="${t("pf.currency")}">${["BRL", "USD"].map(c => `<option ${c === cur ? "selected" : ""}>${c}</option>`).join("")}</select>
        ${isEliteNow && positions.length ? `<button class="btn btn-ghost" id="pfExport">${ic("down")}${t("pf.export")}</button>` : ""}
        <span role="status" aria-live="polite" class="add-msg" id="pfDepMsg"></span>
      </div>
      ${danger}
    </div>`;
    if (!positions.length && !frozen) PF_FORM_OPEN = true;
    html += freePositionForm();

    if ([hasPo3, hasDiv, hasFree].filter(Boolean).length > 1) {
      html += `<div class="seg pf-stratseg" id="pfStratSeg">
        <button data-s="all" class="${PF_STRAT === "all" ? "on" : ""}">${t("pf.stratAll")}</button>
        ${hasPo3 ? `<button data-s="po3" class="${PF_STRAT === "po3" ? "on" : ""}">${t("pf.stratPo3")}</button>` : ""}
        ${hasDiv ? `<button data-s="dividends" class="${PF_STRAT === "dividends" ? "on" : ""}">${t("pf.stratDiv")}</button>` : ""}
        ${hasFree ? `<button data-s="livre" class="${PF_STRAT === "livre" ? "on" : ""}">${t("pf.stratFree")}</button>` : ""}
      </div>`;
    }

    if (!positions.length && !frozen) {
      html += `<div class="pf-empty"><div class="pf-empty-ic">📈</div><div class="pf-empty-t">${t("pf.emptyT")}</div>
        <div class="pf-empty-s">${t("pf.emptyS")}</div><a class="btn btn-primary" href="signals.html">${t("pf.emptyCta")}</a></div>`;
    } else {
      if (frozen) html += `<div class="hedge-note" style="margin-bottom:14px">${t("pf.frozenNote")}</div>`;
      // 5 números principais com ícone e explicação curta; os técnicos (vol drag, beta) numa linha discreta
      const tiles = [
        { i: "wallet", c: "var(--c-cyan)", v: money(dispVal), cls: "", l: t("pf.value"), h: t("pf.valueH") },
        { i: "trend", c: "var(--c-green)", v: dispRet == null ? "—" : fmtPct(dispRet), cls: dispRet >= 0 ? "pos" : "neg", l: t("pf.return"), h: t("pf.returnH") },
        { i: "trophy", c: "var(--c-amber)", v: dispWin != null ? nf(dispWin, 0) + "%" : "—", cls: "", l: t("pf.win"), h: t("pf.winH") },
        { i: "fall", c: "var(--c-rose)", v: eng && eng.max_dd != null ? "-" + nf(eng.max_dd, 1) + "%" : "—", cls: "neg", l: t("pf.dd"), h: t("pf.ddH") },
        { i: "layers", c: "var(--c-violet)", v: String(cs.n_open), cls: "", l: t("pf.open"), h: t("pf.openH") },
      ];
      html += `<div class="pf-tiles">${tiles.map(x => `<div class="hstat pf-tile" style="--tone:${x.c}">
          <div class="hstat-ic">${ic(x.i)}</div>
          <div><div class="v ${x.cls}">${x.v}</div><div class="l">${x.l}</div><div class="h">${x.h}</div></div></div>`).join("")}</div>
        <div class="pf-tech">${t("pf.tech")}:
          <span title="${t("pf.dragH")}">${t("pf.drag")} <b>${eng && eng.vol_drag != null ? nf(eng.vol_drag, 2) + "%" : "—"}</b></span>
          <span title="${t("pf.betaH")}">${t("pf.beta")} <b>${pfBeta != null ? nf(pfBeta, 2) : "—"}</b> <small>(${t("pf.betaH")})</small></span>
        </div>`;
      // benchmark headline + chart: mesma janela da curva (desde a 1ª compra), retorno ponderado pelo tempo — comparável com os índices
      const vsRet = eng && eng.curve_return != null ? eng.curve_return : dispRet;
      html += `<div class="pf-vs">
        <span class="pf-vs-you">${t("pf.you")}: <b class="${vsRet >= 0 ? "pos" : "neg"}">${vsRet == null ? "—" : fmtPct(vsRet)}</b></span>
        <span>SPY: <b>${spy == null ? "—" : fmtPct(spy)}</b></span>
        <span>BOVA11: <b>${bova == null ? "—" : fmtPct(bova)}</b></span></div>`;
      if (curve && curve.length > 1) {
        html += `<div class="chart-card"><div class="chart-head"><div class="chart-title">${t("pf.chart")}</div>
          <div class="legend"><span class="lg"><span class="sw" style="background:var(--series)"></span>${t("pf.you")}</span><span class="lg"><span class="sw" style="background:var(--bench)"></span>SPY</span><span class="lg"><span class="sw" style="background:var(--warn)"></span>BOVA11</span></div></div>
          <div class="chart-body" id="pfChart"></div></div>`;
      } else {
        html += `<p class="hedge-note">${t("pf.curveSoon")}</p>`;
      }
      if (!frozen && hasHedge()) html += `<div id="betaCtrlHost"></div>`;   // ativo de proteção = assinantes
      // positions table (ou nota quando as posições foram zeradas mas as métricas ficaram)
      if (frozen) {
        html += `<p class="hedge-note" style="margin-top:16px">${t("pf.noOpenPos")}</p>`;
      } else {
        const smap = { won: ["pos", "active", t("pf.won")], lost: ["neg", "flat", t("pf.lost")], open: ["", "wait", t("pf.openst")], pending: ["", "flat", t("pf.pending")] };
        const stag = p => PF_STRAT === "all" ? ` <span class="pf-stag ${p.strategy}">${p.strategy === "dividends" ? "DIV" : p.strategy === "livre" ? t("pf.free") : "M3"}</span>` : "";
        const ccyM = (p, v) => v == null ? "—" : ({ BRL: "R$ ", USD: "US$ ", EUR: "€ ", GBP: "£ ", GBX: "GBp ", JPY: "¥ " }[p.currency || "USD"] || (p.currency + " ")) + Number(v).toLocaleString(locale(), { maximumFractionDigits: 2 });
        const rows = viewPos.map((p, pi) => {
          let [retc, stcls, stl] = smap[p.status] || smap.open;
          const free = p.strategy === "livre", rf = free && /^rf_/.test(p.asset_class || "");
          if (free) { stcls = "flat"; stl = p.status === "closed" ? t("pf.sold") : t("pf.noSignal"); retc = p.ret_pct > 0 ? "pos" : p.ret_pct < 0 ? "neg" : ""; }
          const size = !free ? `${nf(p.alloc_pct, 1)}%` : rf ? ccyM(p, p.invested) : `${Number(p.quantity || 0).toLocaleString(locale(), { maximumFractionDigits: 8 })} un`;
          const th = rf ? taxaHoje(p) : null;
          const entryC = rf ? `${nf(p.rf_rate, 2)}${p.rf_index === "CDI" || p.rf_index === "SELIC" ? "% " + p.rf_index : p.rf_index === "IPCA" ? "% + IPCA" : "% a.a."}${th != null && (p.rf_index === "CDI" || p.rf_index === "SELIC" || p.rf_index === "IPCA") ? `<br><small class="rf-hoje" title="${t("pf.rfHojeT")}">≈ ${nf(th, 2)}% ${t("pf.rfHoje")}</small>` : ""}` : free ? ccyM(p, p.entry) : fmtNum(p.entry);
          const curC = rf ? ccyM(p, p.current_price) : free ? ccyM(p, p.current_price ?? p.entry) : fmtNum(p.current_price ?? p.entry);
          return `<tr class="${pi >= PF_N() ? "pf-extra" : ""}"><td class="tk-cell">${esc(p.ticker)} <span class="mkt">${esc(p.market)}</span>${stag(p)}</td>
            <td>${p.added_at}</td><td class="num">${size}</td>
            <td class="num">${entryC}</td><td class="num">${curC}</td>
            <td><span class="st ${stcls}">${stl}</span></td>
            <td class="num ${retc}">${p.status === "pending" ? "—" : (p.ret_pct == null ? "—" : fmtPct(p.ret_pct))}</td>
            <td class="pf-acts">${free && p.status === "open" ? `<button class="pf-sell" data-id="${p.id}" aria-label="${t("pf.sell")} ${esc(p.ticker)}">${t("pf.sell")}</button>` : ""}<button class="pf-del" data-id="${p.id}" data-tk="${esc(p.ticker)}" title="${t("pf.remove")}" aria-label="${t("pf.remove")} ${esc(p.ticker)}">${ic("x")}</button></td></tr>`;
        }).join("");
        html += `<div class="table-wrap blotter-scroll pf-pos ${PF_ALL ? "" : "collapsed"}" style="margin-top:18px"><table class="sig-table"><thead><tr>
          <th>${t("sig.ticker")}</th><th>${t("pf.added")}</th><th class="num">${t("pf.alloc")}</th><th class="num">${t("sig.entry")}</th><th class="num">${t("pf.current")}</th><th>${t("sig.state")}</th><th class="num">${t("pf.pl")}</th><th></th>
          </tr></thead><tbody>${rows}</tbody></table></div>`;
        if (viewPos.length > PF_N()) html += `<button class="btn btn-ghost pf-toggle" id="pfToggle">${PF_ALL ? t("pf.showLess") : interp(t("pf.showAll"), { n: viewPos.length })}</button>`;
      }
    }
    host.innerHTML = html;
    const tg = $("#pfToggle"); if (tg) tg.onclick = () => { PF_ALL = !PF_ALL; renderPortfolio(); };
    cardify(host.querySelector(".blotter-scroll table"));
    if (!frozen && positions.length && hasHedge()) { await new Promise(res => loadBetas(res)); renderBetaControl(d && d.analytics); }

    const seg = $("#pfStratSeg");
    if (seg) seg.querySelectorAll("button").forEach(b => b.onclick = () => { PF_STRAT = b.dataset.s; renderPortfolio(); });
    const curSel = $("#pfCur");                       // moeda de exibição: salva ao trocar (o valor da carteira é automático)
    if (curSel) curSel.onchange = async () => {
      if (!sb || !USER || USER.id === "preview") return;
      // converte a base pela cotação do dia (Banco Central) na hora; o pipeline reconverte tudo em até 15 min
      const fx = await cambioHoje(), nc = curSel.value;
      const novoDep = fx && nc !== cur ? Math.round((nc === "BRL" ? deposit * fx : deposit / fx) * 100) / 100 : deposit;
      const { error } = await sb.from("profiles").update({ portfolio_currency: nc, portfolio_deposit: novoDep }).eq("id", USER.id);
      const m = $("#pfDepMsg"); m.textContent = error ? t("sig.addErr") : t("pf.curSaved"); m.className = "add-msg " + (error ? "err" : "ok");
      if (!error) renderPortfolio();
    };
    wireFreePositionForm();
    renderPortfolioQuant(d);
    host.querySelectorAll(".pf-sell").forEach(b => b.onclick = () => abreVenda(b, positions.find(p => String(p.id) === b.dataset.id)));
    host.querySelectorAll(".pf-del").forEach(b => b.onclick = async () => {
      if (!sb || !USER || USER.id === "preview") return;
      if (!confirm(interp(t("pf.removeConfirm"), { tk: b.dataset.tk || "" }))) return;
      await sb.from("portfolio_positions").delete().eq("id", b.dataset.id); renderPortfolio();
    });
    const exp = $("#pfExport");
    if (exp) exp.onclick = () => exportPlanilha(positions, d, deposit, cur, exp);
    const clearBtn = $("#pfClear");
    if (clearBtn) clearBtn.onclick = async () => {
      if (!sb || !USER || USER.id === "preview") return;
      if (!confirm(interp(t("pf.clearConfirm"), { n: positions.length }))) return;
      clearBtn.disabled = true;
      const { error } = await sb.from("portfolio_positions").delete().eq("user_id", USER.id);
      if (error) { clearBtn.disabled = false; const m = $("#pfDepMsg"); if (m) { m.textContent = t("sig.addErr"); m.className = "add-msg err"; } return; }
      renderPortfolio();
    };
    const resetBtn = $("#pfReset");
    if (resetBtn) resetBtn.onclick = async () => {
      if (!sb || !USER || USER.id === "preview") return;
      if (!confirm(t("pf.resetConfirm"))) return;
      resetBtn.disabled = true;
      await sb.from("portfolio_positions").delete().eq("user_id", USER.id);
      await sb.from("portfolio_stats").delete().eq("user_id", USER.id);
      await sb.from("profiles").update({ portfolio_deposit: 10000 }).eq("id", USER.id);
      PF_STRAT = "all";
      renderPortfolio();
    };
    const pc = $("#pfChart");
    if (pc && curve && curve.length > 1) {
      lineChart(pc, curve, { keys: ["p", "spy", "bova"], colors: ["var(--series)", "var(--bench)", "var(--warn)"], labels: [t("pf.you"), "SPY", "BOVA11"], dash: [false, true, true], asPctGrowth: true });
    }
  }

  // ===== PLANILHA COMPLETA DA CARTEIRA (Excel .xlsx) — painel com gráficos + abas formatadas, identidade "laudo" =====
  // Abas: Painel (indicadores + 4 gráficos) · Resumo · Posições · Alocação · Risco por ativo · Correlação · Encerradas ·
  // Ajustes · Evolução. Gerada no navegador (ExcelJS via esm.sh); nada sai do computador da pessoa.
  const XL = { tinta: "13233A", tinta2: "4A5A70", caneta: "1D4ED8", marca: "0E94BC", ok: "1E8E5A", atencao: "B7790F",
               alerta: "C2412D", papel: "EEF2F0", folha: "FBFCFB", regua: "C9D4D0", branco: "FFFFFF" };
  const SERIE = ["#1D4ED8", "#0E94BC", "#1E8E5A", "#B7790F", "#7C5CC4", "#C2412D", "#4A5A70", "#2BB3A3", "#E08A1E", "#8AA0B8"];
  // ---- gráficos desenhados em canvas (viram imagem dentro da planilha) ----
  function xlCanvas(w, h, titulo) {
    const k = 2, c = document.createElement("canvas"); c.width = w * k; c.height = h * k;
    const g = c.getContext("2d"); g.scale(k, k);
    g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#C9D4D0"; g.lineWidth = 1; g.strokeRect(0.5, 0.5, w - 1, h - 1);
    g.fillStyle = "#13233A"; g.font = "600 15px Segoe UI, Arial, sans-serif"; g.fillText(titulo, 16, 26);
    g.fillStyle = "#0E94BC"; g.fillRect(16, 34, 36, 3);
    return { c, g, w, h };
  }
  const xlFonte = (g, px, peso = 400, cor = "#4A5A70") => { g.font = `${peso} ${px}px Segoe UI, Arial, sans-serif`; g.fillStyle = cor; };
  function xlLinha(titulo, datas, series, fmt) {
    const { c, g, w, h } = xlCanvas(760, 330, titulo), L = 58, R = 16, T = 64, B = 44;
    const todos = series.flatMap(s2 => s2.v).filter(v => v != null && isFinite(v));
    if (!todos.length) return c.toDataURL("image/png");
    let lo = Math.min(...todos), hi = Math.max(...todos); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
    const X = i2 => L + (w - L - R) * (datas.length > 1 ? i2 / (datas.length - 1) : 0), Y = v => T + (h - T - B) * (1 - (v - lo) / (hi - lo));
    xlFonte(g, 11);
    for (let k2 = 0; k2 <= 4; k2++) { const v = lo + (hi - lo) * k2 / 4, y = Y(v);
      g.strokeStyle = "#EEF2F0"; g.beginPath(); g.moveTo(L, y); g.lineTo(w - R, y); g.stroke(); g.fillText(fmt(v), 8, y + 4); }
    const passo = Math.max(1, Math.floor(datas.length / 6));
    for (let i2 = 0; i2 < datas.length; i2 += passo) g.fillText(String(datas[i2]).slice(0, 7).split("-").reverse().join("/"), Math.min(X(i2) - 18, w - R - 46), h - 18);
    series.forEach(s2 => { g.strokeStyle = s2.cor; g.lineWidth = s2.grossa ? 2.6 : 1.6; g.setLineDash(s2.tracejada ? [5, 4] : []); g.beginPath();
      let ini = false; s2.v.forEach((v, i2) => { if (v == null) return; const x = X(i2), y = Y(v); if (!ini) { g.moveTo(x, y); ini = true; } else g.lineTo(x, y); }); g.stroke(); });
    g.setLineDash([]);
    let lx = w - R - 8; series.slice().reverse().forEach(s2 => { xlFonte(g, 12, 600, s2.cor); const tw = g.measureText(s2.nome).width; lx -= tw + 30;
      g.fillStyle = s2.cor; g.fillRect(lx, 20, 16, 3); xlFonte(g, 12, 600, "#13233A"); g.fillText(s2.nome, lx + 20, 26); });
    return c.toDataURL("image/png");
  }
  function xlRosca(titulo, itens) {
    const { c, g, w, h } = xlCanvas(460, 330, titulo), tot = itens.reduce((t2, x) => t2 + x.v, 0) || 1;
    const cx = 130, cy = 190, r = 100; let a0 = -Math.PI / 2;
    itens.forEach((x, k2) => { const a1 = a0 + 2 * Math.PI * x.v / tot; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a0, a1); g.closePath();
      g.fillStyle = SERIE[k2 % SERIE.length]; g.fill(); a0 = a1; });
    g.beginPath(); g.arc(cx, cy, r * 0.58, 0, 2 * Math.PI); g.fillStyle = "#FFFFFF"; g.fill();
    xlFonte(g, 12, 400); g.textAlign = "center"; g.fillText(itens.length + (itens.length === 1 ? " classe" : " classes"), cx, cy + 5); g.textAlign = "left";
    itens.slice(0, 9).forEach((x, k2) => { const y = 78 + k2 * 26; g.fillStyle = SERIE[k2 % SERIE.length]; g.fillRect(256, y - 10, 12, 12);
      xlFonte(g, 12, 600, "#13233A"); g.fillText(String(x.nome).slice(0, 20), 274, y);
      xlFonte(g, 12, 400); g.fillText((x.v / tot * 100).toFixed(1).replace(".", ",") + "%", 274 + 128, y); });
    return c.toDataURL("image/png");
  }
  function xlBarras(titulo, itens, legenda) {          // itens: [{nome, a, b?}] em fração (0..1); a = azul, b = ciano
    const { c, g, w, h } = xlCanvas(560, 40 + 80 + Math.max(1, itens.length) * 28, titulo), L = 120, R = 70, T = 80;
    const mx = Math.max(...itens.flatMap(x => [x.a || 0, x.b || 0]), 0.0001);
    if (legenda) legenda.forEach((lg, k2) => { const lx = 16 + k2 * 120; g.fillStyle = lg.cor; g.fillRect(lx, 46, 12, 12); xlFonte(g, 12, 600, "#13233A"); g.fillText(lg.nome, lx + 16, 56); });
    itens.forEach((x, k2) => { const y = T + k2 * 28, bw = w - L - R;
      xlFonte(g, 12, 600, "#13233A"); g.fillText(String(x.nome).slice(0, 14), 14, y + 13);
      g.fillStyle = "#1D4ED8"; g.fillRect(L, y, bw * (x.a || 0) / mx, x.b != null ? 9 : 16);
      if (x.b != null) { g.fillStyle = "#0E94BC"; g.fillRect(L, y + 10, bw * x.b / mx, 9); }
      xlFonte(g, 11, 400); g.fillText(((x.b != null ? x.b : x.a) * 100).toFixed(1).replace(".", ",") + "%", L + bw * Math.max(x.a || 0, x.b || 0) / mx + 6, y + 13); });
    return c.toDataURL("image/png");
  }
  function xlResultado(titulo, itens, fmt) {            // itens: [{nome, v}] em dinheiro; verde > 0, vermelho < 0
    const { c, g, w, h } = xlCanvas(560, 40 + 70 + Math.max(1, itens.length) * 28, titulo), L = 120, R = 90, T = 70;
    const mx = Math.max(...itens.map(x => Math.abs(x.v)), 0.0001), zero = L + (w - L - R) / 2, meia = (w - L - R) / 2;
    g.strokeStyle = "#C9D4D0"; g.beginPath(); g.moveTo(zero, T - 6); g.lineTo(zero, h - 20); g.stroke();
    itens.forEach((x, k2) => { const y = T + k2 * 28, bw = meia * Math.abs(x.v) / mx;
      xlFonte(g, 12, 600, "#13233A"); g.fillText(String(x.nome).slice(0, 14), 14, y + 13);
      g.fillStyle = x.v >= 0 ? "#1E8E5A" : "#C2412D"; g.fillRect(x.v >= 0 ? zero : zero - bw, y, bw, 16);
      xlFonte(g, 11, 600, x.v >= 0 ? "#1E8E5A" : "#C2412D"); g.textAlign = x.v >= 0 ? "left" : "right";
      g.fillText(fmt(x.v), x.v >= 0 ? zero + bw + 6 : zero - bw - 6, y + 13); g.textAlign = "left"; });
    return c.toDataURL("image/png");
  }

  async function exportPlanilha(posicoes, d, deposit, cur, btn) {
    const old = btn ? btn.innerHTML : "";
    if (btn) { btn.disabled = true; btn.textContent = t("xl.gerando"); }
    try {
      const mod = await import("https://esm.sh/exceljs@4.4.0?bundle"), ExcelJS = mod.default || mod;
      const A = (d && d.analytics) || null, base = (A && A.base) || cur, fx = await cambioHoje();
      const SYM = base === "BRL" ? "R$" : "US$", MO = `"${SYM}" #,##0.00;[Red]-"${SYM}" #,##0.00`, PC = "0.00%;[Red]-0.00%", QT = "#,##0.######", PX = "#,##0.00####";
      const din = v => SYM + " " + Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 });
      const agora = new Date(), hoje = agora.toISOString().slice(0, 10);
      const ESTR = { livre: "Carteira própria", po3: "Markov 3", dividends: "Dividendos" };
      const CLS = { acao_br: "Ação BR", acao_us: "Ação EUA", etf_br: "ETF BR", etf_us: "ETF EUA", fii: "FII", cripto: "Cripto",
                    rf_br: "Renda fixa BR", rf_us: "Renda fixa EUA", moeda: "Moeda estrangeira", outro: "Outro" };
      const hedge = x => HEDGE_TKS.includes(String(x.ticker).toUpperCase());
      const classe = x => ehLivre(x) ? (CLS[x.asset_class] || "Outro") : (hedge(x) ? "Proteção (hedge)" : x.market === "BR" ? "Ação BR" : "Ação EUA");
      const estrategia = x => hedge(x) && !ehLivre(x) ? "Proteção (hedge)" : (ESTR[x.strategy || "po3"] || x.strategy);
      const moedaPos = x => ehLivre(x) ? (x.currency || (x.market === "BR" ? "BRL" : "USD")) : base;
      const ativos = {}; ((A && A.assets) || []).forEach(a => { ativos[a.id] = a; });
      const abertas = posicoes.filter(x => x.status === "open");
      const linhas = abertas.map(x => {
        const v = vcNativo(x, deposit), f = fatorBase(x, posicoes, deposit, base, fx, A), a = ativos[chaveAtivo(x)] || {};
        return { x, v, f, a, rf: ehLivre(x) && ehRF(x), Vb: v.V * f, Cb: v.C * f, Rb: (Number(x.realized) || 0) * f };
      }).sort((a2, b2) => b2.Vb - a2.Vb);
      const tot = linhas.reduce((t2, l) => t2 + l.Vb, 0) || 1;
      const cs = pfContabil(posicoes, deposit, base, fx, A), M = (A && A.metricas) || {};
      const num = v => { if (v == null || v === "" || !isFinite(Number(v))) return null; const n = Math.round(Number(v) * 1e8) / 1e8; return n === 0 ? 0 : n; };   // sem "−0,00" vermelho
      const pct = v => (num(v) == null ? null : Number(v) / 100);

      const wb = new ExcelJS.Workbook(); wb.creator = "Seven7"; wb.created = agora;
      const impressao = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9,
                          margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } };
      const cor = h => ({ argb: "FF" + h });
      const fundo = h => ({ type: "pattern", pattern: "solid", fgColor: cor(h) });
      const fino = { style: "thin", color: cor(XL.regua) };
      // ---- aba de tabela padrão: cabeçalho escuro, linhas alternadas, filtro, cabeçalho fixo, larguras, formatos ----
      function tabela(nome, colunas, rows, opt = {}) {
        const ws = wb.addWorksheet(nome, { views: [{ state: "frozen", ySplit: 3, showGridLines: false }], properties: { tabColor: cor(opt.aba || XL.marca) }, pageSetup: { ...impressao, printTitlesRow: "3:3" } });
        ws.mergeCells(1, 1, 1, colunas.length);
        const t1 = ws.getCell(1, 1); t1.value = opt.titulo || nome; t1.font = { name: "Calibri", bold: true, size: 14, color: cor(XL.branco) }; t1.fill = fundo(XL.tinta);
        t1.alignment = { vertical: "middle", indent: 1 }; ws.getRow(1).height = 30;
        ws.mergeCells(2, 1, 2, colunas.length);
        const t2 = ws.getCell(2, 1); t2.value = opt.sub || `Seven7 · gerado em ${agora.toLocaleDateString("pt-BR")} · valores em ${base}`;
        t2.font = { name: "Calibri", italic: true, size: 9, color: cor(XL.tinta2) }; t2.alignment = { indent: 1 };
        const cab = ws.getRow(3); cab.height = 34;
        colunas.forEach((c2, k2) => { const cel = cab.getCell(k2 + 1); cel.value = c2.h; cel.font = { name: "Calibri", bold: true, color: cor(XL.branco), size: 10 };
          cel.fill = fundo(XL.caneta); cel.alignment = { wrapText: true, vertical: "middle", horizontal: k2 ? "center" : "left" };
          cel.border = { bottom: { style: "medium", color: cor(XL.marca) } }; ws.getColumn(k2 + 1).width = c2.w || 14; });
        rows.forEach((r, i2) => {
          const row = ws.getRow(4 + i2), total = r.__total;
          colunas.forEach((c2, k2) => { const cel = row.getCell(k2 + 1), v = r[k2]; cel.value = v == null ? null : v;
            if (c2.f) cel.numFmt = c2.f;
            cel.font = { name: "Calibri", size: 10, color: cor(XL.tinta), bold: !!total || k2 === 0 };
            cel.fill = fundo(total ? XL.papel : i2 % 2 ? "F5F8F7" : XL.branco);
            cel.border = total ? { top: { style: "medium", color: cor(XL.tinta) } } : { bottom: fino };
            if (c2.sinal && typeof v === "number" && v !== 0) cel.font = { name: "Calibri", ...cel.font, bold: true, color: cor(v > 0 ? XL.ok : XL.alerta) };
            cel.alignment = { vertical: "middle", horizontal: typeof v === "number" ? "right" : k2 ? "center" : "left" }; });
          row.height = 20;
        });
        const n = rows.filter(r => !r.__total).length;
        if (n) ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + n, column: colunas.length } };
        colunas.forEach((c2, k2) => { if (c2.barra && n) {
          const L2 = ws.getColumn(k2 + 1).letter;
          ws.addConditionalFormatting({ ref: `${L2}4:${L2}${3 + n}`, rules: [{ type: "dataBar", cfvo: [{ type: "min" }, { type: "max" }], color: cor(c2.barra) }] });
        } });
        return ws;
      }

      // ========== 1) PAINEL ==========
      const pn = wb.addWorksheet("Painel", { views: [{ showGridLines: false }], properties: { tabColor: cor(XL.caneta) }, pageSetup: impressao });
      for (let k2 = 1; k2 <= 14; k2++) pn.getColumn(k2).width = 11.5;
      pn.mergeCells("A1:N2"); const tt = pn.getCell("A1");
      tt.value = "Seven7 · Laudo da carteira"; tt.font = { name: "Calibri", bold: true, size: 20, color: cor(XL.branco) }; tt.fill = fundo(XL.tinta);
      tt.alignment = { vertical: "middle", indent: 1 }; pn.getRow(1).height = 26; pn.getRow(2).height = 22;
      pn.mergeCells("A3:N3"); const st = pn.getCell("A3");
      st.value = `Gerado em ${agora.toLocaleDateString("pt-BR")} às ${agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · moeda da carteira: ${base} · ${abertas.length} posições abertas`;
      st.font = { name: "Calibri", size: 10, color: cor(XL.branco) }; st.fill = fundo(XL.caneta); st.alignment = { indent: 1 }; pn.getRow(3).height = 20;
      // cartões de indicadores (2 colunas cada)
      const nota = A ? num(A.nota) : null, corNota = nota == null ? XL.tinta2 : nota >= 70 ? XL.ok : nota >= 40 ? XL.atencao : XL.alerta;
      const cartoes = [
        ["Valor da carteira", num(cs.value), MO, XL.tinta], ["Resultado", num(cs.resultado), MO, (cs.resultado || 0) >= 0 ? XL.ok : XL.alerta],
        ["Resultado %", pct(cs.total_return), PC, (cs.total_return || 0) >= 0 ? XL.ok : XL.alerta], ["Nota de saúde", nota, "0\" / 100\"", corNota],
        ["Volatilidade anual", num(M.vol), "0.0%", XL.tinta], ["Pior queda (2 anos)", num(M.max_dd), "0.0%", XL.alerta],
        ["Fontes de risco indep.", num(M.enb), "0.0", XL.tinta]];
      cartoes.forEach(([rot, v, f, c2], k2) => {
        const c1 = 1 + k2 * 2; pn.mergeCells(5, c1, 5, c1 + 1); pn.mergeCells(6, c1, 7, c1 + 1);
        const a1 = pn.getCell(5, c1), a2 = pn.getCell(6, c1);
        a1.value = rot; a1.font = { name: "Calibri", size: 9, bold: true, color: cor(XL.tinta2) }; a1.fill = fundo(XL.papel); a1.alignment = { horizontal: "center", vertical: "middle" };
        a2.value = v; a2.numFmt = f; a2.font = { name: "Calibri", size: 16, bold: true, color: cor(c2) }; a2.fill = fundo(XL.folha); a2.alignment = { horizontal: "center", vertical: "middle" };
        for (let rr = 5; rr <= 7; rr++) for (let cc = c1; cc <= c1 + 1; cc++) pn.getCell(rr, cc).border = {
          top: rr === 5 ? { style: "medium", color: cor(c2) } : undefined, bottom: rr === 7 ? fino : undefined,
          left: cc === c1 ? fino : undefined, right: cc === c1 + 1 ? fino : undefined };
      });
      pn.getRow(5).height = 20; pn.getRow(6).height = 22; pn.getRow(7).height = 22;
      // gráficos
      const img = (b64, col, row, w, h) => { const id = wb.addImage({ base64: b64, extension: "png" }); pn.addImage(id, { tl: { col, row }, ext: { width: w, height: h } }); };
      const cv = (d && d.curve) || [];
      if (cv.length > 1) img(xlLinha("Evolução desde a 1ª compra (base 100)", cv.map(r => r.d),
        [{ nome: "Carteira", cor: "#1D4ED8", grossa: true, v: cv.map(r => r.p != null ? r.p * 100 : null) },
         { nome: "S&P 500", cor: "#B7790F", tracejada: true, v: cv.map(r => r.spy != null ? r.spy * 100 : null) },
         { nome: "Ibovespa", cor: "#1E8E5A", tracejada: true, v: cv.map(r => r.bova != null ? r.bova * 100 : null) }],
        v => v.toFixed(0)), 0, 8.4, 760, 330);
      const porClasse = {}; linhas.forEach(l => { const k2 = classe(l.x); porClasse[k2] = (porClasse[k2] || 0) + l.Vb; });
      img(xlRosca("Alocação por classe", Object.entries(porClasse).sort((a2, b2) => b2[1] - a2[1]).map(([nome, v]) => ({ nome, v }))),
        cv.length > 1 ? 9.1 : 0, 8.4, 460, 330);
      const rowGraf2 = 8.4 + 330 / 20 + 1;
      const topo = ((A && A.assets) || []).slice().sort((a2, b2) => b2.rc - a2.rc).slice(0, 10);
      if (topo.length) img(xlBarras("Quanto cada ativo pesa no valor e no risco", topo.map(a => ({ nome: a.label, a: a.w, b: a.rc })),
        [{ nome: "peso no valor", cor: "#1D4ED8" }, { nome: "peso no risco", cor: "#0E94BC" }]), 0, rowGraf2, 560, 40 + 80 + topo.length * 28);
      const res = linhas.map(l => ({ nome: l.x.ticker, v: l.Vb - l.Cb + l.Rb })).sort((a2, b2) => b2.v - a2.v).slice(0, 12);
      if (res.length) img(xlResultado("Resultado por posição", res, din), topo.length ? 7.3 : 0, rowGraf2, 560, 40 + 70 + res.length * 28);
      const fimPainel = Math.ceil(rowGraf2 + (40 + 70 + Math.max(topo.length, res.length) * 28) / 20) + 2;
      pn.mergeCells(fimPainel, 1, fimPainel, 14);
      const av = pn.getCell(fimPainel, 1); av.value = "Conteúdo informativo, não é recomendação de investimento. Dados: Seven7 (seven7invest.com).";
      av.font = { name: "Calibri", italic: true, size: 9, color: cor(XL.tinta2) };

      // ========== 2) RESUMO ==========
      const Hr = (A && A.hrp) || {};
      const secoes = [
        ["Carteira", [["Valor da carteira", num(cs.value), MO], ["Capital aplicado", num(cs.value - cs.resultado), MO],
          ["Resultado (valor − capital aplicado)", num(cs.resultado), MO, 1], ["Dividendos recebidos (já no resultado)", num(cs.dividendos || 0), MO], ["Resultado %", pct(cs.total_return), PC, 1],
          ["Lucro realizado em ajustes (já no resultado)", num(linhas.reduce((t2, l) => t2 + l.Rb, 0)), MO, 1],
          ["Posições abertas", abertas.length, "0"], ["Taxa de acerto das estratégias", pct(cs.win_rate), PC],
          ["Câmbio do dia (R$ por US$, Banco Central)", num(fx), "#,##0.0000"]]],
        ["Saúde e risco (2 anos de preços diários)", [["Nota de saúde (0 a 100)", nota, "0"], ["Volatilidade anual", num(M.vol), PC],
          ["Retorno anualizado", num(M.ret_ann), PC, 1], ["Pior queda", num(M.max_dd), PC], ["Queda atual (abaixo do topo)", num(M.dd_atual), PC],
          ["VaR 95% (1 dia)", num(M.var95), PC], ["Perda esperada nos 2,5% piores dias (ES 97,5%)", num(M.es975), PC],
          ["Beta vs " + (M.bench || "índice"), num(M.beta), "0.00"], ["Fontes de risco independentes", num(M.enb), "0.0"],
          ["Correlação média entre os ativos", num(M.corr_media), "0.00"]]],
        ["Com os pesos sugeridos pelo HRP", [["Volatilidade", num((Hr.hrp || {}).vol), PC], ["Pior queda", num((Hr.hrp || {}).max_dd), PC],
          ["Fontes de risco independentes", num((Hr.hrp || {}).enb), "0.0"]]],
        ["Desde a 1ª compra, no mesmo período", [["Carteira", pct(d && d.curve_return), PC, 1], ["S&P 500 (SPY)", pct(d && d.spy_return), PC, 1],
          ["Ibovespa (BOVA11)", pct(d && d.bova_return), PC, 1]]],
      ];
      const rs = wb.addWorksheet("Resumo", { views: [{ showGridLines: false }], properties: { tabColor: cor(XL.marca) }, pageSetup: { ...impressao, orientation: "portrait" } });
      rs.getColumn(1).width = 52; rs.getColumn(2).width = 22;
      rs.mergeCells("A1:B1"); const r1 = rs.getCell("A1"); r1.value = "Resumo da carteira"; r1.font = { name: "Calibri", bold: true, size: 14, color: cor(XL.branco) };
      r1.fill = fundo(XL.tinta); r1.alignment = { vertical: "middle", indent: 1 }; rs.getRow(1).height = 30;
      let ln = 3;
      secoes.forEach(([tit, itens]) => {
        rs.mergeCells(ln, 1, ln, 2); const h2 = rs.getCell(ln, 1); h2.value = tit; h2.font = { name: "Calibri", bold: true, color: cor(XL.branco) }; h2.fill = fundo(XL.caneta);
        h2.alignment = { indent: 1, vertical: "middle" }; rs.getRow(ln).height = 22; ln++;
        itens.forEach(([rot, v, f, sinal], k2) => {
          const a1 = rs.getCell(ln, 1), b1 = rs.getCell(ln, 2); a1.value = rot; b1.value = v; if (f) b1.numFmt = f;
          a1.font = { name: "Calibri", size: 10, color: cor(XL.tinta) }; b1.font = { name: "Calibri", size: 11, bold: true, color: cor(sinal && typeof v === "number" && v !== 0 ? (v > 0 ? XL.ok : XL.alerta) : XL.tinta) };
          [a1, b1].forEach(c2 => { c2.fill = fundo(k2 % 2 ? "F5F8F7" : XL.branco); c2.border = { bottom: fino }; });
          a1.alignment = { indent: 1 }; b1.alignment = { horizontal: "right" }; ln++; });
        ln++;
      });
      rs.getCell(ln, 1).value = "Conteúdo informativo, não é recomendação de investimento."; rs.getCell(ln, 1).font = { name: "Calibri", italic: true, size: 9, color: cor(XL.tinta2) };

      // ========== 3) POSIÇÕES ==========
      const colP = [
        { h: "Ativo", w: 12 }, { h: "Estratégia", w: 16 }, { h: "Classe", w: 16 }, { h: "Mercado", w: 9 }, { h: "Moeda", w: 8 }, { h: "Data da compra", w: 12 },
        { h: "Quantidade", w: 12, f: QT }, { h: "Preço médio", w: 12, f: PX }, { h: "Preço atual", w: 12, f: PX },
        { h: "Custo (moeda do ativo)", w: 15, f: "#,##0.00" }, { h: "Valor (moeda do ativo)", w: 15, f: "#,##0.00" },
        { h: `Custo (${base})`, w: 15, f: MO }, { h: `Valor (${base})`, w: 15, f: MO }, { h: "Peso na carteira", w: 13, f: "0.0%", barra: XL.marca },
        { h: `Resultado (${base})`, w: 15, f: MO, sinal: 1 }, { h: "Resultado %", w: 12, f: PC, sinal: 1 }, { h: `Lucro realizado (${base})`, w: 15, f: MO, sinal: 1 },
        { h: "% da base (estratégias)", w: 13, f: "0.00%" }, { h: "Stop", w: 10, f: PX }, { h: "Alvo", w: 10, f: PX },
        { h: "Indexador (renda fixa)", w: 13 }, { h: "Taxa (renda fixa)", w: 12, f: "0.00%" }, { h: "Vencimento", w: 12 },
        { h: "Volatilidade anual do ativo", w: 13, f: "0.0%" }, { h: "Pior queda do ativo (2a)", w: 13, f: "0.0%" },
        { h: "Contribuição ao risco", w: 13, f: "0.0%", barra: XL.caneta }, { h: "Peso sugerido (HRP)", w: 13, f: "0.0%" },
        { h: `Ajuste sugerido HRP (${base})`, w: 15, f: MO, sinal: 1 }, { h: "Fora do HRP (Markov 3)", w: 12 }];
      const rowsP = linhas.map(l => {
        const x = l.x, livre = ehLivre(x);
        return [x.ticker, estrategia(x), classe(x), x.market, moedaPos(x), x.added_at || "",
          livre && !l.rf ? num(x.quantity) : null, l.rf ? null : num(x.entry), l.rf ? null : num(x.current_price ?? x.entry), num(l.v.C), num(l.v.V),
          num(l.Cb), num(l.Vb), l.Vb / tot, num(l.Vb - l.Cb), l.Cb > 0 ? (l.Vb - l.Cb) / l.Cb : null, num(l.Rb), livre ? null : pct(x.alloc_pct),
          num(x.stop), num(x.tp), l.rf ? (x.rf_index || "") : "", l.rf ? pct(x.rf_rate) : null, l.rf ? (x.rf_maturity || "") : "",
          num(l.a.vol), num(l.a.max_dd), num(l.a.rc), num(l.a.w_hrp), num(l.a.delta_hrp), ehM3(x) ? "sim" : ""];
      });
      const totP = Object.assign(["TOTAL", "", "", "", base, "", null, null, null, null, null, num(linhas.reduce((t2, l) => t2 + l.Cb, 0)), num(tot), 1,
        num(linhas.reduce((t2, l) => t2 + l.Vb - l.Cb, 0)), null, num(linhas.reduce((t2, l) => t2 + l.Rb, 0))], { __total: true });
      tabela("Posições", colP, [...rowsP, totP], { titulo: "Posições abertas", aba: XL.caneta });

      // ========== 4) ALOCAÇÃO ==========
      const grupo = fn => { const g2 = {}; linhas.forEach(l => { const k2 = fn(l.x); g2[k2] = (g2[k2] || 0) + l.Vb; }); return Object.entries(g2).sort((a2, b2) => b2[1] - a2[1]); };
      const rowsA = [];
      [["Classe", classe], ["Moeda", moedaPos], ["Estratégia", estrategia], ["Mercado", x => x.market]].forEach(([nome, fn]) =>
        grupo(fn).forEach(([k2, v]) => rowsA.push([nome, k2, num(v), v / tot])));
      tabela("Alocação", [{ h: "Agrupado por", w: 14 }, { h: "Grupo", w: 22 }, { h: `Valor (${base})`, w: 18, f: MO }, { h: "% da carteira", w: 16, f: "0.0%", barra: XL.marca }], rowsA,
        { titulo: "Alocação da carteira" });

      // ========== 5) RISCO POR ATIVO ==========
      if (A && A.assets && A.assets.length) {
        tabela("Risco por ativo", [{ h: "Ativo", w: 14 }, { h: "Classe", w: 16 }, { h: "Moeda", w: 8 }, { h: `Valor (${base})`, w: 15, f: MO },
          { h: "Peso no valor", w: 12, f: "0.0%", barra: XL.caneta }, { h: "Peso no risco", w: 12, f: "0.0%", barra: XL.alerta },
          { h: "Volatilidade anual", w: 12, f: "0.0%" }, { h: "Pior queda (2a)", w: 12, f: "0.0%" }, { h: "Peso HRP", w: 11, f: "0.0%" },
          { h: `Ajuste HRP (${base})`, w: 15, f: MO, sinal: 1 }, { h: "Peso de mínima variância", w: 13, f: "0.0%" }, { h: `Markov 3, fora do HRP (${base})`, w: 15, f: MO }],
          A.assets.map(a => [a.label, a.cls, a.ccy, num(a.valor), num(a.w), num(a.rc), num(a.vol), num(a.max_dd), num(a.w_hrp), num(a.delta_hrp), num(a.w_minvar), a.m3 ? num(a.m3) : null]),
          { titulo: "Risco por ativo (2 anos de preços diários)", aba: XL.alerta });
      }
      // ========== 6) CORRELAÇÃO (mapa de calor) ==========
      if (A && A.corr && A.corr.labels && A.corr.labels.length > 1) {
        const lb = A.corr.labels, ws = wb.addWorksheet("Correlação", { views: [{ showGridLines: false }], properties: { tabColor: cor(XL.atencao) } });
        ws.mergeCells(1, 1, 1, lb.length + 1); const c1 = ws.getCell(1, 1); c1.value = "Correlação entre os ativos (−1 a 1)";
        c1.font = { name: "Calibri", bold: true, size: 14, color: cor(XL.branco) }; c1.fill = fundo(XL.tinta); c1.alignment = { indent: 1, vertical: "middle" }; ws.getRow(1).height = 30;
        ws.getColumn(1).width = 14;
        lb.forEach((l, k2) => { const h1 = ws.getCell(3, k2 + 2); h1.value = l; h1.font = { name: "Calibri", bold: true, size: 9, color: cor(XL.branco) }; h1.fill = fundo(XL.caneta);
          h1.alignment = { textRotation: 45, horizontal: "center" }; ws.getColumn(k2 + 2).width = 9;
          const r1c = ws.getCell(4 + k2, 1); r1c.value = l; r1c.font = { name: "Calibri", bold: true, size: 9, color: cor(XL.branco) }; r1c.fill = fundo(XL.caneta); });
        ws.getRow(3).height = 60;
        lb.forEach((_, i2) => A.corr.m[i2].forEach((v, k2) => { const c2 = ws.getCell(4 + i2, k2 + 2); c2.value = num(v); c2.numFmt = "0.00";
          c2.alignment = { horizontal: "center" }; c2.font = { name: "Calibri", size: 9, color: cor(XL.tinta) }; c2.border = { bottom: fino, right: fino }; }));
        const ultima = ws.getColumn(lb.length + 1).letter;
        ws.addConditionalFormatting({ ref: `B4:${ultima}${3 + lb.length}`, rules: [{ type: "colorScale",
          cfvo: [{ type: "num", value: -1 }, { type: "num", value: 0 }, { type: "num", value: 1 }], color: [cor("1D4ED8"), cor("FFFFFF"), cor("C2412D")] }] });
      }
      // ========== 7) ENCERRADAS ==========
      const fech = posicoes.filter(x => ["won", "lost", "closed"].includes(x.status));
      if (fech.length) tabela("Encerradas", [{ h: "Ativo", w: 12 }, { h: "Estratégia", w: 16 }, { h: "Mercado", w: 9 }, { h: "Entrada em", w: 12 }, { h: "Saída em", w: 12 },
        { h: "Preço de entrada", w: 13, f: PX }, { h: "Preço de saída", w: 13, f: PX }, { h: "Resultado %", w: 12, f: PC, sinal: 1 },
        { h: `Resultado (${base})`, w: 15, f: MO, sinal: 1 }, { h: "Situação", w: 15 }],
        fech.map(x => [x.ticker, estrategia(x), x.market, x.added_at || "", x.exit_at || "", num(x.entry), num(x.exit_price), pct(x.ret_pct),
          num(deposit * (Number(x.alloc_pct) || 0) / 100 * (Number(x.ret_pct) || 0) / 100), x.status === "won" ? "alvo atingido" : x.status === "lost" ? "stop" : "encerrada"]),
        { titulo: "Operações encerradas das estratégias" });
      // ========== 8) AJUSTES ==========
      try {
        const { data: mv } = await sb.from("portfolio_moves").select("dia,chave,origem,v_antes,v_depois,fator").order("at", { ascending: true });
        if (mv && mv.length) tabela("Ajustes", [{ h: "Data", w: 12 }, { h: "Ativo", w: 14 }, { h: "Origem", w: 12 }, { h: `Valor antes (${base})`, w: 16, f: MO },
          { h: `Valor depois (${base})`, w: 16, f: MO }, { h: "Variação", w: 12, f: PC, sinal: 1 }],
          mv.map(m => [m.dia, (ativos[m.chave] || {}).label || m.chave, m.origem === "hrp" ? "HRP" : m.origem === "protecao" ? "Proteção" : "Outro",
            num(m.v_antes), num(m.v_depois), num(m.fator) != null ? Number(m.fator) - 1 : null]), { titulo: "Histórico de ajustes (HRP e proteção)" });
      } catch (e) { /* sem histórico */ }
      // ========== 9) EVOLUÇÃO ==========
      if (cv.length > 1) tabela("Evolução", [{ h: "Data", w: 12 }, { h: "Carteira (base 100)", w: 16, f: "0.00" }, { h: "S&P 500 / SPY (base 100)", w: 18, f: "0.00" },
        { h: "Ibovespa / BOVA11 (base 100)", w: 18, f: "0.00" }],
        cv.map(r => [r.d, r.p != null ? r.p * 100 : null, r.spy != null ? r.spy * 100 : null, r.bova != null ? r.bova * 100 : null]), { titulo: "Evolução da carteira e dos índices" });

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = `seven7-carteira-${hoje}.xlsx`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      track("export_planilha", { n: abertas.length });
    } catch (e) {
      console.error(e);
      if (btn) btn.insertAdjacentHTML("afterend", `<span class="add-msg err">${t("xl.erro")}</span>`);
    }
    if (btn) { btn.disabled = false; btn.innerHTML = old; }
  }

  /* ---- account page ---- */
  let VERIF_MSG = null;
  async function handleVerify() {
    const tk = new URLSearchParams(location.search).get("verify");
    if (!tk || VERIF_MSG !== null || !sb) return;
    VERIF_MSG = "";
    let ok = false;
    try { const r = await sb.rpc("email_verify", { p_token: tk }); ok = !r.error && r.data === true; } catch (e) { ok = false; }
    VERIF_MSG = t(ok ? "ver.ok" : "ver.bad");
    if (ok) { track("verify_ok"); if (PROFILE) PROFILE.email_verified_at = new Date().toISOString(); }
    history.replaceState(null, "", location.pathname);
    renderTrialBar(); renderAccount();
  }
  let UNSUB_MSG = null;
  async function handleUnsub() {
    const tk = new URLSearchParams(location.search).get("unsub");
    if (!tk || UNSUB_MSG !== null || !sb) return;
    UNSUB_MSG = "";
    let ok = false;
    try { const r = await sb.rpc("email_unsubscribe", { p_token: tk }); ok = !r.error && r.data === true; } catch (e) { ok = false; }
    UNSUB_MSG = t(ok ? "acct.unsubOk" : "acct.unsubErr");
    if (ok && PROFILE) PROFILE.email_weekly = false;
    history.replaceState(null, "", location.pathname);
    renderAccount();
  }
  // ---- ASSINATURA no cartão (Stripe): ver e CANCELAR dentro do site. A função "assinatura" (servidor) acha a assinatura
  //      pelo cliente ligado à conta ou pelo e-mail confirmado; cancelar = sem novas cobranças, acesso até o fim do período pago.
  async function chamaAssinatura(corpo) {
    const { data } = await sb.auth.getSession(), tk = data && data.session && data.session.access_token;
    if (!tk) throw new Error("sem sessão");
    const r = await fetch(`${SUPABASE_URL}/functions/v1/assinatura`, { method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + tk, apikey: SUPABASE_ANON_KEY }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "erro");
    return j;
  }
  async function renderAssinatura(dados) {
    const host = $("#acctSub"); if (!host) return;
    const dt = v => v ? new Date(v).toLocaleDateString(locale()) : "—";
    const portal = () => { const u = new URL(STRIPE_PORTAL); if (USER && USER.email) u.searchParams.set("prefilled_email", USER.email); return u.toString(); };
    let lista;
    if (PREVIEW || !sb || !USER || String(USER.id).startsWith("preview")) {
      lista = [{ id: "sub_exemplo", status: "trialing", plano: "elite", valor: 40000, moeda: "brl", intervalo: "month",
        proxima: new Date(Date.now() + 6 * 864e5).toISOString(), teste_ate: new Date(Date.now() + 6 * 864e5).toISOString(), cancela_no_fim: false }];
    } else if (dados) lista = dados.assinaturas || [];
    else {
      try { lista = (await chamaAssinatura({ acao: "status" })).assinaturas || []; }
      catch (e) { host.innerHTML = `<h3>${t("sub.h")}</h3><p class="acct-redeem-sub">${t("sub.err")}</p><a class="btn btn-ghost btn-block" target="_blank" rel="noopener" href="${portal()}">${t("sub.portal")}</a>`; return; }
    }
    if (!lista.length) {
      host.innerHTML = `<h3>${t("sub.h")}</h3><p class="acct-redeem-sub">${interp(t("sub.none"), { e: esc(USER.email || "") })}</p>
        <a class="btn btn-ghost btn-block" target="_blank" rel="noopener" href="${portal()}">${t("sub.portalOutro")}</a>`;
      return;
    }
    const preco = a => a.valor == null ? "" : `${(a.moeda || "").toUpperCase() === "BRL" ? "R$" : "US$"} ${(a.valor / 100).toLocaleString(locale(), { maximumFractionDigits: 2 })}/${t(a.intervalo === "year" ? "sub.ano" : "sub.mes")}`;
    host.innerHTML = `<h3>${t("sub.h")}</h3>` + lista.map(a => {
      const teste = a.status === "trialing" && a.teste_ate;
      const linha = a.cancela_no_fim ? interp(t("sub.canceladaFim"), { d: dt(a.proxima) })
        : teste ? interp(t("sub.teste"), { d: dt(a.teste_ate) })
        : a.status === "past_due" || a.status === "unpaid" ? t("sub.atraso")
        : interp(t("sub.proxima"), { d: dt(a.proxima) });
      return `<div class="sub-item" data-id="${esc(a.id)}">
        <div class="sub-top"><b>${LANG === "pt" ? "Seven7 Completo" : "Seven7 Complete"}</b><span>${preco(a)}</span></div>
        <p class="sub-linha ${a.cancela_no_fim ? "sub-cancelada" : ""}">${linha}</p>
        ${a.cancela_no_fim
          ? `<button class="btn btn-ghost sub-reativa">${t("sub.reativar")}</button>`
          : `<button class="btn btn-danger sub-cancela">${t("sub.cancelar")}</button>`}
        <span role="status" aria-live="polite" class="add-msg sub-msg"></span></div>`;
    }).join("") + `<a class="sub-portal" target="_blank" rel="noopener" href="${portal()}">${t("sub.portal")}</a>`;
    host.querySelectorAll(".sub-item").forEach(it => {
      const id = it.dataset.id, msg = it.querySelector(".sub-msg"), a = lista.find(x => x.id === id);
      const age = async (acao, btn) => {
        if (PREVIEW || String(USER.id).startsWith("preview")) { msg.textContent = t("hrp.preview"); msg.className = "add-msg sub-msg err"; return; }
        btn.disabled = true; btn.textContent = t("sub.aguarde");
        try {
          const j = await chamaAssinatura({ acao, id });
          track(acao === "cancelar" ? "assinatura_cancelada" : "assinatura_reativada", { plano: a && a.plano });
          await loadProfile(); updateAuthUI();
          renderAssinatura(j);
        } catch (e) { btn.disabled = false; btn.textContent = t(acao === "cancelar" ? "sub.cancelar" : "sub.reativar"); msg.textContent = t("sub.err"); msg.className = "add-msg sub-msg err"; }
      };
      const bc = it.querySelector(".sub-cancela");
      if (bc) bc.onclick = () => {                            // confirmação na própria página (dois toques)
        if (!bc.classList.contains("confirma")) {
          bc.classList.add("confirma"); bc.textContent = interp(t("sub.confirma"), { d: dt(a && (a.status === "trialing" && a.teste_ate ? a.teste_ate : a.proxima)) });
          setTimeout(() => { if (bc.isConnected && bc.classList.contains("confirma") && !bc.disabled) { bc.classList.remove("confirma"); bc.textContent = t("sub.cancelar"); } }, 8000);
          return;
        }
        age("cancelar", bc);
      };
      const br = it.querySelector(".sub-reativa"); if (br) br.onclick = () => age("reativar", br);
    });
  }
  function renderAccount() {
    const host = $("#accountHost"); if (!host) return;
    handleUnsub(); handleVerify();
    const note = [UNSUB_MSG, VERIF_MSG].filter(Boolean).map(m => `<div class="acct-card acct-note">${esc(m)}</div>`).join("");
    if (!USER) {
      host.innerHTML = `${note}<div class="auth-card" style="margin:0 auto">
        <h1>${t("acct.needLogin")}</h1><p class="auth-sub">${t("acct.needLoginSub")}</p>
        <a class="btn btn-primary btn-block" href="login.html">${t("nav.login")}</a></div>`;
      return;
    }
    const p = PROFILE || {}, member = isMember();
    const planName = member ? (LANG === "pt" ? "Seven7 Completo" : "Seven7 Complete") + (isTrial() ? " · " + t("trial.tag") : "") + (p.billing === "vitalicio" ? (LANG === "pt" ? " · vitalício" : " · lifetime") : "") : t("acct.free");
    const endTxt = trialEnd() ? trialEnd().toLocaleDateString(locale()) : "";
    const pu = pixUntil(), pdl = pixDaysLeft();
    const statusTxt = p.billing === "vitalicio" ? t("bf.statusConta") : pu ? (pixExpired() ? interp(t("pix.statusOff"), { d: pu.toLocaleDateString(locale()) })
        : interp(t(pdl > 0 ? "pix.statusOn" : "pix.statusGrace"), { d: pu.toLocaleDateString(locale()), n: Math.max(0, pdl),
            c: t(p.billing_cycle === "annual" ? "billing.annual" : "billing.monthly") }))
      : isTrial() ? interp(t("trial.statusOn"), { d: endTxt, n: trialDaysLeft() })
      : trialExpired() ? interp(t("trial.statusOff"), { d: endTxt })
      : member ? t("acct.active") : t("acct.inactive");
    host.innerHTML = `${note}
      <div class="acct-card">
        <div class="acct-grid">
          <div class="acct-row"><span class="acct-k">${t("acct.name")}</span><span class="acct-v">${esc((USER.user_metadata && USER.user_metadata.name) || "—")}</span></div>
          <div class="acct-row"><span class="acct-k">${t("acct.email")}</span><span class="acct-v">${esc(USER.email)}</span></div>
          <div class="acct-row"><span class="acct-k">${t("acct.plan")}</span><span class="acct-v"><span class="acct-badge ${member ? "on" : ""}">${planName}</span></span></div>
          <div class="acct-row"><span class="acct-k">${t("acct.status")}</span><span class="acct-v">${statusTxt}</span></div>
        </div>
        ${new URLSearchParams(location.search).get("pix") === "ok" && !(pu && pdl > 0) ? `<div class="pix-wait" id="pixWait">${PIX_SVG}<span>${t("pix.waiting")}</span></div>` : ""}
        ${new URLSearchParams(location.search).get("vitalicio") === "ok" ? (p.billing === "vitalicio" ? `<div class="pix-wait bf-ok"><span>${t("bf.ativo")}</span></div>` : `<div class="pix-wait" id="bfWait"><span>${t("bf.esperando")}</span></div>`) : ""}
        ${pu ? `<button class="btn btn-pix btn-block" id="pixRenewAcct">${PIX_SVG}${interp(t("pix.renewAcct"), { p: (p.plan || "").toUpperCase(),
            c: t(p.billing_cycle === "annual" ? "billing.annual" : "billing.monthly") })}</button>
          <p class="pix-sub">${t("pix.renewHint")}</p>`
        : member
        ? ""
        : `<div class="acct-upsell"><p>${t("acct.upsell")}</p><a class="btn btn-primary btn-block" href="plans.html">${t("acct.subscribe")}</a></div>`}
        <button class="btn btn-ghost btn-block" id="acctLogout">${t("auth.logout")}</button>
      </div>
      <div class="acct-card acct-sub" id="acctSub"><h3>${t("sub.h")}</h3><p class="acct-redeem-sub">${t("sub.loading")}</p></div>
      <div class="acct-card acct-mail">
        <h3>${t("acct.mailH")}</h3>
        <p class="acct-redeem-sub">${t("acct.mailD")}</p>
        <label class="acct-check"><input type="checkbox" id="mailWeekly" ${p.email_weekly === false ? "" : "checked"}><span>${t("acct.mailOn")}</span><em id="mailMsg"></em></label>
      </div>
      <div class="acct-card acct-redeem">
        <h3>${t("acct.redeemH")}</h3>
        <p class="acct-redeem-sub">${t("acct.redeemSub")}</p>
        <div class="acct-redeem-row">
          <input type="text" id="redeemInput" class="acct-redeem-in" placeholder="${t("acct.redeemPh")}" autocapitalize="characters" autocomplete="off">
          <button class="btn btn-primary" id="redeemBtn">${t("acct.redeemBtn")}</button>
        </div>
        <p class="acct-redeem-msg" id="redeemMsg"></p>
      </div>`;
    const lo = $("#acctLogout"); if (lo) lo.onclick = async () => { if (sb) await sb.auth.signOut(); location.href = "index.html"; };
    renderAssinatura();
    const mw = $("#mailWeekly");
    if (mw) mw.onchange = async () => {
      if (!sb || PREVIEW) return;
      const { error } = await sb.from("profiles").update({ email_weekly: mw.checked }).eq("id", USER.id);
      if (error) { mw.checked = !mw.checked; return; }
      if (PROFILE) PROFILE.email_weekly = mw.checked;
      $("#mailMsg").textContent = t("acct.mailSaved"); track("mail_pref", { on: mw.checked });
    };
    const pr = $("#pixRenewAcct"); if (pr) pr.onclick = () => payPix(p.plan, p.billing_cycle || "monthly", pr);
    // voltou do pagamento do vitalício: o Stripe confirma em segundos (Pix pode levar 1 a 2 min) -> recarrega até aparecer
    if ($("#bfWait") && !PREVIEW && !window.__bfPoll) {
      window.__bfPoll = true; let n = 0;
      const tick = async () => { n++; await loadProfile();
        if ((PROFILE && PROFILE.billing === "vitalicio") || n >= 36) { window.__bfPoll = false; updateAuthUI(); renderAccount(); return; }
        setTimeout(tick, 5000); };
      setTimeout(tick, 4000);
    }
    // voltou do checkout Pix: o banco confirma em segundos -> recarrega o perfil até o acesso aparecer
    if ($("#pixWait") && !PREVIEW && !window.__pixPoll) {
      window.__pixPoll = true; let tries = 0;
      const tick = async () => {
        tries++; await loadProfile();
        if ((pixDaysLeft() || 0) > 0 || tries >= 24) { window.__pixPoll = false; updateAuthUI(); renderAccount(); return; }
        setTimeout(tick, 5000);
      };
      setTimeout(tick, 4000);
    }
    const mb = $("#manageBtn");
    if (mb) mb.onclick = ev => {
      ev.preventDefault();
      if (STRIPE_PORTAL) {
        const u = new URL(STRIPE_PORTAL);
        if (USER.email) u.searchParams.set("prefilled_email", USER.email);
        window.open(u.toString(), "_blank", "noopener");
      } else {
        location.href = "mailto:support@seven7invest.com?subject=" + encodeURIComponent("Manage subscription — " + USER.email);
      }
    };
    const ri = $("#redeemInput"), rb = $("#redeemBtn"), rm = $("#redeemMsg");
    const doRedeem = async () => {
      const code = (ri.value || "").trim();
      if (!code || !sb) return;
      rb.disabled = true; rm.className = "acct-redeem-msg"; rm.textContent = "…";
      try {
        const { data, error } = await sb.rpc("redeem_instagram_code", { p_code: code });
        if (error) throw error;
        if (data && data.ok) {
          rm.className = "acct-redeem-msg ok"; rm.textContent = interp(t("acct.redeemOkEl"), { p: String(data.plan || "elite").replace(/^./, c => c.toUpperCase()), v: data.vitalicio ? (LANG === "pt" ? " vitalício" : " for life") : "" });
          ri.value = ""; ri.disabled = true; rb.disabled = true;
          await loadProfile(); updateAuthUI(); renderAccount();
        } else {
          const key = { invalid_code: "acct.redeemErrInvalid", already_used: "acct.redeemErrUsed",
            already_used_by_you: "acct.redeemErrUsedYou" }[(data || {}).error] || "acct.redeemErrGeneric";
          rm.className = "acct-redeem-msg err"; rm.textContent = t(key); rb.disabled = false;
        }
      } catch (e) {
        rm.className = "acct-redeem-msg err"; rm.textContent = t("acct.redeemErrGeneric"); rb.disabled = false;
      }
    };
    if (rb) rb.onclick = doRedeem;
    if (ri) ri.onkeydown = ev => { if (ev.key === "Enter") doRedeem(); };
  }

  /* ---- toggles (theme + language) ---- */
  function initToggles() {
    const th = $("#themeToggle");
    if (th) th.onclick = () => {
      const cur = document.documentElement.getAttribute("data-theme"), claro = BASE_THEME === "laudo" ? "laudo" : "light";
      document.documentElement.setAttribute("data-theme", cur === "dark" ? claro : "dark");
      $$(".book-tabs").forEach(h => { const on = h.querySelector(".on"); if (on) on.click(); });
    };
    const lt = $("#langToggle");
    if (lt) lt.querySelectorAll(".lang-opt").forEach(b => {
      b.classList.toggle("on", b.dataset.lang === LANG);
      b.onclick = () => { if (b.dataset.lang === LANG) return; LANG = b.dataset.lang; localStorage.setItem("seven7-lang", LANG); CYCLE = "monthly"; render(); };
    });
  }

  /* ================= SVG CHARTS ================= */
  let DIV_MKT = null, DIV_HEATMODE = "yoc", DIV_SIGSORT = { c: "state", d: 1 }, DIV_ROWS = null;
  function renderDividends() {
    const host = $("#divTiles"); if (!host) return;
    if (!DIVDATA) {
      fetch("data/dividends.json?d=" + new Date().toISOString().slice(0, 10))
        .then(r => r.json()).then(d => { DIVDATA = d; renderDividends(); })
        .catch(e => console.error("dividends load failed", e));
      return;
    }
    const markets = DIVDATA.markets || {};
    const codes = Object.keys(markets);
    if (!codes.length) return;
    if (!DIV_MKT || !markets[DIV_MKT]) DIV_MKT = codes[0];

    // toggle de mercado
    const tabs = $("#divMarketTabs");
    if (tabs) {
      tabs.innerHTML = codes.map(c =>
        `<button class="book-tab ${c === DIV_MKT ? "on" : ""}" data-mkt="${c}">${t("div.mkt." + c)}</button>`).join("");
      tabs.querySelectorAll("button").forEach(b => b.onclick = () => { DIV_MKT = b.dataset.mkt; renderDividends(); });
    }
    renderDivMarket(markets[DIV_MKT]);
  }
  function renderDivMarket(M) {
    const h = M.headline || {}, cur = M.currency || "$";
    const money0 = v => cur + " " + Number(v || 0).toLocaleString(locale(), { maximumFractionDigits: 0 });
    const tier = $("#divTier"); if (tier) tier.textContent = t("div.tier." + M.min_tier);

    const bar = $("#divTermBar");
    if (bar) {
      const years = Object.keys(M.salary_by_year || {}).sort();
      const winFrom = years[0] || "", winTo = years[years.length - 1] || "";
      const mktName = DIV_MKT === "BR" ? "Ibovespa · B3" : "S&P 500 · income";
      bar.innerHTML = `<div class="term-bar">
        <div class="term-seg"><span class="term-dot live"></span><span class="term-mkt">${DIV_MKT}</span><span class="term-mktsub">${mktName}</span></div>
        <div class="term-seg"><span class="term-k">${t("term.strat")}</span><span class="term-v">${t("divterm.stratName")}</span></div>
        <div class="term-seg"><span class="term-k">${t("term.universe")}</span><span class="term-v">${M.core_count != null ? M.core_count : "—"} ${t("divterm.holdings")}</span></div>
        <div class="term-seg"><span class="term-k">${t("div.tile.yoc")}</span><span class="term-v pos">${nf(h.yield_on_cost_pct, 1)}%</span></div>
        <div class="term-seg"><span class="term-k">${t("term.window")}</span><span class="term-v">${winFrom} → ${winTo}</span></div>
        <div class="term-seg term-clock"><span class="term-dot live"></span><span class="term-v term-clock-v">${nowClock()}</span></div>
      </div>`;
      ensureClocks();
    }

    const tiles = [
      { v: nf(h.yield_on_cost_pct, 1) + "%", l: t("div.tile.yoc"), d: t("div.tile.yocD"), c: "pos" },
      { v: money0(h.annual_income_per_100k), l: interp(t("div.tile.income"), { cur }), d: t("div.tile.incomeD"), c: "" },
      { v: nf(h.div_collected_pct, 0) + "%", l: t("div.tile.returned"), d: t("div.tile.returnedD"), c: "" },
      { v: "+" + nf(h.total_return_drip_pct, 0) + "%", l: t("div.tile.drip"), d: t("div.tile.dripD"), c: "pos" },
    ];
    $("#divTiles").innerHTML = tiles.map(x => `<div class="qcard"><div class="qv ${x.c}">${x.v}</div><div class="ql">${x.l}</div><div class="qd">${x.d}</div></div>`).join("");

    const st = $(".chart-title[data-i18n='div.salaryTitle']"); if (st) st.textContent = interp(t("div.salaryTitle"), { cur });
    const base = h.invested_base || 0, factor = base > 0 ? 100000 / base : 1;
    const salary = {};
    Object.keys(M.salary_by_year || {}).forEach(y => salary[y] = (M.salary_by_year[y] || 0) * factor);
    const sc = $("#divSalary");
    if (sc) barChart(sc, salary, { fmt: v => cur + (v >= 1000 ? nf(v / 1000, 1) + "k" : nf(v, 0)) });

    const bench = [{ label: t("div.bench.you"), v: h.total_return_drip_pct, hi: true }]
      .concat((M.benchmarks || []).filter(x => x.ret != null).map(x => ({ label: x.label, v: x.ret })));
    const mx = Math.max(...bench.map(x => x.v));
    const bh = $("#divBench");
    if (bh) bh.innerHTML = `<div class="divbars">` + bench.map(x =>
      `<div class="divbar-row"><span class="divbar-lbl">${x.label}</span>` +
      `<span class="divbar-track"><span class="divbar-fill ${x.hi ? "hi" : ""}" style="width:${Math.max(4, x.v / mx * 100).toFixed(1)}%"></span></span>` +
      `<span class="divbar-val ${x.hi ? "hi" : ""}">+${nf(x.v, 1)}%</span></div>`).join("") + `</div>`;

    // Performance por FÓRMULA QUANT (top 5 de cada, na zona de compra) — público
    const fb = M.formula_baskets || {}, fh = $("#divFormulas");
    if (fh) {
      const defs = [["fscore", t("div.fb.fscore"), t("div.fb.fscoreD")],
                    ["magic", t("div.fb.magic"), t("div.fb.magicD")],
                    ["cons", t("div.fb.cons"), t("div.fb.consD")]];
      fh.innerHTML = `<div class="fb-grid">` + defs.map(([k, name, desc]) => {
        const b = fb[k];
        if (!b) return `<div class="fb-card"><div class="fb-h">${name}</div><div class="muted-note">—</div></div>`;
        return `<div class="fb-card">
          <div class="fb-h">${name}</div>
          <div class="fb-sub">${interp(t("div.fb.topn"), { n: b.n })}</div>
          <div class="fb-metrics">
            <div class="fb-m"><span class="fb-v pos">+${nf(b.total_return_drip_pct, 1)}%</span><span class="fb-l">${t("div.fb.drip")}</span></div>
            <div class="fb-m"><span class="fb-v">${nf(b.yield_on_cost_pct, 1)}%</span><span class="fb-l">${t("div.tile.yoc")}</span></div>
            <div class="fb-m"><span class="fb-v">${b.current_yield_pct != null ? nf(b.current_yield_pct, 1) + "%" : "—"}</span><span class="fb-l">${t("div.fb.cy")}</span></div>
          </div>
          <div class="fb-foot">${interp(t("div.fb.incomeFoot"), { v: money0(b.annual_income_per_100k) })}</div>
          <div class="fb-desc">${desc}</div>
        </div>`;
      }).join("") + `</div><p class="fb-note">${t("div.fb.note")}</p>`;
    }

    const onMembers = document.body.dataset.page === "members";
    const cg = $("#divCore");
    if (cg) {
      if (M.core && M.core.length) {
        cg.innerHTML = `<div class="divcore-grid">` + M.core.map(c =>
          `<div class="divcore-cell"><div class="divcore-tk">${c.name}</div>` +
          `<div class="divcore-yoc">${nf(c.yield_on_cost_pct, 1)}%<span> ${t("div.core.yoc")}</span></div>` +
          `<div class="divcore-yld">${c.yield_pct != null ? nf(c.yield_pct, 1) + "% " + t("div.core.yld") : ""}</div></div>`).join("") + `</div>`;
      } else if (!onMembers) {   // público: os tickers e a zona de compra são só p/ membros
        cg.innerHTML = `<div class="div-siglock" style="max-width:640px"><p>${t("div.coreMembers")}</p><a class="btn btn-primary" href="plans.html">${t("div.sig.upgrade")}</a></div>`;
      } else { cg.innerHTML = ""; }
    }
    const zone = $("#divZone");
    if (zone) zone.textContent = (M.buy_zone_now != null) ? interp(t("div.zone"), { n: M.buy_zone_now, total: M.core_count }) : "";

    const how = [["1t", "1d"], ["2t", "2d"], ["3t", "3d"], ["4t", "4d"]];
    const hw = $("#divHow");
    if (hw) hw.innerHTML = how.map(x => `<div class="divhow-cell"><h3>${t("div.how" + x[0])}</h3><p>${t("div.how" + x[1])}</p></div>`).join("");

    const cta = $("#divCTA");
    if (cta) cta.innerHTML = `<div class="div-cta"><h2>${t("div.ctaH")}</h2><p>${t("div.ctaSub")}</p>` +
      `<a class="btn btn-primary btn-lg" href="plans.html">${t("div.ctaBtn")}</a>` +
      `<p class="div-note">${t("div.note")}</p></div>`;

    renderDivSignals();
  }
  async function renderDivSignals() {
    const host = $("#divSignals"); if (!host) return;
    const teaser = (msgKey, btnKey, href) =>
      `<div class="div-siglock"><p>${t(msgKey)}</p><a class="btn btn-primary" href="${href}">${t(btnKey)}</a></div>`;
    if ((!sb || !USER) && !PREVIEW) { host.innerHTML = teaser("div.sig.loginTeaser", "div.sig.login", "login.html"); return; }
    if (!isMember() && !PREVIEW) { host.innerHTML = teaser("div.sig.upgradeTeaser", "div.sig.upgrade", "plans.html"); return; }
    let data, error;
    const realAuth = sb && USER && USER.id !== "preview";
    if (realAuth) {
      host.innerHTML = `<p class="muted-note">${t("div.sig.loading")}</p>`;
      ({ data, error } = await sb.from("dividend_signals").select("*"));
    } else if (PREVIEW) { data = previewDivRows(); }
    if (error) { host.innerHTML = `<p class="muted-note">${t("sig.err")}</p>`; return; }
    let rows = (data || []).filter(r => !DIV_MKT || r.market === DIV_MKT);
    if (!rows.length) {
      DIV_ROWS = []; const hh = $("#divHeat"); if (hh) hh.innerHTML = `<p class="muted-note">—</p>`;
      const plan = (isMember() && PROFILE.plan) || "";
      if (DIV_MKT === "US" && plan === "beginner") { host.innerHTML = teaser("div.sig.proTeaser", "div.sig.upgrade", "plans.html"); return; }
      host.innerHTML = `<p class="muted-note">${t("div.sig.none")}</p>`; return;
    }
    DIV_ROWS = rows;
    await loadHeld();
    drawDivHeat();
    paintDivSignals();
    loadFscores(() => paintDivSignals());
    loadFormulas(() => paintDivSignals());
    const hm = $("#divHeatMode");
    if (hm) hm.querySelectorAll("button").forEach(bt => bt.onclick = () => {
      DIV_HEATMODE = bt.dataset.m;
      hm.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === bt));
      drawDivHeat();
    });
  }
  function previewSignals() {
    // localhost preview only — sinais sinteticos com a NOVA dinamica (tp=+1.5R, cc_strike=+1R)
    const mk = (ticker, tv, price, entry, stop, tp, ccstrike, rr, state) =>
      ({ ticker, tv_symbol: tv, market: "US", state, dir: "BUY", price, entry, stop, tp,
         cc_strike: ccstrike, cc_premium_pct: 0.9, cc_expiry: "2027-01-15", cc_delta: 0.24, cc_earnings: false,
         cc_capital_min: Math.round(100 * (entry - stop) / 0.005), rr, pct_in_range: 12.5 });
    return [
      mk("TMO", "TMO", 615, 607.5, 546.75, 698.62, 668.25, 1.5, "ACTIVE"),
      mk("NVDA", "NVDA", 140, 136.5, 121.5, 159, 151.5, 1.5, "ACTIVE"),
      mk("BMY", "BMY", 68.2, 67.5, 60.75, 77.62, 74.25, 1.5, "ACTIVE"),
      mk("PGR", "PGR", 218, 222.75, 202.5, 251.99, 243.0, 1.44, "MONITORING"),
    ];
  }
  function previewDivRows() {
    // localhost preview only — synthetic holdings so the terminal renders without Supabase
    const mk = (ticker, market, tv, state, price, tyld, yoc) =>
      ({ ticker, market, tv_symbol: tv, state, price, trailing_yield_pct: tyld, yield_on_cost_pct: yoc });
    return [
      mk("JNJ", "US", "JNJ", "MONITORING", 162.4, 3.1, 4.8), mk("PG", "US", "PG", "MONITORING", 168.9, 2.5, 5.2),
      mk("KO", "US", "KO", "ACTIVE", 61.2, 3.0, 6.1), mk("PEP", "US", "PEP", "ACTIVE", 148.3, 3.6, 7.0),
      mk("ABBV", "US", "ABBV", "MONITORING", 191.7, 3.3, 9.4), mk("VZ", "US", "VZ", "ACTIVE", 41.8, 6.5, 8.2),
      mk("MO", "US", "MO", "ACTIVE", 51.6, 7.8, 11.3), mk("XOM", "US", "XOM", "MONITORING", 118.2, 3.2, 6.6),
      mk("TAEE11", "BR", "BMFBOVESPA:TAEE11", "ACTIVE", 34.1, 8.9, 13.7), mk("BBSE3", "BR", "BMFBOVESPA:BBSE3", "ACTIVE", 38.4, 8.1, 12.4),
      mk("ITSA4", "BR", "BMFBOVESPA:ITSA4", "MONITORING", 10.9, 6.2, 9.8), mk("EGIE3", "BR", "BMFBOVESPA:EGIE3", "MONITORING", 41.7, 6.9, 10.5),
      mk("CPLE3", "BR", "BMFBOVESPA:CPLE3", "ACTIVE", 9.8, 7.4, 11.0), mk("VIVT3", "BR", "BMFBOVESPA:VIVT3", "MONITORING", 52.3, 5.4, 8.1),
    ];
  }
  function drawDivHeat() {
    const host = $("#divHeat"); if (!host) return;
    const rows = (DIV_ROWS || []).slice();
    if (!rows.length) { host.innerHTML = `<p class="muted-note">—</p>`; return; }
    const mode = DIV_HEATMODE;
    const val = r => mode === "yld" ? (r.trailing_yield_pct || 0) : (r.yield_on_cost_pct || 0);
    rows.sort((a, b) => val(b) - val(a));
    const maxV = Math.max(1, ...rows.map(val));
    host.innerHTML = rows.map(r => {
      const v = val(r), active = r.state === "ACTIVE";
      const mag = Math.min(1, v / maxV) * 70 + 14;
      const base = active ? "var(--heat-pos)" : "var(--accent)";
      const flex = (2 + v / maxV * 6).toFixed(2);
      return `<div class="tm-tile ${active ? "dz" : ""}" data-tv="${encodeURIComponent(r.tv_symbol || r.ticker)}" style="flex:${flex} 1 62px;background:color-mix(in srgb, ${base} ${mag.toFixed(0)}%, var(--heat-mid))" title="${r.ticker} · ${active ? t("div.sig.buyzone") : t("div.sig.watch")} · YoC ${nf(r.yield_on_cost_pct, 1)}% · ${t("div.sig.hYield")} ${nf(r.trailing_yield_pct, 1)}%">
        <span class="tm-tk">${r.ticker}${active ? ' <span class="tm-live">●</span>' : ""}${heldInfo("dividends", r.market, r.ticker) ? ' <span class="tm-held">✓</span>' : ""}</span><span class="tm-v">${nf(v, 1)}%</span></div>`;
    }).join("");
    host.querySelectorAll(".tm-tile").forEach(el => el.onclick = () =>
      window.open("https://www.tradingview.com/chart/?symbol=" + el.dataset.tv, "_blank", "noopener"));
  }
  function paintDivSignals() {
    const host = $("#divSignals"); if (!host) return;
    const isHeld = r => !!heldInfo("dividends", r.market, r.ticker);
    const nHeld = (DIV_ROWS || []).filter(isHeld).length;
    const onlyNew = lsGet("seven7-onlynew-div") === "1";
    const rows = (DIV_ROWS || []).filter(r => !(onlyNew && isHeld(r)));
    if (!(DIV_ROWS || []).length) return;
    const nA = DIV_ROWS.filter(r => r.state === "ACTIVE").length, nM = DIV_ROWS.length - nA;
    const c = DIV_SIGSORT.c, dir = DIV_SIGSORT.d;
    const key = r => c === "state" ? (r.state === "ACTIVE" ? 0 : 1)
      : c === "ticker" ? r.ticker
      : (r[c] == null ? -Infinity : r[c]);
    rows.sort((a, b) => {
      // ordem padrão (situação): o que já está no portfólio vai p/ o fim — o novo fica em destaque
      if (c === "state") { const h = isHeld(a) - isHeld(b); if (h) return h; }
      const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * dir;
    });
    const stBadge = s => s === "ACTIVE"
      ? `<span class="dsig-badge buy">● ${t("div.sig.buyzone")}</span>`
      : `<span class="dsig-badge watch">${t("div.sig.watch")}</span>`;
    const fmtP = v => v == null ? "—" : (DIV_MKT === "BR" ? "R$ " : "$") + nf(v, 2);
    const th = (c2, lbl, num) => `<th class="${num ? "num" : ""} th-sort ${DIV_SIGSORT.c === c2 ? "on" : ""}" data-c="${c2}">${lbl}${DIV_SIGSORT.c === c2 ? (DIV_SIGSORT.d < 0 ? " ↓" : " ↑") : ""}</th>`;
    host.innerHTML =
      `<div class="fs-modebar"><span class="fs-modelbl">F-Score:</span><div class="seg fs-modeseg" id="fsModeSeg">` +
      `<button data-m="annual" class="${FS_MODE === "annual" ? "on" : ""}">${t("fs.mAnnual")}</button>` +
      `<button data-m="ttm" class="${FS_MODE === "ttm" ? "on" : ""}">${t("fs.mTTM")}</button></div>` +
      `<span class="fs-modehint">${FS_MODE === "annual" ? t("fs.hintAnnual") : t("fs.hintTTM")}</span></div>` +
      `<div class="dsig-count">${interp(t("div.sig.count"), { a: nA, m: nM })}${nHeld ? onlyNewToggle("divOnlyNew", onlyNew, nHeld) : ""}</div>` +
      `<div class="table-wrap term-scroll"><table class="sig-table dsig-table term-screener"><thead><tr>` +
      th("ticker", t("div.sig.hTicker")) + th("state", t("div.sig.hState")) +
      th("price", t("div.sig.hPrice"), 1) + th("trailing_yield_pct", t("div.sig.hYield"), 1) +
      th("yield_on_cost_pct", t("div.sig.hYoc"), 1) +
      `<th class="num">${t("div.sig.hF")}</th><th class="num">${t("fm.hMagic")}</th><th class="num">${t("fm.hCons")}</th><th></th></tr></thead><tbody>` +
      rows.map(r => `<tr class="${r.state === "ACTIVE" ? "dsig-on" : ""} ${isHeld(r) ? "held" : ""}">` +
        `<td class="tk-cell">${r.ticker} <span class="mkt">${r.market}</span>${isHeld(r) ? heldTag() : ""}</td>` +
        `<td>${stBadge(r.state)}</td>` +
        `<td class="num">${fmtP(r.price)}</td>` +
        `<td class="num pos">${r.trailing_yield_pct != null ? nf(r.trailing_yield_pct, 1) + "%" : "—"}</td>` +
        `<td class="num">${r.yield_on_cost_pct != null ? nf(r.yield_on_cost_pct, 1) + "%" : "—"}</td>` +
        `<td class="num">${fsBadge(r.market, r.ticker)}</td>` +
        `<td class="num">${magicBadge(r.market, r.ticker)}</td>` +
        `<td class="num">${consBadge(r.market, r.ticker)}</td>` +
        `<td class="dsig-actions">${isHeld(r)
          ? `<span class="pf-held" title="${interp(t("held.box"), { d: heldDate(heldInfo("dividends", r.market, r.ticker)) })}">${ic("check")}</span>`
          : `<button class="btn btn-primary btn-sm pf-addbtn" data-tk="${r.ticker}" data-mkt="${r.market}" data-px="${r.price}" data-tv="${encodeURIComponent(r.tv_symbol || r.ticker)}">${t("add.btn")}</button>`}` +
        `<a class="dsig-tv" href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(r.tv_symbol || r.ticker)}" target="_blank" rel="noopener">${t("div.sig.tv")}</a></td>` +
        `</tr>`).join("") +
      `</tbody></table></div><div id="divFDrill"></div>`;
    cardify(host.querySelector("table"));
    const fsSeg = $("#fsModeSeg");
    if (fsSeg) fsSeg.querySelectorAll("button").forEach(b => b.onclick = () => { if (FS_MODE === b.dataset.m) return; FS_MODE = b.dataset.m; FS_SEL = null; paintDivSignals(); });
    host.querySelectorAll(".fs-clk").forEach(el => el.onclick = () => renderFDrill(el.dataset.fsMkt, el.dataset.fsTk));
    if (FS_SEL) { const [mk, tk] = FS_SEL.split(":"); FS_SEL = null; renderFDrill(mk, tk); }   // preserva o detalhe aberto no repaint
    host.querySelectorAll(".pf-addbtn").forEach(b => b.onclick = () => addDivPosition(b));
    const onb = $("#divOnlyNew"); if (onb) onb.onchange = e => { lsSet("seven7-onlynew-div", e.target.checked ? "1" : "0"); paintDivSignals(); };
    host.querySelectorAll(".th-sort").forEach(el => el.onclick = () => {
      const cc = el.dataset.c;
      if (DIV_SIGSORT.c === cc) DIV_SIGSORT.d *= -1; else DIV_SIGSORT = { c: cc, d: (cc === "ticker" || cc === "state") ? 1 : -1 };
      paintDivSignals();
    });
  }
  async function addDivPosition(btn) {
    if (!sb || !USER) { location.href = "login.html"; return; }
    if (!isMember()) { location.href = "plans.html"; return; }
    const tr = btn.closest("tr"), aberta = tr.nextElementSibling && tr.nextElementSibling.classList.contains("div-add-row");
    document.querySelectorAll(".div-add-row").forEach(x => x.remove());
    if (aberta) return;                                   // segundo clique fecha
    const tk = btn.dataset.tk, mkt = btn.dataset.mkt, px = Number(btn.dataset.px), sym = mkt === "BR" ? "R$" : "US$";
    const linha = document.createElement("tr"); linha.className = "div-add-row";
    linha.innerHTML = `<td colspan="${tr.children.length}"><div class="div-add-box"><b>${interp(t("add.titulo"), { tk })}</b>
      ${addFormHTML("divAddForm", sym, "")}
      <button class="btn btn-primary add-go" id="divAddGo">${t("add.btn")}</button> <button class="btn btn-ghost" id="divAddCancel">${t("add.cancel")}</button>
      <span role="status" aria-live="polite" class="add-msg" id="divAddMsg"></span></div></td>`;
    tr.after(linha);
    const F = wireAddForm(linha.querySelector("#divAddForm"), px, sym, mkt === "BR");
    linha.querySelector(".add-qtd").focus();
    linha.querySelector("#divAddCancel").onclick = () => linha.remove();
    linha.querySelector("#divAddGo").onclick = async () => {
      const n = F.qtd(), msg = linha.querySelector("#divAddMsg");
      if (!(n > 0)) { msg.textContent = t("add.semQtd"); msg.className = "add-msg err"; return; }
      const go = linha.querySelector("#divAddGo"); go.disabled = true;
      const error = await insertPosition({
        ticker: tk, tv_symbol: decodeURIComponent(btn.dataset.tv), market: mkt,
        entry: px, stop: null, tp: null, alloc_pct: Math.round(pctDaCarteira(n * px, mkt) * 100) / 100, strategy: "dividends",
        status: "open", entry_type: "market" });
      if (error) { msg.textContent = t("sig.addErr"); msg.className = "add-msg err"; go.disabled = false; return; }
      await loadHeld(true); paintDivSignals();
    };
  }

  /* ---- monitor (admin-only) ---- */
  // ---- Audiência (admin): números AGREGADOS do analytics próprio, via função site_stats() no banco ----
  let AUD_DAYS = 30;
  async function renderAudience() {
    const host = $("#audHost"); if (!host) return;
    let d = null, err = "";
    if (PREVIEW) {
      d = { totais: { pv: 1840, sess: 912, quant_try: 301, quant: 274, share: 31, cta: 88, signup: 42, plan_click: 9, tool: 120, mobile: 640 },
        dias: Array.from({ length: 14 }, (_, k) => ({ d: new Date(Date.now() - (13 - k) * 864e5).toISOString().slice(0, 10), pv: 80 + k * 9, sess: 40 + k * 5, quant: 10 + k * 2, signup: k % 4 })),
        origens: [{ src: "instagram", sess: 410, quant: 150, signup: 20 }, { src: "direto", sess: 260, quant: 60, signup: 12 }, { src: "amigo", sess: 120, quant: 48, signup: 8 }, { src: "google", sess: 122, quant: 16, signup: 2 }],
        paginas: [{ path: "/", pv: 1100, sess: 800 }, { path: "/ferramentas.html", pv: 240, sess: 200 }, { path: "/plans.html", pv: 130, sess: 110 }],
        contas: { total: 57, novas: 42, pagas: 2, teste: 9 }, carteiras: 23 };
    } else if (sb) {
      const r = await sb.rpc("site_stats", { p_days: AUD_DAYS });
      if (r.error) err = r.error.message || "erro"; else d = r.data;
    }
    if (!d) { host.innerHTML = `<section class="section mon"><div class="mon-panel"><h2>Audiência</h2><div class="mon-pd">Sem dados (${esc(err || "rode supabase/analytics_migration.sql")}).</div></div></section>`; return; }
    const T = d.totais || {}, C = d.contas || {}, n = v => fmtNum(v || 0);
    const pc = (a, b) => b > 0 ? nf(a / b * 100, 1) + "%" : "—";
    const funil = [["Sessões", T.sess, null], ["Quantificaram", T.quant, T.sess], ["Clicaram em criar conta", T.cta, T.quant], ["Criaram conta", T.signup, T.cta], ["Clicaram em um plano", T.plan_click, T.sess]];
    const mx = Math.max(1, T.sess || 0);
    const tb = (heads, rows) => `<table class="mon-table"><thead><tr>${heads.map((h, i) => `<th class="${i ? "num" : ""}">${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td class="${i ? "num" : ""}">${c}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${heads.length}">—</td></tr>`}</tbody></table>`;
    host.innerHTML = `<section class="section mon">
      <div class="aud-head"><h2>Audiência do site</h2><div class="seg" id="audDays">${[7, 30, 90].map(k => `<button data-d="${k}" class="${k === AUD_DAYS ? "on" : ""}">${k} dias</button>`).join("")}</div></div>
      <div class="mon-tiles">
        ${[["SESSÕES", n(T.sess), n(T.pv) + " páginas vistas · " + pc(T.mobile, T.sess) + " no celular"], ["QUANTIFICARAM", n(T.quant), pc(T.quant, T.sess) + " das sessões"],
           ["CONTAS NOVAS", n(C.novas), n(C.total) + " contas no total · " + n(d.carteiras) + " com carteira salva"], ["ASSINANTES", n(C.pagas), n(C.teste) + " em teste das estratégias"],
           ["COMPARTILHARAM", n(T.share), pc(T.share, T.quant) + " de quem quantificou"], ["USARAM FERRAMENTAS", n(T.tool), pc(T.tool, T.sess) + " das sessões"]]
          .map(x => `<div class="mon-tile"><div class="k">${x[0]}</div><div class="v">${x[1]}</div><div class="dd">${x[2]}</div></div>`).join("")}
      </div>
      <div class="mon-panel"><h2>Funil</h2><div class="mon-pd">Sessões únicas em cada etapa; a % é a passagem da etapa anterior.</div>
        ${funil.map(f => `<div class="aud-bar"><span>${f[0]}</span><i><b style="width:${Math.max(1, (f[1] || 0) / mx * 100)}%"></b></i><em>${n(f[1])}${f[2] != null ? " · " + pc(f[1], f[2]) : ""}</em></div>`).join("")}</div>
      <div class="mon-panel"><h2>Por dia</h2><div id="audChart" style="height:260px;width:100%"></div></div>
      <div class="aud-2col">
        <div class="mon-panel"><h2>De onde vêm</h2>${tb(["Origem", "Sessões", "Quantificaram", "Contas"], (d.origens || []).map(o => [esc(o.src), n(o.sess), n(o.quant) + " (" + pc(o.quant, o.sess) + ")", n(o.signup)]))}</div>
        <div class="mon-panel"><h2>Páginas mais vistas</h2>${tb(["Página", "Visitas", "Sessões"], (d.paginas || []).map(o => [esc(o.path), n(o.pv), n(o.sess)]))}</div>
      </div>
      <p class="mon-foot">Analytics próprio, sem cookies: sem IP nem identificação da pessoa. "Sessão" = uma aba aberta. Visitantes com "Do Not Track" não são contados. Para medir uma campanha, use links com <b>?utm_source=nome</b> (ex.: seven7invest.com/?utm_source=reels_nota).</p>
    </section>`;
    $$("#audDays button").forEach(b => b.onclick = () => { AUD_DAYS = +b.dataset.d; renderAudience(); });
    if (window.Plotly && d.dias && d.dias.length) {
      const cs = getComputedStyle(document.documentElement), ink = cs.getPropertyValue("--ink-2").trim() || "#9aa";
      const x = d.dias.map(r => r.d);
      window.Plotly.newPlot("audChart", [
        { x, y: d.dias.map(r => r.sess), type: "bar", name: "Sessões", marker: { color: "#38bdf8" } },
        { x, y: d.dias.map(r => r.quant), type: "bar", name: "Quantificaram", marker: { color: "#a78bfa" } },
        { x, y: d.dias.map(r => r.signup), type: "scatter", mode: "lines+markers", name: "Contas", yaxis: "y2", line: { color: "#34d399" } },
      ], { barmode: "group", margin: { l: 40, r: 40, t: 10, b: 36 }, paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)", font: { color: ink, size: 11 },
        legend: { orientation: "h", y: 1.15 }, yaxis: { gridcolor: "rgba(128,128,128,.15)" }, yaxis2: { overlaying: "y", side: "right", showgrid: false, rangemode: "tozero" } },
        { displayModeBar: false, responsive: true });
    }
  }
  async function renderMonitor() {
    const gate = $("#monitorGate"), host = $("#monitorHost"); if (!gate) return;
    if (/[?&]preview=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      PREVIEW = true; USER = USER || { id: "preview" };
      PROFILE = PROFILE || { status: "active", plan: "elite", is_admin: true };
    }
    const isAdmin = (PROFILE && PROFILE.is_admin) || PREVIEW;
    const lock = (msg, btn, href) =>
      `<section class="section"><div class="div-siglock" style="max-width:640px;margin:0 auto"><p>${msg}</p>${btn ? `<a class="btn btn-primary" href="${href}">${btn}</a>` : ""}</div></section>`;
    if (!USER) { gate.innerHTML = lock(t("mon.login"), t("mem.login"), "login.html"); if (host) host.hidden = true; return; }
    if (!isAdmin) { gate.innerHTML = lock(t("mon.restricted"), "", ""); if (host) host.hidden = true; return; }
    gate.innerHTML = ""; if (host) host.hidden = false;
    renderAudience();
    host.innerHTML = `<section class="section mon"><p class="muted-note">${t("sig.loading")}</p></section>`;
    let d;
    // dados do monitor: RLS só entrega ao admin (is_admin no banco, não no navegador)
    d = await fetchMemberPayload("monitor");
    if (!d) { host.innerHTML = `<section class="section mon"><p class="muted-note">${t("mon.nodata")}</p></section>`; return; }
    const sub = $("#monSub"); if (sub) sub.textContent = d.sub || "";
    const tiles = (d.tiles || []).map(x =>
      `<div class="mon-tile"><div class="k">${x[0]}</div><div class="v ${x[3] || ""}">${x[1]}</div><div class="dd">${x[2]}</div></div>`).join("");
    const panels = (d.figs || []).map(f =>
      `<div class="mon-panel"><h2>${f.title}</h2><div class="mon-pd">${f.desc}</div><div id="mon_${f.id}" style="height:${f.height}px;width:100%"></div></div>`).join("");

    // --- VOLATILIDADE & CONTINUAÇÃO por ação (admin-only) ---
    let volBlock = "";
    const v = d.vol;
    if (v && v.rows && v.rows.length) {
      const s = v.summary || {}, u = x => x == null ? "—" : x;
      const vt = [
        ["VIX · IMPLÍCITA 30d (MERCADO)", u(s.vix) + (s.vix != null ? "" : ""), "VIX9D (~7d): " + u(s.vix9d), "o"],
        ["IV30 MEDIANA (BS, POR AÇÃO)", u(s.med_iv30) + "%", "realizada 30d: " + u(s.med_rv30) + "%", "b"],
        ["IV7 MEDIANA (BS)", u(s.med_iv7) + "%", "realizada 7d: " + u(s.med_rv7) + "%", "b"],
        ["σ† MEDIANA — VOL P/ CONTINUAR", u(s.med_vneed) + "%", "holding ~" + u(s.h_hold) + " pregões · θ=" + u(s.theta), "o"],
        ["CONTINUAÇÃO FAVORECIDA", u(s.cont_favored) + "/" + u(s.n), u(s.cont_pct) + "% do universo têm combustível", "g"],
      ];
      const vtiles = vt.map(x => `<div class="mon-tile"><div class="k">${x[0]}</div><div class="v ${x[3] || ""}">${x[1]}</div><div class="dd">${x[2]}</div></div>`).join("");
      const fuel = r => (r.iv30 != null && r.vneed) ? r.iv30 / r.vneed : ((r.rv30 != null && r.vneed) ? r.rv30 / r.vneed : -1);
      const rows = v.rows.slice().sort((a, b) => fuel(b) - fuel(a));
      const cnum = (x, suf) => x == null ? "—" : x + (suf || "");
      const trs = rows.map(r => {
        const fr = fuel(r);
        return `<tr>
          <td class="vt-tk"><b>${r.ticker}</b> <span class="vt-st ${r.state === "ACTIVE" ? "on" : ""}">${r.state}</span></td>
          <td class="num">${cnum(r.rv7, "%")}</td><td class="num">${cnum(r.rv30, "%")}</td>
          <td class="num b">${cnum(r.iv7, "%")}</td><td class="num b">${cnum(r.iv30, "%")}</td>
          <td class="num o">${cnum(r.garch, "%")}</td>
          <td class="num">${cnum(r.tp_dist_pct, "%")}</td>
          <td class="num">${cnum(r.vneed, "%")}</td>
          <td class="num">${cnum(r.pcont, "%")}</td>
          <td class="num ${fr >= 1 ? "g" : ""}">${fr > 0 ? fr.toFixed(2) : "—"}</td>
          <td class="ctr">${r.cont ? "<span class='g'>✓</span>" : "<span class='muted'>—</span>"}</td></tr>`;
      }).join("");
      volBlock = `<div class="mon-banner"><h3>VOLATILIDADE & CONTINUAÇÃO — POR AÇÃO</h3>
        <p>Vol <b>implícita</b> (Black-Scholes, ATM 7d/30d), <b>realizada</b> (7d/30d) e <b>GARCH(1,1)</b> por ação.
        A <b>continuação</b> (o breakout tocar o próximo nível) fica mais provável que não quando há vol suficiente:
        <b>σ†</b> é a vol necessária para <b>P(continuação)≥50%</b> em ~${u(s.h_hold)} pregões, já com o
        <b>drift de momentum MEDIDO das ações</b> (θ=${u(s.theta)}, de 3442 trades). <b>Combustível = IV30/σ†</b>
        (≥1 = favorecida). Hoje: <b class="g">${u(s.cont_favored)}/${u(s.n)}</b> ações com continuação favorecida.</p></div>
        <div class="mon-tiles">${vtiles}</div>
        <div class="mon-panel"><h2>Tabela — vol implícita · realizada · GARCH · vol necessária σ† (ordenada por combustível)</h2>
          <div class="mon-pd">IV = implícita (BS). RV = realizada. σ† = vol p/ P(cont.)≥50% (com o drift medido θ=${u(s.theta)}). P(cont.) = prob. de tocar o alvo em ~${u(s.h_hold)}d. Combustível = IV30/σ†.</div>
          <div class="voltable-wrap"><table class="voltable"><thead><tr>
            <th>Ativo</th><th class="num">RV7</th><th class="num">RV30</th><th class="num">IV7</th><th class="num">IV30</th>
            <th class="num">GARCH</th><th class="num">Alvo</th><th class="num">σ† precisa</th><th class="num">P(cont.)</th><th class="num">Combustível</th><th>Cont.</th>
          </tr></thead><tbody>${trs}</tbody></table></div></div>`;
    }

    host.innerHTML = `<section class="section mon">
      <div class="mon-tiles">${tiles}</div>
      <div class="mon-banner"><h3>${t("mon.bannerH")}</h3><p>${d.banner}</p></div>
      ${panels}
      ${volBlock}
      <p class="mon-foot">${interp(t("mon.foot"), { updated: d.updated || "" })}</p></section>`;
    if (window.Plotly) (d.figs || []).forEach(f => {
      try { Plotly.newPlot("mon_" + f.id, f.data, f.layout, { displayModeBar: false, responsive: true }); } catch (e) {}
    });
  }
  /* ---- members area ---- */
  function renderMembers() {
    const gate = $("#memberGate"); if (!gate) return;
    if (/[?&]preview=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      PREVIEW = true;
      USER = USER || { id: "preview" }; PROFILE = PROFILE || { status: "active", plan: "elite" };
    }
    const content = $("#memberContent");
    const teaser = (msgKey, btnKey, href) =>
      `<section class="section"><div class="div-siglock" style="max-width:640px;margin:0 auto"><p>${t(msgKey)}</p><a class="btn btn-primary" href="${href}">${t(btnKey)}</a></div></section>`;
    if (!USER) { gate.innerHTML = teaser("mem.gateLogin", "mem.login", "login.html"); if (content) content.hidden = true; return; }
    if (verifVencida()) { gate.innerHTML = verifGateHtml(); wireVerifGate(); if (content) content.hidden = true; return; }
    gate.innerHTML = ""; if (content) content.hidden = false;
    // plataforma GRÁTIS p/ qualquer conta: portfólio + quant + terminal. Estratégias (Markov 3, Dividendos, vídeos) = pagas
    const member = isMember();
    $$('.view[data-view="markov3"], .view[data-view="dividends"], .view[data-view="videos"]').forEach(v => {
      [...v.children].forEach(c => { if (!c.classList.contains("strat-lock")) c.hidden = !member; });
      let lk = v.querySelector(":scope > .strat-lock");
      if (!member && !lk) { lk = elh("div", "strat-lock"); v.prepend(lk); }
      if (lk) { lk.hidden = member; if (!member) lk.innerHTML = teaser(pixExpired() ? "pix.ended" : trialExpired() ? "trial.ended" : "mem.stratLock", "mem.plans", "plans.html"); }
    });
    const tc = $("#termCta");
    if (tc) tc.innerHTML = `<a class="term-cta" href="terminal.html"><span class="term-cta-ic">${ic("gauge")}</span>
      <span class="term-cta-txt"><b>${t("desk.termT")}</b><small>${t("desk.termD")}</small></span>
      <span class="btn btn-primary">${t("desk.termOpen")}</span></a>`;
    initDeskViews();
    renderPushCard();
    if (!member) { renderPortfolio(); return; }
    if (DATA) guard("#po3Tabs", () => initSection(["US", "BR"], "#po3Tabs", renderPO3Panel));
    renderDividends(); renderVideos(); renderPortfolio(); renderKmlmCard(); renderCoveredCallMembers();
  }
  // ---- Terminal (terminal.html): portão de membros + entrega uma API mínima ao terminal.js ----
  function renderTerminal() {
    const root = $("#termRoot"), gate = $("#termGate"); if (!root || !gate) return;
    if (/[?&]preview=1/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      PREVIEW = true;
      USER = USER || { id: "preview" }; PROFILE = PROFILE || { status: "active", plan: "elite" };
    }
    const teaser = (msgKey, btnKey, href) =>
      `<section class="section"><div class="div-siglock" style="max-width:640px;margin:0 auto"><p>${t(msgKey)}</p><a class="btn btn-primary" href="${href}">${t(btnKey)}</a></div></section>`;
    if (!USER) { gate.innerHTML = teaser("term.gateLogin", "nav.free", "register.html"); root.hidden = true; return; }
    if (verifVencida()) { gate.innerHTML = verifGateHtml(); wireVerifGate(); root.hidden = true; return; }
    gate.innerHTML = ""; root.hidden = false;
    // terminal.js pode ainda não ter carregado: deixa a API pendente e ele dá o boot quando chegar
    const api = { sb, user: USER, plan: (PROFILE && PROFILE.plan) || "", member: isMember(), lang: LANG, preview: PREVIEW, payload: fetchMemberPayload, carteira: pfCarteira };
    if (window.S7Terminal) window.S7Terminal.boot(api); else window.__S7_TERM_API = api;
  }
  const CARD_HG = {};
  async function renderKmlmCard() {
    const host = $("#kmlmHost"); if (!host) return;
    if (!sb || !USER || !hasHedge()) { host.innerHTML = ""; return; }
    let rows = [], positions = [], A = null;
    if (USER.id === "preview") {                       // prévia local: sinais de exemplo + a carteira de demonstração
      rows = [{ ticker: "__HEDGE__", state: "STRESS", pct_in_range: 30, price: 29.65 }, { ticker: "__HEDGE_BR__", state: "STRESS", pct_in_range: 30, price: 11.55 }];
      try { A = await (await fetch("data/pf_analytics_preview.json")).json(); } catch (e) { A = null; }
    } else try {
      const [hg, po, st] = await Promise.all([
        sb.from("signals").select("*").in("ticker", ["__HEDGE__", "__HEDGE_BR__"]),
        sb.from("portfolio_positions").select("ticker,alloc_pct"),
        sb.from("portfolio_stats").select("data").eq("user_id", USER.id).maybeSingle(),
      ]);
      rows = hg.data || []; positions = po.data || []; A = st.data && st.data.data && st.data.data.analytics;
    } catch (e) { rows = []; }
    if (!JUROS) { try { JUROS = await (await fetch(`data/juros.json?t=${Math.floor(Date.now() / 3600000)}`)).json(); } catch (e) { JUROS = null; } }
    const fx = JUROS && JUROS.usdbrl && JUROS.usdbrl.valor;          // R$ por US$ (Banco Central)
    const tot = A && !A.vazio ? Number(A.valor_total) || 0 : 0, base = (A && A.base) || "USD";
    const emBRL = v => (base === "BRL" ? v : fx ? v * fx : null), emUSD = v => (base === "USD" ? v : fx ? v / fx : null);
    const R = v => v == null ? "—" : "R$ " + Math.round(v).toLocaleString(locale()), U = v => v == null ? "—" : "US$ " + Math.round(v).toLocaleString(locale());
    const itens = ["US", "BR"].map(m => ({ m, c: HEDGE_CFG[m], hedge: rows.find(r => r.ticker === HEDGE_CFG[m].sig) })).filter(x => x.hedge);
    if (!itens.length) { host.innerHTML = ""; return; }
    host.innerHTML = itens.map(({ m, c, hedge }) => {
      const stress = hedge.state === "STRESS";
      const rec = Number(hedge.pct_in_range) || 0;
      // quanto o usuário já tem desse ativo (pela análise da carteira, em moeda base)
      const ativo = A && (A.assets || []).find(a => a.id === chaveHedge(m));
      // a proteção vale sobre a PARTE da carteira daquele mercado: ações/ETFs de lá + a própria proteção
      const doMercado = A && !A.vazio ? (A.assets || []).filter(a => a.id !== chaveHedge(m) && mercadoDoAtivo(a) === m) : [];
      const tem = ativo ? Number(ativo.valor) || 0 : 0, parte = doMercado.reduce((t, a) => t + Number(a.valor), 0) + tem;
      const alvo = parte * rec / 100, falta = alvo - tem;
      const curPct = parte > 0 ? tem / parte * 100 : 0, under = parte > 0 && curPct < rec - 0.5;
      const px = Number(hedge.price) || 0;                                     // KMLM em US$, DOLA11 em R$
      const naMoeda = v => (m === "US" ? emUSD(v) : emBRL(v));
      const cotas = px > 0 && naMoeda(Math.abs(falta)) != null ? Math.floor(naMoeda(Math.abs(falta)) / px) : null;
      const prim = v => (m === "US" ? `${U(emUSD(v))} <small>(${R(emBRL(v))})</small>` : `${R(emBRL(v))} <small>(${U(emUSD(v))})</small>`);
      const valores = parte > 0 ? `<div class="kmlm-money">
          <div><span>${t("hg.alvoHoje")}</span><b>${prim(alvo)}</b><small>${interp(t("hg.daParte"), { pct: nf(rec, 0), mkt: t("hg.parte" + m), v: base === "BRL" ? R(parte) : U(parte) })}</small></div>
          <div><span>${t("hg.voceTem")}</span><b>${prim(tem)}</b><small>${nf(curPct, 1)}%</small></div>
          <div class="${Math.abs(falta) < 1 ? "" : falta > 0 ? "pos" : "neg"}"><span>${falta >= 0 ? t("hg.falta") : t("hg.sobra")}</span><b>${prim(Math.abs(falta))}</b>${cotas ? `<small>≈ ${cotas.toLocaleString(locale())} ${t("hg.cotas")} ${c.tk} ${t("hg.a")} ${m === "US" ? "US$" : "R$"} ${nf(px, 2)}</small>` : ""}</div>
        </div>` : `<p class="kmlm-desc">${tot > 0 ? interp(t("hg.semMercado"), { mkt: t("hg.parte" + m), tk: c.tk }) : t("hg.semCarteira")}</p>`;
      return `<div class="kmlm-card ${stress ? "stress" : ""}" data-mkt="${m}">
      <div class="kmlm-top">
        <div class="kmlm-id"><span class="kmlm-badge">🛡 ${c.tk}</span><span class="kmlm-sub">${t(m === "BR" ? "dola.sub" : "kmlm.sub")}</span></div>
        <span class="dsig-badge ${stress ? "watch" : "buy"}">${stress ? t("mem.hedgeStress") : t("mem.hedgeNormal")}</span>
      </div>
      ${valores}
      ${parte > 0 ? "" : "<!--sem mercado-->"}<div class="${under ? "kmlm-alert" : "kmlm-ok"}" ${parte > 0 ? "" : "hidden"}>${under ? interp(t("kmlm.under"), { tk: c.tk, rec: nf(rec, 0) }) : t("kmlm.onTarget")}</div>
      <div class="kmlm-desc">${t(m === "BR" ? "dola.desc" : "kmlm.desc")}</div>
      ${parte > 0 && px > 0 && Math.abs(curPct - rec) >= 0.5 ? (() => {
        const grupo = doMercado.map(a => a.id);
        const novo = rec < 100 ? Math.max(0, (rec / 100 * parte - tem) / (1 - rec / 100)) : 0;
        CARD_HG[m] = { A, grupo, alvoCap: alvo, alvoNovo: tem + novo };
        return `<div class="hg-opcoes">
          <div class="hg-op"><b>${t("hg.opCapT")}</b><small>${interp(t(falta > 0 ? "hg.opCapS2" : "hg.opCapRed2"), { tk: c.tk, v: prim(Math.abs(falta)), pct: nf(rec, 0), mkt: t("hg.parte" + m) })}</small>
            <button class="btn btn-primary" id="kmlmCap${m}">${interp(t("hg.btnCap"), { tk: c.tk, pct: nf(rec, 0) })}</button></div>
          ${falta > 0 && novo > 0 ? `<div class="hg-op"><b>${t("hg.opNovoT")}</b><small>${interp(t("hg.opNovoS2"), { tk: c.tk, v: prim(novo), pct: nf(rec, 0), mkt: t("hg.parte" + m) })}</small>
            <button class="btn btn-ghost" id="kmlmNovo${m}">${interp(t("hg.btnNovo"), { v: m === "US" ? U(emUSD(novo)) : R(emBRL(novo)) })}</button></div>` : ""}
        </div><span role="status" aria-live="polite" class="add-msg" id="kmlmMsg${m}"></span>`;
      })() : ""}
    </div>`;
    }).join("");
    itens.forEach(({ m }) => {
      const cfg = CARD_HG[m]; if (!cfg) return;
      const msg = $("#kmlmMsg" + m), bc = $("#kmlmCap" + m), bn = $("#kmlmNovo" + m);
      if (bc) bc.onclick = () => aplicaHedge(cfg.A, m, "capital", cfg.alvoCap, cfg.grupo, msg, bc);
      if (bn) bn.onclick = () => aplicaHedge(cfg.A, m, "novo", cfg.alvoNovo, cfg.grupo, msg, bn);
    });
  }
  function renderCoveredCallMembers() {
    const sec = $("#ccMembersSection"), host = $("#ccMembersHost"); if (!host) return;
    if (!isElite()) { if (sec) sec.hidden = true; return; }
    if (sec) sec.hidden = false;
    host.innerHTML = `<div class="cc-mem-grid">
      <div class="cc-mem-explain">
        <p>${t("mcc.explain")}</p>
        <ol class="cc-steps">${["1", "2", "3"].map(x => `<li>${t("mcc.how" + x)}</li>`).join("")}</ol>
        <p class="cc-prem">${t("mcc.premium")}</p>
      </div>
      <div class="chart-card cc-mem-table">
        <p>${t("mcc.real")}</p>
        <p class="cc-mem-note">${t("mcc.when")}</p>
      </div>
    </div>`;
  }
  let PO3_CUR = null, PO3_FILTER = "ALL", PO3_SEARCH = "", PO3_SORT = { c: "out", d: -1 }, PO3_MONTH = null;
  let PO3_TK = null, PO3_TKSORT = { c: "totR", d: -1 }, PO3_TKSEARCH = "", PO3_HEATMODE = "totR";
  const rColor = r => (r == null ? "" : r > 0 ? "pos" : "neg");
  function renderPO3Panel(k) {
    const host = $("#po3Panel"); if (!host) return;
    const b = DATA && DATA.books && DATA.books[k]; if (!b) return;
    if (!TRADES) {
      fetchMemberPayload("trades").then(d => {
        if (d === undefined) return;          // sem sessão: não renderiza (evita loop)
        TRADES = d || {}; renderPO3Panel(k);
      });
      return;
    }
    if (PO3_CUR !== k) { PO3_MONTH = null; PO3_FILTER = "ALL"; PO3_SEARCH = ""; PO3_SORT = { c: "out", d: -1 }; PO3_TK = null; PO3_TKSEARCH = ""; PO3_TKSORT = { c: "totR", d: -1 }; }
    PO3_CUR = k;
    const h = b.headline, tr = b.track_record || {};
    const trades = TRADES[k] || [];
    const kpi = (v, l, c) => `<div class="kpi"><div class="kpi-v ${c || ""}">${v}</div><div class="kpi-l">${l}</div></div>`;
    const tkAgg = po3TickerAgg(k);
    const nTk = tkAgg.length;
    const spanFrom = trades.length ? trades.reduce((m, z) => z.in < m ? z.in : m, trades[0].in) : "";
    const spanTo = trades.length ? trades.reduce((m, z) => z.out > m ? z.out : m, trades[0].out) : "";
    const mktName = k === "US" ? "S&P 100" : "IBrX / Ibovespa";
    host.innerHTML = `
      <div class="term-bar">
        <div class="term-seg"><span class="term-dot live"></span><span class="term-mkt">${k}</span><span class="term-mktsub">${mktName}</span></div>
        <div class="term-seg"><span class="term-k">${t("term.strat")}</span><span class="term-v">Markov 3</span></div>
        <div class="term-seg"><span class="term-k">${t("term.universe")}</span><span class="term-v">${nTk} ${t("term.tickers")}</span></div>
        <div class="term-seg"><span class="term-k">${t("term.trades")}</span><span class="term-v">${trades.length}</span></div>
        <div class="term-seg"><span class="term-k">${t("term.window")}</span><span class="term-v">${(spanFrom || "").slice(0, 7)} → ${(spanTo || "").slice(0, 7)}</span></div>
        <div class="term-seg term-clock"><span class="term-dot live"></span><span class="term-v term-clock-v">${nowClock()}</span></div>
      </div>
      <div class="desk-kpis">
        ${kpi(fmtPct(h.cagr), "CAGR", h.cagr >= 0 ? "pos" : "neg")}
        ${kpi(h.sharpe, "Sharpe")}
        ${kpi(nf(tr.win_rate) + "%", t("stat.win"), "")}
        ${kpi(tr.profit_factor ?? "—", t("stat.pf"))}
        ${kpi("-" + nf(Math.abs(h.max_dd)) + "%", t("m.maxDD"), "neg")}
        ${kpi(fmtPct(h.total_return), t("m.totalRet"), h.total_return >= 0 ? "pos" : "neg")}
      </div>
      <div class="chart-card"><div class="chart-head"><div class="chart-title">${t("mem.equity")}</div>
        <div class="chart-sub">CAGR ${fmtPct(h.cagr)} · Sharpe ${h.sharpe} · ${t("m.maxDD")} -${nf(Math.abs(h.max_dd))}%</div></div>
        <div class="chart-body" id="po3Equity"></div></div>
      <div class="desk-2col">
        <div class="chart-card"><div class="chart-head"><div class="chart-title">${t("mem.heat")}</div><div class="chart-sub">${t("mem.heatHint")}</div></div>
          <div class="chart-body heatmap-body" id="po3Heat"></div></div>
        <div class="chart-card"><div class="chart-head"><div class="chart-title">${t("mem.dd")}</div></div>
          <div class="chart-body" id="po3Dd"></div></div>
      </div>
      <div id="po3Drill"></div>
      <div class="chart-card term-card">
        <div class="chart-head term-head">
          <div><div class="chart-title">${t("term.mapTitle")}</div><div class="chart-sub">${t("term.mapHint")}</div></div>
          <div class="seg term-mode" id="po3HeatMode">
            <button data-m="totR" class="${PO3_HEATMODE === "totR" ? "on" : ""}">${t("term.byR")}</button>
            <button data-m="win" class="${PO3_HEATMODE === "win" ? "on" : ""}">${t("term.byWin")}</button>
          </div>
        </div>
        <div class="term-treemap" id="po3TkHeat"></div>
      </div>
      <div class="chart-card term-card">
        <div class="chart-head term-head">
          <div class="chart-title">${t("term.screener")} <span class="blotter-count" id="po3ScrCount"></span></div>
          <input id="po3TkSearch" class="blotter-search" placeholder="${t("mem.searchTk")}" value="${PO3_TKSEARCH}">
        </div>
        <div class="table-wrap term-scroll"><table class="sig-table term-screener" id="po3Screener"></table></div>
      </div>
      <div id="po3TkDrill"></div>
      <div class="desk-2col">
        <div class="chart-card"><div class="chart-head"><div class="chart-title">🟢 ${t("mem.leadersWin")}</div></div><div id="po3LeadWin" class="lead-list"></div></div>
        <div class="chart-card"><div class="chart-head"><div class="chart-title">🔴 ${t("mem.leadersLose")}</div></div><div id="po3LeadLose" class="lead-list"></div></div>
      </div>
      <div class="chart-card blotter-card">
        <div class="blotter-head">
          <div class="chart-title">${t("mem.blotter")} <span class="blotter-count" id="po3Count"></span></div>
          <div class="blotter-controls">
            <div class="seg" id="po3Seg">
              <button data-f="ALL" class="${PO3_FILTER === "ALL" ? "on" : ""}">${t("mem.all")}</button>
              <button data-f="TP" class="${PO3_FILTER === "TP" ? "on" : ""}">${t("mem.wins")}</button>
              <button data-f="SL" class="${PO3_FILTER === "SL" ? "on" : ""}">${t("mem.losses")}</button>
            </div>
            <input id="po3Search" class="blotter-search" placeholder="${t("mem.searchTk")}" value="${PO3_SEARCH}">
          </div>
        </div>
        <div class="table-wrap blotter-scroll"><table class="sig-table blotter-table" id="po3Blotter"></table></div>
      </div>`;
    const eq = $("#po3Equity");
    if (eq && b.equity_curve) {
      const hasB = b.equity_curve.some(p => p.b != null);
      lineChart(eq, b.equity_curve, { keys: hasB ? ["e", "b"] : ["e"], colors: ["var(--series)", "var(--bench)"], labels: ["Seven7", t("m.bench")], dash: [false, true], asPctGrowth: true });
    }
    const dd = $("#po3Dd");
    if (dd) {
      let dc = b.drawdown_curve;
      if (!dc && b.equity_curve) { let pk = -Infinity; dc = b.equity_curve.map(p => { pk = Math.max(pk, p.e); return { d: p.d, e: p.e / pk - 1 }; }); }
      if (dc) areaChart(dd, dc, { color: "var(--neg)" });
    }
    const heatHost = $("#po3Heat");
    const drawHeat = () => memberHeatmap(heatHost, b.monthly_returns, PO3_MONTH, ym => {
      PO3_MONTH = (PO3_MONTH === ym ? null : ym); drawHeat(); renderMonthDrill(k);
    });
    drawHeat();
    renderMonthDrill(k);
    renderLeaders(trades);
    $("#po3Seg").querySelectorAll("button").forEach(bt => bt.onclick = () => {
      PO3_FILTER = bt.dataset.f;
      $("#po3Seg").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === bt));
      paintBlotter(k);
    });
    const srch = $("#po3Search");
    if (srch) srch.oninput = () => { PO3_SEARCH = srch.value; paintBlotter(k); };
    paintBlotter(k);
    drawTickerHeat(k, tkAgg);
    paintScreener(k, tkAgg);
    loadBetas(() => { if (PO3_CUR === k) paintScreener(k, po3TickerAgg(k)); });
    renderTickerDrill(k);
    const hm = $("#po3HeatMode");
    if (hm) hm.querySelectorAll("button").forEach(bt => bt.onclick = () => {
      PO3_HEATMODE = bt.dataset.m;
      hm.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === bt));
      drawTickerHeat(k, po3TickerAgg(k));
    });
    const ts = $("#po3TkSearch");
    if (ts) ts.oninput = () => { PO3_TKSEARCH = ts.value; paintScreener(k, po3TickerAgg(k)); };
    ensureClocks();
  }
  let CLOCK_TIMER = null;
  function nowClock() {
    const d = new Date();
    const p = n => String(n).padStart(2, "0");
    return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  }
  function ensureClocks() {
    const tick = () => {
      const els = document.querySelectorAll(".term-clock-v");
      if (!els.length) { if (CLOCK_TIMER) { clearInterval(CLOCK_TIMER); CLOCK_TIMER = null; } return; }
      const s = nowClock(); els.forEach(e => e.textContent = s);
    };
    tick();
    if (!CLOCK_TIMER) CLOCK_TIMER = setInterval(tick, 1000);
  }
  function po3TickerAgg(k) {
    const trades = (TRADES && TRADES[k]) || [];
    const agg = {};
    trades.forEach(z => {
      const a = agg[z.tk] || (agg[z.tk] = { tk: z.tk, mkt: z.mkt, n: 0, wins: 0, totR: 0, best: -Infinity, worst: Infinity, lastOut: "", lastRes: "" });
      a.n++; if (z.r > 0) a.wins++; a.totR += z.r;
      a.best = Math.max(a.best, z.r); a.worst = Math.min(a.worst, z.r);
      if (z.out > a.lastOut) { a.lastOut = z.out; a.lastRes = z.res; }
    });
    return Object.values(agg).map(a => ({
      ...a, win: a.n ? a.wins / a.n * 100 : 0, avgR: a.n ? a.totR / a.n : 0,
      open: a.lastRes === "OPEN" || a.lastRes === "ACTIVE",
      beta: betaOf(a.mkt, a.tk),
    }));
  }
  function drawTickerHeat(k, agg) {
    const host = $("#po3TkHeat"); if (!host) return;
    const mode = PO3_HEATMODE;
    const arr = agg.slice().sort((a, b) => Math.abs(b.totR) - Math.abs(a.totR));
    if (!arr.length) { host.innerHTML = `<p class="muted-note">—</p>`; return; }
    const maxAbs = Math.max(1, ...arr.map(a => Math.abs(a.totR)));
    host.innerHTML = arr.map(a => {
      const v = mode === "win" ? a.win : a.totR;
      const pos = mode === "win" ? v >= 50 : v >= 0;
      const mag = mode === "win"
        ? Math.min(1, Math.abs(v - 50) / 50) * 74 + 10
        : Math.min(1, Math.abs(a.totR) / maxAbs) * 74 + 10;
      const base = pos ? "var(--heat-pos)" : "var(--heat-neg)";
      const flex = (2 + Math.abs(a.totR) / maxAbs * 6).toFixed(2);
      const label = mode === "win" ? nf(a.win, 0) + "%" : (a.totR > 0 ? "+" : "") + nf(a.totR, 1) + "R";
      return `<div class="tm-tile ${PO3_TK === a.tk ? "sel" : ""}" data-tk="${a.tk}" style="flex:${flex} 1 62px;background:color-mix(in srgb, ${base} ${mag.toFixed(0)}%, var(--heat-mid))" title="${a.tk} · ${a.n} ${t("stat.trades")} · ${nf(a.win, 0)}% · ${(a.totR > 0 ? "+" : "") + nf(a.totR, 1)}R">
        <span class="tm-tk">${a.tk}${a.open ? ' <span class="tm-live">●</span>' : ""}</span><span class="tm-v">${label}</span></div>`;
    }).join("");
    host.querySelectorAll(".tm-tile").forEach(el => el.onclick = () => {
      PO3_TK = (PO3_TK === el.dataset.tk ? null : el.dataset.tk);
      drawTickerHeat(k, agg); paintScreener(k, agg); renderTickerDrill(k);
    });
  }
  function cardify(table) {   // no celular: tabela vira cartões (usa o thead como rótulo de cada célula)
    if (!table) return;
    const heads = [...table.querySelectorAll("thead th")].map(th => th.textContent.replace(/[↑↓]/g, "").trim());
    table.classList.add("cardable");
    table.querySelectorAll("tbody tr").forEach(tr => {
      const tds = [...tr.children];
      if (tds.length === 1 && tds[0].hasAttribute("colspan")) return;
      tds.forEach((td, i) => { if (heads[i] != null) td.setAttribute("data-label", heads[i]); });
    });
  }
  function paintScreener(k, agg) {
    const host = $("#po3Screener"); if (!host) return;
    let rows = agg.slice();
    const q = PO3_TKSEARCH.trim().toUpperCase();
    if (q) rows = rows.filter(a => a.tk.toUpperCase().includes(q));
    const c = PO3_TKSORT.c, dir = PO3_TKSORT.d;
    rows.sort((a, b) => { const x = a[c], y = b[c]; return (x < y ? -1 : x > y ? 1 : 0) * dir; });
    const cnt = $("#po3ScrCount"); if (cnt) cnt.textContent = interp(t("mem.showing"), { n: rows.length, total: agg.length });
    const th = (c2, lbl, num) => `<th class="${num ? "num" : ""} th-sort ${PO3_TKSORT.c === c2 ? "on" : ""}" data-c="${c2}">${lbl}${PO3_TKSORT.c === c2 ? (PO3_TKSORT.d < 0 ? " ↓" : " ↑") : ""}</th>`;
    const head = `<thead><tr>${th("tk", t("sig.ticker"))}${th("n", t("stat.trades"), 1)}${th("win", t("stat.win"), 1)}${th("totR", t("term.totR"), 1)}${th("avgR", t("term.avgR"), 1)}${th("best", t("term.best"), 1)}${th("worst", t("term.worst"), 1)}${th("beta", t("term.beta"), 1)}${th("lastOut", t("mem.exit"), 1)}</tr></thead>`;
    const body = rows.map(a => `<tr class="scr-row ${PO3_TK === a.tk ? "sel" : ""}" data-tk="${a.tk}">
      <td class="tk-cell">${a.tk}${a.open ? ' <span class="tm-live">●</span>' : ""} <span class="mkt">${a.mkt}</span></td>
      <td class="num">${a.n}</td>
      <td class="num ${a.win >= 50 ? "pos" : "neg"}">${nf(a.win, 0)}%</td>
      <td class="num ${rColor(a.totR)}">${a.totR > 0 ? "+" : ""}${nf(a.totR, 1)}R</td>
      <td class="num ${rColor(a.avgR)}">${a.avgR > 0 ? "+" : ""}${nf(a.avgR, 2)}R</td>
      <td class="num pos">+${nf(a.best, 1)}R</td>
      <td class="num neg">${nf(a.worst, 1)}R</td>
      <td class="num">${a.beta != null ? nf(a.beta, 2) : "—"}</td>
      <td class="num muted-note">${(a.lastOut || "").slice(0, 7)}</td></tr>`).join("");
    host.innerHTML = head + `<tbody>${body}</tbody>`;
    cardify(host);
    host.querySelectorAll(".th-sort").forEach(el => el.onclick = () => {
      const cc = el.dataset.c;
      if (PO3_TKSORT.c === cc) PO3_TKSORT.d *= -1; else PO3_TKSORT = { c: cc, d: cc === "tk" ? 1 : -1 };
      paintScreener(k, agg);
    });
    host.querySelectorAll(".scr-row").forEach(el => el.onclick = () => {
      PO3_TK = (PO3_TK === el.dataset.tk ? null : el.dataset.tk);
      drawTickerHeat(k, agg); paintScreener(k, agg); renderTickerDrill(k);
    });
  }
  function renderTickerDrill(k) {
    const host = $("#po3TkDrill"); if (!host) return;
    if (!PO3_TK) { host.innerHTML = ""; return; }
    const rows = ((TRADES && TRADES[k]) || []).filter(z => z.tk === PO3_TK).sort((a, b) => (a.out < b.out ? 1 : -1));
    if (!rows.length) { host.innerHTML = ""; return; }
    const n = rows.length, wins = rows.filter(z => z.r > 0).length;
    const totR = rows.reduce((s, z) => s + z.r, 0), avgR = totR / n;
    const body = rows.map(z => `<tr>
        <td class="num muted-note">${z.in} → ${z.out}</td>
        <td class="num">${z.bars}d</td>
        <td class="num ${rColor(z.r)}">${z.r > 0 ? "+" : ""}${nf(z.r, 2)}R</td>
        <td class="num ${rColor(z.ret)}">${z.ret == null ? "—" : (z.ret > 0 ? "+" : "") + nf(z.ret, 1) + "%"}</td>
        <td><span class="tr-badge ${z.r > 0 ? "win" : "loss"}">${z.res}</span></td></tr>`).join("");
    host.innerHTML = `<div class="drill-card">
      <div class="drill-head"><div><b>${PO3_TK}</b> <span class="mkt">${rows[0].mkt}</span> — ${interp(t("mem.monthSummary"), { n, w: wins, p: Math.round(wins / n * 100) })} · <span class="${rColor(totR)}">${totR > 0 ? "+" : ""}${nf(totR, 1)}R</span> · <span class="${rColor(avgR)}">${avgR > 0 ? "+" : ""}${nf(avgR, 2)}R ${t("mem.avgShort")}</span></div>
        <button class="drill-close" id="tkDrillClose" aria-label="${t("ui.close")}">✕</button></div>
      <div class="table-wrap blotter-scroll"><table class="sig-table"><thead><tr><th class="num">${t("mem.window")}</th><th class="num">${t("mem.hold")}</th><th class="num">R</th><th class="num">${t("m.totalRet")}</th><th>${t("mem.outcome")}</th></tr></thead><tbody>${body}</tbody></table></div></div>`;
    cardify(host.querySelector("table"));
    const cl = $("#tkDrillClose"); if (cl) cl.onclick = () => { PO3_TK = null; renderTickerDrill(k); drawTickerHeat(k, po3TickerAgg(k)); paintScreener(k, po3TickerAgg(k)); };
    host.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function memberHeatmap(host, mr, selYm, onClick) {
    host.innerHTML = ""; if (!mr || !mr.years) return;
    const scale = 12, months = MONTHS[LANG];
    const table = elh("table", "heat-table");
    let head = "<tr><th></th>" + months.map(m => `<th>${m}</th>`).join("") + `<th class="heat-ytd">${t("heatmap.year")}</th></tr>`, rows = "";
    mr.years.forEach((yr, ri) => {
      let tds = `<td class="yr">${yr}</td>`;
      mr.table[ri].forEach((v, mi) => {
        if (v == null) { tds += `<td><div class="heat-cell empty">·</div></td>`; return; }
        const ym = yr + "-" + String(mi + 1).padStart(2, "0");
        const mag = Math.min(1, Math.abs(v) / scale) * 78 + 8, base = v >= 0 ? "var(--heat-pos)" : "var(--heat-neg)";
        tds += `<td><div class="heat-cell heat-click ${ym === selYm ? "sel" : ""}" data-ym="${ym}" style="background:color-mix(in srgb, ${base} ${mag.toFixed(0)}%, var(--heat-mid))" title="${months[mi]} ${yr}: ${nf(v)}%">${nf(v, 0)}</div></td>`;
      });
      const yt = mr.ytd[ri], ym2 = Math.min(1, Math.abs(yt) / (scale * 2.5)) * 78 + 8;
      tds += `<td class="heat-ytd"><div class="heat-cell" style="background:color-mix(in srgb, ${yt >= 0 ? "var(--heat-pos)" : "var(--heat-neg)"} ${ym2.toFixed(0)}%, var(--heat-mid))">${yt >= 0 ? "+" : ""}${nf(yt, 0)}</div></td>`;
      rows += `<tr>${tds}</tr>`;
    });
    table.innerHTML = head + rows; host.appendChild(table);
    host.querySelectorAll(".heat-click").forEach(c => c.onclick = () => onClick(c.dataset.ym));
  }
  function renderMonthDrill(k) {
    const host = $("#po3Drill"); if (!host) return;
    if (!PO3_MONTH) { host.innerHTML = ""; return; }
    const rows = (TRADES[k] || []).filter(z => (z.out || "").startsWith(PO3_MONTH)).sort((a, b) => (a.out < b.out ? 1 : -1));
    const wins = rows.filter(z => z.r > 0).length;
    const avgR = rows.length ? rows.reduce((s, z) => s + z.r, 0) / rows.length : 0;
    const [y, m] = PO3_MONTH.split("-");
    const label = MONTHS[LANG][+m - 1] + " " + y;
    const body = rows.length ? rows.map(z => `<tr>
        <td class="tk-cell">${z.tk} <span class="mkt">${z.mkt}</span></td>
        <td class="num muted-note">${z.in} → ${z.out}</td>
        <td class="num">${z.bars}d</td>
        <td class="num ${rColor(z.r)}">${z.r > 0 ? "+" : ""}${nf(z.r, 2)}R</td>
        <td class="num ${rColor(z.ret)}">${z.ret == null ? "—" : (z.ret > 0 ? "+" : "") + nf(z.ret, 1) + "%"}</td>
        <td><span class="tr-badge ${z.r > 0 ? "win" : "loss"}">${z.res}</span></td></tr>`).join("")
      : `<tr><td colspan="6" class="muted-note" style="padding:16px;text-align:center">${t("mem.noTradesMonth")}</td></tr>`;
    host.innerHTML = `<div class="drill-card">
      <div class="drill-head"><div><b>${label}</b> — ${interp(t("mem.monthSummary"), { n: rows.length, w: wins, p: rows.length ? Math.round(wins / rows.length * 100) : 0 })} · <span class="${rColor(avgR)}">${avgR > 0 ? "+" : ""}${nf(avgR, 2)}R ${t("mem.avgShort")}</span></div>
        <button class="drill-close" id="drillClose" aria-label="${t("ui.close")}">✕</button></div>
      <div class="table-wrap blotter-scroll"><table class="sig-table"><thead><tr><th>${t("sig.ticker")}</th><th class="num">${t("mem.window")}</th><th class="num">${t("mem.hold")}</th><th class="num">R</th><th class="num">${t("m.totalRet")}</th><th>${t("mem.outcome")}</th></tr></thead><tbody>${body}</tbody></table></div></div>`;
    cardify(host.querySelector("table"));
    const cl = $("#drillClose"); if (cl) cl.onclick = () => { PO3_MONTH = null; renderPO3Panel(k); };
    host.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function renderLeaders(trades) {
    const agg = {};
    trades.forEach(z => { const a = agg[z.tk] || (agg[z.tk] = { tk: z.tk, r: 0, n: 0 }); a.r += z.r; a.n++; });
    const arr = Object.values(agg);
    const maxAbs = Math.max(1, ...arr.map(a => Math.abs(a.r)));
    const row = a => `<div class="lead-row"><span class="lead-tk">${a.tk}</span>
      <span class="lead-bar-wrap"><span class="lead-bar ${a.r >= 0 ? "pos" : "neg"}" style="width:${Math.max(3, Math.abs(a.r) / maxAbs * 100).toFixed(0)}%"></span></span>
      <span class="lead-r ${rColor(a.r)}">${a.r > 0 ? "+" : ""}${nf(a.r, 1)}R</span><span class="lead-n">${a.n}</span></div>`;
    const win = $("#po3LeadWin"), lose = $("#po3LeadLose");
    if (win) win.innerHTML = arr.slice().sort((a, b) => b.r - a.r).slice(0, 7).map(row).join("") || `<p class="muted-note">—</p>`;
    if (lose) lose.innerHTML = arr.slice().sort((a, b) => a.r - b.r).slice(0, 7).map(row).join("") || `<p class="muted-note">—</p>`;
  }
  function paintBlotter(k) {
    const host = $("#po3Blotter"); if (!host) return;
    let rows = (TRADES[k] || []).slice();
    if (PO3_FILTER === "TP") rows = rows.filter(z => z.r > 0);
    else if (PO3_FILTER === "SL") rows = rows.filter(z => z.r <= 0);
    const q = PO3_SEARCH.trim().toUpperCase();
    if (q) rows = rows.filter(z => z.tk.toUpperCase().includes(q));
    const c = PO3_SORT.c, dir = PO3_SORT.d;
    rows.sort((a, b) => { const x = a[c], y = b[c]; return (x < y ? -1 : x > y ? 1 : 0) * dir; });
    const total = rows.length; rows = rows.slice(0, 20);
    const cnt = $("#po3Count"); if (cnt) cnt.textContent = interp(t("mem.showing"), { n: rows.length, total });
    const th = (c2, lbl, num) => `<th class="${num ? "num" : ""} th-sort ${PO3_SORT.c === c2 ? "on" : ""}" data-c="${c2}">${lbl}${PO3_SORT.c === c2 ? (PO3_SORT.d < 0 ? " ↓" : " ↑") : ""}</th>`;
    const head = `<thead><tr>${th("tk", t("sig.ticker"))}${th("mkt", "Mkt")}${th("in", t("mem.entry"), 1)}${th("out", t("mem.exit"), 1)}${th("bars", t("mem.hold"), 1)}${th("r", "R", 1)}${th("ret", t("m.totalRet"), 1)}${th("res", t("mem.outcome"))}</tr></thead>`;
    const body = rows.map(z => `<tr>
      <td class="tk-cell">${z.tk}</td><td class="muted-note">${z.mkt}</td>
      <td class="num muted-note">${z.in}</td><td class="num muted-note">${z.out}</td>
      <td class="num">${z.bars}d</td>
      <td class="num ${rColor(z.r)}">${z.r > 0 ? "+" : ""}${nf(z.r, 2)}</td>
      <td class="num ${rColor(z.ret)}">${z.ret == null ? "—" : (z.ret > 0 ? "+" : "") + nf(z.ret, 1) + "%"}</td>
      <td><span class="tr-badge ${z.r > 0 ? "win" : "loss"}">${z.res}</span></td></tr>`).join("");
    host.innerHTML = head + `<tbody>${body}</tbody>`;
    cardify(host);
    host.querySelectorAll(".th-sort").forEach(el => el.onclick = () => {
      const cc = el.dataset.c;
      if (PO3_SORT.c === cc) PO3_SORT.d *= -1; else PO3_SORT = { c: cc, d: (cc === "tk" || cc === "in" || cc === "out" || cc === "mkt") ? 1 : -1 };
      paintBlotter(k);
    });
  }
  function renderVideos() {
    const host = $("#memberVideos"); if (!host) return;
    if (!VIDEOS.length) { host.innerHTML = `<div class="div-siglock"><p>${t("mem.vidSoon")}</p></div>`; return; }
    host.innerHTML = `<div class="vid-grid">` + VIDEOS.map(v =>
      `<div class="vid-card"><div class="vid-frame"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}" title="${(v.title && v.title[LANG]) || ""}" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>` +
      `<div class="vid-title">${(v.title && v.title[LANG]) || ""}</div></div>`).join("") + `</div>`;
  }
  function barChart(host, data, opt) {
    host.innerHTML = "";
    const years = Object.keys(data).sort(), vals = years.map(y => data[y]);
    if (!years.length) return;
    const maxV = Math.max(...vals, 1);
    const w = chartW(host), mob = w < 560, h = 300, pl = 12, pr = 12, pb = 30, pt = 24;
    const svg = svgEl(w, h);
    const n = years.length, slot = (w - pl - pr) / n, bw = Math.min(slot * 0.6, 80);
    const showVal = !mob || n <= 6;                    // valor no topo só se couber
    const yrEvery = (mob && n > 7) ? 2 : 1;            // anos alternados no mobile
    vals.forEach((v, i) => {
      const bh = (v / maxV) * (h - pt - pb);
      const x = pl + i * slot + (slot - bw) / 2, y = h - pb - bh;
      svg.appendChild(mk("rect", { x: x.toFixed(1), y: y.toFixed(1), width: bw.toFixed(1), height: bh.toFixed(1), rx: 4, fill: "var(--accent)" }));
      if (showVal) {
        const vt = mk("text", { x: (x + bw / 2).toFixed(1), y: (y - 7).toFixed(1), "text-anchor": "middle", class: "axis-label" });
        vt.textContent = (opt && opt.fmt) ? opt.fmt(v) : nf(v, 0); svg.appendChild(vt);
      }
      if (i % yrEvery === 0) {
        const yt = mk("text", { x: (x + bw / 2).toFixed(1), y: h - 9, "text-anchor": "middle", class: "axis-label" });
        yt.textContent = years[i]; svg.appendChild(yt);
      }
    });
    host.appendChild(svg);
    observeChart(host, () => barChart(host, data, opt));
  }

  const W = 1000, H = 340, PAD = { t: 16, r: 16, b: 26, l: 46 };
  const NS = "http://www.w3.org/2000/svg";
  const mk = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  function svgEl(w, h) { const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", `0 0 ${w} ${h}`); s.setAttribute("preserveAspectRatio", "none"); s.style.width = "100%"; s.style.height = h + "px"; return s; }
  const chartW = host => Math.max(300, Math.round((host && host.clientWidth) || W));   // largura real do container (px) = escala 1:1 (sem distorção)
  const _chartHosts = new Set();   // redesenha gráficos quando a largura muda (rotação/resize)
  let _chartRzBound = false;
  function observeChart(host, draw) {
    host._draw = draw; host._lastCW = Math.round(host.clientWidth || 0);
    _chartHosts.add(host);
    if (!_chartRzBound) {
      _chartRzBound = true;
      window.addEventListener("resize", () => {
        clearTimeout(window.__crz);
        window.__crz = setTimeout(() => _chartHosts.forEach(h => {
          if (!h.isConnected) { _chartHosts.delete(h); return; }
          const w = Math.round(h.clientWidth || 0);
          if (h._draw && Math.abs(w - (h._lastCW || 0)) >= 8) { h._lastCW = w; h._draw(); }
        }), 180);
      });
    }
  }
  // redesenha gráficos cuja largura mudou (ex.: estavam numa aba escondida, largura 0)
  function redrawCharts() {
    _chartHosts.forEach(h => {
      if (!h.isConnected) { _chartHosts.delete(h); return; }
      const w = Math.round(h.clientWidth || 0);
      if (w > 0 && h._draw && Math.abs(w - (h._lastCW || 0)) >= 8) { h._lastCW = w; h._draw(); }
    });
  }
  function scaleXY(pts, keys, Wd) {
    let lo = Infinity, hi = -Infinity;
    pts.forEach(p => keys.forEach(k => { if (p[k] != null) { lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k]); } }));
    if (lo === hi) { hi += 1; lo -= 1; }
    const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    return { x: i => PAD.l + (i / (pts.length - 1)) * (Wd - PAD.l - PAD.r), y: v => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b), lo, hi };
  }
  function lineChart(host, pts, opt) {
    host.innerHTML = ""; if (!pts || pts.length < 2) return;
    const Wd = chartW(host), mob = Wd < 560;
    const keys = opt.keys, { x, y, lo, hi } = scaleXY(pts, keys, Wd), svg = svgEl(Wd, H);
    const fmt = opt.asPctGrowth ? (v => nf((v - 1) * 100, 0) + "%") : (v => nf(v, 2));
    const yN = mob ? 3 : 5;
    for (let i = 0; i <= yN; i++) { const v = lo + (hi - lo) * i / yN; svg.appendChild(mk("line", { x1: PAD.l, x2: Wd - PAD.r, y1: y(v), y2: y(v), class: "gridline" })); const tx = mk("text", { x: PAD.l - 8, y: y(v) + 4, class: "axis-label", "text-anchor": "end" }); tx.textContent = fmt(v); svg.appendChild(tx); }
    const step = Math.max(1, Math.floor(pts.length / (mob ? 3 : 6)));
    for (let i = 0; i < pts.length; i += step) { const tx = mk("text", { x: x(i), y: H - 6, class: "axis-label", "text-anchor": "middle" }); tx.textContent = pts[i].d.slice(0, 4); svg.appendChild(tx); }
    keys.forEach((k, ki) => {
      let d = ""; pts.forEach((p, i) => { if (p[k] == null) return; d += (d ? "L" : "M") + x(i).toFixed(1) + " " + y(p[k]).toFixed(1); });
      const path = mk("path", { d, fill: "none", stroke: opt.colors[ki], "stroke-width": ki === 0 ? 2.2 : 1.6, "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke" });
      if (opt.dash && opt.dash[ki]) path.setAttribute("stroke-dasharray", "5 4");
      svg.appendChild(path);
    });
    const cross = mk("line", { class: "crosshair", y1: PAD.t, y2: H - PAD.b, x1: 0, x2: 0, opacity: 0 });
    const dot0 = mk("circle", { r: 3.5, fill: opt.colors[0], opacity: 0 });
    const hit = mk("rect", { x: 0, y: 0, width: Wd, height: H, fill: "transparent" });
    svg.appendChild(cross); svg.appendChild(dot0); svg.appendChild(hit);
    const tip = $("#tooltip");
    hit.addEventListener("pointermove", ev => {
      const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * Wd;
      let i = Math.round((px - PAD.l) / (Wd - PAD.l - PAD.r) * (pts.length - 1)); i = Math.max(0, Math.min(pts.length - 1, i));
      const p = pts[i];
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("opacity", 1);
      dot0.setAttribute("cx", x(i)); dot0.setAttribute("cy", y(p[keys[0]])); dot0.setAttribute("opacity", 1);
      let rows = `<div class="tt-d">${p.d}</div>`;
      keys.forEach((k, ki) => { if (p[k] == null) return; rows += `<div class="tt-row"><span class="k">${opt.labels[ki]}</span><span class="val" style="color:${opt.colors[ki]}">${fmtPct((p[k] - 1) * 100)}</span></div>`; });
      if (tip) { tip.innerHTML = rows; tip.hidden = false; tip.style.left = Math.min(ev.clientX + 14, window.innerWidth - 160) + "px"; tip.style.top = (ev.clientY - 10) + "px"; }
    });
    hit.addEventListener("pointerleave", () => { if (tip) tip.hidden = true; cross.setAttribute("opacity", 0); dot0.setAttribute("opacity", 0); });
    host.appendChild(svg);
    observeChart(host, () => lineChart(host, pts, opt));
  }
  function areaChart(host, pts, opt) {
    host.innerHTML = ""; if (!pts || pts.length < 2) return;
    const Wd = chartW(host), mob = Wd < 560;
    const h2 = 200, minV = Math.min(...pts.map(p => p.e), -0.001);
    const yD = v => PAD.t + (1 - (v - minV) / (0 - minV)) * (h2 - PAD.t - PAD.b);
    const xD = i => PAD.l + (i / (pts.length - 1)) * (Wd - PAD.l - PAD.r), svg = svgEl(Wd, h2);
    (mob ? [0, .5, 1] : [0, .25, .5, .75, 1]).forEach(f => { const v = minV * f; svg.appendChild(mk("line", { x1: PAD.l, x2: Wd - PAD.r, y1: yD(v), y2: yD(v), class: "gridline" })); const tx = mk("text", { x: PAD.l - 8, y: yD(v) + 4, class: "axis-label", "text-anchor": "end" }); tx.textContent = nf(v * 100, 0) + "%"; svg.appendChild(tx); });
    let d = "M" + xD(0) + " " + yD(0); pts.forEach((p, i) => d += "L" + xD(i).toFixed(1) + " " + yD(p.e).toFixed(1)); d += "L" + xD(pts.length - 1) + " " + yD(0) + "Z";
    svg.appendChild(mk("path", { d, fill: opt.color, "fill-opacity": .18, stroke: opt.color, "stroke-width": 1.6, "vector-effect": "non-scaling-stroke" }));
    const step = Math.max(1, Math.floor(pts.length / (mob ? 3 : 6)));
    for (let i = 0; i < pts.length; i += step) { const tx = mk("text", { x: xD(i), y: h2 - 6, class: "axis-label", "text-anchor": "middle" }); tx.textContent = pts[i].d.slice(0, 4); svg.appendChild(tx); }
    host.appendChild(svg);
    observeChart(host, () => areaChart(host, pts, opt));
  }
  function heatmap(host, mr) {
    host.innerHTML = "";
    const scale = 12, months = MONTHS[LANG];
    const table = elh("table", "heat-table");
    let head = "<tr><th></th>" + months.map(m => `<th>${m}</th>`).join("") + `<th class="heat-ytd">${t("heatmap.year")}</th></tr>`, rows = "";
    mr.years.forEach((yr, ri) => {
      let tds = `<td class="yr">${yr}</td>`;
      mr.table[ri].forEach((v, mi) => {
        if (v == null) { tds += `<td><div class="heat-cell empty">·</div></td>`; return; }
        const mag = Math.min(1, Math.abs(v) / scale) * 78 + 8, base = v >= 0 ? "var(--heat-pos)" : "var(--heat-neg)";
        tds += `<td><div class="heat-cell" style="background:color-mix(in srgb, ${base} ${mag.toFixed(0)}%, var(--heat-mid))" title="${months[mi]} ${yr}: ${nf(v)}%">${nf(v, 0)}</div></td>`;
      });
      const yt = mr.ytd[ri], ym = Math.min(1, Math.abs(yt) / (scale * 2.5)) * 78 + 8;
      tds += `<td class="heat-ytd"><div class="heat-cell" style="background:color-mix(in srgb, ${yt >= 0 ? "var(--heat-pos)" : "var(--heat-neg)"} ${ym.toFixed(0)}%, var(--heat-mid))">${yt >= 0 ? "+" : ""}${nf(yt, 0)}</div></td>`;
      rows += `<tr>${tds}</tr>`;
    });
    table.innerHTML = head + rows; host.appendChild(table);
  }
})();
