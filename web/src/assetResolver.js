/**
 * Asset resolver turning JSON structure descriptors into Three.js objects.
 *
 * Mirrors ios/BuildersAtlas/Services/AssetResolving.swift.
 * For v1, every structure is built as a crisp architectural placeholder mesh.
 * Later, a GLTF/GLB resolver can check `structure.assetRef?.webGlb` first
 * (for Blender-exported assets) and fall back to this placeholder factory.
 */

const MATERIAL_PRESETS = {
  brick: { roughness: 0.88, metalness: 0.04 },
  wood: { roughness: 0.82, metalness: 0.03 },
  stone: { roughness: 0.9, metalness: 0.05 },
  plaster: { roughness: 0.86, metalness: 0.02 },
  glass: { roughness: 0.14, metalness: 0.45 },
  concrete: { roughness: 0.84, metalness: 0.06 },
  metal: { roughness: 0.34, metalness: 0.72 },
  water: { roughness: 0.16, metalness: 0.18 },
  foliage: { roughness: 0.92, metalness: 0.0 },
};

export class PlaceholderAssetResolver {
  constructor(THREE) {
    this.THREE = THREE;
  }

  /**
   * Builds (or returns) a Group containing the visual meshes for one structure.
   * All placeholder meshes sit flush on local y = 0 so positioning is predictable.
   */
  resolveContent(structure) {
    const { THREE } = this;
    const container = new THREE.Group();
    container.name = `${structure.id}__content`;

    const primaryMat = this.createMaterial(
      structure.appearance.colorHex,
      structure.appearance.materialStyle,
      structure.appearance.opacity ?? 1
    );
    const secondaryHex = structure.appearance.secondaryColorHex ?? '#524C48';
    const secondaryMat = this.createMaterial(
      secondaryHex,
      structure.appearance.materialStyle === 'foliage' ? 'foliage' : 'stone',
      1
    );

    const g = structure.geometry;
    const castShadow = structure.appearance.materialStyle !== 'water';

    switch (g.type) {
      case 'gable_building': {
        const w = g.width ?? 2;
        const h = g.height ?? 1.6;
        const d = g.depth ?? 2;
        const rh = g.roofHeight ?? 0.8;

        const body = this.createMesh(new THREE.BoxGeometry(w, h, d), primaryMat, 'primary', castShadow);
        body.position.y = h / 2;
        container.add(body);

        const roofGeo = this.createGableRoofGeometry(w + 0.18, rh, d + 0.18);
        const roof = this.createMesh(roofGeo, secondaryMat, 'secondary', true);
        roof.position.y = h;
        container.add(roof);

        this.addWindowBands(container, w, h, d, structure.appearance.materialStyle);
        break;
      }

      case 'tower_spire': {
        const w = g.width ?? 3.6;
        const h = g.height ?? 2.2;
        const d = g.depth ?? 2.4;
        const rh = g.roofHeight ?? 1.5;

        const body = this.createMesh(new THREE.BoxGeometry(w, h, d), primaryMat, 'primary', true);
        body.position.y = h / 2;
        container.add(body);

        const roofGeo = this.createGableRoofGeometry(w + 0.2, rh * 0.45, d + 0.2);
        const roof = this.createMesh(roofGeo, secondaryMat, 'secondary', true);
        roof.position.y = h;
        container.add(roof);

        const towerSize = Math.min(w, d) * 0.34;
        const towerH = rh * 0.85;
        const tower = this.createMesh(new THREE.BoxGeometry(towerSize, towerH, towerSize), primaryMat, 'primary', true);
        tower.position.y = h + rh * 0.28 + towerH / 2;
        container.add(tower);

        const spireH = rh * 0.9;
        const spire = this.createMesh(
          new THREE.ConeGeometry(towerSize * 0.62, spireH, 4),
          secondaryMat,
          'secondary',
          true
        );
        spire.rotation.y = Math.PI / 4;
        spire.position.y = h + rh * 0.28 + towerH + spireH / 2;
        container.add(spire);

        this.addWindowBands(container, w, h, d, structure.appearance.materialStyle);
        break;
      }

      case 'cylinder': {
        const r = g.radius ?? 0.6;
        const h = g.height ?? 1.0;
        const cyl = this.createMesh(new THREE.CylinderGeometry(r, r, h, 24), primaryMat, 'primary', castShadow);
        cyl.position.y = h / 2;
        container.add(cyl);
        break;
      }

      case 'cone': {
        const r = g.radius ?? 0.8;
        const h = g.height ?? 1.5;
        const cone = this.createMesh(new THREE.ConeGeometry(r, h, 20), primaryMat, 'primary', castShadow);
        cone.position.y = h / 2;
        container.add(cone);

        // Give wide canopies slim corner support legs for a more architectural look.
        if (structure.category === 'infrastructure') {
          const poleMat = this.createMaterial('#48525C', 'metal', 1);
          const poleOffsets = [
            [-r * 0.55, -r * 0.55],
            [r * 0.55, -r * 0.55],
            [-r * 0.55, r * 0.55],
            [r * 0.55, r * 0.55],
          ];
          for (const [px, pz] of poleOffsets) {
            const pole = this.createMesh(new THREE.CylinderGeometry(0.04, 0.04, h * 0.5, 8), poleMat, 'detail', true);
            pole.position.set(px, h * 0.25, pz);
            container.add(pole);
          }
          cone.position.y = h * 0.72;
          cone.scale.set(1, 0.48, 1);
        }
        break;
      }

      case 'tree': {
        const r = g.radius ?? 0.8;
        const h = g.height ?? 2.2;
        const trunkH = h * 0.48;
        const trunk = this.createMesh(
          new THREE.CylinderGeometry(r * 0.14, r * 0.2, trunkH, 10),
          primaryMat,
          'primary',
          true
        );
        trunk.position.y = trunkH / 2;
        container.add(trunk);

        const canopyMain = this.createMesh(new THREE.DodecahedronGeometry(r * 0.82, 1), secondaryMat, 'secondary', true);
        canopyMain.position.y = trunkH + r * 0.55;
        container.add(canopyMain);

        const canopySide = this.createMesh(new THREE.DodecahedronGeometry(r * 0.55, 1), secondaryMat, 'secondary', true);
        canopySide.position.set(r * 0.36, trunkH + r * 0.35, r * 0.2);
        container.add(canopySide);
        break;
      }

      case 'box':
      default: {
        const w = g.width ?? 2;
        const h = g.height ?? 2;
        const d = g.depth ?? 2;
        const box = this.createMesh(new THREE.BoxGeometry(w, h, d), primaryMat, 'primary', castShadow);
        box.position.y = h / 2;
        container.add(box);

        if (structure.category === 'building') {
          this.addWindowBands(container, w, h, d, structure.appearance.materialStyle);
          // Subtle parapet cap on flat-roofed modern buildings.
          const cap = this.createMesh(
            new THREE.BoxGeometry(w + 0.08, 0.08, d + 0.08),
            this.createMaterial('#E7EBF0', 'concrete', 1),
            'detail',
            true
          );
          cap.position.y = h + 0.04;
          container.add(cap);
        }
        break;
      }
    }

    return container;
  }

  /**
   * Updates materials in-place when only `appearance` changed, avoiding any
   * geometry rebuild.
   */
  updateAppearance(container, appearance) {
    const preset = MATERIAL_PRESETS[appearance.materialStyle] ?? MATERIAL_PRESETS.stone;
    const opacity = appearance.opacity ?? 1;
    const secondaryHex = appearance.secondaryColorHex ?? '#524C48';

    container.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const role = node.userData?.materialRole;
      if (role === 'primary') {
        node.material.color.set(appearance.colorHex);
        node.material.roughness = preset.roughness;
        node.material.metalness = preset.metalness;
        node.material.opacity = opacity;
        node.material.transparent = opacity < 1;
        node.material.needsUpdate = true;
      } else if (role === 'secondary') {
        node.material.color.set(secondaryHex);
        node.material.needsUpdate = true;
      }
    });
  }

  createMaterial(colorHex, style, opacity) {
    const { THREE } = this;
    const preset = MATERIAL_PRESETS[style] ?? MATERIAL_PRESETS.stone;
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      roughness: preset.roughness,
      metalness: preset.metalness,
      transparent: opacity < 1,
      opacity,
    });
  }

  createMesh(geometry, material, role, castShadow) {
    const { THREE } = this;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.userData = { materialRole: role };
    return mesh;
  }

  createGableRoofGeometry(width, height, depth) {
    const { THREE } = this;
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, 0);
    shape.lineTo(0, height);
    shape.lineTo(width / 2, 0);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: false,
    });
    geo.translate(0, 0, -depth / 2);
    geo.computeVertexNormals();
    return geo;
  }

  addWindowBands(container, w, h, d, style) {
    const { THREE } = this;
    const isGlass = style === 'glass';
    const bandColor = isGlass ? '#BBD6EC' : '#F3EBDC';
    const bandMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(bandColor),
      roughness: isGlass ? 0.1 : 0.45,
      metalness: isGlass ? 0.65 : 0.1,
      transparent: true,
      opacity: isGlass ? 0.42 : 0.34,
    });

    const floors = Math.max(1, Math.min(8, Math.floor(h / 0.8)));
    const bandH = isGlass ? 0.14 : 0.22;

    for (let i = 0; i < floors; i++) {
      const y = (i + 0.55) * (h / floors);
      const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, bandH, d + 0.03), bandMat);
      band.position.y = y;
      band.userData = { materialRole: 'detail' };
      band.castShadow = false;
      band.receiveShadow = false;
      container.add(band);
    }
  }
}

/**
 * Future seam for loading Blender-exported GLB/GLTF models referenced by
 * `structure.assetRef.webGlb`, falling back to PlaceholderAssetResolver if a
 * model is missing or not yet exported.
 */
export class CompositeAssetResolver {
  constructor(placeholderResolver, gltfLoader = null) {
    this.placeholder = placeholderResolver;
    this.gltfLoader = gltfLoader;
  }

  resolveContent(structure) {
    // v1 uses placeholders exclusively; hook GLTFLoader here in v2 when Blender assets arrive.
    return this.placeholder.resolveContent(structure);
  }

  updateAppearance(container, appearance) {
    this.placeholder.updateAppearance(container, appearance);
  }
}
