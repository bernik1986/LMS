import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { createHash } from "node:crypto";

export const COURSE_ID = "wp_course_3604";
export const TITLE = "ENGINE-ROOM,RESOURCE MANAGEMENT";
export const packageDir = fileURLToPath(new URL("../../data/erm/", import.meta.url));
const raw = readFileSync(join(packageDir, "course-data.js"), "utf8").trim();
if (!raw.startsWith("window.COURSE=") || !raw.endsWith(";")) throw Error("Invalid ERM package");
const { modules, exam, links, photos } = JSON.parse(raw.slice(14, -1));
export const revision = "merchant-" + createHash("sha256").update(raw).digest("hex").slice(0, 12);
export const steps = [];
export const assets = new Map();
const asset = (path, step = -1) => {
  if (!/^[\w./-]+$/.test(path) || path.includes("..") || path.startsWith("/") || !statSync(join(packageDir,path)).isFile()) throw Error("Invalid ERM file " + path);
  assets.set(path, step);
};
for (const file of ["artwork/course.svg","artwork/control.jpg","resources/ERM-workbook.pdf","media/sound-check.wav"]) asset(file);
const validQuestion = q => q.length === 6 && q.slice(0,4).every(s => typeof s === "string" && s.trim()) &&
  new Set(q.slice(1,4)).size === 3 && [0,1,2].includes(q[4]) && Boolean(q[5]);
if (modules.length !== 10 || exam.length !== 30 || !exam.every(validQuestion)) throw Error("Invalid ERM assessment");
const lessons = modules.map((m, i) => {
  if (m.n !== String(i+1).padStart(2,"0") || m.check.length !== 3 || !m.check.every(validQuestion)) throw Error("Invalid ERM module");
  const lesson = { id:"erm3604_l"+m.n, title:m.title, description:m.objective, sortOrder:i+1,
    status:"active", isRequired:true, source:{system:"merchant-erm",revision}, materials:[] };
  const first = steps.length;
  function add(part, title, video) {
    const key = m.n+"-"+part;
    const id = "erm3604_"+key;
    const path = video ? "media/"+key+".mp4" : "";
    const tag = {id, key, part, index:steps.length, m, video};
    steps.push(tag);
    if (video) {
      if (video.key !== key || !(video.seconds > 0) || !video.cues.length) throw Error("Invalid recording");
      for (const ext of ["mp4","jpg","en.vtt"]) asset("media/"+key+"."+ext,tag.index);
    }
    lesson.materials.push({id,title,type:video?"video":"text",content:video ? "erm:"+path : title,
      sortOrder:lesson.materials.length+1,isRequired:true,source:{system:"merchant-erm",key,revision}});
  }
  m.parts.forEach((v,j)=>add(String(j),v.title,v));
  add("exercise",m.exercise.title);
  add("check","Knowledge check · "+m.short);
  for (const [file,title] of [["slides.pdf","Lesson slides"],["worksheet.pdf",m.sheet],["transcript.txt","English transcript"]]) {
    const path="resources/"+m.n+"-"+file;
    asset(path,first);
    lesson.materials.push({id:lesson.id+"_"+file.split(".")[0], type:file.endsWith(".pdf")?"pdf":"download",
      title,content:"erm:"+path,isRequired:false,sortOrder:lesson.materials.length+1,source:{system:"merchant-erm",revision}});
  }
  if(m.figure) asset("artwork/tech/"+m.n+".svg",first);
  return lesson;
});
if (steps.length!==45 || new Set(steps.map(s=>s.id)).size!==45) throw Error("Expected 45 distinct ERM steps");

// The browser receives formative items only. Final questions and their keys stay in the LMS.
export const courseView = {modules,links,photos};
export function integrated(course) {
  return course?.id===COURSE_ID && course.lessons?.[0]?.source?.revision===revision;
}

// Only populate a known course. Do not create a second catalogue entry or replace existing work.
export function install(db) {
  const matches=db.courses.filter(c=>c.id===COURSE_ID);
  if(matches.length!==1 || matches[0].title.trim()!==TITLE) throw Error("Expected one matching C33 course");
  const c=matches[0];
  if(integrated(c)) {
    if(c.lessons.length!==10 || c.test?.questions?.length!==30 || c.test.status!=="active" ||
       !steps.every(s=>c.lessons.some(l=>l.materials.some(m=>m.id===s.id && m.isRequired)))) {
      throw Error("C33 has been edited since installation. Review the existing material.");
    }
    const changed = c.test.passingPercent!==70 || c.autoIssueCertificate!==true;
    c.test.passingPercent=70;
    c.autoIssueCertificate=true;
    return changed;
  }
  const ids=new Set(db.assignments.filter(a=>a.courseId===COURSE_ID).map(a=>a.id));
  if(c.lessons?.length || c.test?.questions?.length || db.testAttempts.some(t=>ids.has(t.assignmentId)) ||
      db.assignments.some(a=>ids.has(a.id)&&(a.activeTestStartedAt || Object.keys(a.materialProgress??{}).length ||
        (!["completed","test_passed"].includes(a.status) && (a.startedAt || a.completedAt ||
          (a.status && !["not_started","test_available","materials_completed"].includes(a.status))))))) {
    throw Error("Existing ERM work found. Review before importing.");
  }
  const questions=exam.map(([questionText,a,b,d,answer,explanation],i)=>{
    const id="erm3604_q"+(i+1);
    return {id,questionText,type:"single_choice",sortOrder:i+1,source:{explanation,assessmentRevision:revision},
      options:[a,b,d].map((optionText,j)=>({id:id+"_"+j,optionText,sortOrder:j+1,isCorrect:j===answer}))};
  });
  const test={...c.test,id:c.test?.id||"erm3604_test",title:"Engine Room Resource Management · Final assessment",
    description:"Final theory assessment",questions,attemptsLimit:3,passingPercent:70,timeLimitMinutes:30,
    allowRetake:true,showResultToUser:true,status:"active"};
  c.lessons=structuredClone(lessons);
  c.isSequential=true;
  c.autoIssueCertificate=true;
  c.test=test;
  return true;
}
