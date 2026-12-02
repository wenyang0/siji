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

type CatState = 'walk' | 'run' | 'sit' | 'crouch' | 'sleep' | 'roll' | 'stretch' | 'leap';

interface LegRig {
  hip: THREE.Group;
  knee: THREE.Group;
}

interface CatRig {
  root: THREE.Group;
  slopePivot: THREE.Group;
  bodyCenter: THREE.Group;
  spine: THREE.Group;
  pelvis: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  earL: THREE.Group;
  earR: THREE.Group;
  eyelidL: THREE.Mesh;
  eyelidR: THREE.Mesh;
  tailSegs: THREE.Group[];
  legs: {
    fl: LegRig;
    fr: LegRig;
    bl: LegRig;
    br: LegRig;
  };
  shadow: THREE.Mesh;
}

interface CatAI {
  x: number;
  z: number;
  speed: number;
  heading: number;
  turnVel: number;
  bankRoll: number;
  slopePitch: number;
  slopeRoll: number;
  targetX: number;
  targetZ: number;
  state: CatState;
  stateTimer: number;
  gaitPhase: number;
  sitBlend: number;
  crouchBlend: number;
  sleepBlend: number;
  rollBlend: number;
  stretchBlend: number;
  duckBlend: number;
  passToggle: boolean;
  needleWasNear: boolean;
  leapTime: number;
  leapDuration: number;
  leapCooldown: number;
  earTwitchTimer: number;
  blinkTimer: number;
  seed: number;
}

export class CatsSystem {
  public readonly group = new THREE.Group();
  private whiteCat: { rig: CatRig; ai: CatAI };
  private blackCat: { rig: CatRig; ai: CatAI };
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private shadowTex: THREE.CanvasTexture;
  private rng = createRng(202607);
  private prevNeedle01 = 0.16;

  constructor() {
    this.shadowTex = this.createShadowTexture();

    const whiteRig = this.createCatRig({
      furColor: 0xf7ecd7,
      bellyColor: 0xfffaf0,
      pawColor: 0xfff8ec,
      emissiveColor: 0xfde68a,
      emissiveIntensity: 0.06,
      irisColor: 0x10b981,
      noseColor: 0xf472b6,
      earInnerColor: 0xfda4af,
      collarColor: 0xfb7185,
    });

    const blackRig = this.createCatRig({
      furColor: 0x1a1e29,
      bellyColor: 0xe2e8f0,
      pawColor: 0xf1f5f9,
      emissiveColor: 0x0f172a,
      emissiveIntensity: 0.10,
      irisColor: 0xfbbf24,
      noseColor: 0x64748b,
      earInnerColor: 0x94a3b8,
      collarColor: 0x38bdf8,
    });

    this.whiteCat = {
      rig: whiteRig,
      ai: this.createInitialAI(-1.45, 2.15, 0.4, 1.0),
    };
    this.blackCat = {
      rig: blackRig,
      ai: this.createInitialAI(1.35, 1.95, -0.8, 2.7),
    };

    this.pickNewTarget(this.whiteCat.ai, 'walk');
    this.pickNewTarget(this.blackCat.ai, 'walk');

    this.group.add(whiteRig.root, blackRig.root);
  }

  private createInitialAI(x: number, z: number, heading: number, seed: number): CatAI {
    return {
      x,
      z,
      speed: 0.35,
      heading,
      turnVel: 0,
      bankRoll: 0,
      slopePitch: 0,
      slopeRoll: 0,
      targetX: x,
      targetZ: z,
      state: 'walk',
      stateTimer: 3.5,
      gaitPhase: seed,
      sitBlend: 0,
      crouchBlend: 0,
      sleepBlend: 0,
      rollBlend: 0,
      stretchBlend: 0,
      duckBlend: 0,
      passToggle: seed > 1.5,
      needleWasNear: false,
      leapTime: 0,
      leapDuration: 0.64,
      leapCooldown: 0,
      earTwitchTimer: 1.5 + seed,
      blinkTimer: 2.0 + seed * 0.8,
      seed,
    };
  }

  private createShadowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.50)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createCatRig(opts: {
    furColor: number;
    bellyColor: number;
    pawColor: number;
    emissiveColor: number;
    emissiveIntensity: number;
    irisColor: number;
    noseColor: number;
    earInnerColor: number;
    collarColor: number;
  }): CatRig {
    const root = new THREE.Group();
    const slopePivot = new THREE.Group();
    root.add(slopePivot);

    const bodyCenter = new THREE.Group();
    bodyCenter.position.y = 0.175;
    slopePivot.add(bodyCenter);

    const furMat = new THREE.MeshStandardMaterial({
      color: opts.furColor,
      emissive: opts.emissiveColor,
      emissiveIntensity: opts.emissiveIntensity,
      roughness: 0.70,
      metalness: 0.04,
    });
    const bellyMat = new THREE.MeshStandardMaterial({ color: opts.bellyColor, roughness: 0.72 });
    const pawMat = new THREE.MeshStandardMaterial({ color: opts.pawColor, roughness: 0.70 });
    const earMat = new THREE.MeshStandardMaterial({ color: opts.earInnerColor, roughness: 0.68 });
    const noseMat = new THREE.MeshStandardMaterial({ color: opts.noseColor, roughness: 0.35 });
    const collarMat = new THREE.MeshStandardMaterial({ color: opts.collarColor, roughness: 0.45, metalness: 0.1 });
    const bellMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 });

    const irisMat = new THREE.MeshBasicMaterial({ color: opts.irisColor });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x090b10 });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const whiskerMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65 });

    this.materials.push(furMat, bellyMat, pawMat, earMat, noseMat, collarMat, bellMat, irisMat, pupilMat, catchlightMat, whiskerMat);

    // 1. Pelvis & Spine
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0, -0.09);
    bodyCenter.add(pelvis);

    const haunchGeo = new THREE.SphereGeometry(0.104, 14, 12);
    this.geometries.push(haunchGeo);
    const haunchMesh = new THREE.Mesh(haunchGeo, furMat);
    haunchMesh.scale.set(0.95, 0.92, 1.15);
    haunchMesh.castShadow = true;
    pelvis.add(haunchMesh);

    const spine = new THREE.Group();
    spine.position.set(0, 0.005, 0.02);
    pelvis.add(spine);

    const torsoGeo = new THREE.CapsuleGeometry(0.088, 0.155, 6, 12);
    torsoGeo.rotateX(Math.PI / 2);
    this.geometries.push(torsoGeo);
    const torsoMesh = new THREE.Mesh(torsoGeo, furMat);
    torsoMesh.position.set(0, 0.005, 0.10);
    torsoMesh.castShadow = true;
    spine.add(torsoMesh);

    const chestGeo = new THREE.SphereGeometry(0.068, 12, 10);
    this.geometries.push(chestGeo);
    const chestMesh = new THREE.Mesh(chestGeo, bellyMat);
    chestMesh.position.set(0, -0.014, 0.19);
    chestMesh.scale.set(0.86, 0.90, 0.88);
    spine.add(chestMesh);

    // 2. Neck, Collar Bell & Expressive Head
    const neck = new THREE.Group();
    neck.position.set(0, 0.048, 0.208);
    spine.add(neck);

    const collarGeo = new THREE.TorusGeometry(0.068, 0.013, 8, 20);
    collarGeo.rotateX(Math.PI / 2 + 0.25);
    const bellGeo = new THREE.SphereGeometry(0.019, 10, 8);
    this.geometries.push(collarGeo, bellGeo);

    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.set(0, 0.012, 0.015);
    neck.add(collar);

    const bell = new THREE.Mesh(bellGeo, bellMat);
    bell.position.set(0, -0.01, 0.082);
    neck.add(bell);

    const head = new THREE.Group();
    head.position.set(0, 0.062, 0.045);
    neck.add(head);

    const craniumGeo = new THREE.SphereGeometry(0.112, 18, 14);
    this.geometries.push(craniumGeo);
    const cranium = new THREE.Mesh(craniumGeo, furMat);
    cranium.scale.set(1.10, 0.95, 0.98);
    cranium.castShadow = true;
    head.add(cranium);

    const muzzleGeo = new THREE.SphereGeometry(0.036, 10, 8);
    this.geometries.push(muzzleGeo);
    const cheekL = new THREE.Mesh(muzzleGeo, pawMat);
    cheekL.position.set(-0.024, -0.025, 0.092);
    const cheekR = new THREE.Mesh(muzzleGeo, pawMat);
    cheekR.position.set(0.024, -0.025, 0.092);
    head.add(cheekL, cheekR);

    const noseGeo = new THREE.SphereGeometry(0.013, 8, 6);
    noseGeo.scale(1.15, 0.8, 0.9);
    this.geometries.push(noseGeo);
    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.position.set(0, -0.008, 0.118);
    head.add(nose);

    const irisGeo = new THREE.SphereGeometry(0.024, 12, 10);
    const pupilGeo = new THREE.SphereGeometry(0.014, 10, 8);
    const catchGeo = new THREE.SphereGeometry(0.007, 6, 6);
    const lidGeo = new THREE.SphereGeometry(0.026, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    this.geometries.push(irisGeo, pupilGeo, catchGeo, lidGeo);

    const buildEye = (side: -1 | 1) => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.046, 0.016, 0.092);
      eyeGroup.rotation.y = side * 0.22;

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.scale.set(1.0, 1.05, 0.65);
      eyeGroup.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(0, 0, 0.010);
      pupil.scale.set(0.75, 1.15, 0.6);
      eyeGroup.add(pupil);

      const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
      catchlight.position.set(0.007, 0.009, 0.016);
      eyeGroup.add(catchlight);

      const eyelid = new THREE.Mesh(lidGeo, furMat);
      eyelid.scale.set(1.06, 1.06, 0.72);
      eyelid.rotation.x = -Math.PI * 0.52;
      eyeGroup.add(eyelid);

      head.add(eyeGroup);
      return eyelid;
    };

    const eyelidL = buildEye(-1);
    const eyelidR = buildEye(1);

    const whiskerGeo = new THREE.CylinderGeometry(0.0018, 0.001, 0.068, 4);
    whiskerGeo.rotateZ(Math.PI / 2);
    this.geometries.push(whiskerGeo);
    [-1, 1].forEach((side) => {
      for (let w = -1; w <= 1; w++) {
        const whisk = new THREE.Mesh(whiskerGeo, whiskerMat);
        whisk.position.set(side * 0.068, -0.022 + w * 0.009, 0.088);
        whisk.rotation.set(0, -side * 0.22, side * w * 0.14);
        head.add(whisk);
      }
    });

    const earGeo = new THREE.ConeGeometry(0.045, 0.096, 4);
    const earInnerGeo = new THREE.ConeGeometry(0.026, 0.062, 4);
    this.geometries.push(earGeo, earInnerGeo);

    const createEar = (side: -1 | 1) => {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.068, 0.086, 0.004);
      earPivot.rotation.set(0.14, -side * 0.26, -side * 0.28);

      const outer = new THREE.Mesh(earGeo, furMat);
      outer.position.y = 0.032;
      outer.castShadow = true;
      earPivot.add(outer);

      const inner = new THREE.Mesh(earInnerGeo, earMat);
      inner.position.set(0, 0.026, 0.015);
      earPivot.add(inner);

      head.add(earPivot);
      return earPivot;
    };

    const earL = createEar(-1);
    const earR = createEar(1);

    // 3. Two-Segment Articulated Legs
    const upperGeo = new THREE.CapsuleGeometry(0.028, 0.055, 4, 8);
    const lowerGeo = new THREE.CapsuleGeometry(0.022, 0.055, 4, 8);
    const pawGeo = new THREE.SphereGeometry(0.027, 8, 6);
    this.geometries.push(upperGeo, lowerGeo, pawGeo);

    const buildLeg = (parent: THREE.Group, lx: number, ly: number, lz: number): LegRig => {
      const hip = new THREE.Group();
      hip.position.set(lx, ly, lz);
      parent.add(hip);

      const upper = new THREE.Mesh(upperGeo, furMat);
      upper.position.y = -0.042;
      upper.castShadow = true;
      hip.add(upper);

      const knee = new THREE.Group();
      knee.position.set(0, -0.082, 0);
      hip.add(knee);

      const lower = new THREE.Mesh(lowerGeo, furMat);
      lower.position.y = -0.04;
      lower.castShadow = true;
      knee.add(lower);

      const paw = new THREE.Mesh(pawGeo, pawMat);
      paw.position.set(0, -0.082, 0.013);
      paw.scale.set(1.04, 0.66, 1.28);
      knee.add(paw);

      return { hip, knee };
    };

    const fl = buildLeg(spine, -0.058, -0.015, 0.185);
    const fr = buildLeg(spine, 0.058, -0.015, 0.185);
    const bl = buildLeg(pelvis, -0.064, -0.015, -0.02);
    const br = buildLeg(pelvis, 0.064, -0.015, -0.02);

    // 4. 3-Segment S-Curve Articulated Tail
    const tailSegGeo = new THREE.CapsuleGeometry(0.022, 0.09, 4, 8);
    const tailTipGeo = new THREE.CapsuleGeometry(0.020, 0.075, 4, 8);
    this.geometries.push(tailSegGeo, tailTipGeo);

    const tailSegs: THREE.Group[] = [];
    let parentObj: THREE.Group = pelvis;
    for (let s = 0; s < 3; s++) {
      const seg = new THREE.Group();
      if (s === 0) {
        seg.position.set(0, 0.045, -0.095);
      } else {
        seg.position.set(0, 0.105, 0);
      }
      const mesh = new THREE.Mesh(s === 2 ? tailTipGeo : tailSegGeo, s === 2 ? pawMat : furMat);
      mesh.position.y = 0.055;
      mesh.castShadow = true;
      seg.add(mesh);
      parentObj.add(seg);
      tailSegs.push(seg);
      parentObj = seg;
    }

    // 5. Soft Ground Contact Shadow
    const shadowGeo = new THREE.PlaneGeometry(0.46, 0.56);
    shadowGeo.rotateX(-Math.PI / 2);
    this.geometries.push(shadowGeo);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.materials.push(shadowMat);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.02;
    root.add(shadow);

    return {
      root,
      slopePivot,
      bodyCenter,
      spine,
      pelvis,
      neck,
      head,
      earL,
      earR,
      eyelidL,
      eyelidR,
      tailSegs,
      legs: { fl, fr, bl, br },
      shadow,
    };
  }

  private pickNewTarget(ai: CatAI, nextState: CatState, otherCat?: CatAI) {
    ai.state = nextState;
    if (nextState === 'sit') {
      ai.stateTimer = 2.6 + this.rng() * 2.8;
      return;
    }
    if (nextState === 'sleep') {
      ai.stateTimer = 4.5 + this.rng() * 3.8;
      return;
    }
    if (nextState === 'roll') {
      ai.stateTimer = 2.6 + this.rng() * 1.6;
      return;
    }
    if (nextState === 'stretch') {
      ai.stateTimer = 1.9 + this.rng() * 0.8;
      return;
    }
    if (nextState === 'crouch') {
      ai.stateTimer = 1.5 + this.rng() * 1.4;
      return;
    }

    ai.stateTimer = nextState === 'run' ? 2.4 + this.rng() * 2.0 : 4.0 + this.rng() * 3.8;

    const rMin = HUB_RADIUS + 0.90; // 1.96m (keeps chord well clear of vinyl hub)
    const rMax = DISC_RADIUS - 0.92; // 4.08m
    const curTheta = Math.atan2(ai.x, -ai.z);

    // Pick a target within ±90° around the ring so the cat naturally curves around the hub instead of cutting across it
    for (let attempt = 0; attempt < 8; attempt++) {
      const deltaTheta = (this.rng() < 0.5 ? -1 : 1) * (0.42 + this.rng() * 1.15);
      const theta = curTheta + deltaTheta;
      const r = Math.sqrt(this.rng() * (rMax * rMax - rMin * rMin) + rMin * rMin);
      const tx = Math.sin(theta) * r;
      const tz = -Math.cos(theta) * r;

      if (!otherCat || Math.hypot(tx - otherCat.x, tz - otherCat.z) > 0.95 || attempt === 7) {
        ai.targetX = tx;
        ai.targetZ = tz;
        return;
      }
    }
  }

  private shortestAngleDiff(from: number, to: number): number {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  private evalFelineLeg(phase: number, amp: number, isRun: number): { hip: number; knee: number } {
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const swingMask = Math.max(0, c);
    const hipAngle = s * amp;
    const kneeFlex = swingMask * (0.55 + isRun * 0.35) + Math.max(0, -s) * 0.14 + 0.08;
    return { hip: hipAngle, knee: kneeFlex };
  }

  public update(cycleProgress: number, delta: number, elapsed: number) {
    const dt = Math.min(delta, 0.045);
    const needle01 = ((cycleProgress % 1) + 1) % 1;
    let needleStep01 = needle01 - this.prevNeedle01;
    if (needleStep01 < -0.5) needleStep01 += 1;
    if (needleStep01 > 0.5) needleStep01 -= 1;
    this.prevNeedle01 = needle01;

    this.updateCat(this.whiteCat, this.blackCat.ai, cycleProgress, needle01, needleStep01, dt, elapsed);
    this.updateCat(this.blackCat, this.whiteCat.ai, cycleProgress, needle01, needleStep01, dt, elapsed);
  }

  private updateCat(
    cat: { rig: CatRig; ai: CatAI },
    otherAI: CatAI,
    cycleProgress: number,
    needle01: number,
    needleStep01: number,
    dt: number,
    elapsed: number
  ) {
    const { rig, ai } = cat;
    ai.leapCooldown = Math.max(0, ai.leapCooldown - dt);

    const catAngle01 = getAngle01(ai.x, ai.z);
    let angAhead = (catAngle01 - needle01 + 1) % 1;
    if (angAhead > 0.5) angAhead -= 1;

    const approachingClockwise = needleStep01 >= 0 && angAhead > -0.015 && angAhead < 0.048;
    const approachingCounter = needleStep01 < -0.002 && angAhead < 0.015 && angAhead > -0.048;
    const isNearNeedle = approachingClockwise || approachingCounter;

    if (isNearNeedle && !ai.needleWasNear && ai.leapCooldown <= 0) {
      ai.needleWasNear = true;
      ai.passToggle = !ai.passToggle;
      if (ai.passToggle && ai.state !== 'leap' && ai.state !== 'sleep' && ai.state !== 'roll') {
        ai.state = 'leap';
        ai.leapTime = 0;
        ai.leapDuration = 0.64;
        ai.leapCooldown = 1.5;
      }
    } else if (!isNearNeedle && Math.abs(angAhead) > 0.08) {
      ai.needleWasNear = false;
    }

    const duckActive = isNearNeedle && ai.state !== 'leap' && ai.state !== 'sleep' && ai.state !== 'roll' ? 1 : 0;
    ai.duckBlend += (duckActive - ai.duckBlend) * (1 - Math.exp(-8.0 * dt));

    let targetSpeed = 0;
    let leapHeight = 0;
    let leapNorm = 0;

    if (ai.state === 'leap') {
      ai.leapTime += dt;
      leapNorm = Math.min(1, ai.leapTime / ai.leapDuration);

      if (leapNorm < 0.14) {
        leapHeight = -0.03 * Math.sin((leapNorm / 0.14) * Math.PI);
        targetSpeed = 0.45;
      } else {
        const airT = (leapNorm - 0.14) / 0.86;
        leapHeight = Math.sin(airT * Math.PI) * 0.68;
        targetSpeed = 1.0;
      }

      if (leapNorm >= 1) {
        this.pickNewTarget(ai, this.rng() < 0.35 ? 'run' : 'walk', otherAI);
      }
    } else {
      ai.stateTimer -= dt;
      const distToTarget = Math.hypot(ai.targetX - ai.x, ai.targetZ - ai.z);
      const targetBlockedByRestingCat =
        distToTarget < 0.90 &&
        Math.hypot(otherAI.x - ai.x, otherAI.z - ai.z) < 0.75 &&
        otherAI.speed < 0.08;

      if (
        ai.stateTimer <= 0 ||
        ((ai.state === 'walk' || ai.state === 'run') && (distToTarget < 0.36 || targetBlockedByRestingCat))
      ) {
        const roll = this.rng();
        if (ai.state === 'sleep') {
          this.pickNewTarget(ai, 'stretch', otherAI);
        } else if (ai.state === 'stretch' || ai.state === 'roll') {
          this.pickNewTarget(ai, 'walk', otherAI);
        } else if (ai.state === 'crouch') {
          this.pickNewTarget(ai, 'run', otherAI);
        } else if (ai.state === 'sit') {
          if (roll < 0.32) this.pickNewTarget(ai, 'sleep', otherAI);
          else if (roll < 0.52) this.pickNewTarget(ai, 'roll', otherAI);
          else this.pickNewTarget(ai, 'walk', otherAI);
        } else {
          if (roll < 0.22) this.pickNewTarget(ai, 'sit', otherAI);
          else if (roll < 0.34) this.pickNewTarget(ai, 'roll', otherAI);
          else if (roll < 0.44) this.pickNewTarget(ai, 'sleep', otherAI);
          else if (roll < 0.54) this.pickNewTarget(ai, 'crouch', otherAI);
          else if (roll < 0.74) this.pickNewTarget(ai, 'run', otherAI);
          else this.pickNewTarget(ai, 'walk', otherAI);
        }
      }

      if (ai.state === 'walk') targetSpeed = 0.52;
      else if (ai.state === 'run') targetSpeed = 1.24;
      else targetSpeed = 0;
    }

    ai.speed += (targetSpeed - ai.speed) * (1 - Math.exp(-5.0 * dt));

    let rawTurnVel = 0;
    if (ai.speed > 0.04) {
      let dx = ai.targetX - ai.x;
      let dz = ai.targetZ - ai.z;
      const dLen = Math.hypot(dx, dz) || 1;
      dx /= dLen;
      dz /= dLen;

      // Smooth tangential avoidance around the other cat (fixed pass-side per cat so vectors never flip)
      const sepX = ai.x - otherAI.x;
      const sepZ = ai.z - otherAI.z;
      const sepDist = Math.hypot(sepX, sepZ);
      if (sepDist < 0.85 && sepDist > 0.001) {
        const push = Math.pow((0.85 - sepDist) / 0.85, 1.4) * 1.35;
        const nx = sepX / sepDist;
        const nz = sepZ / sepDist;
        const side = ai.seed > 1.5 ? 1 : -1;
        dx += (nx - nz * 0.55 * side) * push;
        dz += (nz + nx * 0.55 * side) * push;
      }

      // Smooth tangential keep-in steering near central vinyl hub or outer rim (no per-frame target re-pick!)
      const rNow = Math.hypot(ai.x, ai.z);
      if (rNow > 0.001) {
        const rx = ai.x / rNow;
        const rz = ai.z / rNow;
        const orbitSign = ai.seed > 1.5 ? 1 : -1;
        if (rNow < HUB_RADIUS + 0.75) {
          const hubPush = ((HUB_RADIUS + 0.75 - rNow) / 0.75) * 2.2;
          dx += (rx - rz * 0.65 * orbitSign) * hubPush;
          dz += (rz + rx * 0.65 * orbitSign) * hubPush;
        } else if (rNow > DISC_RADIUS - 0.75) {
          const rimPush = ((rNow - (DISC_RADIUS - 0.75)) / 0.75) * 2.2;
          dx += (-rx - rz * 0.5 * orbitSign) * rimPush;
          dz += (-rz + rx * 0.5 * orbitSign) * rimPush;
        }
      }

      const desiredHeading = Math.atan2(dx, dz);
      const angleDiff = this.shortestAngleDiff(ai.heading, desiredHeading);
      const maxTurn = (ai.state === 'run' ? 2.8 : 2.0) * dt;
      const desiredStep = angleDiff * (1 - Math.exp(-5.0 * dt));
      const stepTurn = THREE.MathUtils.clamp(desiredStep, -maxTurn, maxTurn);
      ai.heading += stepTurn;
      rawTurnVel = stepTurn / Math.max(0.001, dt);

      ai.x += Math.sin(ai.heading) * ai.speed * dt;
      ai.z += Math.cos(ai.heading) * ai.speed * dt;

      const rAfter = Math.hypot(ai.x, ai.z);
      if (rAfter < HUB_RADIUS + 0.44) {
        const s = (HUB_RADIUS + 0.44) / Math.max(0.01, rAfter);
        ai.x *= s;
        ai.z *= s;
      } else if (rAfter > DISC_RADIUS - 0.48) {
        const s = (DISC_RADIUS - 0.48) / rAfter;
        ai.x *= s;
        ai.z *= s;
      }
    } else if (ai.state === 'crouch') {
      const toOther = Math.atan2(otherAI.x - ai.x, otherAI.z - ai.z);
      const diff = this.shortestAngleDiff(ai.heading, toOther);
      ai.heading += THREE.MathUtils.clamp(diff * (1 - Math.exp(-4.0 * dt)), -1.8 * dt, 1.8 * dt);
    }

    ai.turnVel += (rawTurnVel - ai.turnVel) * (1 - Math.exp(-7.5 * dt));
    const targetBank = THREE.MathUtils.clamp(-ai.turnVel * 0.038 * (ai.speed / 1.3), -0.13, 0.13);
    ai.bankRoll += (targetBank - ai.bankRoll) * (1 - Math.exp(-5.0 * dt));

    const sw = evaluateSeasonAtAngle(getAngle01(ai.x, ai.z), cycleProgress);
    const groundY = getTerrainHeight(ai.x, ai.z) + sw.winter * 0.08;

    const fwdX = Math.sin(ai.heading);
    const fwdZ = Math.cos(ai.heading);
    const rightX = Math.cos(ai.heading);
    const rightZ = -Math.sin(ai.heading);

    const hF = getTerrainHeight(ai.x + fwdX * 0.18, ai.z + fwdZ * 0.18);
    const hB = getTerrainHeight(ai.x - fwdX * 0.18, ai.z - fwdZ * 0.18);
    const hL = getTerrainHeight(ai.x - rightX * 0.14, ai.z - rightZ * 0.14);
    const hR = getTerrainHeight(ai.x + rightX * 0.14, ai.z + rightZ * 0.14);

    const targetPitch = ai.state === 'leap' ? 0 : THREE.MathUtils.clamp(-Math.atan2(hF - hB, 0.36), -0.28, 0.28);
    const targetSlopeRoll = ai.state === 'leap' ? 0 : THREE.MathUtils.clamp(Math.atan2(hL - hR, 0.28), -0.20, 0.20);

    ai.slopePitch += (targetPitch - ai.slopePitch) * (1 - Math.exp(-6.0 * dt));
    ai.slopeRoll += (targetSlopeRoll - ai.slopeRoll) * (1 - Math.exp(-6.0 * dt));

    rig.root.position.set(ai.x, groundY, ai.z);
    rig.root.rotation.y = ai.heading;
    rig.slopePivot.rotation.set(ai.slopePitch, 0, ai.slopeRoll + ai.bankRoll);

    const dampRate = 1 - Math.exp(-5.5 * dt);
    ai.sitBlend += ((ai.state === 'sit' ? 1 : 0) - ai.sitBlend) * dampRate;
    ai.crouchBlend += ((ai.state === 'crouch' ? 1 : 0) - ai.crouchBlend) * dampRate;
    ai.sleepBlend += ((ai.state === 'sleep' ? 1 : 0) - ai.sleepBlend) * dampRate;
    ai.rollBlend += ((ai.state === 'roll' ? 1 : 0) - ai.rollBlend) * dampRate;
    ai.stretchBlend += ((ai.state === 'stretch' ? 1 : 0) - ai.stretchBlend) * dampRate;

    const strideFreq = ai.state === 'run' ? 9.2 : 10.8;
    ai.gaitPhase += dt * ai.speed * strideFreq;

    const { fl, fr, bl, br } = rig.legs;

    if (ai.state === 'leap') {
      rig.bodyCenter.position.set(0, 0.175 + leapHeight, 0);
      rig.bodyCenter.rotation.set(0, 0, 0);

      if (leapNorm < 0.14) {
        const c = leapNorm / 0.14;
        rig.pelvis.rotation.set(0.2 * c, 0, 0);
        rig.spine.rotation.set(0.15 * c, 0, 0);
        fl.hip.rotation.x = -0.38 * c;
        fr.hip.rotation.x = -0.38 * c;
        fl.knee.rotation.x = 0.72 * c;
        fr.knee.rotation.x = 0.72 * c;
        bl.hip.rotation.x = -0.58 * c;
        br.hip.rotation.x = -0.58 * c;
        bl.knee.rotation.x = 0.95 * c;
        br.knee.rotation.x = 0.95 * c;
      } else {
        const airT = (leapNorm - 0.14) / 0.86;
        const pitch = Math.cos(airT * Math.PI) * -0.46;
        rig.pelvis.rotation.set(pitch, 0, 0);
        rig.spine.rotation.set(-Math.sin(airT * Math.PI) * 0.18, 0, 0);

        const frontReach = -0.88 + airT * 0.58;
        fl.hip.rotation.x = frontReach;
        fr.hip.rotation.x = frontReach - 0.12;
        fl.knee.rotation.x = 0.45 * (1 - airT);
        fr.knee.rotation.x = 0.5 * (1 - airT);

        const backExtend = 0.82 - airT * 0.98;
        bl.hip.rotation.x = backExtend;
        br.hip.rotation.x = backExtend + 0.1;
        bl.knee.rotation.x = 0.25 + airT * 0.48;
        br.knee.rotation.x = 0.25 + airT * 0.48;
      }

      rig.neck.rotation.set(-0.24, 0, 0);
      rig.head.rotation.set(0.16, 0, 0);
    } else {
      const isRun = THREE.MathUtils.smoothstep(ai.speed, 0.72, 1.25);
      const moveWeight = THREE.MathUtils.clamp(ai.speed / 0.45, 0, 1);

      const p = ai.gaitPhase;
      const phaseFL = THREE.MathUtils.lerp(p + 1.55, p + 2.85, isRun);
      const phaseFR = THREE.MathUtils.lerp(p + 4.70, p + 3.22, isRun);
      const phaseBL = THREE.MathUtils.lerp(p + 0.00, p + 0.00, isRun);
      const phaseBR = THREE.MathUtils.lerp(p + 3.14, p + 0.36, isRun);

      const strideAmp = THREE.MathUtils.lerp(0.35, 0.55, isRun) * moveWeight;
      const flPose = this.evalFelineLeg(phaseFL, strideAmp, isRun);
      const frPose = this.evalFelineLeg(phaseFR, strideAmp, isRun);
      const blPose = this.evalFelineLeg(phaseBL, strideAmp, isRun);
      const brPose = this.evalFelineLeg(phaseBR, strideAmp, isRun);

      const walkBob = (1 - Math.cos(p * 2)) * 0.005;
      const gallopBob = Math.max(0, Math.sin(p)) * 0.034;
      const bob = THREE.MathUtils.lerp(walkBob, gallopBob, isRun) * moveWeight;
      const breath = Math.sin(elapsed * 2.1 + ai.seed) * 0.0045 * (1 - moveWeight);

      let bodyY = 0.175 + bob + breath;
      bodyY = THREE.MathUtils.lerp(bodyY, 0.125 + breath, ai.sitBlend);
      bodyY = THREE.MathUtils.lerp(bodyY, 0.115 + breath, ai.crouchBlend);
      bodyY = THREE.MathUtils.lerp(bodyY, 0.088 + breath * 1.4, ai.sleepBlend);
      bodyY = THREE.MathUtils.lerp(bodyY, 0.110, ai.rollBlend);
      bodyY = THREE.MathUtils.lerp(bodyY, 0.165, ai.stretchBlend);
      bodyY = THREE.MathUtils.lerp(bodyY, 0.118, ai.duckBlend);
      rig.bodyCenter.position.y = bodyY;

      const rollAngle = Math.sin(elapsed * 2.2 + ai.seed) * 0.35 + 2.25;
      rig.bodyCenter.rotation.z = ai.rollBlend * rollAngle;
      rig.bodyCenter.rotation.y = ai.sleepBlend * 0.45;

      rig.spine.scale.set(1 + breath * 3.5, 1 + breath * 4.5, 1);

      const gallopFlex = Math.cos(p) * 0.13 * isRun * moveWeight;
      let pelvisPitch = THREE.MathUtils.lerp(gallopFlex, -0.52, ai.sitBlend);
      pelvisPitch = THREE.MathUtils.lerp(pelvisPitch, 0.10, Math.max(ai.crouchBlend, ai.duckBlend));
      pelvisPitch = THREE.MathUtils.lerp(pelvisPitch, 0.12, ai.sleepBlend);
      pelvisPitch = THREE.MathUtils.lerp(pelvisPitch, 0.36, ai.stretchBlend);

      let spinePitch = THREE.MathUtils.lerp(-gallopFlex * 0.75, 0.30, ai.sitBlend);
      spinePitch = THREE.MathUtils.lerp(spinePitch, 0.12, Math.max(ai.crouchBlend, ai.duckBlend));
      spinePitch = THREE.MathUtils.lerp(spinePitch, 0.18, ai.sleepBlend);
      spinePitch = THREE.MathUtils.lerp(spinePitch, -0.38, ai.stretchBlend);

      rig.pelvis.rotation.set(pelvisPitch, ai.sleepBlend * 0.35, 0);
      rig.spine.rotation.set(spinePitch, ai.sleepBlend * 0.42, Math.sin(p) * 0.028 * moveWeight);

      const relYaw = this.shortestAngleDiff(ai.heading, Math.atan2(otherAI.x - ai.x, otherAI.z - ai.z));
      const lookAtOther = THREE.MathUtils.clamp(relYaw, -0.52, 0.52) * Math.max(ai.sitBlend, ai.crouchBlend);
      const idleLook = Math.sin(elapsed * 1.05 + ai.seed) * 0.14 * ai.sitBlend;
      const sniffDip = Math.max(0, Math.sin(elapsed * 0.65 + ai.seed)) * 0.15 * ai.sitBlend;
      const headTurnIntoCurve = THREE.MathUtils.clamp(-ai.turnVel * 0.055, -0.16, 0.16) * moveWeight;

      let neckPitch = THREE.MathUtils.lerp(0.10 - bob * 1.2, 0.22 + sniffDip, ai.sitBlend) - ai.duckBlend * 0.18;
      neckPitch = THREE.MathUtils.lerp(neckPitch, 0.68, ai.sleepBlend);
      neckPitch = THREE.MathUtils.lerp(neckPitch, -0.22, ai.rollBlend);
      neckPitch = THREE.MathUtils.lerp(neckPitch, -0.28, ai.stretchBlend);

      let headPitch = THREE.MathUtils.lerp(-0.10 + bob * 1.2, -0.04 + sniffDip * 0.8, ai.sitBlend) - ai.duckBlend * 0.28;
      headPitch = THREE.MathUtils.lerp(headPitch, 0.32, ai.sleepBlend);
      headPitch = THREE.MathUtils.lerp(headPitch, 0.15, ai.stretchBlend);

      rig.neck.rotation.set(neckPitch, ai.sleepBlend * 0.38, 0);
      rig.head.rotation.set(
        headPitch,
        lookAtOther + idleLook + headTurnIntoCurve + ai.sleepBlend * 0.25,
        Math.sin(elapsed * 0.8 + ai.seed * 2) * 0.12 * ai.sitBlend + ai.rollBlend * Math.sin(elapsed * 2.5) * 0.18
      );

      const knead = Math.sin(elapsed * 3.0 + ai.seed) * 0.22;

      const applyLeg = (
        leg: LegRig,
        loco: { hip: number; knee: number },
        sit: [number, number],
        crouch: [number, number],
        sleep: [number, number],
        rollPose: [number, number],
        stretchPose: [number, number]
      ) => {
        let h = THREE.MathUtils.lerp(loco.hip, sit[0], ai.sitBlend);
        let k = THREE.MathUtils.lerp(loco.knee, sit[1], ai.sitBlend);
        h = THREE.MathUtils.lerp(h, crouch[0], ai.crouchBlend);
        k = THREE.MathUtils.lerp(k, crouch[1], ai.crouchBlend);
        h = THREE.MathUtils.lerp(h, sleep[0], ai.sleepBlend);
        k = THREE.MathUtils.lerp(k, sleep[1], ai.sleepBlend);
        h = THREE.MathUtils.lerp(h, rollPose[0], ai.rollBlend);
        k = THREE.MathUtils.lerp(k, rollPose[1], ai.rollBlend);
        h = THREE.MathUtils.lerp(h, stretchPose[0], ai.stretchBlend);
        k = THREE.MathUtils.lerp(k, stretchPose[1], ai.stretchBlend);
        leg.hip.rotation.x = h;
        leg.knee.rotation.x = k;
      };

      applyLeg(fl, flPose, [0.24, 0.04], [-0.45, 0.95], [-1.05, 1.45], [-0.85 + knead, 1.05], [-0.92, 0.08]);
      applyLeg(fr, frPose, [0.24, 0.04], [-0.45, 0.95], [-1.05, 1.45], [-0.85 - knead, 1.05], [-0.92, 0.08]);
      applyLeg(bl, blPose, [-0.88, 1.48], [-0.65, 1.25], [-0.95, 1.55], [-0.45 - knead * 0.6, 0.85], [0.24, 0.12]);
      applyLeg(br, brPose, [-0.88, 1.48], [-0.65, 1.25], [-0.95, 1.55], [-0.45 + knead * 0.6, 0.85], [0.24, 0.12]);
    }

    ai.blinkTimer -= dt;
    let blinkClose = 0;
    if (ai.blinkTimer < 0) {
      blinkClose = Math.sin((-ai.blinkTimer / 0.16) * Math.PI);
      if (ai.blinkTimer < -0.16) {
        ai.blinkTimer = 2.6 + this.rng() * 4.0;
      }
    }
    const eyeClose = Math.max(ai.sleepBlend, blinkClose);
    const lidRot = THREE.MathUtils.lerp(-Math.PI * 0.52, 0.02, eyeClose);
    rig.eyelidL.rotation.x = lidRot;
    rig.eyelidR.rotation.x = lidRot;

    const tailSpeed = ai.state === 'crouch' ? 7.2 : ai.state === 'sleep' ? 0.9 : ai.state === 'run' ? 6.0 : 3.2;
    let tailBasePitch = ai.state === 'leap' ? -0.95 : THREE.MathUtils.lerp(-0.42, -1.05, ai.sitBlend);
    tailBasePitch = THREE.MathUtils.lerp(tailBasePitch, -1.35, ai.sleepBlend);
    tailBasePitch = THREE.MathUtils.lerp(tailBasePitch, -0.25, ai.stretchBlend);

    rig.tailSegs.forEach((seg, idx) => {
      const waveAmp = ai.state === 'sleep' ? 0.05 : ai.state === 'crouch' ? 0.12 + idx * 0.16 : 0.18 + idx * 0.08;
      const wave = Math.sin(elapsed * tailSpeed - idx * 0.78 + ai.seed) * waveAmp;
      if (idx === 0) {
        seg.rotation.x = tailBasePitch;
        seg.rotation.z = wave * 0.8 + ai.sitBlend * 0.35 + ai.sleepBlend * 0.75;
      } else {
        seg.rotation.x = 0.25 + ai.sleepBlend * 0.32 + Math.cos(elapsed * tailSpeed * 0.7 - idx + ai.seed) * 0.12;
        seg.rotation.z = wave + ai.sleepBlend * 0.48;
      }
    });

    ai.earTwitchTimer -= dt;
    let twitch = 0;
    if (ai.earTwitchTimer < 0) {
      twitch = Math.sin(ai.earTwitchTimer * 22) * 0.14;
      if (ai.earTwitchTimer < -0.22) {
        ai.earTwitchTimer = 2.4 + this.rng() * 4.5;
      }
    }
    rig.earL.rotation.z = 0.28 + twitch;
    rig.earR.rotation.z = -0.28 - (ai.seed > 1.5 ? twitch : 0);

    const airRatio = Math.max(0, leapHeight);
    rig.shadow.scale.setScalar(Math.max(0.45, 1.0 - airRatio * 0.75));
    (rig.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.18, 0.65 - airRatio * 0.62);
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.shadowTex.dispose();
  }
}
