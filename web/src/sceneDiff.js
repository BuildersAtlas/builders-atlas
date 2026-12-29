/**
 * Pure, renderer-agnostic diff engine for Builder's Atlas scenes.
 *
 * Mirrors the logic in ios/BuildersAtlas/SceneBuilder/SceneDiff.swift so both
 * the Three.js prototype and the native RealityKit app perform identical
 * incremental scene updates when switching historical eras.
 */

function deepEqual(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;

  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;

  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (!deepEqual(a[key], b[key])) return false;
  }
  return true;
}

/**
 * Computes which parts of a structure changed between two eras.
 * Returns an array of reason keys: 'transform', 'geometry', 'appearance', 'assetRef', 'metadata'.
 */
export function getStructureChangeReasons(prev, next) {
  const reasons = [];
  if (!deepEqual(prev.transform, next.transform)) reasons.push('transform');
  if (!deepEqual(prev.geometry, next.geometry)) reasons.push('geometry');
  if (!deepEqual(prev.appearance, next.appearance)) reasons.push('appearance');
  if (!deepEqual(prev.assetRef ?? null, next.assetRef ?? null)) reasons.push('assetRef');
  if (!deepEqual(prev.metadata ?? null, next.metadata ?? null) || prev.name !== next.name || prev.category !== next.category) {
    reasons.push('metadata');
  }
  return reasons;
}

/**
 * Compares two EraScene JSON objects and categorizes every structure into:
 * - added: present only in nextScene
 * - removed: present only in prevScene
 * - updated: present in both, with one or more changed properties
 * - reused: present in both, completely unchanged
 */
export function diffScenes(prevScene, nextScene) {
  const prevMap = new Map((prevScene?.structures ?? []).map((s) => [s.id, s]));
  const nextMap = new Map((nextScene?.structures ?? []).map((s) => [s.id, s]));

  const added = [];
  const updated = [];
  const reused = [];
  const removed = [];

  for (const [id, nextStructure] of nextMap) {
    if (!prevMap.has(id)) {
      added.push(nextStructure);
      continue;
    }

    const prevStructure = prevMap.get(id);
    const reasons = getStructureChangeReasons(prevStructure, nextStructure);

    if (reasons.length === 0) {
      reused.push(nextStructure);
    } else {
      updated.push({
        id,
        previous: prevStructure,
        next: nextStructure,
        reasons,
        // Helpful fast-paths for SceneBuilder:
        needsGeometryRebuild: reasons.includes('geometry') || reasons.includes('assetRef'),
        needsAppearanceUpdate: reasons.includes('appearance'),
        needsTransformUpdate: reasons.includes('transform'),
      });
    }
  }

  for (const [id, prevStructure] of prevMap) {
    if (!nextMap.has(id)) {
      removed.push(prevStructure);
    }
  }

  const environmentChanged = !deepEqual(prevScene?.environment ?? null, nextScene?.environment ?? null);

  return {
    fromEraId: prevScene?.id ?? null,
    toEraId: nextScene.id,
    environmentChanged,
    added,
    updated,
    reused,
    removed,
    counts: {
      added: added.length,
      updated: updated.length,
      reused: reused.length,
      removed: removed.length,
    },
  };
}
