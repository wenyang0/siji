/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { X, Disc, Sprout, Snowflake, Cat, Sparkles, Compass } from 'lucide-react';

interface ArchitectureModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MODULES = [
  {
    icon: <Disc className="w-4 h-4 text-amber-300" />,
    title: '01. 盘面、黑胶中轴与浮岛底座（PlanetDisc.ts）',
    summary:
      '构建高低起伏的环形地形网格（getTerrainHeight），外圈嵌入 72 颗随指针亮起的时钟刻度点，下方悬垂低多边形深色岩底；中心为带同心纹理的黑色黑胶唱片盘与 4 颗方位金点。',
    code: `// 径向扫描着色器：计算盘面某点相对指针的季节权重
float rawAngle = atan(position.x, -position.z) / 6.2831853;
float sweepFrac = fract(mod(uCycleProgress, 4.0));
float blend = smoothstep(-0.018, 0.008, sweepFrac - fract(rawAngle));
// 冬季积雪在盘面上物理抬高，形成厚实雪被
transformed.y += vSnowAmount * 0.085 * edgeFade;`,
  },
  {
    icon: <Sprout className="w-4 h-4 text-emerald-300" />,
    title: '02. 19,500 株高密实例化草地与野花（GrassSystem.ts）',
    summary:
      '使用 InstancedBufferGeometry 单 DrawCall 渲染近两万株 4 段渐尖草叶，在顶点着色器内计算微风摆动、指针扫过时的气浪弯折，以及春花、夏翠、秋金、冬霜的逐叶平滑变色。',
    code: `// 逐草叶微风摆动与金色指针扫掠气浪
float windPhase = uTime * 2.1 + aOffset.x * 0.85 + aOffset.z * 0.72;
float windSway = sin(windPhase) * 0.065 * (hT * hT);
float gust = vBeamGlow * 0.11 * (hT * hT);
// 冬季草叶收缩凝霜，半掩入积雪之中
float seasonHeightMul = mix(1.0, 0.62, vSnowAmount);`,
  },
  {
    icon: <Snowflake className="w-4 h-4 text-sky-300" />,
    title: '03. 积雪混合与微光指针（GoldenNeedle.ts）',
    summary:
      '中心升起的金色弧形指针末端带有柔和麦穗/矛尖发光体与动态 PointLight，并针对移动端自动衰减光晕半径与强度，彻底避免竖屏刺眼炫光。',
    code: `// 指针顺时针旋转与地形角度完全对齐，移动端自动柔和抑光
this.group.rotation.y = -((cycleProgress % 1 + 1) % 1) * Math.PI * 2;
const mobileAtten = isMobile ? 0.72 : 1.0;
this.tipLight.intensity = (0.9 + burstBoost * 0.7) * mobileAtten;`,
  },
  {
    icon: <Cat className="w-4 h-4 text-rose-300" />,
    title: '04. 盘面生态与双猫生动行为树（CatsSystem.ts / PlanetDecorations.ts）',
    summary:
      '严格遵循四季物候：春粉白花与紫风信子、夏多色繁花、秋红点蘑菇落叶、冬归雪下；黑白双猫具备生动眼瞳眨眼、胡须铃铛与多状态动作（漫步、奔跑、草地打滚、蜷卧酣睡、伸懒腰），每两次指针扫来触发一次轻盈跳跃。',
    code: `// 无振荡平滑转向 + 多状态自然猫咪行为（漫步/打滚/睡眠/伸展/隔次跃指针）
const maxTurn = (ai.state === 'run' ? 3.2 : 2.3) * dt;
ai.heading = wrapAngle(ai.heading + THREE.MathUtils.clamp(angDiff, -maxTurn, maxTurn));`,
  },
  {
    icon: <Sparkles className="w-4 h-4 text-amber-400" />,
    title: '05. 四季专属天气与空灵浮尘（ParticleSystems.ts / SeasonalWheel.tsx）',
    summary:
      '精简三分之一粒子密度并重塑多层散景柔光纹理：春飘花瓣、夏落细雨水花、秋升暖金浮尘、冬降银蓝细雪，配合呼吸闪烁与螺旋微风扰动，画面通透诗意。',
    code: `// 560 颗空灵浮尘粒子：呼吸闪烁 + 螺旋微风 + 四季专属垂直气流
float twinkle = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(elapsed * 1.8 + seed * 37.0), 2.0);
float vy = sw.spring * (-0.11) + sw.autumn * (0.16) + sw.winter * (-0.52);`,
  },
  {
    icon: <Compass className="w-4 h-4 text-indigo-300" />,
    title: '06. 性能与跨端视口适配（SeasonalPlanetEngine.ts）',
    summary:
      '集成软件 WebGL 降级、PMREM 物理环境光与移动端专属构图适配：竖屏自动抬升星球焦点避开底部轮盘、自适应水平视距与低阈值 Bloom，兼顾流畅帧率与视觉清透。',
    code: `// 移动端自动将焦点下移至 y=-1.05，使星球优雅悬停于底部轮盘上方
this.defaultTarget.set(0, -1.05, 0);
this.bloomPass.strength = this.isMobile ? 0.11 : 0.18;`,
  },
];

export const ArchitectureModal: React.FC<ArchitectureModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75">
      <div className="bg-[#0b1020] border border-white/15 rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white">Three.js 四季微光星球 · 模块化代码实现方案</h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              盘面构造、Instanced 草地、积雪着色、双猫与装饰、秋天浮尘粒子与交互轮盘全解析
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-white/8 hover:bg-white/15 text-slate-300 hover:text-white transition-colors cursor-pointer"
            aria-label="关闭窗口"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar space-y-5 sm:space-y-6">
          {MODULES.map((mod) => (
            <section key={mod.title} className="space-y-2.5 pb-5 border-b border-white/8 last:border-b-0 last:pb-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                {mod.icon}
                <span>{mod.title}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{mod.summary}</p>
              <pre className="p-3.5 rounded-xl bg-[#050811] border border-white/8 text-[11px] leading-relaxed text-amber-100/90 font-mono overflow-x-auto">
                <code>{mod.code}</code>
              </pre>
            </section>
          ))}
        </div>

        <div className="px-6 py-3.5 border-t border-white/10 flex justify-end bg-[#070b17]">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-amber-300 hover:bg-amber-200 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            返回星球视口
          </button>
        </div>
      </div>
    </div>
  );
};
