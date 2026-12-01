// 《검은 장부》 화면. 코어(Runner)가 돌려주는 사건을 받아 그린다.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);
  const SAVE_KEY = "blackLedger.save.v1";
  const END_KEY = "blackLedger.endings.v1";
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 불가 환경 */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* 무시 */ } },
  };

  // ---------- 그림 ----------
  // jpg를 먼저 찾는다(404 왕복을 줄임). 한 번 찾은 그림은 디코딩까지 끝내 두고, 시작하자마자 전부 미리 불러온다.
  const EXT = ["jpg", "png", "webp"];
  const found = {}; // name -> url | false
  const held = {};  // name -> Image (메모리에 붙들어 두어 캐시에서 밀리지 않게)
  const inflight = {};
  function resolveImage(name) {
    if (name in found) return Promise.resolve(found[name]);
    if (inflight[name]) return inflight[name];
    inflight[name] = new Promise((res) => {
      let k = 0;
      const tryNext = () => {
        if (k >= EXT.length) { found[name] = false; return res(false); }
        const url = "img/" + name + "." + EXT[k++];
        const im = new Image();
        im.onload = () => {
          held[name] = im;
          const done = () => { found[name] = url; res(url); };
          if (im.decode) im.decode().then(done, done); else done();
        };
        im.onerror = tryNext;
        im.src = url;
      };
      tryNext();
    });
    return inflight[name];
  }
  const FIRST = ["cg_title", "bg_interrogation", "char_gotaesu", "char_kangdohyeon", "char_seomyeongcheol",
    "bg_office", "char_yunharin", "bg_reservoir", "char_munjeongwoo", "bg_home", "bg_meeting", "bg_car", "char_choiyuna"];
  function preloadAll() {
    const all = new Set(FIRST);
    Object.values(SCENE_BG).forEach((n) => all.add(n));
    Object.values(SPEAKER_ART).forEach((n) => all.add(n));
    Object.keys(ASSET_INFO).forEach((n) => all.add(n));
    const queue = Array.from(all);
    let running = 0;
    const pump = () => {
      while (running < 3 && queue.length) {
        const n = queue.shift();
        if (n in found) continue;
        running++;
        resolveImage(n).then(() => { running--; pump(); });
      }
    };
    pump();
  }
  preloadAll();
  function paint(el, name, kind) {
    el.dataset.name = name || "";
    el.innerHTML = "";
    el.style.backgroundImage = "";
    el.classList.remove("placeholder");
    if (!name) return;
    if (found[name]) { el.style.backgroundImage = `url("${found[name]}")`; return; }
    resolveImage(name).then((url) => {
      if (el.dataset.name !== name) return;
      if (url) { el.style.backgroundImage = `url("${url}")`; return; }
      el.classList.add("placeholder");
      const tag = document.createElement("span");
      tag.className = "ph-tag";
      tag.textContent = `${ASSET_INFO[name] || ""}  ·  ${name}`;
      el.appendChild(tag);
      if (kind === "portrait") {
        const sil = document.createElement("span");
        sil.className = "ph-sil";
        el.prepend(sil);
      }
    });
  }

  // ---------- 잡은 범인 집계 ----------
  // 구속이 확정될 때마다 +1. Firebase(Firestore)의 stats/black-ledger 문서 하나를 모든 플레이어가 함께 올린다.
  // 서버에 닿지 않으면(오프라인·막힌 환경) 이 기기의 누적을 대신 보여 준다. 숫자 쓰기는 '+1'만 규칙으로 허용된다.
  const FB = { project: "seryn-onboarding", key: "AIzaSyA8-MGweBNch69FOFpxgpK2CxsLuvaIfl4", doc: "stats/black-ledger" };
  const FB_BASE = "https://firestore.googleapis.com/v1/projects/" + FB.project + "/databases/(default)";
  const CAUGHT_KEY = "blackLedger.caught.v1";
  const caught = { local: Math.max(0, parseInt((store.get(CAUGHT_KEY) || {}).n, 10) || 0), shared: null, shown: null };
  function renderCaught() {
    const n = caught.shared !== null ? caught.shared : caught.local;
    const el = $("caughtN");
    if (!el) return;
    if (caught.shown !== null && n > caught.shown && !reduceMotion) { el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); }
    caught.shown = n;
    el.textContent = String(n);
  }
  async function fetchSharedCaught() {
    try {
      const r = await fetch(FB_BASE + "/documents/" + FB.doc + "?key=" + FB.key);
      if (!r.ok) return;
      const j = await r.json();
      const v = Math.floor(Number(j && j.fields && j.fields.n && j.fields.n.integerValue));
      if (Number.isFinite(v) && v >= 0) { caught.shared = Math.max(v, caught.shared || 0); renderCaught(); }
    } catch (e) { /* 서버에 닿지 않음: 이 기기 숫자를 그대로 보여 준다 */ }
  }
  function initSharedCaught() {
    fetchSharedCaught();
    setInterval(() => { if (!document.hidden) fetchSharedCaught(); }, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) fetchSharedCaught(); });
  }
  function countArrest() {
    caught.local += 1;
    store.set(CAUGHT_KEY, { n: caught.local });
    if (caught.shared !== null) caught.shared += 1;
    renderCaught();
    // 서버 값에 +1 (동시에 여러 명이 올려도 서버가 더해 준다)
    fetch(FB_BASE + "/documents:commit?key=" + FB.key, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ writes: [{ transform: {
        document: "projects/" + FB.project + "/databases/(default)/documents/" + FB.doc,
        fieldTransforms: [{ fieldPath: "n", increment: { integerValue: "1" } }],
      } }] }),
    }).then((r) => { if (r.ok) fetchSharedCaught(); }).catch(() => { /* 쓰기 실패: 이 기기 숫자만 올라간다 */ });
  }

  // ---------- 상태 ----------
  let runner = null;
  let typing = null; // {full, el, timer}
  let waitingClick = false;
  let curPlace = "";
  let log = [];
  let lastSay = null;
  let lastLine = null;

  function setPlace(t) { curPlace = t; $("place").textContent = t; }
  function show(id, on) { $(id).classList.toggle("hidden", !on); }

  function setBg(name) {
    if (($("bg").dataset.name || "") !== (name || "")) {
      const el = $("bg"); el.classList.remove("fadein"); void el.offsetWidth; el.classList.add("fadein");
    }
    paint($("bg"), name || "", "bg");
    $("bg").classList.toggle("empty", !name);
  }
  function setCg(name) {
    show("cg", !!name);
    paint($("cg"), name || "", "cg");
  }
  function setPortrait(who) {
    const art = SPEAKER_ART[who];
    const el = $("portrait");
    const back = $("portraitBack");
    if (!art) { el.classList.add("hidden"); back.classList.add("hidden"); el.dataset.name = ""; return; }
    el.classList.remove("hidden"); back.classList.remove("hidden");
    el.classList.toggle("me", who === "나");
    if (el.dataset.name !== art) paint(el, art, "portrait");
  }

  function placeTitle(id, title) {
    if (/^D\d-R\d/.test(id)) return "다음 날 아침";
    if (/^E\d/.test(id)) return "";
    return title;
  }

  // ---------- 진행 ----------
  function start(save) {
    show("title", false);
    show("topbar", true);
    show("panel", true);
    log = save && save.log ? save.log : [];
    runner = new Runner(save || null);
    runner.onArrest = () => countArrest();
    runner.onSave = (snap) => { snap.log = log.slice(-150); snap.place = curPlace; store.set(SAVE_KEY, snap); };
    if (save && save.place) setPlace(save.place);
    if (!save) runner.onSave(runner.snapshot(false));
    pump();
  }

  function pump() {
    clearInteract();
    for (;;) {
      const e = runner.next();
      switch (e.type) {
        case "chapter": return showChapter(e);
        case "scene": {
          const bgName = SCENE_BG[e.id];
          if (bgName !== undefined || SCENES[e.id].title) setBg(bgName || null);
          setCg(null);
          const t = placeTitle(e.id, e.title);
          if (t) setPlace(t);
          continue;
        }
        case "afterWork": setBg("bg_home"); setCg(null); setPlace("퇴근 후"); continue;
        case "bg": setBg(e.name); continue;
        case "cg": setCg(e.name); continue;
        case "toast": toast(e.kind, e.text); continue;
        case "text": return showText(e.line);
        case "note": return showNote(e);
        case "table": return showTable(e);
        case "ledgerNames": return showLedgerNames(e);
        case "choice": return showChoice(e);
        case "hub": return showHub(e);
        case "rebut": return showRebut(e);
        case "input": return showInput(e);
        case "notebook": return showNotebook(e);
        case "end": return showEnd(e);
        default: throw new Error("모르는 사건 " + e.type);
      }
    }
  }

  // ---------- 글 ----------
  function showText(line) {
    $("panel").classList.remove("asking");
    if (line.t === "quote") return showQuote(line.text);
    const who = line.t === "say" ? line.who : "";
    $("speaker").textContent = who;
    $("panel").classList.toggle("narration", !who);
    $("panel").classList.toggle("me", who === "나");
    setPortrait(who);
    log.push(who ? { who, text: line.text } : { text: line.text });
    lastLine = { who, text: line.text };
    if (who && who !== "나") lastSay = { who, text: line.text };
    typeOut(line.text, $("text"));
  }
  function typeOut(full, el) {
    stopTyping();
    waitingClick = true;
    $("nextMark").classList.remove("on");
    if (reduceMotion) { el.textContent = full; $("nextMark").classList.add("on"); return; }
    let i = 0;
    el.textContent = "";
    typing = { full, el, timer: setInterval(() => {
      i += 1;
      el.textContent = full.slice(0, i);
      if (i >= full.length) { stopTyping(); $("nextMark").classList.add("on"); }
    }, 28) };
  }
  function stopTyping() { if (typing) { clearInterval(typing.timer); typing.el.textContent = typing.full; typing = null; } }

  function advance() {
    if (!waitingClick) return;
    if (typing) { stopTyping(); $("nextMark").classList.add("on"); return; }
    waitingClick = false;
    pump();
  }

  // ---------- 종이 ----------
  function openPaper(html, cls) {
    const p = $("paper");
    p.className = cls;
    p.innerHTML = html;
    show("paperWrap", true);
    waitingClick = true;
    paperOpen = true;
    $("paperWrap").focus();
  }
  let paperOpen = false;
  function closePaper() {
    paperOpen = false;
    show("paperWrap", false);
    setCg(runner.visual.cg);
    waitingClick = false;
    pump();
  }
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function paras(t) { return t.split(/\n\n+/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join(""); }

  function showNote(e) {
    setCg("cg_ledger_page");
    log.push({ text: "〈수첩 종이 " + e.page + "쪽〉 " + e.text });
    openPaper(`<div class="lines">${paras(e.text.replace(". ", ".\n"))}</div><span class="pageNo">${e.page}</span>`, "ledger" + (e.written ? " fresh" : ""));
  }
  function showQuote(text) {
    log.push({ text });
    const isArticle = text.includes("\n");
    if (isArticle) {
      const [head, ...rest] = text.split(/\n\n/);
      openPaper(`<h2>${esc(head)}</h2>${paras(rest.join("\n\n"))}`, "article");
    } else {
      openPaper(`<div class="lines">${paras(text)}</div>`, "ledger letter");
    }
  }
  function showLedgerNames(e) {
    openPaper(`<div class="lines">${e.names.map((nm) => `<p>${esc(nm)}<small>보류. 출소일 확인.</small></p>`).join("")}</div>`, "ledger names");
  }

  // ---------- 표 ----------
  function showTable(e) {
    const el = $("interact");
    $("text").textContent = "";
    $("speaker").textContent = "";
    const tbl = document.createElement("table");
    tbl.className = "board";
    tbl.innerHTML = `<thead><tr>${e.head.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody></tbody>`;
    el.appendChild(tbl);
    const body = tbl.querySelector("tbody");
    let k = 0;
    const addRow = () => {
      const r = e.rows[k++];
      const tr = document.createElement("tr");
      tr.innerHTML = r.map((c) => `<td>${esc(c)}</td>`).join("");
      body.appendChild(tr);
      log.push({ text: r.join(" / ") });
      if (k < e.rows.length) setTimeout(addRow, reduceMotion ? 0 : 650);
      else { waitingClick = true; $("nextMark").classList.add("on"); }
    };
    waitingClick = false;
    addRow();
  }

  // ---------- 선택 ----------
  function clearInteract() { $("interact").innerHTML = ""; $("panel").classList.remove("asking", "context", "shake"); $("nextMark").classList.remove("on"); }
  function askMode(prompt) {
    $("panel").classList.add("asking");
    $("speaker").textContent = "";
    $("text").textContent = prompt || "";
    setPortrait(null);
    waitingClick = false;
  }
  function btn(label, onClick, cls) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "opt" + (cls ? " " + cls : "");
    b.innerHTML = label;
    b.addEventListener("click", (ev) => { ev.stopPropagation(); onClick(); });
    $("interact").appendChild(b);
    return b;
  }
  function focusFirst() { const b = $("interact").querySelector("button:not([disabled]), input, select"); if (b) b.focus(); }

  function showChoice(e) {
    askMode("");
    if (lastLine) { $("speaker").textContent = lastLine.who || ""; $("text").textContent = lastLine.text; $("panel").classList.add("context"); }
    e.options.forEach((o, i) => {
      const label = esc(o.label) + (o.locked && o.lockedNote ? `<small>${esc(o.lockedNote)}</small>` : "");
      btn(label, () => { log.push({ text: "▶ " + o.label }); runner.choose(i); pump(); }, o.locked ? "locked" : "");
    });
    focusFirst();
  }

  function dots(left, total) {
    return `<span class="dots" aria-label="${left}/${total}">${"●".repeat(left)}${"○".repeat(total - left)}</span>`;
  }
  function header(title, left, total) {
    const h = document.createElement("p");
    h.className = "askHead";
    h.innerHTML = `<span>${esc(title)}</span>${dots(left, total)}<span class="count">${left} / ${total}</span>`;
    $("interact").appendChild(h);
  }
  function showHub(e) {
    askMode("");
    $("text").textContent = "";
    header("남은 방문", e.max - e.used, e.max);
    e.all.forEach((p) => {
      if (p.visited) {
        const b = btn(`${esc(p.label)}<small>다녀옴</small>`, () => {}, "done");
        b.disabled = true;
        return;
      }
      btn(esc(p.label), () => { log.push({ text: "▶ " + p.label }); runner.visit(p.to); pump(); });
    });
    focusFirst();
  }

  function showRebut(e) {
    askMode("");
    if (lastSay) {
      $("speaker").textContent = lastSay.who;
      $("text").textContent = lastSay.text;
      setPortrait(lastSay.who);
      $("panel").classList.add("context");
    }
    header("이 말을 깨뜨릴 것을 내민다", 2 - e.tries, 2);
    e.shown.forEach((it) => {
      const b = btn(esc(it.name), () => {
        if (busy) return;
        busy = true;
        log.push({ text: "▶ 내민 것: " + it.name });
        const ok = runner.isCorrect(it.name);
        b.classList.add(ok ? "hit" : "miss");
        if (!ok) { $("panel").classList.remove("shake"); void $("panel").offsetWidth; $("panel").classList.add("shake"); }
        setTimeout(() => { busy = false; runner.present(it.name); pump(); }, reduceMotion ? 0 : (ok ? 700 : 450));
      }, it.tried ? "tried" : "");
      if (it.tried) b.disabled = true;
    });
    focusFirst();
  }
  let busy = false;

  function showInput(e) {
    askMode("");
    if (lastSay) { $("speaker").textContent = lastSay.who; $("text").textContent = lastSay.text; $("panel").classList.add("context"); }
    header("기회", 2 - e.tries, 2);
    const f = document.createElement("form");
    f.className = "answer";
    f.innerHTML = `<label for="ans">${esc(e.cfg.prompt)}</label><div class="row"><input id="ans" autocomplete="off" spellcheck="false" placeholder="${e.cfg.kind === "time" ? "00:00" : "수첩에 적어 둔 것"}"><button type="submit">말한다</button></div>`;
    f.addEventListener("click", (ev) => ev.stopPropagation());
    f.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const v = f.querySelector("input").value;
      if (!v.trim()) return;
      log.push({ text: "▶ 입력: " + v });
      runner.submit(v); pump();
    });
    $("interact").appendChild(f);
    f.querySelector("input").focus();
  }

  function showNotebook(e) {
    askMode(`찢긴 쪽마다 맞는 업무 일지 줄을 고른다. 기회 ${2 - e.tries}번.`);
    const f = document.createElement("form");
    f.className = "match";
    const opts = e.cfg.log.map((l, i) => `<option value="${i}">${esc(l[0])}  ${esc(l[1])}</option>`).join("");
    f.innerHTML = e.cfg.pages.map((p, i) => `<label><span>${esc(p[0])} ${esc(p[1])}<small>찢긴 날짜 ${esc(p[2])}</small></span><select name="p${i}"><option value="">고르기</option>${opts}</select></label>`).join("") + `<button type="submit">맞춰 본다</button>`;
    f.addEventListener("click", (ev) => ev.stopPropagation());
    f.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const arr = e.cfg.pages.map((_, i) => f.querySelector(`[name=p${i}]`).value);
      if (arr.some((v) => v === "")) return;
      runner.submitNotebook(arr.map(Number)); pump();
    });
    $("interact").appendChild(f);
    focusFirst();
  }

  // ---------- 알림 ----------
  const TOAST = { ev: "증거 확보", decisive: "결정적 증거", info: "단서", trace: "수사 메모" };
  function toast(kind, text) {
    log.push({ text: `〔${TOAST[kind]}〕 ${text}` });
    const d = document.createElement("div");
    d.className = "toast " + kind;
    d.innerHTML = `<b>${TOAST[kind]}</b><span>${esc(text)}</span>${curPlace ? `<i>${esc(curPlace)}</i>` : ""}`;
    d.addEventListener("click", (ev) => { ev.stopPropagation(); openDrawer(notebookHtml()); });
    $("toasts").appendChild(d);
    setTimeout(() => d.classList.add("out"), 3600);
    setTimeout(() => d.remove(), 4200);
  }

  // ---------- 장 제목·엔딩 ----------
  function showChapter(e) {
    const c = $("card");
    c.className = "chapter";
    c.innerHTML = `<p class="label">${esc(e.label)}</p><h2>${esc(e.title)}</h2><p class="hint">눌러서 시작</p>`;
    waitingClick = false;
    chapterOpen = true;
    c.focus && c.focus();
  }
  let chapterOpen = false;
  function closeChapter() { chapterOpen = false; $("card").className = "hidden"; pump(); }

  function showEnd(e) {
    const seen = store.get(END_KEY) || [];
    if (!seen.includes(e.num)) seen.push(e.num);
    store.set(END_KEY, seen);
    store.del(SAVE_KEY);
    const c = $("card");
    c.className = "ending";
    c.innerHTML = `<p class="label">END ${e.num}</p><h2>${esc(e.title)}</h2><p class="seen">본 엔딩 ${seen.length} / 3</p>`;
    const b = document.createElement("button");
    b.type = "button"; b.textContent = "처음 화면으로";
    b.addEventListener("click", (ev) => { ev.stopPropagation(); toTitle(); });
    c.appendChild(b);
    b.focus();
  }

  // ---------- 수첩·기록 ----------
  function openDrawer(html) {
    $("drawerBody").innerHTML = html;
    $("drawer").classList.toggle("paperish", html.includes('class="nb"'));
    show("drawer", true);
    $("drawerClose").focus();
  }
  function notebookHtml() {
    const s = runner.s;
    const li = (arr) => arr.length ? `<ul>${arr.map((x) => `<li>${x}</li>`).join("")}</ul>` : `<p class="empty">아직 없다.</p>`;
    const today = s.day.n ? `<h3>${s.day.n}일차 · ${esc(s.day.target)}</h3>
      <h4>증거</h4>${li(s.day.ev.map((e) => esc(e.name) + (e.decisive ? ` <em>결정적</em>` : "")))}
      <h4>단서</h4>${li(s.day.info.map(esc))}` : `<h3>아직 조사 전</h3>`;
    const days = [1, 2, 3].filter((d) => s.days[d] && s.days[d].result).map((d) => `${d}일차 ${esc(s.days[d].target)} <em class="${s.days[d].result}">${s.days[d].result === "arrest" ? "구속" : "석방"}</em>`);
    const pages = (s.ledgerPages || []).map((p) => `<span class="pg">${p.page}쪽</span> ${esc(p.text)}`);
    return `<div class="nb"><h2>수사 수첩</h2>${today}<h4>지난 날</h4>${li(days)}<h4>현장의 종이</h4>${li(pages)}<h4>수사 메모</h4>${li(s.notes.map(esc))}</div>`;
  }
  function logHtml() {
    return `<h2>기록</h2><div class="log">${log.slice(-120).map((l) => l.who ? `<p><b>${esc(l.who)}</b> ${esc(l.text)}</p>` : `<p>${esc(l.text)}</p>`).join("")}</div>`;
  }

  // ---------- 타이틀 ----------
  function toTitle() {
    stopTyping();
    show("drawer", false); show("paperWrap", false); paperOpen = false; chapterOpen = false;
    $("card").className = "hidden";
    show("topbar", false); show("panel", false); setPortrait(null); setCg(null);
    show("title", true);
    paint($("titleArt"), "cg_title", "cg");
    const save = store.get(SAVE_KEY);
    show("btnContinue", !!(save && save.state));
    const seen = store.get(END_KEY) || [];
    $("endingCount").textContent = seen.length ? `본 엔딩 ${seen.length} / 3` : "";
    (save ? $("btnContinue") : $("btnNew")).focus();
  }

  // ---------- 입력 연결 ----------
  $("btnNew").addEventListener("click", () => {
    if (store.get(SAVE_KEY)) { openConfirm(); return; }
    startNew();
  });
  function startNew() { store.del(SAVE_KEY); start(null); }
  // 이어하던 기록이 있을 때만 경고창을 띄운다. 기본 선택은 '취소'.
  function openConfirm() { show("confirmWrap", true); $("confirmCancel").focus(); }
  function closeConfirm() { show("confirmWrap", false); $("btnNew").focus(); }
  $("confirmCancel").addEventListener("click", closeConfirm);
  $("confirmWrap").addEventListener("click", (ev) => { if (ev.target === $("confirmWrap")) closeConfirm(); });
  $("confirmOk").addEventListener("click", () => { show("confirmWrap", false); startNew(); });
  $("btnContinue").addEventListener("click", () => start(store.get(SAVE_KEY)));
  $("btnMenu").addEventListener("click", (ev) => { ev.stopPropagation(); toTitle(); });
  $("btnNotebook").addEventListener("click", (ev) => { ev.stopPropagation(); openDrawer(notebookHtml()); });
  $("btnLog").addEventListener("click", (ev) => { ev.stopPropagation(); openDrawer(logHtml()); const lg = $("drawerBody").querySelector(".log"); if (lg) lg.scrollTop = lg.scrollHeight; });
  $("drawerClose").addEventListener("click", (ev) => { ev.stopPropagation(); show("drawer", false); });
  $("drawer").addEventListener("click", (ev) => ev.stopPropagation());
  $("paperWrap").addEventListener("click", (ev) => { ev.stopPropagation(); closePaper(); });
  $("card").addEventListener("click", () => { if (chapterOpen) closeChapter(); });
  $("app").addEventListener("click", () => {
    if (!runner || !$("title").classList.contains("hidden")) return;
    if (chapterOpen || paperOpen) return;
    advance();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !$("confirmWrap").classList.contains("hidden")) { closeConfirm(); return; }
    if (ev.key === "Escape" && !$("drawer").classList.contains("hidden")) { show("drawer", false); return; }
    if (ev.key !== "Enter" && ev.key !== " ") return;
    const tag = (ev.target && ev.target.tagName) || "";
    if (["INPUT", "SELECT", "BUTTON", "TEXTAREA"].includes(tag)) return;
    if (!$("title").classList.contains("hidden") || !$("drawer").classList.contains("hidden") || !$("confirmWrap").classList.contains("hidden")) return;
    ev.preventDefault();
    if (chapterOpen) return closeChapter();
    if (paperOpen) return closePaper();
    advance();
  });

  renderCaught();
  initSharedCaught();
  toTitle();
})();
