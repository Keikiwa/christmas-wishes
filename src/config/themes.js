/**
 * 主题皮肤预设（配置与渲染解耦，方便后续扩展节日皮肤）
 */
export const THEME_PRESETS = {
  pineGold: {
    id: 'pineGold',
    label: '深松绿 × 香槟金',
    bgPrimary: '#0d2219',
    bgRadialCenter: '#183c2c',
    bgRadialEdge: '#07140e',
    accentGold: '#d8b979',
    accentGoldLight: '#f1dca7',
    accentGoldDark: '#9e7c3e',
    paperBg: '#f7f1e3',
    paperText: '#2c251d',
    paperSubtle: '#6d5e4c',
    waxSealBg: '#8e2420',
    waxSealEdge: '#5e1412',
    ambientGlow: 'rgba(216, 185, 121, 0.22)',
  },
  midnightSilver: {
    id: 'midnightSilver',
    label: '午夜蓝 × 银雪',
    bgPrimary: '#0c1829',
    bgRadialCenter: '#172d4c',
    bgRadialEdge: '#060d18',
    accentGold: '#cbd6e6',
    accentGoldLight: '#edf3fa',
    accentGoldDark: '#7b8fa8',
    paperBg: '#f4f6fa',
    paperText: '#1d2430',
    paperSubtle: '#556275',
    waxSealBg: '#27436b',
    waxSealEdge: '#152742',
    ambientGlow: 'rgba(203, 214, 230, 0.22)',
  },
  burgundyWarm: {
    id: 'burgundyWarm',
    label: '勃艮第红 × 暖金',
    bgPrimary: '#240d12',
    bgRadialCenter: '#421821',
    bgRadialEdge: '#140609',
    accentGold: '#e0be7a',
    accentGoldLight: '#f7e0ae',
    accentGoldDark: '#9c7838',
    paperBg: '#f9f2e7',
    paperText: '#2e1e1b',
    paperSubtle: '#735750',
    waxSealBg: '#7a191f',
    waxSealEdge: '#4d0d11',
    ambientGlow: 'rgba(224, 190, 122, 0.24)',
  },
};

export function getThemePreset(themeId) {
  return THEME_PRESETS[themeId] || THEME_PRESETS.pineGold;
}
