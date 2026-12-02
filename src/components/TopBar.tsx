/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Maximize, Minimize, RotateCcw, Code2 } from 'lucide-react';

interface TopBarProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onResetCamera: () => void;
  onOpenArchitecture: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  isFullscreen,
  onToggleFullscreen,
  onResetCamera,
  onOpenArchitecture,
}) => {
  return (
    <header className="absolute top-0 left-0 right-0 z-30 flex items-center justify-between gap-2 sm:gap-8 px-3.5 sm:px-7 py-2.5 sm:py-3.5 bg-[#060a16]/85 border-b border-white/10 text-slate-100">
      {/* Zone 1: Single-line Wordmark */}
      <div className="text-sm sm:text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
        四季微光星球
      </div>

      {/* Zone 2: Clean Text Links (Desktop) */}
      <nav className="hidden md:flex items-center gap-6 text-sm text-slate-300">
        <button
          onClick={onResetCamera}
          className="hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer py-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>重置视角</span>
        </button>
        <button
          onClick={onToggleFullscreen}
          className="hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer py-1"
        >
          {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
          <span>{isFullscreen ? '退出全屏' : '全屏预览'}</span>
        </button>
      </nav>

      {/* Zone 3: Primary Action + Mobile Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          onClick={onResetCamera}
          className="md:hidden w-8 h-8 flex items-center justify-center rounded-lg bg-white/8 active:bg-white/20 text-slate-200 transition-colors cursor-pointer"
          aria-label="重置视角"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          onClick={onToggleFullscreen}
          className="md:hidden w-8 h-8 flex items-center justify-center rounded-lg bg-white/8 active:bg-white/20 text-slate-200 transition-colors cursor-pointer"
          aria-label={isFullscreen ? '退出全屏' : '全屏预览'}
        >
          {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
        </button>
        <button
          onClick={onOpenArchitecture}
          className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium text-slate-950 bg-amber-300 hover:bg-amber-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>模块化方案</span>
        </button>
      </div>
    </header>
  );
};
