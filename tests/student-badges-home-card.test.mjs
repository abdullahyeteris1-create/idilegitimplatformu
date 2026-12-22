import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const homeCardSource = await readFile(
  "src/components/student-panel-preview/StudentPanelPreview.tsx",
  "utf8",
);
const badgesPageSource = await readFile(
  "src/app/ogrenci/rozetlerim/page.tsx",
  "utf8",
);

test("ana sayfa son çalışma listesini üç kayıtla sınırlar ve tüm rozetlere giden sayfayı korur", () => {
  assert.match(homeCardSource, /TodaysProgramTasksCard/);
  assert.match(homeCardSource, /const recentResults = useMemo<ExerciseResult\[]>\(\(\) => allResults\.slice\(0, 3\)/);
  assert.match(homeCardSource, /href="\/ogrenci\/rozetlerim"/);
  assert.match(homeCardSource, /function BadgeSummary/);
});

test("Rozetlerim sayfası tam badge listesini korur", () => {
  assert.match(badgesPageSource, /badges\.map\(\(badge\)/);
  assert.doesNotMatch(badgesPageSource, /badges\.slice\(0, 3\)/);
});
