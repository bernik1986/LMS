import { loadLocalEnv } from "../env.mjs";
import { createPrismaClient } from "../prisma-db.mjs";
import { COURSE_ID, TITLE, revision, install, integrated, steps } from "./catalog.mjs";
import { pathToFileURL } from "node:url";

const include={
  lessons:{orderBy:{sortOrder:"asc"},include:{materials:true}},
  test:{include:{
    questions:{orderBy:{sortOrder:"asc"},include:{options:{orderBy:{sortOrder:"asc"}}}},
    attempts:{select:{id:true,source:true,status:true,scorePercent:true,answers:true}}
  }},
  assignments:{select:{id:true,status:true,startedAt:true,completedAt:true,progressPercent:true,
    activeTestStartedAt:true,materialProgress:true}},
  certificates:{select:{id:true,status:true,certificateNumber:true}}
};

function snapshot(c) {
  const ordered=arr=>[...arr].sort((a,b)=>a.id.localeCompare(b.id));
  return JSON.stringify([c.certificateTemplateHtml,c.source,ordered(c.certificates),ordered(c.assignments),c.test.id,
    ordered(c.test.attempts).map(a=>[a.id,a.status,a.scorePercent,a.answers])]);
}

function verify(c,installing) {
  const materials=c.lessons.flatMap(l=>l.materials).filter(m=>m.isRequired);
  const t=c.test;
  if (!integrated(c) || !c.certificateTemplateHtml?.trim() || c.title.trim()!==TITLE ||
    materials.length!==44 || !steps.every(s=>materials.some(m=>m.id===s.id)) ||
    t?.questions.length!==30 || t.questions.some(q=>q.options.length!==3||q.options.filter(o=>o.isCorrect).length!==1) ||
    (installing && (c.autoIssueCertificate || !c.isSequential || t.passingPercent!==70 || t.timeLimitMinutes!==30 ||
      t.attemptsLimit!==3 || t.status!=="active"))) throw Error("C08 verification failed");
  return {modules:c.lessons.length,required:materials.length,questions:t.questions.length,pass:t.passingPercent,
    minutes:t.timeLimitMinutes,autoIssue:c.autoIssueCertificate,template:true,revision};
}

// Keep the existing course ID, test ID, template, old attempts, enrolments and certificates.
export async function provision(prisma,mode) {
  return prisma.$transaction(async tx=>{
    if(mode==="apply")await tx.$queryRaw`SELECT id FROM "Course" WHERE id=${COURSE_ID} FOR UPDATE`;
    const get=()=>tx.course.findUnique({where:{id:COURSE_ID},include});
    const c=await get();
    if(!c?.test)throw Error("C08 unavailable");
    if(mode==="verify" || integrated(c))return verify(c,mode==="apply");
    const before=snapshot(c),old=c.test,oldLesson=c.lessons[0]?.id;
    if(old.attempts.some(a=>a.status==="in_progress"))throw Error("C08 exam still in progress");
    install(c);
    const plan=verify(c,true);
    if(mode!=="apply")return {plan};
    for(const a of old.attempts) {
      // Preserve the question wording, options and marking for older reports.
      if(a.source?.questionSnapshots?.length || a.source?.reportQuestionSnapshots?.length)continue;
      if(!a.answers?.every(row=>old.questions.some(q=>q.id===row.questionId)))throw Error("Unrecognised C08 paper");
      await tx.testAttempt.update({where:{id:a.id},data:{source:{...a.source,questionSnapshots:old.questions,
        passingPercent:old.passingPercent,timeLimitMinutes:old.timeLimitMinutes}}});
    }
    await tx.course.update({where:{id:COURSE_ID},data:{isSequential:true,autoIssueCertificate:false}});
    await tx.lesson.delete({where:{id:oldLesson,courseId:COURSE_ID}});
    const lessons=[],materials=[],questions=[],options=[];
    for (const {materials:items,...lesson} of c.lessons) {
      lessons.push({...lesson,courseId:COURSE_ID});
      for(const row of items)materials.push({...row,lessonId:lesson.id});
    }
    await tx.lesson.createMany({data:lessons});
    await tx.material.createMany({data:materials});
    const t=c.test;
    await tx.test.update({where:{id:old.id,courseId:COURSE_ID},data:{title:t.title,description:t.description,
      timeLimitMinutes:t.timeLimitMinutes,showResultToUser:true,allowRetake:true}});
    const removed=await tx.testQuestion.deleteMany({where:{testId:t.id,id:{in:old.questions.map(q=>q.id)}}});
    if(removed.count!==10)throw Error("C08 questions changed");
    for(const {options:items,...q} of t.questions) {
      questions.push({...q,testId:t.id});
      for(const row of items) options.push({...row,questionId:q.id});
    }
    await tx.testQuestion.createMany({data:questions});
    await tx.testOption.createMany({data:options});
    const after=await get();
    if(snapshot(after)!==before)throw Error("C08 certificate or history changed");
    return {...verify(after,true),templateAndHistoryPreserved:true};
  },{isolationLevel:"Serializable",maxWait:10000,timeout:30000});
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  loadLocalEnv();
  if(!process.env.DATABASE_URL) throw Error("Database not configured");
  const prisma=createPrismaClient();
  try{
    const mode=process.argv.includes("--verify")?"verify":process.argv.includes("--apply")?"apply":"plan";
    console.log("C08",mode,JSON.stringify(await provision(prisma,mode)));
  } catch(e) {
    console.error("C08 provision failed",e.code??(e.constructor===Error?e.message:"database error"));
    process.exitCode=1;
  } finally {await prisma.$disconnect();}
}
