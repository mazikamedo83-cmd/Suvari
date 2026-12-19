import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { ChevronDown, ChevronUp, Focus, RotateCcw } from 'lucide-react';
import { Language } from '../../types/index.ts';
import { COPY } from '../../i18n/translations.ts';
import { SUVARI_MEDIA } from '../../data/seedCatalog.ts';
import { ImageWithFallback } from '../ImageWithFallback.tsx';
import {
  applyExplode,
  buildBeltModel,
  buildCufflinksModel,
  buildLapelPinModel,
  buildNecktieModel,
  createRadialGlowTexture,
  SuvariModelParts,
} from './suvariModels.ts';

export type AtelierModelKind = 'belt' | 'necktie' | 'cufflinks' | 'lapel_pin';

interface FinishSwatch {
  id: string;
  labelAr: string;
  labelEn: string;
  primaryHex: string;
  metalHex: string;
}

const FINISHES: Record<AtelierModelKind, FinishSwatch[]> = {
  belt: [
    { id: 'onyx', labelAr: 'أونيكس / ذهب مصقول', labelEn: 'Onyx / Brushed Gold', primaryHex: '#141316', metalHex: '#C9A45C' },
    { id: 'cognac', labelAr: 'كونياك / نحاس معتق', labelEn: 'Cognac / Antique Brass', primaryHex: '#7A3E1D', metalHex: '#B68E48' },
    { id: 'espresso', labelAr: 'إسبريسو / روديوم', labelEn: 'Espresso / Rhodium', primaryHex: '#332017', metalHex: '#B2B5BA' },
  ],
  necktie: [
    { id: 'obsidian-gold', labelAr: 'كحلي ليلي / ذهب', labelEn: 'Midnight Navy / Gold', primaryHex: '#151824', metalHex: '#C9A45C' },
    { id: 'charcoal-silver', labelAr: 'فحمي / فضي', labelEn: 'Obsidian / Silver', primaryHex: '#17171B', metalHex: '#B8BBC2' },
    { id: 'burgundy-gold', labelAr: 'عنابي معتق / ذهب', labelEn: 'Burgundy / Antique Gold', primaryHex: '#43151B', metalHex: '#C9A45C' },
  ],
  cufflinks: [
    { id: 'gold-onyx', labelAr: 'ذهب مصقول / أونيكس', labelEn: 'Gold / Black Onyx', primaryHex: '#0A0A0D', metalHex: '#C9A45C' },
    { id: 'silver-onyx', labelAr: 'روديوم / أونيكس', labelEn: 'Rhodium / Black Onyx', primaryHex: '#0B0B0E', metalHex: '#B7BAC0' },
    { id: 'bronze-slate', labelAr: 'برونز / أردواز داكن', labelEn: 'Bronze / Obsidian', primaryHex: '#1C1A17', metalHex: '#A67A4B' },
  ],
  lapel_pin: [
    { id: 'antique-gold', labelAr: 'ذهبي معتق', labelEn: 'Antique Gold', primaryHex: '#18181B', metalHex: '#C9A45C' },
    { id: 'rose-bronze', labelAr: 'برونز دافئ', labelEn: 'Warm Bronze', primaryHex: '#18181B', metalHex: '#A7704B' },
    { id: 'platinum', labelAr: 'فضي بلاتيني', labelEn: 'Platinum Silver', primaryHex: '#18181B', metalHex: '#C4C7CE' },
  ],
};

const FALLBACK_IMAGES: Record<AtelierModelKind, string> = {
  belt: SUVARI_MEDIA.beltOnyx,
  necktie: SUVARI_MEDIA.necktieSilk,
  cufflinks: SUVARI_MEDIA.cufflinksGold,
  lapel_pin: SUVARI_MEDIA.lapelPocket,
};

interface CameraPreset {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_PRESETS: Record<AtelierModelKind, { hero: CameraPreset; macro: CameraPreset }> = {
  belt: {
    hero: { pos: new THREE.Vector3(0.4, 2.05, 4.9), target: new THREE.Vector3(0, 0.42, 0) },
    macro: { pos: new THREE.Vector3(1.55, 0.85, 2.55), target: new THREE.Vector3(0.45, 0.42, 0.45) },
  },
  necktie: {
    hero: { pos: new THREE.Vector3(0.35, 0.35, 4.95), target: new THREE.Vector3(0, 0.05, 0) },
    macro: { pos: new THREE.Vector3(0.65, 0.72, 2.35), target: new THREE.Vector3(0, 0.65, 0.05) },
  },
  cufflinks: {
    hero: { pos: new THREE.Vector3(0.3, 1.6, 4.5), target: new THREE.Vector3(0, 0.65, 0) },
    macro: { pos: new THREE.Vector3(-1.35, 0.92, 2.45), target: new THREE.Vector3(-0.92, 0.65, 0.1) },
  },
  lapel_pin: {
    hero: { pos: new THREE.Vector3(1.65, 1.35, 4.1), target: new THREE.Vector3(0, 1.0, 0.05) },
    macro: { pos: new THREE.Vector3(0.85, 1.25, 2.35), target: new THREE.Vector3(0, 1.05, 0.35) },
  },
};

interface SuvariAtelier3DProps {
  lang: Language;
  initialModel?: AtelierModelKind;
  compact?: boolean;
}

function detectSoftwareGl(): { available: boolean; isSoftwareGl: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { available: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { available: true, isSoftwareGl };
  } catch {
    return { available: false, isSoftwareGl: true };
  }
}

export const SuvariAtelier3D: React.FC<SuvariAtelier3DProps> = ({
  lang,
  initialModel = 'belt',
  compact = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [modelKind, setModelKind] = useState<AtelierModelKind>(initialModel);
  const [finishId, setFinishId] = useState<string>(FINISHES[initialModel][0].id);
  const [exploded, setExploded] = useState<number>(0);
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const stateRef = useRef({
    modelKind: initialModel,
    finish: FINISHES[initialModel][0],
    explodedTarget: 0,
    explodedCurrent: 0,
    transitioningCamera: false,
    camGoalPos: CAMERA_PRESETS[initialModel].hero.pos.clone(),
    camGoalTarget: CAMERA_PRESETS[initialModel].hero.target.clone(),
  });

  const apiRef = useRef<{
    rebuildModel?: () => void;
    requestRender?: () => void;
  }>({});

  useEffect(() => {
    setModelKind(initialModel);
    setFinishId(FINISHES[initialModel][0].id);
  }, [initialModel]);

  useEffect(() => {
    const list = FINISHES[modelKind];
    const nextFinish = list.find((f) => f.id === finishId) || list[0];
    stateRef.current.modelKind = modelKind;
    stateRef.current.finish = nextFinish;
    const preset = CAMERA_PRESETS[modelKind].hero;
    stateRef.current.camGoalPos.copy(preset.pos);
    stateRef.current.camGoalTarget.copy(preset.target);
    stateRef.current.transitioningCamera = true;
    apiRef.current.rebuildModel?.();
  }, [modelKind, finishId]);

  useEffect(() => {
    stateRef.current.explodedTarget = exploded;
    apiRef.current.requestRender?.();
  }, [exploded]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const probe = detectSoftwareGl();
    if (!probe.available) {
      setWebglUnavailable(true);
      return;
    }
    const { isSoftwareGl } = probe;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#08080b');
    scene.fog = new THREE.Fog('#08080b', 7.5, 18);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.copy(stateRef.current.camGoalPos);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.035).texture;
    pmremGenerator.dispose();

    // Cinematic warm/cool studio rig matching the film stage
    const hemi = new THREE.HemisphereLight('#c4d0e5', '#2a1c10', 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffdfa8', 2.7);
    keyLight.position.set(3.8, 5.2, 4.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -3.8;
      keyLight.shadow.camera.right = 3.8;
      keyLight.shadow.camera.top = 3.8;
      keyLight.shadow.camera.bottom = -3.8;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#d9a84e', 1.9);
    rimLight.position.set(-4.2, 3.0, -4.4);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight('#fff0d6', 3.4, 4.2, 2.2);
      softbox.position.set(0, 3.8, 2.8);
      softbox.lookAt(0, 0.7, 0);
      scene.add(softbox);
    }

    // Reflective obsidian studio floor + warm radial spotlight glow pool
    const floorGeo = new THREE.PlaneGeometry(26, 26);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0b0b0f',
      roughness: 0.36,
      metalness: 0.58,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    scene.add(floor);

    const glowTex = createRadialGlowTexture(
      'rgba(220, 178, 98, 0.52)',
      'rgba(140, 100, 40, 0.18)',
      'rgba(8, 8, 11, 0)'
    );
    const glowGeo = new THREE.PlaneGeometry(7.2, 7.2);
    glowGeo.rotateX(-Math.PI / 2);
    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const floorGlow = new THREE.Mesh(glowGeo, glowMat);
    floorGlow.position.y = 0.008;
    scene.add(floorGlow);

    // Subtle brass horizon ring
    const ringGeo = new THREE.TorusGeometry(2.35, 0.009, 10, 112);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#c9a45c',
      metalness: 0.92,
      roughness: 0.28,
      transparent: true,
      opacity: 0.42,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.01;
    scene.add(ring);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(stateRef.current.camGoalTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.8;
    controls.maxDistance = 8.8;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    let currentModel: SuvariModelParts | null = null;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const disposeCurrentModel = () => {
      if (!currentModel) return;
      scene.remove(currentModel.group);
      currentModel.group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).geometry?.dispose();
        }
      });
      currentModel.disposables.forEach((d) => d.dispose());
      currentModel = null;
    };

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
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
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        let needsMoreFrames = false;

        // Smooth exploded-view transition (position + rotation separation)
        const diffExp = Math.abs(stateRef.current.explodedCurrent - stateRef.current.explodedTarget);
        if (diffExp > 0.002) {
          stateRef.current.explodedCurrent = THREE.MathUtils.damp(
            stateRef.current.explodedCurrent,
            stateRef.current.explodedTarget,
            7,
            dt
          );
          if (currentModel) {
            applyExplode(currentModel, stateRef.current.explodedCurrent);
          }
          needsMoreFrames = true;
        }

        // Smooth camera preset transitions
        if (stateRef.current.transitioningCamera) {
          const gp = stateRef.current.camGoalPos;
          const gt = stateRef.current.camGoalTarget;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, gp.x, 6.2, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, gp.y, 6.2, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, gp.z, 6.2, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, gt.x, 6.2, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, gt.y, 6.2, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, gt.z, 6.2, dt);
          if (camera.position.distanceTo(gp) < 0.025 && controls.target.distanceTo(gt) < 0.025) {
            camera.position.copy(gp);
            controls.target.copy(gt);
            stateRef.current.transitioningCamera = false;
          } else {
            needsMoreFrames = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMoreFrames) {
            requestRender();
          }
        };

        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const rebuildModel = () => {
      disposeCurrentModel();
      const { modelKind: kind, finish } = stateRef.current;
      if (kind === 'belt') {
        currentModel = buildBeltModel(finish.primaryHex, finish.metalHex, maxAniso);
      } else if (kind === 'necktie') {
        currentModel = buildNecktieModel(finish.primaryHex, finish.metalHex, maxAniso);
      } else if (kind === 'cufflinks') {
        currentModel = buildCufflinksModel(finish.primaryHex, finish.metalHex, maxAniso);
      } else {
        currentModel = buildLapelPinModel(finish.metalHex, maxAniso);
      }
      scene.add(currentModel.group);
      applyExplode(currentModel, stateRef.current.explodedCurrent);
      requestRender();
    };

    controls.addEventListener('start', () => {
      stateRef.current.transitioningCamera = false;
    });
    controls.addEventListener('change', requestRender);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    apiRef.current = { rebuildModel, requestRender };
    rebuildModel();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    return () => {
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      disposeCurrentModel();
      floorGeo.dispose();
      floorMat.dispose();
      glowGeo.dispose();
      glowMat.dispose();
      glowTex.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
    };
  }, []);

  const t = COPY[lang].atelier;
  const activeFinishes = FINISHES[modelKind];

  const handleReset = () => {
    setExploded(0);
    stateRef.current.explodedTarget = 0;
    const preset = CAMERA_PRESETS[modelKind].hero;
    stateRef.current.camGoalPos.copy(preset.pos);
    stateRef.current.camGoalTarget.copy(preset.target);
    stateRef.current.transitioningCamera = true;
    apiRef.current.requestRender?.();
  };

  const handleMacro = () => {
    const preset = CAMERA_PRESETS[modelKind].macro;
    stateRef.current.camGoalPos.copy(preset.pos);
    stateRef.current.camGoalTarget.copy(preset.target);
    stateRef.current.transitioningCamera = true;
    apiRef.current.requestRender?.();
  };

  return (
    <div
      className={`relative w-full overflow-hidden border hairline-gold bg-[#08080b] ${
        compact ? 'h-[480px] md:h-[560px]' : 'h-[580px] md:h-[700px]'
      }`}
    >
      {/* WebGL Canvas Container or Honest Editorial Fallback */}
      {webglUnavailable ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#08080b]">
          <ImageWithFallback
            src={FALLBACK_IMAGES[modelKind]}
            alt={t[modelKind === 'lapel_pin' ? 'lapelPin' : modelKind]}
            className="w-full h-full object-cover opacity-80"
          />
          <div className="absolute bottom-6 inset-x-6 bg-[#09090B]/92 border hairline-gold px-4 py-3 text-center text-xs text-[#C8C1B3]">
            {t.webglFallback}
          </div>
        </div>
      ) : (
        <div ref={mountRef} className="w-full h-full" />
      )}

      {/* Minimal Top-Start Spec Label (zero backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute top-4 start-4 z-10 max-w-xs bg-[#09090B]/88 border hairline-gold px-3.5 py-2.5">
        <p className="text-[11px] text-[#C9A45C] font-medium mb-0.5">{t.kicker}</p>
        <p className="text-[11px] text-[#C8C1B3] leading-relaxed">{t.honestNotice}</p>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      {!webglUnavailable && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[min(980px,95%)]">
          <button
            type="button"
            onClick={() => setDockOpen((prev) => !prev)}
            className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 bg-[#0b0b0f] border hairline-gold text-[11px] text-[#F5F1E8] hover:text-[#C9A45C] transition-colors cursor-pointer whitespace-nowrap"
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{dockOpen ? t.hideControls : t.showControls}</span>
          </button>

          {dockOpen && (
            <div className="w-full bg-[#0d0d12]/96 border hairline-gold px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              {/* 4-Model Switcher */}
              <div className="flex items-center gap-1 bg-[#070709] p-1 border hairline-ivory shrink-0 overflow-x-auto">
                {(
                  [
                    { id: 'belt', label: t.belt },
                    { id: 'necktie', label: t.necktie },
                    { id: 'lapel_pin', label: t.lapelPin },
                    { id: 'cufflinks', label: t.cufflinks },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setModelKind(item.id);
                      setFinishId(FINISHES[item.id][0].id);
                      setExploded(0);
                    }}
                    className={`px-3 py-1.5 text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      modelKind === item.id
                        ? 'bg-[#C9A45C] text-[#09090B] font-semibold'
                        : 'text-[#C8C1B3] hover:text-[#F5F1E8]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Finish Swatches */}
              <div className="flex items-center gap-2.5 shrink-0">
                <span className="text-[11px] text-[#8F897E] whitespace-nowrap">{t.finish}</span>
                <div className="flex items-center gap-1.5">
                  {activeFinishes.map((swatch) => (
                    <button
                      key={swatch.id}
                      type="button"
                      title={lang === 'ar' ? swatch.labelAr : swatch.labelEn}
                      aria-label={lang === 'ar' ? swatch.labelAr : swatch.labelEn}
                      onClick={() => setFinishId(swatch.id)}
                      className={`w-6 h-6 border transition-transform cursor-pointer ${
                        finishId === swatch.id
                          ? 'border-[#C9A45C] scale-110'
                          : 'border-[#F5F1E8]/20 hover:border-[#F5F1E8]/60'
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${swatch.primaryHex} 50%, ${swatch.metalHex} 50%)`,
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Exploded Slider + Macro/Reset */}
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <label className="flex items-center gap-2 text-[11px] text-[#C8C1B3] whitespace-nowrap">
                  <span>{t.exploded}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={exploded}
                    onChange={(e) => setExploded(parseFloat(e.target.value))}
                    className="w-24 accent-[#C9A45C] cursor-pointer"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleMacro}
                  title={t.macroView}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border hairline-ivory text-xs text-[#F5F1E8] hover:border-[#C9A45C] hover:text-[#C9A45C] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Focus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.macroView}</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  title={t.resetCamera}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border hairline-ivory text-xs text-[#F5F1E8] hover:border-[#C9A45C] hover:text-[#C9A45C] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.resetCamera}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Subtle Top-End Drag Hint */}
      {!webglUnavailable && (
        <div className="pointer-events-none hidden lg:block absolute top-4 end-4 z-10 text-[11px] text-[#8F897E]">
          {t.dragHint}
        </div>
      )}
    </div>
  );
};
