import Foundation

public struct EraSummary: Identifiable, Equatable, Sendable {
    public let id: String
    public let label: String
    public let subtitle: String
}

/// Abstraction seam for scene loading.
///
/// v1 uses `LocalSceneProvider` to read bundled JSON files.
/// Future versions can inject an `AISceneProvider` that requests structured JSON
/// matching `era-scene.schema.json` without changing `SceneBuilder` or SwiftUI views.
public protocol SceneProviding: Sendable {
    func listEras() async throws -> [EraSummary]
    func loadScene(id: String) async throws -> EraScene
}
