/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getSeasonFromProgress } from './types';
import { FourSeasonsCanvas, FourSeasonsCanvasHandle } from './components/FourSeasonsCanvas';
import { TopBar } from './components/TopBar';
import { ControlDock } from './components/ControlDock';
import { ArchitectureModal } from './components/ArchitectureModal';

const SPEEDS = [0.6, 1.0, 1.8, 3.0];

export default function App() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<FourSeasonsCanvasHandle>(null);

  const [cycleProgress, setCycleProgress] = useState(0.16);
  const [autoPlay, setAutoPlay] = useState(true);
  const [speedIdx, setSpeedIdx] = useState(1);
  const [particlesActive, setParticlesActive] = useState(true);
  const [audioActive, setAudioActive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isArchOpen, setIsArchOpen] = useState(false);

  const activeSeason = getSeasonFromProgress(cycleProgress);
  const speedMultiplier = SPEEDS[speedIdx];

  const handleToggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Gentle procedural Web Audio breeze ambience
  useEffect(() => {
    if (!audioActive) return;
    let ctx: AudioContext | null = null;
    let noise: AudioBufferSourceNode | null = null;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AudioCtx();
      const bufferSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      // Soft pink-ish noise
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2) * 0.45;
      }

      noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = activeSeason.id === 'winter' ? 420 : 680;

      const gain = ctx.createGain();
      gain.gain.value = 0.06;

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start();
    } catch {
      // Ignore if audio blocked by browser policy
    }

    return () => {
      try {
        noise?.stop();
        ctx?.close();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [audioActive, activeSeason.id]);

  const handleSelectSeason = useCallback((seasonIndex: number) => {
    canvasRef.current?.jumpToSeason(seasonIndex);
  }, []);

  const handleScrubProgress = useCallback((nextProgress: number, immediate: boolean) => {
    setCycleProgress(nextProgress);
    canvasRef.current?.scrubToProgress(nextProgress, immediate);
  }, []);

  const sweepPercent = Math.round((((cycleProgress % 1) + 1) % 1) * 100);

  return (
    <div
      ref={rootRef}
      className="relative w-screen h-screen overflow-hidden bg-[#040711] select-none"
    >
      {/* Top Navigation */}
      <TopBar
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onResetCamera={() => canvasRef.current?.resetCamera()}
        onOpenArchitecture={() => setIsArchOpen(true)}
      />

      {/* Full-Viewport 3D Planet Scene */}
      <FourSeasonsCanvas
        ref={canvasRef}
        autoPlay={autoPlay}
        speedMultiplier={speedMultiplier}
        particlesActive={particlesActive}
        onCycleUpdate={setCycleProgress}
      />

      {/* Unobtrusive Top-Left Editorial Season Readout (zero pill clutter, pointer-events-none) */}
      <div className="pointer-events-none fixed top-13 sm:top-20 left-3.5 sm:left-7 right-3.5 sm:right-auto z-20 sm:max-w-xs">
        <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-400 font-mono tabular-nums">
          <span style={{ color: activeSeason.accentHex }}>{activeSeason.subtitle}</span>
          <span aria-hidden="true">·</span>
          <span>轮转 {sweepPercent}%</span>
        </div>
        <h1 className="mt-0.5 sm:mt-1 text-base sm:text-2xl font-semibold tracking-tight text-white">
          {activeSeason.name}
        </h1>
        <p className="hidden sm:block mt-1.5 text-xs text-slate-300/90 leading-relaxed">
          {activeSeason.description}
        </p>
      </div>

      {/* Collapsible Bottom Control Dock with Interactive Seasonal Wheel */}
      <ControlDock
        cycleProgress={cycleProgress}
        autoPlay={autoPlay}
        onToggleAutoPlay={() => setAutoPlay((v) => !v)}
        speedMultiplier={speedMultiplier}
        onCycleSpeed={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
        particlesActive={particlesActive}
        onToggleParticles={() => setParticlesActive((v) => !v)}
        audioActive={audioActive}
        onToggleAudio={() => setAudioActive((v) => !v)}
        onSelectSeason={handleSelectSeason}
        onScrubProgress={handleScrubProgress}
      />

      {/* Modular Code Architecture Modal */}
      <ArchitectureModal isOpen={isArchOpen} onClose={() => setIsArchOpen(false)} />
    </div>
  );
}
