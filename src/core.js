// 《검은 장부》 엔진 코어: 장면 데이터 정의 + 진행기(Runner). 화면과 분리되어 자동 검증에도 쓴다.
"use strict";

const SCENES = {};
const ORDER = [];

function scene(id, title, lines) {
  if (SCENES[id]) throw new Error("중복 장면: " + id);
  SCENES[id] = { id, title, lines };
  ORDER.push(id);
}

// ---- 줄(line) 만들기 ----
const n = (text) => ({ t: "n", text });
const say = (who, text) => ({ t: "say", who, text });
const quote = (text) => ({ t: "quote", text });
const note = (text, opt) => ({ t: "note", text, written: !!(opt && opt.written) });
const when = (cond, ...lines) => ({ t: "when", cond, lines });
const go = (target) => ({ t: "go", target });
const choice = (opts) => ({ t: "choice", opts: opts.map(([label, to, extra]) => Object.assign({ label, to }, extra || {})) });
const investigate = (places, after) => ({ t: "investigate", places: places.map(([label, to]) => ({ label, to })), after });
const ev = (name) => ({ t: "ev", name });
const decisive = (name, legal) => ({ t: "decisive", name, legal });
const illegal = () => ({ t: "illegal" });
const info = (name) => ({ t: "info", name });
const trace = (text) => ({ t: "trace", text });
const afterWork = () => ({ t: "afterWork" });
const rebut = (cfg) => ({ t: "rebut", cfg });
const weakFail = (okId, relId) => ({ t: "weakFail", okId, relId });
const puzzleInput = (cfg) => ({ t: "input", cfg });
const puzzleNotebook = (cfg) => ({ t: "notebook", cfg });
const arrest = () => ({ t: "arrest" });
const release = () => ({ t: "release" });
const startDay = (day, target, kind) => ({ t: "startDay", day, target, kind });
const murder = (name) => ({ t: "murder", name });
const flag = (name) => ({ t: "flag", name });
const table = (head, rows) => ({ t: "table", head, rows });
const ledgerNames = () => ({ t: "ledgerNames" });
const cg = (name) => ({ t: "cg", name });
const bg = (name) => ({ t: "bg", name });
const end = (num, title) => ({ t: "end", num, title });

const hasDecisive = (s) => s.day.ev.some((e) => e.decisive);
const evCount = (s) => s.day.ev.length;

// 장(챕터) 첫 장면
const CHAPTERS = {
  "P-01": ["프롤로그", "풀려난 남자"],
  "D1-01": ["1일차", "사기꾼과 상속자"],
  "D2-01": ["2일차", "사채업자와 의원 아들"],
  "D3-01": ["3일차", "원장과 회장"],
  "F-01": ["최종장", "검은 장부"],
};

function newState() {
  return {
    trace: 0, notes: [], illegal: 0, illegalActs: [], killed: [], arrested: [],
    page: 4, flags: {}, days: {}, casefile: [], ledgerPages: [],
    day: { n: 0, target: "", kind: "", ev: [], info: [], visited: [], illegal: 0, presented: null, hub: null },
  };
}

// ---- 입력 퍼즐 판정 (넉넉하게) ----
function normalizeAnswer(raw, kind) {
  const t = String(raw || "").trim().toLowerCase();
  if (kind === "time") {
    const digits = t.replace(/[^0-9]/g, "");
    const pm = /오후|밤|저녁|pm/.test(t);
    let hh, mm;
    if (/[:시]/.test(t)) {
      const m = t.match(/(\d{1,2})\s*[:시]\s*(\d{1,2})/);
      if (m) { hh = +m[1]; mm = +m[2]; }
    } else if (digits.length === 4 || digits.length === 3) {
      hh = +digits.slice(0, digits.length - 2); mm = +digits.slice(-2);
    }
    if (hh === undefined) return "";
    if (pm && hh < 12) hh += 12;
    if (/시/.test(t) && !pm && hh === 11) hh = 23; // "11시 42분" = 대사 속 "열한 시 사십이 분"
    return String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0");
  }
  if (kind === "code") return t.replace(/[^0-9a-z]/g, "");
  return t.replace(/[\s.,!?~"'“”‘’]/g, "").replace(/(씨|님|기사님|기사)$/, "");
}
function checkAnswer(raw, cfg) {
  const got = normalizeAnswer(raw, cfg.kind);
  if (!got) return false;
  return cfg.answers.some((a) => normalizeAnswer(a, cfg.kind) === got);
}

// ---- 진행기 ----
// next()가 화면에 보일 사건(event)을 하나씩 돌려준다. 선택·퍼즐 사건에는 응답 함수로 답한다.
class Runner {
  constructor(save) {
    this.s = save ? save.state : newState();
    this.frames = [];
    this.sceneId = null;
    this.pending = null; // 응답을 기다리는 사건
    this.queue = []; // 즉시 보여줄 사건(장 제목, 알림 등)
    this.onSave = null;
    this.visual = { bg: null, cg: null };
    if (save) {
      if (save.hub) this._showHub();
      else this.jump(save.scene, true);
    } else {
      this.jump(ORDER[0]);
    }
  }

  snapshot(hub) {
    return { scene: this.sceneId, hub: !!hub, state: JSON.parse(JSON.stringify(this.s)), at: Date.now() };
  }

  jump(id, resumed) {
    if (typeof id === "function") id = id(this.s);
    const sc = SCENES[id];
    if (!sc) throw new Error("없는 장면: " + id);
    this.sceneId = id;
    this.frames = [{ lines: sc.lines, i: 0 }];
    this.visual.cg = null;
    if (CHAPTERS[id]) this.queue.push({ type: "chapter", label: CHAPTERS[id][0], title: CHAPTERS[id][1] });
    this.queue.push({ type: "scene", id, title: sc.title });
    if (this.onSave) this.onSave(this.snapshot(false));
  }

  push(lines) { this.frames.push({ lines, i: 0 }); }

  _showHub() {
    const h = this.s.day.hub;
    this.sceneId = h.scene;
    this.frames = [];
    const left = h.places.filter((p) => !this.s.day.visited.includes(p.to));
    const all = h.places.map((p) => ({ label: p.label, to: p.to, visited: this.s.day.visited.includes(p.to) }));
    this.pending = { type: "hub", places: left, all, used: this.s.day.visited.length, max: 3 };
    this.queue.push({ type: "scene", id: h.scene, title: SCENES[h.scene].title, hub: true });
    if (this.onSave) this.onSave(this.snapshot(true));
  }

  next() {
    for (;;) {
      if (this.queue.length) return this.queue.shift();
      if (this.pending) return this.pending;
      const f = this.frames[this.frames.length - 1];
      if (!f) return this._sceneEnd();
      if (f.i >= f.lines.length) { this.frames.pop(); continue; }
      const line = f.lines[f.i++];
      const ev = this._exec(line);
      if (ev) {
        if (ev.wait) this.pending = ev;
        return ev;
      }
    }
  }

  _sceneEnd() {
    const h = this.s.day.hub;
    if (h) {
      if (this.s.day.visited.length >= h.max) {
        this.s.day.hub = null;
        this.jump(h.after);
      } else {
        this._showHub();
      }
      return this.next();
    }
    const idx = ORDER.indexOf(this.sceneId);
    const nextId = ORDER[idx + 1];
    if (!nextId) throw new Error("다음 장면 없음: " + this.sceneId);
    this.jump(nextId);
    return this.next();
  }

  _exec(L) {
    const s = this.s;
    switch (L.t) {
      case "n": case "say": case "quote":
        return { type: "text", line: L };
      case "note":
        s.page += 1;
        if (!L.written) (s.ledgerPages = s.ledgerPages || []).push({ page: s.page, text: L.text });
        return { type: "note", line: L, text: L.text, page: s.page, written: L.written };
      case "table": {
        const rows = L.rows.filter((r) => r[0](s)).map((r) => r.slice(1));
        return { type: "table", head: L.head, rows };
      }
      case "ledgerNames":
        if (!s.arrested.length) return null;
        return { type: "ledgerNames", names: s.arrested.slice() };
      case "when":
        if (L.cond(s)) this.push(L.lines);
        return null;
      case "go":
        this.jump(L.target);
        return null;
      case "choice":
        return { type: "choice", wait: true, options: L.opts.map((o) => ({ label: o.label, to: o.to, locked: o.locked ? !!o.locked(s) : false, lockedNote: o.lockedNote, raw: o })) };
      case "investigate":
        s.day.hub = { places: L.places, after: L.after, scene: this.sceneId, max: 3 };
        this._showHub();
        return null;
      case "ev":
        s.day.ev.push({ name: L.name, decisive: false });
        return { type: "toast", kind: "ev", text: L.name };
      case "decisive":
        s.day.ev.push({ name: L.name, decisive: true, legal: L.legal });
        return { type: "toast", kind: "decisive", text: L.name };
      case "info":
        s.day.info.push(L.name);
        return { type: "toast", kind: "info", text: L.name };
      case "illegal":
        s.illegal += 1; s.day.illegal += 1; s.illegalActs.push(s.day.n);
        return null;
      case "trace":
        s.trace += 1; s.notes.push(L.text);
        return { type: "toast", kind: "trace", text: L.text };
      case "afterWork":
        return { type: "afterWork" };
      case "startDay":
        for (const e of s.day.ev) if (!s.casefile.includes(e.name)) s.casefile.push(e.name);
        s.day = { n: L.day, target: L.target, kind: L.kind, ev: [], info: [], visited: [], illegal: 0, presented: null, hub: null };
        s.days[L.day] = { target: L.target, kind: L.kind, result: null };
        return null;
      case "arrest":
        s.days[s.day.n].result = "arrest"; s.arrested.push(s.day.target);
        if (this.onArrest) this.onArrest(s.day.n, s.day.target); // 화면의 '잡은 범인' 집계용
        return null;
      case "release":
        s.days[s.day.n].result = "release";
        return null;
      case "murder":
        s.killed.push(L.name);
        return null;
      case "flag":
        s.flags[L.name] = true;
        return null;
      case "cg":
        this.visual.cg = L.name;
        return { type: "cg", name: L.name };
      case "bg":
        return { type: "bg", name: L.name };
      case "rebut":
        return this._rebutEvent(L.cfg, 0, []);
      case "weakFail": {
        this.push([n("변호사가 증거 하나를 흔든다."), { t: "weakFail2", okId: L.okId, relId: L.relId }]);
        return null;
      }
      case "weakFail2":
        s.day.ev.pop();
        this.jump(s.day.ev.length >= 2 ? L.okId : L.relId);
        return null;
      case "rebutRetry":
        return this._rebutEvent(L.cfg, L.tries, L.tried);
      case "rechoice":
        return Object.assign({}, L.ev, { wait: true });
      case "input":
        return { type: "input", wait: true, cfg: L.cfg, tries: 0 };
      case "inputRetry":
        return { type: "input", wait: true, cfg: L.cfg, tries: L.tries };
      case "notebook":
        return { type: "notebook", wait: true, cfg: L.cfg, tries: 0 };
      case "notebookRetry":
        return { type: "notebook", wait: true, cfg: L.cfg, tries: L.tries };
      case "end":
        return { type: "end", wait: true, num: L.num, title: L.title };
      default:
        throw new Error("모르는 줄: " + L.t);
    }
  }

  _rebutEvent(cfg, tries, tried) {
    // 그날 증거 + 그날 단서 + 앞선 날 증거 + 수사 메모 중에서 고른다(오답 후보 섞기).
    const all = [];
    for (const e of this.s.day.ev) all.push({ name: e.name, group: "today", decisive: e.decisive });
    for (const i of this.s.day.info) all.push({ name: i, group: "info" });
    for (const c of this.s.casefile) all.push({ name: c, group: "past" });
    for (const m of this.s.notes) all.push({ name: m, group: "memo" });
    const items = all.filter((x, k) => !tried.includes(x.name) && all.findIndex((y) => y.name === x.name) === k);
    const shown = all.filter((x, k) => all.findIndex((y) => y.name === x.name) === k).map((x) => Object.assign({}, x, { tried: tried.includes(x.name) }));
    return { type: "rebut", wait: true, cfg, tries, tried, items, shown };
  }

  // ---- 응답 ----
  choose(i) {
    const p = this.pending; this.pending = null;
    const o = p.options[i];
    if (o.locked) {
      this.push(o.raw.lockedLines(this.s).concat([{ t: "rechoice", ev: p }]));
      return;
    }
    this.jump(o.to);
  }
  visit(to) {
    this.pending = null;
    this.s.day.visited.push(to);
    this.jump(to);
  }
  isCorrect(name) {
    const p = this.pending;
    return !!(p && p.cfg.correct.includes(name) && this.s.day.ev.some((e) => e.name === name));
  }
  present(name) {
    const p = this.pending; this.pending = null;
    const cfg = p.cfg;
    if (cfg.correct.includes(name) && this.s.day.ev.some((e) => e.name === name)) {
      this.s.day.presented = name;
      this.push(((cfg.okBy && cfg.okBy[name]) || []).concat(cfg.ok));
      return true;
    }
    if (p.tries === 0) this.push(cfg.wrong.concat([{ t: "rebutRetry", cfg, tries: 1, tried: p.tried.concat([name]) }]));
    else this.push(cfg.fail);
    return false;
  }
  submit(text) {
    const p = this.pending; this.pending = null;
    if (checkAnswer(text, p.cfg)) { this.push(p.cfg.ok); return true; }
    if (p.tries === 0) this.push(p.cfg.wrong.concat([{ t: "inputRetry", cfg: p.cfg, tries: 1 }]));
    else this.push(p.cfg.fail);
    return false;
  }
  submitNotebook(arr) {
    const p = this.pending; this.pending = null;
    const ok = p.cfg.answer.every((a, i) => arr[i] === a);
    if (ok) { this.push(p.cfg.ok); return true; }
    if (p.tries === 0) this.push(p.cfg.wrong.concat([{ t: "notebookRetry", cfg: p.cfg, tries: 1 }]));
    else this.push(p.cfg.fail);
    return false;
  }
  // 텍스트·표·알림 같은 사건은 next()가 돌려준 순간 소비된다.
}

if (typeof module !== "undefined") {
  module.exports = { SCENES, ORDER, CHAPTERS, Runner, newState, checkAnswer, normalizeAnswer };
}
