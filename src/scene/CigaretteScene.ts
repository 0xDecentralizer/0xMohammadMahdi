import * as THREE from 'three';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  emberFragmentShader,
  emberVertexShader,
  particleFragmentShader,
  particleVertexShader,
  smokeFragmentShader,
  smokeVertexShader,
} from './shaders';

export interface CigaretteTargetState {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  burnProgress: number;
  emberIntensity: number;
  smokeAlpha: number;
}

const CIGARETTE_RADIUS = 0.172;
const FILTER_LENGTH = 1.12;
const FILTER_BOTTOM_Y = -2.02;
const FILTER_TOP_Y = FILTER_BOTTOM_Y + FILTER_LENGTH; // -0.90
const MAX_PAPER_LENGTH = 2.82;
const MIN_PAPER_FRACTION = 0.16;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class CigaretteScene {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer | null = null;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: ProceduralTextureSet | null = null;

  private readonly rigGroup = new THREE.Group();
  private readonly paperMesh: THREE.Mesh;
  private readonly tipGroup = new THREE.Group();
  private readonly emberLight: THREE.PointLight;
  private readonly emberHalo: THREE.Sprite;
  private readonly emberUniforms: {
    uTime: { value: number };
    uIntensity: { value: number };
    uHoldBoost: { value: number };
    uExtinguished: { value: number };
  };

  private readonly smokeAnchor = new THREE.Group();
  private readonly smokeUniformsList: Array<{
    uTime: { value: number };
    uSmokeAlpha: { value: number };
    uWindX: { value: number };
    uEmberWarmth: { value: number };
    uSeed: { value: number };
    uLightTheme: { value: number };
  }> = [];

  private readonly particleUniforms: {
    uTime: { value: number };
    uPixelRatio: { value: number };
    uHoldBoost: { value: number };
    uBurst: { value: number };
    uExtinguished: { value: number };
    uWindX: { value: number };
    uLightTheme: { value: number };
  };

  private readonly tipWorldPos = new THREE.Vector3();
  private readonly clock = new THREE.Clock();
  private readonly reducedMotion: boolean;

  private rafId: number | null = null;
  private isDisposed = false;
  private elapsedTime = 0;

  // Target vs smoothed state
  private target: CigaretteTargetState = {
    x: -1.65,
    y: -0.42,
    z: 0,
    rotX: 0.12,
    rotY: -0.25,
    rotZ: -0.36,
    scale: 0.96,
    burnProgress: 0.06,
    emberIntensity: 1.0,
    smokeAlpha: 0.85,
  };

  private current: CigaretteTargetState = { ...this.target };

  private targetPointerX = 0;
  private targetPointerY = 0;
  private pointerX = 0;
  private pointerY = 0;

  private targetHold = 0;
  private hold = 0;

  private targetExtinguished = 0;
  private extinguished = 0;
  private burst = 0;

  private targetLightTheme = 0;
  private lightTheme = 0;
  private ambientLightRef: THREE.AmbientLight | null = null;
  private particleMatRef: THREE.ShaderMaterial | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const startsLight = document.documentElement.getAttribute('data-theme') === 'light';
    this.targetLightTheme = startsLight ? 1 : 0;
    this.lightTheme = this.targetLightTheme;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      38,
      Math.max(window.innerWidth, 1) / Math.max(window.innerHeight, 1),
      0.1,
      50
    );
    this.camera.position.set(0, 0, 9.6);

    // Initialize shared shader uniforms before WebGL guard so fields are typed cleanly
    this.emberUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uHoldBoost: { value: 0 },
      uExtinguished: { value: 0 },
    };

    this.particleUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uHoldBoost: { value: 0 },
      uBurst: { value: 0 },
      uExtinguished: { value: 0 },
      uWindX: { value: 0 },
      uLightTheme: { value: this.lightTheme },
    };

    try {
      const renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer = renderer;
    } catch {
      document.documentElement.classList.add('no-webgl');
      this.paperMesh = new THREE.Mesh();
      this.emberLight = new THREE.PointLight();
      this.emberHalo = new THREE.Sprite();
      return;
    }

    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAnisotropy);

    // Studio lighting: understated cool key & rim framing a moody dark silhouette
    const ambient = new THREE.AmbientLight(0x2d2b30, this.lightTheme > 0.5 ? 1.15 : 0.72);
    this.ambientLightRef = ambient;
    this.scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xdce3ee, 1.35);
    keyLight.position.set(4.5, 5.2, 6.0);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x73869f, 1.05);
    rimLight.position.set(-5.0, 2.0, -3.5);
    this.scene.add(rimLight);

    const fillBottom = new THREE.DirectionalLight(0x4f3b31, 0.35);
    fillBottom.position.set(0, -4.0, 2.0);
    this.scene.add(fillBottom);

    // Build Cigarette Assembly
    const { paperMesh, emberLight, emberHalo } = this.buildCigaretteRig(this.textures);
    this.paperMesh = paperMesh;
    this.emberLight = emberLight;
    this.emberHalo = emberHalo;
    this.scene.add(this.rigGroup);

    // Build world-upright Smoke Plume & Ash/Spark Particles
    this.buildSmokePlume();
    this.buildParticles();
    this.scene.add(this.smokeAnchor);

    // Events
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.applyRigTransforms(0);
    this.renderFrame();
    this.startLoop();
  }

  private buildCigaretteRig(textures: ProceduralTextureSet): {
    paperMesh: THREE.Mesh;
    emberLight: THREE.PointLight;
    emberHalo: THREE.Sprite;
  } {
    // 1. Cork filter body
    const filterGeo = new THREE.CylinderGeometry(
      CIGARETTE_RADIUS * 1.008,
      CIGARETTE_RADIUS * 1.005,
      FILTER_LENGTH,
      40,
      1
    );
    const filterMat = new THREE.MeshStandardMaterial({
      map: textures.corkMap,
      bumpMap: textures.corkBump,
      bumpScale: 0.015,
      roughness: 0.86,
      metalness: 0.02,
    });
    const filterMesh = new THREE.Mesh(filterGeo, filterMat);
    filterMesh.position.y = FILTER_BOTTOM_Y + FILTER_LENGTH * 0.5;
    this.rigGroup.add(filterMesh);

    // Filter recessed mouth-end cotton face
    const endCapGeo = new THREE.CircleGeometry(CIGARETTE_RADIUS * 0.96, 32);
    const endCapMat = new THREE.MeshStandardMaterial({
      color: 0xd9cbb8,
      roughness: 0.95,
      metalness: 0,
    });
    const endCap = new THREE.Mesh(endCapGeo, endCapMat);
    endCap.rotation.x = Math.PI * 0.5;
    endCap.position.y = FILTER_BOTTOM_Y + 0.002;
    this.rigGroup.add(endCap);

    // 2. Subtle metallic tipping band between cork filter and white paper
    const bandGeo = new THREE.CylinderGeometry(
      CIGARETTE_RADIUS * 1.018,
      CIGARETTE_RADIUS * 1.018,
      0.045,
      40,
      1
    );
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0xc29e68,
      roughness: 0.42,
      metalness: 0.65,
    });
    const bandMesh = new THREE.Mesh(bandGeo, bandMat);
    bandMesh.position.y = FILTER_TOP_Y - 0.018;
    this.rigGroup.add(bandMesh);

    // 3. Paper tube anchored at bottom seam so scaling Y shrinks strictly from burning tip
    const paperGeo = new THREE.CylinderGeometry(
      CIGARETTE_RADIUS * 0.996,
      CIGARETTE_RADIUS,
      MAX_PAPER_LENGTH,
      40,
      12
    );
    paperGeo.translate(0, MAX_PAPER_LENGTH * 0.5, 0);
    const paperMat = new THREE.MeshStandardMaterial({
      map: textures.paperMap,
      bumpMap: textures.paperBump,
      bumpScale: 0.008,
      roughness: 0.92,
      metalness: 0.0,
    });
    const paperMesh = new THREE.Mesh(paperGeo, paperMat);
    paperMesh.position.y = FILTER_TOP_Y;
    this.rigGroup.add(paperMesh);

    // 4. Active Burning Tip Group
    // Scorched dark collar where paper turns to char
    const charGeo = new THREE.CylinderGeometry(
      CIGARETTE_RADIUS * 1.004,
      CIGARETTE_RADIUS * 1.012,
      0.06,
      40,
      4
    );
    const charMat = new THREE.MeshStandardMaterial({
      color: 0x1d1714,
      bumpMap: textures.ashBump,
      bumpScale: 0.025,
      roughness: 0.98,
      metalness: 0.0,
    });
    const charMesh = new THREE.Mesh(charGeo, charMat);
    charMesh.position.y = 0.005;
    this.tipGroup.add(charMesh);

    // Glowing ember shader material
    const emberMat = new THREE.ShaderMaterial({
      vertexShader: emberVertexShader,
      fragmentShader: emberFragmentShader,
      uniforms: this.emberUniforms,
    });

    // Lower burn-line ember ring wrapping right beneath the ash
    const ringGeo = new THREE.CylinderGeometry(
      CIGARETTE_RADIUS * 0.955,
      CIGARETTE_RADIUS * 0.995,
      0.095,
      36,
      6
    );
    this.displaceVertices(ringGeo, 0.009, 13.4);
    const emberRing = new THREE.Mesh(ringGeo, emberMat);
    emberRing.position.y = 0.062;
    this.tipGroup.add(emberRing);

    // Organic displaced ash cap sitting atop the burn line
    const ashGeo = new THREE.CylinderGeometry(
      CIGARETTE_RADIUS * 0.78,
      CIGARETTE_RADIUS * 0.96,
      0.16,
      36,
      10
    );
    this.displaceVertices(ashGeo, 0.018, 21.7);
    const ashMat = new THREE.MeshStandardMaterial({
      map: textures.ashMap,
      bumpMap: textures.ashBump,
      bumpScale: 0.045,
      roughness: 0.98,
      metalness: 0.0,
    });
    const ashCap = new THREE.Mesh(ashGeo, ashMat);
    ashCap.position.y = 0.16;
    this.tipGroup.add(ashCap);

    // Incandescent inner dome crowning the ash tip
    const domeGeo = new THREE.SphereGeometry(CIGARETTE_RADIUS * 0.80, 28, 16);
    this.displaceVertices(domeGeo, 0.012, 31.1);
    const emberDome = new THREE.Mesh(domeGeo, emberMat);
    emberDome.scale.set(1.0, 0.62, 1.0);
    emberDome.position.y = 0.22;
    this.tipGroup.add(emberDome);

    // Soft additive ember glow halo
    const haloMat = new THREE.SpriteMaterial({
      map: textures.haloMap,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    });
    const emberHalo = new THREE.Sprite(haloMat);
    emberHalo.position.set(0, 0.12, 0);
    emberHalo.scale.set(1.15, 1.15, 1);
    this.tipGroup.add(emberHalo);

    // Warm point light tethered right next to ember tip
    const emberLight = new THREE.PointLight(0xff6c2c, 3.0, 4.8, 2.0);
    emberLight.position.set(0.08, 0.16, 0.24);
    this.tipGroup.add(emberLight);

    this.rigGroup.add(this.tipGroup);

    return { paperMesh, emberLight, emberHalo };
  }

  private displaceVertices(geometry: THREE.BufferGeometry, amount: number, seed: number): void {
    const pos = geometry.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n =
        Math.sin(v.x * 29.0 + seed) *
        Math.cos(v.y * 23.0 + seed * 1.3) *
        Math.sin(v.z * 31.0 - seed * 0.7);
      const n2 = Math.sin((v.x + v.z) * 47.0 + seed * 2.1) * 0.4;
      const offset = (n + n2) * amount;
      const radialLen = Math.hypot(v.x, v.z);
      if (radialLen > 0.001) {
        v.x += (v.x / radialLen) * offset;
        v.z += (v.z / radialLen) * offset;
      }
      v.y += offset * 0.55;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  private buildSmokePlume(): void {
    const layerConfigs = [
      { rotY: 0, width: 1.75, height: 4.3, seed: 0.7 },
      { rotY: Math.PI / 3.2, width: 1.55, height: 3.9, seed: 2.9 },
      { rotY: -Math.PI / 3.2, width: 1.65, height: 4.1, seed: 5.1 },
    ];

    for (const cfg of layerConfigs) {
      const geo = new THREE.PlaneGeometry(cfg.width, cfg.height, 18, 42);
      geo.translate(0, cfg.height * 0.5 - 0.08, 0);

      const uniforms = {
        uTime: { value: 0 },
        uSmokeAlpha: { value: 0.78 },
        uWindX: { value: 0 },
        uEmberWarmth: { value: 1.0 },
        uSeed: { value: cfg.seed },
        uLightTheme: { value: this.lightTheme },
      };

      const mat = new THREE.ShaderMaterial({
        vertexShader: smokeVertexShader,
        fragmentShader: smokeFragmentShader,
        uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.y = cfg.rotY;
      this.smokeAnchor.add(mesh);
      this.smokeUniformsList.push(uniforms);
    }
  }

  private buildParticles(): void {
    const count = 88;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const speeds = new Float32Array(count);
    const phases = new Float32Array(count);
    const kinds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const isSpark = i % 3 === 0 ? 1 : 0;
      const angle = (i * 2.399963) % (Math.PI * 2);
      const radius = isSpark ? 0.04 + ((i * 17) % 100) / 700 : 0.08 + ((i * 31) % 100) / 280;

      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = isSpark ? 0.04 : 0.14;
      positions[i * 3 + 2] = Math.sin(angle) * radius;

      scales[i] = isSpark ? 0.14 + (i % 5) * 0.035 : 0.08 + (i % 7) * 0.025;
      speeds[i] = isSpark ? 0.24 + (i % 9) * 0.028 : 0.08 + (i % 11) * 0.015;
      phases[i] = ((i * 37) % 100) / 100;
      kinds[i] = isSpark;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: particleVertexShader,
      fragmentShader: particleFragmentShader,
      uniforms: this.particleUniforms,
      transparent: true,
      depthWrite: false,
      blending: this.lightTheme > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    this.particleMatRef = mat;

    const points = new THREE.Points(geo, mat);
    this.smokeAnchor.add(points);
  }

  public setTheme(isLight: boolean): void {
    this.targetLightTheme = isLight ? 1 : 0;
    if (this.particleMatRef) {
      this.particleMatRef.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
      this.particleMatRef.needsUpdate = true;
    }
  }

  public setTargetState(partial: Partial<CigaretteTargetState>): void {
    Object.assign(this.target, partial);
  }

  public setHoldProgress(value: number): void {
    this.targetHold = Math.max(0, Math.min(1, value));
  }

  public extinguish(): void {
    this.targetExtinguished = 1;
    this.targetHold = 0;
    this.burst = 1.0;
  }

  public reignite(): void {
    this.targetExtinguished = 0;
    this.targetHold = 0;
    this.burst = 0.0;
  }

  private handleResize = (): void => {
    if (!this.renderer || this.isDisposed) return;
    const width = Math.max(window.innerWidth, 1);
    const height = Math.max(window.innerHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.particleUniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (this.reducedMotion) return;
    const nx = (event.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    const ny = (event.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
    this.targetPointerX = Math.max(-1, Math.min(1, nx));
    this.targetPointerY = Math.max(-1, Math.min(1, ny));
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.stopLoop();
    } else if (!this.isDisposed) {
      this.clock.getDelta();
      this.startLoop();
    }
  };

  private startLoop(): void {
    if (this.rafId !== null || !this.renderer) return;
    const tick = () => {
      if (this.isDisposed || document.hidden) {
        this.rafId = null;
        return;
      }
      const delta = Math.min(this.clock.getDelta(), 0.05);
      this.update(delta);
      this.renderFrame();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private update(dt: number): void {
    const smooth = this.reducedMotion ? 0.25 : 1 - Math.exp(-dt * 4.8);
    const slowSmooth = this.reducedMotion ? 0.2 : 1 - Math.exp(-dt * 2.2);

    if (!this.reducedMotion) {
      this.elapsedTime += dt;
    }

    // Damped state interpolation
    this.current.x = lerp(this.current.x, this.target.x, smooth);
    this.current.y = lerp(this.current.y, this.target.y, smooth);
    this.current.z = lerp(this.current.z, this.target.z, smooth);
    this.current.rotX = lerp(this.current.rotX, this.target.rotX, smooth);
    this.current.rotY = lerp(this.current.rotY, this.target.rotY, smooth);
    this.current.rotZ = lerp(this.current.rotZ, this.target.rotZ, smooth);
    this.current.scale = lerp(this.current.scale, this.target.scale, smooth);
    this.current.burnProgress = lerp(this.current.burnProgress, this.target.burnProgress, smooth);
    this.current.emberIntensity = lerp(this.current.emberIntensity, this.target.emberIntensity, smooth);
    this.current.smokeAlpha = lerp(this.current.smokeAlpha, this.target.smokeAlpha, smooth);

    this.pointerX = lerp(this.pointerX, this.targetPointerX, slowSmooth);
    this.pointerY = lerp(this.pointerY, this.targetPointerY, slowSmooth);
    this.hold = lerp(this.hold, this.targetHold, 1 - Math.exp(-dt * 7.5));
    this.extinguished = lerp(this.extinguished, this.targetExtinguished, 1 - Math.exp(-dt * 2.0));
    this.burst = lerp(this.burst, 0, 1 - Math.exp(-dt * 1.4));
    this.lightTheme = lerp(this.lightTheme, this.targetLightTheme, this.reducedMotion ? 1 : 1 - Math.exp(-dt * 4.2));

    this.applyRigTransforms(this.elapsedTime);
  }

  private applyRigTransforms(time: number): void {
    const floatY = this.reducedMotion ? 0 : Math.sin(time * 0.65) * 0.055;
    const floatRot = this.reducedMotion ? 0 : Math.sin(time * 0.42) * 0.025;
    const holdTilt = this.hold * -0.26;
    const extinguishedTilt = this.extinguished * -0.62;
    const extinguishedDrop = this.extinguished * -0.22;

    this.rigGroup.position.set(
      this.current.x + this.pointerX * 0.14,
      this.current.y + floatY + this.pointerY * -0.07 + extinguishedDrop,
      this.current.z
    );
    this.rigGroup.rotation.set(
      this.current.rotX + this.pointerY * 0.10,
      this.current.rotY + this.pointerX * 0.22 + floatRot,
      this.current.rotZ + holdTilt + extinguishedTilt
    );
    this.rigGroup.scale.setScalar(this.current.scale);

    // Shorten paper tube strictly from the burning end
    const remainingFraction = lerp(1.0, MIN_PAPER_FRACTION, this.current.burnProgress);
    this.paperMesh.scale.y = remainingFraction;
    this.tipGroup.position.y = FILTER_TOP_Y + MAX_PAPER_LENGTH * remainingFraction;

    // Update world matrices so smoke always originates directly from the burning tip
    this.rigGroup.updateMatrixWorld(true);
    this.tipGroup.localToWorld(this.tipWorldPos.set(0, 0.22, 0));
    this.smokeAnchor.position.copy(this.tipWorldPos);

    // Ember glow & light reactivity
    const alive = Math.max(0, 1 - this.extinguished);
    const pulse = this.reducedMotion ? 0.92 : 0.84 + 0.16 * Math.sin(time * 1.45);
    const holdFlare = this.hold * 0.95;

    this.emberUniforms.uTime.value = time;
    this.emberUniforms.uIntensity.value = this.current.emberIntensity * alive;
    this.emberUniforms.uHoldBoost.value = this.hold * alive;
    this.emberUniforms.uExtinguished.value = this.extinguished;

    const haloScale = lerp(1.0, 0.42, this.lightTheme);
    const haloOpacity = Math.min(1.0, (0.64 * pulse + holdFlare * 0.34) * alive * haloScale);
    (this.emberHalo.material as THREE.SpriteMaterial).opacity = haloOpacity;
    const haloSize = 1.05 + pulse * 0.18 + this.hold * 0.45;
    this.emberHalo.scale.set(haloSize, haloSize, 1);

    this.emberLight.intensity = (2.6 * pulse + holdFlare * 2.8) * alive;
    if (this.ambientLightRef) {
      this.ambientLightRef.intensity = lerp(0.72, 1.18, this.lightTheme);
    }

    // Volumetric smoke uniforms (fades cleanly to zero when extinguished)
    const effectiveSmoke =
      this.current.smokeAlpha * (1 + this.hold * 0.28) * Math.max(0, 1 - this.extinguished * 1.2);
    const windX = this.pointerX * 0.72 + Math.sin(time * 0.28) * 0.12;
    for (const uniforms of this.smokeUniformsList) {
      uniforms.uTime.value = time;
      uniforms.uSmokeAlpha.value = Math.max(0, effectiveSmoke);
      uniforms.uWindX.value = windX;
      uniforms.uEmberWarmth.value = alive * (0.8 + this.hold * 0.6);
      uniforms.uLightTheme.value = this.lightTheme;
    }

    this.particleUniforms.uLightTheme.value = this.lightTheme;

    // Floating ash & spark particles
    this.particleUniforms.uTime.value = time;
    this.particleUniforms.uHoldBoost.value = this.hold;
    this.particleUniforms.uBurst.value = this.burst;
    this.particleUniforms.uExtinguished.value = this.extinguished;
    this.particleUniforms.uWindX.value = windX;
  }

  private renderFrame(): void {
    if (!this.renderer) return;
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.isDisposed = true;
    this.stopLoop();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.textures?.dispose();
    this.renderer?.dispose();
  }
}
