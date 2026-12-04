import { StudentReportData, ExamResult, Student, TahsinGrade, TahfizSurahRecord, IqroMaterialAspect, IqroJilid } from '../types';
import { QURAN_SURAHS } from './quranData';

export interface TahsinAspectItem {
  id: string;
  name: string;
  defaultScore: number;
}

export interface TahsinJilidGroup {
  jilid: number;
  jilidLabel: string;
  aspects: TahsinAspectItem[];
  keterangan: string;
}

export const ALAZHAR_TAHSIN_CURRICULUM: TahsinJilidGroup[] = [
  {
    jilid: 1,
    jilidLabel: '1',
    keterangan: 'NAIK JILID 2',
    aspects: [
      { id: 'j1_1', name: 'Huruf Hijaiyyah Tunggal Berharakat Fathah', defaultScore: 92 },
      { id: 'j1_2', name: 'Disiplin Suara Pendek (1 Ketukan)', defaultScore: 94 },
      { id: 'j1_3', name: 'Makharijul Huruf Serupa / Berdekatan', defaultScore: 93 },
    ],
  },
  {
    jilid: 2,
    jilidLabel: '2',
    keterangan: 'NAIK JILID 3',
    aspects: [
      { id: 'j2_1', name: 'Rangkaian Huruf Bersambung', defaultScore: 93 },
      { id: 'j2_2', name: 'Mad Asli Fathah (Panjang 2 Harakat)', defaultScore: 94 },
      { id: 'j2_3', name: 'Disiplin Membedakan Panjang & Pendek', defaultScore: 93 },
    ],
  },
  {
    jilid: 3,
    jilidLabel: '3',
    keterangan: 'NAIK JILID 4',
    aspects: [
      { id: 'j3_1', name: 'Harakat Kasrah, Dhammah', defaultScore: 92 },
      { id: 'j3_2', name: 'Mad Asli Alif, Wawu & Ya sukun', defaultScore: 94 },
      { id: 'j3_3', name: 'Mad Silah Qashirah', defaultScore: 93 },
    ],
  },
  {
    jilid: 4,
    jilidLabel: '4',
    keterangan: 'NAIK JILID 5',
    aspects: [
      { id: 'j4_1', name: 'Tanwin Fathah, Kasrah & Dhammah', defaultScore: 93 },
      { id: 'j4_2', name: 'Lin Huruf Ya & Wawu Sukun', defaultScore: 94 },
      { id: 'j4_3', name: 'Qalqalah', defaultScore: 94 },
      { id: 'j4_4', name: 'Huruf-huruf Sukun/Mati', defaultScore: 93 },
    ],
  },
  {
    jilid: 5,
    jilidLabel: '5',
    keterangan: 'NAIK JILID 6',
    aspects: [
      { id: 'j5_1', name: 'Alif Lam Syamsiyyah & Qamariyyah', defaultScore: 90 },
      { id: 'j5_2', name: "Mad 'Aridh Lissukun dan Mad 'Iwad", defaultScore: 90 },
      { id: 'j5_3', name: 'Waqaf pada Ta Marbuthah', defaultScore: 91 },
      { id: 'j5_4', name: 'Gunnah Nun dan Mim Bertasydid', defaultScore: 90 },
      { id: 'j5_5', name: 'Mad Wajib & Mad Jaiz', defaultScore: 90 },
      { id: 'j5_6', name: 'Huruf-huruf bertasydid', defaultScore: 89 },
      { id: 'j5_7', name: 'Mad Lazim Mutsaqal Kilmi', defaultScore: 90 },
      { id: 'j5_8', name: 'Lafdzul Jalalah Tafkhim Tarqiq', defaultScore: 90 },
    ],
  },
  {
    jilid: 6,
    jilidLabel: '6',
    keterangan: "NAIK AL QUR'AN/TAHFIZ JUZ 30",
    aspects: [
      { id: 'j6_1', name: 'Idgham Nun, Mim, Lam & Ra', defaultScore: 94 },
      { id: 'j6_2', name: 'Idgham Ya & Wawu', defaultScore: 92 },
      { id: 'j6_3', name: 'Iqlab dan Ikhfa Haqiqi', defaultScore: 91 },
      { id: 'j6_4', name: 'Tanda-tanda Waqaf', defaultScore: 92 },
      { id: 'j6_5', name: 'Waqaf yang didahului sukun', defaultScore: 94 },
      { id: 'j6_6', name: 'Waqaf pada huruf Bertasydid', defaultScore: 95 },
      { id: 'j6_7', name: "Huruf Muqatha'ah", defaultScore: 91 },
    ],
  },
  {
    jilid: 7,
    jilidLabel: "Al-Qur'an",
    keterangan: "QS. An-Naba': 1 - 40",
    aspects: [
      { id: 'alq_tajwid', name: 'Tajwid (Kaidah Nun/Mim Sukun, Mad, Ghunnah & Ikhfa)', defaultScore: 94 },
      { id: 'alq_makhraj', name: 'Makhorijul Huruf (Kefasihan Artikulasi & Sifat Huruf)', defaultScore: 93 },
      { id: 'alq_kelancaran', name: 'Kelancaran (Kelancaran Tilawah, Waqaf & Ibtida\')', defaultScore: 95 },
    ],
  },
];

export interface TahfizSurahItem {
  no: number;
  surahNumber: number;
  name: string;
  juz: number;
}

// Column 1: Juz 30 (Surahs 1 - 18)
export const TAHFIZ_JUZ30_COL1: TahfizSurahItem[] = [
  { no: 1, surahNumber: 114, name: 'An-Nas', juz: 30 },
  { no: 2, surahNumber: 113, name: 'Al-Falaq', juz: 30 },
  { no: 3, surahNumber: 112, name: 'Al-Ikhlas', juz: 30 },
  { no: 4, surahNumber: 111, name: 'Al-Lahab', juz: 30 },
  { no: 5, surahNumber: 110, name: 'An-Nashr', juz: 30 },
  { no: 6, surahNumber: 109, name: 'Al-Kafirun', juz: 30 },
  { no: 7, surahNumber: 108, name: 'Al-Kautsar', juz: 30 },
  { no: 8, surahNumber: 107, name: "Al-Ma'un", juz: 30 },
  { no: 9, surahNumber: 106, name: 'Quraisy', juz: 30 },
  { no: 10, surahNumber: 105, name: 'Al-Fil', juz: 30 },
  { no: 11, surahNumber: 104, name: 'Al-Humazah', juz: 30 },
  { no: 12, surahNumber: 103, name: "Al-'Ashr", juz: 30 },
  { no: 13, surahNumber: 102, name: 'At-Takatsur', juz: 30 },
  { no: 14, surahNumber: 101, name: "Al-Qari'ah", juz: 30 },
  { no: 15, surahNumber: 100, name: "Al-'Adiyat", juz: 30 },
  { no: 16, surahNumber: 99, name: 'Al-Zalzalah', juz: 30 },
  { no: 17, surahNumber: 98, name: 'Al-Bayyinah', juz: 30 },
  { no: 18, surahNumber: 97, name: 'Al-Qadr', juz: 30 },
];

// Column 2: Juz 30 (Surahs 19 - 37)
export const TAHFIZ_JUZ30_COL2: TahfizSurahItem[] = [
  { no: 19, surahNumber: 96, name: "Al-'Alaq", juz: 30 },
  { no: 20, surahNumber: 95, name: 'At-Tin', juz: 30 },
  { no: 21, surahNumber: 94, name: 'Al-Insyirah', juz: 30 },
  { no: 22, surahNumber: 93, name: 'Adh-Dhuha', juz: 30 },
  { no: 23, surahNumber: 92, name: 'Al-Lail', juz: 30 },
  { no: 24, surahNumber: 91, name: 'Asy-Syams', juz: 30 },
  { no: 25, surahNumber: 90, name: 'Al-Balad', juz: 30 },
  { no: 26, surahNumber: 89, name: 'Al-Fajr', juz: 30 },
  { no: 27, surahNumber: 88, name: 'Al-Ghasyiyah', juz: 30 },
  { no: 28, surahNumber: 87, name: "Al-A'la", juz: 30 },
  { no: 29, surahNumber: 86, name: 'Ath-Thariq', juz: 30 },
  { no: 30, surahNumber: 85, name: 'Al-Buruuj', juz: 30 },
  { no: 31, surahNumber: 84, name: 'Al-Insyiqaq', juz: 30 },
  { no: 32, surahNumber: 83, name: 'Al-Muthaffifin', juz: 30 },
  { no: 33, surahNumber: 82, name: 'Al-Infithar', juz: 30 },
  { no: 34, surahNumber: 81, name: 'At-Takwir', juz: 30 },
  { no: 35, surahNumber: 80, name: 'Abasa', juz: 30 },
  { no: 36, surahNumber: 79, name: "An-Nazi'at", juz: 30 },
  { no: 37, surahNumber: 78, name: "An-Naba'", juz: 30 },
];

// Column 3 - Top: Juz 29 (11 surahs)
export const TAHFIZ_JUZ29: TahfizSurahItem[] = [
  { no: 1, surahNumber: 77, name: 'Al-Mursalat', juz: 29 },
  { no: 2, surahNumber: 76, name: 'Al-Insan', juz: 29 },
  { no: 3, surahNumber: 75, name: 'Al-Qiyamah', juz: 29 },
  { no: 4, surahNumber: 74, name: 'Al-Muddatstsir', juz: 29 },
  { no: 5, surahNumber: 73, name: 'Al-Muzzammil', juz: 29 },
  { no: 6, surahNumber: 72, name: 'Al-Jinn', juz: 29 },
  { no: 7, surahNumber: 71, name: 'Nuh', juz: 29 },
  { no: 8, surahNumber: 70, name: "Al-Ma'arij", juz: 29 },
  { no: 9, surahNumber: 69, name: 'Al-Haqqah', juz: 29 },
  { no: 10, surahNumber: 68, name: 'Al-Qalam', juz: 29 },
  { no: 11, surahNumber: 67, name: 'Al-Mulk', juz: 29 },
];

// Column 3 - Bottom: Juz 28 (9 surahs)
export const TAHFIZ_JUZ28: TahfizSurahItem[] = [
  { no: 1, surahNumber: 66, name: 'At-Tahrim', juz: 28 },
  { no: 2, surahNumber: 65, name: 'Ath-Thalaq', juz: 28 },
  { no: 3, surahNumber: 64, name: 'At-Taghabun', juz: 28 },
  { no: 4, surahNumber: 63, name: 'Al-Munafiqun', juz: 28 },
  { no: 5, surahNumber: 62, name: "Al-Jum'ah", juz: 28 },
  { no: 6, surahNumber: 61, name: 'Ash-Shaff', juz: 28 },
  { no: 7, surahNumber: 60, name: 'Al-Mumtahanah', juz: 28 },
  { no: 8, surahNumber: 59, name: 'Al-Hasyr', juz: 28 },
  { no: 9, surahNumber: 58, name: 'Al-Mujadalah', juz: 28 },
];

// Juz 27 (7 surahs)
export const TAHFIZ_JUZ27: TahfizSurahItem[] = [
  { no: 1, surahNumber: 57, name: 'Al-Hadid', juz: 27 },
  { no: 2, surahNumber: 56, name: "Al-Waqi'ah", juz: 27 },
  { no: 3, surahNumber: 55, name: 'Ar-Rahman', juz: 27 },
  { no: 4, surahNumber: 54, name: 'Al-Qamar', juz: 27 },
  { no: 5, surahNumber: 53, name: 'An-Najm', juz: 27 },
  { no: 6, surahNumber: 52, name: 'Ath-Thur', juz: 27 },
  { no: 7, surahNumber: 51, name: 'Adz-Dzariyat', juz: 27 },
];

// Juz 26 (5 surahs)
export const TAHFIZ_JUZ26: TahfizSurahItem[] = [
  { no: 1, surahNumber: 50, name: 'Qaf', juz: 26 },
  { no: 2, surahNumber: 49, name: 'Al-Hujurat', juz: 26 },
  { no: 3, surahNumber: 48, name: 'Al-Fath', juz: 26 },
  { no: 4, surahNumber: 47, name: 'Muhammad', juz: 26 },
  { no: 5, surahNumber: 46, name: 'Al-Ahqaf', juz: 26 },
];

export type TahfizScopeMode = 'all' | 'juz30_28' | 'juz29_26';

export interface TahfizColumnCell {
  type: 'surah' | 'banner' | 'empty';
  item?: TahfizSurahItem;
  label?: string;
}

export interface TahfizTableConfig {
  headerTitles: [string, string, string];
  col1: TahfizColumnCell[];
  col2: TahfizColumnCell[];
  col3: TahfizColumnCell[];
  rowCount: number;
}

export function getTahfizTableConfig(mode: TahfizScopeMode = 'all'): TahfizTableConfig {
  if (mode === 'juz30_28') {
    const col1: TahfizColumnCell[] = TAHFIZ_JUZ30_COL1.map((item) => ({ type: 'surah', item }));
    const col2: TahfizColumnCell[] = TAHFIZ_JUZ30_COL2.map((item) => ({ type: 'surah', item }));
    const col3: TahfizColumnCell[] = [
      ...TAHFIZ_JUZ29.map((item) => ({ type: 'surah' as const, item })),
      { type: 'banner' as const, label: 'Juz 28' },
      ...TAHFIZ_JUZ28.map((item) => ({ type: 'surah' as const, item })),
    ];
    const rowCount = Math.max(col1.length, col2.length, col3.length);
    while (col1.length < rowCount) col1.push({ type: 'empty' });
    while (col2.length < rowCount) col2.push({ type: 'empty' });
    while (col3.length < rowCount) col3.push({ type: 'empty' });

    return {
      headerTitles: ['Juz 30', 'Juz 30', 'Juz 29 & 28'],
      col1,
      col2,
      col3,
      rowCount,
    };
  }

  if (mode === 'juz29_26') {
    const col1: TahfizColumnCell[] = [
      ...TAHFIZ_JUZ29.map((item) => ({ type: 'surah' as const, item })),
      { type: 'banner' as const, label: 'Juz 28' },
      ...TAHFIZ_JUZ28.map((item) => ({ type: 'surah' as const, item })),
    ];
    const col2: TahfizColumnCell[] = [
      { type: 'banner' as const, label: 'Juz 27' },
      ...TAHFIZ_JUZ27.map((item) => ({ type: 'surah' as const, item })),
    ];
    const col3: TahfizColumnCell[] = [
      { type: 'banner' as const, label: 'Juz 26' },
      ...TAHFIZ_JUZ26.map((item) => ({ type: 'surah' as const, item })),
    ];
    const rowCount = Math.max(col1.length, col2.length, col3.length);
    while (col1.length < rowCount) col1.push({ type: 'empty' });
    while (col2.length < rowCount) col2.push({ type: 'empty' });
    while (col3.length < rowCount) col3.push({ type: 'empty' });

    return {
      headerTitles: ['Juz 29 & 28', 'Juz 27', 'Juz 26'],
      col1,
      col2,
      col3,
      rowCount,
    };
  }

  // DEFAULT: 'all' -> Lengkap Juz 30, 29, 28, 27, 26
  // Col 1: Juz 30 (Surat 1 s.d. 24) -> 24 surah
  const col1: TahfizColumnCell[] = [
    ...TAHFIZ_JUZ30_COL1.map((item) => ({ type: 'surah' as const, item })),
    ...TAHFIZ_JUZ30_COL2.slice(0, 6).map((item) => ({ type: 'surah' as const, item })),
  ];

  // Col 2: Juz 30 (Surat 25 s.d. 37 = 13 surah) + Banner Juz 29 + Juz 29 (11 surah) = 25 baris
  const col2: TahfizColumnCell[] = [
    ...TAHFIZ_JUZ30_COL2.slice(6).map((item) => ({ type: 'surah' as const, item })),
    { type: 'banner' as const, label: 'Juz 29' },
    ...TAHFIZ_JUZ29.map((item) => ({ type: 'surah' as const, item })),
  ];

  // Col 3: Banner Juz 28 + Juz 28 (9) + Banner Juz 27 + Juz 27 (7) + Banner Juz 26 + Juz 26 (5) = 24 baris
  const col3: TahfizColumnCell[] = [
    { type: 'banner' as const, label: 'Juz 28' },
    ...TAHFIZ_JUZ28.map((item) => ({ type: 'surah' as const, item })),
    { type: 'banner' as const, label: 'Juz 27' },
    ...TAHFIZ_JUZ27.map((item) => ({ type: 'surah' as const, item })),
    { type: 'banner' as const, label: 'Juz 26' },
    ...TAHFIZ_JUZ26.map((item) => ({ type: 'surah' as const, item })),
  ];

  const rowCount = Math.max(col1.length, col2.length, col3.length); // 25
  while (col1.length < rowCount) col1.push({ type: 'empty' });
  while (col2.length < rowCount) col2.push({ type: 'empty' });
  while (col3.length < rowCount) col3.push({ type: 'empty' });

  return {
    headerTitles: ['Juz 30', 'Juz 30 & Juz 29', 'Juz 28, 27 & 26'],
    col1,
    col2,
    col3,
    rowCount,
  };
}

export function getLetterScore(score: number): 'A' | 'B' | 'C' | 'D' | 'E' {
  if (score >= 91) return 'A';
  if (score >= 81) return 'B';
  if (score >= 71) return 'C';
  if (score >= 61) return 'D';
  return 'E';
}

export const RENTANG_NILAI_STANDARDS = [
  { letter: 'A', range: '91 - 100', pred: 'Mumtaz', desc: 'Kesalahan maksimal 5/Surat' },
  { letter: 'B', range: '81 - 90', pred: 'Jayyid Jiddan', desc: 'Kesalahan antara 6 -10/Surat' },
  { letter: 'C', range: '71 - 80', pred: 'Jayyid', desc: 'Kesalahan antara 11-15/Surat' },
  { letter: 'D', range: '61 - 70', pred: 'Maqbul', desc: 'Kesalahan antara 16 - 20/Surat' },
  { letter: 'E', range: '0 - 60', pred: 'Rasib', desc: 'Kesalahan lebih dari 21/Surat' },
];

export function getTahsinCurriculum(startJilid: number = 1): TahsinJilidGroup[] {
  return ALAZHAR_TAHSIN_CURRICULUM.filter((g) => g.jilid >= startJilid);
}

const CANONICAL_TO_LEGACY_IQRA_KEY: Record<string, string> = {
  j6_1: 'j5_9',
  j6_2: 'j6_1',
  j6_3: 'j6_2',
  j6_4: 'j6_3',
  j6_5: 'j6_4',
  j6_6: 'j6_5',
  j6_7: 'j6_6',
};

function normalizeAspectText(text: string): string {
  return text
    .toLowerCase()
    .replace(/['"`]/g, '')
    .replace(/muqotho/g, 'muqath')
    .replace(/harokat/g, 'harakat')
    .replace(/kasroh/g, 'kasrah')
    .replace(/dhommah/g, 'dhammah')
    .replace(/qolqolah/g, 'qalqalah')
    .replace(/qoshiroh/g, 'qashirah')
    .replace(/qomariyyah/g, 'qamariyyah')
    .replace(/mutsaqqol/g, 'mutsaqal')
    .replace(/marbutoh/g, 'marbuthah')
    .replace(/[^a-z0-9]/g, '');
}

export function findTahsinAspect(
  aspects: IqroMaterialAspect[] | undefined,
  canonicalAspectId: string,
  aspectName: string
): IqroMaterialAspect | undefined {
  if (!aspects || aspects.length === 0) return undefined;

  const isCanonical = aspects.some(
    (a) => a.key === 'j6_7' || (a.key === 'j6_1' && a.name.toLowerCase().includes('idgham nun'))
  );
  const normTarget = normalizeAspectText(aspectName);

  const byExactNormName = aspects.find((a) => normalizeAspectText(a.name) === normTarget);
  if (byExactNormName) return byExactNormName;

  const preferredKey = isCanonical
    ? canonicalAspectId
    : CANONICAL_TO_LEGACY_IQRA_KEY[canonicalAspectId] || canonicalAspectId;
  const byKey = aspects.find((a) => a.key === preferredKey);
  if (byKey) return byKey;

  if (normTarget.length >= 10) {
    const byNormPrefix = aspects.find((a) => {
      const n = normalizeAspectText(a.name);
      return n.includes(normTarget.slice(0, 14)) || normTarget.includes(n.slice(0, 14));
    });
    if (byNormPrefix) return byNormPrefix;
  }

  return undefined;
}

export function resolveTahsinAspectScore(
  tahsin: TahsinGrade | undefined,
  groupJilid: number,
  aspect: TahsinAspectItem
): number {
  const found = findTahsinAspect(tahsin?.aspects, aspect.id, aspect.name);
  if (found && found.score > 0) return found.score;
  const jHist = tahsin?.jilidHistory?.[groupJilid as IqroJilid];
  if (jHist?.score && jHist.score > 0) return jHist.score;
  return aspect.defaultScore;
}

export interface AlQuranAutoEvaluationParams {
  tajwidScore: number;
  makhrajScore: number;
  kelancaranScore: number;
  studentName?: string;
  customNotes?: string;
  surahUjian?: string;
}

/**
 * Otomatis menghasilkan narasi evaluasi Ujian Al-Qur'an resmi Al-Azhar
 * yang mengevaluasi secara spesifik 3 dimensi:
 * 1. Tajwid (Ahkamut Tajwid, Mad, Ghunnah, Ikhfa')
 * 2. Makhorijul Huruf (Artikulasi, Sifat Huruf Hijaiyyah)
 * 3. Kelancaran (Kelancaran Tilawah, Waqaf & Ibtida', Tartil)
 */
export function generateAlQuranExamAutoEvaluation({
  tajwidScore,
  makhrajScore,
  kelancaranScore,
  studentName = 'Ananda',
  customNotes,
  surahUjian,
}: AlQuranAutoEvaluationParams): string {
  if (customNotes && customNotes.trim().length > 0 && !customNotes.startsWith('Target')) {
    return customNotes;
  }

  const name = studentName || 'Ananda';
  const avg = Math.round((tajwidScore + makhrajScore + kelancaranScore) / 3);

  // 1. Aspek Makhorijul Huruf
  let makhrajDesc = '';
  if (makhrajScore >= 91) {
    makhrajDesc = 'makhorijul huruf sangat fasih, presisi, dan konsisten pada setiap sifat huruf';
  } else if (makhrajScore >= 81) {
    makhrajDesc = 'artikulasi makhorijul huruf sudah fasih, tepat, dan mampu membedakan karakter huruf serupa';
  } else if (makhrajScore >= 71) {
    makhrajDesc = 'makhorijul huruf cukup baik, namun perlu penguatan pada huruf isti\'la dan desis hams';
  } else {
    makhrajDesc = 'makhorijul huruf perlu bimbingan dan pembiasaan talaqqi intensif';
  }

  // 2. Aspek Tajwid
  let tajwidDesc = '';
  if (tajwidScore >= 91) {
    tajwidDesc = 'hukum tajwid (hukum nun/mim sukun, mad, ghunnah, dan ikhfa\') diterapkan secara sangat tepat dan mutqin';
  } else if (tajwidScore >= 81) {
    tajwidDesc = 'kaidah tajwid (mad thobi\'i, ghunnah, dan idgham) dikuasai dengan baik dan tertib';
  } else if (tajwidScore >= 71) {
    tajwidDesc = 'kaidah tajwid dasar dipahami cukup baik, perlu ketelitian pada panjang harakat mad dan dengung';
  } else {
    tajwidDesc = 'kaidah tajwid praktis memerlukan pendampingan muroja\'ah secara bertahap';
  }

  // 3. Aspek Kelancaran
  let kelancaranDesc = '';
  if (kelancaranScore >= 91) {
    kelancaranDesc = 'tilawah Al-Qur\'an terbaca sangat lancar, tertib waqaf-ibtida\', dan tartil';
  } else if (kelancaranScore >= 81) {
    kelancaranDesc = 'tilawah Al-Qur\'an berjalan lancar, berirama tartil, dan memperhatikan tanda waqaf mushaf';
  } else if (kelancaranScore >= 71) {
    kelancaranDesc = 'kelancaran tilawah Al-Qur\'an cukup baik meski terkadang masih terhenti pada ayat panjang';
  } else {
    kelancaranDesc = 'kelancaran membaca ayat Al-Qur\'an perlu terus ditingkatkan melalui tadarus harian';
  }

  const surahKet = surahUjian
    ? (surahUjian.startsWith('QS.') ? ` (${surahUjian})` : ` pada ${surahUjian}`)
    : '';

  if (avg >= 91) {
    return `Alhamdulillah, Ananda ${name} meraih predikat Mumtaz pada evaluasi tilawah Al-Qur'an${surahKet}. ${capitalizeFirst(makhrajDesc)}, ${tajwidDesc}, serta ${kelancaranDesc}.`;
  } else if (avg >= 81) {
    return `Ananda ${name} meraih predikat Jayyid Jiddan pada evaluasi tilawah Al-Qur'an${surahKet}. ${capitalizeFirst(makhrajDesc)}, ${tajwidDesc}, serta ${kelancaranDesc}.`;
  } else if (avg >= 71) {
    return `Ananda ${name} meraih predikat Jayyid pada evaluasi tilawah Al-Qur'an${surahKet}. ${capitalizeFirst(makhrajDesc)}, ${tajwidDesc}, serta ${kelancaranDesc}.`;
  } else {
    return `Ananda ${name} meraih predikat Maqbul pada evaluasi tilawah Al-Qur'an${surahKet}. ${capitalizeFirst(makhrajDesc)}, ${tajwidDesc}, serta ${kelancaranDesc}.`;
  }
}

function capitalizeFirst(text: string): string {
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Koleksi Capaian Surat & Ayat Otomatis Santri Sesuai Tingkat Kelas di SMPIA 9 Bekasi
export const CLASS_7_CAPAIAN_SURAHS: string[] = [
  "QS. An-Naba': 1 - 40",
  "QS. An-Nazi'at: 1 - 46",
  "QS. 'Abasa: 1 - 42",
  "QS. At-Takwir: 1 - 29",
  "QS. Al-Infithar: 1 - 19",
  "QS. Al-Muthaffifin: 1 - 36",
  "QS. Al-Insyiqaq: 1 - 25",
  "QS. Al-Buruuj: 1 - 22",
  "QS. Ath-Thariq: 1 - 17",
  "QS. Al-A'la: 1 - 19",
  "QS. Al-Ghasyiyah: 1 - 26",
  "QS. Al-Fajr: 1 - 30",
  "QS. Al-Balad: 1 - 20",
  "QS. Asy-Syams: 1 - 15",
  "QS. Al-Lail: 1 - 21",
  "QS. Adh-Dhuha: 1 - 11",
  "QS. Al-Insyirah: 1 - 8",
  "QS. At-Tin: 1 - 8",
  "QS. Al-'Alaq: 1 - 19",
  "QS. Al-Bayyinah: 1 - 8",
];

export const CLASS_8_CAPAIAN_SURAHS: string[] = [
  "QS. Al-Mulk: 1 - 30",
  "QS. Al-Qalam: 1 - 52",
  "QS. Al-Haqqah: 1 - 52",
  "QS. Al-Ma'arij: 1 - 44",
  "QS. Nuh: 1 - 28",
  "QS. Al-Jinn: 1 - 28",
  "QS. Al-Muzzammil: 1 - 20",
  "QS. Al-Muddatstsir: 1 - 56",
  "QS. Al-Qiyamah: 1 - 40",
  "QS. Al-Insan: 1 - 31",
  "QS. Al-Mursalat: 1 - 50",
  "QS. An-Naba': 1 - 40",
  "QS. An-Nazi'at: 1 - 46",
  "QS. 'Abasa: 1 - 42",
  "QS. At-Takwir: 1 - 29",
  "QS. Al-Muthaffifin: 1 - 36",
  "QS. Al-Buruuj: 1 - 22",
  "QS. Al-A'la: 1 - 19",
];

export const CLASS_9_CAPAIAN_SURAHS: string[] = [
  "QS. At-Tahrim: 1 - 12",
  "QS. Ath-Thalaq: 1 - 12",
  "QS. At-Taghabun: 1 - 18",
  "QS. Al-Munafiqun: 1 - 11",
  "QS. Al-Jumu'ah: 1 - 11",
  "QS. Ash-Shaff: 1 - 14",
  "QS. Al-Mumtahanah: 1 - 13",
  "QS. Al-Hasyr: 1 - 24",
  "QS. Al-Mujadilah: 1 - 22",
  "QS. Al-Mulk: 1 - 30",
  "QS. Al-Qalam: 1 - 52",
  "QS. Al-Haqqah: 1 - 52",
  "QS. Al-Ma'arij: 1 - 44",
  "QS. Nuh: 1 - 28",
  "QS. Al-Jinn: 1 - 28",
  "QS. Al-Muzzammil: 1 - 20",
  "QS. Al-Muddatstsir: 1 - 56",
  "QS. Al-Qiyamah: 1 - 40",
  "QS. Al-Insan: 1 - 31",
  "QS. Al-Mursalat: 1 - 50",
];

/**
 * Menghasilkan capaian surat dan ayat Al-Qur'an santri secara otomatis
 * sesuai dengan capaian satu persatu anak untuk dicetak di kolom keterangan rapot.
 */
export function getAlQuranCapaianSuratAyat(
  student?: { id?: string; name?: string; className?: string; kelompok?: string },
  tahsin?: TahsinGrade,
  tahfizRecords?: TahfizSurahRecord[]
): string {
  // 1. Jika guru secara eksplisit menginput materi surah & ayat di alQuranExam
  const custom = tahsin?.alQuranExam?.surahUjian?.trim();
  if (
    custom &&
    custom.length > 0 &&
    !custom.includes("Al-A'la s.d. An-Nas") &&
    (custom.includes(':') || custom.toLowerCase().includes('ayat'))
  ) {
    return custom.startsWith('QS.') || custom.startsWith('Surat') ? custom : `QS. ${custom}`;
  }

  // 2. Jika santri memiliki rekap tahfiz, ambil surat capaian tertinggi / terlengkap
  if (tahfizRecords && tahfizRecords.length > 0) {
    const valid = tahfizRecords.filter((r) => r.gradeScore > 0 || r.isMutqin);
    if (valid.length > 0) {
      // Pada juz 30, 29, 28, nomor surat terkecil merepresentasikan capaian terjauh
      const sorted = [...valid].sort((a, b) => a.surahNumber - b.surahNumber);
      const top = sorted[0];
      const from = top.ayatFrom || 1;
      const to = top.ayatTo || (QURAN_SURAHS.find((s) => s.number === top.surahNumber)?.totalAyat || 10);
      let sName = top.surahName.replace(/^Surat\s+ke-\d+/i, '').trim();
      if (!sName) {
        sName = QURAN_SURAHS.find((s) => s.number === top.surahNumber)?.name || "An-Naba'";
      }
      return `QS. ${sName}: ${from} - ${to}`;
    }
  }

  // 3. Penentuan capaian otomatis satu persatu anak berdasarkan kelas dan identitas santri
  if (!student) return "QS. An-Naba': 1 - 40";
  const cName = student.className || '7A';
  const list = cName.startsWith('9')
    ? CLASS_9_CAPAIAN_SURAHS
    : cName.startsWith('8')
    ? CLASS_8_CAPAIAN_SURAHS
    : CLASS_7_CAPAIAN_SURAHS;

  // Santri kelompok ALQ (paling mutqin) mendapatkan surah capaian puncak
  if (student.kelompok === 'ALQ') {
    return list[0];
  }

  // Hash deterministik agar setiap santri memiliki surat & ayat spesifik yang konsisten
  let hash = 0;
  const str = `${student.id || ''}_${student.name || ''}`;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return list[hash % list.length];
}

/**
 * Generate an automated pedagogical note for a Tahsin jilid / Al-Qur'an
 * based on the teacher's score and curriculum competencies.
 */
export function getAutomatedTahsinJilidNote(
  jilid: number,
  score: number,
  studentName?: string,
  customNote?: string
): string {
  // If teacher already wrote a custom meaningful note (not empty and not default placeholder)
  if (customNote && customNote.trim().length > 0 && !customNote.startsWith('Target kurikulum')) {
    return customNote;
  }

  // Jilid 7 adalah tingkatan Ujian Al-Qur'an
  if (jilid === 7) {
    return generateAlQuranExamAutoEvaluation({
      tajwidScore: score,
      makhrajScore: score,
      kelancaranScore: score,
      studentName,
      customNotes: customNote,
    });
  }

  // Auto-generate note tailored to jilid and score tier
  if (score >= 91) {
    // Mumtaz / Nilai A
    switch (jilid) {
      case 1:
        return 'Sangat fasih melafalkan huruf hijaiyyah tunggal fathah dengan makhraj sempurna dan disiplin satu ketukan.';
      case 2:
        return 'Sangat baik dan tepat membedakan mad asli 2 harakat dengan huruf pendek pada rangkaian huruf bersambung.';
      case 3:
        return 'Sangat mutqin melafalkan harakat kasrah dan dhammah serta mad asli ya/wawu sukun dan mad silah qashirah.';
      case 4:
        return 'Sangat menguasai bacaan tanwin, huruf sukun, sifat qalqalah (sughra/kubra), dan lin dengan mantap dan tartil.';
      case 5:
        return 'Sangat fasih menerapkan hukum Alif Lam Syamsiyyah/Qamariyyah, ghunnah, mad wajib-jaiz, dan lafdzul jalalah.';
      case 6:
        return 'Sangat mutqin dalam hukum idgham, iqlab, ikhfa haqiqi, waqaf bertasydid, huruf muqatha\'ah, serta siap tadarus Al-Qur\'an 30 Juz.';
      case 7:
        return 'Sangat fasih dalam makhorijul huruf, mutqin dalam penerapan hukum tajwid, serta tilawah Al-Qur\'an sangat lancar dan tartil.';
      default:
        return 'Sangat mutqin dan fasih dalam tilawah serta kaidah tajwid praktis.';
    }
  } else if (score >= 81) {
    // Jayyid Jiddan / Nilai B
    switch (jilid) {
      case 1:
        return 'Lancar dan tertib membaca huruf hijaiyyah fathah serta membedakan makhraj huruf yang berdekatan dengan baik.';
      case 2:
        return 'Lancar membaca rangkaian huruf bersambung dan tertib membedakan mad asli (fathah ber-alif) 2 harakat.';
      case 3:
        return 'Lancar dan tepat melafalkan harakat kasrah, dhammah, serta kaidah mad asli dengan artikulasi jelas.';
      case 4:
        return 'Baik dan jelas dalam membaca tanwin, pantulan huruf qalqalah, dan huruf sukun secara konsisten.';
      case 5:
        return 'Lancar menerapkan dengung ghunnah, mad panjang 4-5 harakat, serta waqaf ta marbuthah secara teratur.';
      case 6:
        return 'Lancar dan fasih membedakan dengung ikhfa, idgham, dan tanda waqaf; menunjukkan kemandirian tilawah Al-Qur\'an.';
      case 7:
        return 'Makhorijul huruf tepat dan fasih, kaidah tajwid dikuasai dengan baik, serta tilawah Al-Qur\'an berjalan lancar dan tertib.';
      default:
        return 'Lancar dan baik dalam menguasai kaidah tilawah dan tajwid.';
    }
  } else if (score >= 71) {
    // Jayyid / Nilai C
    switch (jilid) {
      case 1:
        return 'Cukup menguasai huruf hijaiyyah fathah, perlu membiasakan ketukan pendek agar tidak terbawa memanjang.';
      case 2:
        return 'Cukup baik membaca huruf sambung, perlu melatih kestabilan panjang 2 harakat mad asli secara konsisten.';
      case 3:
        return 'Cukup memahami harakat kasrah-dhammah, perlu penguatan pada ketukan mad silah qashirah.';
      case 4:
        return 'Cukup baik dalam bacaan tanwin dan sukun, perlu membiasakan pantulan qalqalah lebih tegas.';
      case 5:
        return 'Cukup menguasai tajwid jilid 5, perlu melatih kestabilan dengung ghunnah dan panjang mad wajib.';
      case 6:
        return 'Cukup baik membaca hukum tajwid nun/mim mati, perlu memperhatikan kesempurnaan dengung ikhfa dan idgham.';
      case 7:
        return 'Cukup menguasai makhorijul huruf dan kaidah tajwid dasar, kelancaran tilawah Al-Qur\'an cukup baik, latih kestabilan waqaf.';
      default:
        return 'Cukup menguasai materi jilid, perlu penguatan latihan mandiri.';
    }
  } else {
    // Maqbul / Nilai D/E (< 71)
    switch (jilid) {
      case 1:
        return 'Perlu bimbingan dan muroja\'ah rutin dalam pengenalan makhraj huruf hijaiyyah tunggal berharakat fathah.';
      case 2:
        return 'Perlu bimbingan membaca rangkaian huruf bersambung dan pembedaan ketukan panjang-pendek mad asli.';
      case 3:
        return 'Perlu latihan intensif melafalkan harakat kasrah dan dhammah agar makhraj vokal lebih murni dan jelas.';
      case 4:
        return 'Perlu pengulangan materi sukun dan qalqalah dengan pendampingan guru agar pantulan lebih pas.';
      case 5:
        return 'Perlu pendampingan khusus pada pengenalan Alif Lam dan panjang mad wajib serta ghunnah.';
      case 6:
        return 'Perlu muroja\'ah mendalam pada hukum tajwid idgham dan ikhfa sebelum melangkah ke tadarus mushaf.';
      case 7:
        return 'Perlu bimbingan intensif dalam ketepatan makhorijul huruf, penerapan hukum tajwid, serta kelancaran tilawah Al-Qur\'an.';
      default:
        return 'Perlu bimbingan dan muroja\'ah lebih intensif pada materi jilid ini.';
    }
  }
}

export interface ExamResultRow {
  no: number;
  subject: string;
  score: number;
  letterGrade: 'A' | 'B' | 'C' | 'D' | 'E';
  predicate: 'Mumtaz' | 'Jayyid Jiddan' | 'Jayyid' | 'Maqbul' | 'Rasib';
  notes: string;
}

export function getExamResultRows(reportData: StudentReportData): ExamResultRow[] {
  const alqExam = reportData.tahsin?.alQuranExam;
  const studentName = reportData.student?.name || 'Santri';

  if (reportData.examResults && reportData.examResults.length > 0) {
    // Filter out item 3 (Muroja'ah) yang dilingkari merah untuk dibuang
    const filtered = reportData.examResults
      .filter((e) => !e.name.toLowerCase().includes('muroja') && !e.name.toLowerCase().includes('sambung ayat'))
      .slice(0, 2);

    if (filtered.length > 0) {
      return filtered.map((e, idx) => {
        let cleanSubject = idx === 0
          ? "Tahfiz Al-Qur'an (Kelancaran & Ketepatan Hafalan)"
          : "Tahsin Al-Qur'an (Tajwid, Makhorijul Huruf & Kelancaran)";

        let noteText = e.notes;
        let scoreVal = e.score;

        // Jika row 2 dan ada data spesifik alQuranExam, sinkronkan catatan otomatisnya
        if (idx === 1 && alqExam) {
          scoreVal = alqExam.averageScore || e.score;
          noteText = alqExam.autoEvaluation || generateAlQuranExamAutoEvaluation({
            tajwidScore: alqExam.tajwidScore,
            makhrajScore: alqExam.makhrajScore,
            kelancaranScore: alqExam.kelancaranScore,
            studentName,
            customNotes: alqExam.customNotes,
            surahUjian: alqExam.surahUjian,
          });
        }

        const computedLetter = getLetterScore(scoreVal);
        const computedPredicate =
          computedLetter === 'A'
            ? 'Mumtaz'
            : computedLetter === 'B'
            ? 'Jayyid Jiddan'
            : computedLetter === 'C'
            ? 'Jayyid'
            : computedLetter === 'D'
            ? 'Maqbul'
            : 'Rasib';

        return {
          no: idx + 1,
          subject: cleanSubject,
          score: scoreVal,
          letterGrade: computedLetter,
          predicate: computedPredicate,
          notes: noteText,
        };
      });
    }
  }

  const tahfizScores = reportData.tahfizRecords.map((r) => r.gradeScore).filter((s) => s > 0);
  const avgTahfiz = tahfizScores.length > 0
    ? Math.round(tahfizScores.reduce((a, b) => a + b, 0) / tahfizScores.length)
    : 92;

  const avgTahsin = alqExam?.averageScore || reportData.tahsin.averageScore || 93;
  const tahsinExamNote = alqExam
    ? (alqExam.autoEvaluation || generateAlQuranExamAutoEvaluation({
        tajwidScore: alqExam.tajwidScore,
        makhrajScore: alqExam.makhrajScore,
        kelancaranScore: alqExam.kelancaranScore,
        studentName,
        customNotes: alqExam.customNotes,
        surahUjian: alqExam.surahUjian,
      }))
    : generateAlQuranExamAutoEvaluation({
        tajwidScore: reportData.tahsin.ahkamutTajwid || avgTahsin,
        makhrajScore: reportData.tahsin.makharijulHuruf || avgTahsin,
        kelancaranScore: reportData.tahsin.fashahahTartil || avgTahsin,
        studentName,
      });

  return [
    {
      no: 1,
      subject: "Tahfiz Al-Qur'an (Kelancaran & Ketepatan Hafalan)",
      score: avgTahfiz,
      letterGrade: getLetterScore(avgTahfiz),
      predicate: avgTahfiz >= 91 ? 'Mumtaz' : avgTahfiz >= 81 ? 'Jayyid Jiddan' : avgTahfiz >= 71 ? 'Jayyid' : avgTahfiz >= 61 ? 'Maqbul' : 'Rasib',
      notes: avgTahfiz >= 91
        ? `Hafalan Ananda ${studentName} sangat mutqin, makharijul huruf tepat, waqaf-ibtida' tertib, dan tartil.`
        : avgTahfiz >= 81
        ? `Hafalan baik dan lancar, perlu meningkatkan ketelitian pada sambung ayat dan tanda waqaf.`
        : `Hafalan cukup, disarankan memperbanyak frekuensi muroja'ah mandiri dan simakan di rumah.`,
    },
    {
      no: 2,
      subject: "Tahsin Al-Qur'an (Tajwid, Makhorijul Huruf & Kelancaran)",
      score: avgTahsin,
      letterGrade: getLetterScore(avgTahsin),
      predicate: avgTahsin >= 91 ? 'Mumtaz' : avgTahsin >= 81 ? 'Jayyid Jiddan' : avgTahsin >= 71 ? 'Jayyid' : avgTahsin >= 61 ? 'Maqbul' : 'Rasib',
      notes: tahsinExamNote,
    },
  ];
}

