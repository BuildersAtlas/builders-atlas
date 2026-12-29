# Builder's Atlas

An augmented-reality historical reconstruction project designed around a **shared JSON scene format** and an **incremental diff-based SceneBuilder** that powers both:

1. **Browser 3D Prototype (Three.js)** — works on desktop and iPhone Safari without Xcode.
2. **Native iOS App Architecture (Swift / SwiftUI / RealityKit / ARKit)** — Xcode-ready source files sharing the exact same schema and diff semantics.

---

## Project Structure

```text
BuildersAtlas/
├── shared/
│   ├── schemas/
│   │   └── era-scene.schema.json          # Canonical JSON Schema (also future AI output contract)
│   └── scenes/
│       ├── 1776.json                      # Colonial Harbor Square (1776)
│       └── modern.json                    # Modern Harbor Plaza (2026)
├── web/                                   # Interactive Three.js prototype (priority v1)
│   ├── index.html                         # Mobile-first shell (iPhone safe areas + Three.js import map)
│   ├── styles.css                         # Architectural drafting-table styling
│   ├── serve.py                           # Zero-dependency LAN server for desktop & iPhone
│   ├── package.json                       # Test runner script + optional local Three.js dep
│   ├── src/
│   │   ├── main.js                        # Renderer, sky dome, OrbitControls, raycasting inspector, HUD
│   │   ├── sceneDiff.js                   # Pure cross-era diff engine
│   │   ├── sceneBuilder.js                # Incremental Three.js SceneBuilder with GPU disposal
│   │   ├── assetResolver.js               # Placeholder mesh factory + future GLB/GLTF seam
│   │   └── sceneProvider.js               # Local JSON loader + future AI provider seam
│   └── tests/
│       └── sceneDiff.test.mjs             # Automated diff & incremental SceneBuilder tests
├── ios/
│   └── BuildersAtlas/                     # Xcode-ready native Swift/SwiftUI/RealityKit architecture
│       ├── App/BuildersAtlasApp.swift
│       ├── Models/EraScene.swift
│       ├── Services/
│       │   ├── SceneProviding.swift
│       │   ├── LocalSceneProvider.swift
│       │   ├── AssetResolving.swift
│       │   └── PlaceholderAssetResolver.swift
│       ├── SceneBuilder/
│       │   ├── SceneDiff.swift
│       │   └── SceneBuilder.swift
│       └── Views/
│           ├── ARSceneContainer.swift
│           └── ContentView.swift
└── tools/
    └── blender/
        └── README.md                      # Seam for future AI-assisted Blender scripts & USDZ/GLB exports
```

---

## Quick Start — Browser Prototype (Desktop & iPhone)

No build step is required. From inside `BuildersAtlas/`:

```bash
python3 web/serve.py 8080
```

- **Desktop:** open `http://localhost:8080/web/`
- **iPhone (same Wi-Fi):** open the printed `http://<your-computer-ip>:8080/web/` URL in Safari.

> **Offline note:** `web/index.html` loads `three@0.170.0` via a standard ES `importmap` from jsDelivr CDN. If you prefer fully offline bundling later, `cd web && npm install` gives you the local package.

### Running Tests

```bash
node --test web/tests/sceneDiff.test.mjs
```

---

## Intelligent Scene Updates (Cross-Era Diffing)

Both `web/src/sceneBuilder.js` and `ios/BuildersAtlas/SceneBuilder/SceneBuilder.swift` share the same diff logic:

| Category | Behavior on Era Switch (`1776` ↔ `modern`) |
| :--- | :--- |
| **Reused** | Exact same Three.js `Group` / RealityKit `Entity` remains untouched in the hierarchy |
| **Updated** | Only what changed is mutated (transform-only moves in place; appearance-only swaps materials; geometry/asset changes rebuild only that structure's inner content) |
| **Added** | Only newly appearing structures are built and animated in |
| **Removed** | Structures no longer present animate out and release GPU memory / detach from parent |

Toggle **Diff Colors** in the bottom bar of the browser prototype or tap the **Scene Diff** pill in the top bar to see the live breakdown.

---

## Future Expansion Seams (Not Implemented in v1)

- **AI-generated scene descriptions:** Implement `SceneProviding` (Swift) / `FutureAISceneProvider` (web) returning JSON validated against `shared/schemas/era-scene.schema.json`.
- **Blender-generated 3D assets:** Populate `assetRef.iosUsdz` / `assetRef.webGlb` / `assetRef.blenderScript` and add a `USDZAssetResolver` (iOS) or `GLTFLoader` branch inside `CompositeAssetResolver` (web). Unexported assets automatically fall back to placeholders.
- **Native GPS/Geo-anchoring:** Fill `coordinateSystem.geoOrigin` and switch `ARSceneContainer` from horizontal tabletop anchor to `ARGeoAnchor`.
