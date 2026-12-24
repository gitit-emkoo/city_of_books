import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';
const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const start = source.indexOf('function addRouteScenery(id) {');
const end = source.indexOf('function buildRouteArea(id) {', start);
assert.ok(start >= 0 && end > start);
function render(id) {
  const scene = new THREE.Scene();
  const ctx = { THREE, scene }; vm.createContext(ctx);
  vm.runInContext(source.slice(start, end) + `\naddRouteScenery(${JSON.stringify(id)});`, ctx);
  return scene.children;
}
test('seaside has water, beach, cottages, pier and no portal colliders', () => {
  const objects = render('seaside');
  assert.ok(objects.length > 100);
  const colors = new Set(objects.map(o => o.material.color.getHex()));
  for (const color of [0x4fabc0, 0xe8d39b, 0xf0d7b0, 0xa97a4c]) assert.ok(colors.has(color));
  assert.ok(objects.every(o => o.geometry !== undefined && !o.userData.type && !o.userData.routePortal));
});
test('each cave has unique mineral colors without adding solid wall meshes', () => {
  for (const [id,color] of [['cave2',0x89719c],['cave3',0x5d9caa],['cave4',0xd5ac62]]) {
    const objects = render(id); assert.ok(objects.length > 12);
    assert.ok(objects.some(o => o.material.color.getHex() === color));
    assert.ok(objects.every(o => !o.userData.type && !o.userData.routePortal));
  }
});
test('all route maps invoke scenery without changing transition code', () => {
  const route = source.slice(end, source.indexOf('function travelRoute', end));
  assert.match(route, /addRouteScenery\(id\)/);
  for (const id of ['cave2','cave3','cave4','seaside']) assert.ok(source.includes(`'${id}'`));
});
