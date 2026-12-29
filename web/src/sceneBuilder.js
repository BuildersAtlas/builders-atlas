/**
 * Reusable, diff-driven SceneBuilder for Three.js.
 *
 * Mirrors ios/BuildersAtlas/SceneBuilder/SceneBuilder.swift.
 * Instead of tearing down and rebuilding every building on an era switch,
 * SceneBuilder compares the previous and next EraScene JSON descriptions:
 *  - Reused structures keep their exact Three.js Group & GPU buffers untouched.
 *  - Updated structures apply only the minimal transform, material, or geometry change.
 *  - Added structures are built and animated in smoothly.
 *  - Removed structures animate out and have their GPU resources disposed.
 */

import { diffScenes } from './sceneDiff.js';

const HIGHLIGHT_COLORS = {
  added: '#2F9E68',
  updated: '#D98A2B',
};

export class SceneBuilder {
  constructor({ THREE, rootGroup, assetResolver, onEnvironmentChange = null }) {
    this.THREE = THREE;
    this.rootGroup = rootGroup;
    this.assetResolver = assetResolver;
    this.onEnvironmentChange = onEnvironmentChange;

    this.currentScene = null;
    /** @type {Map<string, { group: any, content: any, structure: any, status: string }>} */
    this.entries = new Map();
    /** @type {Array<{ group: any, startScaleY: number, elapsed: number, duration: number }>} */
    this.exiting = [];
    /** @type {Array<{ group: any, targetPos: any, targetScale: any, targetRotY: number, elapsed: number, duration: number }>} */
    this.animations = [];
    this.highlightChanges = false;
    this.lastDiff = null;
  }

  /**
   * Incrementally transitions the live scene graph to `nextScene`.
   * Returns the full diff report so the UI can display live reuse/update/add/remove stats.
   */
  applyScene(nextScene, { animate = true } = {}) {
    const diff = diffScenes(this.currentScene, nextScene);
    const isInitialLoad = this.currentScene === null;

    // 1. Reused structures — literally untouched in the scene graph.
    for (const structure of diff.reused) {
      const entry = this.entries.get(structure.id);
      if (!entry) continue;
      entry.status = 'reused';
      entry.structure = structure;
      entry.group.userData.structure = structure;
      entry.group.userData.diffStatus = 'reused';
      this.applyHighlightToEntry(entry);
    }

    // 2. Updated structures — minimal targeted mutation.
    for (const change of diff.updated) {
      const entry = this.entries.get(change.id);
      if (!entry) continue;

      if (change.needsGeometryRebuild) {
        entry.group.remove(entry.content);
        this.disposeObject(entry.content);
        entry.content = this.assetResolver.resolveContent(change.next);
        entry.group.add(entry.content);
      } else if (change.needsAppearanceUpdate) {
        this.assetResolver.updateAppearance(entry.content, change.next.appearance);
      }

      if (change.needsTransformUpdate) {
        if (animate && !isInitialLoad) {
          this.queueTransformAnimation(entry.group, change.next.transform, 0.45);
        } else {
          this.applyTransformImmediate(entry.group, change.next.transform);
        }
      }

      entry.structure = change.next;
      entry.status = 'updated';
      entry.group.userData.structure = change.next;
      entry.group.userData.diffStatus = 'updated';
      entry.group.userData.changeReasons = change.reasons;
      this.applyHighlightToEntry(entry);
    }

    // 3. Added structures — build only what did not exist before.
    for (const structure of diff.added) {
      const group = new this.THREE.Group();
      group.name = structure.id;
      const content = this.assetResolver.resolveContent(structure);
      group.add(content);

      const target = structure.transform;
      this.applyTransformImmediate(group, target);

      group.userData = {
        structureId: structure.id,
        structure,
        diffStatus: isInitialLoad ? 'initial' : 'added',
        changeReasons: isInitialLoad ? [] : ['new_in_era'],
      };

      this.rootGroup.add(group);
      const entry = {
        group,
        content,
        structure,
        status: isInitialLoad ? 'initial' : 'added',
      };
      this.entries.set(structure.id, entry);
      this.applyHighlightToEntry(entry);

      if (animate && !isInitialLoad) {
        group.scale.y = Math.max(0.01, target.scale.y * 0.01);
        this.queueTransformAnimation(group, target, 0.52);
      }
    }

    // 4. Removed structures — animate out (or remove immediately) and dispose GPU memory.
    for (const structure of diff.removed) {
      const entry = this.entries.get(structure.id);
      if (!entry) continue;
      this.entries.delete(structure.id);

      if (animate && !isInitialLoad) {
        this.exiting.push({
          group: entry.group,
          startScaleY: entry.group.scale.y,
          elapsed: 0,
          duration: 0.34,
        });
      } else {
        this.rootGroup.remove(entry.group);
        this.disposeObject(entry.group);
      }
    }

    // 5. Environment mood (sky, ground, sun, ambient).
    if (diff.environmentChanged && this.onEnvironmentChange) {
      this.onEnvironmentChange(nextScene.environment);
    }

    this.currentScene = nextScene;
    this.lastDiff = diff;
    return diff;
  }

  /**
   * Toggles subtle emissive tinting to visualize which structures were added,
   * updated, or reused during the latest era transition.
   */
  setHighlightChanges(enabled) {
    this.highlightChanges = Boolean(enabled);
    for (const entry of this.entries.values()) {
      this.applyHighlightToEntry(entry);
    }
  }

  /**
   * Advances active rise/shrink/transition animations. Call once per frame with deltaSeconds.
   */
  update(deltaSeconds) {
    const dt = Math.min(deltaSeconds, 0.1);

    for (let i = this.animations.length - 1; i >= 0; i--) {
      const anim = this.animations[i];
      anim.elapsed += dt;
      const t = Math.min(1, anim.elapsed / anim.duration);
      const eased = 1 - Math.pow(1 - t, 3); // easeOutCubic

      anim.group.position.x = anim.startPos.x + (anim.targetPos.x - anim.startPos.x) * eased;
      anim.group.position.y = anim.startPos.y + (anim.targetPos.y - anim.startPos.y) * eased;
      anim.group.position.z = anim.startPos.z + (anim.targetPos.z - anim.startPos.z) * eased;

      anim.group.scale.x = anim.startScale.x + (anim.targetScale.x - anim.startScale.x) * eased;
      anim.group.scale.y = anim.startScale.y + (anim.targetScale.y - anim.startScale.y) * eased;
      anim.group.scale.z = anim.startScale.z + (anim.targetScale.z - anim.startScale.z) * eased;

      anim.group.rotation.y = anim.startRotY + (anim.targetRotY - anim.startRotY) * eased;

      if (t >= 1) {
        this.animations.splice(i, 1);
      }
    }

    for (let i = this.exiting.length - 1; i >= 0; i--) {
      const ex = this.exiting[i];
      ex.elapsed += dt;
      const t = Math.min(1, ex.elapsed / ex.duration);
      const eased = t * t;
      ex.group.scale.y = Math.max(0.001, ex.startScaleY * (1 - eased));

      if (t >= 1) {
        this.rootGroup.remove(ex.group);
        this.disposeObject(ex.group);
        this.exiting.splice(i, 1);
      }
    }
  }

  getInteractiveGroups() {
    return Array.from(this.entries.values()).map((entry) => entry.group);
  }

  getEntry(structureId) {
    return this.entries.get(structureId) ?? null;
  }

  applyTransformImmediate(group, transform) {
    group.position.set(transform.position.x, transform.position.y, transform.position.z);
    group.scale.set(transform.scale.x, transform.scale.y, transform.scale.z);
    group.rotation.y = (transform.rotationY * Math.PI) / 180;
  }

  queueTransformAnimation(group, transform, duration) {
    this.animations = this.animations.filter((a) => a.group !== group);
    this.animations.push({
      group,
      startPos: { x: group.position.x, y: group.position.y, z: group.position.z },
      targetPos: { x: transform.position.x, y: transform.position.y, z: transform.position.z },
      startScale: { x: group.scale.x, y: group.scale.y, z: group.scale.z },
      targetScale: { x: transform.scale.x, y: transform.scale.y, z: transform.scale.z },
      startRotY: group.rotation.y,
      targetRotY: (transform.rotationY * Math.PI) / 180,
      elapsed: 0,
      duration,
    });
  }

  applyHighlightToEntry(entry) {
    const tintHex = this.highlightChanges ? HIGHLIGHT_COLORS[entry.status] : null;
    entry.content.traverse((node) => {
      if (!node.isMesh || !node.material || !('emissive' in node.material)) return;
      if (tintHex) {
        node.material.emissive.set(tintHex);
        node.material.emissiveIntensity = 0.28;
      } else {
        node.material.emissive.set('#000000');
        node.material.emissiveIntensity = 0;
      }
    });
  }

  disposeObject(object) {
    object.traverse((node) => {
      if (node.geometry && typeof node.geometry.dispose === 'function') {
        node.geometry.dispose();
      }
      if (node.material) {
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of materials) {
          if (mat && typeof mat.dispose === 'function') mat.dispose();
        }
      }
    });
  }
}
