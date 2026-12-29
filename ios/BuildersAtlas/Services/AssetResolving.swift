import Foundation
import RealityKit

/// Abstraction seam for turning JSON `StructureDescriptor` records into RealityKit entities.
///
/// v1 uses `PlaceholderAssetResolver` for procedural geometry.
/// Future versions can inject a `USDZAssetResolver` that loads Blender-exported `.usdz` files
/// from `structure.assetRef?.iosUsdz` and falls back to placeholders if missing.
@MainActor
public protocol AssetResolving {
    func resolveContent(for structure: StructureDescriptor) async throws -> Entity
    func updateAppearance(of entity: Entity, to appearance: AppearanceDescriptor)
}
