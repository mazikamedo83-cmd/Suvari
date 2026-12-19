import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Language, StorefrontRoute } from '../../types/index.ts';
import { DemoHeroCopyOverride } from '../../types/demoCms.ts';
import { COPY } from '../../i18n/translations.ts';
import { SUVARI_MEDIA } from '../../data/seedCatalog.ts';
import { ImageWithFallback } from '../ImageWithFallback.tsx';

gsap.registerPlugin(ScrollTrigger);

// Reusable math temporaries (zero per-frame GC allocations)
const _camPosTarget = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();

interface SuvariCinematicFilmProps {
  lang: Language;
  heroImageUrl?: string;
  heroCopyOverride?: DemoHeroCopyOverride;
  onNavigate: (route: StorefrontRoute) => void;
}

type FilmBeatId =
  | 'opening'
  | 'shirt'
  | 'waistcoat'
  | 'jacket'
  | 'silhouette'
  | 'colour'
  | 'macro'
  | 'finale';

interface FilmBeat {
  id: FilmBeatId;
  range: [number, number];
  jumpTarget: number;
}

const FILM_BEATS: FilmBeat[] = [
  { id: 'opening', range: [0.0, 0.105], jumpTarget: 0.0 },
  { id: 'shirt', range: [0.105, 0.295], jumpTarget: 0.185 },
  { id: 'waistcoat', range: [0.295, 0.455], jumpTarget: 0.375 },
  { id: 'jacket', range: [0.455, 0.635], jumpTarget: 0.515 },
  { id: 'silhouette', range: [0.635, 0.735], jumpTarget: 0.685 },
  { id: 'colour', range: [0.735, 0.835], jumpTarget: 0.785 },
  { id: 'macro', range: [0.835, 0.92], jumpTarget: 0.878 },
  { id: 'finale', range: [0.92, 1.0], jumpTarget: 0.985 },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function bellCurve(x: number, inStart: number, inEnd: number, outStart: number, outEnd: number): number {
  return smoothstep(inStart, inEnd, x) * (1 - smoothstep(outStart, outEnd, x));
}

function createRadialGlowTexture(
  innerColor: string,
  midColor: string,
  outerColor: string
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.36, midColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftBeamTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, 'rgba(255, 224, 166, 0.34)');
  vGrad.addColorStop(0.45, 'rgba(218, 174, 98, 0.14)');
  vGrad.addColorStop(0.86, 'rgba(182, 134, 62, 0.03)');
  vGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, w, 0);
  hGrad.addColorStop(0, 'rgba(0,0,0,0)');
  hGrad.addColorStop(0.28, 'rgba(0,0,0,1)');
  hGrad.addColorStop(0.72, 'rgba(0,0,0,1)');
  hGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Keys out pure pitch-black studio background pixels cleanly into real WebGL alpha
 * transparency while keeping dark wool shadows inside the garment 100% solid.
 */
function buildAlphaKeyedTexture(
  img: HTMLImageElement,
  mode: 'floodfill' | 'luminance',
  threshold: number,
  maxAniso: number
): THREE.CanvasTexture {
  const maxW = 1024;
  const scale = Math.min(1, maxW / Math.max(1, img.naturalWidth || maxW));
  const w = Math.max(64, Math.round((img.naturalWidth || 1024) * scale));
  const h = Math.max(64, Math.round((img.naturalHeight || 576) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);

  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    if (mode === 'luminance') {
      // Ideal for bright ivory garments with detached exploded sleeves/cuffs
      for (let i = 0; i < d.length; i += 4) {
        const lum = Math.max(d[i], d[i + 1], d[i + 2]);
        const alpha = THREE.MathUtils.clamp((lum - threshold) / 28, 0, 1);
        d[i + 3] = Math.round(alpha * 255);
      }
    } else {
      // Border-connected flood fill keeps dark obsidian jacket/vest interiors 100% opaque!
      const total = w * h;
      const visited = new Uint8Array(total);
      const isBg = new Uint8Array(total);
      const queue = new Int32Array(total);
      let head = 0;
      let tail = 0;

      const tryPush = (idx: number) => {
        if (visited[idx]) return;
        visited[idx] = 1;
        const p = idx * 4;
        const lum = Math.max(d[p], d[p + 1], d[p + 2]);
        if (lum <= threshold) {
          isBg[idx] = 1;
          queue[tail++] = idx;
        }
      };

      for (let x = 0; x < w; x++) {
        tryPush(x);
        tryPush((h - 1) * w + x);
      }
      for (let y = 0; y < h; y++) {
        tryPush(y * w);
        tryPush(y * w + (w - 1));
      }

      while (head < tail) {
        const curr = queue[head++];
        const cx = curr % w;
        const cy = (curr / w) | 0;
        if (cx > 0) tryPush(curr - 1);
        if (cx < w - 1) tryPush(curr + 1);
        if (cy > 0) tryPush(curr - w);
        if (cy < h - 1) tryPush(curr + w);
      }

      for (let idx = 0; idx < total; idx++) {
        const p = idx * 4;
        if (isBg[idx]) {
          d[p + 3] = 0;
        } else {
          // Soft 1-pixel edge feather against removed background
          const cx = idx % w;
          const cy = (idx / w) | 0;
          const nearBg =
            (cx > 0 && isBg[idx - 1]) ||
            (cx < w - 1 && isBg[idx + 1]) ||
            (cy > 0 && isBg[idx - w]) ||
            (cy < h - 1 && isBg[idx + w]);
          if (nearBg) {
            const lum = Math.max(d[p], d[p + 1], d[p + 2]);
            d[p + 3] = Math.round(THREE.MathUtils.clamp((lum - 3) / 26, 0.25, 1) * 255);
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Graceful fallback if canvas pixel read is blocked
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function setLayer(el: HTMLElement | null, opacity: number, yPx = 0) {
  if (!el) return;
  const clamped = Math.max(0, Math.min(1, opacity));
  el.style.opacity = clamped.toFixed(3);
  el.style.visibility = clamped > 0.01 ? 'visible' : 'hidden';
  if (el.dataset.hasTransform === '1') {
    el.style.transform = `translate3d(0, ${yPx.toFixed(1)}px, 0)`;
  }
}

export const SuvariCinematicFilm: React.FC<SuvariCinematicFilmProps> = ({
  lang,
  heroCopyOverride,
  onNavigate,
}) => {
  const isRtl = lang === 'ar';
  const baseCopy = COPY[lang].film;
  const ov = heroCopyOverride;
  const pickLines = (arr: string[] | undefined, fallback: readonly string[]) =>
    arr && arr.length > 0 ? arr : [...fallback];
  const copy = ov
    ? {
        ...baseCopy,
        opening: {
          kicker: (isRtl ? ov.opening.kickerAr : ov.opening.kickerEn) || baseCopy.opening.kicker,
          lines: pickLines(isRtl ? ov.opening.linesAr : ov.opening.linesEn, baseCopy.opening.lines),
        },
        shirt: {
          lines: pickLines(isRtl ? ov.shirt.linesAr : ov.shirt.linesEn, baseCopy.shirt.lines),
          caption: (isRtl ? ov.shirt.captionAr : ov.shirt.captionEn) || baseCopy.shirt.caption,
        },
        waistcoat: {
          kicker: (isRtl ? ov.waistcoat.kickerAr : ov.waistcoat.kickerEn) || baseCopy.waistcoat.kicker,
          lines: pickLines(isRtl ? ov.waistcoat.linesAr : ov.waistcoat.linesEn, baseCopy.waistcoat.lines),
          body: (isRtl ? ov.waistcoat.bodyAr : ov.waistcoat.bodyEn) || baseCopy.waistcoat.body,
          caption: (isRtl ? ov.waistcoat.captionAr : ov.waistcoat.captionEn) || baseCopy.waistcoat.caption,
        },
        jacket: {
          lines: pickLines(isRtl ? ov.jacket.linesAr : ov.jacket.linesEn, baseCopy.jacket.lines),
          caption: (isRtl ? ov.jacket.captionAr : ov.jacket.captionEn) || baseCopy.jacket.caption,
          rightLines: pickLines(isRtl ? ov.jacket.rightLinesAr : ov.jacket.rightLinesEn, baseCopy.jacket.rightLines),
        },
        silhouette: {
          kicker: (isRtl ? ov.silhouette.kickerAr : ov.silhouette.kickerEn) || baseCopy.silhouette.kicker,
          lines: pickLines(isRtl ? ov.silhouette.linesAr : ov.silhouette.linesEn, baseCopy.silhouette.lines),
        },
        colour: {
          lines: pickLines(isRtl ? ov.colour.linesAr : ov.colour.linesEn, baseCopy.colour.lines),
        },
        macro: {
          kicker: (isRtl ? ov.macro.kickerAr : ov.macro.kickerEn) || baseCopy.macro.kicker,
          lines: pickLines(isRtl ? ov.macro.linesAr : ov.macro.linesEn, baseCopy.macro.lines),
          body: (isRtl ? ov.macro.bodyAr : ov.macro.bodyEn) || baseCopy.macro.body,
          caption: (isRtl ? ov.macro.captionAr : ov.macro.captionEn) || baseCopy.macro.caption,
        },
        finale: {
          kicker: (isRtl ? ov.finale.kickerAr : ov.finale.kickerEn) || baseCopy.finale.kicker,
          lines: pickLines(isRtl ? ov.finale.linesAr : ov.finale.linesEn, baseCopy.finale.lines),
          body: (isRtl ? ov.finale.bodyAr : ov.finale.bodyEn) || baseCopy.finale.body,
        },
      }
    : baseCopy;
  const finalePrimaryLabel = ov
    ? (isRtl ? ov.primaryCtaAr : ov.primaryCtaEn) || COPY[lang].nav.fitting
    : COPY[lang].nav.fitting;
  const finaleSecondaryLabel = ov
    ? (isRtl ? ov.secondaryCtaAr : ov.secondaryCtaEn) || COPY[lang].hero.primaryCta
    : COPY[lang].hero.primaryCta;

  const sectionRef = useRef<HTMLElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);

  // Beat overlay DOM refs (zero React re-renders during scroll)
  const openingOverlayRef = useRef<HTMLDivElement>(null);
  const scrollHintRef = useRef<HTMLDivElement>(null);
  const shirtOverlayRef = useRef<HTMLDivElement>(null);
  const waistcoatOverlayRef = useRef<HTMLDivElement>(null);
  const jacketLeftOverlayRef = useRef<HTMLDivElement>(null);
  const jacketRightOverlayRef = useRef<HTMLDivElement>(null);

  // Solid-backed editorial suit model photo layers (Beats 4, 5, 6)
  const silhouettePhotoRef = useRef<HTMLDivElement>(null);
  const silhouetteImgRef = useRef<HTMLDivElement>(null);
  const silhouetteOverlayRef = useRef<HTMLDivElement>(null);

  const colourPhotoRef = useRef<HTMLDivElement>(null);
  const colourImgRef = useRef<HTMLDivElement>(null);
  const colourOverlayRef = useRef<HTMLDivElement>(null);

  const macroPhotoRef = useRef<HTMLDivElement>(null);
  const macroImgRef = useRef<HTMLDivElement>(null);
  const macroOverlayRef = useRef<HTMLDivElement>(null);

  // Beat 7 Gold Curtain Wipe Finale
  const finaleCurtainRef = useRef<HTMLDivElement>(null);

  // Right-edge minimal vertical scroll progress rail + jump dots
  const railThumbRef = useRef<HTMLDivElement>(null);
  const dotRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const scrollStateRef = useRef({ targetProgress: 0, currentProgress: 0 });
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const beats = useMemo(() => FILM_BEATS, []);

  // GSAP ScrollTrigger maps vertical scroll distance cleanly to normalized 0..1 film progress
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const st = ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      onUpdate: (self) => {
        scrollStateRef.current.targetProgress = self.progress;
      },
    });
    return () => {
      st.kill();
    };
  }, []);

  // Three.js WebGL 3D depth-staged cinema experience (Beats 0, 1, 2, 3)
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = isSoftwareGl ? 2 : renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050404');

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 0, 6.2);

    // Warm golden radial studio floor pool floating in pure espresso-obsidian void
    const floorPoolTex = createRadialGlowTexture(
      'rgba(220, 176, 102, 0.48)',
      'rgba(128, 88, 38, 0.16)',
      'rgba(0, 0, 0, 0)'
    );
    const floorPoolGeo = new THREE.PlaneGeometry(7.2, 6.4);
    const floorPoolMat = new THREE.MeshBasicMaterial({
      map: floorPoolTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.62,
    });
    const floorPool = new THREE.Mesh(floorPoolGeo, floorPoolMat);
    floorPool.rotation.x = -Math.PI / 2;
    floorPool.position.set(0, -1.62, -0.2);
    scene.add(floorPool);

    // Soft backlit volumetric amber halo directly behind the garments
    const backHaloTex = createRadialGlowTexture(
      'rgba(244, 200, 126, 0.36)',
      'rgba(138, 94, 40, 0.11)',
      'rgba(0, 0, 0, 0)'
    );
    const backHaloGeo = new THREE.PlaneGeometry(6.8, 6.2);
    const backHaloMat = new THREE.MeshBasicMaterial({
      map: backHaloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.78,
    });
    const backHalo = new THREE.Mesh(backHaloGeo, backHaloMat);
    backHalo.position.set(0, 0.15, -1.85);
    scene.add(backHalo);

    // Volumetric vertical amber spotlight shaft
    const beamTex = createSoftBeamTexture();
    const beamGeo = new THREE.PlaneGeometry(4.4, 6.8);
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.56,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 0.9, -2.05);
    scene.add(beam);

    // Subtle floating golden atelier dust motes
    const moteCount = 72;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 0.5) * 8.2 - 4.1;
      motePos[i * 3 + 1] = (((Math.sin(i * 78.233) * 43758.5453) % 1) + 0.5) * 4.4 - 2.2;
      motePos[i * 3 + 2] = (((Math.sin(i * 41.21) * 43758.5453) % 1) + 0.5) * 4.2 - 2.5;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: '#e4c486',
      size: 0.028,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    // Shared 16:9 3D garment stage plane geometry
    const planeGeo = new THREE.PlaneGeometry(6.4, 3.6);

    const makeGarmentMat = () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

    const shirtExpMat = makeGarmentMat();
    const shirtAsmMat = makeGarmentMat();
    const vestMat = makeGarmentMat();
    const jacketMat = makeGarmentMat();
    const fanInnerMat = makeGarmentMat();
    const fanOuterMat = makeGarmentMat();

    const shirtExpMesh = new THREE.Mesh(planeGeo, shirtExpMat);
    const shirtAsmMesh = new THREE.Mesh(planeGeo, shirtAsmMat);
    const vestMesh = new THREE.Mesh(planeGeo, vestMat);
    const jacketMesh = new THREE.Mesh(planeGeo, jacketMat);

    shirtExpMesh.renderOrder = 2;
    shirtAsmMesh.renderOrder = 3;
    vestMesh.renderOrder = 4;
    jacketMesh.renderOrder = 6;

    scene.add(shirtExpMesh, shirtAsmMesh, vestMesh, jacketMesh);

    // 4 real 3D perspective mirrored ghost jacket layers for Beat 3A ("Built on Full Canvas"!)
    const fanGroup = new THREE.Group();
    const fanMeshes: Array<{ mesh: THREE.Mesh; side: number; rank: number }> = [];
    ([-1, 1] as const).forEach((side) => {
      [1, 2].forEach((rank) => {
        const mesh = new THREE.Mesh(planeGeo, rank === 1 ? fanInnerMat : fanOuterMat);
        mesh.renderOrder = 5 - rank;
        fanGroup.add(mesh);
        fanMeshes.push({ mesh, side, rank });
      });
    });
    scene.add(fanGroup);

    const allDisposables: Array<{ dispose: () => void }> = [
      floorPoolTex,
      floorPoolGeo,
      floorPoolMat,
      backHaloTex,
      backHaloGeo,
      backHaloMat,
      beamTex,
      beamGeo,
      beamMat,
      moteGeo,
      moteMat,
      planeGeo,
      shirtExpMat,
      shirtAsmMat,
      vestMat,
      jacketMat,
      fanInnerMat,
      fanOuterMat,
    ];

    let alive = true;
    let lastRenderedP = -1;
    let assetsDirty = true;

    const loadKeyed = (
      url: string,
      mode: 'floodfill' | 'luminance',
      threshold: number,
      targetMats: THREE.MeshBasicMaterial[]
    ) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!alive) return;
        const tex = buildAlphaKeyedTexture(img, mode, threshold, maxAniso);
        allDisposables.push(tex);
        targetMats.forEach((m) => {
          m.map = tex;
          m.needsUpdate = true;
        });
        assetsDirty = true;
        lastRenderedP = -1;
      };
      img.src = url;
    };

    loadKeyed(SUVARI_MEDIA.shirtExploded, 'luminance', 14, [shirtExpMat]);
    loadKeyed(SUVARI_MEDIA.shirtAssembled, 'luminance', 12, [shirtAsmMat]);
    loadKeyed(SUVARI_MEDIA.waistcoatHero, 'floodfill', 3, [vestMat]);
    loadKeyed(SUVARI_MEDIA.jacketHero, 'floodfill', 3, [jacketMat, fanInnerMat, fanOuterMat]);

    function updateOverlays(p: number) {
      const mobileShift = window.innerWidth < 768 ? 14 : 26;

      // Beat 0 — Opening ("The / Anatomy / of a Suit")
      const openOp = 1 - smoothstep(0.068, 0.102, p);
      setLayer(openingOverlayRef.current, openOp, (1 - openOp) * -18);
      setLayer(scrollHintRef.current, 1 - smoothstep(0.015, 0.058, p), 0);

      // Beat 1 — Dress Shirt ("A Shirt of / Pure / Cotton")
      const shirtOp = bellCurve(p, 0.19, 0.222, 0.268, 0.298);
      setLayer(shirtOverlayRef.current, shirtOp, (1 - shirtOp) * mobileShift * 0.45);

      // Beat 2 — Waistcoat ("Structure, / Held Close")
      const vestOp = bellCurve(p, 0.315, 0.348, 0.425, 0.455);
      setLayer(waistcoatOverlayRef.current, vestOp, (1 - vestOp) * mobileShift * 0.45);

      // Beat 3 — Full-Canvas Suit Jacket (Left & Right copy flanking the fanned suit!)
      const jacketLeftOp = bellCurve(p, 0.472, 0.505, 0.602, 0.632);
      const jacketRightOp = bellCurve(p, 0.525, 0.562, 0.605, 0.632);
      setLayer(jacketLeftOverlayRef.current, jacketLeftOp, (1 - jacketLeftOp) * mobileShift * 0.4);
      setLayer(jacketRightOverlayRef.current, jacketRightOp, (1 - jacketRightOp) * mobileShift * 0.4);

      // Beat 4 — Editorial Fashion Model Adjusting Button/Cuff (`00:06`)
      const silBgOp = bellCurve(p, 0.625, 0.652, 0.722, 0.745);
      setLayer(silhouettePhotoRef.current, silBgOp, 0);
      if (silhouetteImgRef.current && silBgOp > 0.01) {
        const k = THREE.MathUtils.clamp((p - 0.625) / 0.12, 0, 1);
        silhouetteImgRef.current.style.transform = `scale(${(1.06 - k * 0.05).toFixed(4)})`;
      }
      setLayer(
        silhouetteOverlayRef.current,
        bellCurve(p, 0.648, 0.672, 0.715, 0.738),
        (1 - silBgOp) * 14
      );

      // Beat 5 — Three Gentlemen Walking (`00:07`)
      const colBgOp = bellCurve(p, 0.728, 0.752, 0.822, 0.845);
      setLayer(colourPhotoRef.current, colBgOp, 0);
      if (colourImgRef.current && colBgOp > 0.01) {
        const k = THREE.MathUtils.clamp((p - 0.728) / 0.117, 0, 1);
        colourImgRef.current.style.transform = `scale(${(1.08 - k * 0.06).toFixed(4)})`;
      }
      setLayer(
        colourOverlayRef.current,
        bellCurve(p, 0.748, 0.772, 0.815, 0.838),
        (1 - colBgOp) * 14
      );

      // Beat 6 — Diagonal Macro Cuff & Cufflink (`00:08`)
      const macBgOp = bellCurve(p, 0.828, 0.85, 0.922, 0.945);
      setLayer(macroPhotoRef.current, macBgOp, 0);
      if (macroImgRef.current && macBgOp > 0.01) {
        const k = THREE.MathUtils.clamp((p - 0.828) / 0.117, 0, 1);
        macroImgRef.current.style.transform = `scale(${(1.06 - k * 0.04).toFixed(4)}) translate3d(${(
          (k - 0.5) * -12
        ).toFixed(1)}px, ${((k - 0.5) * 6).toFixed(1)}px, 0)`;
      }
      setLayer(
        macroOverlayRef.current,
        bellCurve(p, 0.844, 0.866, 0.912, 0.935),
        (1 - macBgOp) * 12
      );

      // Beat 7 — Razor-sharp Gold Horizontal Curtain Wipe Finale (`00:09`)
      if (finaleCurtainRef.current) {
        const curtain = smoothstep(0.915, 0.972, p);
        finaleCurtainRef.current.style.transform = `translate3d(0, ${((1 - curtain) * 100).toFixed(2)}%, 0)`;
        finaleCurtainRef.current.style.visibility = curtain > 0.005 ? 'visible' : 'hidden';
        finaleCurtainRef.current.style.pointerEvents = curtain > 0.55 ? 'auto' : 'none';
      }

      // Vertical scroll progress rail thumb (144px rail minus 24px thumb = 120px travel)
      if (railThumbRef.current) {
        railThumbRef.current.style.transform = `translateY(${(p * 120).toFixed(1)}px)`;
      }

      // Active dot highlight
      const activeIdx = beats.findIndex((b) => p >= b.range[0] && p < b.range[1]);
      const resolvedIdx = activeIdx >= 0 ? activeIdx : beats.length - 1;
      dotRefs.current.forEach((btn, idx) => {
        if (!btn) return;
        const active = idx === resolvedIdx;
        btn.style.opacity = active ? '1' : '0.32';
        btn.style.transform = active ? 'scale(1.45)' : 'scale(1)';
      });
    }

    function evaluateTimeline(p: number, timeSec: number) {
      const isMobile = window.innerWidth < 768;
      const breathY = prefersReduced ? 0 : Math.sin(timeSec * 1.1) * 0.032;
      const breathRotY = prefersReduced ? 0 : Math.sin(timeSec * 0.65) * 0.04;
      const mobileScale = isMobile ? 0.72 : 1.0;

      // Exact visibility envelopes — ZERO bleed across beats!
      const openingSuitOp = 1 - smoothstep(0.088, 0.118, p);
      const shirtExpOp = bellCurve(p, 0.095, 0.125, 0.185, 0.228);
      const shirtAsmOp = bellCurve(p, 0.182, 0.222, 0.285, 0.312);
      const vestOp = bellCurve(p, 0.292, 0.325, 0.442, 0.468);
      const mainJacketOp = bellCurve(p, 0.448, 0.48, 0.618, 0.638);
      const fanAmount = bellCurve(p, 0.462, 0.502, 0.548, 0.605);

      // Subtle 3D perspective camera motion per beat
      const mobileZBoost = isMobile ? 1.4 : 0;
      if (p < 0.105) {
        const k = smoothstep(0.0, 0.105, p);
        _camPosTarget.set(0, 0.04, THREE.MathUtils.lerp(6.4, 5.75, k) + mobileZBoost);
        _camLookTarget.set(0, 0, 0);
      } else if (p < 0.295) {
        const k = smoothstep(0.105, 0.295, p);
        _camPosTarget.set(
          THREE.MathUtils.lerp(0, isRtl ? 0.25 : -0.25, k),
          0.02,
          THREE.MathUtils.lerp(6.15, 5.5, k) + mobileZBoost
        );
        _camLookTarget.set(0, 0, 0);
      } else if (p < 0.455) {
        const k = smoothstep(0.295, 0.455, p);
        _camPosTarget.set(
          THREE.MathUtils.lerp(isRtl ? -0.18 : 0.18, 0, k),
          0.02,
          THREE.MathUtils.lerp(5.85, 5.35, k) + mobileZBoost
        );
        _camLookTarget.set(0, 0, 0);
      } else {
        const k = smoothstep(0.455, 0.635, p);
        _camPosTarget.set(0, 0.02, THREE.MathUtils.lerp(6.45, 5.5, k) + mobileZBoost);
        _camLookTarget.set(0, 0, 0);
      }

      // 1. Exploded Egyptian Cotton Dress Shirt (`00:01`)
      shirtExpMesh.visible = shirtExpOp > 0.008 && !!shirtExpMat.map;
      if (shirtExpMesh.visible) {
        const k = smoothstep(0.105, 0.225, p);
        const s = THREE.MathUtils.lerp(0.84, 0.9, k) * mobileScale;
        shirtExpMesh.scale.setScalar(s);
        shirtExpMesh.position.set(0, -0.06 + breathY, THREE.MathUtils.lerp(-0.2, 0.04, k));
        shirtExpMesh.rotation.set(0, breathRotY * 0.6, 0);
        shirtExpMat.opacity = shirtExpOp;
      }

      // 2. Assembled Egyptian Cotton Dress Shirt (`00:02`)
      shirtAsmMesh.visible = shirtAsmOp > 0.008 && !!shirtAsmMat.map;
      if (shirtAsmMesh.visible) {
        const k = smoothstep(0.19, 0.285, p);
        const s = THREE.MathUtils.lerp(0.84, 0.88, k) * mobileScale;
        const shiftX = (isRtl ? -0.46 : 0.46) * smoothstep(0.2, 0.25, p);
        shirtAsmMesh.scale.setScalar(s);
        shirtAsmMesh.position.set(shiftX, -0.1 + breathY, 0.06);
        shirtAsmMesh.rotation.set(0, (isRtl ? 0.08 : -0.08) + breathRotY * 0.5, 0);
        shirtAsmMat.opacity = shirtAsmOp;
      }

      // 3. Tailored Waistcoat Over Shirt (`00:03`)
      vestMesh.visible = vestOp > 0.008 && !!vestMat.map;
      if (vestMesh.visible) {
        const k = smoothstep(0.3, 0.43, p);
        const s = THREE.MathUtils.lerp(0.84, 0.9, k) * mobileScale;
        // Our waistcoat image naturally has dark empty space on the right side!
        const shiftX = isRtl ? 0.36 : 0.08;
        vestMesh.scale.setScalar(s);
        if (isRtl) {
          vestMesh.scale.x = -s;
        }
        vestMesh.position.set(shiftX, -0.12 + breathY, 0.05);
        vestMesh.rotation.set(0, breathRotY * 0.55, 0);
        vestMat.opacity = vestOp;
      }

      // 4. Bespoke Full-Canvas Suit Jacket (Beat 0 Opening `00:00` + Beat 3 `00:04`–`00:05`)
      const activeJacketOp = Math.max(openingSuitOp, mainJacketOp);
      jacketMesh.visible = activeJacketOp > 0.008 && !!jacketMat.map;
      if (jacketMesh.visible) {
        const isOpening = p < 0.12;
        const baseScale = isOpening
          ? THREE.MathUtils.lerp(0.92, 0.97, smoothstep(0, 0.1, p))
          : THREE.MathUtils.lerp(0.84, 0.9, smoothstep(0.47, 0.6, p));
        jacketMesh.scale.setScalar(baseScale * mobileScale);
        jacketMesh.position.set(0, (isOpening ? -0.12 : -0.1) + breathY, isOpening ? -0.15 : 0.12);
        jacketMesh.rotation.set(0, isOpening ? 0 : breathRotY * 0.5, 0);

        // Moody subdued dark brightness during Beat 0 so white headline pops crisply!
        const tint = isOpening ? 0.62 : 1.0;
        jacketMat.color.setRGB(tint, tint * 0.96, tint * 0.91);
        jacketMat.opacity = activeJacketOp;
      }

      // 5. Real 3D Perspective Mirrored Ghost Suit Layers fanning horizontally (`00:04`!)
      fanGroup.visible = mainJacketOp > 0.008 && fanAmount > 0.01 && !!fanInnerMat.map;
      if (fanGroup.visible) {
        fanInnerMat.color.set('#c4a97d');
        fanOuterMat.color.set('#786346');
        fanInnerMat.opacity = 0.4 * fanAmount * mainJacketOp;
        fanOuterMat.opacity = 0.22 * fanAmount * mainJacketOp;
        fanGroup.position.set(0, -0.1 + breathY * 0.5, -0.35);

        fanMeshes.forEach(({ mesh, side, rank }) => {
          const xDist = side * (rank * 1.12 + 0.34) * fanAmount;
          const zBack = -0.32 * rank;
          mesh.position.set(xDist, -0.02 * rank, zBack);
          mesh.rotation.set(0, -side * (0.24 + rank * 0.09) * fanAmount, 0);
          const ws = (0.78 - (rank - 1) * 0.1) * mobileScale;
          mesh.scale.setScalar(ws);
        });
      }

      // Studio light glow intensities tuned per beat
      if (p < 0.105) {
        floorPoolMat.opacity = 0.68;
        backHaloMat.opacity = 0.9;
        beamMat.opacity = 0.64;
      } else if (p < 0.295) {
        floorPoolMat.opacity = 0.56;
        backHaloMat.opacity = 0.62;
        beamMat.opacity = 0.4;
      } else if (p < 0.455) {
        floorPoolMat.opacity = 0.52;
        backHaloMat.opacity = 0.68;
        beamMat.opacity = 0.42;
      } else {
        floorPoolMat.opacity = 0.6;
        backHaloMat.opacity = 0.84;
        beamMat.opacity = 0.5;
      }

      motes.rotation.y = timeSec * 0.028;
    }

    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let swRenderInFlight = false;
    const isVisibleRef = { visible: true };

    const io = new IntersectionObserver(
      (entries) => {
        isVisibleRef.visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 }
    );
    io.observe(container);

    function afterSoftwareDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const hasFence = typeof gl.fenceSync === 'function';
      if (!hasFence) {
        timerId = window.setTimeout(cb, 120);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (!alive) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 16);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 100);
        }
      };
      timerId = window.setTimeout(poll, 16);
    }

    function scheduleNextFrame() {
      if (!alive) return;
      if (isSoftwareGl) {
        timerId = window.setTimeout(tick, 120);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    }

    function tick() {
      if (!alive) return;
      if (isSoftwareGl && swRenderInFlight) return;
      if (!isVisibleRef.visible) {
        scheduleNextFrame();
        return;
      }

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.06);
      lastTime = now;
      elapsed += dt;

      if (isSoftwareGl) {
        scrollStateRef.current.currentProgress = scrollStateRef.current.targetProgress;
      } else {
        scrollStateRef.current.currentProgress = THREE.MathUtils.damp(
          scrollStateRef.current.currentProgress,
          scrollStateRef.current.targetProgress,
          7.0,
          dt
        );
      }

      const p = scrollStateRef.current.currentProgress;
      updateOverlays(p);

      if (isSoftwareGl && !assetsDirty && Math.abs(p - lastRenderedP) < 0.0015) {
        scheduleNextFrame();
        return;
      }
      assetsDirty = false;
      lastRenderedP = p;

      evaluateTimeline(p, elapsed);

      if (isSoftwareGl) {
        camera.position.copy(_camPosTarget);
      } else {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camPosTarget.x, 6.0, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camPosTarget.y, 6.0, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camPosTarget.z, 6.0, dt);
      }
      camera.lookAt(_camLookTarget);

      if (p < 0.65 || !isSoftwareGl) {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        swRenderInFlight = true;
        afterSoftwareDraw(() => {
          swRenderInFlight = false;
          scheduleNextFrame();
        });
      } else {
        scheduleNextFrame();
      }
    }

    const onResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      lastRenderedP = -1;
    };

    window.addEventListener('resize', onResize);
    onResize();
    evaluateTimeline(scrollStateRef.current.currentProgress, 0);
    updateOverlays(scrollStateRef.current.currentProgress);
    tick();

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      io.disconnect();
      window.removeEventListener('resize', onResize);
      allDisposables.forEach((d) => {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      });
      renderer.dispose();
    };
  }, [isRtl, beats]);

  const handleJump = (beat: FilmBeat) => {
    const el = sectionRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const sectionTop = window.scrollY + rect.top;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: sectionTop + scrollable * beat.jumpTarget,
      behavior: 'smooth',
    });
  };

  return (
    <section
      ref={sectionRef}
      aria-label={copy.ariaLabel}
      className="relative w-full h-[760vh] md:h-[860vh] bg-[#050404]"
    >
      {/* Pinned Full-Viewport Cinema Stage */}
      <div className="sticky top-0 h-[100svh] min-h-[560px] w-full overflow-hidden bg-[#050404]">
        {/* WebGL Depth-Staged 3D Bespoke Garment Stage (Beats 0, 1, 2, 3) */}
        {webglUnavailable ? (
          <div className="absolute inset-0">
            <ImageWithFallback
              src={SUVARI_MEDIA.jacketHero}
              alt={copy.opening.lines.join(' ')}
              loading="eager"
              className="w-full h-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050404] via-[#050404]/45 to-[#050404]/70" />
          </div>
        ) : (
          <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />
        )}

        {/* BEAT 4 Editorial Suit Model Layer — Adjusting Cuff/Button (`00:06`) */}
        <div
          ref={silhouettePhotoRef}
          className="pointer-events-none absolute inset-0 z-[5] bg-[#060505] overflow-hidden opacity-0 invisible"
        >
          <div ref={silhouetteImgRef} className="w-full h-full origin-center">
            <ImageWithFallback
              src={SUVARI_MEDIA.suitCuffModel}
              alt={copy.silhouette.lines.join(' ')}
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-l from-[#060505]/75 via-transparent to-[#060505]/42" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060505]/80 via-transparent to-[#060505]/45" />
        </div>

        {/* BEAT 5 Editorial Fashion Trio Walking (`00:07`) */}
        <div
          ref={colourPhotoRef}
          className="pointer-events-none absolute inset-0 z-[6] bg-[#060505] overflow-hidden opacity-0 invisible"
        >
          <div ref={colourImgRef} className="w-full h-full origin-center">
            <ImageWithFallback
              src={SUVARI_MEDIA.suitTrioWalk}
              alt={copy.colour.lines.join(' ')}
              className="w-full h-full object-cover object-center"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-l from-[#060505]/78 via-[#060505]/18 to-[#060505]/36" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060505]/82 via-transparent to-[#060505]/40" />
        </div>

        {/* BEAT 6 Diagonal Macro Cuff & Cufflink (`00:08`) */}
        <div
          ref={macroPhotoRef}
          className="pointer-events-none absolute inset-0 z-[7] bg-[#050404] overflow-hidden opacity-0 invisible"
        >
          <div ref={macroImgRef} className="w-full h-full origin-center">
            <ImageWithFallback
              src={SUVARI_MEDIA.suitMacroCuff}
              alt={copy.macro.lines.join(' ')}
              className="w-full h-full object-cover object-center"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-[#050404]/78 via-[#050404]/22 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050404]/60 via-transparent to-[#050404]/45" />
        </div>

        {/* BEAT 0 — Centered Opening Headline ("The / Anatomy / of a Suit") */}
        <div
          ref={openingOverlayRef}
          data-has-transform="1"
          className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center pt-14 px-6 text-center bg-[radial-gradient(ellipse_at_center,rgba(5,4,4,0.52)_0%,rgba(5,4,4,0.18)_52%,transparent_76%)]"
        >
          <p className="text-[10px] md:text-[11px] tracking-[0.28em] uppercase text-[#DFBF7E] drop-shadow-[0_2px_14px_rgba(0,0,0,1)] mb-4">
            {copy.opening.kicker}
          </p>
          <h1
            className={`font-display text-[clamp(3.2rem,8.4vw,6.9rem)] text-[#F5F1E8] tracking-[-0.015em] drop-shadow-[0_14px_40px_rgba(0,0,0,0.95)] ${
              isRtl ? 'leading-[1.28]' : 'leading-[0.94]'
            }`}
          >
            <span className="block">{copy.opening.lines[0]}</span>
            <span className="block">{copy.opening.lines[1]}</span>
            <span className={`block text-[#F5F1E8]/95 mt-1 ${isRtl ? '' : 'italic'}`}>
              {copy.opening.lines[2]}
            </span>
          </h1>
        </div>

        {/* BEAT 1 — Dress Shirt (Left / Start Aligned) */}
        <div
          ref={shirtOverlayRef}
          data-has-transform="1"
          className="pointer-events-none absolute inset-0 z-10 flex items-center px-7 md:px-14 lg:px-20 opacity-0 invisible"
        >
          <div className="max-w-md text-start space-y-4">
            <h2
              className={`font-display text-[clamp(2.4rem,5vw,4.2rem)] text-[#F5F1E8] drop-shadow-[0_10px_30px_rgba(0,0,0,0.95)] ${
                isRtl ? 'leading-[1.25]' : 'leading-[0.98]'
              }`}
            >
              <span className="block">{copy.shirt.lines[0]}</span>
              <span className="block">{copy.shirt.lines[1]}</span>
              <span className={`block text-[#C9A45C] ${isRtl ? '' : 'italic'}`}>
                {copy.shirt.lines[2]}
              </span>
            </h2>
            <div className="w-12 h-px bg-[#C9A45C]/70" />
            <p className="text-[10px] md:text-[11px] tracking-[0.22em] uppercase text-[#C8C1B3]/85">
              {copy.shirt.caption}
            </p>
          </div>
        </div>

        {/* BEAT 2 — Waistcoat (Right / End Aligned) */}
        <div
          ref={waistcoatOverlayRef}
          data-has-transform="1"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-end px-7 md:px-14 lg:px-20 opacity-0 invisible"
        >
          <div className="max-w-sm text-end space-y-4">
            <p className="text-[10px] md:text-[11px] tracking-[0.24em] uppercase text-[#C9A45C]/90">
              {copy.waistcoat.kicker}
            </p>
            <h2
              className={`font-display text-[clamp(2.4rem,4.8vw,4.1rem)] text-[#F5F1E8] drop-shadow-[0_10px_30px_rgba(0,0,0,0.95)] ${
                isRtl ? 'leading-[1.25]' : 'leading-[0.98]'
              }`}
            >
              <span className="block">{copy.waistcoat.lines[0]}</span>
              <span className={`block ${isRtl ? '' : 'italic'}`}>{copy.waistcoat.lines[1]}</span>
            </h2>
            <p className="text-xs md:text-sm text-[#C8C1B3]/90 leading-relaxed drop-shadow-[0_6px_18px_rgba(0,0,0,0.9)]">
              {copy.waistcoat.body}
            </p>
            <div className="ms-auto w-12 h-px bg-[#C9A45C]/70" />
            <p className="text-[10px] tracking-[0.22em] uppercase text-[#C9A45C]/80">
              {copy.waistcoat.caption}
            </p>
          </div>
        </div>

        {/* BEAT 3 — Full-Canvas Suit Jacket (Left Copy + Right Copy flanking the fanned suit!) */}
        <div
          ref={jacketLeftOverlayRef}
          data-has-transform="1"
          className="pointer-events-none absolute inset-0 z-10 flex items-center px-7 md:px-14 lg:px-20 opacity-0 invisible"
        >
          <div className="max-w-xs text-start space-y-4">
            <h2
              className={`font-display text-[clamp(2.1rem,4.4vw,3.8rem)] text-[#F5F1E8] drop-shadow-[0_10px_30px_rgba(0,0,0,0.95)] ${
                isRtl ? 'leading-[1.24]' : 'leading-[0.98]'
              }`}
            >
              <span className="block">{copy.jacket.lines[0]}</span>
              <span className="block">{copy.jacket.lines[1]}</span>
              <span className={`block text-[#C9A45C] ${isRtl ? '' : 'italic'}`}>
                {copy.jacket.lines[2]}
              </span>
            </h2>
            <div className="w-10 h-px bg-[#C9A45C]/70" />
            <p className="text-[10px] tracking-[0.22em] uppercase text-[#C8C1B3]/82">
              {copy.jacket.caption}
            </p>
          </div>
        </div>

        <div
          ref={jacketRightOverlayRef}
          data-has-transform="1"
          className="pointer-events-none absolute inset-0 z-10 hidden md:flex items-center justify-end px-7 md:px-14 lg:px-20 opacity-0 invisible"
        >
          <div className="max-w-xs text-end space-y-3">
            <h2
              className={`font-display text-[clamp(2.1rem,4.2vw,3.6rem)] text-[#F5F1E8] drop-shadow-[0_10px_30px_rgba(0,0,0,0.95)] ${
                isRtl ? 'leading-[1.24]' : 'leading-[0.98]'
              }`}
            >
              <span className="block">{copy.jacket.rightLines[0]}</span>
              <span className={`block text-[#F5F1E8]/90 ${isRtl ? '' : 'italic'}`}>
                {copy.jacket.rightLines[1]}
              </span>
            </h2>
          </div>
        </div>

        {/* BEAT 4 Overlay — Editorial Suit Model ("The Complete Silhouette") */}
        <div
          ref={silhouetteOverlayRef}
          data-has-transform="1"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-end px-7 md:px-14 lg:px-20 opacity-0 invisible"
        >
          <div className="max-w-sm text-end space-y-3">
            <p className="text-[10px] tracking-[0.28em] uppercase text-[#C9A45C]/90">
              {copy.silhouette.kicker}
            </p>
            <h2
              className={`font-display text-[clamp(2.5rem,5.2vw,4.3rem)] text-[#F5F1E8] drop-shadow-[0_12px_36px_rgba(0,0,0,0.92)] ${
                isRtl ? 'leading-[1.25]' : 'leading-[0.96]'
              }`}
            >
              <span className="block">{copy.silhouette.lines[0]}</span>
              <span className={`block ${isRtl ? '' : 'italic'}`}>{copy.silhouette.lines[1]}</span>
            </h2>
          </div>
        </div>

        {/* BEAT 5 Overlay — Three Gentlemen Walking ("A Language of Colour") */}
        <div
          ref={colourOverlayRef}
          data-has-transform="1"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-end px-7 md:px-14 lg:px-20 opacity-0 invisible"
        >
          <div className="max-w-sm text-end space-y-3">
            <h2
              className={`font-display text-[clamp(2.6rem,5.4vw,4.6rem)] text-[#F5F1E8] drop-shadow-[0_12px_36px_rgba(0,0,0,0.95)] ${
                isRtl ? 'leading-[1.25]' : 'leading-[0.95]'
              }`}
            >
              <span className="block">{copy.colour.lines[0]}</span>
              <span className={`block text-[#DFBF7E] ${isRtl ? '' : 'italic'}`}>
                {copy.colour.lines[1]}
              </span>
            </h2>
          </div>
        </div>

        {/* BEAT 6 Overlay — Diagonal Macro Cuff & Cufflink ("The Last Quarter-Inch") */}
        <div
          ref={macroOverlayRef}
          data-has-transform="1"
          className="pointer-events-none absolute inset-0 z-10 flex items-start pt-24 md:pt-28 px-7 md:px-14 lg:px-20 opacity-0 invisible"
        >
          <div className="max-w-xs text-start space-y-4">
            <p className="text-[10px] tracking-[0.26em] uppercase text-[#C9A45C]/90">
              {copy.macro.kicker}
            </p>
            <h2
              className={`font-display text-[clamp(2.2rem,4.6vw,3.9rem)] text-[#F5F1E8] drop-shadow-[0_10px_30px_rgba(0,0,0,0.95)] ${
                isRtl ? 'leading-[1.24]' : 'leading-[0.96]'
              }`}
            >
              <span className="block">{copy.macro.lines[0]}</span>
              <span className="block">{copy.macro.lines[1]}</span>
              <span className={`block text-[#C9A45C] ${isRtl ? '' : 'italic'}`}>
                {copy.macro.lines[2]}
              </span>
            </h2>
            <p className="text-xs md:text-sm text-[#C8C1B3]/90 leading-relaxed">
              {copy.macro.body}
            </p>
            <p className="text-[10px] tracking-[0.22em] uppercase text-[#C9A45C]/80">
              {copy.macro.caption}
            </p>
          </div>
        </div>

        {/* BEAT 7 — Razor-Sharp Gold Horizontal Curtain Wipe Finale (`00:09`) */}
        <div
          ref={finaleCurtainRef}
          style={{ transform: 'translate3d(0, 100%, 0)', visibility: 'hidden' }}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#060505] border-t border-[#C9A45C] px-6 text-center pointer-events-none"
        >
          <p className="text-[10px] md:text-[11px] tracking-[0.3em] uppercase text-[#C9A45C] mb-6">
            {copy.finale.kicker}
          </p>
          <h2
            className={`font-display text-[clamp(3rem,7.2vw,6.2rem)] text-[#F5F1E8] mb-7 ${
              isRtl ? 'leading-[1.25]' : 'leading-[0.95]'
            }`}
          >
            <span className="block">{copy.finale.lines[0]}</span>
            <span className={`block text-[#DFBF7E] ${isRtl ? '' : 'italic'}`}>
              {copy.finale.lines[1]}
            </span>
          </h2>
          {/* Minimal architectural house diamond emblem */}
          <div className="w-8 h-8 border border-[#C9A45C]/75 rotate-45 flex items-center justify-center mb-7">
            <span className="-rotate-45 font-display text-xs text-[#C9A45C]">S</span>
          </div>
          <p className="text-xs md:text-sm text-[#C8C1B3]/85 max-w-md leading-relaxed mb-9">
            {copy.finale.body}
          </p>
          <div className="flex flex-col items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'fitting' })}
              className="px-9 py-3.5 border border-[#C9A45C] text-[#F5F1E8] text-[11px] tracking-[0.26em] uppercase hover:bg-[#C9A45C] hover:text-[#060505] transition-colors cursor-pointer whitespace-nowrap"
            >
              {finalePrimaryLabel}
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'collections' })}
              className="text-[11px] tracking-[0.22em] uppercase text-[#C8C1B3]/80 hover:text-[#C9A45C] border-b border-transparent hover:border-[#C9A45C] pb-0.5 transition-colors cursor-pointer"
            >
              {finaleSecondaryLabel}
            </button>
          </div>
        </div>

        {/* Edge Vertical Scroll Progress Rail + Beat Jump Dots */}
        <div
          aria-label="Scene navigation"
          className={`absolute top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-4 ${
            isRtl ? 'left-4 md:left-6' : 'right-4 md:right-6'
          }`}
        >
          <div className="relative w-px h-36 bg-[#F5F1E8]/15">
            <div
              ref={railThumbRef}
              className="absolute top-0 left-0 w-px h-6 bg-[#C9A45C]"
            />
          </div>
          <div className="flex flex-col gap-2.5">
            {beats.map((b, idx) => (
              <button
                key={b.id}
                ref={(el) => {
                  dotRefs.current[idx] = el;
                }}
                type="button"
                aria-label={copy.chapterLabels[b.id]}
                title={copy.chapterLabels[b.id]}
                onClick={() => handleJump(b)}
                className="w-1.5 h-1.5 bg-[#C9A45C] opacity-35 transition-opacity cursor-pointer"
              />
            ))}
          </div>
        </div>

        {/* Subtle Bottom Scroll Cue (Opening only) */}
        <div
          ref={scrollHintRef}
          className="pointer-events-none absolute bottom-7 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-2.5"
        >
          <span className="text-[9px] tracking-[0.34em] uppercase text-[#C9A45C]/80">
            {copy.scrollCue}
          </span>
          <div className="w-px h-8 bg-gradient-to-b from-[#C9A45C]/75 to-transparent" />
        </div>
      </div>
    </section>
  );
};
