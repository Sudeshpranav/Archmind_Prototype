import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import type { GeometryAnalysis } from '../types/archmind';

type RenderMode = 'solid' | 'wireframe' | 'xray';
type CameraPreset = 'iso' | 'front' | 'top';

interface StlViewport3DProps {
  stlBuffer: ArrayBuffer | null;
  filename: string;
  geometry: GeometryAnalysis | null;
  foundationDepthM: number;
  loading: boolean;
}

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.48,
    );
    grad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
    grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.28)');
    grad.addColorStop(1, 'rgba(2, 6, 23, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function StlViewport3D({
  stlBuffer,
  filename,
  geometry,
  foundationDepthM,
  loading,
}: StlViewport3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [renderMode, setRenderMode] = useState<RenderMode>('solid');
  const [showFoundation, setShowFoundation] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Refs bridging React controls into persistent WebGL scene without recreating renderer
  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    modelGroup: THREE.Group;
    foundationMesh: THREE.Mesh;
    foundationEdges: THREE.LineSegments;
    meshObject: THREE.Mesh | null;
    edgeObject: THREE.LineSegments | null;
    materials: {
      solid: THREE.MeshStandardMaterial;
      wireframe: THREE.MeshStandardMaterial;
      xray: THREE.MeshStandardMaterial;
      edges: THREE.LineBasicMaterial;
    };
    modelScaleFactor: number;
    modelBaseSize: THREE.Vector3;
    requestRender: () => void;
    transitionTo: (preset: CameraPreset) => void;
  } | null>(null);

  // Initialize Three.js WebGLRenderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser environment.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1221);
    scene.fog = new THREE.Fog(0x0b1221, 38, 120);

    // Mandatory RoomEnvironment studio reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 220);
    camera.position.set(16, 12.5, 16);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 4;
    controls.maxDistance = 60;
    controls.target.set(0, 2.5, 0);
    controls.update();

    // Warm/Cool 3-point studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.55);
    keyLight.position.set(16, 26, 14);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 75;
      const d = 16;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x34d399, 0.42);
    rimLight.position.set(-18, 12, -16);
    scene.add(rimLight);

    // Calibrated engineering ground plane + contact shadow
    const grid = new THREE.GridHelper(48, 32, 0x1e3a5f, 0x152238);
    grid.position.y = 0;
    scene.add(grid);

    const groundPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.ShadowMaterial({ opacity: 0.35 }),
    );
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.y = 0.01;
    groundPlane.receiveShadow = !isSoftwareGl;
    scene.add(groundPlane);

    const shadowTex = createContactShadowTexture(renderer.capabilities.getMaxAnisotropy());
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = 0.02;
    scene.add(contactPlane);

    // Sub-grade foundation depth preview box
    const foundationGeo = new THREE.BoxGeometry(1, 1, 1);
    const foundationMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      roughness: 0.72,
      metalness: 0.12,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const foundationMesh = new THREE.Mesh(foundationGeo, foundationMat);
    foundationMesh.visible = false;
    scene.add(foundationMesh);

    const foundationEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(foundationGeo),
      new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.7 }),
    );
    foundationEdges.visible = false;
    scene.add(foundationEdges);

    // Model group & shared PBR materials
    const modelGroup = new THREE.Group();
    scene.add(modelGroup);

    const materials = {
      solid: new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.52,
        metalness: 0.14,
      }),
      wireframe: new THREE.MeshStandardMaterial({
        color: 0x10b981,
        roughness: 0.4,
        metalness: 0.2,
        wireframe: true,
      }),
      xray: new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.3,
        metalness: 0.1,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      edges: new THREE.LineBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.48,
      }),
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Coalesced on-demand renderer + smooth damped camera transition loop
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let transitionActive = false;
    let lastTimestamp = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
        lastTimestamp = now;

        if (transitionActive) {
          const lambda = 7.5;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, lambda, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, lambda, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, lambda, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, lambda, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, lambda, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, lambda, dt);

          const posDist = camera.position.distanceTo(_targetPos);
          const tgtDist = controls.target.distanceTo(_targetLook);
          if (posDist < 0.03 && tgtDist < 0.03) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            transitionActive = false;
          } else {
            renderDirty = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    function transitionTo(preset: CameraPreset) {
      const ref = sceneRefs.current;
      const baseH = ref ? Math.max(2.5, ref.modelBaseSize.y) : 4;
      const centerY = baseH * 0.45;
      _targetLook.set(0, centerY, 0);

      if (preset === 'iso') {
        _targetPos.set(14.5, Math.max(10.5, baseH * 1.45), 14.5);
      } else if (preset === 'front') {
        _targetPos.set(0, Math.max(4.5, baseH * 0.65), 18.5);
      } else {
        _targetPos.set(0.01, 21.5, 0.01);
      }

      if (isSoftwareGl) {
        camera.position.copy(_targetPos);
        controls.target.copy(_targetLook);
        transitionActive = false;
        requestRender();
      } else {
        transitionActive = true;
        lastTimestamp = performance.now();
        requestRender();
      }
    }

    const onControlStart = () => {
      transitionActive = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 280);
      const h = Math.max(entry.contentRect.height, 280);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    sceneRefs.current = {
      scene,
      camera,
      renderer,
      controls,
      modelGroup,
      foundationMesh,
      foundationEdges,
      meshObject: null,
      edgeObject: null,
      materials,
      modelScaleFactor: 1,
      modelBaseSize: new THREE.Vector3(10, 5, 10),
      requestRender,
      transitionTo,
    };

    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      envTex.dispose();
      shadowTex.dispose();
      foundationGeo.dispose();
      foundationMat.dispose();
      foundationEdges.geometry.dispose();
      (foundationEdges.material as THREE.Material).dispose();
      materials.solid.dispose();
      materials.wireframe.dispose();
      materials.xray.dispose();
      materials.edges.dispose();
      groundPlane.geometry.dispose();
      (groundPlane.material as THREE.Material).dispose();
      contactPlane.geometry.dispose();
      (contactPlane.material as THREE.Material).dispose();
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, []);

  // Load new STL ArrayBuffer into the existing scene
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs || !stlBuffer) return;

    // Clean up previous STL mesh & edges
    if (refs.meshObject) {
      refs.modelGroup.remove(refs.meshObject);
      refs.meshObject.geometry.dispose();
      refs.meshObject = null;
    }
    if (refs.edgeObject) {
      refs.modelGroup.remove(refs.edgeObject);
      refs.edgeObject.geometry.dispose();
      refs.edgeObject = null;
    }

    try {
      const loader = new STLLoader();
      const bufferGeo = loader.parse(stlBuffer);
      bufferGeo.computeVertexNormals();

      // Convert architectural Z-up STL into Three.js Y-up space
      bufferGeo.rotateX(-Math.PI / 2);
      bufferGeo.computeBoundingBox();

      const bbox = bufferGeo.boundingBox!;
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      bbox.getSize(size);
      bbox.getCenter(center);

      // Center on X/Z and place bottom flush at y = 0
      bufferGeo.translate(-center.x, -bbox.min.y, -center.z);

      const maxHorizontal = Math.max(size.x, size.z, 0.001);
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const scaleFactor = 11.5 / maxDim;
      bufferGeo.scale(scaleFactor, scaleFactor, scaleFactor);
      bufferGeo.computeBoundingBox();

      const scaledSize = new THREE.Vector3();
      bufferGeo.boundingBox!.getSize(scaledSize);
      refs.modelScaleFactor = scaleFactor;
      refs.modelBaseSize.copy(scaledSize);

      const activeMat =
        renderMode === 'wireframe'
          ? refs.materials.wireframe
          : renderMode === 'xray'
            ? refs.materials.xray
            : refs.materials.solid;

      const mesh = new THREE.Mesh(bufferGeo, activeMat);
      mesh.castShadow = refs.renderer.shadowMap.enabled;
      mesh.receiveShadow = refs.renderer.shadowMap.enabled;
      refs.modelGroup.add(mesh);
      refs.meshObject = mesh;

      const edgesGeo = new THREE.EdgesGeometry(bufferGeo, 24);
      const edges = new THREE.LineSegments(edgesGeo, refs.materials.edges);
      edges.visible = renderMode !== 'wireframe';
      refs.modelGroup.add(edges);
      refs.edgeObject = edges;

      // Update foundation footprint matching model X/Z bounds
      const physicalHeightM = geometry?.dimensions.height_m || size.y || 10;
      const metersToScene = scaledSize.y / Math.max(physicalHeightM, 0.5);
      const fDepthScene = Math.max(0.35, foundationDepthM * metersToScene);
      const fWidth = Math.max(scaledSize.x * 1.04, maxHorizontal * scaleFactor * 0.5);
      const fLength = Math.max(scaledSize.z * 1.04, 1);

      refs.foundationMesh.scale.set(fWidth, fDepthScene, fLength);
      refs.foundationMesh.position.set(0, -fDepthScene / 2 - 0.02, 0);
      refs.foundationEdges.scale.set(fWidth, fDepthScene, fLength);
      refs.foundationEdges.position.set(0, -fDepthScene / 2 - 0.02, 0);
      refs.foundationMesh.visible = showFoundation;
      refs.foundationEdges.visible = showFoundation;

      refs.transitionTo('iso');
      refs.requestRender();
    } catch {
      // Invalid STL buffers are surfaced cleanly via backend validation banner
    }
  }, [stlBuffer, geometry]);

  // Update render material mode & foundation preview dynamically
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    if (refs.meshObject) {
      refs.meshObject.material =
        renderMode === 'wireframe'
          ? refs.materials.wireframe
          : renderMode === 'xray'
            ? refs.materials.xray
            : refs.materials.solid;
    }
    if (refs.edgeObject) {
      refs.edgeObject.visible = renderMode !== 'wireframe';
      refs.materials.edges.opacity = renderMode === 'xray' ? 0.72 : 0.45;
    }

    if (refs.meshObject && geometry) {
      const physicalHeightM = Math.max(geometry.dimensions.height_m, 0.5);
      const metersToScene = refs.modelBaseSize.y / physicalHeightM;
      const fDepthScene = Math.max(0.3, foundationDepthM * metersToScene);
      const fWidth = refs.modelBaseSize.x * 1.04;
      const fLength = refs.modelBaseSize.z * 1.04;

      refs.foundationMesh.scale.set(fWidth, fDepthScene, fLength);
      refs.foundationMesh.position.set(0, -fDepthScene / 2 - 0.02, 0);
      refs.foundationEdges.scale.set(fWidth, fDepthScene, fLength);
      refs.foundationEdges.position.set(0, -fDepthScene / 2 - 0.02, 0);
      refs.foundationMesh.visible = showFoundation;
      refs.foundationEdges.visible = showFoundation;
    }

    refs.requestRender();
  }, [renderMode, showFoundation, foundationDepthM, geometry]);

  const handleCameraPreset = (preset: CameraPreset) => {
    sceneRefs.current?.transitionTo(preset);
  };

  return (
    <div className="relative overflow-hidden rounded-lg border border-slate-800 bg-[#0B1221]">
      {/* Top-Left Minimal Spec Header */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-col gap-0.5 rounded-md border border-slate-800/90 bg-[#080D18]/90 px-3 py-2">
        <div className="text-xs font-semibold text-slate-100 truncate max-w-[260px]">
          {filename || 'No STL Loaded'}
        </div>
        {geometry ? (
          <div className="font-mono text-[11px] text-slate-400 tabular-nums">
            {geometry.dimensions.length_m} × {geometry.dimensions.width_m} ×{' '}
            {geometry.dimensions.height_m} m · {geometry.triangle_count.toLocaleString()} tris
          </div>
        ) : (
          <div className="text-[11px] text-slate-400">Drag to orbit · Scroll to zoom</div>
        )}
      </div>

      {/* Isolated WebGL Canvas Container */}
      <div
        ref={mountRef}
        className="h-[420px] w-full cursor-grab active:cursor-grabbing sm:h-[460px]"
        aria-label="Interactive 3D STL Building Model Viewport"
      />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B1221] p-6 text-center text-sm text-slate-300">
          {webglError}
        </div>
      )}

      {loading && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#080D18]/80 text-sm font-medium text-emerald-300">
          Analyzing 3D STL geometry on Python backend...
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock (solid dark surface, zero backdrop-blur over WebGL) */}
      <div className="absolute inset-x-0 bottom-3 z-10 flex flex-col items-center px-3 pointer-events-none">
        <button
          type="button"
          onClick={() => setDockOpen((prev) => !prev)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1 rounded-md border border-slate-700/90 bg-[#0D1526] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hide Controls</span>
            </>
          ) : (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Show Controls</span>
            </>
          )}
        </button>

        {dockOpen && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-lg border border-slate-700/90 bg-[#0D1526] px-3 py-2 text-xs shadow-lg">
            {/* Render Mode */}
            <div className="flex items-center gap-1 rounded-md bg-[#080D18] p-0.5">
              {(['solid', 'wireframe', 'xray'] as RenderMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setRenderMode(mode)}
                  className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                    renderMode === mode
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {mode === 'xray' ? 'X-Ray' : mode}
                </button>
              ))}
            </div>

            <span className="hidden h-4 w-px bg-slate-700 sm:block" aria-hidden="true" />

            {/* Camera Presets */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleCameraPreset('iso')}
                className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap"
              >
                Isometric
              </button>
              <button
                type="button"
                onClick={() => handleCameraPreset('front')}
                className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap"
              >
                Elevation
              </button>
              <button
                type="button"
                onClick={() => handleCameraPreset('top')}
                className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap"
              >
                Top Plan
              </button>
              <button
                type="button"
                onClick={() => handleCameraPreset('iso')}
                aria-label="Reset 3D camera view"
                className="rounded border border-slate-700 bg-slate-900 p-1 text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <span className="hidden h-4 w-px bg-slate-700 sm:block" aria-hidden="true" />

            {/* Sub-grade Foundation Preview Toggle */}
            <button
              type="button"
              onClick={() => setShowFoundation((prev) => !prev)}
              className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                showFoundation
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              Foundation ({foundationDepthM.toFixed(1)}m)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
