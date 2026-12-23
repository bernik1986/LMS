import { readFileSync } from "node:fs";
import { loadLocalEnv } from "../env.mjs";
import { createPrismaClient } from "../prisma-db.mjs";
import { COURSE_ID, TITLE, revision, install } from "./catalog.mjs";
import { checkStudent } from "./acceptance.mjs";
import { pathToFileURL } from "node:url";

const include={lessons:{orderBy:{sortOrder:"asc"},include:{materials:true}},
  test:{include:{questions:{include:{options:true}},_count:{select:{attempts:true}}}},
  assignments:{select:{id:true,courseId:true,startedAt:true,completedAt:true,status:true,activeTestStartedAt:true,materialProgress:true}},
  _count:{select:{certificates:true}}};

async function prepareCheck(tx, data) {
  const {token,passwordHash}=data;
  if (!/^[a-f0-9]{32}$/.test(token) || !/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(passwordHash) || data.revision!==revision) {
    throw Error("Invalid acceptance enrolment");
  }
  const id="erm_check_"+token;
  const previous=await tx.user.findUnique({where:{id}});
  if(previous){
    if (!checkStudent(previous) || previous.passwordHash!==passwordHash) throw Error("Unexpected account");
    return;
  }
  await tx.user.create({data:{id,role:"student",passwordHash,email:"c33-"+token+"@example.invalid",
    firstNameEn:"TEST ONLY",lastNameEn:"NOT VALID",position:"SYSTEM TEST",company:"TEST ONLY",
    courseNotificationsEnabled:true,source:{c33Acceptance:token},
    assignments:{create:{id:"check_"+token,courseId:COURSE_ID,materialProgress:{}}}}});
}

// Only the C33 structure, exam policy and auto-issue flag are written. No updates to historical records.
export async function provision(prisma,{apply=false,account=null}={}) {
  return prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM "Course" WHERE id=${COURSE_ID} FOR UPDATE`;
    const c=await tx.course.findUnique({where:{id:COURSE_ID},include});
    if(!c || c.title.trim()!==TITLE || c.status!=="active") throw Error("Expected active C33 with the audited title");
    const template=c.certificateTemplateHtml;
    const design=JSON.stringify(c.source);
    const previousCertificates=c._count.certificates;
    const before={lessons:c.lessons.length,questions:c.test?.questions.length??0,
      attempts:c.test?._count.attempts??0,enrolments:c.assignments.length,autoIssue:c.autoIssueCertificate};
    console.log("C33 preflight",JSON.stringify(before));
    if(!template?.trim())throw Error("C33 has no certificate template");
    const initial=!c.lessons.length;
    if(initial && before.attempts)throw Error("Unexpected assessment history");
    const changed=install({courses:[c],assignments:c.assignments,testAttempts:[]});
    if(!apply) return {changed,revision};
    if(changed) {
      await tx.course.update({where:{id:COURSE_ID},data:{isSequential:true,autoIssueCertificate:true}});
      if(initial) {
        const lessons=[],materials=[],questions=[],options=[];
        for (const {materials:items,...lesson} of c.lessons) {
          lessons.push({...lesson,courseId:COURSE_ID});
          for(const row of items)materials.push({...row,lessonId:lesson.id});
        }
        await tx.lesson.createMany({data:lessons});
        await tx.material.createMany({data:materials});
        const t=c.test;
        const config={title:t.title,description:t.description,attemptsLimit:t.attemptsLimit,passingPercent:t.passingPercent,
          timeLimitMinutes:t.timeLimitMinutes,showResultToUser:true,allowRetake:true,status:"active"};
        await tx.test.upsert({where:{courseId:COURSE_ID},update:config,create:{...config,id:t.id,courseId:COURSE_ID}});
        for(const {options:items,...q} of t.questions) {
          questions.push({...q,testId:t.id});
          for(const row of items) options.push({...row,questionId:q.id});
        }
        await tx.testQuestion.createMany({data:questions});
        await tx.testOption.createMany({data:options});
      } else {
        await tx.test.update({where:{courseId:COURSE_ID},data:{passingPercent:70}});
      }
    }
    const after=await tx.course.findUnique({where:{id:COURSE_ID},include});
    const required=after.lessons.flatMap(l=>l.materials).filter(m=>m.isRequired).length;
    if (after.certificateTemplateHtml!==template || JSON.stringify(after.source)!==design ||
      after._count.certificates!==previousCertificates || !after.autoIssueCertificate ||
      !after.isSequential || required!==45 || after.lessons.length!==10 || after.test?.passingPercent!==70 ||
      after.test.questions.length!==30 || after.test.attemptsLimit!==3 || after.test.timeLimitMinutes!==30 ||
      after.test.questions.some(q=>q.options.length!==3||q.options.filter(o=>o.isCorrect).length!==1)) {
      throw Error("C33 invariants failed. Rolling back");
    }
    if(account)await prepareCheck(tx,account);
    return {revision,changed,required,questions:30,passingPercent:70,autoIssue:true,templatePreserved:true,check:!!account};
  },{isolationLevel:"Serializable",maxWait:10000,timeout:30000});
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  loadLocalEnv();
  if(!process.env.DATABASE_URL) throw Error("Database not configured");
  const prisma=createPrismaClient();
  try{
    const account=process.env.C33_ACCEPTANCE_FILE?JSON.parse(readFileSync(process.env.C33_ACCEPTANCE_FILE,"utf8")):null;
    console.log("C33 result",JSON.stringify(await provision(prisma,{apply:process.argv.includes("--apply"),account})));
  } catch(e) {
    console.error("C33 provision failed",e.code??(e.constructor===Error?e.message:"database error"));
    process.exitCode=1;
  } finally {await prisma.$disconnect();}
}
