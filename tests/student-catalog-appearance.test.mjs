import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildPreviewExerciseGroups } from '../src/components/exercises-preview/exercisePreviewGroups.ts';
import { exerciseCovers } from '../src/components/catalog-appearance/visuals.ts';
import { catalogAppearanceKey, parseCatalogAppearance, readCatalogAppearance, writeCatalogAppearance } from '../src/components/catalog-appearance/preference.ts';

test('existing students default to Classic; invalid and old prototype values are ignored', () => {
  const values=new Map([['idil-theme','light'],['idil-student-hero-theme-v1','space'],['idil-catalog-view-v3','modern']]);
  const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  assert.equal(readCatalogAppearance(storage,'student-a'),'classic');
  for(const value of [null,undefined,'unknown','<script>'])assert.equal(parseCatalogAppearance(value),'classic');
  for(const value of ['classic','dynamic','modern','explore'])assert.equal(parseCatalogAppearance(value),value);
});
test('student preferences are isolated, persist on reread, and never change themes', () => {
  const values=new Map([['idil-theme','dark'],['idil-accent','purple'],['idil-student-hero-theme-v1','forest']]);
  const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  writeCatalogAppearance(storage,'student-a','modern');writeCatalogAppearance(storage,'student-b','explore');
  assert.equal(readCatalogAppearance(storage,'student-a'),'modern');assert.equal(readCatalogAppearance(storage,'student-b'),'explore');
  assert.equal(readCatalogAppearance(storage,'student-c'),'classic');assert.equal(readCatalogAppearance(storage,null),'classic');
  writeCatalogAppearance(storage,null,'dynamic');assert.equal(values.size,5);
  assert.equal(values.get('idil-theme'),'dark');assert.equal(values.get('idil-accent'),'purple');assert.equal(values.get('idil-student-hero-theme-v1'),'forest');
  writeCatalogAppearance(storage,'student-a','classic');assert.equal(readCatalogAppearance(storage,'student-a'),'classic');
  assert.notEqual(catalogAppearanceKey('a:b'),catalogAppearanceKey('a%3Ab'));
});
test('blocked storage degrades to Classic and a writable current view', () => {
  const blocked={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
  assert.equal(readCatalogAppearance(blocked,'student-a'),'classic');assert.doesNotThrow(()=>writeCatalogAppearance(blocked,'student-a','dynamic'));
});
test('every currently authorized catalogue entry has a unique existing raster cover', () => {
  const groups=buildPreviewExerciseGroups(true);const covers=new Set();
  for(const g of groups)for(const ex of g.exercises){
    const src=exerciseCovers[ex.slug];assert.ok(src,`missing ${ex.slug}`);assert.match(src,/\.webp$/);
    assert.ok(fs.existsSync(new URL('../public'+src,import.meta.url)),src);assert.ok(!covers.has(src),`duplicate ${ex.slug}`);covers.add(src);
  }
});
test('permission-specific categories and suspended exercises remain controlled by the current catalogue', () => {
  const basic=buildPreviewExerciseGroups(false),enabled=buildPreviewExerciseGroups(true);
  assert.ok(!basic.some(g=>g.id==='paragraph-exercises'));assert.ok(enabled.some(g=>g.id==='paragraph-exercises'));
  assert.deepEqual(enabled.filter(g=>g.id!=='paragraph-exercises'),basic);
  assert.ok(!basic.some(g=>g.exercises.some(e=>e.slug==='goz-kaslari')));
  assert.ok(basic.find(g=>g.id==='word-games').exercises.some(e=>e.slug==='parca-dedektifi'));
});
