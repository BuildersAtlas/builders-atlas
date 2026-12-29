/**
 * Builder's Atlas — Three.js browser prototype entry point.
 *
 * Connects the renderer-agnostic scene provider, diff engine, asset resolver,
 * and SceneBuilder to a responsive desktop + iPhone viewport.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { LocalSceneProvider } from './sceneProvider.js';
import { PlaceholderAssetResolver, CompositeAssetResolver } from './assetResolver.js';
import { SceneBuilder } from './sceneBuilder.js';

const DEFAULT_CAMERA_POS = new THREE.Vector3(14.5, 11.5, 16.5);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(0, 0.8, 0.2);

const ui = {
  canvasHost: document.getElementById('viewport'),
  eraTitle: document.getElementById('era-title'),
  eraSubtitle: document.getElementById('era-subtitle'),
  eraSwitcher: document.getElementById('era-switcher'),
  diffPill: document.getElementById('diff-pill'),
  diffPillText: document.getElementById('diff-pill-text'),
  diffDrawer: document.getElementById('diff-drawer'),
  diffDrawerClose: document.getElementById('diff-drawer-close'),
  diffDrawerBody: document.getElementById('diff-drawer-body'),
  highlightBtn: document.getElementById('toggle-highlight'),
  resetViewBtn: document.getElementById('reset-view'),
  inspector: document.getElementById('inspector-card'),
  inspectorClose: document.getElementById('inspector-close'),
  inspectorTitle: document.getElementById('inspector-title'),
  inspectorStatus: document.getElementById('inspector-status'),
  inspectorMeta: document.getElementById('inspector-meta'),
  inspectorNote: document.getElementById('inspector-note'),
  inspectorAsset: document.getElementById('inspector-asset'),
  errorBanner: document.getElementById('error-banner'),
};

function showError(message) {
  ui.errorBanner.textContent = message;
  ui.errorBanner.hidden = false;
}

// --- Renderer, Scene, Camera, Controls ---
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 150);
camera.position.copy(DEFAULT_CAMERA_POS);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
ui.canvasHost.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(DEFAULT_CAMERA_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 6;
controls.maxDistance = 42;
controls.update();

// --- Lighting ---
const hemiLight = new THREE.HemisphereLight('#F7FBFF', '#9B8E7C', 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight('#FFE4BC', 2.3);
sunLight.position.set(14, 22, 12);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 65;
const d = 14;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// --- Sky Gradient Dome ---
const skyUniforms = {
  topColor: { value: new THREE.Color('#5E86AF') },
  bottomColor: { value: new THREE.Color('#EAD8BE') },
};
const skyGeo = new THREE.SphereGeometry(85, 24, 16);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: skyUniforms,
  vertexShader: `
    varying vec3 vWorldPos;
    void main() {
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPosition.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `,
  fragmentShader: `
    uniform vec3 topColor;
    uniform vec3 bottomColor;
    varying vec3 vWorldPos;
    void main() {
      float h = normalize(vWorldPos).y;
      float t = smoothstep(-0.08, 0.72, h);
      gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(skyGeo, skyMat));

// --- Architectural Tabletop Base & Ground ---
const dioramaGroup = new THREE.Group();
scene.add(dioramaGroup);

const groundMat = new THREE.MeshStandardMaterial({
  color: '#B9A589',
  roughness: 0.92,
  metalness: 0.02,
});
const groundMesh = new THREE.Mesh(new THREE.BoxGeometry(18, 0.36, 18), groundMat);
groundMesh.position.y = -0.18;
groundMesh.receiveShadow = true;
dioramaGroup.add(groundMesh);

// Warm museum plinth underneath the ground slab.
const plinthMat = new THREE.MeshStandardMaterial({
  color: '#D8CFC2',
  roughness: 0.88,
  metalness: 0.04,
});
const plinthMesh = new THREE.Mesh(new THREE.BoxGeometry(18.9, 0.7, 18.9), plinthMat);
plinthMesh.position.y = -0.71;
plinthMesh.receiveShadow = true;
dioramaGroup.add(plinthMesh);

// Container strictly for JSON-driven structures managed by SceneBuilder.
const structuresRoot = new THREE.Group();
structuresRoot.name = 'builders_atlas_structures';
dioramaGroup.add(structuresRoot);

function applyEnvironment(env) {
  groundMat.color.set(env.groundColorHex);
  skyUniforms.topColor.value.set(env.skyTopHex);
  skyUniforms.bottomColor.value.set(env.skyBottomHex);
  sunLight.color.set(env.sunColorHex);
  sunLight.intensity = env.sunIntensity;
  hemiLight.intensity = env.ambientIntensity;
  scene.fog = new THREE.Fog(env.skyBottomHex, 34, 86);
}

// --- Core Modules ---
const sceneProvider = new LocalSceneProvider();
const placeholderResolver = new PlaceholderAssetResolver(THREE);
const assetResolver = new CompositeAssetResolver(placeholderResolver);
const sceneBuilder = new SceneBuilder({
  THREE,
  rootGroup: structuresRoot,
  assetResolver,
  onEnvironmentChange: applyEnvironment,
});

// --- UI State ---
let activeEraId = null;
let highlightChanges = false;
let selectedStructureId = null;

function renderEraButtons(eras) {
  ui.eraSwitcher.innerHTML = '';
  for (const era of eras) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = `era-btn-${era.id}`;
    btn.className = 'era-button';
    btn.dataset.eraId = era.id;
    btn.innerHTML = `<span class="era-btn-year">${era.label}</span><span class="era-btn-sub">${era.subtitle}</span>`;
    btn.addEventListener('click', () => switchEra(era.id));
    ui.eraSwitcher.appendChild(btn);
  }
}

function updateActiveEraButton(eraId) {
  for (const btn of ui.eraSwitcher.querySelectorAll('.era-button')) {
    const isActive = btn.dataset.eraId === eraId;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  }
}

function renderDiffSummary(diff, sceneData) {
  const { reused, updated, added, removed } = diff.counts;
  if (!diff.fromEraId) {
    ui.diffPillText.textContent = `${added} structures loaded`;
    ui.diffDrawerBody.innerHTML = `
      <p class="diff-intro">Initial load of <strong>${sceneData.eraName} (${sceneData.year})</strong>. Switch eras to inspect incremental reuse, updates, additions, and removals.</p>
    `;
    return;
  }

  ui.diffPillText.textContent = `${reused} reused · ${updated} updated · ${added} added · ${removed} removed`;

  const section = (label, tone, items, renderItem) => {
    if (items.length === 0) return '';
    return `
      <div class="diff-group">
        <div class="diff-group-header">
          <span class="diff-dot diff-dot--${tone}"></span>
          <span>${label}</span>
          <span class="diff-count">${items.length}</span>
        </div>
        <ul class="diff-list">${items.map(renderItem).join('')}</ul>
      </div>
    `;
  };

  ui.diffDrawerBody.innerHTML = `
    <p class="diff-intro">Transition: <strong>${diff.fromEraId}</strong> → <strong>${diff.toEraId}</strong></p>
    ${section('Reused (untouched)', 'reused', diff.reused, (s) => `<li>${s.name}</li>`)}
    ${section('Updated (in place)', 'updated', diff.updated, (u) => `<li>${u.next.name} <span class="diff-reason">${u.reasons.join(', ')}</span></li>`)}
    ${section('Added (new)', 'added', diff.added, (s) => `<li>${s.name}</li>`)}
    ${section('Removed (disposed)', 'removed', diff.removed, (s) => `<li>${s.name}</li>`)}
  `;
}

function openInspector(structure, status, reasons = []) {
  selectedStructureId = structure.id;
  ui.inspectorTitle.textContent = structure.name;

  const statusLabels = {
    initial: 'Loaded',
    reused: 'Reused',
    updated: 'Updated',
    added: 'Added',
  };
  ui.inspectorStatus.textContent = statusLabels[status] ?? 'Active';
  ui.inspectorStatus.className = `status-badge status-badge--${status}`;

  const built = structure.metadata?.builtYear ? `Built ${structure.metadata.builtYear}` : 'Year n/a';
  const reasonText = status === 'updated' && reasons.length ? ` · Changed: ${reasons.join(', ')}` : '';
  ui.inspectorMeta.textContent = `${structure.category} · ${structure.appearance.materialStyle} · ${built}${reasonText}`;
  ui.inspectorNote.textContent = structure.metadata?.note ?? 'No historical note recorded yet.';

  if (structure.assetRef?.iosUsdz || structure.assetRef?.webGlb) {
    ui.inspectorAsset.textContent = `Future Blender asset hook: ${structure.assetRef.webGlb ?? structure.assetRef.iosUsdz}`;
    ui.inspectorAsset.hidden = false;
  } else {
    ui.inspectorAsset.hidden = true;
  }

  ui.inspector.hidden = false;
}

function closeInspector() {
  selectedStructureId = null;
  ui.inspector.hidden = true;
}

async function switchEra(eraId) {
  if (eraId === activeEraId) return;
  try {
    const nextScene = await sceneProvider.loadScene(eraId);
    const diff = sceneBuilder.applyScene(nextScene, { animate: activeEraId !== null });

    activeEraId = eraId;
    document.body.dataset.era = eraId;
    ui.eraTitle.textContent = nextScene.eraName;
    ui.eraSubtitle.textContent = `${nextScene.year} · ${nextScene.structures.length} structures · ${nextScene.coordinateSystem.approximateRealScale ?? 'tabletop'} scale`;
    updateActiveEraButton(eraId);
    renderDiffSummary(diff, nextScene);

    // Refresh or close inspector if selected building changed or was removed.
    if (selectedStructureId) {
      const entry = sceneBuilder.getEntry(selectedStructureId);
      if (entry) {
        openInspector(entry.structure, entry.status, entry.group.userData.changeReasons ?? []);
      } else {
        closeInspector();
      }
    }
  } catch (err) {
    console.error(err);
    showError(`Could not load era "${eraId}": ${err.message}`);
  }
}

// --- Raycasting for Tap / Click Inspection ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = null;

renderer.domElement.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (!pointerDownPos) return;
  const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  pointerDownPos = null;
  // Ignore orbit drags; only treat crisp taps/clicks as selection.
  if (dist > 6) return;

  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(sceneBuilder.getInteractiveGroups(), true);
  if (hits.length === 0) {
    closeInspector();
    return;
  }

  // Walk up to the structure anchor Group owned by SceneBuilder.
  let node = hits[0].object;
  while (node && !node.userData?.structureId) {
    node = node.parent;
  }
  if (node?.userData?.structure) {
    openInspector(node.userData.structure, node.userData.diffStatus, node.userData.changeReasons ?? []);
  }
});

// --- Controls Wiring ---
ui.diffPill.addEventListener('click', () => {
  const willOpen = ui.diffDrawer.hidden;
  ui.diffDrawer.hidden = !willOpen;
  ui.diffPill.setAttribute('aria-expanded', String(willOpen));
});

ui.diffDrawerClose.addEventListener('click', () => {
  ui.diffDrawer.hidden = true;
  ui.diffPill.setAttribute('aria-expanded', 'false');
});

ui.highlightBtn.addEventListener('click', () => {
  highlightChanges = !highlightChanges;
  sceneBuilder.setHighlightChanges(highlightChanges);
  ui.highlightBtn.classList.toggle('is-active', highlightChanges);
  ui.highlightBtn.setAttribute('aria-pressed', String(highlightChanges));
});

ui.resetViewBtn.addEventListener('click', () => {
  camera.position.copy(DEFAULT_CAMERA_POS);
  controls.target.copy(DEFAULT_CAMERA_TARGET);
  controls.update();
});

ui.inspectorClose.addEventListener('click', closeInspector);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
});

// --- Animation Loop ---
let prevTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = (now - prevTime) / 1000;
  prevTime = now;

  controls.update();
  sceneBuilder.update(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);

// --- Boot ---
(async function init() {
  try {
    const eras = await sceneProvider.listEras();
    renderEraButtons(eras);
    await switchEra('1776');
  } catch (err) {
    console.error(err);
    showError(`Builder's Atlas failed to start: ${err.message}`);
  }
})();
