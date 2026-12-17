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

test("ana sayfa rozet özeti kazanılan ilk 3 rozeti ve tam liste bağlantısını gösterir", () => {
  assert.match(homeCardSource, /function BadgeSummary\(/);
  assert.match(homeCardSource, /getStudentXpBadges\(xpSnapshot\)/);
  assert.match(homeCardSource, /earned\.slice\(0, 3\)\.map\(\(badge\)/);
  assert.match(homeCardSource, /href="\/ogrenci\/rozetlerim"/);
});

test("Rozetlerim sayfası tam badge listesini korur", () => {
  assert.match(badgesPageSource, /badges\.map\(\(badge\)/);
  assert.doesNotMatch(badgesPageSource, /badges\.slice\(0, 3\)/);
});
