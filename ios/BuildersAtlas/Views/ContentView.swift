import SwiftUI

struct ContentView: View {
    private let sceneProvider: SceneProviding = LocalSceneProvider()
    @State private var sceneBuilder = SceneBuilder(assetResolver: PlaceholderAssetResolver())

    @State private var eras: [EraSummary] = []
    @State private var selectedEraId: String = "1776"
    @State private var activeScene: EraScene?
    @State private var lastDiff: SceneDiff?
    @State private var errorMessage: String?

    var body: some View {
        ZStack(alignment: .bottom) {
            ARSceneContainer(
                sceneBuilder: sceneBuilder,
                environment: activeScene?.environment
            )
            .ignoresSafeArea()

            VStack(spacing: 10) {
                if let diff = lastDiff, diff.fromEraId != nil {
                    Text("\(diff.reused.count) reused · \(diff.updated.count) updated · \(diff.added.count) added · \(diff.removed.count) removed")
                        .font(.caption.weight(.semibold))
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(.ultraThinMaterial, in: Capsule())
                }

                if let errorMessage {
                    Text(errorMessage)
                        .font(.caption)
                        .foregroundStyle(.red)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 10))
                }

                Picker("Historical Era", selection: $selectedEraId) {
                    ForEach(eras) { era in
                        Text(era.label).tag(era.id)
                    }
                }
                .pickerStyle(.segmented)
                .padding(8)
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 14))
            }
            .padding()
        }
        .task {
            await loadInitialEras()
        }
        .onChange(of: selectedEraId) { _, newValue in
            Task { await switchEra(to: newValue) }
        }
    }

    @MainActor
    private func loadInitialEras() async {
        do {
            eras = try await sceneProvider.listEras()
            await switchEra(to: selectedEraId)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    @MainActor
    private func switchEra(to id: String) async {
        do {
            let nextScene = try await sceneProvider.loadScene(id: id)
            let diff = try await sceneBuilder.applyScene(nextScene)
            activeScene = nextScene
            lastDiff = diff
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
