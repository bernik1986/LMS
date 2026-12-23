import { COURSE_ID, revision } from "./catalog.mjs";

// The deployment verifies installed content and reports policy without changing enrolments.
export async function verifyC33(prisma) {
  const course=await prisma.course.findUnique({where:{id:COURSE_ID},include:{
    lessons:{select:{source:true,materials:{select:{isRequired:true}}}},test:{include:{_count:{select:{questions:true}}}}
  }});
  const testRecords=await prisma.user.count({where:{id:{startsWith:"erm_check_"},email:{endsWith:"@example.invalid"}}});
  const testCertificates=await prisma.certificate.count({where:{courseId:COURSE_ID,userId:{startsWith:"erm_check_"}}});
  const report={modules:course?.lessons.length,required:course?.lessons.flatMap(l=>l.materials).filter(m=>m.isRequired).length,
    questions:course?.test?._count.questions,pass:course?.test?.passingPercent,autoIssue:course?.autoIssueCertificate,
    template:!!course?.certificateTemplateHtml,testRecords,testCertificates};
  console.log("C33 verification",JSON.stringify(report));
  if(!course || !course.lessons.every(l=>l.source?.revision===revision) || report.modules!==10 || report.required!==45 ||
      !report.template || testRecords || testCertificates) throw Error("C33 package verification failed");
}
