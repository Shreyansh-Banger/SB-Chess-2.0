import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AppSettings, ChessVariant } from '../chess/types';
import {
  getKingSquare,
  getLegalMovesMap,
  isPromotionMove,
  parseBoardPieces,
} from '../chess/variantEngine';
import { BOARD_PALETTES } from './ChessBoard2D';
import { ChevronDown, ChevronUp, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

interface ChessBoard3DProps {
  fen: string;
  variant?: ChessVariant;
  orientation: 'w' | 'b';
  interactive?: boolean;
  allowedColors?: ('w' | 'b')[];
  lastMove?: { from: string; to: string } | null;
  inCheckColor?: 'w' | 'b' | null;
  settings: AppSettings;
  onMove: (move: { from?: string; to: string; promotion?: string }) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToWorld(sq: string): { x: number; z: number } {
  const f = FILES.indexOf(sq[0]);
  const r = RANKS.indexOf(sq[1]);
  // a1 -> (-3.5, +3.5), h8 -> (+3.5, -3.5)
  return { x: f - 3.5, z: r - 3.5 };
}

function createProceduralBoardTexture(hexColor: string, style: 'wood' | 'marble' | 'flat'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, 256, 256);

  if (style === 'wood') {
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 42; i++) {
      ctx.beginPath();
      const y = (i / 42) * 256;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + Math.sin(i) * 8, 170, y - Math.cos(i) * 8, 256, y);
      ctx.lineWidth = 1 + (i % 3) * 0.6;
      ctx.stroke();
    }
  } else if (style === 'marble') {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.random() * 256, 0);
      ctx.bezierCurveTo(Math.random() * 256, 85, Math.random() * 256, 170, Math.random() * 256, 256);
      ctx.lineWidth = 0.8 + Math.random() * 1.4;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPieceGroup(
  role: 'p' | 'n' | 'b' | 'r' | 'q' | 'k',
  primaryMat: THREE.Material,
  accentMat: THREE.Material,
  feltMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();

  // 1. Felt bottom pad (grounded at y = 0)
  const felt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.33, 0.025, 24), feltMat);
  felt.position.y = 0.0125;
  group.add(felt);

  // 2. Turned Staunton Pedestal Base (LatheGeometry)
  const baseRadius = role === 'k' || role === 'q' ? 0.35 : role === 'p' ? 0.27 : 0.32;
  const basePts = [
    new THREE.Vector2(0, 0.025),
    new THREE.Vector2(baseRadius, 0.025),
    new THREE.Vector2(baseRadius * 0.96, 0.1),
    new THREE.Vector2(baseRadius * 0.78, 0.16),
    new THREE.Vector2(baseRadius * 0.82, 0.2),
    new THREE.Vector2(baseRadius * 0.52, 0.28),
    new THREE.Vector2(0, 0.28),
  ];
  const baseMesh = new THREE.Mesh(new THREE.LatheGeometry(basePts, 28), primaryMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // 3. Decorative Collar Ring (distinct accent material for roughness contrast)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(baseRadius * 0.54, 0.032, 10, 24), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.27;
  collar.castShadow = true;
  group.add(collar);

  if (role === 'p') {
    const stemPts = [
      new THREE.Vector2(0.15, 0.26),
      new THREE.Vector2(0.1, 0.52),
      new THREE.Vector2(0.14, 0.57),
      new THREE.Vector2(0, 0.57),
    ];
    const stem = new THREE.Mesh(new THREE.LatheGeometry(stemPts, 24), primaryMat);
    stem.castShadow = true;
    group.add(stem);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 24, 20), primaryMat);
    head.position.y = 0.72;
    head.castShadow = true;
    group.add(head);
  } else if (role === 'r') {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.52, 24), primaryMat);
    tower.position.y = 0.53;
    tower.castShadow = true;
    group.add(tower);

    const crownRing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.14, 24), accentMat);
    crownRing.position.y = 0.83;
    crownRing.castShadow = true;
    group.add(crownRing);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.09), primaryMat);
      merlon.position.set(Math.cos(ang) * 0.18, 0.94, Math.sin(ang) * 0.18);
      merlon.rotation.y = -ang;
      merlon.castShadow = true;
      group.add(merlon);
    }
  } else if (role === 'n') {
    // Extruded beveled horse silhouette
    const shape = new THREE.Shape();
    shape.moveTo(-0.16, 0.25);
    shape.lineTo(-0.19, 0.52);
    shape.quadraticCurveTo(-0.18, 0.85, -0.02, 1.02);
    shape.lineTo(0.08, 1.08);
    shape.lineTo(0.11, 0.96);
    shape.lineTo(0.24, 0.82);
    shape.lineTo(0.21, 0.7);
    shape.lineTo(0.06, 0.68);
    shape.quadraticCurveTo(0.14, 0.48, 0.16, 0.25);
    shape.closePath();

    const horseGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.03,
      bevelSegments: 3,
    });
    horseGeo.center();
    const horse = new THREE.Mesh(horseGeo, primaryMat);
    horse.position.y = 0.66;
    horse.rotation.y = Math.PI / 2;
    horse.castShadow = true;
    group.add(horse);

    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.08), accentMat);
    mane.position.set(0, 0.72, -0.14);
    mane.rotation.x = 0.22;
    mane.castShadow = true;
    group.add(mane);
  } else if (role === 'b') {
    const stemPts = [
      new THREE.Vector2(0.18, 0.26),
      new THREE.Vector2(0.11, 0.64),
      new THREE.Vector2(0.18, 0.68),
      new THREE.Vector2(0, 0.68),
    ];
    const stem = new THREE.Mesh(new THREE.LatheGeometry(stemPts, 24), primaryMat);
    stem.castShadow = true;
    group.add(stem);

    const miter = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 20), primaryMat);
    miter.scale.set(0.95, 1.45, 0.95);
    miter.position.y = 0.88;
    miter.castShadow = true;
    group.add(miter);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), accentMat);
    finial.position.y = 1.15;
    finial.castShadow = true;
    group.add(finial);
  } else if (role === 'q') {
    const stemPts = [
      new THREE.Vector2(0.2, 0.26),
      new THREE.Vector2(0.12, 0.74),
      new THREE.Vector2(0.22, 0.84),
      new THREE.Vector2(0, 0.84),
    ];
    const stem = new THREE.Mesh(new THREE.LatheGeometry(stemPts, 28), primaryMat);
    stem.castShadow = true;
    group.add(stem);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.18, 24), accentMat);
    crown.position.y = 0.94;
    crown.castShadow = true;
    group.add(crown);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 16), primaryMat);
    dome.position.y = 1.05;
    dome.castShadow = true;
    group.add(dome);

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), accentMat);
      pearl.position.set(Math.cos(ang) * 0.21, 1.06, Math.sin(ang) * 0.21);
      group.add(pearl);
    }

    const topOrb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 12), accentMat);
    topOrb.position.y = 1.24;
    group.add(topOrb);
  } else if (role === 'k') {
    const stemPts = [
      new THREE.Vector2(0.21, 0.26),
      new THREE.Vector2(0.13, 0.84),
      new THREE.Vector2(0.23, 0.96),
      new THREE.Vector2(0, 0.96),
    ];
    const stem = new THREE.Mesh(new THREE.LatheGeometry(stemPts, 28), primaryMat);
    stem.castShadow = true;
    group.add(stem);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.16, 24), accentMat);
    crown.position.y = 1.03;
    crown.castShadow = true;
    group.add(crown);

    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.055), accentMat);
    crossV.position.y = 1.25;
    crossV.castShadow = true;
    group.add(crossV);

    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.055, 0.055), accentMat);
    crossH.position.y = 1.27;
    crossH.castShadow = true;
    group.add(crossH);
  }

  return group;
}

export const ChessBoard3D: React.FC<ChessBoard3DProps> = ({
  fen,
  variant = 'standard',
  orientation,
  interactive = true,
  allowedColors = ['w', 'b'],
  lastMove,
  inCheckColor,
  settings,
  onMove,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string; color: 'w' | 'b' } | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  // Refs bridging React props to long-lived Three.js scene
  const propsRef = useRef({ fen, variant, orientation, interactive, allowedColors, lastMove, inCheckColor, settings, onMove });
  propsRef.current = { fen, variant, orientation, interactive, allowedColors, lastMove, inCheckColor, settings, onMove };

  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedSquare;

  const sceneHandleRef = useRef<{
    setCameraPreset: (preset: 'white' | 'black' | 'iso' | 'top') => void;
    zoomStep: (factor: number) => void;
    syncBoard: () => void;
  } | null>(null);

  useEffect(() => {
    const mountEl = containerRef.current;
    if (!mountEl) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mountEl.clientWidth || 640, mountEl.clientHeight || 520);
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const scene = new THREE.Scene();
    const bgHex = settings.theme === 'light' ? 0xe9e6df : 0x0e1116;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.025);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      (mountEl.clientWidth || 640) / (mountEl.clientHeight || 520),
      0.1,
      100,
    );
    const initialZ = orientation === 'w' ? 8.8 : -8.8;
    camera.position.set(0, 7.6, initialZ);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 5.5;
    controls.maxDistance = 17;
    controls.maxPolarAngle = Math.PI / 2 - 0.12;
    controls.target.set(0, 0.25, 0);

    // 3-Point Warm/Cool Studio Rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x2b2118, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    keyLight.position.set(6, 11, 7);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.75);
    rimLight.position.set(-7, 6, -8);
    scene.add(rimLight);

    // Contact shadow plane beneath board
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d')!;
    const grad = sctx.createRadialGradient(64, 64, 10, 64, 64, 64);
    grad.addColorStop(0, 'rgba(0,0,0,0.55)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
    const contactTex = new THREE.CanvasTexture(shadowCanvas);
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 11.5),
      new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0.65 }),
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = -0.27;
    scene.add(contactPlane);

    // Board Frame & Trim
    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    const frameTex = createProceduralBoardTexture('#362317', 'wood');
    frameTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const frameMat = new THREE.MeshStandardMaterial({
      map: frameTex,
      roughness: 0.42,
      metalness: 0.08,
    });
    const frameMesh = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.34, 8.9), frameMat);
    frameMesh.position.y = -0.17;
    frameMesh.receiveShadow = true;
    boardGroup.add(frameMesh);

    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.25,
      metalness: 0.85,
    });
    const trimMesh = new THREE.Mesh(new THREE.BoxGeometry(8.12, 0.03, 8.12), trimMat);
    trimMesh.position.y = -0.015;
    boardGroup.add(trimMesh);

    // Board Squares (64 raycastable tiles)
    const palette =
      settings.boardTheme === 'custom'
        ? { light: settings.customLightSquare, dark: settings.customDarkSquare }
        : BOARD_PALETTES[settings.boardTheme];
    const texStyle = settings.boardTheme === 'marble' ? 'marble' : settings.boardTheme === 'wood' ? 'wood' : 'flat';
    const lightTex = createProceduralBoardTexture(palette.light, texStyle);
    const darkTex = createProceduralBoardTexture(palette.dark, texStyle);
    lightTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    darkTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const lightSqMat = new THREE.MeshStandardMaterial({ map: lightTex, roughness: 0.48, metalness: 0.04 });
    const darkSqMat = new THREE.MeshStandardMaterial({ map: darkTex, roughness: 0.52, metalness: 0.05 });

    const squareMeshes = new Map<string, THREE.Mesh>();
    const indicatorMeshes = new Map<string, THREE.Mesh>();
    const squareGeo = new THREE.BoxGeometry(1, 0.06, 1);
    const ringGeo = new THREE.RingGeometry(0.18, 0.27, 24);
    const clickableSquares: THREE.Object3D[] = [];

    for (const rank of RANKS) {
      for (const file of FILES) {
        const sq = `${file}${rank}`;
        const fIdx = FILES.indexOf(file);
        const rIdx = RANKS.indexOf(rank);
        const isLight = (fIdx + rIdx) % 2 === 0;
        const pos = squareToWorld(sq);

        const tileMat = (isLight ? lightSqMat : darkSqMat).clone();
        const tile = new THREE.Mesh(squareGeo, tileMat);
        tile.position.set(pos.x, -0.03, pos.z);
        tile.receiveShadow = true;
        tile.userData.square = sq;
        tile.layers.enable(1);
        boardGroup.add(tile);
        squareMeshes.set(sq, tile);
        clickableSquares.push(tile);

        const indMat = new THREE.MeshBasicMaterial({
          color: 0xd4af37,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
        });
        const ind = new THREE.Mesh(ringGeo, indMat);
        ind.rotation.x = -Math.PI / 2;
        ind.position.set(pos.x, 0.012, pos.z);
        ind.visible = false;
        boardGroup.add(ind);
        indicatorMeshes.set(sq, ind);
      }
    }

    // Piece Materials based on PieceStyleId
    const makePieceMaterials = () => {
      if (settings.pieceStyle === 'metallic') {
        return {
          whitePrimary: new THREE.MeshPhysicalMaterial({ color: 0xe8c766, roughness: 0.2, metalness: 0.9, anisotropy: 0.7 }),
          whiteAccent: new THREE.MeshStandardMaterial({ color: 0xfff3d1, roughness: 0.28, metalness: 0.85 }),
          blackPrimary: new THREE.MeshPhysicalMaterial({ color: 0x2c3442, roughness: 0.22, metalness: 0.92, anisotropy: 0.7 }),
          blackAccent: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.8 }),
        };
      }
      if (settings.pieceStyle === 'glass') {
        return {
          whitePrimary: new THREE.MeshPhysicalMaterial({
            color: 0xe0f2fe,
            roughness: 0.08,
            metalness: 0.05,
            transmission: isSoftwareGl ? 0 : 0.78,
            transparent: true,
            opacity: isSoftwareGl ? 0.65 : 1,
            ior: 1.52,
            clearcoat: 1,
          }),
          whiteAccent: new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.15, metalness: 0.2 }),
          blackPrimary: new THREE.MeshPhysicalMaterial({
            color: 0x1e3a5f,
            roughness: 0.1,
            metalness: 0.1,
            transmission: isSoftwareGl ? 0 : 0.72,
            transparent: true,
            opacity: isSoftwareGl ? 0.72 : 1,
            ior: 1.52,
            clearcoat: 1,
          }),
          blackAccent: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.35 }),
        };
      }
      return {
        whitePrimary: new THREE.MeshStandardMaterial({ color: 0xf1e8d3, roughness: 0.26, metalness: 0.04 }),
        whiteAccent: new THREE.MeshStandardMaterial({ color: 0xc59b27, roughness: 0.35, metalness: 0.55 }),
        blackPrimary: new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.3, metalness: 0.08 }),
        blackAccent: new THREE.MeshStandardMaterial({ color: 0x8a7242, roughness: 0.38, metalness: 0.5 }),
      };
    };

    const mats = makePieceMaterials();
    const feltMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.9, metalness: 0 });
    const piecesLayer = new THREE.Group();
    scene.add(piecesLayer);

    interface ActivePiece3D {
      key: string;
      square: string;
      color: 'w' | 'b';
      role: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
      group: THREE.Group;
      targetX: number;
      targetZ: number;
    }

    let activePieces: ActivePiece3D[] = [];

    // Camera transition state
    let camTargetPos: THREE.Vector3 | null = null;
    controls.addEventListener('start', () => {
      camTargetPos = null; // User takes over immediately
    });

    const clock = new THREE.Clock();
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let animatingPieces = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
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
        const delta = Math.min(0.05, clock.getDelta() || 0.016);

        let keepAnimating = false;
        if (camTargetPos) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPos.x, 7, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPos.y, 7, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPos.z, 7, delta);
          if (camera.position.distanceTo(camTargetPos) < 0.05) {
            camera.position.copy(camTargetPos);
            camTargetPos = null;
          } else {
            keepAnimating = true;
          }
        }

        animatingPieces = false;
        for (const ap of activePieces) {
          const dx = Math.abs(ap.group.position.x - ap.targetX);
          const dz = Math.abs(ap.group.position.z - ap.targetZ);
          if (dx > 0.005 || dz > 0.005) {
            ap.group.position.x = THREE.MathUtils.damp(ap.group.position.x, ap.targetX, 14, delta);
            ap.group.position.z = THREE.MathUtils.damp(ap.group.position.z, ap.targetZ, 14, delta);
            const dist = Math.hypot(ap.group.position.x - ap.targetX, ap.group.position.z - ap.targetZ);
            ap.group.position.y = Math.min(0.45, dist * 0.38);
            animatingPieces = true;
            keepAnimating = true;
          } else {
            ap.group.position.set(ap.targetX, 0, ap.targetZ);
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || keepAnimating) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const syncBoard = () => {
      const { fen: curFen, variant: curVar, lastMove: curLast, inCheckColor: curCheck } = propsRef.current;
      const boardPieces = parseBoardPieces(curFen, curVar);

      // Update square highlights
      const legalMap = propsRef.current.interactive ? getLegalMovesMap(curFen, curVar) : new Map();
      const selSq = selectedRef.current;
      const legalDests = selSq ? new Set(legalMap.get(selSq) || []) : new Set<string>();
      const checkSq = curCheck ? getKingSquare(curFen, curCheck, curVar) : null;

      for (const [sq, mesh] of squareMeshes.entries()) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (sq === selSq) {
          mat.emissive.setHex(0x8a6d1a);
          mat.emissiveIntensity = 0.55;
        } else if (sq === checkSq) {
          mat.emissive.setHex(0xb91c1c);
          mat.emissiveIntensity = 0.65;
        } else if (curLast && (curLast.from === sq || curLast.to === sq)) {
          mat.emissive.setHex(0x7c6318);
          mat.emissiveIntensity = 0.32;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }

        const ind = indicatorMeshes.get(sq);
        if (ind) {
          ind.visible = legalDests.has(sq);
        }
      }

      // Reconcile pieces smoothly
      const nextPieces: ActivePiece3D[] = [];
      const usedOld = new Set<number>();

      for (const bp of boardPieces) {
        const wPos = squareToWorld(bp.square);
        // Match existing piece at same square first, or closest same-type moved piece
        let matchIdx = activePieces.findIndex(
          (old, idx) => !usedOld.has(idx) && old.color === bp.color && old.role === bp.role && old.square === bp.square,
        );
        if (matchIdx < 0 && curLast && curLast.to === bp.square) {
          matchIdx = activePieces.findIndex(
            (old, idx) => !usedOld.has(idx) && old.color === bp.color && old.square === curLast.from,
          );
        }
        if (matchIdx < 0) {
          matchIdx = activePieces.findIndex(
            (old, idx) => !usedOld.has(idx) && old.color === bp.color && old.role === bp.role,
          );
        }

        if (matchIdx >= 0) {
          usedOld.add(matchIdx);
          const existing = activePieces[matchIdx];
          existing.square = bp.square;
          existing.targetX = wPos.x;
          existing.targetZ = wPos.z;
          nextPieces.push(existing);
        } else {
          const pGroup = buildPieceGroup(
            bp.role,
            bp.color === 'w' ? mats.whitePrimary : mats.blackPrimary,
            bp.color === 'w' ? mats.whiteAccent : mats.blackAccent,
            feltMat,
          );
          if (bp.role === 'n') {
            pGroup.rotation.y = bp.color === 'w' ? 0 : Math.PI;
          }
          pGroup.position.set(wPos.x, 0, wPos.z);
          pGroup.userData.square = bp.square;
          pGroup.traverse((child) => {
            child.layers.enable(1);
          });
          piecesLayer.add(pGroup);
          nextPieces.push({
            key: `${bp.color}${bp.role}-${Math.random()}`,
            square: bp.square,
            color: bp.color,
            role: bp.role,
            group: pGroup,
            targetX: wPos.x,
            targetZ: wPos.z,
          });
        }
      }

      // Remove captured pieces
      activePieces.forEach((old, idx) => {
        if (!usedOld.has(idx)) {
          piecesLayer.remove(old.group);
        }
      });

      activePieces = nextPieces;
      for (const ap of activePieces) {
        ap.group.userData.square = ap.square;
        ap.group.traverse((c) => {
          c.userData.square = ap.square;
        });
      }
      requestRender();
    };

    // Raycasting click (ignoring drag rotations)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      const { fen: curFen, variant: curVar, interactive: canPlay, allowedColors: allowed, onMove: emitMove } = propsRef.current;
      if (!canPlay) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const targets = [...clickableSquares, ...activePieces.map((p) => p.group)];
      const hits = raycaster.intersectObjects(targets, true);
      if (hits.length === 0) return;

      let clickedSq: string | undefined;
      for (const hit of hits) {
        if (hit.object.userData?.square) {
          clickedSq = hit.object.userData.square as string;
          break;
        }
      }
      if (!clickedSq) return;

      const turn: 'w' | 'b' = curFen.split(' ')[1] === 'b' ? 'b' : 'w';
      const curSelected = selectedRef.current;
      const legalMap = getLegalMovesMap(curFen, curVar);
      const legalDests = curSelected ? legalMap.get(curSelected) || [] : [];

      if (curSelected && legalDests.includes(clickedSq)) {
        if (isPromotionMove(curFen, curSelected, clickedSq, curVar)) {
          setPendingPromotion({ from: curSelected, to: clickedSq, color: turn });
          return;
        }
        setSelectedSquare(null);
        selectedRef.current = null;
        emitMove({ from: curSelected, to: clickedSq });
        return;
      }

      const pieces = parseBoardPieces(curFen, curVar);
      const clickedPiece = pieces.find((p) => p.square === clickedSq);
      if (clickedPiece && clickedPiece.color === turn && allowed.includes(clickedPiece.color)) {
        const nextSel = curSelected === clickedSq ? null : clickedSq;
        setSelectedSquare(nextSel);
        selectedRef.current = nextSel;
        syncBoard();
      } else {
        setSelectedSquare(null);
        selectedRef.current = null;
        syncBoard();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    controls.addEventListener('change', requestRender);

    const handleResize = () => {
      if (!mountEl) return;
      const w = mountEl.clientWidth || 640;
      const h = mountEl.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    sceneHandleRef.current = {
      setCameraPreset: (preset) => {
        if (preset === 'white') camTargetPos = new THREE.Vector3(0, 7.6, 8.8);
        else if (preset === 'black') camTargetPos = new THREE.Vector3(0, 7.6, -8.8);
        else if (preset === 'iso') camTargetPos = new THREE.Vector3(7.2, 7.2, 7.2);
        else camTargetPos = new THREE.Vector3(0, 11.8, 0.25);
        requestRender();
      },
      zoomStep: (factor) => {
        const dir = camera.position.clone().sub(controls.target);
        const nextLen = THREE.MathUtils.clamp(dir.length() * factor, 5.5, 17);
        dir.setLength(nextLen);
        camTargetPos = controls.target.clone().add(dir);
        requestRender();
      },
      syncBoard,
    };

    syncBoard();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      controls.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material?.dispose();
        }
      });
      renderer.dispose();
    };
  }, [settings.boardTheme, settings.pieceStyle, settings.theme]);

  useEffect(() => {
    sceneHandleRef.current?.syncBoard();
  }, [fen, variant, lastMove, inCheckColor, selectedSquare, interactive]);

  useEffect(() => {
    sceneHandleRef.current?.setCameraPreset(orientation === 'w' ? 'white' : 'black');
  }, [orientation]);

  return (
    <div className="relative w-full aspect-square max-h-[620px] rounded-xl overflow-hidden border border-white/10 bg-[#0e1116] shadow-2xl">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0e1116] text-slate-200 p-6 text-center">
          <p className="text-sm font-medium">3D WebGL context paused by browser.</p>
        </div>
      )}

      {/* Promotion Modal */}
      {pendingPromotion && (
        <div className="absolute inset-0 z-30 bg-black/65 flex items-center justify-center">
          <div className="bg-[#15181e] border border-[#d4af37]/40 rounded-xl p-3 flex items-center gap-2 shadow-2xl">
            {(['q', 'r', 'b', 'n'] as const).map((promo) => (
              <button
                key={promo}
                type="button"
                onClick={() => {
                  onMove({ from: pendingPromotion.from, to: pendingPromotion.to, promotion: promo });
                  setPendingPromotion(null);
                  setSelectedSquare(null);
                }}
                className="px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-[#d4af37]/25 text-sm font-semibold text-white uppercase cursor-pointer"
              >
                {promo === 'q' ? 'Queen' : promo === 'r' ? 'Rook' : promo === 'b' ? 'Bishop' : 'Knight'}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion, solid rgba backing) */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 bottom-3 z-20 flex flex-col items-center transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-28px)]' : 'translate-y-0'
        }`}
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="px-3 py-1 rounded-t-lg bg-[#12151c]/95 border border-b-0 border-white/15 text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{dockCollapsed ? 'Camera Controls' : 'Hide Controls'}</span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 rounded-xl bg-[#12151c]/95 border border-white/15 shadow-xl">
          <button
            type="button"
            onClick={() => sceneHandleRef.current?.setCameraPreset('white')}
            className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap cursor-pointer"
          >
            White View
          </button>
          <button
            type="button"
            onClick={() => sceneHandleRef.current?.setCameraPreset('black')}
            className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap cursor-pointer"
          >
            Black View
          </button>
          <button
            type="button"
            onClick={() => sceneHandleRef.current?.setCameraPreset('iso')}
            className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap cursor-pointer"
          >
            Isometric
          </button>
          <button
            type="button"
            onClick={() => sceneHandleRef.current?.setCameraPreset('top')}
            className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap cursor-pointer"
          >
            Top-Down
          </button>
          <div className="w-px h-4 bg-white/15 mx-0.5" />
          <button
            type="button"
            onClick={() => sceneHandleRef.current?.zoomStep(0.84)}
            className="p-1.5 rounded-md text-slate-200 hover:bg-white/10 cursor-pointer"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => sceneHandleRef.current?.zoomStep(1.18)}
            className="p-1.5 rounded-md text-slate-200 hover:bg-white/10 cursor-pointer"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => sceneHandleRef.current?.setCameraPreset(orientation === 'w' ? 'white' : 'black')}
            className="p-1.5 rounded-md text-slate-200 hover:bg-white/10 cursor-pointer"
            aria-label="Reset camera"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
