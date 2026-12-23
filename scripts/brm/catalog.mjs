import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { createHash } from "node:crypto";

export const COURSE_ID = "catalog_bridge-resource-management-and-bridge-team_4319e8ac";
export const TITLE = "BRIDGE TEAM AND RESOURCE MANAGEMENT";
export const packageDir = fileURLToPath(new URL("../../data/brm/", import.meta.url));
const raw = readFileSync(join(packageDir, "course-data.js"), "utf8").trim();
if (!raw.startsWith("window.COURSE=") || !raw.endsWith(";")) throw Error("Invalid BRM package");
const { modules, exam, links, photos } = JSON.parse(raw.slice(14, -1));
export const revision = "bridge-" + createHash("sha256").update(raw).digest("hex").slice(0, 12);
export const steps = [];
export const assets = new Map();
const asset = (path, step = -1) => {
  if (!/^[\w./-]+$/.test(path) || path.includes("..") || path.startsWith("/") || !statSync(join(packageDir,path)).isFile()) throw Error("Invalid BRM file " + path);
  assets.set(path, step);
};
for (const file of ["artwork/course.svg","artwork/hero-bridge.png","index.html","course.css","course.js","resources/BRM-workbook.pdf","media/02-call-A.wav"]) asset(file);
const validQuestion = q => q.length === 6 && q.slice(0,4).every(s => typeof s === "string" && s.trim()) &&
  new Set(q.slice(1,4)).size === 3 && [0,1,2].includes(q[4]) && Boolean(q[5]);
if (modules.length !== 10 || exam.length !== 30 || !exam.every(validQuestion)) throw Error("Invalid BRM assessment");
const lessons = modules.map((m, i) => {
  if (m.n !== String(i+1).padStart(2,"0") || m.check.length !== 3 || !m.check.every(validQuestion)) throw Error("Invalid BRM module");
  const lesson = { id:"brmc08_l"+m.n, title:m.title, description:m.objective, sortOrder:i+1,
    status:"active", isRequired:true, source:{system:"bridge-brm",revision}, materials:[] };
  const first = steps.length;
  function add(part, title, video) {
    const key = video?.key ?? m.n+"-"+part;
    const id = "brmc08_"+key;
    const path = video ? "media/"+key+".mp4" : "";
    const tag = {id, key, part, index:steps.length, m, video};
    steps.push(tag);
    if (video) {
      if (key !== m.n+"-"+(m.n==="02" && part==="1" ? "2" : part) || !(video.seconds > 0) || !video.cues.length) throw Error("Invalid recording");
      for (const ext of ["mp4","jpg","en.vtt"]) asset("media/"+key+"."+ext,tag.index);
    }
    lesson.materials.push({id,title,type:video?"video":"text",content:video ? "brm:"+path : title,
      sortOrder:lesson.materials.length+1,isRequired:true,source:{system:"bridge-brm",key,revision}});
  }
  if(m.n==="02") asset("media/02-call-B.wav",first);
  m.parts.forEach((v,j)=>add(String(j),v.title,v));
  add("exercise",m.exercise.title);
  add("check","Knowledge check · "+m.short);
  for (const [file,title] of [["slides.pdf","Lesson slides"],["worksheet.pdf",m.sheet],["transcript.txt","English transcript"]]) {
    const path="resources/"+m.n+"-"+file;
    asset(path,first);
    lesson.materials.push({id:lesson.id+"_"+file.split(".")[0], type:file.endsWith(".pdf")?"pdf":"download",
      title,content:"brm:"+path,isRequired:false,sortOrder:lesson.materials.length+1,source:{system:"bridge-brm",revision}});
  }
  if(m.figure) asset("artwork/tech/"+m.n+".svg",first);
  return lesson;
});
if (steps.length!==44 || new Set(steps.map(s=>s.id)).size!==44) throw Error("Expected 44 distinct BRM steps");

// The browser receives formative items only. Final questions and their keys stay in the LMS.
export const courseView = {modules,links,photos};
export function integrated(course) {
  return course?.id===COURSE_ID && course.lessons?.length===10 && course.lessons.every(l=>l.source?.revision===revision);
}


export function install(c) {
  if(c.id!==COURSE_ID || c.title.trim()!==TITLE || c.status!=="active" || !c.certificateTemplateHtml?.trim()) {
    throw Error("Expected active C08 with its existing certificate template");
  }
  if(integrated(c))return false;
  if(c.lessons?.length!==1 || c.lessons[0].materials.length!==3 ||
    c.lessons[0].materials.some(m=>m.type!=="video") || c.test?.questions.length!==10 ||
    !c.test?.id || c.test.passingPercent!==70 || c.test.attemptsLimit!==3 || c.test.status!=="active") {
    throw Error("Unexpected previous C08 content");
  }
  if(c.assignments?.some(a=>a.activeTestStartedAt || (!["completed","test_passed"].includes(a.status) &&
    (a.startedAt || a.completedAt || a.progressPercent || Object.keys(a.materialProgress??{}).length)))) {
    throw Error("Live C08 learning activity found. Review before changing editions.");
  }
  const questions=exam.map(([questionText,a,b,d,answer,explanation],i)=>{
    const id="brmc08_q"+(i+1);
    return {id,questionText,type:"single_choice",sortOrder:i+1,source:{explanation,assessmentRevision:revision},
      options:[a,b,d].map((optionText,j)=>({id:id+"_"+j,optionText,sortOrder:j+1,isCorrect:j===answer}))};
  });
  c.lessons=structuredClone(lessons);
  c.test={...c.test,title:"Bridge Team and Resource Management · Final assessment",description:"Final theory assessment",
    questions,timeLimitMinutes:30,allowRetake:true,showResultToUser:true};
  c.isSequential=true;
  c.autoIssueCertificate=false;
  return true;
}
