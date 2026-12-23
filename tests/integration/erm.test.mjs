import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { startTestServer } from "../helpers/test-server.mjs";
import { checkStudent } from "../../scripts/erm/acceptance.mjs";

test("C33 acceptance marker cannot be inferred from a student's display name or email",()=>{
  assert.equal(checkStudent({email:"c33@example.invalid",role:"student"}),false);
  assert.equal(checkStudent({role:"student",source:{c33Acceptance:"wrong"}}),false);
  assert.equal(checkStudent(undefined),false);
});

test("C33 import, 45 steps, 20/30 fail, 21/30 pass, existing template, one automatic certificate",{
  skip:!existsSync(new URL("../../data/erm/course-data.js",import.meta.url))
},async()=>{
  const {COURSE_ID,TITLE,install,steps}=await import("../../scripts/erm/catalog.mjs");
  const {record,nextStep}=await import("../../scripts/erm/progress.mjs");
  const first=await startTestServer({smtp:false,inProcess:true});
  const db=first.readDb();
  await first.stop();
  const a=db.assignments[0];
  const c={...db.courses[0],id:COURSE_ID,title:TITLE,lessons:[],test:null,autoIssueCertificate:false};
  const template=c.certificateTemplateHtml;
  db.courses.push(c);
  db.users.find(u=>u.id===a.userId).photoUrl="/uploads/test-only.png";
  a.courseId=c.id;
  a.status="not_started";a.startedAt="";a.progressPercent=0;
  assert(install(db));assert(!install(db));
  assert.equal(c.certificateTemplateHtml,template);
  assert.equal(c.autoIssueCertificate,true);
  assert.equal(c.test.passingPercent,70);
  assert(!record(a,{key:"10-check",type:"check",answers:[1,2,1]}));
  let now=Date.now()-86400000;
  for(const s of steps) {
    const key=s.key;
    assert.equal(nextStep(a),s.index);
    if(s.video) {
      assert(record(a,{key,type:"play",at:0},now));
      for(let t=4;t<=s.video.seconds;t+=4) {
        now+=4000;
        assert(record(a,{key,type:t===s.video.seconds?"pause":"tick",at:t},now));
      }
    } else {
      const e=s.m.exercise;
      const answers=s.part==="check" ? [0,1,2] : e.type==="match"?e.rows.map(r=>r[1]):e.type==="sort"?e.correct:e.steps.map(r=>r[2]);
      assert(record(a,{key,type:s.part,answers},now));
    }
  }
  assert.equal(nextStep(a),45);
  const app=await startTestServer({seedDb:db,inProcess:true,smtp:false});
  try {
    const cookie=await app.login("student@example.com","Student123!");
    const detail="/dashboard/courses/"+a.id;
    await app.cacheCsrf(detail,cookie);
    const get=path=>app.request(path,{headers:{cookie}});
    const preview=JSON.parse((await get(detail+"/learn/state")).text);
    assert.equal(preview.course.exam,undefined);
    assert.equal(preview.state.canTake,true);
    assert.equal(preview.state.passMark,70);
    assert.equal((await get(detail+"/learn/course-data.js")).response.status,404);
    for(const n of [20,21]){
      const html=(await get(preview.examUrl)).text;
      const fields={};
      for(const field of ["assessmentPaperVersion","attemptStartedAt"]) {
        fields[field]=html.match(new RegExp('name="'+field+'" value="([^"]+)"'))[1];
      }
      c.test.questions.forEach((q,i)=>fields[q.id]=q.options.find(o=>o.isCorrect===(i<n)).id);
      assert.equal((await app.postForm(preview.examUrl,fields,cookie)).response.status,303);
      const current=app.readDb();
      assert.equal(current.testAttempts.at(-1).status,n===21?"passed":"failed");
      assert.equal(current.certificates.length,n===21?1:0);
    }
    const result=app.readDb();
    assert.equal(result.testAttempts.at(-1).scorePercent,70);
    assert.equal(result.certificates[0].snapshotCertificateTemplateHtml,template);
    assert.equal(result.certificates[0].status,"issued");
    assert.equal(result.certificates[0].courseId,c.id);
    assert.equal(result.assignments[0].status,"completed");
    assert.match((await get(preview.examUrl)).text,/Test unavailable/);
    const pdf=await get("/certificates/"+result.certificates[0].id+".pdf");
    assert.equal(pdf.body.subarray(0,5).toString(),"%PDF-");
    assert.equal(app.readDb().certificates.length,1);
  } finally {await app.stop();}
});
