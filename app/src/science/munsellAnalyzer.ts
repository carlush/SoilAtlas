export interface MunsellSwatch {
  code: string;
  nameRu: string;
  hex: string;
  humusRange: string;
  moistureHint: string;
  diagnosticNote: string;
}

export const MUNSELL_SOIL_SWATCHES: MunsellSwatch[] = [
  { code: '10YR 2/1', nameRu: 'Чёрный', hex: '#282420', humusRange: '6.5–9.0%', moistureHint: 'Свежая / Влажная', diagnosticNote: 'Интенсивная гумусированность, типично для выщелоченных и типичных чернозёмов' },
  { code: '10YR 2/2', nameRu: 'Очень тёмно-бурый', hex: '#342B22', humusRange: '5.5–7.5%', moistureHint: 'Свежая', diagnosticNote: 'Мощный гумусовый горизонт A₁ с лёгким бурым оттенком' },
  { code: '10YR 3/1', nameRu: 'Очень тёмно-серый', hex: '#3B3732', humusRange: '4.5–6.2%', moistureHint: 'Свежая', diagnosticNote: 'Характерно для оподзоленных чернозёмов и пойменных дерновых почв' },
  { code: '10YR 3/2', nameRu: 'Очень тёмно-серо-бурый', hex: '#483F35', humusRange: '3.8–5.4%', moistureHint: 'Сухая / Свежая', diagnosticNote: 'Тёмно-серая лесная или слабосмытый пахотный горизонт' },
  { code: '10YR 3/3', nameRu: 'Тёмно-бурый', hex: '#544332', humusRange: '3.0–4.5%', moistureHint: 'Свежая', diagnosticNote: 'Переходная гумусовая окраска при снижении гумуса' },
  { code: '10YR 4/1', nameRu: 'Тёмно-серый', hex: '#524F49', humusRange: '3.2–4.6%', moistureHint: 'Сухая', diagnosticNote: 'Верхний пахотный слой в воздушно-сухом состоянии' },
  { code: '10YR 4/2', nameRu: 'Тёмно-серо-бурый', hex: '#5E5549', humusRange: '2.5–3.8%', moistureHint: 'Сухая / Свежая', diagnosticNote: 'Типичный оттенок гумусового горизонта серой лесной почвы' },
  { code: '10YR 4/3', nameRu: 'Бурый', hex: '#6E573F', humusRange: '1.8–3.0%', moistureHint: 'Свежая', diagnosticNote: 'Переходный горизонт B или сильносмытая пашня' },
  { code: '10YR 4/4', nameRu: 'Тёмно-желтовато-бурый', hex: '#7C5E3B', humusRange: '1.2–2.4%', moistureHint: 'Свежая', diagnosticNote: 'Иллювиальный суглинистый горизонт с оксидами железа' },
  { code: '10YR 5/2', nameRu: 'Серо-бурый', hex: '#776E60', humusRange: '1.5–2.5%', moistureHint: 'Сухая', diagnosticNote: 'Светло-серая лесная почва с кремнезёмистой присыпкой' },
  { code: '10YR 5/3', nameRu: 'Бурый (светлый)', hex: '#856F54', humusRange: '1.0–2.0%', moistureHint: 'Сухая', diagnosticNote: 'Малогумусная пашня, подверженная смыву' },
  { code: '10YR 5/4', nameRu: 'Желтовато-бурый', hex: '#967A54', humusRange: '< 1.2%', moistureHint: 'Сухая', diagnosticNote: 'Покровный лёссовидный суглинок (горизонт B/C)' },
  { code: '10YR 6/2', nameRu: 'Светло-буровато-серый', hex: '#9A9284', humusRange: '< 1.5%', moistureHint: 'Сухая', diagnosticNote: 'Выраженное оподзоливание A₂ и вынос илистой фракции' },
  { code: '10YR 6/3', nameRu: 'Бледно-бурый', hex: '#A59277', humusRange: '< 1.0%', moistureHint: 'Сухая', diagnosticNote: 'Элювиальный подзолистый или песчаный субстрат' },
  { code: '10YR 6/4', nameRu: 'Светло-желтовато-бурый', hex: '#B1966C', humusRange: '< 0.8%', moistureHint: 'Сухая', diagnosticNote: 'Карбонатная материнская порода C (лёссовидный суглинок)' },
  { code: '10YR 7/2', nameRu: 'Светло-серый (подзол)', hex: '#BDB6AA', humusRange: '< 0.8%', moistureHint: 'Сухая', diagnosticNote: 'Белёсый оподзоленный горизонт A₂ с высоким содержанием SiO₂' },
  { code: '7.5YR 3/2', nameRu: 'Тёмно-бурый (тёплый)', hex: '#4B392E', humusRange: '3.5–5.0%', moistureHint: 'Влажная', diagnosticNote: 'Гумусово-железистый горизонт увлажнённой лесной почвы' },
  { code: '7.5YR 3/4', nameRu: 'Тёмно-бурый железистый', hex: '#583A26', humusRange: '2.0–3.2%', moistureHint: 'Влажная', diagnosticNote: 'Обогащённый полуторными оксидами железа иллювий' },
  { code: '7.5YR 4/4', nameRu: 'Коричнево-бурый', hex: '#764F33', humusRange: '1.0–2.0%', moistureHint: 'Свежая', diagnosticNote: 'Типичный цвет ореховатого иллювиального горизонта B' },
  { code: '7.5YR 4/6', nameRu: 'Интенсивно-бурый', hex: '#885830', humusRange: '0.8–1.5%', moistureHint: 'Свежая', diagnosticNote: 'Ожелезнённые суглинки с хорошей аэрацией' },
  { code: '7.5YR 5/4', nameRu: 'Светло-коричневый', hex: '#906B4F', humusRange: '< 1.2%', moistureHint: 'Сухая', diagnosticNote: 'Суглинистая порода с примесью гидрооксидов железа' },
  { code: '7.5YR 5/6', nameRu: 'Желтовато-красно-бурый', hex: '#9E6E3E', humusRange: '< 1.0%', moistureHint: 'Сухая', diagnosticNote: 'Охристый супесчаный или глинистый иллювий' },
  { code: '5YR 4/4', nameRu: 'Красно-бурый', hex: '#7C452D', humusRange: '< 1.2%', moistureHint: 'Свежая', diagnosticNote: 'Высокое содержание окисленного железа (хороший дренаж)' },
  { code: '5YR 4/6', nameRu: 'Желтовато-красный', hex: '#8E4E2B', humusRange: '< 1.0%', moistureHint: 'Свежая', diagnosticNote: 'Красноцветная глина или ожелезнённый горизонт B' },
  { code: '2.5Y 3/1', nameRu: 'Очень тёмно-серый оливковый', hex: '#383831', humusRange: '4.0–6.0%', moistureHint: 'Сырая', diagnosticNote: 'Увлажнённая лугово-пойменная почва с признаками восстановления' },
  { code: '2.5Y 4/2', nameRu: 'Тёмно-серо-оливковый', hex: '#5D5A4B', humusRange: '2.2–3.5%', moistureHint: 'Влажная / Сырая', diagnosticNote: 'Слоистый аллювий со слабым сезонным оглеением' },
  { code: '2.5Y 5/2', nameRu: 'Серовато-оливковый', hex: '#7B7764', humusRange: '1.0–2.0%', moistureHint: 'Влажная', diagnosticNote: 'Глееватый пойменный суглинок' },
  { code: '5Y 4/1', nameRu: 'Тёмно-сизый', hex: '#4B504C', humusRange: '2.0–4.0%', moistureHint: 'Мокрая', diagnosticNote: 'Устойчивое оглеение при высоком уровне грунтовых вод' },
  { code: '5GY 4/1', nameRu: 'Тёмно-зеленовато-серый', hex: '#4D5B56', humusRange: '1.5–3.0%', moistureHint: 'Мокрая', diagnosticNote: 'Выраженный глеевый горизонт G с закисными соединениями Fe²⁺' },
  { code: '5GY 5/1', nameRu: 'Зеленовато-сизый', hex: '#687771', humusRange: '< 1.5%', moistureHint: 'Мокрая', diagnosticNote: 'Сизоватый водонасыщенный горизонт оглеения' },
];

export interface LabColor {
  l: number;
  a: number;
  b: number;
}

export interface HsvColor {
  h: number;
  s: number;
  v: number;
}

export interface OfflineColorAnalysis {
  sampledHex: string;
  lab: LabColor;
  hsv: HsvColor;
  bestMatch: MunsellSwatch;
  alternatives: MunsellSwatch[];
  deltaE: number;
  confidenceLabel: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsv(r: number, g: number, b: number): HsvColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h: Math.round(h), s: Math.round(s), v: Math.round(v) };
}

/**
 * Converts sRGB (0-255) to CIE L*a*b* (D65 illuminant).
 */
export function rgbToLab(r: number, g: number, b: number): LabColor {
  const linearize = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const rl = linearize(r);
  const gl = linearize(g);
  const bl = linearize(b);

  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.072175) / 1.0;
  const z = (rl * 0.0193339 + gl * 0.119192 + bl * 0.9503041) / 1.08883;

  const f = (t: number) =>
    t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;

  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    l: Number((116 * fy - 16).toFixed(1)),
    a: Number((500 * (fx - fy)).toFixed(1)),
    b: Number((200 * (fy - fz)).toFixed(1)),
  };
}

function deltaE76(c1: LabColor, c2: LabColor): number {
  return Math.sqrt(
    Math.pow(c1.l - c2.l, 2) +
      Math.pow(c1.a - c2.a, 2) +
      Math.pow(c1.b - c2.b, 2),
  );
}

const PRECOMPUTED_SWATCHES = MUNSELL_SOIL_SWATCHES.map((swatch) => {
  const [r, g, b] = hexToRgb(swatch.hex);
  return { swatch, lab: rgbToLab(r, g, b) };
});

export function matchMunsellFromRgb(r: number, g: number, b: number): OfflineColorAnalysis {
  const lab = rgbToLab(r, g, b);
  const hsv = rgbToHsv(r, g, b);
  const ranked = PRECOMPUTED_SWATCHES.map((entry) => ({
    swatch: entry.swatch,
    distance: deltaE76(lab, entry.lab),
  })).sort((a, bItem) => a.distance - bItem.distance);

  const best = ranked[0];
  const deltaE = Number(best.distance.toFixed(1));
  const confidenceLabel =
    deltaE < 6
      ? 'Высокое совпадение по шкале Манселла'
      : deltaE < 14
        ? 'Уверенное совпадение (зависит от освещённости)'
        : 'Ориентировочное совпадение (проверьте баланс белого)';

  return {
    sampledHex: rgbToHex(r, g, b),
    lab,
    hsv,
    bestMatch: best.swatch,
    alternatives: ranked.slice(1, 4).map((rItem) => rItem.swatch),
    deltaE,
    confidenceLabel,
  };
}

/**
 * Analyzes central 40% crop of a soil image (avoiding shadows/fingers at edges).
 */
export function analyzeSoilImageData(imageData: ImageData): OfflineColorAnalysis {
  const { width, height, data } = imageData;
  const xStart = Math.floor(width * 0.3);
  const xEnd = Math.floor(width * 0.7);
  const yStart = Math.floor(height * 0.3);
  const yEnd = Math.floor(height * 0.7);

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;

  for (let y = yStart; y < yEnd; y += 2) {
    for (let x = xStart; x < xEnd; x += 2) {
      const idx = (y * width + x) * 4;
      const alpha = data[idx + 3];
      if (alpha < 128) continue;
      rSum += data[idx];
      gSum += data[idx + 1];
      bSum += data[idx + 2];
      count += 1;
    }
  }

  if (count === 0) {
    return matchMunsellFromRgb(64, 56, 48);
  }

  return matchMunsellFromRgb(rSum / count, gSum / count, bSum / count);
}
