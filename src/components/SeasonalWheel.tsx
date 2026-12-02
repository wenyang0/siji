/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { SEASONS, SeasonMeta, getSeasonFromProgress } from '../types';

interface WheelSpark {
  angle: number; // radians from 12 o'clock clockwise
  radius: number; // px from center
  va: number; // angular velocity (rad/s)
  vr: number; // radial velocity (px/s)
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface SeasonalWheelProps {
  cycleProgress: number;
  onSelectSeason: (seasonIndex: number) => void;
  onScrubProgress: (nextProgress: number, immediate: boolean) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

export const SeasonalWheel: React.FC<SeasonalWheelProps> = ({
  cycleProgress,
  onSelectSeason,
  onScrubProgress,
  onDragStateChange,
}) => {
  const wheelRef = useRef<HTMLDivElement>(null);
  const sparkCanvasRef = useRef<HTMLCanvasElement>(null);
  const sparksRef = useRef<WheelSpark[]>([]);
  const lastProgressRef = useRef<number>(cycleProgress);
  const lastEmitTimeRef = useRef<number>(0);
  const [isDragging, setIsDragging] = useState(false);

  const activeSeason: SeasonMeta = getSeasonFromProgress(cycleProgress);
  const normalized4 = ((cycleProgress % 4) + 4) % 4;
  const wheelAngleDeg = (normalized4 / 4) * 360;

  const spawnOrbitalSparks = (angleDeg: number, count: number, colorHex: string, burstSpread = 1.0) => {
    const canvas = sparkCanvasRef.current;
    if (!canvas) return;
    const baseAngle = ((angleDeg - 90) * Math.PI) / 180;
    const ringRadius = canvas.width * 0.295; // aligns cleanly with SVG r=45 ring inside 180px canvas

    for (let i = 0; i < count; i++) {
      const aOffset = (Math.random() - 0.5) * 0.16 * burstSpread;
      const rOffset = (Math.random() - 0.5) * 4.5 * burstSpread;
      sparksRef.current.push({
        angle: baseAngle + aOffset,
        radius: ringRadius + rOffset,
        // Trail softly backward along the orbital ring with delicate outward drift
        va: -(0.35 + Math.random() * 0.55) * burstSpread,
        vr: (Math.random() - 0.35) * 8.0 * burstSpread,
        life: 1,
        maxLife: 0.48 + Math.random() * 0.35,
        size: 0.9 + Math.random() * 1.15,
        color: Math.random() < 0.35 ? '#fef3c7' : colorHex,
      });
    }

    if (sparksRef.current.length > 72) {
      sparksRef.current.splice(0, sparksRef.current.length - 72);
    }
  };

  // Controlled orbital stardust emission synchronized with wheel motion
  useEffect(() => {
    const now = performance.now();
    const delta = Math.abs(cycleProgress - lastProgressRef.current);
    lastProgressRef.current = cycleProgress;

    if (isDragging && delta > 0.004 && now - lastEmitTimeRef.current > 24) {
      lastEmitTimeRef.current = now;
      spawnOrbitalSparks(wheelAngleDeg, 3, activeSeason.accentHex, 1.15);
    } else if (!isDragging && delta > 0.008 && now - lastEmitTimeRef.current > 110) {
      lastEmitTimeRef.current = now;
      spawnOrbitalSparks(wheelAngleDeg, 1, activeSeason.accentHex, 0.55);
    }
  }, [cycleProgress, wheelAngleDeg, isDragging, activeSeason.accentHex]);

  // Smooth orbital particle render loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const canvas = sparkCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const cx = canvas.width / 2;
          const cy = canvas.height / 2;
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          const list = sparksRef.current;
          for (let i = list.length - 1; i >= 0; i--) {
            const p = list[i];
            p.life -= dt / p.maxLife;
            if (p.life <= 0) {
              list.splice(i, 1);
              continue;
            }

            p.angle += p.va * dt;
            p.radius += p.vr * dt;

            const px = cx + Math.cos(p.angle) * p.radius;
            const py = cy + Math.sin(p.angle) * p.radius;
            const alpha = p.life * p.life;

            // Delicate outer soft glow + crisp pinpoint core (no blurry blobs)
            ctx.globalAlpha = alpha * 0.35;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(px, py, p.size * 2.1, 0, Math.PI * 2);
            ctx.fill();

            ctx.globalAlpha = alpha * 0.95;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(px, py, p.size * 0.72, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const getPointerAngle04 = (clientX: number, clientY: number): number | null => {
    const el = wheelRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rad = Math.atan2(clientX - cx, -(clientY - cy));
    const norm01 = ((rad / (Math.PI * 2)) % 1 + 1) % 1;
    return norm01 * 4;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    onDragStateChange?.(true);
    const p = getPointerAngle04(e.clientX, e.clientY);
    if (p !== null) {
      onScrubProgress(p, true);
      spawnOrbitalSparks((p / 4) * 360, 5, activeSeason.accentHex, 1.25);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const p = getPointerAngle04(e.clientX, e.clientY);
    if (p !== null) {
      onScrubProgress(p, true);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!isDragging) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    setIsDragging(false);
    onDragStateChange?.(false);
  };

  return (
    <div className="flex items-center justify-between sm:justify-start gap-3 sm:gap-5 w-full sm:w-auto">
      {/* Rotatable Circular Astrolabe Wheel with Orbital Particle Overlay */}
      <div
        ref={wheelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative w-24 h-24 sm:w-32 sm:h-32 shrink-0 select-none cursor-grab active:cursor-grabbing touch-none"
        title="拖拽旋转季节轮盘，实时控制星球四季指针"
      >
        <canvas
          ref={sparkCanvasRef}
          width={180}
          height={180}
          className="absolute -inset-5 sm:-inset-6 w-[calc(100%+2.5rem)] sm:w-[calc(100%+3rem)] h-[calc(100%+2.5rem)] sm:h-[calc(100%+3rem)] pointer-events-none z-20"
        />

        <svg viewBox="0 0 120 120" className="w-full h-full overflow-visible">
          {/* Outer dark vinyl dial bezel */}
          <circle cx="60" cy="60" r="56" fill="#080b14" stroke="rgba(255,255,255,0.14)" strokeWidth="1.1" />
          <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="0.7" />

          {/* 12 crisp clock ticks around bezel */}
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i / 12) * Math.PI * 2;
            const x1 = 60 + Math.sin(a) * 51;
            const y1 = 60 - Math.cos(a) * 51;
            const x2 = 60 + Math.sin(a) * 54.5;
            const y2 = 60 - Math.cos(a) * 54.5;
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={i % 3 === 0 ? 'rgba(251, 191, 36, 0.55)' : 'rgba(148, 163, 184, 0.25)'}
                strokeWidth={i % 3 === 0 ? '1.3' : '0.8'}
                strokeLinecap="round"
              />
            );
          })}

          {/* 4 Season Quadrant Arcs */}
          {SEASONS.map((s, idx) => {
            const startDeg = idx * 90 - 88;
            const endDeg = startDeg + 82;
            const rArc = 44;
            const startRad = (startDeg * Math.PI) / 180;
            const endRad = (endDeg * Math.PI) / 180;
            const x1 = 60 + Math.cos(startRad) * rArc;
            const y1 = 60 + Math.sin(startRad) * rArc;
            const x2 = 60 + Math.cos(endRad) * rArc;
            const y2 = 60 + Math.sin(endRad) * rArc;
            const isActive = activeSeason.id === s.id;

            const midRad = (((startDeg + endDeg) / 2) * Math.PI) / 180;
            const lx = 60 + Math.cos(midRad) * 32;
            const ly = 60 + Math.sin(midRad) * 32;

            return (
              <g key={s.id}>
                <path
                  d={`M ${x1} ${y1} A ${rArc} ${rArc} 0 0 1 ${x2} ${y2}`}
                  fill="none"
                  stroke={s.accentHex}
                  strokeWidth={isActive ? 5.2 : 3.0}
                  strokeLinecap="round"
                  opacity={isActive ? 0.95 : 0.34}
                  className="transition-opacity duration-200"
                />
                <text
                  x={lx}
                  y={ly + 3.5}
                  textAnchor="middle"
                  fill={isActive ? '#ffffff' : '#94a3b8'}
                  fontSize="10"
                  fontWeight={isActive ? '700' : '500'}
                  className="pointer-events-none"
                >
                  {s.shortName}
                </text>
              </g>
            );
          })}

          {/* Inner Vinyl Hub */}
          <circle cx="60" cy="60" r="18.5" fill="#04060c" stroke="rgba(255,255,255,0.20)" strokeWidth="1" />
          <circle cx="60" cy="60" r="13.5" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="0.6" />

          {/* Rotating Golden Pointer Hand */}
          <g transform={`rotate(${wheelAngleDeg} 60 60)`}>
            <line
              x1="60"
              y1="60"
              x2="60"
              y2="13"
              stroke="#fbbf24"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <circle cx="60" cy="13" r="3.0" fill="#fef08a" />
            <circle cx="60" cy="60" r="3.6" fill="#eab308" />
          </g>
        </svg>
      </div>

      {/* Season Quick Buttons */}
      <div className="grid grid-cols-2 gap-1.5 sm:gap-2 flex-1 sm:flex-initial">
        {SEASONS.map((s) => {
          const isActive = activeSeason.id === s.id;
          return (
            <button
              key={s.id}
              onClick={() => {
                onSelectSeason(s.index);
                spawnOrbitalSparks((s.index / 4) * 360 + 45, 7, s.accentHex, 1.3);
              }}
              className={`px-2.5 py-2 sm:px-3 sm:py-2 rounded-xl text-left transition-all cursor-pointer border whitespace-nowrap ${
                isActive
                  ? 'bg-white/15 border-white/30 text-white shadow-sm'
                  : 'bg-white/4 border-white/8 text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: s.accentHex }}
                />
                <span className="text-xs font-semibold">{s.shortName}</span>
                <span className="text-[11px] text-slate-400 hidden sm:inline">{s.subtitle}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
