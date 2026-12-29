import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { diffScenes } from '../src/sceneDiff.js';
import { SceneBuilder } from '../src/sceneBuilder.js';
import { validateSceneMinimum } from '../src/sceneProvider.js';

const loadJson = async (relPath) =>
  JSON.parse(await readFile(new URL(relPath, import.meta.url), 'utf8'));

// Tiny mock THREE namespace to verify SceneBuilder's incremental entity management in Node.
class MockVector3 {
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
}

class MockGroup {
  constructor() {
    this.name = '';
    this.children = [];
    this.position = new MockVector3();
    this.scale = new MockVector3(1, 1, 1);
    this.rotation = { y: 0 };
    this.userData = {};
  }
  add(child) {
    this.children.push(child);
  }
  remove(child) {
    this.children = this.children.filter((c) => c !== child);
  }
  traverse(fn) {
    fn(this);
    for (const c of this.children) {
      if (typeof c.traverse === 'function') c.traverse(fn);
      else fn(c);
    }
  }
}

const mockTHREE = { Group: MockGroup };

function createSpyResolver() {
  const stats = { resolved: [], appearanceUpdated: [] };
  return {
    stats,
    resolveContent(structure) {
      stats.resolved.push(structure.id);
      const g = new MockGroup();
      g.name = `${structure.id}__content`;
      let disposed = false;
      g.geometry = {
        dispose() {
          disposed = true;
        },
      };
      g.isDisposed = () => disposed;
      return g;
    },
    updateAppearance(_container, appearance) {
      stats.appearanceUpdated.push(appearance.colorHex);
    },
  };
}

test('shared era JSON files pass baseline schema checks', async () => {
  const era1776 = await loadJson('../../shared/scenes/1776.json');
  const eraModern = await loadJson('../../shared/scenes/modern.json');

  validateSceneMinimum(era1776);
  validateSceneMinimum(eraModern);

  assert.equal(era1776.id, '1776');
  assert.equal(eraModern.id, 'modern');
  assert.equal(era1776.coordinateSystem.mode, 'local_tabletop');
  assert.equal(eraModern.coordinateSystem.mode, 'local_tabletop');
});

test('diffScenes accurately classifies reused, updated, added, and removed structures (1776 -> modern)', async () => {
  const era1776 = await loadJson('../../shared/scenes/1776.json');
  const eraModern = await loadJson('../../shared/scenes/modern.json');

  const diff = diffScenes(era1776, eraModern);

  assert.equal(diff.fromEraId, '1776');
  assert.equal(diff.toEraId, 'modern');
  assert.equal(diff.environmentChanged, true);

  assert.deepEqual(
    diff.reused.map((s) => s.id).sort(),
    ['commons_well', 'harbor_quay', 'old_town_hall', 'water_channel']
  );
  assert.deepEqual(
    diff.updated.map((u) => u.id).sort(),
    ['corner_warehouse', 'market_row']
  );
  assert.deepEqual(
    diff.removed.map((s) => s.id).sort(),
    ['coopers_shop', 'harbor_tavern', 'liberty_oak', 'wooden_pier']
  );
  assert.deepEqual(
    diff.added.map((s) => s.id).sort(),
    ['civic_annex', 'glass_tower', 'plaza_sculpture', 'plaza_tree_east', 'plaza_tree_west', 'transit_pavilion']
  );
});

test('SceneBuilder reuses unchanged instances, updates minimally, adds new, and disposes removed', async () => {
  const era1776 = await loadJson('../../shared/scenes/1776.json');
  const eraModern = await loadJson('../../shared/scenes/modern.json');

  const rootGroup = new MockGroup();
  const resolver = createSpyResolver();
  const builder = new SceneBuilder({ THREE: mockTHREE, rootGroup, assetResolver: resolver });

  // Initial load builds every 1776 structure once.
  builder.applyScene(era1776, { animate: false });
  assert.equal(resolver.stats.resolved.length, era1776.structures.length);

  const oldTownHallBefore = builder.getEntry('old_town_hall').group;
  const oldTownHallContentBefore = builder.getEntry('old_town_hall').content;
  const woodenPierContent = builder.getEntry('wooden_pier').content;

  // Switch to Modern: only updated-geometry + added structures should resolve!
  resolver.stats.resolved = [];
  const diff = builder.applyScene(eraModern, { animate: false });

  assert.equal(builder.getEntry('old_town_hall').group, oldTownHallBefore);
  assert.equal(builder.getEntry('old_town_hall').content, oldTownHallContentBefore);
  assert.equal(woodenPierContent.isDisposed(), true);
  assert.equal(builder.getEntry('wooden_pier'), null);
  assert.equal(diff.counts.reused, 4);
  assert.deepEqual(
    resolver.stats.resolved.sort(),
    [
      'civic_annex',
      'corner_warehouse',
      'glass_tower',
      'market_row',
      'plaza_sculpture',
      'plaza_tree_east',
      'plaza_tree_west',
      'transit_pavilion',
    ]
  );
  assert.equal(rootGroup.children.length, eraModern.structures.length);
});

test('SceneBuilder updates appearance and transform in place without rebuilding geometry', () => {
  const baseScene = {
    schemaVersion: '1.0.0',
    id: 'a',
    eraName: 'A',
    year: 1800,
    environment: { groundColorHex: '#aaa' },
    structures: [
      {
        id: 'hall',
        name: 'Hall',
        category: 'building',
        transform: { position: { x: 0, y: 0, z: 0 }, rotationY: 0, scale: { x: 1, y: 1, z: 1 } },
        geometry: { type: 'box', width: 2, height: 2, depth: 2 },
        appearance: { colorHex: '#111111', materialStyle: 'brick' },
      },
    ],
  };

  const recoloredScene = {
    ...baseScene,
    id: 'b',
    structures: [
      {
        ...baseScene.structures[0],
        transform: { position: { x: 1, y: 0, z: 2 }, rotationY: 45, scale: { x: 1, y: 1, z: 1 } },
        appearance: { colorHex: '#223344', materialStyle: 'stone' },
      },
    ],
  };

  const rootGroup = new MockGroup();
  const resolver = createSpyResolver();
  const builder = new SceneBuilder({ THREE: mockTHREE, rootGroup, assetResolver: resolver });

  builder.applyScene(baseScene, { animate: false });
  const contentBefore = builder.getEntry('hall').content;
  resolver.stats.resolved = [];

  builder.applyScene(recoloredScene, { animate: false });

  assert.equal(resolver.stats.resolved.length, 0, 'geometry must NOT be rebuilt');
  assert.deepEqual(resolver.stats.appearanceUpdated, ['#223344']);
  assert.equal(builder.getEntry('hall').content, contentBefore);
  assert.equal(builder.getEntry('hall').group.position.x, 1);
  assert.equal(builder.getEntry('hall').group.position.z, 2);
});
