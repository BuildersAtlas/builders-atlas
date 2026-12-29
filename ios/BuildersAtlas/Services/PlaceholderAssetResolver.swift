import Foundation
import RealityKit
import UIKit

/// Generates clean RealityKit placeholder geometry directly from JSON descriptors.
/// Every generated entity sits flush on local y = 0 so cross-era positioning is predictable.
@MainActor
public final class PlaceholderAssetResolver: AssetResolving {
    public init() {}

    public func resolveContent(for structure: StructureDescriptor) async throws -> Entity {
        let container = Entity()
        container.name = "\(structure.id)__content"

        let primaryMat = makeMaterial(
            hex: structure.appearance.colorHex,
            style: structure.appearance.materialStyle,
            opacity: structure.appearance.opacity ?? 1.0
        )
        let secondaryMat = makeMaterial(
            hex: structure.appearance.secondaryColorHex ?? "#524C48",
            style: structure.appearance.materialStyle == .foliage ? .foliage : .stone,
            opacity: 1.0
        )

        let g = structure.geometry

        switch g.type {
        case .gableBuilding:
            let w = g.width ?? 2.0
            let h = g.height ?? 1.6
            let d = g.depth ?? 2.0
            let rh = g.roofHeight ?? 0.8

            let body = ModelEntity(mesh: .generateBox(size: [w, h, d]), materials: [primaryMat])
            body.name = "primary"
            body.position.y = h / 2
            container.addChild(body)

            // Placeholder pitched crown (Blender USDZ assets will replace with true gable meshes).
            let roof = ModelEntity(mesh: .generateCone(height: rh, radius: max(w, d) * 0.62), materials: [secondaryMat])
            roof.name = "secondary"
            roof.position.y = h + rh / 2
            roof.scale = [w / max(w, d), 1.0, d / max(w, d)]
            container.addChild(roof)

        case .towerSpire:
            let w = g.width ?? 3.6
            let h = g.height ?? 2.2
            let d = g.depth ?? 2.4
            let rh = g.roofHeight ?? 1.5

            let body = ModelEntity(mesh: .generateBox(size: [w, h, d]), materials: [primaryMat])
            body.name = "primary"
            body.position.y = h / 2
            container.addChild(body)

            let towerSize = min(w, d) * 0.34
            let towerH = rh * 0.85
            let tower = ModelEntity(mesh: .generateBox(size: [towerSize, towerH, towerSize]), materials: [primaryMat])
            tower.name = "primary"
            tower.position.y = h + towerH / 2
            container.addChild(tower)

            let spireH = rh * 0.9
            let spire = ModelEntity(mesh: .generateCone(height: spireH, radius: towerSize * 0.62), materials: [secondaryMat])
            spire.name = "secondary"
            spire.position.y = h + towerH + spireH / 2
            container.addChild(spire)

        case .cylinder:
            let r = g.radius ?? 0.6
            let h = g.height ?? 1.0
            let cyl = ModelEntity(mesh: .generateCylinder(height: h, radius: r), materials: [primaryMat])
            cyl.name = "primary"
            cyl.position.y = h / 2
            container.addChild(cyl)

        case .cone:
            let r = g.radius ?? 0.8
            let h = g.height ?? 1.5
            let cone = ModelEntity(mesh: .generateCone(height: h, radius: r), materials: [primaryMat])
            cone.name = "primary"
            cone.position.y = h / 2
            container.addChild(cone)

        case .tree:
            let r = g.radius ?? 0.8
            let h = g.height ?? 2.2
            let trunkH = h * 0.48

            let trunk = ModelEntity(mesh: .generateCylinder(height: trunkH, radius: r * 0.16), materials: [primaryMat])
            trunk.name = "primary"
            trunk.position.y = trunkH / 2
            container.addChild(trunk)

            let canopy = ModelEntity(mesh: .generateSphere(radius: r * 0.78), materials: [secondaryMat])
            canopy.name = "secondary"
            canopy.position.y = trunkH + r * 0.55
            container.addChild(canopy)

        case .box:
            let w = g.width ?? 2.0
            let h = g.height ?? 2.0
            let d = g.depth ?? 2.0
            let box = ModelEntity(mesh: .generateBox(size: [w, h, d]), materials: [primaryMat])
            box.name = "primary"
            box.position.y = h / 2
            container.addChild(box)
        }

        return container
    }

    public func updateAppearance(of entity: Entity, to appearance: AppearanceDescriptor) {
        let primary = makeMaterial(
            hex: appearance.colorHex,
            style: appearance.materialStyle,
            opacity: appearance.opacity ?? 1.0
        )
        let secondary = makeMaterial(
            hex: appearance.secondaryColorHex ?? "#524C48",
            style: appearance.materialStyle == .foliage ? .foliage : .stone,
            opacity: 1.0
        )
        applyMaterialRecursively(entity: entity, primary: primary, secondary: secondary)
    }

    private func applyMaterialRecursively(entity: Entity, primary: PhysicallyBasedMaterial, secondary: PhysicallyBasedMaterial) {
        if let model = entity as? ModelEntity {
            if model.name == "primary" {
                model.model?.materials = [primary]
            } else if model.name == "secondary" {
                model.model?.materials = [secondary]
            }
        }
        for child in entity.children {
            applyMaterialRecursively(entity: child, primary: primary, secondary: secondary)
        }
    }

    private func makeMaterial(hex: String, style: AppearanceDescriptor.MaterialStyle, opacity: Float) -> PhysicallyBasedMaterial {
        var material = PhysicallyBasedMaterial()
        let baseColor = UIColor(hexString: hex) ?? .gray
        material.baseColor = .init(tint: baseColor.withAlphaComponent(CGFloat(opacity)))

        switch style {
        case .glass:
            material.roughness = 0.14
            material.metallic = 0.45
        case .metal:
            material.roughness = 0.34
            material.metallic = 0.72
        case .water:
            material.roughness = 0.16
            material.metallic = 0.18
        default:
            material.roughness = 0.86
            material.metallic = 0.04
        }

        if opacity < 1.0 {
            material.blending = .transparent(opacity: .init(floatLiteral: opacity))
        }
        return material
    }
}

private extension UIColor {
    convenience init?(hexString: String) {
        var sanitized = hexString.trimmingCharacters(in: .whitespacesAndNewlines)
        if sanitized.hasPrefix("#") { sanitized.removeFirst() }
        guard sanitized.count == 6, let value = UInt64(sanitized, radix: 16) else { return nil }
        let r = CGFloat((value & 0xFF0000) >> 16) / 255.0
        let g = CGFloat((value & 0x00FF00) >> 8) / 255.0
        let b = CGFloat(value & 0x0000FF) / 255.0
        self.init(red: r, green: g, blue: b, alpha: 1.0)
    }
}
