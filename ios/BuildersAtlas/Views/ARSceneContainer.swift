import SwiftUI
import RealityKit
import UIKit

/// iOS 18+ SwiftUI `RealityView` host for the Builder's Atlas tabletop scene.
///
/// Uses a clean uniform tabletop scale (e.g., 0.045× so the 18m diorama spans ~81 cm
/// on a desk or table). Swap `spatialTrackingSession` / horizontal plane anchoring in
/// here when testing on physical iPhone hardware with ARKit.
struct ARSceneContainer: View {
    let sceneBuilder: SceneBuilder
    let environment: SceneEnvironment?
    let tabletopScale: Float = 0.045

    private let groundEntity = ModelEntity()

    var body: some View {
        RealityView { content in
            let anchor = AnchorEntity(.plane(.horizontal, classification: .any, minimumBounds: [0.25, 0.25]))
            anchor.name = "builders_atlas_tabletop_anchor"

            let dioramaRoot = Entity()
            dioramaRoot.scale = SIMD3(repeating: tabletopScale)

            groundEntity.name = "ground_slab"
            groundEntity.model = ModelComponent(
                mesh: .generateBox(size: [18, 0.36, 18]),
                materials: [SimpleMaterial(color: .lightGray, isMetallic: false)]
            )
            groundEntity.position = [0, -0.18, 0]

            dioramaRoot.addChild(groundEntity)
            dioramaRoot.addChild(sceneBuilder.rootEntity)
            anchor.addChild(dioramaRoot)
            content.add(anchor)
        } update: { _ in
            guard let env = environment else { return }
            let color = UIColor(hexString: env.groundColorHex) ?? .lightGray
            groundEntity.model?.materials = [SimpleMaterial(color: color, isMetallic: false)]
        }
    }
}

private extension UIColor {
    convenience init?(hexString: String) {
        var sanitized = hexString.trimmingCharacters(in: .whitespacesAndNewlines)
        if sanitized.hasPrefix("#") { sanitized.removeFirst() }
        guard sanitized.count == 6, let value = UInt64(sanitized, radix: 16) else { return nil }
        self.init(
            red: CGFloat((value & 0xFF0000) >> 16) / 255.0,
            green: CGFloat((value & 0x00FF00) >> 8) / 255.0,
            blue: CGFloat(value & 0x0000FF) / 255.0,
            alpha: 1.0
        )
    }
}
