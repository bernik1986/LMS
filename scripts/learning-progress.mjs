function rangesWith(ranges, from, to) {
  const merged = [];
  for (const [left,right] of [...ranges,[from,to]].sort((a,b)=>a[0]-b[0])) {
    const tail = merged.at(-1);
    if (tail && left <= tail[1]) tail[1] = Math.max(right, tail[1]);
    else merged.push([left,right]);
  }
  return merged;
}
function watch(previous, event, duration, now) {
  if (!["play","tick","pause","seek"].includes(event.type) ||
      !Number.isFinite(event.at) || event.at < 0 || event.at > duration + 2) return null;
  const at = Math.min(duration, Math.round(event.at*1000)/1000);
  let ranges = previous?.ranges ?? [];
  const elapsed = (now - previous?.seenAt)/1000;
  // Only short intervals inside a continuous play session count. Replays never add duplicate time.
  if (previous?.playing && ["tick","pause"].includes(event.type) && elapsed > 0 && elapsed <= 17 &&
      at > previous.position && at - previous.position <= elapsed*2.08 + 0.3) {
    ranges = rangesWith(ranges, previous.position, at);
  }
  const watched = ranges.reduce((sum,[a,b]) => sum+b-a,0);
  const completed = previous?.status === "completed" || watched >= duration*.90;
  return { ranges, position:at, seenAt:now, playing:event.type==="play" || (event.type==="tick" && !!previous?.playing),
    viewPercent:Math.floor(100*watched/duration), status:completed?"completed":"in_progress" };
}
function activity(step, answers) {
  if (!Array.isArray(answers) || !answers.every(Number.isInteger)) return null;
  let score=null;
  if (step.part === "check") {
    if (answers.length !== 3 || !answers.every(x => x >= 0 && x < 3)) return null;
    score = step.m.check.filter((q,i) => q[4]===answers[i]).length;
  } else {
    const a=step.m.exercise;
    const correct = a.type==="sort" ? [...(a.evidence??[]).map((_,i)=>i),...a.correct] : a.type==="match" ? a.rows.map(r=>r[1]) : a.steps.map(s=>s[2]);
    if (answers.length!==correct.length || !correct.every((x,i)=>x===answers[i])) return null;
  }
  return {status:"completed", viewPercent:100, answers:[...answers], score};
}

export function createProgress(steps,integrated,scope) {
  const finished = (a, s) => a.materialProgress?.[s.id]?.status === "completed";
  function nextStep(a) {
    return steps.find(s => !finished(a, s))?.index ?? steps.length;
  }
  function authorized(user, assignment, course) {
    return user?.role === "student" && user.status === "active" && assignment?.userId === user.id &&
      assignment.courseId === course?.id && integrated(course) && course.status === "active";
  }
  function record(a, event, now=Date.now()) {
    if (!event || typeof event !== "object") return false;
    const step = steps.find(s => s.key===event.key);
    if (!step || step.index>nextStep(a)) return false;
    if (event.type==="note" || event.type==="captions") {
      const prefs={...a.source?.[scope]};
      if (event.type==="note" && typeof event.text==="string" && event.text.length<=4000) {
        prefs.notes={...prefs.notes,[step.m.n]:event.text};
      } else if (event.type==="captions" && typeof event.enabled==="boolean") prefs.cc=event.enabled;
      else return false;
      a.source={...a.source,[scope]:prefs};
      return true;
    }
    const old=a.materialProgress?.[step.id];
    const result=step.video ? watch(old,event,step.video.seconds,now) :
      (event.type===step.part && activity(step,event.answers));
    if (!result) return false;
    const when=new Date(now).toISOString();
    a.startedAt ||= when;
    a.materialProgress ??= {};
    a.materialProgress[step.id]={...result,openedAt:old?.openedAt || when,
      completedAt:old?.completedAt || (result.status==="completed" ? when : "")};
    return true;
  }
  function view(a, attempts, canTake, test) {
    const prefs=a.source?.[scope];
    const data={media:{},position:{},coverage:{},exercises:{},quiz:{},notes:prefs?.notes??{},cc:prefs?.cc??true,
      next:nextStep(a), canTake, running:!!a.activeTestStartedAt, passed:a.status==="completed" || a.status==="test_passed",
      limit:test.attemptsLimit+(a.extraTestAttempts??0), minutes:test.timeLimitMinutes, passMark:test.passingPercent,
      scores:attempts.map(t=>({percent:test.showResultToUser?t.scorePercent:null,status:t.status,date:t.finishedAt}))};
    for (const s of steps) {
      const p=a.materialProgress?.[s.id];
      if (!p) continue;
      if (s.video) {
        data.media[s.key]=finished(a,s);
        data.coverage[s.key]=p.viewPercent;
        data.position[s.key]=p.position;
      } else if (finished(a,s)) {
        if (s.part==="exercise") data.exercises[s.m.n]=true;
        else data.quiz[s.m.n]=p.answers;
      }
    }
    return data;
  }
  return {nextStep,authorized,record,view};
}
