import Foundation
import RealityKit
import simd

/// Incremental RealityKit scene builder mirroring `web/src/sceneBuilder.js`.
///
/// Compares the previous and next `EraScene` JSON models so unchanged structures
/// keep their exact live `Entity`, modified structures only update the changed
/// property (transform, material, or geometry), removed structures are detached,
/// and only genuinely new structures are resolved and mounted.
@MainActor
public final class SceneBuilder {
    public let rootEntity = Entity()
    private let assetResolver: AssetResolving

    private var currentScene: EraScene?
    private var entries: [String: Entry] = [:]

    private struct Entry {
        let anchor: Entity
        var content: Entity
        var structure: StructureDescriptor
    }

    public init(assetResolver: AssetResolving) {
        self.assetResolver = assetResolver
        self.rootEntity.name = "builders_atlas_structures"
    }

    @discardableResult
    public func applyScene(_ nextScene: EraScene) async throws -> SceneDiff {
        let diff = SceneDiffCalculator.diff(from: currentScene, to: nextScene)

        // 1. Reused structures — left completely untouched in the RealityKit hierarchy.
        for structure in diff.reused {
            entries[structure.id]?.structure = structure
        }

        // 2. Updated structures — apply only the minimal change.
        for change in diff.updated {
            guard var entry = entries[change.id] else { continue }

            if change.needsGeometryRebuild {
                entry.content.removeFromParent()
                let replacement = try await assetResolver.resolveContent(for: change.next)
                entry.anchor.addChild(replacement)
                entry.content = replacement
            } else if change.needsAppearanceUpdate {
                assetResolver.updateAppearance(of: entry.content, to: change.next.appearance)
            }

            if change.needsTransformUpdate {
                applyTransform(change.next.transform, to: entry.anchor)
            }

            entry.structure = change.next
            entries[change.id] = entry
        }

        // 3. Added structures — resolve and mount only new entities.
        for structure in diff.added {
            let anchor = Entity()
            anchor.name = structure.id
            let content = try await assetResolver.resolveContent(for: structure)
            anchor.addChild(content)
            applyTransform(structure.transform, to: anchor)
            rootEntity.addChild(anchor)

            entries[structure.id] = Entry(anchor: anchor, content: content, structure: structure)
        }

        // 4. Removed structures — remove from parent and release references.
        for structure in diff.removed {
            if let entry = entries.removeValue(forKey: structure.id) {
                entry.anchor.removeFromParent()
            }
        }

        currentScene = nextScene
        return diff
    }

    private func applyTransform(_ t: SceneTransform, to entity: Entity) {
        entity.position = SIMD3(t.position.x, t.position.y, t.position.z)
        entity.scale = SIMD3(t.scale.x, t.scale.y, t.scale.z)
        let radians = t.rotationY * .pi / 180.0
        entity.orientation = simd_quatf(angle: radians, axis: SIMD3(0, 1, 0))
    }
}
