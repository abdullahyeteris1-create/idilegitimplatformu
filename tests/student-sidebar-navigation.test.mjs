import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { navItems, statisticsNavItems } from "../src/components/student-panel-preview/data.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("student sidebar has the approved order and only requested statistics links", () => {
  assert.deepEqual(navItems.map((item) => item.label), [
    "Eğitim Programım", "Ana Sayfa", "Egzersizler", "Mental Aritmetik", "Oyun Odaları", "Ayarlar",
  ]);
  assert.deepEqual(statisticsNavItems.map((item) => [item.label, item.href]), [
    ["Okuma Testlerim", "/ogrenci/okuma-testlerim"],
    ["Raporlarım", "/ogrenci/istatistikler"],
    ["Sonuçlarım", "/sonuc"],
  ]);
  assert.ok(![...navItems, ...statisticsNavItems].some((item) => ["Öğrenci Paneli", "Çalışmalarım", "Profilim", "Rozetlerim", "Zihin Arenası"].includes(item.label)));
});

test("statistics navigation starts closed and opens on active child routes", () => {
  const navigation = source("src/components/student-panel-preview/StudentSidebarNavigation.tsx");
  assert.match(navigation, /useState\(false\)/);
  assert.match(navigation, /const statisticsOpen = statisticsActive \|\| manuallyOpen/);
  assert.match(navigation, /aria-current=\{isActivePath\(pathname, item\.href\) \? "page" : undefined\}/);
});

test("all catalog appearances and the classic panel use the shared menu and original local logo", () => {
  const views = ["DynamicCatalog.tsx", "ModernCatalog.tsx", "ExplorationCatalog.tsx"];
  for (const view of views) assert.match(source(`src/components/catalog-appearance/${view}`), /StudentSidebarNavigation/);
  assert.match(source("src/components/student-panel-preview/StudentPanelPreview.tsx"), /StudentSidebarNavigation/);
  assert.match(source("src/components/student-panel-preview/StudentSidebarNavigation.tsx"), /\/assets\/idil-hizli-okuma-logo\.webp/);
  const logo = fs.readFileSync(path.join(root, "public/assets/idil-hizli-okuma-logo.webp"));
  assert.equal(logo.toString("ascii", 0, 4), "RIFF");
  assert.equal(logo.toString("ascii", 8, 12), "WEBP");
});

test("Arena stays hidden without deleting student routes, access guards, or the existing shortcut component", () => {
  const navigation = source("src/components/student-panel-preview/StudentSidebarNavigation.tsx");
  const panel = source("src/components/student-panel-preview/StudentPanelPreview.tsx");
  assert.match(navigation, /STUDENT_ARENA_NAV_VISIBLE = false/);
  assert.match(panel, /STUDENT_ARENA_NAV_VISIBLE && showArena && <ArenaJoinCard\/>/);
  assert.ok(fs.existsSync(path.join(root, "src/app/ogrenci/zihin-arenasi/page.tsx")));
});

test("settings retains profile access and links to badges", () => {
  assert.match(source("src/components/student-panel-preview/StudentAccountMenu.tsx"), /href="\/ogrenci\/profil"[\s\S]*Profilim/);
  assert.match(source("src/components/student-panel-preview/StudentAccountMenu.tsx"), /href="\/ogrenci\/rozetlerim"[\s\S]*Rozetlerim/);
  assert.match(source("src/app/ogrenci/profil/StudentProfileClient.tsx"), /href="\/ogrenci\/rozetlerim"/);
});
