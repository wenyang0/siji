/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { DISC_RADIUS, HUB_RADIUS, createRng, getTerrainHeight } from './mathUtils';

export class GrassSystem {
  public readonly mesh: THREE.Mesh;
  private geometry: THREE.InstancedBufferGeometry;
  private material: THREE.ShaderMaterial;

  constructor(bladeCount = 19000) {
    // 1. Base tapered curved grass blade (4 vertical segments, 2 triangles per segment + tip)
    const baseGeo = this.createBladeGeometry();
    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.index = baseGeo.index;
    this.geometry.attributes.position = baseGeo.attributes.position;
    this.geometry.attributes.uv = baseGeo.attributes.uv;
    this.geometry.instanceCount = bladeCount;

    // 2. Populate instanced attributes across the undulating disc
    const rng = createRng(13377);
    const offsets = new Float32Array(bladeCount * 3);
    const scales = new Float32Array(bladeCount * 2); // [widthScale, heightScale]
    const angles = new Float32Array(bladeCount); // local blade rotation
    const polarAngles = new Float32Array(bladeCount); // normalized [0..1) polar angle on disc
    const seeds = new Float32Array(bladeCount);
    const flowerFlags = new Float32Array(bladeCount); // 0 = grass, >0 = white/pink spring/summer blossom tip

    for (let i = 0; i < bladeCount; i++) {
      // Uniform area sampling on annulus [HUB_RADIUS + 0.06, DISC_RADIUS - 0.08]
      const rMin = HUB_RADIUS + 0.06;
      const rMax = DISC_RADIUS - 0.08;
      const u = rng();
      const r = Math.sqrt(u * (rMax * rMax - rMin * rMin) + rMin * rMin);
      const theta = rng() * Math.PI * 2;

      const x = Math.sin(theta) * r;
      const z = -Math.cos(theta) * r;
      const y = getTerrainHeight(x, z) - 0.015;

      offsets[i * 3] = x;
      offsets[i * 3 + 1] = y;
      offsets[i * 3 + 2] = z;

      // Slightly shorter near edges for clean silhouette
      const edgeScale = THREE.MathUtils.smoothstep(r, HUB_RADIUS + 0.05, HUB_RADIUS + 0.35) *
        (1.0 - 0.3 * THREE.MathUtils.smoothstep(r, DISC_RADIUS - 0.45, DISC_RADIUS));

      const isFlower = rng() < 0.20 ? 1.0 : 0.0;
      flowerFlags[i] = isFlower;

      scales[i * 2] = (0.75 + rng() * 0.65) * (isFlower ? 1.15 : 1.0);
      scales[i * 2 + 1] = (0.24 + rng() * 0.24) * (0.72 + 0.28 * edgeScale) * (isFlower ? 1.05 : 1.0);

      angles[i] = rng() * Math.PI * 2;
      // Normalized clockwise polar angle matching getAngle01(x, z)
      polarAngles[i] = ((theta / (Math.PI * 2)) % 1 + 1) % 1;
      seeds[i] = rng();
    }

    this.geometry.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    this.geometry.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 2));
    this.geometry.setAttribute('aRot', new THREE.InstancedBufferAttribute(angles, 1));
    this.geometry.setAttribute('aPolar', new THREE.InstancedBufferAttribute(polarAngles, 1));
    this.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    this.geometry.setAttribute('aFlower', new THREE.InstancedBufferAttribute(flowerFlags, 1));

    // Set bounding sphere generously so frustum culling never clips grass
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), DISC_RADIUS + 1.0);

    // 3. Custom PBR-inspired Grass Shader with Wind, Sweep Gust, Flowers & 4-Season Morphing
    this.material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uCycleProgress: { value: 0.15 },
        uSunDir: { value: new THREE.Vector3(0.55, 0.78, 0.3).normalize() },
        uNeedlePos: { value: new THREE.Vector3(0, 0.45, -4.5) },
      },
      vertexShader: `
        attribute vec3 aOffset;
        attribute vec2 aScale;
        attribute float aRot;
        attribute float aPolar;
        attribute float aSeed;
        attribute float aFlower;

        uniform float uTime;
        uniform float uCycleProgress;
        uniform vec3 uNeedlePos;

        varying float vHeightT;
        varying float vPolar;
        varying float vSeed;
        varying float vFlower;
        varying float vBeamGlow;
        varying float vSnowAmount;
        varying vec3 vWorldPos;
        varying vec3 vNormalApprox;

        void main() {
          float hT = clamp(uv.y, 0.0, 1.0);
          vHeightT = hT;
          vPolar = aPolar;
          vSeed = aSeed;
          vFlower = aFlower;

          float wrapped = mod(uCycleProgress, 4.0);
          float curSeason = floor(wrapped);
          float prevSeason = mod(curSeason + 3.0, 4.0);
          float sweepFrac = fract(wrapped);

          float blend = smoothstep(-0.018, 0.008, sweepFrac - aPolar);
          float wPrev = 1.0 - blend;
          float wCur = blend;

          float isWinterPrev = 1.0 - step(0.5, abs(prevSeason - 3.0));
          float isWinterCur = 1.0 - step(0.5, abs(curSeason - 3.0));
          vSnowAmount = wPrev * isWinterPrev + wCur * isWinterCur;

          float circDist = abs(fract(sweepFrac - aPolar + 0.5) - 0.5);
          vBeamGlow = exp(-circDist * 45.0);

          // Scale blade; shorten slightly in winter so tips peek out of rising snow blanket
          float seasonHeightMul = mix(1.0, 0.62, vSnowAmount);
          vec3 localPos = vec3(
            position.x * aScale.x,
            position.y * aScale.y * seasonHeightMul,
            position.z
          );

          // Natural organic droop curve along blade height
          float curveBend = hT * hT * 0.14 * (0.6 + aSeed * 0.8);
          localPos.z += curveBend;

          // Rotate blade randomly around Y
          float c = cos(aRot);
          float s = sin(aRot);
          vec3 rotatedPos = vec3(
            localPos.x * c - localPos.z * s,
            localPos.y,
            localPos.x * s + localPos.z * c
          );

          // Wind wave across the disc + sweeping needle gust
          float windPhase = uTime * 2.1 + aOffset.x * 0.85 + aOffset.z * 0.72 + aSeed * 1.4;
          float windSway = (sin(windPhase) * 0.065 + sin(windPhase * 2.3) * 0.022) * (hT * hT);
          float gust = vBeamGlow * 0.11 * (hT * hT);

          rotatedPos.x += windSway + gust * cos(aPolar * 6.2831);
          rotatedPos.z += windSway * 0.65 + gust * sin(aPolar * 6.2831);

          // Lift base slightly in winter to match snow surface thickness
          float edgeFade = smoothstep(1.06, 1.45, length(aOffset.xz)) * (1.0 - smoothstep(4.65, 5.0, length(aOffset.xz)));
          vec3 worldPos = aOffset + rotatedPos;
          worldPos.y += vSnowAmount * 0.068 * edgeFade;

          vWorldPos = worldPos;
          vNormalApprox = normalize(vec3(-s, 0.75 + hT * 0.4, c));

          gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uNeedlePos;
        uniform float uCycleProgress;

        varying float vHeightT;
        varying float vPolar;
        varying float vSeed;
        varying float vFlower;
        varying float vBeamGlow;
        varying float vSnowAmount;
        varying vec3 vWorldPos;
        varying vec3 vNormalApprox;

        void getSeasonBladeColors(float sIdx, float seed, float flower, float hT, out vec3 baseCol, out vec3 tipCol) {
          if (sIdx < 0.5) {
            // Spring: fresh tender lime-jade sprouts + abundant pastel pink, peach, lavender & white blossoms
            baseCol = mix(vec3(0.15, 0.35, 0.05), vec3(0.24, 0.47, 0.09), seed);
            tipCol  = mix(vec3(0.46, 0.76, 0.20), vec3(0.68, 0.88, 0.32), seed);
            if (flower > 0.5 && hT > 0.58) {
              vec3 blossom = seed < 0.36
                ? vec3(0.99, 0.99, 1.00)
                : (seed < 0.68 ? vec3(0.99, 0.72, 0.85) : (seed < 0.86 ? vec3(0.84, 0.72, 0.98) : vec3(0.99, 0.84, 0.72)));
              tipCol = mix(tipCol, blossom, smoothstep(0.58, 0.82, hT));
            }
          } else if (sIdx < 1.5) {
            // Summer: deep lush emerald grass + vivid multi-colored summer wildflowers!
            baseCol = mix(vec3(0.03, 0.14, 0.03), vec3(0.06, 0.21, 0.05), seed);
            tipCol  = mix(vec3(0.13, 0.40, 0.09), vec3(0.24, 0.54, 0.15), seed);
            if (flower > 0.5 && hT > 0.62) {
              vec3 sBlossom = seed < 0.22
                ? vec3(0.99, 0.84, 0.24)
                : (seed < 0.44 ? vec3(0.99, 0.42, 0.56)
                : (seed < 0.64 ? vec3(0.42, 0.74, 0.99)
                : (seed < 0.82 ? vec3(0.88, 0.48, 0.98) : vec3(0.99, 0.58, 0.24))));
              tipCol = mix(tipCol, sBlossom, smoothstep(0.62, 0.84, hT));
            }
          } else if (sIdx < 2.5) {
            // Autumn: warm golden amber wheat & ochre
            baseCol = mix(vec3(0.30, 0.15, 0.02), vec3(0.45, 0.22, 0.04), seed);
            tipCol  = mix(vec3(0.76, 0.44, 0.08), vec3(0.93, 0.66, 0.18), seed);
          } else {
            // Winter: soft moonlit frost silver-blue & muted snow tips
            baseCol = mix(vec3(0.30, 0.39, 0.52), vec3(0.38, 0.48, 0.62), seed);
            tipCol  = mix(vec3(0.58, 0.67, 0.78), vec3(0.72, 0.79, 0.88), seed);
          }
        }

        void main() {
          float wrapped = mod(uCycleProgress, 4.0);
          float curSeason = floor(wrapped);
          float prevSeason = mod(curSeason + 3.0, 4.0);
          float sweepFrac = fract(wrapped);
          float blend = smoothstep(-0.018, 0.008, sweepFrac - vPolar);

          vec3 prevBase, prevTip, curBase, curTip;
          getSeasonBladeColors(prevSeason, vSeed, vFlower, vHeightT, prevBase, prevTip);
          getSeasonBladeColors(curSeason, vSeed, vFlower, vHeightT, curBase, curTip);

          vec3 baseCol = mix(prevBase, curBase, blend);
          vec3 tipCol  = mix(prevTip, curTip, blend);
          vec3 albedo = mix(baseCol, tipCol, pow(vHeightT, 0.85));

          // Soft lighting: ambient AO at blade root + warm sunlight + gentle golden needle point light
          float ao = 0.44 + 0.56 * vHeightT;
          float ndotl = max(0.35, dot(vNormalApprox, uSunDir));
          vec3 lit = albedo * ao * (0.58 + 0.46 * ndotl);

          // Local golden glow from needle tip (kept restrained on snow)
          float dNeedle = length(vWorldPos - uNeedlePos);
          float needleFalloff = exp(-dNeedle * 0.82);
          float glowAtten = mix(1.0, 0.35, vSnowAmount);
          lit += vec3(0.95, 0.76, 0.30) * (needleFalloff * 0.24 + vBeamGlow * 0.14 * vHeightT) * glowAtten;

          gl_FragColor = vec4(lit, 1.0);
        }
      `,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
  }

  private createBladeGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    const width = 0.042;
    const height = 1.0;

    // 4 segments tapering to a sharp tip (9 vertices)
    const positions = new Float32Array([
      -width * 0.5, 0.0, 0.0,
       width * 0.5, 0.0, 0.0,
      -width * 0.42, height * 0.28, 0.0,
       width * 0.42, height * 0.28, 0.0,
      -width * 0.30, height * 0.56, 0.0,
       width * 0.30, height * 0.56, 0.0,
      -width * 0.16, height * 0.80, 0.0,
       width * 0.16, height * 0.80, 0.0,
       0.0, height, 0.0,
    ]);

    const uvs = new Float32Array([
      0, 0.0, 1, 0.0,
      0, 0.28, 1, 0.28,
      0, 0.56, 1, 0.56,
      0, 0.80, 1, 0.80,
      0.5, 1.0,
    ]);

    const indices = [
      0, 1, 2, 1, 3, 2,
      2, 3, 4, 3, 5, 4,
      4, 5, 6, 5, 7, 6,
      6, 7, 8,
    ];

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  public update(cycleProgress: number, elapsed: number, needleTipWorldPos: THREE.Vector3) {
    this.material.uniforms.uTime.value = elapsed;
    this.material.uniforms.uCycleProgress.value = cycleProgress;
    this.material.uniforms.uNeedlePos.value.copy(needleTipWorldPos);
  }

  public dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
