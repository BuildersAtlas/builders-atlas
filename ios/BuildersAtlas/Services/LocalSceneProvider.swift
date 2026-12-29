import Foundation

public enum SceneProviderError: Error, LocalizedError {
    case sceneNotFound(String)

    public var errorDescription: String? {
        switch self {
        case .sceneNotFound(let id):
            return "Could not find bundled JSON scene for era '\(id)'."
        }
    }
}

/// Loads curated era JSON files from the app bundle (copy `shared/scenes/*.json` into Xcode Resources).
public actor LocalSceneProvider: SceneProviding {
    private let eras: [EraSummary]
    private var cache: [String: EraScene] = [:]
    private let bundle: Bundle
    private let decoder = JSONDecoder()

    public init(
        bundle: Bundle = .main,
        eras: [EraSummary] = [
            EraSummary(id: "1776", label: "1776", subtitle: "Colonial Harbor"),
            EraSummary(id: "modern", label: "Modern", subtitle: "Harbor Plaza")
        ]
    ) {
        self.bundle = bundle
        self.eras = eras
    }

    public func listEras() async throws -> [EraSummary] {
        eras
    }

    public func loadScene(id: String) async throws -> EraScene {
        if let cached = cache[id] {
            return cached
        }
        guard let url = bundle.url(forResource: id, withExtension: "json") else {
            throw SceneProviderError.sceneNotFound(id)
        }
        let data = try Data(contentsOf: url)
        let scene = try decoder.decode(EraScene.self, from: data)
        cache[id] = scene
        return scene
    }
}
