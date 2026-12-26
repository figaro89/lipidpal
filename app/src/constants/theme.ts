import { useColorScheme } from 'react-native';

// A warm, relaxed palette: cream paper, coral heart, mint and sunshine accents.
const light = {
  bg: '#FFF8F1',
  card: '#FFFFFF',
  cardSoft: '#FFF1E6',
  ink: '#2D2A32',
  inkSoft: '#6E6874',
  line: '#F1E4D8',
  coral: '#FF6B6B',
  coralSoft: '#FFE3E0',
  mint: '#2FAE97',
  mintSoft: '#DDF5EF',
  sun: '#F4A72C',
  sunSoft: '#FFF0D2',
  lilac: '#8C7BF2',
  lilacSoft: '#ECE8FF',
  sky: '#4AA3E8',
  skySoft: '#E1F0FC',
  shadow: 'rgba(120, 72, 40, 0.10)',
  onAccent: '#FFFFFF',
};

const dark: typeof light = {
  bg: '#1B1820',
  card: '#26222C',
  cardSoft: '#2F2A36',
  ink: '#F5EFEA',
  inkSoft: '#B5ADB9',
  line: '#3A3441',
  coral: '#FF8A85',
  coralSoft: '#4A2B2E',
  mint: '#5CD3BC',
  mintSoft: '#1F3D38',
  sun: '#FFC15E',
  sunSoft: '#47391F',
  lilac: '#A99BFF',
  lilacSoft: '#332D52',
  sky: '#7CC0F5',
  skySoft: '#213547',
  shadow: 'rgba(0, 0, 0, 0.35)',
  onAccent: '#1B1820',
};

export type Palette = typeof light;

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

export const Fonts = {
  title: 'Fraunces_600SemiBold',
  titleItalic: 'Fraunces_600SemiBold_Italic',
  body: 'Nunito_500Medium',
  bold: 'Nunito_700Bold',
  heavy: 'Nunito_800ExtraBold',
};

export const radius = { s: 12, m: 18, l: 26, pill: 999 };
