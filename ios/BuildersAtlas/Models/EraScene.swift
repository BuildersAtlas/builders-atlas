import Foundation

/// Canonical data model matching `shared/schemas/era-scene.schema.json`.
/// Shared across bundled JSON scenes and future AI-generated scene payloads.
public struct EraScene: Codable, Equatable, Sendable {
    public let schemaVersion: String
    public let id: String
    public let eraName: String
    public let year: Int
    public let description: String
    public let coordinateSystem: CoordinateSystem
    public let environment: SceneEnvironment
    public let structures: [StructureDescriptor]
    public let generationMeta: GenerationMeta?
}

public struct CoordinateSystem: Codable, Equatable, Sendable {
    public let mode: Mode
    public let unit: String
    public let approximateRealScale: String?
    public let geoOrigin: GeoOrigin?

    public enum Mode: String, Codable, Equatable, Sendable {
        case localTabletop = "local_tabletop"
        case geoAnchored = "geo_anchored"
    }
}

public struct GeoOrigin: Codable, Equatable, Sendable {
    public let latitude: Double
    public let longitude: Double
    public let altitude: Double?
    public let headingDegrees: Double?
}

public struct SceneEnvironment: Codable, Equatable, Sendable {
    public let skyTopHex: String
    public let skyBottomHex: String
    public let groundSize: GroundSize
    public let groundColorHex: String
    public let groundStyle: String
    public let sunColorHex: String
    public let sunIntensity: Double
    public let ambientIntensity: Double
}

public struct GroundSize: Codable, Equatable, Sendable {
    public let width: Float
    public let depth: Float
}

public struct StructureDescriptor: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let name: String
    public let category: Category
    public let transform: SceneTransform
    public let geometry: GeometryDescriptor
    public let appearance: AppearanceDescriptor
    public let assetRef: AssetReference?
    public let metadata: StructureMetadata?

    public enum Category: String, Codable, Equatable, Sendable {
        case building
        case landmark
        case infrastructure
        case nature
        case prop
    }
}

public struct SceneTransform: Codable, Equatable, Sendable {
    public let position: Vec3
    public let rotationY: Float
    public let scale: Vec3
}

public struct Vec3: Codable, Equatable, Sendable {
    public let x: Float
    public let y: Float
    public let z: Float
}

public struct GeometryDescriptor: Codable, Equatable, Sendable {
    public let type: ShapeType
    public let width: Float?
    public let height: Float?
    public let depth: Float?
    public let radius: Float?
    public let roofHeight: Float?

    public enum ShapeType: String, Codable, Equatable, Sendable {
        case box
        case gableBuilding = "gable_building"
        case towerSpire = "tower_spire"
        case cylinder
        case cone
        case tree
    }
}

public struct AppearanceDescriptor: Codable, Equatable, Sendable {
    public let colorHex: String
    public let secondaryColorHex: String?
    public let materialStyle: MaterialStyle
    public let opacity: Float?

    public enum MaterialStyle: String, Codable, Equatable, Sendable {
        case brick
        case wood
        case stone
        case plaster
        case glass
        case concrete
        case metal
        case water
        case foliage
    }
}

/// Optional external 3D asset references for future Blender-generated models.
public struct AssetReference: Codable, Equatable, Sendable {
    public let id: String?
    public let iosUsdz: String?
    public let webGlb: String?
    public let blenderScript: String?
}

public struct StructureMetadata: Codable, Equatable, Sendable {
    public let builtYear: Int?
    public let note: String?
}

public struct GenerationMeta: Codable, Equatable, Sendable {
    public let source: Source?
    public let prompt: String?
    public let generator: String?

    public enum Source: String, Codable, Equatable, Sendable {
        case curatedPlaceholder = "curated_placeholder"
        case aiGenerated = "ai_generated"
        case hybrid
    }
}
