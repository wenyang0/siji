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

type PropKind = 'springFlower' | 'purpleFlower' | 'summerFlower' | 'mushroom' | 'autumnLeaf' | 'pebble';

interface SeasonalProp {
  group: THREE.Group;
  angle01: number;
  baseY: number;
  baseScale: number;
  kind: PropKind;
}

export class PlanetDecorations {
  public readonly group = new THREE.Group();
  private props: SeasonalProp[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor() {
    this.buildSpringFlowers();
    this.buildPurpleFlowers();
    this.buildSummerFlowers();
    this.buildMushrooms();
    this.buildAutumnLeaves();
    this.buildPebbles();
  }

  private buildSpringFlowers() {
    // Abundant Spring tulips & cherry-cup blossoms (pink, coral, soft white, peach)
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.75 });
    const petalMats = [
      new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.45 }), // Pink
      new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.45 }), // Coral
      new THREE.MeshStandardMaterial({ color: 0xfef2f2, roughness: 0.45 }), // Soft white
      new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.45 }), // Peach
    ];
    this.materials.push(stemMat, ...petalMats);

    const stemGeo = new THREE.CylinderGeometry(0.01, 0.014, 0.16, 6);
    const cupGeo = new THREE.ConeGeometry(0.052, 0.09, 7, 1, true);
    cupGeo.rotateX(Math.PI);
    this.geometries.push(stemGeo, cupGeo);

    const clusters = [
      { cx: -1.65, cz: -1.85, count: 6 },
      { cx: 1.45, cz: 2.35, count: 5 },
      { cx: -0.75, cz: 2.65, count: 6 },
      { cx: 2.65, cz: -1.15, count: 5 },
      { cx: 2.15, cz: 1.15, count: 5 },
      { cx: -2.55, cz: 0.55, count: 5 },
    ];

    const rng = createRng(6103);
    clusters.forEach((cluster, cIdx) => {
      for (let i = 0; i < cluster.count; i++) {
        const x = cluster.cx + (rng() - 0.5) * 0.58;
        const z = cluster.cz + (rng() - 0.5) * 0.58;
        const r = Math.hypot(x, z);
        if (r < HUB_RADIUS + 0.25 || r > DISC_RADIUS - 0.25) continue;
        const y = getTerrainHeight(x, z);

        const fGroup = new THREE.Group();
        const stem = new THREE.Mesh(stemGeo, stemMat);
        stem.position.y = 0.08;
        fGroup.add(stem);

        const cup = new THREE.Mesh(cupGeo, petalMats[(cIdx + i) % petalMats.length]);
        cup.position.y = 0.175;
        cup.castShadow = true;
        fGroup.add(cup);

        const s = 0.85 + rng() * 0.48;
        fGroup.position.set(x, y, z);
        fGroup.rotation.set((rng() - 0.5) * 0.24, rng() * Math.PI * 2, (rng() - 0.5) * 0.24);
        fGroup.scale.setScalar(s);
        this.group.add(fGroup);

        this.props.push({
          group: fGroup,
          angle01: getAngle01(x, z),
          baseY: y,
          baseScale: s,
          kind: 'springFlower',
        });
      }
    });
  }

  private buildPurpleFlowers() {
    const stalkMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.75 });
    const budMat = new THREE.MeshStandardMaterial({
      color: 0xc026d3,
      emissive: 0x581c87,
      emissiveIntensity: 0.18,
      roughness: 0.45,
    });
    const lavenderMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.15,
      roughness: 0.45,
    });
    this.materials.push(stalkMat, budMat, lavenderMat);

    const stalkGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.25, 6);
    const budGeo = new THREE.ConeGeometry(0.036, 0.12, 7);
    this.geometries.push(stalkGeo, budGeo);

    const clusters = [
      { cx: 0.35, cz: -3.25, count: 7 },
      { cx: -2.05, cz: -2.4, count: 5 },
      { cx: 2.9, cz: 1.4, count: 6 },
      { cx: -1.3, cz: 2.8, count: 5 },
    ];

    const rng = createRng(8002);
    clusters.forEach((cluster, idx) => {
      const tuft = new THREE.Group();
      const y = getTerrainHeight(cluster.cx, cluster.cz);

      for (let i = 0; i < cluster.count; i++) {
        const sub = new THREE.Group();
        const stalk = new THREE.Mesh(stalkGeo, stalkMat);
        stalk.position.y = 0.125;
        sub.add(stalk);

        const bud = new THREE.Mesh(budGeo, (idx + i) % 2 === 0 ? budMat : lavenderMat);
        bud.position.y = 0.26;
        bud.castShadow = true;
        sub.add(bud);

        sub.position.set((rng() - 0.5) * 0.32, 0, (rng() - 0.5) * 0.32);
        sub.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI * 2, (rng() - 0.5) * 0.3);
        sub.scale.setScalar(0.82 + rng() * 0.48);
        tuft.add(sub);
      }

      tuft.position.set(cluster.cx, y, cluster.cz);
      this.group.add(tuft);

      this.props.push({
        group: tuft,
        angle01: getAngle01(cluster.cx, cluster.cz),
        baseY: y,
        baseScale: 1.0,
        kind: 'purpleFlower',
      });
    });
  }

  private buildSummerFlowers() {
    // Rich, colorful Summer Flower Garden: multi-petal cosmos, cornflowers, coral daisies, and golden sun-blossoms!
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65, side: THREE.DoubleSide });
    const centerGoldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 });
    const centerBrownMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });

    const summerPetalPalette = [
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x713f12, emissiveIntensity: 0.12, roughness: 0.45 }), // Sun gold
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x881337, emissiveIntensity: 0.10, roughness: 0.45 }), // Vivid rose-coral
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.10, roughness: 0.45 }), // Sky blue cosmos
      new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0x701a75, emissiveIntensity: 0.10, roughness: 0.45 }), // Bright orchid
      new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0x7c2d12, emissiveIntensity: 0.10, roughness: 0.45 }), // Tangerine marigold
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x475569, emissiveIntensity: 0.08, roughness: 0.42 }), // Pure white daisy
    ];

    this.materials.push(stemMat, leafMat, centerGoldMat, centerBrownMat, ...summerPetalPalette);

    const stemGeo = new THREE.CylinderGeometry(0.011, 0.015, 0.22, 6);
    const leafGeo = new THREE.SphereGeometry(0.036, 6, 4);
    leafGeo.scale(1.4, 0.22, 0.6);
    const petalGeo = new THREE.SphereGeometry(0.032, 7, 5);
    petalGeo.scale(0.58, 0.22, 1.55);
    const centerGeo = new THREE.SphereGeometry(0.034, 8, 6);
    this.geometries.push(stemGeo, leafGeo, petalGeo, centerGeo);

    const rng = createRng(4419);
    const flowerCount = 34;

    for (let i = 0; i < flowerCount; i++) {
      const r = HUB_RADIUS + 0.38 + rng() * (DISC_RADIUS - HUB_RADIUS - 0.65);
      const theta = (i / flowerCount) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const x = Math.sin(theta) * r;
      const z = -Math.cos(theta) * r;
      const y = getTerrainHeight(x, z);

      const fGroup = new THREE.Group();
      const stemH = 0.16 + rng() * 0.12;
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = stemH * 0.5;
      stem.scale.y = stemH / 0.22;
      fGroup.add(stem);

      // Pair of lush summer leaves near stem base
      const leafL = new THREE.Mesh(leafGeo, leafMat);
      leafL.position.set(-0.028, stemH * 0.35, 0);
      leafL.rotation.z = 0.35;
      const leafR = new THREE.Mesh(leafGeo, leafMat);
      leafR.position.set(0.028, stemH * 0.4, 0);
      leafR.rotation.z = -0.35;
      fGroup.add(leafL, leafR);

      // Multi-petal blossom head
      const head = new THREE.Group();
      head.position.y = stemH + 0.01;
      head.rotation.x = (rng() - 0.5) * 0.32;
      head.rotation.z = (rng() - 0.5) * 0.32;

      const petalMat = summerPetalPalette[i % summerPetalPalette.length];
      const numPetals = 6 + (i % 3);
      for (let p = 0; p < numPetals; p++) {
        const ang = (p / numPetals) * Math.PI * 2;
        const petal = new THREE.Mesh(petalGeo, petalMat);
        petal.position.set(Math.sin(ang) * 0.052, 0, Math.cos(ang) * 0.052);
        petal.rotation.y = ang;
        petal.rotation.x = -0.15;
        head.add(petal);
      }

      const center = new THREE.Mesh(centerGeo, i % 6 === 0 ? centerBrownMat : centerGoldMat);
      center.position.y = 0.008;
      center.scale.set(1, 0.7, 1);
      head.add(center);
      fGroup.add(head);

      const s = 0.85 + rng() * 0.52;
      fGroup.position.set(x, y, z);
      fGroup.scale.setScalar(s);
      this.group.add(fGroup);

      this.props.push({
        group: fGroup,
        angle01: getAngle01(x, z),
        baseY: y,
        baseScale: s,
        kind: 'summerFlower',
      });
    }
  }

  private buildMushrooms() {
    // Red-dotted toadstools — fruit in damp late-Summer & Autumn woods, absent in Spring & Winter
    const stemMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.65 });
    this.materials.push(stemMat, capMat, spotMat);

    const stemGeo = new THREE.CylinderGeometry(0.032, 0.048, 0.14, 10);
    const capGeo = new THREE.SphereGeometry(0.092, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const spotGeo = new THREE.SphereGeometry(0.015, 6, 6);
    this.geometries.push(stemGeo, capGeo, spotGeo);

    const clusters = [
      { cx: 1.9, cz: -2.4, count: 4 },
      { cx: -2.7, cz: 1.5, count: 3 },
      { cx: 0.8, cz: 3.1, count: 3 },
    ];

    const rng = createRng(7001);
    clusters.forEach((cluster) => {
      for (let i = 0; i < cluster.count; i++) {
        const x = cluster.cx + (rng() - 0.5) * 0.42;
        const z = cluster.cz + (rng() - 0.5) * 0.42;
        const y = getTerrainHeight(x, z);
        const s = 0.72 + rng() * 0.5;

        const mGroup = new THREE.Group();
        const stem = new THREE.Mesh(stemGeo, stemMat);
        stem.position.y = 0.07;
        stem.castShadow = true;
        mGroup.add(stem);

        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.y = 0.125;
        cap.castShadow = true;
        mGroup.add(cap);

        for (let p = 0; p < 4; p++) {
          const spot = new THREE.Mesh(spotGeo, spotMat);
          const phi = (p / 4) * Math.PI * 2 + rng() * 0.6;
          spot.position.set(Math.cos(phi) * 0.06, 0.175 + rng() * 0.018, Math.sin(phi) * 0.06);
          mGroup.add(spot);
        }

        mGroup.position.set(x, y, z);
        mGroup.rotation.set((rng() - 0.5) * 0.18, rng() * Math.PI * 2, (rng() - 0.5) * 0.18);
        mGroup.scale.setScalar(s);
        this.group.add(mGroup);

        this.props.push({
          group: mGroup,
          angle01: getAngle01(x, z),
          baseY: y,
          baseScale: s,
          kind: 'mushroom',
        });
      }
    });
  }

  private buildAutumnLeaves() {
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.75, side: THREE.DoubleSide });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.72, side: THREE.DoubleSide });
    const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.75, side: THREE.DoubleSide });
    this.materials.push(orangeMat, goldMat, crimsonMat);

    const leafGeo = new THREE.CircleGeometry(0.065, 5);
    leafGeo.rotateX(-Math.PI / 2);
    this.geometries.push(leafGeo);

    const rng = createRng(9124);
    const mats = [orangeMat, goldMat, crimsonMat];

    for (let i = 0; i < 28; i++) {
      const r = HUB_RADIUS + 0.35 + rng() * (DISC_RADIUS - HUB_RADIUS - 0.65);
      const theta = rng() * Math.PI * 2;
      const x = Math.sin(theta) * r;
      const z = -Math.cos(theta) * r;
      const y = getTerrainHeight(x, z) + 0.035;

      const lGroup = new THREE.Group();
      const leaf = new THREE.Mesh(leafGeo, mats[i % mats.length]);
      leaf.scale.set(1.25, 1, 0.85);
      lGroup.add(leaf);

      const s = 0.75 + rng() * 0.65;
      lGroup.position.set(x, y, z);
      lGroup.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
      lGroup.scale.setScalar(s);
      this.group.add(lGroup);

      this.props.push({
        group: lGroup,
        angle01: getAngle01(x, z),
        baseY: y,
        baseScale: s,
        kind: 'autumnLeaf',
      });
    }
  }

  private buildPebbles() {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true,
    });
    this.materials.push(stoneMat);

    const stoneGeo = new THREE.DodecahedronGeometry(0.085, 0);
    this.geometries.push(stoneGeo);

    const rng = createRng(5150);
    for (let i = 0; i < 14; i++) {
      const r = HUB_RADIUS + 0.5 + rng() * (DISC_RADIUS - HUB_RADIUS - 1.1);
      const theta = rng() * Math.PI * 2;
      const x = Math.sin(theta) * r;
      const z = -Math.cos(theta) * r;
      const y = getTerrainHeight(x, z);

      const pGroup = new THREE.Group();
      const stone = new THREE.Mesh(stoneGeo, stoneMat);
      stone.scale.set(1.2, 0.52, 0.9);
      stone.castShadow = true;
      stone.receiveShadow = true;
      pGroup.add(stone);

      const s = 0.65 + rng() * 0.65;
      pGroup.position.set(x, y + 0.02, z);
      pGroup.rotation.y = rng() * Math.PI * 2;
      pGroup.scale.setScalar(s);
      this.group.add(pGroup);

      this.props.push({
        group: pGroup,
        angle01: getAngle01(x, z),
        baseY: y + 0.02,
        baseScale: s,
        kind: 'pebble',
      });
    }
  }

  public update(cycleProgress: number, elapsed: number) {
    for (const prop of this.props) {
      const sw = evaluateSeasonAtAngle(prop.angle01, cycleProgress);

      if (prop.kind === 'springFlower' || prop.kind === 'purpleFlower') {
        const weight = sw.spring;
        const s = prop.baseScale * weight;
        prop.group.visible = s > 0.025;
        if (prop.group.visible) {
          prop.group.scale.setScalar(s);
          prop.group.position.y = prop.baseY + Math.sin(elapsed * 2.1 + prop.angle01 * 12.0) * 0.006;
        }
      } else if (prop.kind === 'summerFlower') {
        // Summer garden blooms vividly in Summer (with gentle early emergence in late Spring)
        const weight = sw.summer + sw.spring * 0.12;
        const s = prop.baseScale * Math.min(1, weight);
        prop.group.visible = s > 0.025;
        if (prop.group.visible) {
          prop.group.scale.setScalar(s);
          // Subtle breeze sway on summer flowers
          prop.group.rotation.z = Math.sin(elapsed * 2.2 + prop.angle01 * 14.0) * 0.06;
        }
      } else if (prop.kind === 'mushroom') {
        const weight = Math.min(1, sw.autumn + sw.summer * 0.35);
        const pop = 1.0 + sw.beamGlow * 0.16;
        const s = prop.baseScale * weight * pop;
        prop.group.visible = s > 0.025;
        if (prop.group.visible) {
          prop.group.scale.setScalar(s);
          prop.group.position.y = prop.baseY;
        }
      } else if (prop.kind === 'autumnLeaf') {
        const s = prop.baseScale * sw.autumn;
        prop.group.visible = s > 0.025;
        if (prop.group.visible) {
          prop.group.scale.setScalar(s);
          prop.group.position.y = prop.baseY;
        }
      } else {
        prop.group.visible = true;
        prop.group.position.y = prop.baseY + sw.winter * 0.04;
      }
    }
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
