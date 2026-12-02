/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  DISC_RADIUS,
  HUB_RADIUS,
  createRng,
  getAngle01,
  getTerrainHeight,
  _colorA,
  _colorB,
} from './mathUtils';

export class PlanetDisc {
  public readonly group = new THREE.Group();

  private terrainMat: THREE.MeshStandardMaterial;
  private tickMesh: THREE.InstancedMesh;
  private tickCount = 72;
  private vinylTex: THREE.CanvasTexture;
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor(maxAnisotropy = 4) {
    this.vinylTex = this.createVinylGrooveTexture(maxAnisotropy);

    // 1. Undulating Top Terrain Disc (Annular mesh with radial-sweep season shader)
    const terrainGeo = this.createTerrainGeometry();
    this.geometries.push(terrainGeo);

    this.terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.04,
    });

    this.terrainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCycleProgress = { value: 0.15 };
      shader.uniforms.uTime = { value: 0 };
      this.terrainMat.userData.shader = shader;

      shader.vertexShader =
        `
        uniform float uCycleProgress;
        varying vec3 vWorldPos;
        varying float vAngle01;
        varying float vSnowAmount;
        varying float vBeamGlow;
        ` + shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vWorldPos = position;
        float rawAngle = atan(position.x, -position.z) / 6.28318530718;
        vAngle01 = fract(rawAngle);

        float wrapped = mod(uCycleProgress, 4.0);
        float curSeason = floor(wrapped);
        float prevSeason = mod(curSeason + 3.0, 4.0);
        float sweepFrac = fract(wrapped);

        float blend = smoothstep(-0.018, 0.008, sweepFrac - vAngle01);
        float wPrev = 1.0 - blend;
        float wCur = blend;

        float isWinterPrev = 1.0 - step(0.5, abs(prevSeason - 3.0));
        float isWinterCur = 1.0 - step(0.5, abs(curSeason - 3.0));
        vSnowAmount = wPrev * isWinterPrev + wCur * isWinterCur;

        float circDist = abs(fract(sweepFrac - vAngle01 + 0.5) - 0.5);
        vBeamGlow = exp(-circDist * 50.0);

        // Snow blanket physically thickens on the undulating terrain
        float edgeFade = smoothstep(1.06, 1.45, length(position.xz)) * (1.0 - smoothstep(4.65, 5.0, length(position.xz)));
        transformed.y += vSnowAmount * 0.085 * edgeFade;
        `
      );

      shader.fragmentShader =
        `
        uniform float uCycleProgress;
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vAngle01;
        varying float vSnowAmount;
        varying float vBeamGlow;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2D(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        vec3 seasonGroundColor(float sIdx, float n, float hillMask) {
          // 0: Spring (fresh tender lime-meadow), 1: Summer (deep lush emerald), 2: Autumn (warm amber), 3: Winter (moonlit snow)
          vec3 springCol = mix(vec3(0.22, 0.44, 0.11), vec3(0.40, 0.66, 0.20), n * 0.65 + hillMask * 0.35);
          vec3 summerCol = mix(vec3(0.06, 0.20, 0.05), vec3(0.13, 0.34, 0.09), n * 0.70 + hillMask * 0.30);
          vec3 autumnCol = mix(vec3(0.38, 0.21, 0.05), vec3(0.60, 0.36, 0.10), n * 0.75 + hillMask * 0.25);
          vec3 winterCol = mix(vec3(0.46, 0.56, 0.72), vec3(0.68, 0.76, 0.86), n * 0.45 + hillMask * 0.55);

          if (sIdx < 0.5) return springCol;
          if (sIdx < 1.5) return summerCol;
          if (sIdx < 2.5) return autumnCol;
          return winterCol;
        }
        ` + shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float wrapped = mod(uCycleProgress, 4.0);
        float curSeason = floor(wrapped);
        float prevSeason = mod(curSeason + 3.0, 4.0);
        float sweepFrac = fract(wrapped);

        float blend = smoothstep(-0.018, 0.008, sweepFrac - vAngle01);
        float n = noise2D(vWorldPos.xz * 2.8);
        float hillMask = clamp(vWorldPos.y * 2.2, 0.0, 1.0);

        vec3 cPrev = seasonGroundColor(prevSeason, n, hillMask);
        vec3 cCur = seasonGroundColor(curSeason, n, hillMask);
        vec3 groundCol = mix(cPrev, cCur, blend);

        // Subtle warm golden light along sweeping hand (softened on snow)
        groundCol += vec3(0.90, 0.68, 0.24) * vBeamGlow * mix(0.16, 0.06, vSnowAmount);

        // Delicate muted frost glints in winter snow
        float sparkle = step(0.991, hash21(floor(vWorldPos.xz * 24.0)));
        groundCol += vec3(0.08, 0.11, 0.16) * sparkle * vSnowAmount;

        diffuseColor.rgb *= groundCol;
        `
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(0.90, 0.78, vSnowAmount);
        `
      );
    };

    this.materials.push(this.terrainMat);
    const terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMat);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = true;
    this.group.add(terrainMesh);

    // 2. Outer Obsidian Bevel Rim
    const rimGeo = new THREE.CylinderGeometry(DISC_RADIUS + 0.08, DISC_RADIUS + 0.14, 0.22, 96, 1, false);
    this.geometries.push(rimGeo);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x10141f,
      roughness: 0.45,
      metalness: 0.45,
    });
    this.materials.push(rimMat);
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.y = -0.1;
    rimMesh.receiveShadow = true;
    this.group.add(rimMesh);

    // Outer subtle metallic trim ring on the upper edge
    const trimRingGeo = new THREE.TorusGeometry(DISC_RADIUS + 0.05, 0.025, 10, 128);
    trimRingGeo.rotateX(Math.PI / 2);
    this.geometries.push(trimRingGeo);
    const trimRingMat = new THREE.MeshStandardMaterial({
      color: 0x2a3346,
      roughness: 0.35,
      metalness: 0.7,
    });
    this.materials.push(trimRingMat);
    const trimRing = new THREE.Mesh(trimRingGeo, trimRingMat);
    trimRing.position.y = 0.01;
    this.group.add(trimRing);

    // 3. 72 Glowing Clock-Tick Markers around Outer Perimeter
    const tickGeo = new THREE.SphereGeometry(0.032, 8, 8);
    this.geometries.push(tickGeo);
    const tickMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.materials.push(tickMat);
    this.tickMesh = new THREE.InstancedMesh(tickGeo, tickMat, this.tickCount);
    this.tickMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < this.tickCount; i++) {
      const a01 = i / this.tickCount;
      const rad = a01 * Math.PI * 2;
      const rTick = DISC_RADIUS + 0.125;
      // 12 o'clock is -Z, clockwise toward +X
      const x = Math.sin(rad) * rTick;
      const z = -Math.cos(rad) * rTick;
      const isMajor = i % 6 === 0;
      dummy.position.set(x, -0.05, z);
      dummy.scale.setScalar(isMajor ? 1.35 : 0.85);
      dummy.updateMatrix();
      this.tickMesh.setMatrixAt(i, dummy.matrix);
      this.tickMesh.setColorAt(i, _colorA.setHex(0x94a3b8));
    }
    this.tickMesh.instanceMatrix.needsUpdate = true;
    if (this.tickMesh.instanceColor) this.tickMesh.instanceColor.needsUpdate = true;
    this.tickMesh.computeBoundingSphere();
    this.group.add(this.tickMesh);

    // 4. Low-Poly Floating Asteroid Rock Underbelly (dark faceted rock tapering downward)
    const rockGeo = this.createUnderbellyRockGeometry();
    this.geometries.push(rockGeo);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x161c28,
      roughness: 0.92,
      metalness: 0.08,
      flatShading: true,
    });
    this.materials.push(rockMat);
    const rockMesh = new THREE.Mesh(rockGeo, rockMat);
    rockMesh.position.y = -0.21;
    rockMesh.receiveShadow = true;
    this.group.add(rockMesh);

    // 5. Central Black Vinyl Record / Clock Hub
    const hubGroup = this.createCenterVinylHub();
    this.group.add(hubGroup);
  }

  private createTerrainGeometry(): THREE.BufferGeometry {
    const radialSegs = 40;
    const angularSegs = 160;
    const geo = new THREE.BufferGeometry();

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let rIdx = 0; rIdx <= radialSegs; rIdx++) {
      const rt = rIdx / radialSegs;
      const r = THREE.MathUtils.lerp(HUB_RADIUS - 0.02, DISC_RADIUS, rt);
      for (let aIdx = 0; aIdx <= angularSegs; aIdx++) {
        const at = aIdx / angularSegs;
        const rad = at * Math.PI * 2;
        const x = Math.sin(rad) * r;
        const z = -Math.cos(rad) * r;
        const y = getTerrainHeight(x, z);

        positions.push(x, y, z);
        uvs.push(x / (DISC_RADIUS * 2) + 0.5, z / (DISC_RADIUS * 2) + 0.5);
      }
    }

    const row = angularSegs + 1;
    for (let rIdx = 0; rIdx < radialSegs; rIdx++) {
      for (let aIdx = 0; aIdx < angularSegs; aIdx++) {
        const i0 = rIdx * row + aIdx;
        const i1 = i0 + 1;
        const i2 = (rIdx + 1) * row + aIdx;
        const i3 = i2 + 1;
        indices.push(i0, i1, i2);
        indices.push(i1, i3, i2);
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private createUnderbellyRockGeometry(): THREE.BufferGeometry {
    const rng = createRng(4242);
    const radialRings = [
      { r: DISC_RADIUS + 0.1, y: 0.0, jitter: 0.03 },
      { r: DISC_RADIUS * 0.92, y: -0.38, jitter: 0.28 },
      { r: DISC_RADIUS * 0.74, y: -0.82, jitter: 0.35 },
      { r: DISC_RADIUS * 0.48, y: -1.28, jitter: 0.30 },
      { r: DISC_RADIUS * 0.22, y: -1.62, jitter: 0.18 },
      { r: 0.0, y: -1.85, jitter: 0.0 },
    ];
    const segs = 28;
    const positions: number[] = [];
    const indices: number[] = [];

    // Pre-generate seam noise so seam vertex 0 and segs match
    const ringOffsets: { dx: number; dy: number; dz: number }[][] = radialRings.map((ring) => {
      const arr: { dx: number; dy: number; dz: number }[] = [];
      for (let s = 0; s < segs; s++) {
        arr.push({
          dx: (rng() - 0.5) * ring.jitter,
          dy: (rng() - 0.5) * ring.jitter * 0.7,
          dz: (rng() - 0.5) * ring.jitter,
        });
      }
      return arr;
    });

    for (let rIdx = 0; rIdx < radialRings.length; rIdx++) {
      const ring = radialRings[rIdx];
      for (let s = 0; s <= segs; s++) {
        const wrappedS = s % segs;
        const ang = (wrappedS / segs) * Math.PI * 2;
        const off = ringOffsets[rIdx][wrappedS];
        const x = Math.cos(ang) * ring.r + off.dx;
        const z = Math.sin(ang) * ring.r + off.dz;
        const y = ring.y + off.dy;
        positions.push(x, y, z);
      }
    }

    const row = segs + 1;
    for (let rIdx = 0; rIdx < radialRings.length - 1; rIdx++) {
      for (let s = 0; s < segs; s++) {
        const i0 = rIdx * row + s;
        const i1 = i0 + 1;
        const i2 = (rIdx + 1) * row + s;
        const i3 = i2 + 1;
        indices.push(i0, i2, i1);
        indices.push(i1, i2, i3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private createVinylGrooveTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#07090f';
    ctx.fillRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;

    // Subtle vinyl concentric grooves
    for (let r = 28; r < 248; r += 3.2) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      const alpha = r % 16 < 4 ? 0.13 : 0.05;
      ctx.strokeStyle = `rgba(180, 195, 225, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Crisp inner clock ring
    ctx.beginPath();
    ctx.arc(cx, cy, 165, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(210, 220, 240, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return tex;
  }

  private createCenterVinylHub(): THREE.Group {
    const hub = new THREE.Group();

    // Base dark raised vinyl plinth
    const baseGeo = new THREE.CylinderGeometry(HUB_RADIUS + 0.03, HUB_RADIUS + 0.08, 0.14, 64);
    this.geometries.push(baseGeo);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e16,
      roughness: 0.35,
      metalness: 0.65,
    });
    this.materials.push(baseMat);
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = 0.06;
    baseMesh.receiveShadow = true;
    hub.add(baseMesh);

    // Top grooved vinyl face
    const faceGeo = new THREE.CircleGeometry(HUB_RADIUS + 0.02, 64);
    faceGeo.rotateX(-Math.PI / 2);
    this.geometries.push(faceGeo);
    const faceMat = new THREE.MeshStandardMaterial({
      map: this.vinylTex,
      roughness: 0.22,
      metalness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.materials.push(faceMat);
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.position.y = 0.132;
    faceMesh.receiveShadow = true;
    hub.add(faceMesh);

    // Outer subtle silver bevel ring around the vinyl hub
    const collarGeo = new THREE.TorusGeometry(HUB_RADIUS + 0.03, 0.018, 12, 64);
    collarGeo.rotateX(Math.PI / 2);
    this.geometries.push(collarGeo);
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.3,
      metalness: 0.8,
    });
    this.materials.push(collarMat);
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.y = 0.132;
    hub.add(collar);

    // 4 Cardinal Golden Hour Dots (12, 3, 6, 9 o'clock) visible in PNG
    const dotGeo = new THREE.SphereGeometry(0.034, 10, 10);
    this.geometries.push(dotGeo);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfcd34d });
    this.materials.push(dotMat);

    const cardinals = [
      [0, -0.78],
      [0.78, 0],
      [0, 0.78],
      [-0.78, 0],
    ];
    cardinals.forEach(([x, z]) => {
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.position.set(x, 0.145, z);
      hub.add(dot);
    });

    // Center brass spindle pin
    const pinGeo = new THREE.CylinderGeometry(0.075, 0.095, 0.12, 20);
    this.geometries.push(pinGeo);
    const pinMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.22,
      metalness: 0.9,
    });
    this.materials.push(pinMat);
    const pin = new THREE.Mesh(pinGeo, pinMat);
    pin.position.y = 0.17;
    hub.add(pin);

    return hub;
  }

  public update(cycleProgress: number, elapsed: number) {
    const shader = this.terrainMat.userData.shader;
    if (shader) {
      shader.uniforms.uCycleProgress.value = cycleProgress;
      shader.uniforms.uTime.value = elapsed;
    }

    // Light up outer clock ticks softly as the golden hand passes over them
    const sweepFrac = ((cycleProgress % 1) + 1) % 1;
    const baseCol = _colorA.setHex(0x64748b);
    const hotCol = _colorB.setHex(0xfef08a);

    for (let i = 0; i < this.tickCount; i++) {
      const a01 = i / this.tickCount;
      const dist = Math.abs((((sweepFrac - a01 + 0.5) % 1) + 1) % 1 - 0.5);
      const glow = Math.exp(-dist * 38.0);
      const col = baseCol.clone().lerp(hotCol, glow);
      this.tickMesh.setColorAt(i, col);
    }
    if (this.tickMesh.instanceColor) {
      this.tickMesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.vinylTex.dispose();
  }
}
