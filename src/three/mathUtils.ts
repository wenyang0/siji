/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';

export const DISC_RADIUS = 5.0;
export const HUB_RADIUS = 1.06;

// Reusable scratch objects to prevent per-frame GC allocation
export const _vec3A = new THREE.Vector3();
export const _vec3B = new THREE.Vector3();
export const _vec3C = new THREE.Vector3();
export const _mat4 = new THREE.Matrix4();
export const _quat = new THREE.Quaternion();
export const _colorA = new THREE.Color();
export const _colorB = new THREE.Color();

/**
 * Deterministic pseudo-random generator (Mulberry32)
 */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Normalized clockwise polar angle [0, 1) around the disc.
 * 0.0 = 12 o'clock (-Z), 0.25 = 3 o'clock (+X), 0.5 = 6 o'clock (+Z), 0.75 = 9 o'clock (-X).
 */
export function getAngle01(x: number, z: number): number {
  const rad = Math.atan2(x, -z);
  const norm = rad / (Math.PI * 2);
  return ((norm % 1) + 1) % 1;
}

/**
 * Smooth rolling hills height on the miniature planet disc.
 * Tapers smoothly down near the inner vinyl hub (r ~ 1.06) and outer bevel rim (r ~ 5.0).
 */
export function getTerrainHeight(x: number, z: number): number {
  const r = Math.sqrt(x * x + z * z);
  if (r <= HUB_RADIUS) return 0.02;

  // Smooth fade at inner hub & outer edge
  const innerFade = THREE.MathUtils.smoothstep(r, HUB_RADIUS, HUB_RADIUS + 0.55);
  const outerFade = 1.0 - THREE.MathUtils.smoothstep(r, DISC_RADIUS - 0.55, DISC_RADIUS);
  const mask = innerFade * outerFade;

  // Multi-octave organic gentle mounds (matching the gentle bump visible in the video)
  const h1 = Math.sin(x * 0.65 + 0.4) * Math.cos(z * 0.55 - 0.3) * 0.22;
  const h2 = Math.sin(x * 1.15 - z * 0.95 + 1.2) * 0.11;
  const h3 = Math.cos(r * 1.35 + Math.atan2(z, x) * 2.0) * 0.08;

  // Prominent gentle hillock near top-right / 2 o'clock (like the bump in the video!)
  const dx = x - 2.3;
  const dz = z + 1.4;
  const mound = Math.exp(-(dx * dx + dz * dz) * 0.42) * 0.34;

  const raw = 0.04 + (h1 + h2 + h3 + 0.14) * 0.55 + mound;
  return Math.max(0.015, raw * mask);
}

/**
 * Evaluates which season weight [0..3] applies at polar angle angle01 given cycleProgress.
 * Returns { prevSeason, curSeason, blend, beamGlow, snowAmount, autumnAmount, springAmount, summerAmount }
 */
export function evaluateSeasonAtAngle(angle01: number, cycleProgress: number) {
  const wrapped = ((cycleProgress % 4) + 4) % 4;
  const curSeason = Math.floor(wrapped) % 4;
  const prevSeason = (curSeason + 3) % 4;
  const sweepFrac = wrapped - Math.floor(wrapped);

  // Smooth transition across the sweeping needle
  const diff = sweepFrac - angle01;
  const blend = THREE.MathUtils.smoothstep(diff, -0.016, 0.008);

  // Shortest circular distance to needle for glow/gust
  const circDist = Math.abs((((sweepFrac - angle01 + 0.5) % 1) + 1) % 1 - 0.5);
  const beamGlow = Math.exp(-circDist * 55.0);

  const weights = [0, 0, 0, 0];
  weights[prevSeason] += 1 - blend;
  weights[curSeason] += blend;

  return {
    prevSeason,
    curSeason,
    blend,
    beamGlow,
    spring: weights[0],
    summer: weights[1],
    autumn: weights[2],
    winter: weights[3],
  };
}
