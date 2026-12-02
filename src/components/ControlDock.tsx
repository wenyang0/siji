/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, Sparkles, Volume2, VolumeX, Gauge } from 'lucide-react';
import { SeasonalWheel } from './SeasonalWheel';

interface ControlDockProps {
  cycleProgress: number;
  autoPlay: boolean;
  onToggleAutoPlay: () => void;
  speedMultiplier: number;
  onCycleSpeed: () => void;
  particlesActive: boolean;
  onToggleParticles: () => void;
  audioActive: boolean;
  onToggleAudio: () => void;
  onSelectSeason: (seasonIndex: number) => void;
  onScrubProgress: (nextProgress: number, immediate: boolean) => void;
}

export const ControlDock: React.FC<ControlDockProps> = ({
  cycleProgress,
  autoPlay,
  onToggleAutoPlay,
  speedMultiplier,
  onCycleSpeed,
  particlesActive,
  onToggleParticles,
  audioActive,
  onToggleAudio,
  onSelectSeason,
  onScrubProgress,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="fixed bottom-2.5 sm:bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center w-[calc(100vw-1rem)] sm:w-[calc(100vw-1.5rem)] max-w-2xl pointer-events-none">
      {/* Collapse / Expand Handle */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="pointer-events-auto mb-1 sm:mb-1.5 px-3 py-1 rounded-t-lg bg-[#080d1c]/90 border border-b-0 border-white/15 text-[11px] sm:text-xs text-slate-300 hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
      >
        <span>{collapsed ? '展开季节轮盘' : '收起控制面板'}</span>
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>

      {/* Main Dock Container (no backdrop-blur over WebGL to avoid software stall) */}
      {!collapsed && (
        <div className="pointer-events-auto w-full bg-[#080d1c]/92 border border-white/15 rounded-2xl px-3 py-2.5 sm:px-5 sm:py-4 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-4">
          {/* Interactive Wheel + Quick Season Tabs */}
          <SeasonalWheel
            cycleProgress={cycleProgress}
            onSelectSeason={onSelectSeason}
            onScrubProgress={onScrubProgress}
          />

          {/* Playback & Environment Controls: clean 4-column bar on mobile, stacked 2x2 on desktop */}
          <div className="grid grid-cols-4 sm:flex sm:flex-col items-center sm:items-stretch justify-center gap-1.5 sm:gap-2 w-full sm:w-auto border-t sm:border-t-0 sm:border-l border-white/10 pt-2.5 sm:pt-0 sm:pl-4">
            <div className="contents sm:flex sm:items-center sm:gap-2">
              <button
                onClick={onToggleAutoPlay}
                className={`px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap border ${
                  autoPlay
                    ? 'bg-amber-400/15 border-amber-400/35 text-amber-200'
                    : 'bg-white/6 border-white/10 text-slate-300 hover:bg-white/12'
                }`}
              >
                {autoPlay ? <Pause className="w-3.5 h-3.5 shrink-0" /> : <Play className="w-3.5 h-3.5 shrink-0" />}
                <span>{autoPlay ? '流转' : '暂停'}</span>
              </button>

              <button
                onClick={onCycleSpeed}
                title="切换季节流转速度"
                className="px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-mono tabular-nums bg-white/6 hover:bg-white/12 border border-white/10 text-slate-200 transition-colors flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Gauge className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>{speedMultiplier}x</span>
              </button>
            </div>

            <div className="contents sm:flex sm:items-center sm:gap-2">
              <button
                onClick={onToggleParticles}
                className={`px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap border ${
                  particlesActive
                    ? 'bg-emerald-400/15 border-emerald-400/35 text-emerald-200'
                    : 'bg-white/6 border-white/10 text-slate-400 hover:bg-white/12'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>粒子</span>
              </button>

              <button
                onClick={onToggleAudio}
                title="自然环境音"
                className={`px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap border ${
                  audioActive
                    ? 'bg-sky-400/15 border-sky-400/35 text-sky-200'
                    : 'bg-white/6 border-white/10 text-slate-400 hover:bg-white/12'
                }`}
              >
                {audioActive ? <Volume2 className="w-3.5 h-3.5 shrink-0" /> : <VolumeX className="w-3.5 h-3.5 shrink-0" />}
                <span>风声</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
