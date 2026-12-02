/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  DISC_RADIUS,
  HUB_RADIUS,
  createRng,
  evaluateSeasonAtAngle,
  getAngle01,
  getTerrainHeight,
} from './mathUtils';

export class ParticleSystems {
  public readonly group = new THREE.Group();

  // 1. Seasonal Ambient Motes (~1/3 reduced for airy, poetic clarity)
  private moteCount = 560;
  private moteGeo: THREE.BufferGeometry;
  private moteMat: THREE.ShaderMaterial;
  private motePositions: Float32Array;
  private moteVelocities: Float32Array;
  private moteColors: Float32Array;
  private moteSizes: Float32Array;
  private moteAlphas: Float32Array;
  private moteSeeds: Float32Array;

  // 2. Summer Fine Rain Streaks (LineSegments) + Soft Splash Ripples
  private rainCount = 280;
  private rainGeo: THREE.BufferGeometry;
  private rainMat: THREE.LineBasicMaterial;
  private rainLines: THREE.LineSegments;
  private rainVertices: Float32Array;
  private rainState: Float32Array; // [x, y, z, speed]

  private splashCount = 80;
  private splashGeo: THREE.BufferGeometry;
  private splashMat: THREE.ShaderMaterial;
  private splashPositions: Float32Array;
  private splashLife: Float32Array;
  private splashCursor = 0;

  // 3. Needle Sweep / Wheel-Spin Delicate Stardust Trail
  private sparkCount = 300;
  private sparkGeo: THREE.BufferGeometry;
  private sparkMat: THREE.ShaderMaterial;
  private sparkPositions: Float32Array;
  private sparkVelocities: Float32Array;
  private sparkLife: Float32Array;
  private sparkMaxLife: Float32Array;
  private sparkColors: Float32Array;
  private sparkSizes: Float32Array;
  private sparkCursor = 0;

  private softTex: THREE.CanvasTexture;
  private rng = createRng(202612);

  constructor() {
    this.softTex = this.createSoftParticleTexture();

    // --- A. Seasonal Ambient Motes ---
    this.motePositions = new Float32Array(this.moteCount * 3);
    this.moteVelocities = new Float32Array(this.moteCount * 3);
    this.moteColors = new Float32Array(this.moteCount * 3);
    this.moteSizes = new Float32Array(this.moteCount);
    this.moteAlphas = new Float32Array(this.moteCount);
    this.moteSeeds = new Float32Array(this.moteCount);

    for (let i = 0; i < this.moteCount; i++) {
      this.moteSeeds[i] = this.rng();
      this.respawnMote(i, true);
    }

    this.moteGeo = new THREE.BufferGeometry();
    this.moteGeo.setAttribute('position', new THREE.BufferAttribute(this.motePositions, 3));
    this.moteGeo.setAttribute('aColor', new THREE.BufferAttribute(this.moteColors, 3));
    this.moteGeo.setAttribute('aSize', new THREE.BufferAttribute(this.moteSizes, 1));
    this.moteGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.moteAlphas, 1));

    this.moteMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uMap: { value: this.softTex },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uVisibility: { value: 1.0 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (108.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uVisibility;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          float alpha = t.a * vAlpha * uVisibility;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(vColor, alpha);
        }
      `,
    });

    const motes = new THREE.Points(this.moteGeo, this.moteMat);
    motes.frustumCulled = false;
    this.group.add(motes);

    // --- B. Summer Fine Rain Streaks (LineSegments) ---
    this.rainVertices = new Float32Array(this.rainCount * 6);
    this.rainState = new Float32Array(this.rainCount * 4);
    for (let i = 0; i < this.rainCount; i++) {
      const r = Math.sqrt(this.rng()) * (DISC_RADIUS - 0.12);
      const th = this.rng() * Math.PI * 2;
      this.rainState[i * 4] = Math.sin(th) * r;
      this.rainState[i * 4 + 1] = 0.2 + this.rng() * 5.0;
      this.rainState[i * 4 + 2] = -Math.cos(th) * r;
      this.rainState[i * 4 + 3] = 5.2 + this.rng() * 2.5;
    }

    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainVertices, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);

    // Rain ground splashes
    this.splashPositions = new Float32Array(this.splashCount * 3);
    this.splashLife = new Float32Array(this.splashCount);
    this.splashGeo = new THREE.BufferGeometry();
    this.splashGeo.setAttribute('position', new THREE.BufferAttribute(this.splashPositions, 3));
    this.splashGeo.setAttribute('aLife', new THREE.BufferAttribute(this.splashLife, 1));
    this.splashMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uMap: { value: this.softTex },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uVisibility: { value: 1.0 },
      },
      vertexShader: `
        attribute float aLife;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vAlpha = clamp(aLife, 0.0, 1.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = (1.4 - 0.8 * vAlpha) * uPixelRatio * (75.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uVisibility;
        varying float vAlpha;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vec3(0.72, 0.90, 1.0), t.a * vAlpha * 0.36 * uVisibility);
        }
      `,
    });
    const splashes = new THREE.Points(this.splashGeo, this.splashMat);
    splashes.frustumCulled = false;
    this.group.add(splashes);

    // --- C. Needle Sweep / Wheel-Spin Delicate Stardust Trail ---
    this.sparkPositions = new Float32Array(this.sparkCount * 3);
    this.sparkVelocities = new Float32Array(this.sparkCount * 3);
    this.sparkLife = new Float32Array(this.sparkCount);
    this.sparkMaxLife = new Float32Array(this.sparkCount);
    this.sparkColors = new Float32Array(this.sparkCount * 3);
    this.sparkSizes = new Float32Array(this.sparkCount);

    for (let i = 0; i < this.sparkCount; i++) {
      this.sparkLife[i] = 0;
      this.sparkMaxLife[i] = 1;
    }

    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    this.sparkGeo.setAttribute('aColor', new THREE.BufferAttribute(this.sparkColors, 3));
    this.sparkGeo.setAttribute('aSize', new THREE.BufferAttribute(this.sparkSizes, 1));
    this.sparkGeo.setAttribute('aLife', new THREE.BufferAttribute(this.sparkLife, 1));

    this.sparkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uMap: { value: this.softTex },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uVisibility: { value: 1.0 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aLife;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = clamp(aLife, 0.0, 1.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (0.35 + 0.65 * sin(vAlpha * 3.14159)) * uPixelRatio * (118.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uVisibility;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          float alpha = t.a * vAlpha * vAlpha * 0.85 * uVisibility;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(vColor, alpha);
        }
      `,
    });

    const sparks = new THREE.Points(this.sparkGeo, this.sparkMat);
    sparks.frustumCulled = false;
    this.group.add(sparks);
  }

  /**
   * Exponential bokeh glow texture: crisp jewel-like luminous core surrounded by gossamer halo.
   */
  private createSoftParticleTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.14, 'rgba(255, 255, 255, 0.86)');
    grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.34)');
    grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.07)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private respawnMote(i: number, randomHeight = false) {
    const r = Math.sqrt(this.rng()) * (DISC_RADIUS + 0.45);
    const theta = this.rng() * Math.PI * 2;
    const x = Math.sin(theta) * r;
    const z = -Math.cos(theta) * r;
    const y = randomHeight ? 0.16 + this.rng() * 3.6 : 0.25 + this.rng() * 3.2;

    this.motePositions[i * 3] = x;
    this.motePositions[i * 3 + 1] = y;
    this.motePositions[i * 3 + 2] = z;

    this.moteVelocities[i * 3] = (this.rng() - 0.5) * 0.18;
    this.moteVelocities[i * 3 + 1] = (this.rng() - 0.5) * 0.12;
    this.moteVelocities[i * 3 + 2] = (this.rng() - 0.5) * 0.18;
  }

  public emitSweepBurst(cycleProgress: number, intensity = 1) {
    const sweepFrac = ((cycleProgress % 1) + 1) % 1;
    const rad = sweepFrac * Math.PI * 2;
    const dirX = Math.sin(rad);
    const dirZ = -Math.cos(rad);
    const curSeason = Math.floor(((cycleProgress % 4) + 4) % 4);

    // ~1/3 fewer burst particles for an airy, luminous stardust ribbon
    const spawnNum = Math.min(18, Math.max(2, Math.floor(intensity * 6.5)));
    for (let k = 0; k < spawnNum; k++) {
      const idx = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkCount;

      const r = HUB_RADIUS + 0.18 + this.rng() * (DISC_RADIUS - HUB_RADIUS - 0.08);
      const jitter = (this.rng() - 0.5) * 0.22;
      const tanX = -dirZ;
      const tanZ = dirX;

      this.sparkPositions[idx * 3] = dirX * r + tanX * jitter;
      this.sparkPositions[idx * 3 + 1] = 0.26 + this.rng() * 0.34;
      this.sparkPositions[idx * 3 + 2] = dirZ * r + tanZ * jitter;

      this.sparkVelocities[idx * 3] = -tanX * (0.22 + this.rng() * 0.36) + (this.rng() - 0.5) * 0.15;
      this.sparkVelocities[idx * 3 + 1] = 0.24 + this.rng() * 0.42;
      this.sparkVelocities[idx * 3 + 2] = -tanZ * (0.22 + this.rng() * 0.36) + (this.rng() - 0.5) * 0.15;

      this.sparkLife[idx] = 1.0;
      this.sparkMaxLife[idx] = 0.95 + this.rng() * 0.9;
      this.sparkSizes[idx] = 0.55 + this.rng() * 0.95;

      if (curSeason === 0) {
        const pink = this.rng() > 0.52;
        this.sparkColors[idx * 3] = pink ? 1.0 : 0.72;
        this.sparkColors[idx * 3 + 1] = pink ? 0.76 : 1.0;
        this.sparkColors[idx * 3 + 2] = pink ? 0.90 : 0.80;
      } else if (curSeason === 1) {
        this.sparkColors[idx * 3] = 0.66;
        this.sparkColors[idx * 3 + 1] = 0.92;
        this.sparkColors[idx * 3 + 2] = 1.0;
      } else if (curSeason === 2) {
        this.sparkColors[idx * 3] = 1.0;
        this.sparkColors[idx * 3 + 1] = 0.78 + this.rng() * 0.16;
        this.sparkColors[idx * 3 + 2] = 0.30;
      } else {
        this.sparkColors[idx * 3] = 0.82;
        this.sparkColors[idx * 3 + 1] = 0.91;
        this.sparkColors[idx * 3 + 2] = 1.0;
      }
    }
  }

  public update(
    cycleProgress: number,
    delta: number,
    elapsed: number,
    sweepSpeed: number,
    active: boolean,
    pixelRatio: number
  ) {
    this.moteMat.uniforms.uPixelRatio.value = pixelRatio;
    this.sparkMat.uniforms.uPixelRatio.value = pixelRatio;
    this.splashMat.uniforms.uPixelRatio.value = pixelRatio;

    const vis = active ? 1.0 : 0.0;
    this.moteMat.uniforms.uVisibility.value = vis;
    this.sparkMat.uniforms.uVisibility.value = vis;
    this.splashMat.uniforms.uVisibility.value = vis;
    this.rainLines.visible = active;

    if (!active) return;

    const dt = Math.min(delta, 0.05);

    if (sweepSpeed > 0.025) {
      this.emitSweepBurst(cycleProgress, 0.45 + sweepSpeed * 2.1);
    }

    // 1. Update Poetic Seasonal Ambient Motes
    for (let i = 0; i < this.moteCount; i++) {
      const i3 = i * 3;
      let x = this.motePositions[i3];
      let y = this.motePositions[i3 + 1];
      let z = this.motePositions[i3 + 2];
      const seed = this.moteSeeds[i];

      const angle01 = getAngle01(x, z);
      const sw = evaluateSeasonAtAngle(angle01, cycleProgress);

      // Gentle helical breeze curl so petals, fireflies, dust, and snow dance organically
      const swirlPhase = elapsed * (0.75 + seed * 0.45) + seed * 19.0 + y * 0.7;
      const vxWind = Math.sin(swirlPhase) * 0.19;
      const vzWind = Math.cos(swirlPhase * 0.92 + x * 0.3) * 0.19;

      const vySpring = -0.11 + Math.sin(elapsed * 1.4 + seed * 11.0) * 0.07; // drifting blossom petals
      const vySummer = 0.05 + Math.sin(elapsed * 1.8 + seed * 13.0) * 0.06; // subtle evening fireflies
      const vyAutumn = 0.16 + Math.sin(elapsed * 1.2 + seed * 8.0) * 0.08; // ascending golden dust
      const vyWinter = -0.52 - seed * 0.30; // gentle drifting snow

      const vy =
        sw.spring * vySpring +
        sw.summer * vySummer +
        sw.autumn * vyAutumn +
        sw.winter * vyWinter;

      const horizScale = 0.42 + sw.autumn * 0.55 + sw.spring * 0.25 + sw.winter * 0.26;
      x += (this.moteVelocities[i3] + vxWind) * horizScale * dt;
      y += vy * dt;
      z += (this.moteVelocities[i3 + 2] + vzWind) * horizScale * dt;

      const distSq = x * x + z * z;
      if (y < 0.08 || y > 4.05 || distSq > (DISC_RADIUS + 0.75) * (DISC_RADIUS + 0.75)) {
        const r = Math.sqrt(this.rng()) * (DISC_RADIUS + 0.28);
        const th = this.rng() * Math.PI * 2;
        x = Math.sin(th) * r;
        z = -Math.cos(th) * r;
        const spawnSw = evaluateSeasonAtAngle(getAngle01(x, z), cycleProgress);
        y = spawnSw.winter > 0.5 ? 3.35 + this.rng() * 0.65 : 0.18 + this.rng() * 1.5;
      }

      this.motePositions[i3] = x;
      this.motePositions[i3 + 1] = y;
      this.motePositions[i3 + 2] = z;

      // Poetic palette per season
      // Spring: sakura rose / ivory pollen
      const isWarmSpring = seed > 0.45;
      const sr = isWarmSpring ? 1.0 : 0.88;
      const sg = isWarmSpring ? 0.80 : 0.96;
      const sb = isWarmSpring ? 0.90 : 0.86;

      // Summer: soft warm lime-gold / aqua firefly glints
      const ur = 0.66, ug = 0.94, ub = 0.78;
      // Autumn: luminous honey-gold & amber floating dust (秋天浮尘)
      const ar = 1.0, ag = 0.76, ab = 0.28;
      // Winter: delicate silver-ice crystal snowflakes
      const wr = 0.72, wg = 0.82, wb = 0.95;

      this.moteColors[i3] = sw.spring * sr + sw.summer * ur + sw.autumn * ar + sw.winter * wr;
      this.moteColors[i3 + 1] = sw.spring * sg + sw.summer * ug + sw.autumn * ag + sw.winter * wg;
      this.moteColors[i3 + 2] = sw.spring * sb + sw.summer * ub + sw.autumn * ab + sw.winter * wb;

      // Smooth organic twinkle & height fade-in/out (zero abrupt popping)
      const twinkleWave = 0.5 + 0.5 * Math.sin(elapsed * (1.7 + seed * 1.5) + seed * 37.0);
      const twinkle = 0.45 + 0.55 * twinkleWave * twinkleWave;
      const heightFade = Math.min(1.0, (y - 0.08) * 2.4) * Math.min(1.0, (4.05 - y) * 1.3);

      const prominence =
        sw.spring * (0.55 + 0.25 * twinkleWave) +
        sw.summer * (0.28 + 0.35 * twinkleWave) +
        sw.autumn * (0.85 + sw.beamGlow * 0.42) +
        sw.winter * (0.68 + 0.22 * twinkleWave);

      this.moteSizes[i] = (0.40 + seed * 0.68) * prominence;
      this.moteAlphas[i] = twinkle * heightFade * 0.88;
    }

    this.moteGeo.attributes.position.needsUpdate = true;
    this.moteGeo.attributes.aColor.needsUpdate = true;
    this.moteGeo.attributes.aSize.needsUpdate = true;
    this.moteGeo.attributes.aAlpha.needsUpdate = true;

    // 2. Update Summer Fine Rain Streaks (only visible inside Summer wedge)
    let anySummerRain = false;
    const rainSlantX = 0.07;
    const rainSlantZ = 0.035;
    const streakLen = 0.28;

    for (let i = 0; i < this.rainCount; i++) {
      const i4 = i * 4;
      const i6 = i * 6;
      let rx = this.rainState[i4];
      let ry = this.rainState[i4 + 1];
      let rz = this.rainState[i4 + 2];
      const spd = this.rainState[i4 + 3];

      rx += rainSlantX * spd * dt;
      ry -= spd * dt;
      rz += rainSlantZ * spd * dt;

      const angle01 = getAngle01(rx, rz);
      const sw = evaluateSeasonAtAngle(angle01, cycleProgress);
      const isSummer = sw.summer > 0.35;

      const groundY = getTerrainHeight(rx, rz) + 0.05;
      if (ry < groundY || rx * rx + rz * rz > DISC_RADIUS * DISC_RADIUS) {
        if (isSummer && ry < groundY && this.rng() < 0.42) {
          const sIdx = this.splashCursor;
          this.splashCursor = (this.splashCursor + 1) % this.splashCount;
          this.splashPositions[sIdx * 3] = rx;
          this.splashPositions[sIdx * 3 + 1] = groundY + 0.03;
          this.splashPositions[sIdx * 3 + 2] = rz;
          this.splashLife[sIdx] = 1.0;
        }
        const r = Math.sqrt(this.rng()) * (DISC_RADIUS - 0.15);
        const th = this.rng() * Math.PI * 2;
        rx = Math.sin(th) * r;
        ry = 4.2 + this.rng() * 1.4;
        rz = -Math.cos(th) * r;
      }

      this.rainState[i4] = rx;
      this.rainState[i4 + 1] = ry;
      this.rainState[i4 + 2] = rz;

      if (isSummer) {
        anySummerRain = true;
        const lenScale = streakLen * sw.summer;
        this.rainVertices[i6] = rx;
        this.rainVertices[i6 + 1] = ry;
        this.rainVertices[i6 + 2] = rz;
        this.rainVertices[i6 + 3] = rx - rainSlantX * lenScale;
        this.rainVertices[i6 + 4] = ry + lenScale;
        this.rainVertices[i6 + 5] = rz - rainSlantZ * lenScale;
      } else {
        this.rainVertices[i6] = 0;
        this.rainVertices[i6 + 1] = -20;
        this.rainVertices[i6 + 2] = 0;
        this.rainVertices[i6 + 3] = 0;
        this.rainVertices[i6 + 4] = -20;
        this.rainVertices[i6 + 5] = 0;
      }
    }

    this.rainLines.visible = active && anySummerRain;
    if (this.rainLines.visible) {
      this.rainGeo.attributes.position.needsUpdate = true;
    }

    // Update rain splashes
    for (let i = 0; i < this.splashCount; i++) {
      if (this.splashLife[i] <= 0) continue;
      this.splashLife[i] = Math.max(0, this.splashLife[i] - dt * 3.4);
    }
    this.splashGeo.attributes.position.needsUpdate = true;
    this.splashGeo.attributes.aLife.needsUpdate = true;

    // 3. Update Sweep Burst Stardust
    for (let i = 0; i < this.sparkCount; i++) {
      if (this.sparkLife[i] <= 0) continue;
      const i3 = i * 3;
      this.sparkLife[i] -= dt / this.sparkMaxLife[i];
      if (this.sparkLife[i] <= 0) {
        this.sparkLife[i] = 0;
        continue;
      }
      this.sparkPositions[i3] += this.sparkVelocities[i3] * dt;
      this.sparkPositions[i3 + 1] += this.sparkVelocities[i3 + 1] * dt;
      this.sparkPositions[i3 + 2] += this.sparkVelocities[i3 + 2] * dt;
      this.sparkVelocities[i3 + 1] += 0.06 * dt;
    }

    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.aColor.needsUpdate = true;
    this.sparkGeo.attributes.aSize.needsUpdate = true;
    this.sparkGeo.attributes.aLife.needsUpdate = true;
  }

  public dispose() {
    this.moteGeo.dispose();
    this.moteMat.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.splashGeo.dispose();
    this.splashMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.softTex.dispose();
  }
}
