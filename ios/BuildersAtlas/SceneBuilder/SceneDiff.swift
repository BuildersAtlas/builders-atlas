import Foundation

public enum StructureChangeReason: String, Sendable, Equatable {
    case transform
    case geometry
    case appearance
    case assetRef
    case metadata
}

public struct UpdatedStructure: Sendable, Equatable {
    public let id: String
    public let previous: StructureDescriptor
    public let next: StructureDescriptor
    public let reasons: [StructureChangeReason]

    public var needsGeometryRebuild: Bool {
        reasons.contains(.geometry) || reasons.contains(.assetRef)
    }

    public var needsAppearanceUpdate: Bool {
        reasons.contains(.appearance)
    }

    public var needsTransformUpdate: Bool {
        reasons.contains(.transform)
    }
}

public struct SceneDiff: Sendable, Equatable {
    public let fromEraId: String?
    public let toEraId: String
    public let environmentChanged: Bool
    public let added: [StructureDescriptor]
    public let updated: [UpdatedStructure]
    public let reused: [StructureDescriptor]
    public let removed: [StructureDescriptor]
}

/// Pure, renderer-agnostic diff calculator mirroring `web/src/sceneDiff.js`.
public enum SceneDiffCalculator {
    public static func diff(from previous: EraScene?, to next: EraScene) -> SceneDiff {
        let prevMap = Dictionary(uniqueKeysWithValues: (previous?.structures ?? []).map { ($0.id, $0) })
        let nextMap = Dictionary(uniqueKeysWithValues: next.structures.map { ($0.id, $0) })

        var added: [StructureDescriptor] = []
        var updated: [UpdatedStructure] = []
        var reused: [StructureDescriptor] = []
        var removed: [StructureDescriptor] = []

        for structure in next.structures {
            guard let prev = prevMap[structure.id] else {
                added.append(structure)
                continue
            }

            let reasons = changeReasons(from: prev, to: structure)
            if reasons.isEmpty {
                reused.append(structure)
            } else {
                updated.append(UpdatedStructure(id: structure.id, previous: prev, next: structure, reasons: reasons))
            }
        }

        for prev in previous?.structures ?? [] where nextMap[prev.id] == nil {
            removed.append(prev)
        }

        let environmentChanged = previous?.environment != next.environment

        return SceneDiff(
            fromEraId: previous?.id,
            toEraId: next.id,
            environmentChanged: environmentChanged,
            added: added,
            updated: updated,
            reused: reused,
            removed: removed
        )
    }

    private static func changeReasons(from prev: StructureDescriptor, to next: StructureDescriptor) -> [StructureChangeReason] {
        var reasons: [StructureChangeReason] = []
        if prev.transform != next.transform { reasons.append(.transform) }
        if prev.geometry != next.geometry { reasons.append(.geometry) }
        if prev.appearance != next.appearance { reasons.append(.appearance) }
        if prev.assetRef != next.assetRef { reasons.append(.assetRef) }
        if prev.metadata != next.metadata || prev.name != next.name || prev.category != next.category {
            reasons.append(.metadata)
        }
        return reasons
    }
}
