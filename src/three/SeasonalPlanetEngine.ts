/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { SpaceBackground } from './SpaceBackground';
import { PlanetDisc } from './PlanetDisc';
import { GoldenNeedle } from './GoldenNeedle';
import { GrassSystem } from './GrassSystem';
import { PlanetDecorations } from './PlanetDecorations';
import { CatsSystem } from './CatsSystem';
import { ParticleSystems } from './ParticleSystems';
import { DISC_RADIUS, _vec3A } from './mathUtils';

export interface EngineCallbacks {
  onCycleUpdate?: (cycleProgress: number) => void;
}

export class SeasonalPlanetEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envRT: THREE.WebGLRenderTarget;

  private spaceBg: SpaceBackground;
  private planetDisc: PlanetDisc;
  private goldenNeedle: GoldenNeedle;
  private grassSystem: GrassSystem;
  private decorations: PlanetDecorations;
  private cats: CatsSystem;
  private particles: ParticleSystems;

  private isSoftwareGl: boolean;
  private isMobile = false;
  private pixelRatio: number;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();

  // Seasonal cycle state
  private cycleProgress = 0.16; // Start just inside Spring sweep (matching PNG/video opening)
  private targetProgress: number | null = null;
  private autoPlay = true;
  private speedMultiplier = 1.0;
  private particlesActive = true;
  private burstBoost = 0;
  private lastUiSync = 0;
  private callbacks: EngineCallbacks;

  // Camera smooth reset state
  private resettingCamera = false;
  private defaultCamPos = new THREE.Vector3(0, 7.6, 10.6);
  private defaultTarget = new THREE.Vector3(0, 0.1, 0);

  constructor(container: HTMLElement, callbacks: EngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = this.detectSoftwareWebGL();
    this.pixelRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    // 1. WebGLRenderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#020205');

    const aspect = width / height;
    this.isMobile = width < 768 || aspect < 0.85;
    this.camera = new THREE.PerspectiveCamera(this.isMobile ? 44 : 40, aspect, 0.1, 250);
    this.computeFraming(aspect, this.isMobile);
    this.camera.position.copy(this.defaultCamPos);

    // 3. OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.defaultTarget);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 6.5;
    this.controls.maxDistance = this.isMobile ? 25.0 : 21.0;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minPolarAngle = 0.18;
    this.controls.addEventListener('start', () => {
      this.resettingCamera = false;
    });

    // 4. Studio Environment Map & 3-Point Lighting
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.52;
    pmrem.dispose();

    const hemiLight = new THREE.HemisphereLight(0x9fb8ff, 0x1a1e2e, 0.56);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4dc, 1.35);
    keyLight.position.set(7.5, 11.5, 6.5);
    keyLight.castShadow = !this.isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -6.5;
      keyLight.shadow.camera.right = 6.5;
      keyLight.shadow.camera.top = 6.5;
      keyLight.shadow.camera.bottom = -6.5;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 30;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x6b8cff, 0.75);
    rimLight.position.set(-8, 4.5, -8);
    this.scene.add(rimLight);

    // 5. Assemble Modular Subsystems
    this.spaceBg = new SpaceBackground();
    this.scene.add(this.spaceBg.group);

    this.planetDisc = new PlanetDisc(this.renderer.capabilities.getMaxAnisotropy());
    this.scene.add(this.planetDisc.group);

    this.goldenNeedle = new GoldenNeedle();
    this.scene.add(this.goldenNeedle.group);

    this.grassSystem = new GrassSystem(this.isSoftwareGl ? 10000 : 19500);
    this.scene.add(this.grassSystem.mesh);

    this.decorations = new PlanetDecorations();
    this.scene.add(this.decorations.group);

    this.cats = new CatsSystem();
    this.scene.add(this.cats.group);

    this.particles = new ParticleSystems();
    this.scene.add(this.particles.group);

    // 6. Post-Processing Bloom (restrained on mobile to avoid needle glare)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        this.isMobile ? 0.11 : 0.18,
        this.isMobile ? 0.25 : 0.30,
        this.isMobile ? 0.94 : 0.93
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.startLoop();
  }

  private computeFraming(aspect: number, isMobile: boolean) {
    if (isMobile) {
      const fovRad = THREE.MathUtils.degToRad(44);
      const tanHalfHoriz = Math.tan(fovRad / 2) * Math.max(0.42, aspect);
      const fitDist = THREE.MathUtils.clamp(5.75 / tanHalfHoriz, 13.8, 20.5);
      // Shift target down so the planet sits cleanly in the upper-middle area above the bottom dock
      this.defaultTarget.set(0, -1.05, 0);
      this.defaultCamPos.set(0, fitDist * 0.56, fitDist * 0.83);
    } else {
      this.defaultTarget.set(0, 0.1, 0);
      this.defaultCamPos.set(0, 7.6, 10.6);
    }
  }

  private detectSoftwareWebGL(): boolean {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2');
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

  public setAutoPlay(auto: boolean) {
    this.autoPlay = auto;
    if (auto) {
      this.targetProgress = null;
    }
  }

  public setSpeed(multiplier: number) {
    this.speedMultiplier = multiplier;
  }

  public setParticlesActive(active: boolean) {
    this.particlesActive = active;
  }

  /**
   * Smoothly sweep the golden needle to a specific cycleProgress [0..4)
   * or jump immediately during interactive wheel drag.
   */
  public scrubToProgress(nextProgress: number, immediate = false) {
    const normalizedTarget = ((nextProgress % 4) + 4) % 4;
    if (immediate) {
      const prev = this.cycleProgress;
      this.cycleProgress = normalizedTarget;
      this.targetProgress = null;
      const deltaStep = Math.abs(normalizedTarget - prev);
      if (deltaStep > 0.002) {
        this.burstBoost = Math.min(1.0, this.burstBoost + 0.35);
        this.particles.emitSweepBurst(this.cycleProgress, 1.8);
      }
    } else {
      // Find shortest or forward natural path
      this.targetProgress = normalizedTarget;
      this.burstBoost = 0.85;
    }
  }

  public jumpToSeason(seasonIndex: number) {
    // Target slightly past the season start (e.g. +0.65) so the season covers a sweeping expanse, or +0.98 for full sweep
    const desired = (seasonIndex % 4) + 0.92;
    this.targetProgress = desired;
    this.burstBoost = 1.0;
    this.particles.emitSweepBurst(this.cycleProgress, 2.5);
  }

  public resetCamera() {
    this.resettingCamera = true;
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    const nextMobile = width < 768 || aspect < 0.85;
    const modeChanged = nextMobile !== this.isMobile;
    this.isMobile = nextMobile;

    this.computeFraming(aspect, this.isMobile);
    this.camera.fov = this.isMobile ? 44 : 40;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.controls.maxDistance = this.isMobile ? 25.0 : 21.0;

    if (modeChanged || this.isMobile) {
      this.resettingCamera = true;
    }

    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
      this.bloomPass.strength = this.isMobile ? 0.11 : 0.18;
      this.bloomPass.radius = this.isMobile ? 0.25 : 0.30;
      this.bloomPass.threshold = this.isMobile ? 0.94 : 0.93;
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const delta = Math.min(this.clock.getDelta(), 0.1);
      const elapsed = this.clock.getElapsedTime();

      let sweepSpeed = 0;

      if (this.targetProgress !== null) {
        // Shortest modular distance in [0, 4)
        let diff = this.targetProgress - this.cycleProgress;
        if (diff > 2) diff -= 4;
        if (diff < -2) diff += 4;

        if (Math.abs(diff) < 0.004) {
          this.cycleProgress = this.targetProgress;
          this.targetProgress = null;
        } else {
          const step = diff * (1 - Math.exp(-5.2 * delta));
          this.cycleProgress = ((this.cycleProgress + step) % 4 + 4) % 4;
          sweepSpeed = Math.abs(step) / Math.max(0.001, delta);
        }
      } else if (this.autoPlay) {
        const rate = 0.145 * this.speedMultiplier;
        this.cycleProgress = (this.cycleProgress + rate * delta) % 4;
        sweepSpeed = rate;
      }

      this.burstBoost = THREE.MathUtils.damp(this.burstBoost, 0, 4.5, delta);

      // Smooth camera reset interpolation
      if (this.resettingCamera) {
        this.camera.position.lerp(this.defaultCamPos, 1 - Math.exp(-5 * delta));
        this.controls.target.lerp(this.defaultTarget, 1 - Math.exp(-5 * delta));
        if (this.camera.position.distanceTo(this.defaultCamPos) < 0.03) {
          this.resettingCamera = false;
        }
      }

      this.controls.update();

      // Update subsystems
      this.spaceBg.update(elapsed, this.pixelRatio);
      this.planetDisc.update(this.cycleProgress, elapsed);
      this.goldenNeedle.update(this.cycleProgress, elapsed, this.burstBoost, this.isMobile);

      const sweepFrac = ((this.cycleProgress % 1) + 1) % 1;
      const needleRad = sweepFrac * Math.PI * 2;
      _vec3A.set(Math.sin(needleRad) * (DISC_RADIUS - 0.35), 0.45, -Math.cos(needleRad) * (DISC_RADIUS - 0.35));

      this.grassSystem.update(this.cycleProgress, elapsed, _vec3A);
      this.decorations.update(this.cycleProgress, elapsed);
      this.cats.update(this.cycleProgress, delta, elapsed);
      this.particles.update(
        this.cycleProgress,
        delta,
        elapsed,
        sweepSpeed,
        this.particlesActive,
        this.pixelRatio
      );

      if (this.composer && !this.isSoftwareGl) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      // Throttled UI sync (~20fps for smooth wheel indicator)
      if (elapsed - this.lastUiSync > 0.045) {
        this.lastUiSync = elapsed;
        this.callbacks.onCycleUpdate?.(this.cycleProgress);
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);

    this.controls.dispose();
    this.spaceBg.dispose();
    this.planetDisc.dispose();
    this.goldenNeedle.dispose();
    this.grassSystem.dispose();
    this.decorations.dispose();
    this.cats.dispose();
    this.particles.dispose();
    this.envRT.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
