// 무작위 플레이를 많이 돌려서 막힌 길, 오류, 엔딩 규칙 위반, 안 쓰인 장면·줄을 찾는다.
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const root = path.join(__dirname, "..", "src");
const ctx = { console, module: { exports: {} } };
vm.createContext(ctx);
const code = fs.readFileSync(path.join(root, "core.js"), "utf8").replace(/^"use strict";/, "") +
  "\n" + fs.readFileSync(path.join(root, "story.js"), "utf8") +
  "\nthis.__api = { SCENES, ORDER, Runner };";
vm.runInContext(code, ctx);
const { SCENES, ORDER, Runner } = ctx.__api;

// 줄 사용 표시
const seen = new Set();
const allTexts = new Map();
function walk(lines, sid) {
  for (const L of lines) {
    if (L.t === "n" || L.t === "say" || L.t === "quote" || L.t === "note") { L.__id = allTexts.size; allTexts.set(L.__id, sid + ": " + L.text.slice(0, 40)); }
    if (L.t === "when") walk(L.lines, sid);
    for (const k of ["ok", "wrong", "fail"]) if (L.cfg && L.cfg[k]) walk(L.cfg[k], sid);
    if (L.cfg && L.cfg.okBy) for (const v of Object.values(L.cfg.okBy)) walk(v, sid);
  }
}
for (const id of ORDER) walk(SCENES[id].lines, id);

let rnd = 12345;
const rand = (k) => Math.floor(Math.random() * k);

const endings = {}; const scenesSeen = new Set(); const problems = [];
const N = +(process.argv[2] || 30000);
for (let run = 0; run < N; run++) {
  const r = new Runner();
  const savedStates = [];
  r.onSave = (snap) => { scenesSeen.add(snap.scene); savedStates.push(snap); };
  // 시작 장면도 기록
  scenesSeen.add(r.sceneId);
  let steps = 0, ended = null;
  try {
    while (!ended) {
      if (++steps > 5000) throw new Error("무한 반복 의심 @" + r.sceneId);
      const e = r.next();
      if (e.type === "text") { if (e.line.__id !== undefined) seen.add(e.line.__id); continue; }
      if (e.type === "note") { if (e.line && e.line.__id !== undefined) seen.add(e.line.__id); continue; }
      if (e.type === "choice") {
        const open = e.options.map((o, i) => i);
        r.choose(open[rand(open.length)]);
        continue;
      }
      if (e.type === "hub") { if (!e.places.length) throw new Error("조사 장소 없음"); r.visit(e.places[rand(e.places.length)].to); continue; }
      if (e.type === "rebut") {
        if (!e.items.length) throw new Error("내밀 증거 없음 @" + r.sceneId + " " + JSON.stringify(r.s.day));
        r.present(e.items[rand(e.items.length)].name); continue;
      }
      if (e.type === "input") { r.submit(rand(2) ? e.cfg.answers[0] : "모름"); continue; }
      if (e.type === "notebook") { r.submitNotebook(rand(2) ? e.cfg.answer : [1, 1, 1, 1]); continue; }
      if (e.type === "end") { ended = e.num; continue; }
    }
  } catch (err) { problems.push(err.message); if (problems.length > 20) break; continue; }
  const s = r.s;
  // 엔딩 규칙 확인
  const key = `E${ended}`;
  endings[key] = (endings[key] || 0) + 1;
  const kills = s.killed.length;
  if (s.trace !== 1 + kills) problems.push(`흔적 수 불일치 trace=${s.trace} kills=${kills}`);
  if (s.trace === 1 && ended !== 1) problems.push("흔적 1인데 E1이 아님");
  if (ended === 2 && s.illegal >= 2) problems.push("불법 2회 이상인데 자수 엔딩");
  if (s.illegal > 3) problems.push("불법 3회 초과");
  for (const d of [1, 2, 3]) {
    const day = s.days[d];
    if (!day || !day.result) problems.push(`${d}일차 결과 없음`);
  }
  // 이어하기 점검: 저장 지점 하나에서 다시 시작해도 오류가 없어야 한다
  if (run % 50 === 0 && savedStates.length) {
    const snap = JSON.parse(JSON.stringify(savedStates[rand(savedStates.length)]));
    try {
      const r2 = new Runner(snap); let k = 0; let done = false;
      while (!done && k++ < 5000) {
        const e = r2.next();
        if (e.type === "choice") r2.choose(rand(e.options.length));
        else if (e.type === "hub") r2.visit(e.places[0].to);
        else if (e.type === "rebut") r2.present(e.items[0].name);
        else if (e.type === "input") r2.submit(e.cfg.answers[0]);
        else if (e.type === "notebook") r2.submitNotebook(e.cfg.answer);
        else if (e.type === "end") done = true;
      }
      if (!done) problems.push("이어하기 후 끝나지 않음");
    } catch (err) { problems.push("이어하기 오류: " + err.message); }
  }
}
const unseenScenes = ORDER.filter((id) => !scenesSeen.has(id));
const unseenLines = [...allTexts.keys()].filter((k) => !seen.has(k)).map((k) => allTexts.get(k));
console.log("runs:", N, "endings:", JSON.stringify(endings));
console.log("problems:", problems.length, [...new Set(problems)].slice(0, 20));
console.log("unseen scenes:", unseenScenes);
console.log("unseen lines:", unseenLines.length, unseenLines.slice(0, 30));
