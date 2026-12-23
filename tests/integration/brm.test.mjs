import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { startTestServer } from "../helpers/test-server.mjs";

test("C08 import, 44 steps, 20/30 fail, 21/30 pass, existing template, manual certificate",{
  skip:!existsSync(new URL("../../data/brm/course-data.js",import.meta.url))
},async()=>{
  const {COURSE_ID,TITLE,install,steps}=await import("../../scripts/brm/catalog.mjs");
  const {record,nextStep}=await import("../../scripts/brm/progress.mjs");
  const first=await startTestServer({smtp:false,inProcess:true});
  const db=first.readDb();
  await first.stop();
  const a=db.assignments[0];
  const c={...db.courses[0],id:COURSE_ID,title:TITLE,lessons:[{materials:Array.from({length:3},()=>({type:'video'}))}],
    test:{id:'prior_test',questions:Array(10).fill({}),passingPercent:70,attemptsLimit:3,status:'active'},autoIssueCertificate:true};
  const template=c.certificateTemplateHtml;
  db.courses.push(c);
  db.users.find(u=>u.id===a.userId).photoUrl="/uploads/test-only.png";
  a.courseId=c.id;
  a.status="not_started";a.startedAt="";a.progressPercent=0;
  assert(install(c));assert(!install(c));
  assert.equal(c.certificateTemplateHtml,template);
  assert.equal(c.autoIssueCertificate,false);
  assert.equal(c.test.passingPercent,70);
  assert(!record(a,{key:"10-check",type:"check",answers:[1,2,1]}));
  let now=Date.now()-86400000;
  for(const s of steps) {
    const key=s.key;
    assert.equal(nextStep(a),s.index);
    if(s.video) {
      assert(record(a,{key,type:"play",at:0},now));
      for(let t=4;t<=s.video.seconds;t+=4) {
        now+=2000;
        assert(record(a,{key,type:t===s.video.seconds?"pause":"tick",at:t},now));
      }
    } else {
      const e=s.m.exercise;
      const answers=s.part==="check" ? [0,1,2] : e.type==="match"?e.rows.map(r=>r[1]):e.type==="sort"?[...e.evidence.map((_,i)=>i),...e.correct]:e.steps.map(r=>r[2]);
      if(s.part==="exercise" && e.evidence) {
        assert(!record(a,{key,type:s.part,answers:e.correct},now));
        assert(!record(a,{key,type:s.part,answers:[0,1,3,2,...e.correct]},now));
      }
      assert(record(a,{key,type:s.part,answers},now));
    }
  }
  assert.equal(nextStep(a),44);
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
    assert.equal((await get(detail+"/learn/")).response.status,200);
    assert.equal((await get(detail+"/learn/media/02-2.mp4")).response.status,200);
    assert.equal((await get(detail+"/learn/media/02-1.mp4")).response.status,404);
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
      assert.equal(current.certificates.length,0);
    }
    const result=app.readDb();
    assert.equal(result.testAttempts.at(-1).scorePercent,70);
    assert.equal(result.courses.find(x=>x.id===c.id).certificateTemplateHtml,template);
    assert.equal(result.certificates.length,0);
    assert.match((await get(detail)).text,/requires manual approval/);
    assert.equal(result.assignments[0].status,"completed");
    assert.match((await get(preview.examUrl)).text,/Test unavailable/);
  } finally {await app.stop();}
});

test("C08 tolerates jitter at 2x without credit for seeks, pauses, jumps or duplicate playback",async()=>{
  const {createProgress}=await import("../../scripts/learning-progress.mjs");
  const steps=[{id:"sample",key:"sample",index:0,video:{seconds:240}}];
  const {record,nextStep}=createProgress(steps,()=>true,"brm");
  const a={},b={};
  const send=(a,type,at,time)=>assert(record(a,{key:"sample",type,at},time));
  send(a,"play",0,1000);
  for(let i=1;i<=30;i++){
    const lag=[0,1250,20,350,2400,50][i%6];
    send(a,i===30?"pause":"tick",i*8,1000+i*4000+lag);
  }
  assert.equal(a.materialProgress.sample.viewPercent,100);
  assert.equal(nextStep(a),1);
  send(b,"play",0,1000);
  send(b,"tick",8,5000);
  send(b,"seek",216,5100);
  send(b,"play",216,5200);
  send(b,"pause",224,9200);
  send(b,"tick",232,13200);
  send(b,"play",0,14000);
  send(b,"tick",8,18000);
  send(b,"tick",216,22000);
  send(b,"tick",240,80000);
  assert.deepEqual(b.materialProgress.sample.ranges,[[0,8],[216,224]]);
  assert.equal(nextStep(b),0);
});
