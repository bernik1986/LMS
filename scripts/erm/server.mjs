import { createReadStream, statSync, readFileSync } from "node:fs";
import { join, extname } from "node:path";
import { createHash } from "node:crypto";
import { assets, packageDir, courseView, integrated, steps } from "./catalog.mjs";
import { nextStep } from "./progress.mjs";
export { integrated } from "./catalog.mjs";
export { authorized, nextStep, record, view } from "./progress.mjs";

export function panel(assignment) {
  const count=nextStep(assignment);
  return `<article class="panel stack">
    <span class="eyebrow">C33 · Merchant fleet · English</span>
    <h2>Engine Room Resource Management</h2>
    <p>10 modules · 3 h 40 min · 25 videos with English captions · 10 exercises · 10 knowledge checks</p>
    <p class="muted">${count} of 45 required activities complete. Watch at least 90% of each video to unlock the next activity. Progress is saved to your account.</p>
    <div><a class="button" href="/dashboard/courses/${encodeURIComponent(assignment.id)}/learn/">${count===45?"Review modules":assignment.startedAt?"Continue learning":"Start learning"}</a></div>
  </article>`;
}
export function report(assignment,escapeHtml) {
  const rows=courseView.modules.map(m=>{
    const records=steps.filter(s=>s.m===m).map(s=>assignment.materialProgress?.[s.id]);
    const complete=records.filter(p=>p?.status==="completed").length;
    const score=records.at(-1)?.score;
    const activity=records.find(p=>p?.status==="in_progress");
    const extra=Number.isInteger(score)?" · Check "+score+"/3":activity?" · Video "+activity.viewPercent+"%":"";
    return `<li>${m.n} · ${escapeHtml(m.short)} · ${complete}/${records.length}${extra}</li>`;
  });
  return `<details><summary>ERM activities · ${nextStep(assignment)}/45</summary><ul>${rows.join("")}</ul></details>`;
}
export function assessment(assignment,test,attempts,canTake,escapeHtml) {
  const attempt=attempts.at(-1);
  const passed=assignment.status==="completed" || assignment.status==="test_passed";
  const remaining=test.attemptsLimit+(assignment.extraTestAttempts??0)-attempts.length;
  const intro=`<p>${test.questions.length} questions · ${test.timeLimitMinutes} minutes. The timer continues if you leave the test.</p>`;
  if (canTake) return intro+`<div><a class="button" href="/dashboard/tests/${encodeURIComponent(assignment.id)}">${assignment.activeTestStartedAt?"Resume timed test":"Start timed test"}</a></div>`;
  if (!passed) return intro+`<div class="notice">${remaining<=0?"No attempts remaining. Contact your instructor.":nextStep(assignment)<steps.length?"Complete all 45 activities to unlock the test.":"Please contact your instructor."}</div>`;
  if (!attempt || !test.showResultToUser) return "";
  const wrong=new Set(attempt.answers.filter(item=>!item.isCorrect).map(item=>item.questionId));
  const review=(attempt.source?.questionSnapshots??[]).filter(q=>wrong.has(q.id) && q.source?.explanation);
  const summary=`<strong>${attempt.answers.length-wrong.size} of ${attempt.answers.length} correct</strong>`;
  return summary+(review.length ? `<details><summary>Review missed questions (${review.length})</summary>
    ${review.map(q=>`<article class="panel"><h3>${escapeHtml(q.questionText)}</h3><p>${escapeHtml(q.source.explanation)}</p></article>`).join("")}</details>` : "");
}
const mime={".svg":"image/svg+xml",".jpg":"image/jpeg",".mp4":"video/mp4",".txt":"text/plain; charset=utf-8",
  ".vtt":"text/vtt; charset=utf-8",".wav":"audio/wav",".pdf":"application/pdf"};
export function serve(request,response,name,assignment,csrf,state,send,sendJson) {
  if (name==="state") return sendJson(response,{course:courseView,state,csrf,detailUrl:"/dashboard/courses/"+encodeURIComponent(assignment.id),
    examUrl:"/dashboard/tests/"+encodeURIComponent(assignment.id)});
  if (name==="" || name==="course.js" || name==="course.css") {
    const type=name ? name.endsWith(".js")?"text/javascript":"text/css" : "text/html";
    return send(response,readFileSync(new URL(name || "index.html",import.meta.url),"utf8"),200,{"Content-Type":type+"; charset=utf-8"});
  }
  if (!assets.has(name)) return sendJson(response,{error:"File not found"},404);
  if (assets.get(name)>state.next) return sendJson(response,{error:"Locked"},403);
  const path=join(packageDir,name);
  const {size}=statSync(path);
  const headers={"Content-Type":mime[extname(name)],"X-Content-Type-Options":"nosniff","Accept-Ranges":"bytes",
    "Cache-Control":"private, no-store","Cross-Origin-Resource-Policy":"same-origin"};
  let start=0,end=size-1;
  if (request.headers.range) {
    const match=/^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
    start=match?.[1]?Number(match[1]):Math.max(0,size-Number(match?.[2]));
    if (match?.[1] && match[2]) end=Math.min(end,Number(match[2]));
    if (!match || start>end || start>=size) {
      response.writeHead(416,{...headers,"Content-Range":"bytes */"+size});
      return response.end();
    }
    headers["Content-Range"]=`bytes ${start}-${end}/${size}`;
  }
  response.writeHead(request.headers.range?206:200,{...headers,"Content-Length":end-start+1});
  if(request.method==="HEAD") return response.end();
  const stream=createReadStream(path,{start,end});
  response.on("close",()=>stream.destroy());
  stream.on("error",()=>response.destroy());
  stream.pipe(response);
}

// Keep one order throughout an attempt. Never mutate the source paper or its answer keys.
export function paper(course,assignment) {
  if (!integrated(course)) return course.test.questions.slice().sort((a,b)=>a.sortOrder-b.sortOrder);
  const key=id=>createHash("sha256").update(assignment.id+":"+assignment.activeTestStartedAt+":"+id).digest("hex");
  const order=(a,b)=>key(a.id).localeCompare(key(b.id));
  return course.test.questions.slice().sort(order).map(q=>({...q,
    options:q.options.slice().sort(order).map((o,i)=>({...o,sortOrder:i+1}))}));
}
