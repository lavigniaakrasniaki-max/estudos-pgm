/* Estudos PGM Curitiba — tudo salvo no navegador (localStorage). */
(function () {
  "use strict";

  const FUSO = "America/Sao_Paulo";
  const CHAVE = "pgm-estudos-v1";
  const DIAS_SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

  // ---------- Estado ----------
  const padrao = () => ({
    versao: 1,
    ajustes: { manha: "07:00", noite: "20:30", simulado: "07:00" },
    feitos: {},            // idBloco -> data/hora ISO em que foi marcado
    timer: null,           // { rotulo, durMs, acumMs, inicio, rodando, avisado }
    correcoes: [],
  });

  function carregar() {
    try {
      const s = JSON.parse(localStorage.getItem(CHAVE));
      if (!s || typeof s !== "object") return padrao();
      const p = padrao();
      return {
        ...p, ...s,
        ajustes: { ...p.ajustes, ...(s.ajustes || {}) },
        feitos: s.feitos || {},
        correcoes: Array.isArray(s.correcoes) ? s.correcoes : [],
      };
    } catch (e) { return padrao(); }
  }
  let E = carregar();
  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(E)); }
    catch (e) { avisar("Não foi possível salvar neste navegador."); }
  }

  // ---------- Utilidades ----------
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => (v == null || v === "" || isNaN(Number(v)) ? null : Number(v));
  const fmtNum = (v) => (v == null ? "–" : (Math.round(v * 100) / 100).toLocaleString("pt-BR"));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  let avisoT;
  function avisar(msg) {
    const el = $("#aviso");
    el.textContent = msg; el.hidden = false;
    clearTimeout(avisoT); avisoT = setTimeout(() => (el.hidden = true), 2600);
  }

  // Data/hora atual em America/Sao_Paulo. Para testar: ?agora=2027-01-02T21:00
  const fmtPartes = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const simulado = new URLSearchParams(location.search).get("agora");
  function agora() {
    if (simulado && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(simulado)) {
      return { data: simulado.slice(0, 10), min: +simulado.slice(11, 13) * 60 + +simulado.slice(14, 16) };
    }
    const p = {}; fmtPartes.formatToParts(new Date()).forEach((x) => (p[x.type] = x.value));
    return { data: `${p.year}-${p.month}-${p.day}`, min: (+p.hour % 24) * 60 + +p.minute };
  }
  const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const difDias = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
  const diaSemana = (iso) => new Date(utc(iso)).getUTCDay();
  const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const curta = (iso) => `${DIAS_SEM[diaSemana(iso)]} ${ddmm(iso)}`;
  const somaDias = (iso, n) => new Date(utc(iso) + n * 864e5).toISOString().slice(0, 10);
  const longa = (iso) => new Date(utc(iso)).toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const hm = (min) => { min = ((min % 1440) + 1440) % 1440; return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`; };
  const paraMin = (t, def) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ""); return m ? +m[1] * 60 + +m[2] : def; };
  const durTxt = (min) => (min % 60 ? `${Math.floor(min / 60)}h${min % 60}` : `${min / 60}h`);

  // ---------- Cronograma e blocos ----------
  const DIAS = [];
  SEMANAS.forEach((s, i) => s.dias.forEach(([data, manha, lei, noite]) => DIAS.push({ data, manha, lei, noite, semana: i })));
  const DIA_POR_DATA = Object.fromEntries(DIAS.map((d) => [d.data, d]));

  function tipoDia(d) {
    if (d.data === PROVA) return "prova";
    if (/^Simulado/.test(d.manha)) return "simulado";
    const ds = diaSemana(d.data);
    if ((ds === 0 || ds === 6) && /^(Parecer|Peça) \d/.test(d.noite)) return "fds";
    return "normal";
  }

  function blocos(d) {
    const t = tipoDia(d);
    const a = E.ajustes;
    const iM = paraMin(a.manha, 420), iN = paraMin(a.noite, 1230), iS = paraMin(a.simulado, 420);
    if (t === "prova") return [];
    if (t === "simulado") return [{
      id: d.data + "-s", data: d.data, tipo: "Simulado", titulo: d.manha, sub: d.noite,
      lei: d.lei, desc: "Bloco único de 3h, à mão e só com o material permitido.", ini: iS, dur: 180,
    }];
    const fds = t === "fds";
    const out = [{
      id: d.data + "-m", data: d.data, tipo: "Manhã", titulo: d.manha, lei: d.lei,
      desc: fds ? "Estrutura do modelo." : (d.lei ? ROTINA.manha : ""), ini: iM, dur: fds ? 60 : 90,
    }];
    if (d.noite) out.push({
      id: d.data + "-n", data: d.data, tipo: "Noite", titulo: d.noite, lei: "",
      desc: fds ? ROTINA.fdsNoite : (d.noite === "2 questões" ? ROTINA.noiteQuestoes : ""), ini: iN, dur: fds ? 120 : 90,
    });
    return out;
  }
  const TODOS_BLOCOS = () => DIAS.flatMap(blocos);
  const feito = (id) => !!E.feitos[id];
  function alternar(id, valor) {
    if (valor === undefined) valor = !feito(id);
    if (valor) E.feitos[id] = new Date().toISOString(); else delete E.feitos[id];
    salvar();
    renderTudo();
  }

  function atrasados(now) {
    return TODOS_BLOCOS().filter((b) => !feito(b.id) && (b.data < now.data || (b.data === now.data && b.ini + b.dur <= now.min)));
  }

  // ---------- Cronômetro ----------
  function timerDecorrido(t) { return t.acumMs + (t.rodando ? Date.now() - t.inicio : 0); }
  function timerDefinir(rotulo, minutos, iniciar) {
    E.timer = { rotulo, durMs: minutos * 60000, acumMs: 0, inicio: Date.now(), rodando: !!iniciar, avisado: false };
    salvar(); renderHoje();
    if (iniciar) avisar("Cronômetro iniciado: " + durTxt(minutos));
  }
  function timerAlternar() {
    const t = E.timer; if (!t) return;
    if (t.rodando) { t.acumMs = timerDecorrido(t); t.rodando = false; }
    else { t.inicio = Date.now(); t.rodando = true; }
    salvar(); renderHoje();
  }
  function timerZerar() {
    const t = E.timer; if (!t) return;
    t.acumMs = 0; t.rodando = false; t.avisado = false; salvar(); renderHoje();
  }
  function fmtRelogio(ms) {
    const neg = ms < 0; ms = Math.abs(ms);
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    const txt = (h ? h + ":" + String(m).padStart(2, "0") : String(m).padStart(2, "0")) + ":" + String(ss).padStart(2, "0");
    return (neg ? "+" : "") + txt;
  }
  function bip() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.35, 0.7].forEach((t) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.25);
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.3);
      });
    } catch (e) { /* sem som */ }
    if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
  }
  function atualizarVisorTimer() {
    const t = E.timer, vis = $("#cronoVisor");
    if (!t || !vis) return;
    const rest = t.durMs - timerDecorrido(t);
    vis.textContent = fmtRelogio(rest);
    vis.classList.toggle("estourou", rest < 0);
    const barra = $("#cronoBarra"); if (barra) barra.style.width = Math.min(100, (timerDecorrido(t) / t.durMs) * 100) + "%";
    if (rest <= 0 && t.rodando && !t.avisado) { t.avisado = true; salvar(); bip(); avisar("Tempo esgotado!"); }
    document.title = t.rodando ? fmtRelogio(rest) + " · Estudos PGM" : "Estudos PGM Curitiba";
  }

  // ---------- ABA HOJE ----------
  function htmlBloco(b, opts = {}) {
    const fim = b.ini + b.dur;
    const ok = feito(b.id);
    return `<div class="bloco ${ok ? "feito" : ""} ${opts.atual ? "atual" : ""}">
      <div class="bloco-cab"><span class="bloco-tipo">${esc(b.tipo)}${ok ? " · feito ✓" : ""}</span>
      <span class="bloco-hora">${hm(b.ini)} – ${hm(fim)} · ${durTxt(b.dur)}</span></div>
      <div class="bloco-titulo">${esc(b.titulo)}</div>
      ${b.sub ? `<div class="bloco-desc">${esc(b.sub)}</div>` : ""}
      ${b.lei ? `<div class="bloco-lei"><b>Lei seca:</b> ${esc(b.lei)}</div>` : ""}
      ${b.desc ? `<div class="bloco-desc">${esc(b.desc)}</div>` : ""}
      <div class="bloco-acoes">
        <button class="btn btn-peq ${ok ? "btn-sec" : "btn-ok"}" data-feito="${b.id}">${ok ? "Desfazer" : "Feito"}</button>
        <button class="btn btn-peq btn-sec" data-timer="${b.id}">⏱ Cronômetro ${durTxt(b.dur)}</button>
      </div>
    </div>`;
  }

  let maisAberto = false;
  function renderHoje() {
    const now = agora();
    const el = $("#aba-hoje");
    const det = el.querySelector("#detMais"); if (det) maisAberto = det.open;
    const faltam = difDias(now.data, PROVA);
    const todos = TODOS_BLOCOS();
    const nFeitos = todos.filter((b) => feito(b.id)).length;
    let h = "";

    // Cabeçalho
    h += `<div class="card"><div class="dia-topo">
      <div><span class="rotulo">Hoje</span><div class="data-hoje">${esc(longa(now.data))}</div></div>
      <div class="contagem">${faltam > 0 ? `<b>${faltam}</b><span>${faltam === 1 ? "dia para a discursiva" : "dias para a discursiva"}</span>`
        : faltam === 0 ? `<b>Hoje</b><span>é a prova</span>` : `<b>✓</b><span>prova realizada</span>`}</div>
    </div>
    <div class="progresso" aria-hidden="true"><i style="width:${(nFeitos / todos.length) * 100}%"></i></div>
    <div class="progresso-info"><span>Progresso do cronograma</span><span>${nFeitos} de ${todos.length} blocos</span></div></div>`;

    // Prazos: hoje ou nos próximos 7 dias
    const prox = PRAZOS.filter((p) => p.ate >= now.data && difDias(now.data, p.de) <= 7);
    if (prox.length) {
      h += `<div class="card prazo"><span class="rotulo">Prazos</span>${prox.map((p) => {
        const quando = p.de <= now.data ? "Hoje" : difDias(now.data, p.de) === 1 ? "Amanhã" : `Em ${difDias(now.data, p.de)} dias`;
        const per = p.de === p.ate ? ddmm(p.de) : `${ddmm(p.de)} a ${ddmm(p.ate)}`;
        return `<div><b>${quando}:</b> ${esc(p.texto)} <span class="muted">(${per})</span></div>`;
      }).join("")}</div>`;
    }

    // Destaque do momento
    const dia = DIA_POR_DATA[now.data];
    const bs = dia ? blocos(dia) : [];
    let atualId = null;
    h += `<div class="card agora">`;
    if (now.data < INICIO) {
      const d0 = DIA_POR_DATA[INICIO];
      const n = difDias(now.data, INICIO);
      h += `<span class="rotulo">${n === 1 ? "Começa amanhã" : `Começa em ${n} dias`}</span>
        <div class="titulo-bloco">${esc(curta(INICIO))}: ${esc(d0.manha)}</div>
        <div class="horario">Primeiro bloco às ${hm(paraMin(E.ajustes.manha, 420))}</div>`;
    } else if (now.data > PROVA) {
      h += `<span class="rotulo">Cronograma encerrado</span><div class="titulo-bloco">A prova discursiva foi em 31/01/2027.</div>`;
    } else if (tipoDia(dia) === "prova") {
      h += `<span class="rotulo">Hoje</span><div class="titulo-bloco">Prova discursiva</div>
        <div class="horario">Fase 1: Administrativo, Constitucional e Civil + parecer. Fase 2: Tributário, Processo Civil e Previdenciário + peça. É preciso fazer 60 em cada fase.</div>`;
    } else {
      const atual = bs.find((b) => now.min >= b.ini && now.min < b.ini + b.dur);
      const proximo = bs.find((b) => b.ini > now.min && !feito(b.id));
      if (atual && !feito(atual.id)) {
        atualId = atual.id;
        const resta = atual.ini + atual.dur - now.min;
        h += `<span class="rotulo">Agora · ${esc(atual.tipo)}</span>
          <div class="titulo-bloco">${esc(atual.titulo)}</div>
          <div class="horario">${hm(atual.ini)} – ${hm(atual.ini + atual.dur)} · faltam ${resta >= 60 ? Math.floor(resta / 60) + "h" + String(resta % 60).padStart(2, "0") : resta + " min"} no horário</div>
          ${atual.lei ? `<div class="bloco-lei"><b>Lei seca:</b> ${esc(atual.lei)}</div>` : ""}
          ${atual.sub ? `<div class="bloco-desc">${esc(atual.sub)}</div>` : ""}
          ${atual.desc ? `<div class="bloco-desc">${esc(atual.desc)}</div>` : ""}
          <div class="bloco-acoes"><button class="btn btn-ok" data-feito="${atual.id}">Feito</button>
          <button class="btn btn-sec" data-timer="${atual.id}">⏱ Iniciar ${durTxt(atual.dur)}</button></div>`;
      } else if (proximo) {
        h += `<span class="rotulo">${atual ? "Bloco atual feito ✓ · " : ""}Próximo às ${hm(proximo.ini)} · ${esc(proximo.tipo)}</span>
          <div class="titulo-bloco">${esc(proximo.titulo)}</div>
          <div class="horario">${proximo.ini - now.min >= 60 ? `Faltam ${Math.floor((proximo.ini - now.min) / 60)}h${String((proximo.ini - now.min) % 60).padStart(2, "0")}` : `Faltam ${proximo.ini - now.min} min`}</div>
          ${proximo.lei ? `<div class="bloco-lei"><b>Lei seca:</b> ${esc(proximo.lei)}</div>` : ""}`;
      } else if (bs.every((b) => feito(b.id))) {
        h += `<span class="rotulo">Dia concluído ✓</span><div class="titulo-bloco">Tudo feito hoje. Bom descanso!</div>`;
        h += htmlAmanha(now.data);
      } else {
        h += `<span class="rotulo">Horário de estudo encerrado</span><div class="titulo-bloco">O que não foi feito está na lista de atrasados.</div>`;
        h += htmlAmanha(now.data);
      }
    }
    h += `</div>`;

    // Cronômetro
    h += htmlTimer();

    // Blocos de hoje
    if (bs.length) {
      h += `<div class="card"><div class="card-titulo"><h2>Blocos de hoje</h2><span class="nota">${esc(curta(now.data))}</span></div>
        ${bs.map((b) => htmlBloco(b, { atual: b.id === atualId })).join("")}</div>`;
    } else if (now.data < INICIO) {
      h += `<div class="card"><div class="card-titulo"><h2>Primeiro dia</h2><span class="nota">${esc(curta(INICIO))}</span></div>
        ${blocos(DIA_POR_DATA[INICIO]).map((b) => htmlBloco(b)).join("")}</div>`;
    }

    // Atrasados
    const atr = atrasados(now);
    h += `<div class="card"><div class="card-titulo"><h2>Ficou atrasado</h2><span class="tag ${atr.length ? "tag-alerta" : "tag-ok"}">${atr.length}</span></div>`;
    if (!atr.length) h += `<p class="vazio">Nada atrasado. 🌷</p>`;
    else {
      const item = (b) => `<div class="atraso-item"><div class="atraso-texto"><small>${esc(curta(b.data))} · ${esc(b.tipo)}</small>${esc(b.titulo)}</div>
        <button class="btn btn-peq btn-ok" data-feito="${b.id}">Feito</button></div>`;
      const recentes = atr.slice(-5).reverse(), antigos = atr.slice(0, -5).reverse();
      h += `<div>${recentes.map(item).join("")}</div>`;
      if (antigos.length) h += `<details class="mais" ${maisAberto ? "open" : ""} id="detMais"><summary>Ver mais ${antigos.length}</summary><div>${antigos.map(item).join("")}</div></details>`;
    }
    h += `</div>`;

    el.innerHTML = h;
    const badge = $("#badgeAtraso");
    badge.hidden = !atr.length; badge.textContent = atr.length > 99 ? "99+" : atr.length;
    atualizarVisorTimer();
  }

  function htmlAmanha(data) {
    const am = DIA_POR_DATA[somaDias(data, 1)];
    if (!am) return "";
    const b0 = blocos(am)[0];
    if (!b0) return `<div class="bloco-desc">Amanhã: <b>${esc(am.manha)}</b></div>`;
    return `<div class="bloco-desc">Amanhã (${esc(curta(am.data))}), às ${hm(b0.ini)}: <b>${esc(b0.titulo)}</b></div>`;
  }

  function htmlTimer() {
    const t = E.timer;
    const presets = [[30, "30 min"], [60, "1h"], [90, "1h30"], [120, "2h"], [180, "3h"]];
    let h = `<div class="card"><div class="card-titulo"><h2>Cronômetro</h2>${t ? `<span class="nota">${esc(t.rotulo)}</span>` : ""}</div>`;
    if (t) {
      h += `<div class="crono-visor" id="cronoVisor" aria-live="off">--:--</div>
        <div class="crono-barra"><i id="cronoBarra"></i></div>
        <div class="crono-rotulo">${t.rodando ? "Contando" : timerDecorrido(t) ? "Pausado" : "Pronto"} · ${fmtRelogio(t.durMs).replace(/^00:/, "")} no total</div>
        <div class="linha-botoes" style="justify-content:center">
          <button class="btn" id="tPlay">${t.rodando ? "Pausar" : timerDecorrido(t) ? "Continuar" : "Iniciar"}</button>
          <button class="btn btn-sec" id="tZerar">Zerar</button>
        </div>`;
    } else {
      h += `<p class="nota">Escolha um tempo abaixo ou toque em “Cronômetro” em um bloco.</p>`;
    }
    const durAtual = t ? t.durMs / 60000 : null;
    h += `<div class="presets">${presets.map(([m, r]) => `<button class="chip" data-preset="${m}" aria-pressed="${durAtual === m && t && t.rotulo === r ? "true" : "false"}">${r}</button>`).join("")}</div></div>`;
    return h;
  }

  // ---------- ABA CRONOGRAMA ----------
  function renderCronograma() {
    const now = agora();
    const el = $("#aba-cronograma");
    const todos = TODOS_BLOCOS();
    const nF = todos.filter((b) => feito(b.id)).length;
    const semAtual = DIA_POR_DATA[now.data] ? DIA_POR_DATA[now.data].semana : (now.data < INICIO ? 0 : SEMANAS.length - 1);
    const abertas = new Set([...el.querySelectorAll("details.semana[open]")].map((d) => +d.dataset.sem));
    const primeiraVez = !el.dataset.pronto;

    let h = `<div class="card"><h2>Cronograma completo</h2>
      <p class="nota">3h líquidas por dia, de 15/12/2026 até a discursiva em 31/01/2027, sem folga. A prioridade são as seis matérias com questão própria, mais parecer e peça.</p>
      <div class="progresso" aria-hidden="true"><i style="width:${(nF / todos.length) * 100}%"></i></div>
      <div class="progresso-info"><span>${Math.round((nF / todos.length) * 100)}% concluído</span><span>${nF} de ${todos.length} blocos</span></div></div>`;

    SEMANAS.forEach((s, i) => {
      const dias = DIAS.filter((d) => d.semana === i);
      const bl = dias.flatMap(blocos);
      const f = bl.filter((b) => feito(b.id)).length;
      const aberta = primeiraVez ? i === semAtual : abertas.has(i);
      h += `<details class="semana" data-sem="${i}" ${aberta ? "open" : ""}><summary>
        <div class="sem-cab"><h2>${esc(s.titulo)}</h2><span>${f}/${bl.length}</span></div>
        <div class="progresso" aria-hidden="true"><i style="width:${bl.length ? (f / bl.length) * 100 : 0}%"></i></div>
        <span class="sr">${f} de ${bl.length} blocos feitos</span>
      </summary><div class="dias">`;
      dias.forEach((d) => {
        const b = blocos(d);
        const todosOk = b.length && b.every((x) => feito(x.id));
        const pend = b.some((x) => !feito(x.id) && (x.data < now.data || (x.data === now.data && x.ini + x.dur <= now.min)));
        const cls = [d.data === now.data ? "hoje" : "", todosOk ? "concluido" : "", pend ? "pendente" : ""].join(" ");
        const t = tipoDia(d);
        const etiqueta = d.data === now.data ? `<span class="tag">Hoje</span>` : todosOk ? `<span class="tag tag-ok">Feito</span>` : pend ? `<span class="tag tag-alerta">Atrasado</span>` : t === "simulado" ? `<span class="tag">Simulado</span>` : t === "prova" ? `<span class="tag">Prova</span>` : "";
        h += `<div class="dia ${cls}" id="d-${d.data}">
          <div class="dia-cab"><span class="dia-data">${esc(curta(d.data))}</span>${etiqueta}</div>
          <dl>
            <dt>Manhã</dt><dd>${t === "prova" ? "<b>Prova discursiva</b>" : esc(d.manha)}</dd>
            ${d.lei ? `<dt>Lei seca</dt><dd>${esc(d.lei)}</dd>` : ""}
            ${d.noite ? `<dt>${t === "simulado" ? "Formato" : "Noite"}</dt><dd>${esc(d.noite)}</dd>` : ""}
          </dl>
          ${b.length ? `<div class="marcas">${b.map((x) => `<button class="marca" data-marca="${x.id}" aria-pressed="${feito(x.id)}"><span class="caixa">${feito(x.id) ? "✓" : ""}</span>${esc(x.tipo)} · ${hm(x.ini)} (${durTxt(x.dur)})</button>`).join("")}</div>` : ""}
        </div>`;
      });
      h += `</div></details>`;
    });

    h += htmlReferencia();
    el.innerHTML = h;
    el.dataset.pronto = "1";
  }

  function htmlReferencia() {
    return `<div class="card">
      <h2>Referência</h2>
      <details class="ref"><summary>Prazos</summary>
        <table class="tab"><tbody>${PRAZOS.map((p) => `<tr><td style="white-space:nowrap">${p.de === p.ate ? ddmm(p.de) : ddmm(p.de) + " e " + ddmm(p.ate)}</td><td>${esc(p.texto)}</td></tr>`).join("")}</tbody></table>
      </details>
      <details class="ref"><summary>Como é a discursiva da PGM</summary>
        <div class="tab-scroll"><table class="tab"><thead><tr><th>Fase (4h cada)</th><th>Questões de 15 pontos, até 30 linhas</th><th>Peça de 55 pontos, até 100 linhas</th></tr></thead>
        <tbody><tr><td>1</td><td>Administrativo, Constitucional e Civil</td><td>Parecer</td></tr>
        <tr><td>2</td><td>Tributário, Processo Civil e Previdenciário</td><td>Peça processual</td></tr></tbody></table></div>
        <ul>
          <li>É preciso fazer 60 em <b>cada</b> fase.</li>
          <li>Parecer e peça: preâmbulo ou ementa 15, fundamentação 20, português 10, conclusão e pedidos 10. Estrutura e fechamento somam 25 pontos.</li>
          <li>Questões: conhecimento 5,5, atendimento ao tema 4,5, português 3, argumentação 2.</li>
          <li>O edital cobra temas de repercussão geral, repetitivos, súmulas do TCE-PR e legislação de Curitiba.</li>
          <li>A consulta a legislação seca é permitida. Anotações, post-its, informativos e xerox são proibidos (conferir o Anexo IX).</li>
        </ul>
      </details>
      <details class="ref"><summary>Rotina diária</summary>
        <ul>
          <li><b>Manhã (1h30):</b> lei seca no código que vai para a prova, precedentes e súmulas do tema.</li>
          <li><b>Noite (20h30 às 22h):</b> 2 questões manuscritas, 30 min cada, e 30 min de correção pelos critérios.</li>
          <li><b>Sábado e domingo (parecer e peça):</b> manhã 1h de estrutura do modelo, noite 20h30 às 22h30 escrevendo e corrigindo.</li>
        </ul>
      </details>
      <details class="ref"><summary>Como treinar parecer e peça</summary>
        <ol>
          <li>Decore o esqueleto (abaixo).</li>
          <li>Escreva à mão, com cronômetro (até 2h) e só com o material permitido.</li>
          <li>Envie ao Claude a foto ou o texto, para correção item a item pelo barema.</li>
          <li>No dia seguinte, reescreva o trecho mais fraco.</li>
        </ol>
        <h3>Parecer</h3><ol>${ESQUELETOS.parecer.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
        <h3>Peça processual</h3><ol>${ESQUELETOS.peca.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
        <p class="nota">${esc(ESQUELETOS.obs)}</p>
        <p class="nota">Modelos reais para estudar:</p>
        <ul>
          <li><a href="https://anexos-r2.selecao.net.br/uploads/281/concursos/4170/anexos/62148889-443f-4be7-91af-520bc92a3928.pdf" target="_blank" rel="noopener">Espelho da Fafipa, Procurador de Foz do Iguaçu 2026</a>: mesma banca, com 5 questões e uma contestação.</li>
          <li><a href="https://cdn.cebraspe.org.br/concursos/PGM_ARACAJU_24_PROCURADOR/arquivos/PADR%C3%83O%20DE%20RESPOSTAS_%20DEFINITIVO_P2.pdf" target="_blank" rel="noopener">Padrão de resposta do Cebraspe, PGM Aracaju</a>: outra banca, com modelo de apelação.</li>
          <li><a href="https://fundacaounespar.org.br/concurso/4197-concurso-publico-do-municipio-de-matinhos-pr-pgm" target="_blank" rel="noopener">Procurador de Matinhos 2026 (Fafipa)</a>: espelho de correção no Anexo I do Edital 173/2026.</li>
        </ul>
        <p class="nota">Na coluna "Lei seca", os artigos indicam onde concentrar a leitura. Confira sempre o texto vigente.</p>
      </details>
      <details class="ref"><summary>O que o cronograma cobre</summary>
        <div class="tab-scroll"><table class="tab"><thead><tr><th>Matéria</th><th>Na discursiva</th><th>No cronograma</th></tr></thead><tbody>
          <tr><td>Administrativo, Constitucional, Civil</td><td>Uma questão cada</td><td>Dias próprios</td></tr>
          <tr><td>Tributário, Processo Civil, Previdenciário</td><td>Uma questão cada</td><td>Dias próprios</td></tr>
          <tr><td>Urbanístico e Ambiental</td><td>Podem surgir no parecer ou na peça</td><td>Manhãs de fim de semana, em visão geral</td></tr>
          <tr><td>Trabalho</td><td>Sem questão própria</td><td>Três manhãs, só o essencial da Fazenda</td></tr>
          <tr><td>Empresarial e Penal</td><td>Sem questão própria</td><td>Fora do cronograma</td></tr>
        </tbody></table></div>
      </details>
    </div>`;
  }

  // ---------- ABA CORREÇÕES ----------
  let editando = null; // id da correção aberta

  const NOME_TIPO = { questao: "Questão", parecer: "Parecer", peca: "Peça" };
  const barema = (tipo) => (tipo === "questao" ? BAREMAS.questao : BAREMAS.peca55);
  const ROTULOS_REGEX = {
    conhecimento: /conhecimento/i, tema: /atendimento|tema/i, argumentacao: /argumenta/i,
    preambulo: /pre[âa]mbulo|ementa/i, fundamentacao: /fundamenta/i, conclusao: /conclus|pedidos/i, portugues: /portugu[êe]s/i,
  };

  function notaTotal(c) {
    const b = barema(c.tipo);
    const vals = b.criterios.map(([k]) => num(c.notas && c.notas[k]));
    if (vals.every((v) => v == null)) return null;
    return vals.reduce((s, v) => s + (v || 0), 0);
  }
  const pct = (c) => { const t = notaTotal(c); return t == null ? null : (t / barema(c.tipo).max) * 100; };

  function textoCorrecao(c) {
    const b = barema(c.tipo);
    const nome = NOME_TIPO[c.tipo];
    const linhasBarema = b.criterios.map(([, r, m]) => `- ${r}: ${fmtNum(m)}`).join("\n");
    const linhasNota = b.criterios.map(([, r, m]) => `${r}: x/${fmtNum(m)}`).join("\n");
    return `Corrija minha resposta (${nome.toLowerCase()}${c.materia ? ", " + c.materia : ""}) de treino para a prova discursiva de Procurador do Município de Curitiba (PGM Curitiba), item a item, pelo barema do edital.

BAREMA — ${nome} (${b.max} pontos):
${linhasBarema}

Responda exatamente nesta estrutura:

NOTAS
${linhasNota}
Total: x/${b.max}
(com uma justificativa curta para cada critério)

O QUE REVISAR
- Matéria | Artigos (ex.: CPC 183; CF 37) | o que revisar
(um ponto por linha)

O QUE REESCREVER
- Trecho da minha resposta | como reescrever

ENUNCIADO:
${c.enunciado || "(sem enunciado)"}

MINHA RESPOSTA:
${c.resposta || "(sem resposta)"}`;
  }

  function lerCorrecao(texto, tipo) {
    const b = barema(tipo);
    const linhas = texto.split(/\r?\n/).map((l) => l.replace(/\*\*|__|`/g, "").trim());
    const notas = {};
    for (const l of linhas) {
      if (/^\W*total/i.test(l)) continue;
      const m = /(\d+(?:[.,]\d+)?)\s*(?:\/|de|em)\s*(\d+(?:[.,]\d+)?)/i.exec(l);
      if (!m) continue;
      for (const [k, , max] of b.criterios) {
        if (notas[k] != null) continue;
        if (!ROTULOS_REGEX[k].test(l)) continue;
        // o texto antes do número precisa conter o rótulo (evita pegar o critério na justificativa de outro)
        const antes = l.slice(0, l.search(/\d/));
        if (!ROTULOS_REGEX[k].test(antes)) continue;
        notas[k] = Math.min(max, Math.max(0, parseFloat(m[1].replace(",", "."))));
        break;
      }
    }
    // Pontos a revisar
    const revisar = [];
    let dentro = false;
    for (const l of linhas) {
      const cab = l.replace(/^#+\s*/, "").replace(/[:：]\s*$/, "");
      if (/^(\d+[.)]\s*)?o que revisar/i.test(cab) || /^revisar$/i.test(cab)) { dentro = true; continue; }
      if (dentro && (/^(\d+[.)]\s*)?(o que reescrever|reescrever|enunciado|minha resposta|notas)\b/i.test(cab) || /^#/.test(l))) { dentro = false; continue; }
      if (dentro) {
        const item = /^(?:[-•*–]|\d+[.)])\s+(.+)/.exec(l);
        if (item && !/^\(?um ponto por linha/i.test(item[1])) revisar.push(item[1].trim());
      }
    }
    return { notas, revisar };
  }

  function corrAtual() { return E.correcoes.find((c) => c.id === editando); }

  function novaCorrecao() {
    const c = { id: uid(), data: agora().data, tipo: "questao", materia: "", enunciado: "", resposta: "", correcao: "", notas: {}, revisar: [], criado: new Date().toISOString() };
    E.correcoes.push(c); salvar();
    editando = c.id; renderCorrecoes(); window.scrollTo(0, 0);
  }
  function fecharEditor() {
    const c = corrAtual();
    if (c && !c.enunciado.trim() && !c.resposta.trim() && !c.correcao.trim() && notaTotal(c) == null && !c.revisar.length) {
      E.correcoes = E.correcoes.filter((x) => x.id !== c.id); salvar();
    }
    editando = null; renderCorrecoes(); window.scrollTo(0, 0);
  }

  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); return true; }
    catch (e) {
      const ta = document.createElement("textarea");
      ta.value = texto; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, texto.length);
      let ok = false; try { ok = document.execCommand("copy"); } catch (e2) { ok = false; }
      ta.remove(); return ok;
    }
  }

  function renderCorrecoes() {
    const el = $("#aba-correcoes");
    if (editando && corrAtual()) { el.innerHTML = htmlEditor(corrAtual()); ligarEditor(); return; }
    editando = null;
    const lista = [...E.correcoes].sort((a, b) => (b.data + b.criado).localeCompare(a.data + a.criado));
    let h = `<div class="linha-botoes"><button class="btn" id="btnNova" style="flex:1">+ Nova correção</button></div>`;
    h += htmlPainel();
    h += `<div class="card"><div class="card-titulo"><h2>Minhas respostas</h2><span class="nota">${lista.length}</span></div>`;
    if (!lista.length) h += `<p class="vazio">Nenhuma resposta registrada ainda.</p>`;
    else h += `<ul class="lista-corr">${lista.map((c) => {
      const t = notaTotal(c); const pend = c.revisar.filter((r) => !r.ok).length;
      return `<li><button class="item-corr" data-abrir="${c.id}"><span style="min-width:0"><small>${esc(curta(c.data))} · ${NOME_TIPO[c.tipo]}${c.materia ? " · " + esc(c.materia) : ""}${pend ? ` · ${pend} a revisar` : ""}</small>
        <span class="resumo-enunc">${esc(c.enunciado.trim().split("\n")[0] || "(sem enunciado)")}</span></span>
        <span class="nota-num">${t == null ? "sem nota" : fmtNum(t) + "/" + barema(c.tipo).max}</span></button></li>`;
    }).join("")}</ul>`;
    h += `</div>`;
    el.innerHTML = h;
    desenharGrafico();
  }

  function htmlEditor(c) {
    const b = barema(c.tipo);
    const t = notaTotal(c);
    return `<div class="linha-botoes"><button class="btn btn-sec" id="btnVoltar">← Voltar</button></div>
    <div class="card">
      <h2>Resposta</h2>
      <div class="grade-2">
        <label>Data<input type="date" id="cData" value="${esc(c.data)}"></label>
        <label>Tipo<select id="cTipo">${Object.entries(NOME_TIPO).map(([k, v]) => `<option value="${k}" ${c.tipo === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      </div>
      <label>Matéria (opcional)<select id="cMateria"><option value="">—</option>${MATERIAS.map((m) => `<option ${c.materia === m ? "selected" : ""}>${m}</option>`).join("")}</select></label>
      <label>Enunciado<textarea id="cEnunciado" placeholder="Cole ou digite o enunciado">${esc(c.enunciado)}</textarea></label>
      <label>Minha resposta<textarea id="cResposta" class="alta" placeholder="Digite sua resposta">${esc(c.resposta)}</textarea></label>
      <div class="linha-botoes">
        <button class="btn" id="btnCopiar">Copiar para correção</button>
      </div>
      <p class="nota">Gera o texto com enunciado, resposta e barema (${b.max} pontos). Cole no chat do Claude. Tudo é salvo automaticamente.</p>
      <details class="ref" id="detTexto"><summary>Ver o texto gerado</summary><textarea id="cGerado" readonly class="alta"></textarea></details>
    </div>
    <div class="card">
      <h2>Correção</h2>
      <label>Cole aqui a correção do Claude<textarea id="cCorrecao" class="alta" placeholder="Cole a resposta do Claude">${esc(c.correcao)}</textarea></label>
      <button class="btn btn-sec" id="btnLer">Preencher notas e pontos a partir da correção</button>
      <h3>Nota por critério</h3>
      <div class="criterios">${b.criterios.map(([k, r, m]) => `<label>${r} <span>(máx. ${fmtNum(m)})</span><input type="number" inputmode="decimal" step="0.25" min="0" max="${m}" data-crit="${k}" value="${c.notas && c.notas[k] != null ? c.notas[k] : ""}"></label>`).join("")}</div>
      <div class="total"><span>Nota total</span><b id="cTotal">${t == null ? "–" : fmtNum(t)} / ${b.max}</b></div>
    </div>
    <div class="card">
      <div class="card-titulo"><h2>Pontos a revisar</h2><span class="nota">${c.revisar.filter((r) => !r.ok).length} pendente(s)</span></div>
      <div id="listaPontos">${c.revisar.length ? c.revisar.map((r) => `<div class="ponto ${r.ok ? "resolvido" : ""}">
          <button class="estado ${r.ok ? "ok" : ""}" data-estado="${r.id}" aria-label="Alternar estado">${r.ok ? "Resolvido" : "Pendente"}</button>
          <div class="ponto-texto">${esc(r.texto)}</div>
          <button class="x" data-remover="${r.id}" aria-label="Remover ponto">×</button></div>`).join("") : `<p class="vazio">Nenhum ponto ainda. Use o botão acima ou adicione abaixo.</p>`}</div>
      <div class="add-ponto"><input id="novoPonto" placeholder="Matéria | Artigos | o que revisar"><button class="btn btn-peq" id="btnAddPonto">Adicionar</button></div>
    </div>
    <div class="linha-botoes fim"><button class="btn btn-perigo btn-peq" id="btnExcluir">Excluir esta resposta</button></div>`;
  }

  function ligarEditor() {
    const c = corrAtual();
    const campos = { cData: "data", cMateria: "materia", cEnunciado: "enunciado", cResposta: "resposta", cCorrecao: "correcao" };
    Object.entries(campos).forEach(([id, k]) => $("#" + id).addEventListener("input", (e) => { c[k] = e.target.value; salvar(); }));
    $("#cTipo").addEventListener("change", (e) => { c.tipo = e.target.value; c.notas = {}; salvar(); renderCorrecoes(); });
    document.querySelectorAll("[data-crit]").forEach((inp) => inp.addEventListener("input", () => {
      const k = inp.dataset.crit; const v = num(inp.value.replace(",", "."));
      const max = barema(c.tipo).criterios.find((x) => x[0] === k)[2];
      if (v == null) delete c.notas[k]; else c.notas[k] = Math.min(max, Math.max(0, v));
      salvar();
      const t = notaTotal(c); $("#cTotal").textContent = `${t == null ? "–" : fmtNum(t)} / ${barema(c.tipo).max}`;
    }));
    $("#btnVoltar").onclick = fecharEditor;
    $("#btnCopiar").onclick = async () => {
      const txt = textoCorrecao(c);
      $("#cGerado").value = txt;
      const ok = await copiar(txt);
      if (ok) avisar("Copiado! Cole no chat do Claude.");
      else { $("#detTexto").open = true; $("#cGerado").select(); avisar("Selecione o texto e copie manualmente."); }
    };
    $("#btnLer").onclick = () => {
      if (!c.correcao.trim()) { avisar("Cole a correção primeiro."); return; }
      const r = lerCorrecao(c.correcao, c.tipo);
      const nNotas = Object.keys(r.notas).length;
      Object.assign(c.notas, r.notas);
      const existentes = new Set(c.revisar.map((x) => x.texto));
      const novos = r.revisar.filter((t) => !existentes.has(t));
      novos.forEach((t) => c.revisar.push({ id: uid(), texto: t, ok: false }));
      salvar(); renderCorrecoes();
      avisar(`${nNotas} nota(s) e ${novos.length} ponto(s) preenchidos. Confira.`);
    };
    const add = () => {
      const v = $("#novoPonto").value.trim(); if (!v) return;
      c.revisar.push({ id: uid(), texto: v, ok: false }); salvar(); renderCorrecoes();
    };
    $("#btnAddPonto").onclick = add;
    $("#novoPonto").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } });
    $("#listaPontos").addEventListener("click", (e) => {
      const est = e.target.closest("[data-estado]"), rem = e.target.closest("[data-remover]");
      if (est) { const r = c.revisar.find((x) => x.id === est.dataset.estado); r.ok = !r.ok; salvar(); renderCorrecoes(); }
      if (rem && confirm("Remover este ponto?")) { c.revisar = c.revisar.filter((x) => x.id !== rem.dataset.remover); salvar(); renderCorrecoes(); }
    });
    $("#btnExcluir").onclick = () => {
      if (!confirm("Excluir esta resposta e a correção?")) return;
      E.correcoes = E.correcoes.filter((x) => x.id !== c.id); salvar(); editando = null; renderCorrecoes();
    };
  }

  // Normaliza artigos para encontrar repetições: "art. 183 do CPC" e "CPC 183" ficam iguais quando possível
  function normArtigo(a) {
    let s = a.toLowerCase().replace(/arts?\.?|artigos?|º|°|ª/g, " ").replace(/\s+/g, " ").trim();
    const m = /^([\d.\-a-z]+?)\s+d[oa]s?\s+(.+)$/.exec(s); // "183 do cpc" -> "cpc 183"
    if (m && /\d/.test(m[1])) s = `${m[2]} ${m[1]}`;
    return s.replace(/\.$/, "");
  }

  function htmlPainel() {
    const cs = E.correcoes.filter((c) => notaTotal(c) != null);
    const todosPontos = E.correcoes.flatMap((c) => c.revisar.map((r) => ({ ...r, c })));
    const pend = todosPontos.filter((r) => !r.ok).length;
    const media = (arr) => (arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : null);
    const mq = media(cs.filter((c) => c.tipo === "questao").map(pct));
    const mp = media(cs.filter((c) => c.tipo !== "questao").map(pct));

    let h = `<div class="card"><h2>Painel</h2>
      <div class="stats">
        <div class="stat"><b>${mq == null ? "–" : Math.round(mq) + "%"}</b><span>média questões</span></div>
        <div class="stat"><b>${mp == null ? "–" : Math.round(mp) + "%"}</b><span>média parecer/peça</span></div>
        <div class="stat"><b>${pend}</b><span>pontos pendentes</span></div>
      </div>`;

    // Evolução
    h += `<h3>Evolução das notas</h3>`;
    if (cs.length < 1) h += `<p class="vazio">Registre notas para ver a evolução.</p>`;
    else {
      h += `<div class="legenda"><span><i style="background:var(--serie-1)"></i>Questões (de 15)</span><span><i style="background:var(--serie-2)"></i>Parecer/peça (de 55)</span><span><i style="background:#b9a5ae;height:0;border-top:2px dashed #b9a5ae"></i>60%</span></div>
        <div class="grafico" id="grafico"></div>
        <details class="ref"><summary>Ver em tabela</summary><div class="tab-scroll"><table class="tab"><thead><tr><th>Data</th><th>Tipo</th><th>Nota</th><th>%</th></tr></thead><tbody>
        ${[...cs].sort((a, b) => a.data.localeCompare(b.data)).map((c) => `<tr><td>${ddmm(c.data)}</td><td>${NOME_TIPO[c.tipo]}${c.materia ? " · " + esc(c.materia) : ""}</td><td>${fmtNum(notaTotal(c))}/${barema(c.tipo).max}</td><td>${Math.round(pct(c))}%</td></tr>`).join("")}
        </tbody></table></div></details>`;
    }

    // Critérios
    const blocoCrit = (titulo, lista, bar) => {
      if (!lista.length) return "";
      const linhas = bar.criterios.map(([k, r, m]) => {
        const v = lista.map((c) => num(c.notas[k])).filter((x) => x != null);
        return { r, p: v.length ? (media(v) / m) * 100 : null };
      }).filter((x) => x.p != null).sort((a, b) => a.p - b.p);
      return `<div style="margin-top:10px"><div class="nota"><b>${titulo}</b> (${lista.length})</div>${linhas.map((x) => `<div class="barra-crit"><span>${x.r}</span><span class="trilho"><i style="width:${x.p}%"></i></span><b>${Math.round(x.p)}%</b></div>`).join("")}</div>`;
    };
    const crQ = blocoCrit("Questões", cs.filter((c) => c.tipo === "questao"), BAREMAS.questao);
    const crP = blocoCrit("Parecer e peça", cs.filter((c) => c.tipo !== "questao"), BAREMAS.peca55);
    if (crQ || crP) h += `<h3 style="margin-top:16px">Aproveitamento por critério</h3><p class="nota">Do menor para o maior: onde você mais perde pontos aparece primeiro.</p>${crQ}${crP}`;

    // Erros que se repetem
    const contMat = {}, contArt = {}, rotArt = {};
    todosPontos.forEach((p) => {
      const partes = p.texto.split("|").map((s) => s.trim());
      const mat = (partes.length > 1 ? partes[0] : p.c.materia) || "";
      if (mat) { const k = mat.toLowerCase(); contMat[k] = contMat[k] || { r: mat, n: 0, pend: 0 }; contMat[k].n++; if (!p.ok) contMat[k].pend++; }
      if (partes.length > 2 || (partes.length === 2 && /\d/.test(partes[1]))) {
        partes[1].split(/[;,]/).map((a) => a.trim()).filter((a) => /\d/.test(a)).forEach((a) => {
          const k = normArtigo(a); contArt[k] = (contArt[k] || 0) + 1; rotArt[k] = rotArt[k] || a;
        });
      }
    });
    const mats = Object.values(contMat).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n);
    const arts = Object.entries(contArt).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
    h += `<h3 style="margin-top:16px">Erros que se repetem</h3>`;
    if (!mats.length && !arts.length) h += `<p class="vazio">Ainda sem repetições. Elas aparecem quando a mesma matéria ou artigo volta nos pontos a revisar.</p>`;
    if (mats.length) h += `<p class="nota">Matérias</p><div class="repete">${mats.map((x) => `<span>${esc(x.r)} <b>${x.n}×</b>${x.pend ? ` · ${x.pend} pendente(s)` : ""}</span>`).join("")}</div>`;
    if (arts.length) h += `<p class="nota" style="margin-top:8px">Artigos</p><div class="repete">${arts.map(([k, n]) => `<span>${esc(rotArt[k])} <b>${n}×</b></span>`).join("")}</div>`;

    // Pendentes
    const pendentes = todosPontos.filter((r) => !r.ok);
    if (pendentes.length) {
      h += `<details class="ref" style="margin-top:12px"><summary>Todos os pontos pendentes (${pendentes.length})</summary>
        ${pendentes.map((p) => `<div class="ponto"><button class="estado" data-pend="${p.c.id}|${p.id}">Pendente</button><div class="ponto-texto">${esc(p.texto)}<br><small class="muted">${ddmm(p.c.data)} · ${NOME_TIPO[p.c.tipo]}</small></div></div>`).join("")}
      </details>`;
    }
    h += `</div>`;
    return h;
  }

  function desenharGrafico() {
    const alvo = $("#grafico"); if (!alvo) return;
    const cs = E.correcoes.filter((c) => notaTotal(c) != null).sort((a, b) => (a.data + a.criado).localeCompare(b.data + b.criado));
    const W = Math.max(280, alvo.clientWidth || 320), H = 200, m = { t: 12, r: 12, b: 26, l: 34 };
    const datas = cs.map((c) => utc(c.data));
    let x0 = Math.min(...datas, utc(INICIO)), x1 = Math.max(...datas, utc(PROVA));
    const X = (d) => m.l + ((d - x0) / (x1 - x0 || 1)) * (W - m.l - m.r);
    const Y = (p) => m.t + (1 - p / 100) * (H - m.t - m.b);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução das notas em porcentagem">`;
    [0, 25, 50, 75, 100].forEach((p) => {
      s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(p)}" y2="${Y(p)}" stroke="#f3e3ea" stroke-width="1"/>
        <text x="${m.l - 6}" y="${Y(p) + 4}" font-size="11" text-anchor="end" fill="#76606b">${p}%</text>`;
    });
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(60)}" y2="${Y(60)}" stroke="#b9a5ae" stroke-width="1.5" stroke-dasharray="4 4"/>`;
    // eixo x: marcas mensais/semanais
    const marcas = ["2026-12-15", "2027-01-01", "2027-01-15", "2027-01-31"];
    marcas.forEach((d) => { s += `<text x="${X(utc(d))}" y="${H - 6}" font-size="11" text-anchor="middle" fill="#76606b">${ddmm(d)}</text>`; });
    const series = [["questao", "var(--serie-1)", "#257de0"], ["peca", "var(--serie-2)", "#f47230"]];
    const pontos = [];
    series.forEach(([k, , cor]) => {
      const ps = cs.filter((c) => (k === "questao" ? c.tipo === "questao" : c.tipo !== "questao")).map((c) => ({ c, x: X(utc(c.data)), y: Y(pct(c)), cor }));
      if (ps.length > 1) s += `<polyline fill="none" stroke="${cor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${ps.map((p) => p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ")}"/>`;
      ps.forEach((p) => { s += `<circle cx="${p.x}" cy="${p.y}" r="4.5" fill="${cor}" stroke="#fff" stroke-width="2"/>`; pontos.push(p); });
    });
    s += `<rect x="0" y="0" width="${W}" height="${H}" fill="transparent" id="gArea"/></svg><div class="dica" id="gDica" hidden></div>`;
    alvo.innerHTML = s;
    const dica = $("#gDica"), svg = alvo.querySelector("svg");
    const mostrar = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * W, py = ((ev.clientY - r.top) / r.height) * H;
      let melhor = null, dm = Infinity;
      pontos.forEach((p) => { const d = Math.hypot(p.x - px, (p.y - py) * 0.5); if (d < dm) { dm = d; melhor = p; } });
      if (!melhor || dm > 40) { dica.hidden = true; return; }
      dica.hidden = false;
      dica.style.left = (melhor.x / W) * r.width + "px"; dica.style.top = (melhor.y / H) * r.height + "px";
      const c = melhor.c;
      dica.innerHTML = `<b>${ddmm(c.data)}</b> · ${NOME_TIPO[c.tipo]}${c.materia ? " · " + esc(c.materia) : ""}<br>${fmtNum(notaTotal(c))}/${barema(c.tipo).max} (${Math.round(pct(c))}%)`;
    };
    svg.addEventListener("pointermove", mostrar);
    svg.addEventListener("pointerdown", mostrar);
    svg.addEventListener("pointerleave", () => (dica.hidden = true));
  }

  // ---------- Navegação ----------
  const ABAS = ["hoje", "cronograma", "correcoes"];
  function abaAtual() { const h = location.hash.replace("#", ""); return ABAS.includes(h) ? h : "hoje"; }
  function mostrarAba() {
    const a = abaAtual();
    ABAS.forEach((x) => ($("#aba-" + x).hidden = x !== a));
    document.querySelectorAll("nav.abas a").forEach((l) => l.setAttribute("aria-current", l.dataset.aba === a ? "page" : "false"));
    if (a === "cronograma") {
      renderCronograma();
      const hoje = document.getElementById("d-" + agora().data);
      if (hoje && !mostrarAba.rolou) { mostrarAba.rolou = true; setTimeout(() => hoje.scrollIntoView({ block: "center" }), 50); }
    }
    if (a === "correcoes") renderCorrecoes();
    if (a === "hoje") renderHoje();
  }
  function renderTudo() {
    renderHoje();
    if (abaAtual() === "cronograma") renderCronograma();
    if (abaAtual() === "correcoes" && !editando) renderCorrecoes();
  }

  // Cliques globais
  document.addEventListener("click", (e) => {
    const f = e.target.closest("[data-feito]");
    if (f) { const id = f.dataset.feito; const v = !feito(id); alternar(id, v); if (v) avisar("Bloco marcado como feito ✓"); return; }
    const mk = e.target.closest("[data-marca]");
    if (mk) { e.preventDefault(); alternar(mk.dataset.marca); return; }
    const tm = e.target.closest("[data-timer]");
    if (tm) {
      const b = TODOS_BLOCOS().find((x) => x.id === tm.dataset.timer);
      if (b) { timerDefinir(`${b.tipo}: ${b.titulo}`, b.dur, true); if (abaAtual() === "hoje") setTimeout(() => $("#cronoVisor") && $("#cronoVisor").scrollIntoView({ block: "center", behavior: "smooth" }), 30); }
      return;
    }
    const pr = e.target.closest("[data-preset]");
    if (pr) { const m = +pr.dataset.preset; timerDefinir(pr.textContent, m, false); return; }
    if (e.target.closest("#tPlay")) { timerAlternar(); return; }
    if (e.target.closest("#tZerar")) { timerZerar(); return; }
    if (e.target.closest("#btnNova")) { novaCorrecao(); return; }
    const ab = e.target.closest("[data-abrir]");
    if (ab) { editando = ab.dataset.abrir; renderCorrecoes(); window.scrollTo(0, 0); return; }
    const pd = e.target.closest("[data-pend]");
    if (pd) {
      const [cid, pid] = pd.dataset.pend.split("|");
      const c = E.correcoes.find((x) => x.id === cid); const r = c && c.revisar.find((x) => x.id === pid);
      if (r) { r.ok = true; salvar(); renderCorrecoes(); avisar("Marcado como resolvido ✓"); }
    }
  });

  // Ajustes e backup
  const dlg = $("#dlgAjustes");
  $("#btnAjustes").onclick = () => {
    $("#ajManha").value = E.ajustes.manha; $("#ajNoite").value = E.ajustes.noite; $("#ajSimulado").value = E.ajustes.simulado;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  };
  [["ajManha", "manha"], ["ajNoite", "noite"], ["ajSimulado", "simulado"]].forEach(([id, k]) =>
    $("#" + id).addEventListener("change", (e) => { if (/^\d{2}:\d{2}$/.test(e.target.value)) { E.ajustes[k] = e.target.value; salvar(); renderTudo(); } }));
  $("#btnExportar").onclick = () => {
    const blob = new Blob([JSON.stringify({ app: "estudos-pgm", exportado: new Date().toISOString(), dados: E }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `backup-estudos-pgm-${agora().data}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    avisar("Backup exportado.");
  };
  $("#btnImportar").onclick = () => $("#arqImportar").click();
  $("#arqImportar").addEventListener("change", async (e) => {
    const arq = e.target.files[0]; e.target.value = "";
    if (!arq) return;
    try {
      const j = JSON.parse(await arq.text());
      const d = j && j.dados ? j.dados : j;
      if (!d || typeof d !== "object" || !("feitos" in d || "correcoes" in d)) throw new Error("formato");
      if (!confirm("Importar este backup? Os dados atuais deste navegador serão substituídos.")) return;
      localStorage.setItem(CHAVE, JSON.stringify(d));
      E = carregar(); editando = null; salvar();
      mostrarAba(); avisar("Backup importado ✓");
    } catch (err) { avisar("Arquivo inválido. Escolha um backup exportado por este site."); }
  });

  window.addEventListener("hashchange", () => { mostrarAba(); window.scrollTo(0, 0); });
  window.addEventListener("resize", () => { if (abaAtual() === "correcoes" && !editando) desenharGrafico(); });
  window.addEventListener("storage", (e) => { if (e.key === CHAVE) { E = carregar(); renderTudo(); } });

  // Relógio: visor a cada segundo; tela "Hoje" a cada minuto
  let ultimoMin = null;
  setInterval(() => {
    atualizarVisorTimer();
    const n = agora(); const k = n.data + n.min;
    if (k !== ultimoMin) { ultimoMin = k; renderHoje(); }
  }, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) renderTudo(); });

  mostrarAba();
})();
