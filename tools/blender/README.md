# Blender Asset Pipeline Seam (Future)

This directory reserves the workspace for **externally generated 3D assets** and future **AI-assisted Blender Python (`bpy`) scripts**.

No AI generation or Blender scripts are implemented in the v1 prototype.

## Planned Layout

```text
tools/blender/
├── scripts/        # Parameterized bpy scripts (e.g., old_town_hall.py)
├── source/         # Working .blend files
└── exports/        # Exported .glb (Three.js) and .usdz (RealityKit) assets
```

## Contract with Scene JSON

Each structure in `shared/scenes/*.json` already includes an optional `assetRef` block:

```json
"assetRef": {
  "id": "old_town_hall_v1",
  "iosUsdz": "assets/old_town_hall.usdz",
  "webGlb": "assets/old_town_hall.glb",
  "blenderScript": "tools/blender/scripts/old_town_hall.py"
}
```

### Coordinate & Pivot Convention (keeps swaps drop-in!)
- **Units:** meters (`1 Blender unit = 1m`)
- **Up axis:** Y-up on export (glTF/USDZ standard)
- **Origin/pivot:** bottom-center of the structure (`y = 0` sits flush on the ground slab)
- **Fallback:** When `assetRef` is `null` or a model file has not been exported yet, both `PlaceholderAssetResolver.swift` (iOS) and `web/src/assetResolver.js` (Three.js) render procedural placeholder geometry seamlessly.
