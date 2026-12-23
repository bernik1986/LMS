// An optional, short-lived test learner uses the standard password, progress, exam
// and issuance path. Only an installer can give this account its reserved identity.
// Never expose test credentials through public verification or deliver its messages.
export function checkStudent(user) {
  const key=user?.source?.c33Acceptance;
  return typeof key==="string" && /^[0-9a-f]{32}$/.test(key) && user.role==="student" &&
    user.id==="erm_check_"+key && user.email==="c33-"+key+"@example.invalid";
}
export function muteCheckNotifications(db,user,a) {
  if(!checkStudent(user) || a.userId!==user.id || a.courseId!=="wp_course_3604") return;
  db.notifications=db.notifications.filter(n=>n.recipientUserId!==user.id && n.assignmentId!==a.id);
}
export function endCheck(db,user) {
  if(!checkStudent(user)) return;
  const a=db.assignments.filter(row=>row.userId===user.id);
  if(a.length!==1 || a[0].courseId!=="wp_course_3604" || a[0].id!=="check_"+user.source.c33Acceptance) {
    throw Error("Unexpected test enrolment. Manual review required.");
  }
  const certs=new Set(db.certificates.filter(c=>c.userId===user.id && c.assignmentId===a[0].id).map(c=>c.id));
  muteCheckNotifications(db,user,a[0]);
  db.certificateEvents=db.certificateEvents.filter(e=>!certs.has(e.certificateId));
  db.certificates=db.certificates.filter(c=>!certs.has(c.id));
  db.testAttempts=db.testAttempts.filter(t=>t.assignmentId!==a[0].id);
  db.assignments=db.assignments.filter(row=>row.id!==a[0].id);
  db.sessions=db.sessions.filter(s=>s.userId!==user.id);
  db.passwordResetTokens=db.passwordResetTokens.filter(t=>t.userId!==user.id);
  db.users=db.users.filter(u=>u.id!==user.id);
}
