/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { createRng } from './mathUtils';

export class SpaceBackground {
  public readonly group = new THREE.Group();
  private skyMat: THREE.ShaderMaterial;
  private starMat: THREE.ShaderMaterial;
  private glintMat: THREE.ShaderMaterial;
  private starTexture: THREE.CanvasTexture;
  private glintTexture: THREE.CanvasTexture;
  private geometries: THREE.BufferGeometry[] = [];

  constructor() {
    this.starTexture = this.createStarGlowTexture();
    this.glintTexture = this.createCrossStarTexture();

    // 1. True Deep Midnight Sky Dome (neutral pitch-velvet black with subtle silver-warm Milky Way)
    const skyGeo = new THREE.SphereGeometry(120, 48, 32);
    this.geometries.push(skyGeo);

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vWorldDir;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        float fbm(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.1 + vec3(13.1, 7.7, 5.3);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);

          // Pitch-deep neutral midnight black-charcoal sky (no excessive blue cast)
          vec3 horizonNight = vec3(0.012, 0.013, 0.020);
          vec3 zenithNight  = vec3(0.003, 0.003, 0.006);
          vec3 col = mix(horizonNight, zenithNight, clamp(dir.y * 0.65 + 0.35, 0.0, 1.0));

          // Gossamer diagonal Milky Way band in neutral silver-ivory & cosmic dust
          vec3 mwNormal = normalize(vec3(0.56, 0.46, -0.68));
          float bandDist = abs(dot(dir, mwNormal));
          float band = exp(-bandDist * bandDist * 11.5);

          float n1 = fbm(dir * 4.4 + vec3(uTime * 0.002, 0.0, 0.0));
          float n2 = fbm(dir * 9.8 - vec3(0.0, uTime * 0.0018, 1.9));
          float streak = smoothstep(0.38, 0.82, n1) * (0.52 + 0.48 * n2);

          // Dark cosmic dust rift cutting through the Milky Way core
          float dustRift = smoothstep(0.36, 0.65, fbm(dir * 7.2 + 4.5));
          float milkyGlow = band * streak * (0.28 + 0.72 * (1.0 - dustRift * 0.84));

          vec3 nebulaSilver = vec3(0.068, 0.070, 0.086);
          vec3 nebulaWarmAsh = vec3(0.088, 0.076, 0.072);
          col += mix(nebulaSilver, nebulaWarmAsh, n2) * milkyGlow * 0.62;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.group.add(skyDome);

    // 2. Crisp 3,200 Multi-Magnitude Midnight Diamond Starfield
    const rng = createRng(90210);
    const starCount = 3200;
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const colors = new Float32Array(starCount * 3);
    const phases = new Float32Array(starCount);

    const mwNormal = new THREE.Vector3(0.56, 0.46, -0.68).normalize();
    const tmp = new THREE.Vector3();

    for (let i = 0; i < starCount; i++) {
      const u = rng() * 2 - 1;
      const phi = rng() * Math.PI * 2;
      const sinTheta = Math.sqrt(1 - u * u);
      tmp.set(sinTheta * Math.cos(phi), u, sinTheta * Math.sin(phi));

      if (rng() < 0.56) {
        // Dense faint cosmic star dust along Milky Way
        const proj = tmp.dot(mwNormal);
        tmp.addScaledVector(mwNormal, -proj * (0.70 + rng() * 0.22)).normalize();
      }

      const dist = 42 + rng() * 64;
      positions[i * 3] = tmp.x * dist;
      positions[i * 3 + 1] = tmp.y * dist;
      positions[i * 3 + 2] = tmp.z * dist;

      const magRoll = rng();
      sizes[i] = magRoll > 0.97 ? 1.45 + rng() * 0.85 : (magRoll > 0.78 ? 0.72 + rng() * 0.45 : 0.30 + rng() * 0.34);
      phases[i] = rng() * Math.PI * 2;

      const tint = rng();
      if (tint < 0.14) {
        // Subtle cool starlight
        colors[i * 3] = 0.84;
        colors[i * 3 + 1] = 0.90;
        colors[i * 3 + 2] = 1.0;
      } else if (tint < 0.76) {
        // Pure neutral diamond-white starlight
        colors[i * 3] = 0.98;
        colors[i * 3 + 1] = 0.98;
        colors[i * 3 + 2] = 0.99;
      } else {
        // Warm champagne & amber-gold stars
        colors[i * 3] = 1.0;
        colors[i * 3 + 1] = 0.92;
        colors[i * 3 + 2] = 0.78;
      }
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this.geometries.push(starGeo);

    this.starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uMap: { value: this.starTexture },
      },
      vertexShader: `
        attribute float aSize;
        attribute vec3 aColor;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = 0.45 + 0.55 * sin(uTime * 1.9 + aPhase);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (145.0 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vColor, tex.a * vAlpha);
        }
      `,
    });

    this.group.add(new THREE.Points(starGeo, this.starMat));

    // 3. Bright 4-Point Diffraction Cross Stars (34 pure white/champagne hero stars)
    const glintCount = 34;
    const gPos = new Float32Array(glintCount * 3);
    const gSize = new Float32Array(glintCount);
    const gPhase = new Float32Array(glintCount);

    for (let i = 0; i < glintCount; i++) {
      const u = rng() * 1.6 - 0.65;
      const phi = rng() * Math.PI * 2;
      const sinT = Math.sqrt(Math.max(0, 1 - u * u));
      const d = 55 + rng() * 45;
      gPos[i * 3] = sinT * Math.cos(phi) * d;
      gPos[i * 3 + 1] = u * d;
      gPos[i * 3 + 2] = sinT * Math.sin(phi) * d;
      gSize[i] = 2.4 + rng() * 2.0;
      gPhase[i] = rng() * Math.PI * 2;
    }

    const glintGeo = new THREE.BufferGeometry();
    glintGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
    glintGeo.setAttribute('aSize', new THREE.BufferAttribute(gSize, 1));
    glintGeo.setAttribute('aPhase', new THREE.BufferAttribute(gPhase, 1));
    this.geometries.push(glintGeo);

    this.glintMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uMap: { value: this.glintTexture },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vAlpha = 0.45 + 0.55 * (0.5 + 0.5 * sin(uTime * 2.4 + aPhase));
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (175.0 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vec3(0.98, 0.96, 0.92), tex.a * vAlpha * 0.85);
        }
      `,
    });

    this.group.add(new THREE.Points(glintGeo, this.glintMat));
  }

  private createStarGlowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.2, 'rgba(255, 255, 255, 0.72)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.12)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createCrossStarTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 24);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.2, 'rgba(255, 250, 242, 0.6)');
    grad.addColorStop(1, 'rgba(255, 250, 242, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    ctx.lineWidth = 1.4;
    const hGrad = ctx.createLinearGradient(4, 32, 60, 32);
    hGrad.addColorStop(0, 'rgba(255,255,255,0)');
    hGrad.addColorStop(0.5, 'rgba(255,255,255,0.92)');
    hGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = hGrad;
    ctx.beginPath();
    ctx.moveTo(4, 32);
    ctx.lineTo(60, 32);
    ctx.stroke();

    const vGrad = ctx.createLinearGradient(32, 4, 32, 60);
    vGrad.addColorStop(0, 'rgba(255,255,255,0)');
    vGrad.addColorStop(0.5, 'rgba(255,255,255,0.92)');
    vGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = vGrad;
    ctx.beginPath();
    ctx.moveTo(32, 4);
    ctx.lineTo(32, 60);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public update(elapsed: number, pixelRatio: number) {
    this.skyMat.uniforms.uTime.value = elapsed;
    this.starMat.uniforms.uTime.value = elapsed;
    this.starMat.uniforms.uPixelRatio.value = pixelRatio;
    this.glintMat.uniforms.uTime.value = elapsed;
    this.glintMat.uniforms.uPixelRatio.value = pixelRatio;
    this.group.rotation.y = elapsed * 0.004;
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.skyMat.dispose();
    this.starMat.dispose();
    this.glintMat.dispose();
    this.starTexture.dispose();
    this.glintTexture.dispose();
  }
}
