/**
 * Modular scene provider layer.
 *
 * Mirrors ios/BuildersAtlas/Services/SceneProviding.swift.
 * For v1, LocalSceneProvider loads curated JSON files from ../shared/scenes/.
 * Later, an AISceneProvider implementing the same `{ listEras, loadScene }`
 * contract can fetch AI-generated JSON validated against era-scene.schema.json
 * without changing SceneBuilder or the UI.
 */

export const BUILT_IN_ERAS = [
  { id: '1776', label: '1776', subtitle: 'Colonial Harbor', path: '../shared/scenes/1776.json' },
  { id: 'modern', label: 'Modern', subtitle: 'Harbor Plaza', path: '../shared/scenes/modern.json' },
];

export class LocalSceneProvider {
  constructor(eras = BUILT_IN_ERAS) {
    this.eras = eras;
    this.cache = new Map();
  }

  async listEras() {
    return this.eras.map(({ id, label, subtitle }) => ({ id, label, subtitle }));
  }

  async loadScene(eraId) {
    if (this.cache.has(eraId)) {
      return this.cache.get(eraId);
    }

    const entry = this.eras.find((e) => e.id === eraId);
    if (!entry) {
      throw new Error(`Unknown era "${eraId}".`);
    }

    const response = await fetch(entry.path);
    if (!response.ok) {
      throw new Error(`Failed to load scene "${eraId}" (${response.status}).`);
    }

    const scene = await response.json();
    validateSceneMinimum(scene);
    this.cache.set(eraId, scene);
    return scene;
  }
}

/**
 * Lightweight runtime guard aligned with shared/schemas/era-scene.schema.json.
 * Keeping validation in the provider layer guarantees SceneBuilder always
 * receives well-formed data, whether it came from disk or a future AI API.
 */
export function validateSceneMinimum(scene) {
  if (!scene || typeof scene !== 'object') {
    throw new Error('Scene payload must be an object.');
  }
  const required = ['schemaVersion', 'id', 'eraName', 'year', 'environment', 'structures'];
  for (const field of required) {
    if (!(field in scene)) {
      throw new Error(`Scene is missing required field "${field}".`);
    }
  }
  if (!Array.isArray(scene.structures)) {
    throw new Error('Scene "structures" must be an array.');
  }
}

/**
 * Placeholder seam for future AI-generated era descriptions.
 * Intentionally unimplemented in v1.
 */
export class FutureAISceneProvider {
  async listEras() {
    throw new Error('AI scene generation is not enabled in the v1 prototype.');
  }
  async loadScene(_eraId) {
    throw new Error('AI scene generation is not enabled in the v1 prototype.');
  }
}
