/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { SeasonalPlanetEngine } from '../three/SeasonalPlanetEngine';

export interface FourSeasonsCanvasHandle {
  jumpToSeason: (seasonIndex: number) => void;
  scrubToProgress: (progress: number, immediate?: boolean) => void;
  resetCamera: () => void;
}

interface FourSeasonsCanvasProps {
  autoPlay: boolean;
  speedMultiplier: number;
  particlesActive: boolean;
  onCycleUpdate: (progress: number) => void;
}

export const FourSeasonsCanvas = forwardRef<FourSeasonsCanvasHandle, FourSeasonsCanvasProps>(
  ({ autoPlay, speedMultiplier, particlesActive, onCycleUpdate }, ref) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const engineRef = useRef<SeasonalPlanetEngine | null>(null);
    const onCycleUpdateRef = useRef(onCycleUpdate);
    onCycleUpdateRef.current = onCycleUpdate;

    useEffect(() => {
      if (!mountRef.current) return;
      const engine = new SeasonalPlanetEngine(mountRef.current, {
        onCycleUpdate: (p) => onCycleUpdateRef.current(p),
      });
      engineRef.current = engine;

      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    }, []);

    useEffect(() => {
      engineRef.current?.setAutoPlay(autoPlay);
    }, [autoPlay]);

    useEffect(() => {
      engineRef.current?.setSpeed(speedMultiplier);
    }, [speedMultiplier]);

    useEffect(() => {
      engineRef.current?.setParticlesActive(particlesActive);
    }, [particlesActive]);

    useImperativeHandle(ref, () => ({
      jumpToSeason: (idx: number) => engineRef.current?.jumpToSeason(idx),
      scrubToProgress: (p: number, immediate = false) => engineRef.current?.scrubToProgress(p, immediate),
      resetCamera: () => engineRef.current?.resetCamera(),
    }));

    return (
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="四季微光星球 3D 交互视口"
      />
    );
  }
);

FourSeasonsCanvas.displayName = 'FourSeasonsCanvas';
