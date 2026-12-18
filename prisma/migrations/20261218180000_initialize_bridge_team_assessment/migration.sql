-- Keep the assessment inactive until its questions have been entered and verified.
INSERT INTO "Test" ("id", "courseId", "title", "passingPercent", "status")
SELECT 'test_bridge_team_and_resource_management', "id", 'Final test', 70, 'inactive'
FROM "Course"
WHERE "id" = 'catalog_bridge-resource-management-and-bridge-team_4319e8ac'
  AND lower(trim("title")) = 'bridge team and resource management'
ON CONFLICT ("courseId") DO NOTHING;
