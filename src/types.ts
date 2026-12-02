/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

export interface SeasonMeta {
  id: SeasonId;
  index: number;
  name: string;
  shortName: string;
  subtitle: string;
  accentHex: string;
  secondaryHex: string;
  description: string;
  details: string[];
}

export const SEASONS: SeasonMeta[] = [
  {
    id: 'spring',
    index: 0,
    name: '春 · 萌芽新生',
    shortName: '春',
    subtitle: '嫩草花繁',
    accentHex: '#6ee7b7',
    secondaryHex: '#f472b6',
    description: '金色指针扫过，嫩绿草芽破土舒展，碎白野花、紫风信子与红蘑菇点缀起伏山丘。',
    details: ['嫩绿动态草地', '碎白与粉紫野花', '微光花瓣与萤火'],
  },
  {
    id: 'summer',
    index: 1,
    name: '夏 · 翠野细雨',
    shortName: '夏',
    subtitle: '绿荫骤雨',
    accentHex: '#4ade80',
    secondaryHex: '#60a5fa',
    description: '深邃浓郁的翡翠草海在夏日细雨中生机盎然，雨丝斜落溅起微光水雾，黑白双猫在草丛间穿梭奔跑。',
    details: ['深翠高密草浪', '斜织夏日雨丝与水雾', '双猫草野追逐'],
  },
  {
    id: 'autumn',
    index: 2,
    name: '秋 · 金风浮尘',
    shortName: '秋',
    subtitle: '麦浪浮尘',
    accentHex: '#f59e0b',
    secondaryHex: '#fb923c',
    description: '指针划破绿野，金色麦浪与暖橙秋草瞬间铺开，无数金色浮尘沿光束升腾飘散。',
    details: ['金琥珀色麦浪', '指针边缘粒子喷涌', '漫天暖金秋日浮尘'],
  },
  {
    id: 'winter',
    index: 3,
    name: '冬 · 瑞雪覆野',
    shortName: '冬',
    subtitle: '霜雪静谧',
    accentHex: '#93c5fd',
    secondaryHex: '#e2e8f0',
    description: '冰蓝积雪沿着指针轨迹悄然覆盖盘面，草叶凝霜变低，漫天雪花轻盈飘落。',
    details: ['盘面高度积雪覆盖', '凝霜银蓝草尖', '细密飞雪粒子'],
  },
];

export const SEASON_BY_ID: Record<SeasonId, SeasonMeta> = {
  spring: SEASONS[0],
  summer: SEASONS[1],
  autumn: SEASONS[2],
  winter: SEASONS[3],
};

export function getSeasonFromProgress(progress: number): SeasonMeta {
  const normalized = ((progress % 4) + 4) % 4;
  const idx = Math.floor(normalized) % 4;
  return SEASONS[idx];
}
