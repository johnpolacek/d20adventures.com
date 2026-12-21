import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

// A local page for John to judge suggestion runs: one case a screen, each offer rated good, ok or bad, with a note on why.
// pnpm --dir apps/desktop suggest:review [--run a.json,b.json] [--labels .logs/suggest-labels.json] [--port 4317]
// Picks save to the labels file on every key press. Ctrl+C stops it.

const here = fileURLToPath(new URL(".", import.meta.url))
const argv = process.argv.slice(2)
const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
// One or more run files, comma separated, named by model so a run's offers can be compared blind.
const runFiles = (opt("--run") ?? join(here, "../.logs/suggest-run-clean.json")).split(",").map((f) => resolve(f))
const labelsFile = resolve(opt("--labels") ?? join(here, "../.logs/suggest-labels.json"))
const port = Number(opt("--port") ?? 4317)

type Ran = { id: string; adventure: string; encounter: string; mode: string; hero: string; prompt: string; runs: { suggestions?: { label: string; text: string }[]; error?: string }[] }
const between = (s: string, a: string, b?: string) => {
  const i = s.indexOf(a)
  if (i < 0) return ""
  const from = i + a.length
  const j = b ? s.indexOf(b, from) : -1
  return s.slice(from, j < 0 ? undefined : j).trim()
}
// What the page shows of each case, cut from the prompt the model saw. Each run of each file is its own set to rate,
// labelled by case, file and run. The sets of one case sit together, in a fixed shuffled order, with no model named.
const shuffleKey = (k: string) => [...k].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)
const cases = runFiles
  .flatMap((file) =>
    (JSON.parse(readFileSync(file, "utf8")) as Ran[]).flatMap((r) =>
      r.runs.map((run, n) => {
        const p = r.prompt
        const sheet = between(p, "Character:\n", "\nOthers present in the scene:")
        const source = file.split("/").pop()!.replace(/\.json$/, "")
        return {
          id: `${r.id}|${source}|${n + 1}`,
          caseId: r.id,
          adventure: r.adventure,
          encounter: r.encounter,
          mode: r.mode,
          hero: between(sheet, "Name: ", "\n"),
          roster: between(p, "Others present in the scene: ", "\n"),
          standing: "",
          lately: between(p, "Do not repeat the same phrasing, gesture, or question:\n", "Recent Narrative:"),
          narrative: between(p, "Recent Narrative:\n", "CURRENT SAVED CHARACTER STATE"),
          sheet,
          prompt: p,
          offers: run.suggestions ?? [],
          error: run.error,
        }
      })
    )
  )
  .sort((a, b) => a.caseId.localeCompare(b.caseId, undefined, { numeric: true }) || shuffleKey(a.id) - shuffleKey(b.id))
// The standing block, read plainly: from the blank line before the fit rule up to it.
for (const c of cases) {
  const at = c.prompt.indexOf("must fit where they stand")
  c.standing = at < 0 ? "" : c.prompt.slice(c.prompt.lastIndexOf("\n\n", at), at).replace(/\nWhat [^\n]*$/, "").trim()
}
const readLabels = () => (existsSync(labelsFile) ? JSON.parse(readFileSync(labelsFile, "utf8")) : {})

const page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Suggestion review</title><style>
:root{--bg:#f6f3ec;--ink:#1f1d1a;--dim:#6f6a60;--line:#ddd6c8;--card:#fffdf8;--pick:#2f6f4e;--none:#9a3b2f;--defer:#8a6d1f}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,system-ui,sans-serif}
header{position:sticky;top:0;background:var(--bg);border-bottom:1px solid var(--line);padding:10px 24px;display:flex;gap:16px;align-items:center;z-index:2}
header b{font-size:17px}.bar{flex:1;height:6px;background:var(--line);border-radius:3px;overflow:hidden}.bar i{display:block;height:100%;background:var(--pick)}
main{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:24px;padding:20px 24px;max-width:1500px;margin:auto}
.meta{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px}.tag{font-size:12px;padding:2px 8px;border-radius:10px;background:var(--line);color:var(--dim)}
.tag.combat{background:#f0d6d0;color:#7a2a1e}h2{margin:4px 0 2px;font-size:22px}.roster{color:var(--dim);font-size:13px;margin-bottom:12px}
.narr{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:14px 16px;max-height:62vh;overflow:auto}
.narr p{margin:0 0 8px}.narr .mech{color:var(--dim);font-size:13px;font-family:ui-monospace,monospace}.narr .player{border-left:3px solid #6b8fb5;padding-left:8px;color:#34506e}
.narr .speech{border-left:3px solid #c9a75c;padding-left:8px}
details{margin-top:10px;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:8px 12px}summary{cursor:pointer;color:var(--dim);font-size:13px}
details pre{white-space:pre-wrap;font-size:12.5px;margin:8px 0 0}
.offer{background:var(--card);border:2px solid var(--line);border-radius:10px;padding:12px 16px;margin-bottom:12px;display:flex;gap:12px}
.offer.cur{border-color:#8f8571;box-shadow:0 0 0 3px #e7dfcf}.offer.good{background:#eef6f0}.offer.ok{background:#f7f2e4}.offer.bad{background:#f8ebe8}
.offer .k{font:600 13px ui-monospace,monospace;color:var(--dim);min-width:18px}.offer .body{flex:1}
.offer .l{font-weight:650;margin-bottom:4px}.rate{display:flex;gap:6px;margin:10px 0 6px}
button{font:inherit;border:1px solid var(--line);background:var(--card);border-radius:8px;padding:6px 12px;cursor:pointer}
button.good.on{background:var(--pick);color:#fff;border-color:var(--pick)}button.ok.on{background:var(--defer);color:#fff;border-color:var(--defer)}button.bad.on{background:var(--none);color:#fff;border-color:var(--none)}
textarea{width:100%;font:inherit;border:1px solid var(--line);border-radius:8px;padding:6px 8px;background:#fff;resize:vertical}
.offer textarea{min-height:34px;font-size:14px}#note{min-height:60px}
.keys{color:var(--dim);font-size:12px;margin-top:10px}.saved{color:var(--pick);font-size:12px;min-height:16px}
input{font:inherit;width:70px;padding:4px;border:1px solid var(--line);border-radius:6px}
</style></head><body>
<header><b>Suggestion review</b><span id="pos"></span><div class="bar"><i id="prog"></i></div><span id="count"></span>
<button id="prev">← Prev</button><button id="next">Next →</button><span>Go to <input id="jump" type="number" min="1"></span></header>
<main><section id="left"></section><section id="right"></section></main>
<script>
const CASES=${JSON.stringify(cases).replace(/</g, "\\u003c")};
const RATES=["good","ok","bad"], NAMES={good:"Good",ok:"OK",bad:"Bad"}, KEYS={g:"good",o:"ok",b:"bad"};
let labels={}, i=0, cur=0, history=[];
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function narr(t){return t.split(/\\n+/).filter(Boolean).map(l=>{
  const cls=/^\\[The player wrote/.test(l)?"player":/^\\[/.test(l)?"mech":/"/.test(l)?"speech":"";
  return '<p class="'+cls+'">'+esc(l)+'</p>'}).join("")}
const lab=id=>labels[id]||(labels[id]={ratings:{},notes:{}});
const isDone=c=>c.offers.length>0&&c.offers.every((_,n)=>labels[c.id]?.ratings?.[n+1]);
const firstOpen=c=>{const n=c.offers.findIndex((_,k)=>!labels[c.id]?.ratings?.[k+1]);return n<0?0:n};
function go(n){i=n;cur=firstOpen(CASES[i]);draw()}
async function load(){labels=await (await fetch("/labels")).json();const f=CASES.findIndex(c=>!isDone(c));go(f<0?0:f)}
let saving;async function save(){clearTimeout(saving);saving=setTimeout(async()=>{document.getElementById("saved").textContent="saving…";
  await fetch("/labels",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(labels)});
  document.getElementById("saved").textContent="saved"},150)}
function rate(n,r){const c=CASES[i],L=lab(c.id);history.push([c.id,n,L.ratings[n]]);
  L.ratings[n]=r;L.at=new Date().toISOString();save();
  const next=c.offers.findIndex((_,k)=>!L.ratings[k+1]);
  if(next>=0){cur=next;draw()}else{draw();setTimeout(()=>{if(i<CASES.length-1)go(i+1)},350)}}
function undo(){const h=history.pop();if(!h)return;const[id,n,was]=h;const L=lab(id);if(was)L.ratings[n]=was;else delete L.ratings[n];
  i=CASES.findIndex(c=>c.id===id);cur=n-1;save();draw()}
function draw(){const c=CASES[i],L=labels[c.id]||{ratings:{},notes:{}},done=CASES.filter(isDone).length;
  const sib=CASES.filter(x=>x.caseId===c.caseId);document.getElementById("pos").textContent=(i+1)+" of "+CASES.length+(sib.length>1?" · set "+(sib.indexOf(c)+1)+" of "+sib.length+" for this turn":"");
  document.getElementById("count").textContent=done+" done, "+(CASES.length-done)+" left";
  document.getElementById("prog").style.width=(100*done/CASES.length)+"%";
  document.getElementById("left").innerHTML='<div class="meta"><span class="tag">'+esc(c.adventure)+'</span><span class="tag">'+esc(c.encounter)+'</span><span class="tag '+esc(c.mode)+'">'+esc(c.mode)+'</span></div>'+
   '<h2>'+esc(c.hero)+'</h2><div class="roster">With: '+esc(c.roster)+'</div><div class="narr" id="narr">'+narr(c.narrative)+'</div>'+
   (c.standing?'<details><summary>Where everyone stands</summary><pre>'+esc(c.standing)+'</pre></details>':'')+
   (c.lately?'<details><summary>What '+esc(c.hero)+' did lately</summary><pre>'+esc(c.lately)+'</pre></details>':'')+
   '<details><summary>Character sheet</summary><pre>'+esc(c.sheet)+'</pre></details>'+
   '<details><summary>Full prompt the model saw</summary><pre>'+esc(c.prompt)+'</pre></details>';
  document.getElementById("right").innerHTML='<h2>Rate each offer</h2>'+
   (c.error?'<p>Model error: '+esc(c.error)+'</p>':'')+
   c.offers.map((o,n)=>{const r=L.ratings?.[n+1];return '<div class="offer'+(n===cur?' cur':'')+(r?' '+r:'')+'" data-n="'+(n+1)+'"><span class="k">'+(n+1)+'</span><div class="body"><div class="l">'+esc(o.label)+'</div>'+esc(o.text)+
     '<div class="rate">'+RATES.map(x=>'<button class="'+x+(r===x?' on':'')+'" data-r="'+x+'">'+NAMES[x]+'</button>').join("")+'</div>'+
     '<textarea class="why" placeholder="Why? Optional">'+esc(L.notes?.[n+1])+'</textarea></div></div>'}).join("")+
   '<textarea id="note" placeholder="Anything about the set as a whole? Something missing you would have wanted? Optional">'+esc(L.note)+'</textarea><div class="saved" id="saved"></div>'+
   '<div class="keys">G good · O ok · B bad, for the outlined offer · ↑ ↓ pick offer · N note on it · Esc leave a note · U undo · ← → move</div>';
  document.getElementById("narr").scrollTop=1e9;
  document.querySelectorAll(".offer").forEach(e=>{const n=Number(e.dataset.n);
    e.onclick=ev=>{if(ev.target.tagName!=="TEXTAREA"&&cur!==n-1){cur=n-1;draw()}};
    e.querySelectorAll("button").forEach(b=>b.onclick=ev=>{ev.stopPropagation();rate(n,b.dataset.r)});
    const t=e.querySelector("textarea");t.onfocus=()=>{cur=n-1;document.querySelectorAll(".offer").forEach((x,k)=>x.classList.toggle("cur",k===cur))};
    t.oninput=()=>{lab(c.id).notes[n]=t.value;save()}});
  const note=document.getElementById("note");note.oninput=()=>{lab(c.id).note=note.value;save()}}
document.getElementById("prev").onclick=()=>{if(i>0)go(i-1)};document.getElementById("next").onclick=()=>{if(i<CASES.length-1)go(i+1)};
document.getElementById("jump").onchange=e=>{const n=Number(e.target.value)-1;if(n>=0&&n<CASES.length)go(n)};
document.addEventListener("keydown",e=>{const typing=e.target.tagName==="TEXTAREA"||e.target.tagName==="INPUT";
  if((e.metaKey||e.ctrlKey)&&e.key==="s"){e.preventDefault();save();return}
  if(typing&&e.key==="Escape"){e.target.blur();return}
  if(typing||e.metaKey||e.ctrlKey||e.altKey)return;
  const k=e.key.toLowerCase(),c=CASES[i];
  if(KEYS[k]&&c.offers[cur])rate(cur+1,KEYS[k]);
  else if(k==="n"&&c.offers[cur]){e.preventDefault();document.querySelectorAll(".offer textarea")[cur].focus()}
  else if(k==="u")undo();
  else if(e.key==="ArrowDown"&&cur<c.offers.length-1){e.preventDefault();cur++;draw()}
  else if(e.key==="ArrowUp"&&cur>0){e.preventDefault();cur--;draw()}
  else if(e.key==="ArrowRight"&&i<CASES.length-1)go(i+1);else if(e.key==="ArrowLeft"&&i>0)go(i-1)});
load();
</script></body></html>`

createServer((req, res) => {
  if (req.url === "/labels" && req.method === "POST") {
    let body = ""
    req.on("data", (d) => (body += d))
    req.on("end", () => {
      writeFileSync(labelsFile, JSON.stringify(JSON.parse(body), null, 1))
      res.end("ok")
    })
  } else if (req.url === "/labels") {
    res.setHeader("content-type", "application/json")
    res.end(JSON.stringify(readLabels()))
  } else {
    res.setHeader("content-type", "text/html; charset=utf-8")
    res.end(page)
  }
}).listen(port, "127.0.0.1", () => console.log(`suggest review: http://localhost:${port}  (${cases.length} cases, labels -> ${labelsFile})`))
