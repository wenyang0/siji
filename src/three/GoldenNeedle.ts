/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { DISC_RADIUS } from './mathUtils';

export class GoldenNeedle {
  public readonly group = new THREE.Group();
  public readonly tipLight: THREE.PointLight;

  private tipHalo: THREE.Sprite;
  private haloTex: THREE.CanvasTexture;
  private tipMat: THREE.MeshStandardMaterial;
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor() {
    this.haloTex = this.createHaloTexture();

    // 1. Arched slender golden shaft extending along -Z (12 o'clock)
    const shaftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.22, 0),
      new THREE.Vector3(0, 0.42, -0.15),
      new THREE.Vector3(0, 0.48, -1.6),
      new THREE.Vector3(0, 0.50, -3.4),
      new THREE.Vector3(0, 0.45, -4.35),
    ]);

    const shaftGeo = new THREE.TubeGeometry(shaftCurve, 40, 0.024, 10, false);
    this.geometries.push(shaftGeo);

    const shaftMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.88,
    });
    this.materials.push(shaftMat);

    const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
    shaftMesh.castShadow = true;
    this.group.add(shaftMesh);

    // Vertical spindle collar rising from center hub
    const stemGeo = new THREE.CylinderGeometry(0.038, 0.06, 0.28, 16);
    this.geometries.push(stemGeo);
    const stemMesh = new THREE.Mesh(stemGeo, shaftMat);
    stemMesh.position.y = 0.28;
    this.group.add(stemMesh);

    // 2. Elongated Glowing Spear/Wheat Tip (r = 4.35 -> 5.18)
    const tipProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.048, 0.14),
      new THREE.Vector2(0.068, 0.30),
      new THREE.Vector2(0.052, 0.50),
      new THREE.Vector2(0.022, 0.70),
      new THREE.Vector2(0.0, 0.85),
    ];
    const tipGeo = new THREE.LatheGeometry(tipProfile, 16);
    // LatheGeometry is along +Y; rotate -PI/2 around X so it points along -Z
    tipGeo.rotateX(-Math.PI / 2);
    this.geometries.push(tipGeo);

    this.tipMat = new THREE.MeshStandardMaterial({
      color: 0xfcd34d,
      emissive: 0xb45309,
      emissiveIntensity: 0.38,
      roughness: 0.28,
      metalness: 0.65,
    });
    this.materials.push(this.tipMat);

    const tipMesh = new THREE.Mesh(tipGeo, this.tipMat);
    tipMesh.position.set(0, 0.45, -4.32);
    tipMesh.rotation.x = 0.04;
    this.group.add(tipMesh);

    // 3. Soft Radial Halo Glow around the Needle Tip (restrained, never glaring on mobile)
    const spriteMat = new THREE.SpriteMaterial({
      map: this.haloTex,
      color: 0xfde68a,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.materials.push(spriteMat);

    this.tipHalo = new THREE.Sprite(spriteMat);
    this.tipHalo.position.set(0, 0.47, -(DISC_RADIUS - 0.15));
    this.tipHalo.scale.set(0.64, 0.64, 0.64);
    this.group.add(this.tipHalo);

    // 4. Warm PointLight riding with the golden tip
    this.tipLight = new THREE.PointLight(0xffcf70, 0.90, 5.0, 1.9);
    this.tipLight.position.set(0, 0.72, -(DISC_RADIUS - 0.55));
    this.group.add(this.tipLight);
  }

  private createHaloTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0.0, 'rgba(255, 240, 185, 0.42)');
    g.addColorStop(0.28, 'rgba(245, 180, 40, 0.18)');
    g.addColorStop(0.62, 'rgba(217, 119, 6, 0.04)');
    g.addColorStop(1.0, 'rgba(217, 119, 6, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public update(cycleProgress: number, elapsed: number, burstBoost = 0, isMobile = false) {
    const sweepFrac = ((cycleProgress % 1) + 1) % 1;
    this.group.rotation.y = -sweepFrac * Math.PI * 2;

    const pulse = 1.0 + Math.sin(elapsed * 3.2) * 0.05 + burstBoost * 0.16;
    const mobileScale = isMobile ? 0.66 : 1.0;
    this.tipHalo.scale.setScalar(0.64 * mobileScale * pulse);
    (this.tipHalo.material as THREE.SpriteMaterial).opacity = isMobile ? 0.20 : 0.32;
    this.tipLight.intensity = (isMobile ? 0.68 : 0.90) + Math.sin(elapsed * 3.2) * 0.08 + burstBoost * 0.38;
    this.tipMat.emissiveIntensity = (isMobile ? 0.26 : 0.38) + burstBoost * 0.22;
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.haloTex.dispose();
  }
}
