import * as XLSX from 'xlsx';
import {
  Student,
  StudentReportData,
  SchoolSettings,
  IqroJilid,
  IqroStatus,
  AlQuranExamRecord,
  ExamResult,
  IqroJilidRecord,
  IqroMaterialAspect,
} from '../types';
import { IQRA_SECTIONS, TAHFIZ_SPREADSHEET_SURAHS } from '../data/spreadsheetCurriculum';
import { QURAN_SURAHS, getPredicate } from '../data/quranData';
import {
  ALAZHAR_TAHSIN_CURRICULUM,
  getAlQuranCapaianSuratAyat,
  RENTANG_NILAI_STANDARDS,
  generateAlQuranExamAutoEvaluation,
  getAutomatedTahsinJilidNote,
  getLetterScore,
} from '../data/alazharReportFormat';

export interface ParsedStudentGradeRow {
  studentId?: string;
  nis: string;
  nisn?: string;
  name: string;
  className: string;
  isMatched: boolean;
  // Identitas capaian jilid aktif
  currentJilid?: IqroJilid;
  currentHalaman?: number;
  currentJilidStatus?: IqroStatus;
  // Nilai per aspek Iqro' (key memakai ID kanonik ALAZHAR_TAHSIN_CURRICULUM & kompatibilitas spreadsheet)
  iqraAspects: Record<string, string>;
  // Status & keterangan kenaikan jilid per jilid (1-6)
  iqraStatus: Record<number, string>;
  iqraJilidKeterangan: Record<number, string>;
  iqraJilidNotes: Record<number, string>;
  // Nilai Ujian Al-Qur'an (3 Pilar + Capaian Surat & Ayat)
  alQuran: {
    tajwid?: number;
    makhraj?: number;
    kelancaran?: number;
    capaianSuratAyat?: string;
    customNotes?: string;
  };
  // Nilai Tahfiz per surat (1-114)
  tahfizScores: Record<number, number>;
  // Bagian B Rapot: Hasil Ujian Akhir
  examResults?: {
    tahfizScore?: number;
    tahfizNotes?: string;
    tahsinScore?: number;
    tahsinNotes?: string;
  };
  // Adab & Catatan Umum
  adab?: {
    kedisiplinan?: 'A' | 'B' | 'C';
    adabMushaf?: 'A' | 'B' | 'C';
    kerajinanMurojaah?: 'A' | 'B' | 'C';
    semangatHalaqah?: 'A' | 'B' | 'C';
  };
  notes?: string;
}

export interface ParseExcelResult {
  totalRows: number;
  matchedCount: number;
  unmatchedCount: number;
  rows: ParsedStudentGradeRow[];
  detectedColumns: string[];
  sheetName: string;
  sheetsRead: string[];
}

export type ExcelTemplateMode = 'prefilled' | 'blank';

// Daftar urutan surat Juz 30 -> 26 persis sesuai tabel Rapot Tahfiz (69 surat)
const RAPOT_TAHFIZ_SURAHS = TAHFIZ_SPREADSHEET_SURAHS.map((s) => {
  const full = QURAN_SURAHS.find((q) => q.number === s.surahNumber);
  return {
    surahNumber: s.surahNumber,
    name: full?.name || s.name,
    juz: s.juz,
    totalAyat: full?.totalAyat || 10,
  };
});

// Helper: ambil nilai aspek untuk jilid 1..6 dari StudentReportData
function getAspectValueFromReport(
  report: StudentReportData | undefined,
  jilid: number,
  aspectId: string,
  aspectName: string
): number | '' {
  if (!report?.tahsin) return '';
  const found = report.tahsin.aspects?.find(
    (a) =>
      a.key === aspectId ||
      a.name.toLowerCase().includes(aspectName.toLowerCase().slice(0, 12))
  );
  if (found && found.score > 0) return found.score;
  const hist = report.tahsin.jilidHistory?.[jilid as IqroJilid];
  if (hist && hist.score > 0) return hist.score;
  return '';
}

function getSurahScoreFromReport(report: StudentReportData | undefined, surahNumber: number): number | '' {
  if (!report?.tahfizRecords) return '';
  const rec = report.tahfizRecords.find((r) => r.surahNumber === surahNumber);
  return rec && rec.gradeScore > 0 ? rec.gradeScore : '';
}

function setFormulaCell(
  ws: XLSX.WorkSheet,
  rowIdx: number,
  colIdx: number,
  formula: string,
  fallbackValue?: string | number
) {
  const addr = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
  if (typeof fallbackValue === 'number') {
    ws[addr] = { t: 'n', f: formula, v: fallbackValue };
  } else if (typeof fallbackValue === 'string' && fallbackValue !== '') {
    ws[addr] = { t: 's', f: formula, v: fallbackValue };
  } else {
    ws[addr] = { t: 's', f: formula };
  }
}

/**
 * Unduh Format Excel Resmi Terintegrasi Rapot (.xlsx) untuk Guru Mengisi Nilai
 * Berisi 4 Sheet Terintegrasi:
 * 1. `1_Tahsin_Iqro_AlQuran` (Iqro 1-6 + Al-Qur'an 3 Pilar + Capaian Surat & Ayat)
 * 2. `2_Tahfiz_Hafalan_Surat` (69 Surat Juz 30 s.d. 26 sesuai tabel Rapot)
 * 3. `3_Ujian_Akhir_Adab_Rapot` (Bagian B Ujian Akhir + Penilaian Adab & Catatan)
 * 4. `Panduan & 114 Surat` (Petunjuk Guru + Rentang Nilai + Daftar Lengkap 114 Surat)
 */
export function downloadRapotIntegratedExcelTemplate(params: {
  students: Student[];
  selectedClass: string;
  reports?: Record<string, StudentReportData>;
  settings?: SchoolSettings;
  teacherName?: string;
  mode?: ExcelTemplateMode;
}): void {
  const {
    students,
    selectedClass,
    reports = {},
    settings,
    teacherName,
    mode = 'prefilled',
  } = params;

  const isBlank = mode === 'blank';
  const wb = XLSX.utils.book_new();
  const classLabel = selectedClass === 'all' ? 'Semua Kelas' : `Kelas ${selectedClass}`;
  const iqroGroups = ALAZHAR_TAHSIN_CURRICULUM.filter((g) => g.jilid <= 6);

  // =========================================================================
  // SHEET 1: 1_Tahsin_Iqro_AlQuran
  // =========================================================================
  const s1GroupRow: string[] = [
    'IDENTITAS SANTRI (JANGAN UBAH NIS / NISN)', '', '', '', '',
    'POSISI IQRO SAAT INI', '', '',
  ];
  const s1Headers: string[] = [
    'No',
    'NIS',
    'NISN',
    'Nama Peserta Didik',
    'Kelas',
    'Jilid Saat Ini (1-6)',
    'Halaman Terakhir',
    'Status Jilid Saat Ini',
  ];

  // Track column indices for formulas
  const jilidHeaderMeta: Array<{
    jilid: number;
    aspectColIndices: number[];
    ketColIdx: number;
    noteColIdx: number;
  }> = [];

  iqroGroups.forEach((group) => {
    const startCol = s1Headers.length;
    const aspectColIndices: number[] = [];
    group.aspects.forEach((asp) => {
      s1GroupRow.push(`TAHSIN IQRO' JILID ${group.jilid} (Nilai 0-100)`);
      s1Headers.push(`Iqro ${group.jilid} - ${asp.name}`);
      aspectColIndices.push(s1Headers.length - 1);
    });
    s1GroupRow.push(`TAHSIN IQRO' JILID ${group.jilid} (Nilai 0-100)`);
    s1Headers.push(`Iqro ${group.jilid} - Keterangan`);
    const ketColIdx = s1Headers.length - 1;

    s1GroupRow.push(`TAHSIN IQRO' JILID ${group.jilid} (Nilai 0-100)`);
    s1Headers.push(`Iqro ${group.jilid} - Catatan Evaluasi (Opsional)`);
    const noteColIdx = s1Headers.length - 1;

    jilidHeaderMeta.push({ jilid: group.jilid, aspectColIndices, ketColIdx, noteColIdx });
    void startCol;
  });

  // Al-Qur'an columns
  const alqTajwidColIdx = s1Headers.length;
  s1GroupRow.push("UJIAN AL-QUR'AN (MASUK KOLOM AL-QUR'AN DI RAPOT)");
  s1Headers.push('Al-Quran - Tajwid (0-100)');

  const alqMakhrajColIdx = s1Headers.length;
  s1GroupRow.push("UJIAN AL-QUR'AN (MASUK KOLOM AL-QUR'AN DI RAPOT)");
  s1Headers.push('Al-Quran - Makhorijul Huruf (0-100)');

  const alqKelancaranColIdx = s1Headers.length;
  s1GroupRow.push("UJIAN AL-QUR'AN (MASUK KOLOM AL-QUR'AN DI RAPOT)");
  s1Headers.push('Al-Quran - Kelancaran (0-100)');

  const alqAvgColIdx = s1Headers.length;
  s1GroupRow.push("UJIAN AL-QUR'AN (MASUK KOLOM AL-QUR'AN DI RAPOT)");
  s1Headers.push('Al-Quran - Rerata (Otomatis)');

  const alqHurufColIdx = s1Headers.length;
  s1GroupRow.push("UJIAN AL-QUR'AN (MASUK KOLOM AL-QUR'AN DI RAPOT)");
  s1Headers.push('Al-Quran - Huruf (Otomatis)');

  const alqPredColIdx = s1Headers.length;
  s1GroupRow.push("UJIAN AL-QUR'AN (MASUK KOLOM AL-QUR'AN DI RAPOT)");
  s1Headers.push('Al-Quran - Predikat (Otomatis)');

  s1GroupRow.push("UJIAN AL-QUR'AN (MASUK KOLOM AL-QUR'AN DI RAPOT)");
  s1Headers.push('Al-Quran - Capaian Surat & Ayat');

  s1GroupRow.push("UJIAN AL-QUR'AN (MASUK KOLOM AL-QUR'AN DI RAPOT)");
  s1Headers.push('Al-Quran - Catatan Evaluasi (Opsional)');

  const s1TitleRows: any[][] = [
    [`FORMAT INPUT NILAI TAHSIN IQRO' & AL-QUR'AN (TERINTEGRASI RAPOT) - ${settings?.schoolName || 'SMP ISLAM AL AZHAR 9 BEKASI'}`],
    [
      `${classLabel} | Tahun Pelajaran: ${settings?.academicYear || '2025/2026'} | Semester: ${settings?.semester || 'I (Satu)'} | Guru: ${teacherName || settings?.coordinatorName || 'Guru Pengampu'} | Petunjuk: Isi angka 0-100, jangan ubah kolom NIS/NISN.`,
    ],
    s1GroupRow,
    s1Headers,
  ];

  const s1DataRows: any[][] = students.map((std, idx) => {
    const rep = reports[std.id];
    const row: any[] = [
      idx + 1,
      std.nis,
      std.nisn,
      std.name,
      std.className,
      isBlank ? (rep?.tahsin?.jilid || 6) : (rep?.tahsin?.jilid || 6),
      isBlank ? '' : (rep?.tahsin?.halaman || 30),
      isBlank ? 'Lulus (Naik Jilid)' : (rep?.tahsin?.jilidStatus || 'Lulus (Naik Jilid)'),
    ];

    iqroGroups.forEach((group) => {
      const jHist = rep?.tahsin?.jilidHistory?.[group.jilid as IqroJilid];
      group.aspects.forEach((asp) => {
        if (isBlank) {
          row.push('');
        } else {
          const val = getAspectValueFromReport(rep, group.jilid, asp.id, asp.name);
          row.push(val !== '' ? val : asp.defaultScore);
        }
      });
      const ketVal =
        jHist?.keterangan ||
        (jHist?.status === 'Perlu Pengulangan' ? `TETAP DI JILID ${group.jilid}` : group.keterangan);
      row.push(isBlank ? group.keterangan : ketVal);
      row.push(isBlank ? '' : (jHist?.notes || ''));
    });

    // Al-Qur'an
    const alq = rep?.tahsin?.alQuranExam;
    const tVal = isBlank ? '' : (alq?.tajwidScore ?? rep?.tahsin?.ahkamutTajwid ?? 94);
    const mVal = isBlank ? '' : (alq?.makhrajScore ?? rep?.tahsin?.makharijulHuruf ?? 93);
    const kVal = isBlank ? '' : (alq?.kelancaranScore ?? rep?.tahsin?.fashahahTartil ?? 95);
    const avgVal =
      typeof tVal === 'number' && typeof mVal === 'number' && typeof kVal === 'number'
        ? Math.round((tVal + mVal + kVal) / 3)
        : '';
    const hurufVal = typeof avgVal === 'number' ? getLetterScore(avgVal) : '';
    const predVal = typeof avgVal === 'number' ? getPredicate(avgVal) : '';
    const defaultCapaian = getAlQuranCapaianSuratAyat(std, rep?.tahsin, rep?.tahfizRecords);

    row.push(tVal);
    row.push(mVal);
    row.push(kVal);
    row.push(avgVal);
    row.push(hurufVal);
    row.push(predVal);
    row.push(isBlank ? defaultCapaian : (alq?.surahUjian || defaultCapaian));
    row.push(isBlank ? '' : (alq?.customNotes || ''));

    return row;
  });

  const ws1 = XLSX.utils.aoa_to_sheet([...s1TitleRows, ...s1DataRows]);

  // Inject live Excel formulas into Sheet 1 Al-Qur'an Rerata, Huruf & Predikat columns
  const s1DataStartRow = 4; // 0-indexed row 4 = Excel row 5
  const colT = XLSX.utils.encode_col(alqTajwidColIdx);
  const colK = XLSX.utils.encode_col(alqKelancaranColIdx);
  const colAvg = XLSX.utils.encode_col(alqAvgColIdx);

  students.forEach((_, idx) => {
    const r = s1DataStartRow + idx;
    const excelRow = r + 1;
    const avgCellVal = s1DataRows[idx][alqAvgColIdx];
    const hurufCellVal = s1DataRows[idx][alqHurufColIdx];
    const predCellVal = s1DataRows[idx][alqPredColIdx];

    setFormulaCell(
      ws1,
      r,
      alqAvgColIdx,
      `IF(COUNT(${colT}${excelRow}:${colK}${excelRow})=0,"",ROUND(AVERAGE(${colT}${excelRow}:${colK}${excelRow}),0))`,
      avgCellVal
    );
    setFormulaCell(
      ws1,
      r,
      alqHurufColIdx,
      `IF(${colAvg}${excelRow}="","",IF(${colAvg}${excelRow}>=91,"A",IF(${colAvg}${excelRow}>=81,"B",IF(${colAvg}${excelRow}>=71,"C",IF(${colAvg}${excelRow}>=61,"D","E")))))`,
      hurufCellVal
    );
    setFormulaCell(
      ws1,
      r,
      alqPredColIdx,
      `IF(${colAvg}${excelRow}="","",IF(${colAvg}${excelRow}>=91,"Mumtaz",IF(${colAvg}${excelRow}>=81,"Jayyid Jiddan",IF(${colAvg}${excelRow}>=71,"Jayyid",IF(${colAvg}${excelRow}>=61,"Maqbul","Rasib")))))`,
      predCellVal
    );
  });

  // Merges for Sheet 1 group headers
  const s1Merges: XLSX.Range[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: Math.min(14, s1Headers.length - 1) } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: Math.min(14, s1Headers.length - 1) } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 4 } },
    { s: { r: 2, c: 5 }, e: { r: 2, c: 7 } },
  ];
  let cursorCol = 8;
  iqroGroups.forEach((group) => {
    const span = group.aspects.length + 2;
    s1Merges.push({ s: { r: 2, c: cursorCol }, e: { r: 2, c: cursorCol + span - 1 } });
    cursorCol += span;
  });
  s1Merges.push({ s: { r: 2, c: cursorCol }, e: { r: 2, c: s1Headers.length - 1 } });
  ws1['!merges'] = s1Merges;

  ws1['!cols'] = s1Headers.map((h) => {
    if (h === 'No') return { wch: 5 };
    if (h === 'NIS' || h === 'NISN') return { wch: 13 };
    if (h === 'Nama Peserta Didik') return { wch: 28 };
    if (h === 'Kelas') return { wch: 8 };
    if (h.includes('Capaian')) return { wch: 26 };
    if (h.includes('Catatan')) return { wch: 30 };
    if (h.includes('Keterangan')) return { wch: 22 };
    if (h.includes('Status')) return { wch: 20 };
    return { wch: 16 };
  });

  XLSX.utils.book_append_sheet(wb, ws1, '1_Tahsin_Iqro_AlQuran');

  // =========================================================================
  // SHEET 2: 2_Tahfiz_Hafalan_Surat
  // =========================================================================
  const s2Headers: string[] = [
    'No',
    'NIS',
    'NISN',
    'Nama Peserta Didik',
    'Kelas',
    'Target Juz',
    'Jumlah Surat Dinilai (Otomatis)',
    'Rata-Rata Tahfiz (Otomatis)',
    'Predikat Tahfiz (Otomatis)',
    ...RAPOT_TAHFIZ_SURAHS.map((s) => `${s.surahNumber}. ${s.name} (Juz ${s.juz})`),
  ];

  const s2GroupRow: string[] = [
    'IDENTITAS SANTRI', '', '', '', '', '',
    'REKAP OTOMATIS', '', '',
    ...RAPOT_TAHFIZ_SURAHS.map((s) => `JUZ ${s.juz}`),
  ];

  const s2CountColIdx = 6;
  const s2AvgColIdx = 7;
  const s2PredColIdx = 8;
  const s2FirstSurahColIdx = 9;
  const s2LastSurahColIdx = s2Headers.length - 1;

  const s2DataRows: any[][] = students.map((std, idx) => {
    const rep = reports[std.id];
    const surahValues = RAPOT_TAHFIZ_SURAHS.map((s) =>
      isBlank ? '' : getSurahScoreFromReport(rep, s.surahNumber)
    );
    const validScores = surahValues.filter((v): v is number => typeof v === 'number' && v > 0);
    const avg = validScores.length > 0 ? Number((validScores.reduce((a, b) => a + b, 0) / validScores.length).toFixed(1)) : '';
    const pred = typeof avg === 'number' ? getPredicate(avg) : '';

    return [
      idx + 1,
      std.nis,
      std.nisn,
      std.name,
      std.className,
      std.targetJuz,
      validScores.length,
      avg,
      pred,
      ...surahValues,
    ];
  });

  const ws2 = XLSX.utils.aoa_to_sheet([
    [`FORMAT INPUT NILAI TAHFIZ PER SURAT (TERINTEGRASI TABEL TAHFIZ RAPOT) - ${settings?.schoolName || 'SMP ISLAM AL AZHAR 9 BEKASI'}`],
    [
      `${classLabel} | Isi angka 0-100 pada kolom surat yang telah disetor/diujikan. Kosongkan jika belum disetor. Anda juga boleh menambah kolom surat Juz 1-25 di sebelah kanan (misal: "36. Yasin").`,
    ],
    s2GroupRow,
    s2Headers,
    ...s2DataRows,
  ]);

  const s2FirstSurahColLetter = XLSX.utils.encode_col(s2FirstSurahColIdx);
  const s2LastSurahColLetter = XLSX.utils.encode_col(s2LastSurahColIdx);
  const s2AvgColLetter = XLSX.utils.encode_col(s2AvgColIdx);

  students.forEach((_, idx) => {
    const r = 4 + idx;
    const excelRow = r + 1;
    setFormulaCell(
      ws2,
      r,
      s2CountColIdx,
      `COUNT(${s2FirstSurahColLetter}${excelRow}:${s2LastSurahColLetter}${excelRow})`,
      s2DataRows[idx][s2CountColIdx]
    );
    setFormulaCell(
      ws2,
      r,
      s2AvgColIdx,
      `IFERROR(ROUND(AVERAGE(${s2FirstSurahColLetter}${excelRow}:${s2LastSurahColLetter}${excelRow}),1),"")`,
      s2DataRows[idx][s2AvgColIdx]
    );
    setFormulaCell(
      ws2,
      r,
      s2PredColIdx,
      `IF(${s2AvgColLetter}${excelRow}="","",IF(${s2AvgColLetter}${excelRow}>=91,"Mumtaz",IF(${s2AvgColLetter}${excelRow}>=81,"Jayyid Jiddan",IF(${s2AvgColLetter}${excelRow}>=71,"Jayyid",IF(${s2AvgColLetter}${excelRow}>=61,"Maqbul","Rasib")))))`,
      s2DataRows[idx][s2PredColIdx]
    );
  });

  ws2['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 12 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 12 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 5 } },
    { s: { r: 2, c: 6 }, e: { r: 2, c: 8 } },
  ];
  ws2['!cols'] = s2Headers.map((h) => {
    if (h === 'No') return { wch: 5 };
    if (h === 'NIS' || h === 'NISN') return { wch: 13 };
    if (h === 'Nama Peserta Didik') return { wch: 28 };
    if (h === 'Kelas') return { wch: 8 };
    if (h === 'Target Juz') return { wch: 20 };
    return { wch: 15 };
  });

  XLSX.utils.book_append_sheet(wb, ws2, '2_Tahfiz_Hafalan_Surat');

  // =========================================================================
  // SHEET 3: 3_Ujian_Akhir_Adab_Rapot
  // =========================================================================
  const s3Headers: string[] = [
    'No',
    'NIS',
    'NISN',
    'Nama Peserta Didik',
    'Kelas',
    'Nilai Ujian Tahfiz Al-Quran (0-100)',
    'Predikat Ujian Tahfiz (Otomatis)',
    'Catatan Evaluasi Ujian Tahfiz',
    'Nilai Ujian Tahsin Al-Quran (0-100)',
    'Predikat Ujian Tahsin (Otomatis)',
    'Catatan Evaluasi Ujian Tahsin (Opsional)',
    'Adab - Kedisiplinan (A/B/C)',
    'Adab - Adab Mushaf (A/B/C)',
    'Adab - Kerajinan Murojaah (A/B/C)',
    'Adab - Semangat Halaqah (A/B/C)',
    'Catatan Umum Pembimbing / Adab',
  ];

  const s3GroupRow: string[] = [
    'IDENTITAS SANTRI', '', '', '', '',
    'BAGIAN B RAPOT: HASIL UJIAN & EVALUASI AKHIR', '', '', '', '', '',
    'SIKAP, ADAB HALAQAH & CATATAN UMUM', '', '', '', '',
  ];

  const s3DataRows: any[][] = students.map((std, idx) => {
    const rep = reports[std.id];
    const tahfizExam = rep?.examResults?.[0];
    const tahsinExam = rep?.examResults?.[1];

    const tahfizScores = (rep?.tahfizRecords || []).map((r) => r.gradeScore).filter((v) => v > 0);
    const derivedTahfiz =
      tahfizScores.length > 0 ? Math.round(tahfizScores.reduce((a, b) => a + b, 0) / tahfizScores.length) : '';
    const tahfizVal = isBlank ? '' : (tahfizExam?.score ?? derivedTahfiz);
    const tahsinVal = isBlank ? '' : (rep?.tahsin?.alQuranExam?.averageScore ?? tahsinExam?.score ?? '');

    return [
      idx + 1,
      std.nis,
      std.nisn,
      std.name,
      std.className,
      tahfizVal,
      typeof tahfizVal === 'number' ? getPredicate(tahfizVal) : '',
      isBlank ? '' : (tahfizExam?.notes || ''),
      tahsinVal,
      typeof tahsinVal === 'number' ? getPredicate(tahsinVal) : '',
      isBlank ? '' : (tahsinExam?.notes || ''),
      isBlank ? 'A' : (rep?.adab?.kedisiplinan || 'A'),
      isBlank ? 'A' : (rep?.adab?.adabMushaf || 'A'),
      isBlank ? 'A' : (rep?.adab?.kerajinanMurojaah || 'A'),
      isBlank ? 'A' : (rep?.adab?.semangatHalaqah || 'A'),
      isBlank ? '' : (rep?.adab?.generalNotes || ''),
    ];
  });

  const ws3 = XLSX.utils.aoa_to_sheet([
    [`FORMAT INPUT HASIL UJIAN AKHIR & ADAB HALAQAH (BAGIAN B RAPOT) - ${settings?.schoolName || 'SMP ISLAM AL AZHAR 9 BEKASI'}`],
    [
      `${classLabel} | Nilai Ujian Tahsin otomatis mengambil rata-rata Al-Qur'an dari Sheet 1 jika dikosongkan. Isi catatan khusus atau biarkan kosong untuk evaluasi otomatis sistem.`,
    ],
    s3GroupRow,
    s3Headers,
    ...s3DataRows,
  ]);

  students.forEach((_, idx) => {
    const r = 4 + idx;
    const excelRow = r + 1;
    // Predikat Ujian Tahfiz (col 6 -> based on col 5 F)
    setFormulaCell(
      ws3,
      r,
      6,
      `IF(F${excelRow}="","",IF(F${excelRow}>=91,"Mumtaz",IF(F${excelRow}>=81,"Jayyid Jiddan",IF(F${excelRow}>=71,"Jayyid",IF(F${excelRow}>=61,"Maqbul","Rasib")))))`,
      s3DataRows[idx][6]
    );
    // Nilai Ujian Tahsin (col 8 I): default link to Sheet 1 Al-Qur'an Avg if blank template, or prefilled value
    if (isBlank) {
      setFormulaCell(
        ws3,
        r,
        8,
        `IF('1_Tahsin_Iqro_AlQuran'!${colAvg}${excelRow}="","",'1_Tahsin_Iqro_AlQuran'!${colAvg}${excelRow})`,
        ''
      );
    }
    // Predikat Ujian Tahsin (col 9 -> based on col 8 I)
    setFormulaCell(
      ws3,
      r,
      9,
      `IF(I${excelRow}="","",IF(I${excelRow}>=91,"Mumtaz",IF(I${excelRow}>=81,"Jayyid Jiddan",IF(I${excelRow}>=71,"Jayyid",IF(I${excelRow}>=61,"Maqbul","Rasib")))))`,
      s3DataRows[idx][9]
    );
  });

  ws3['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 12 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 12 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 4 } },
    { s: { r: 2, c: 5 }, e: { r: 2, c: 10 } },
    { s: { r: 2, c: 11 }, e: { r: 2, c: 15 } },
  ];
  ws3['!cols'] = [
    { wch: 5 },  // No
    { wch: 13 }, // NIS
    { wch: 13 }, // NISN
    { wch: 28 }, // Nama
    { wch: 8 },  // Kelas
    { wch: 22 }, // Nilai Ujian Tahfiz
    { wch: 20 }, // Predikat Tahfiz
    { wch: 36 }, // Catatan Tahfiz
    { wch: 22 }, // Nilai Ujian Tahsin
    { wch: 20 }, // Predikat Tahsin
    { wch: 36 }, // Catatan Tahsin
    { wch: 18 }, // Kedisiplinan
    { wch: 18 }, // Adab Mushaf
    { wch: 20 }, // Murojaah
    { wch: 20 }, // Semangat
    { wch: 38 }, // Catatan Umum
  ];

  XLSX.utils.book_append_sheet(wb, ws3, '3_Ujian_Akhir_Adab_Rapot');

  // =========================================================================
  // SHEET 4: Panduan & 114 Surat
  // =========================================================================
  const guideRows: any[][] = [
    [`PANDUAN PENGISIAN FORMAT EXCEL INPUT NILAI TERINTEGRASI RAPOT - ${settings?.schoolName || 'SMP ISLAM AL AZHAR 9 BEKASI'}`],
    [''],
    ['INFORMASI DOKUMEN', ''],
    ['Kelas / Rombel', classLabel],
    ['Tahun Pelajaran', settings?.academicYear || '2025/2026'],
    ['Semester', settings?.semester || 'I (Satu)'],
    ['Koordinator Tahfiz', settings?.coordinatorName || 'Mahmud Ali Yafi, S.S, M.Pd.I.'],
    ['Kepala Sekolah', settings?.principalName || 'Andi Krisdianto, S.Pd.I'],
    ['Tanggal Rapot', settings?.reportDate || '22 Desember 2025'],
    [''],
    ['LANGKAH PENGGUNAAN UNTUK GURU', ''],
    ['1. Jangan ubah kolom NIS & NISN', 'Kolom NIS dan NISN digunakan sistem untuk mencocokkan nilai ke Rapot masing-masing santri secara akurat.'],
    ['2. Isi Sheet 1 (1_Tahsin_Iqro_AlQuran)', 'Masukkan nilai aspek Iqro Jilid 1 s.d. 6 (0-100), Status/Keterangan Jilid, serta Nilai Al-Qur\'an (Tajwid, Makhorijul Huruf, Kelancaran) dan Capaian Surat & Ayat.'],
    ['3. Isi Sheet 2 (2_Tahfiz_Hafalan_Surat)', 'Masukkan nilai hafalan per surat (0-100) untuk Juz 30, 29, 28, 27, dan 26. Sel kosong berarti surat belum disetor.'],
    ['4. Isi Sheet 3 (3_Ujian_Akhir_Adab_Rapot)', 'Masukkan Nilai Ujian Akhir Tahfiz & Tahsin (Bagian B Rapot) serta predikat Adab (A/B/C) & Catatan Umum.'],
    ['5. Unggah kembali ke Aplikasi', 'Buka menu Pengolahan Nilai atau Dashboard Guru -> klik "Impor Excel" -> pilih file ini -> Pratinjau -> klik "Terapkan ke Rapot".'],
    [''],
    ['STANDAR RENTANG NILAI AL-AZHAR', 'Rentang Angka', 'Predikat', 'Keterangan'],
    ...RENTANG_NILAI_STANDARDS.map((r) => [r.letter, r.range, r.pred, r.desc]),
    [''],
    ['DAFTAR LENGKAP 114 SURAT AL-QUR\'AN (REFERENSI COPY-PASTE CAPAIAN SURAT & AYAT)'],
    ['No Surat', 'Nama Surat', 'Teks Arab', 'Jumlah Ayat', 'Juz', 'Contoh Format Capaian Surat & Ayat'],
    ...QURAN_SURAHS.map((s) => [
      s.number,
      s.name,
      s.arabic,
      s.totalAyat,
      `Juz ${s.juz}`,
      `QS. ${s.name}: 1 - ${s.totalAyat}`,
    ]),
  ];

  const ws4 = XLSX.utils.aoa_to_sheet(guideRows);
  ws4['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }];
  ws4['!cols'] = [
    { wch: 34 },
    { wch: 28 },
    { wch: 18 },
    { wch: 16 },
    { wch: 12 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(wb, ws4, 'Panduan & 114 Surat');

  const suffix = isBlank ? 'Format_Kosong' : 'Terisi_Data';
  const fileName = `Format_Input_Nilai_Rapot_Kelas_${selectedClass || 'Semua'}_${suffix}_SMPIA9.xlsx`;
  XLSX.writeFile(wb, fileName);
}

/**
 * Alias kompatibilitas untuk memanggil generator template terintegrasi rapot
 */
export function downloadGradeExcelTemplate(
  students: Student[],
  selectedClass: string,
  reports?: Record<string, StudentReportData>,
  settings?: SchoolSettings,
  teacherName?: string,
  mode: ExcelTemplateMode = 'prefilled'
): void {
  downloadRapotIntegratedExcelTemplate({
    students,
    selectedClass,
    reports,
    settings,
    teacherName,
    mode,
  });
}

/**
 * Ekspor Lembar Pengolahan Nilai ke File Microsoft Excel (.xlsx) Resmi SMPIA 9
 */
export function exportPengolahanNilaiToExcel(params: {
  students: Student[];
  reports: Record<string, StudentReportData>;
  iqraMatrixData: Record<string, Record<string, string>>;
  iqraStatusData: Record<string, Record<number, string>>;
  alQuranMatrixData: Record<string, { tajwid: string; makhraj: string; kelancaran: string; capaianSuratAyat: string }>;
  tahfizMatrixData: Record<string, Record<number, string>>;
  selectedClass: string;
  settings: SchoolSettings;
  attendanceData?: Record<string, 'H' | 'S' | 'I' | 'A'>;
  attendanceNotes?: Record<string, string>;
}): void {
  const {
    students,
    reports,
    iqraMatrixData,
    iqraStatusData,
    alQuranMatrixData,
    tahfizMatrixData,
    selectedClass,
    settings,
    attendanceData = {},
    attendanceNotes = {},
  } = params;

  const workbook = XLSX.utils.book_new();

  // ==========================================
  // SHEET 1: NILAI IQRA' & AL-QUR'AN
  // ==========================================
  const sheet1Rows: any[] = [];
  students.forEach((std, idx) => {
    const sIqra = iqraMatrixData[std.id] || {};
    const sStatus = iqraStatusData[std.id] || {};
    const sAlq = alQuranMatrixData[std.id] || {
      tajwid: '94',
      makhraj: '93',
      kelancaran: '95',
      capaianSuratAyat: getAlQuranCapaianSuratAyat(std, reports[std.id]?.tahsin, reports[std.id]?.tahfizRecords),
    };

    const row: Record<string, any> = {
      'No': idx + 1,
      'NIS': std.nis,
      'NISN': std.nisn,
      'Nama Santri': std.name,
      'L/P': std.gender,
      'Kelas': std.className,
      'Kelompok': std.kelompok || '6',
    };

    let totalScore = 0;
    let totalCount = 0;

    IQRA_SECTIONS.forEach((sec) => {
      let secSum = 0;
      let secCount = 0;
      sec.aspects.forEach((asp) => {
        const val = sIqra[asp.id] || '-';
        row[`${sec.label}: ${asp.name}`] = val;
        const num = parseFloat(val);
        if (!isNaN(num) && num > 0) {
          secSum += num;
          secCount += 1;
          totalScore += num;
          totalCount += 1;
        }
      });
      row[`${sec.label} - Jumlah`] = secSum > 0 ? secSum : '-';
      const secAvg = secCount > 0 ? (secSum / secCount).toFixed(1) : '-';
      row[`${sec.label} - Rerata`] = secAvg;
      row[`${sec.label} - Status`] =
        sStatus[sec.jilid] || (secCount > 0 && secSum / secCount >= 80 ? sec.defaultPassStatus : sec.defaultFailStatus);
    });

    const tVal = parseFloat(sAlq.tajwid) || 94;
    const mVal = parseFloat(sAlq.makhraj) || 93;
    const kVal = parseFloat(sAlq.kelancaran) || 95;
    const alqAvg = Math.round((tVal + mVal + kVal) / 3);
    const alqPred = getPredicate(alqAvg);

    row["Al-Qur'an - Tajwid"] = sAlq.tajwid;
    row["Al-Qur'an - Makhorijul Huruf"] = sAlq.makhraj;
    row["Al-Qur'an - Kelancaran"] = sAlq.kelancaran;
    row["Al-Qur'an - Rerata"] = alqAvg;
    row["Al-Qur'an - Predikat"] = alqPred;
    row["Al-Qur'an - Capaian Surat & Ayat"] = sAlq.capaianSuratAyat;
    row['Rata-Rata Total'] = totalCount > 0 ? (totalScore / totalCount).toFixed(2) : alqAvg;

    sheet1Rows.push(row);
  });

  const ws1 = XLSX.utils.json_to_sheet(sheet1Rows);
  const dynamicColCount = Math.max(40, Object.keys(sheet1Rows[0] || {}).length - 9);
  ws1['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
    { wch: 6 },
    { wch: 8 },
    { wch: 10 },
    ...Array(dynamicColCount).fill({ wch: 16 }),
    { wch: 28 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(workbook, ws1, 'Nilai Iqro & Al-Quran');

  // ==========================================
  // SHEET 2: REKAP TAHFIZ (HAFALAN AL-QUR'AN)
  // ==========================================
  const sheet2Rows: any[] = [];
  students.forEach((std, idx) => {
    const sTahfiz = tahfizMatrixData[std.id] || {};
    const rep = reports[std.id];
    const row: Record<string, any> = {
      'No': idx + 1,
      'NIS': std.nis,
      'NISN': std.nisn,
      'Nama Santri': std.name,
      'Kelas': std.className,
      'Target Juz': std.targetJuz,
      'Total Surat Lulus': rep?.summaryHafalan?.totalSurahLulus || 0,
      'Total Ayat Hafal': rep?.summaryHafalan?.totalAyatHafal || 0,
    };

    TAHFIZ_SPREADSHEET_SURAHS.forEach((surah) => {
      row[`${surah.surahNumber}. ${surah.name} (Juz ${surah.juz})`] = sTahfiz[surah.surahNumber] || '-';
    });

    sheet2Rows.push(row);
  });

  const ws2 = XLSX.utils.json_to_sheet(sheet2Rows);
  ws2['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
    { wch: 8 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    ...Array(70).fill({ wch: 15 }),
  ];
  XLSX.utils.book_append_sheet(workbook, ws2, 'Rekap Tahfiz Al-Quran');

  // ==========================================
  // SHEET 3: PRESENSI, UJIAN AKHIR & ADAB
  // ==========================================
  const sheet3Rows: any[] = [];
  students.forEach((std, idx) => {
    const rep = reports[std.id];
    const pres = attendanceData[std.id] || 'H';
    const note = attendanceNotes[std.id] || rep?.adab?.generalNotes || '';
    const tahfizExam = rep?.examResults?.[0];
    const tahsinExam = rep?.examResults?.[1];

    sheet3Rows.push({
      'No': idx + 1,
      'NIS': std.nis,
      'NISN': std.nisn,
      'Nama Santri': std.name,
      'Kelas': std.className,
      'Kehadiran': pres === 'H' ? 'Hadir' : pres === 'S' ? 'Sakit' : pres === 'I' ? 'Izin' : 'Alpa',
      'Taraf Tahsin': rep?.tahsin?.levelBook || `Iqro' Jilid ${rep?.tahsin?.jilid || 6}`,
      'Nilai Ujian Tahfiz': tahfizExam?.score ?? '',
      'Catatan Evaluasi Ujian Tahfiz': tahfizExam?.notes ?? '',
      'Nilai Ujian Tahsin': rep?.tahsin?.alQuranExam?.averageScore ?? tahsinExam?.score ?? rep?.tahsin?.averageScore ?? 85,
      'Predikat Tahsin': rep?.tahsin?.overallPredicate || 'Mumtaz',
      "Capaian Al-Qur'an": rep?.tahsin?.alQuranExam?.surahUjian || getAlQuranCapaianSuratAyat(std, rep?.tahsin, rep?.tahfizRecords),
      'Adab - Kedisiplinan': rep?.adab?.kedisiplinan || 'A',
      'Adab - Adab Mushaf': rep?.adab?.adabMushaf || 'A',
      'Adab - Kerajinan Murojaah': rep?.adab?.kerajinanMurojaah || 'A',
      'Adab - Semangat Halaqah': rep?.adab?.semangatHalaqah || 'A',
      'Catatan Perkembangan': note,
    });
  });

  const ws3 = XLSX.utils.json_to_sheet(sheet3Rows);
  ws3['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
    { wch: 8 },
    { wch: 12 },
    { wch: 22 },
    { wch: 16 },
    { wch: 30 },
    { wch: 16 },
    { wch: 15 },
    { wch: 26 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 35 },
  ];
  XLSX.utils.book_append_sheet(workbook, ws3, 'Presensi & Catatan');

  const fileName = `Pengolahan_Nilai_Kelas_${selectedClass || 'Semua'}_SMPIA9_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

// =========================================================================
// HELPERS FOR SMART MULTI-SHEET PARSING
// =========================================================================

function normalizeText(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Temukan baris header dalam sheet (mendukung baris 0 maupun template bertajuk baris 3/4)
function findHeaderRowIndex(worksheet: XLSX.WorkSheet): number {
  const rows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  const maxScan = Math.min(15, rows.length);
  for (let r = 0; r < maxScan; r++) {
    const rowCells = (rows[r] || []).map((c) => String(c || '').trim().toLowerCase());
    const hasNis = rowCells.some((c) => c === 'nis' || c === 'nisn' || c === 'no induk' || c === 'nomor induk');
    const hasNama = rowCells.some(
      (c) =>
        c === 'nama peserta didik' ||
        c === 'nama santri' ||
        c === 'nama lengkap' ||
        c === 'nama'
    );
    if (hasNis || (hasNama && rowCells.filter(Boolean).length >= 4)) {
      return r;
    }
  }
  return 0;
}

// Cocokkan kolom dengan nomor surat (1-114) secara presisi agar tidak salah tabrakan
function matchSurahNumberFromHeader(col: string): number | null {
  const trimmed = col.trim();
  const lower = trimmed.toLowerCase();

  // Abaikan kolom rekap/metadata
  if (
    lower.includes('capaian') ||
    lower.includes('target') ||
    lower.includes('jumlah surat') ||
    lower.includes('total surat') ||
    lower.includes('rata') ||
    lower.includes('predikat') ||
    lower.includes('ujian') ||
    lower.includes('iqro')
  ) {
    return null;
  }

  // 1. Cek pola angka di depan: "114. An-Nas", "78. An-Naba' (Juz 30)", "Surat 114"
  const numPrefix = trimmed.match(/^(\d{1,3})\s*[.\-:)]/);
  if (numPrefix) {
    const n = parseInt(numPrefix[1], 10);
    if (n >= 1 && n <= 114) return n;
  }
  const suratNumMatch = lower.match(/(?:surat|qs)[\s._-]*(\d{1,3})\b/);
  if (suratNumMatch) {
    const n = parseInt(suratNumMatch[1], 10);
    if (n >= 1 && n <= 114) return n;
  }

  // 2. Cek nama surat yang dibersihkan (prioritaskan yang panjang dahulu agar 'annasr' tak tertukar 'annas')
  const colClean = normalizeText(
    lower.replace(/juz\s*\d+/g, '').replace(/nilai/g, '').replace(/tahfiz/g, '').replace(/hafalan/g, '')
  );
  if (!colClean || colClean.length < 3) return null;

  const candidates = [
    ...QURAN_SURAHS.map((s) => ({ num: s.number, clean: normalizeText(s.name) })),
    ...TAHFIZ_SPREADSHEET_SURAHS.map((s) => ({ num: s.surahNumber, clean: normalizeText(s.name) })),
  ].sort((a, b) => b.clean.length - a.clean.length);

  for (const cand of candidates) {
    if (!cand.clean) continue;
    if (colClean === cand.clean || colClean.includes(cand.clean)) {
      return cand.num;
    }
  }

  return null;
}

// Map canonical ALAZHAR_TAHSIN_CURRICULUM aspect + spreadsheet legacy aspect
const ALL_CANONICAL_IQRO_ASPECTS = ALAZHAR_TAHSIN_CURRICULUM.filter((g) => g.jilid <= 6).flatMap((g) =>
  g.aspects.map((a) => ({
    id: a.id,
    jilid: g.jilid,
    name: a.name,
    cleanName: normalizeText(a.name),
    expectedHeader: `Iqro ${g.jilid} - ${a.name}`,
  }))
);

// Mapping legacy spreadsheet aspect IDs ke canonical Rapot aspect IDs
const LEGACY_TO_CANONICAL_ASPECT_MAP: Record<string, string> = {
  j1_1: 'j1_1',
  j1_2: 'j1_2',
  j1_3: 'j1_3',
  j2_1: 'j2_1',
  j2_2: 'j2_2',
  j2_3: 'j2_3',
  j3_1: 'j3_1',
  j3_2: 'j3_2',
  j3_3: 'j3_3',
  j4_1: 'j4_1',
  j4_2: 'j4_2',
  j4_3: 'j4_3',
  j4_4: 'j4_4',
  j5_1: 'j5_1',
  j5_2: 'j5_2',
  j5_3: 'j5_3',
  j5_4: 'j5_4',
  j5_5: 'j5_5',
  j5_6: 'j5_6',
  j5_7: 'j5_7',
  j5_8: 'j5_8',
  j5_9: 'j6_1', // Idgham Nun, Mim, Lam & Ra pada Rapot ada di awal Jilid 6
  j6_1: 'j6_2', // Idgham Ya & Wawu
  j6_2: 'j6_3', // Iqlab & Ikhfa Haqiqi
  j6_3: 'j6_4', // Tanda Waqaf
  j6_4: 'j6_5', // Waqaf Sukun
  j6_5: 'j6_6', // Waqaf Bertasydid
  j6_6: 'j6_7', // Huruf Muqatha'ah
};

function parseAdabLetter(val: any): 'A' | 'B' | 'C' | undefined {
  const s = String(val || '').trim().toUpperCase();
  if (s === 'A' || s === 'B' || s === 'C') return s;
  if (s.startsWith('SANGAT')) return 'A';
  if (s === 'BAIK') return 'B';
  if (s === 'CUKUP') return 'C';
  return undefined;
}

/**
 * Parsing File Excel (.xlsx, .xls) atau CSV Nilai Multi-Sheet Terintegrasi Rapot
 */
export async function parseGradeExcelFile(
  file: File,
  allStudents: Student[]
): Promise<ParseExcelResult> {
  const data = await file.arrayBuffer();
  const workbook = XLSX.read(data, { type: 'array' });

  // Ambil semua sheet data (abaikan sheet Panduan / Referensi)
  const dataSheetNames = workbook.SheetNames.filter((name) => {
    const l = name.toLowerCase();
    return !l.includes('panduan') && !l.includes('referensi') && !l.includes('petunjuk');
  });

  const sheetsToProcess = dataSheetNames.length > 0 ? dataSheetNames : [workbook.SheetNames[0]];
  const allDetectedColumns = new Set<string>();
  const sheetsRead: string[] = [];

  // Map key -> aggregated ParsedStudentGradeRow (keyed by matched student.id OR fallback raw identity)
  const studentRowMap = new Map<string, ParsedStudentGradeRow>();

  sheetsToProcess.forEach((sheetName) => {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) return;

    const headerRowIndex = findHeaderRowIndex(worksheet);
    const rawJson: any[] = XLSX.utils.sheet_to_json(worksheet, { range: headerRowIndex, defval: '' });
    if (rawJson.length === 0) return;

    sheetsRead.push(sheetName);
    const sheetColumns = Object.keys(rawJson[0] || {}).filter((c) => !c.startsWith('__EMPTY'));
    sheetColumns.forEach((c) => allDetectedColumns.add(c));

    // Precompute surah column mapping for this sheet
    const colToSurahNum = new Map<string, number>();
    sheetColumns.forEach((col) => {
      const sNum = matchSurahNumberFromHeader(col);
      if (sNum !== null) colToSurahNum.set(col, sNum);
    });

    rawJson.forEach((row) => {
      const rawNis = String(
        row['NIS'] || row['nis'] || row['No Induk'] || row['Nomor Induk'] || row['No. Induk'] || ''
      ).trim();

      const rawNisn = String(row['NISN'] || row['nisn'] || '').trim();

      const rawName = String(
        row['Nama Peserta Didik'] ||
          row['Nama Santri'] ||
          row['Nama'] ||
          row['nama'] ||
          row['NAMA'] ||
          row['Nama Lengkap'] ||
          ''
      ).trim();

      if (!rawNis && !rawNisn && !rawName) return;

      // Cocokkan dengan master murid
      let matchedStudent = allStudents.find((s) => {
        if (rawNis && s.nis && (s.nis === rawNis || s.nis.replace(/\D/g, '') === rawNis.replace(/\D/g, '')))
          return true;
        if (rawNisn && s.nisn && (s.nisn === rawNisn || s.nisn.replace(/\D/g, '') === rawNisn.replace(/\D/g, '')))
          return true;
        if (rawName && s.name.toLowerCase().trim() === rawName.toLowerCase().trim()) return true;
        return false;
      });

      if (!matchedStudent && rawName.length > 3) {
        matchedStudent = allStudents.find(
          (s) =>
            s.name.toLowerCase().includes(rawName.toLowerCase()) ||
            rawName.toLowerCase().includes(s.name.toLowerCase())
        );
      }

      const mapKey = matchedStudent
        ? `id:${matchedStudent.id}`
        : `raw:${rawNis || rawNisn || rawName.toLowerCase()}`;

      let target = studentRowMap.get(mapKey);
      if (!target) {
        target = {
          studentId: matchedStudent?.id,
          nis: rawNis || matchedStudent?.nis || '-',
          nisn: rawNisn || matchedStudent?.nisn || '-',
          name: matchedStudent?.name || rawName,
          className: matchedStudent?.className || String(row['Kelas'] || '-'),
          isMatched: !!matchedStudent,
          iqraAspects: {},
          iqraStatus: {},
          iqraJilidKeterangan: {},
          iqraJilidNotes: {},
          alQuran: {},
          tahfizScores: {},
          examResults: {},
          adab: {},
        };
        studentRowMap.set(mapKey, target);
      }

      // 1. Identitas Posisi Jilid Aktif
      const jilidCol = sheetColumns.find((c) => c.toLowerCase().includes('jilid saat ini'));
      if (jilidCol && row[jilidCol] !== '' && row[jilidCol] !== undefined) {
        const jNum = parseInt(String(row[jilidCol]), 10);
        if (jNum >= 1 && jNum <= 6) target.currentJilid = jNum as IqroJilid;
      }

      const halCol = sheetColumns.find((c) => c.toLowerCase().includes('halaman terakhir') || c.toLowerCase() === 'halaman');
      if (halCol && row[halCol] !== '' && row[halCol] !== undefined) {
        const hNum = parseInt(String(row[halCol]), 10);
        if (!isNaN(hNum) && hNum >= 1 && hNum <= 40) target.currentHalaman = hNum;
      }

      const statusAktifCol = sheetColumns.find((c) => c.toLowerCase().includes('status jilid saat ini'));
      if (statusAktifCol && row[statusAktifCol]) {
        const stStr = String(row[statusAktifCol]).trim().toLowerCase();
        if (stStr.includes('lulus') || stStr.includes('naik')) target.currentJilidStatus = 'Lulus (Naik Jilid)';
        else if (stStr.includes('ulang')) target.currentJilidStatus = 'Perlu Pengulangan';
        else if (stStr.includes('tempuh') || stStr.includes('sedang')) target.currentJilidStatus = 'Sedang Ditempuh';
      }

      // 2. Ekstrak Nilai Iqro' 1 s/d 6 (Kanokal Rapot + Legacy Spreadsheet)
      const matchedCanonicalCols = new Set<string>();
      ALL_CANONICAL_IQRO_ASPECTS.forEach((asp) => {
        const keyMatch = sheetColumns.find((col) => {
          const colLower = col.toLowerCase();
          if (colLower === asp.expectedHeader.toLowerCase()) return true;
          const colClean = normalizeText(col);
          return colClean.includes(normalizeText(asp.id)) || colClean.includes(asp.cleanName);
        });

        if (keyMatch) {
          matchedCanonicalCols.add(keyMatch);
          if (row[keyMatch] !== undefined && row[keyMatch] !== '' && row[keyMatch] !== '-') {
            const num = parseFloat(String(row[keyMatch]));
            if (!isNaN(num)) {
              target!.iqraAspects[asp.id] = String(Math.min(100, Math.max(0, Math.round(num))));
            }
          }
        }
      });

      IQRA_SECTIONS.forEach((sec) => {
        sec.aspects.forEach((asp) => {
          const keyMatch = sheetColumns.find((col) => {
            if (matchedCanonicalCols.has(col)) return false;
            const colClean = normalizeText(col);
            const idClean = normalizeText(asp.id);
            const nameClean = normalizeText(asp.shortName);
            const fullNameClean = normalizeText(asp.name);
            return colClean.includes(idClean) || colClean.includes(nameClean) || colClean.includes(fullNameClean);
          });

          if (keyMatch && row[keyMatch] !== undefined && row[keyMatch] !== '' && row[keyMatch] !== '-') {
            const num = parseFloat(String(row[keyMatch]));
            if (!isNaN(num)) {
              const scoreStr = String(Math.min(100, Math.max(0, Math.round(num))));
              const canonicalId = LEGACY_TO_CANONICAL_ASPECT_MAP[asp.id];
              if (canonicalId && !target!.iqraAspects[canonicalId]) {
                target!.iqraAspects[canonicalId] = scoreStr;
              } else if (!target!.iqraAspects[asp.id]) {
                target!.iqraAspects[asp.id] = scoreStr;
              }
            }
          }
        });
      });

      // Keterangan, Status & Catatan Evaluasi per Jilid (1-6)
      [1, 2, 3, 4, 5, 6].forEach((j) => {
        const statusKey = sheetColumns.find((col) => {
          const c = col.toLowerCase();
          return (c.includes(`iqro ${j}`) || c.includes(`iqro' ${j}`)) && c.includes('status');
        });
        if (statusKey && row[statusKey]) {
          target!.iqraStatus[j] = String(row[statusKey]).trim();
        }

        const ketKey = sheetColumns.find((col) => {
          const c = col.toLowerCase();
          return (c.includes(`iqro ${j}`) || c.includes(`iqro' ${j}`)) && c.includes('keterangan');
        });
        if (ketKey && row[ketKey]) {
          target!.iqraJilidKeterangan[j] = String(row[ketKey]).trim();
        }

        const noteKey = sheetColumns.find((col) => {
          const c = col.toLowerCase();
          return (c.includes(`iqro ${j}`) || c.includes(`iqro' ${j}`)) && c.includes('catatan');
        });
        if (noteKey && row[noteKey]) {
          target!.iqraJilidNotes[j] = String(row[noteKey]).trim();
        }
      });

      // 3. Ekstrak Nilai Al-Qur'an (Tajwid, Makhorijul Huruf, Kelancaran, Capaian, Catatan)
      sheetColumns.forEach((col) => {
        const c = col.toLowerCase();
        const val = row[col];
        if (val === undefined || val === '' || val === '-') return;

        if ((c.includes('tajwid')) && !c.includes('iqro')) {
          const num = parseFloat(String(val));
          if (!isNaN(num)) target!.alQuran.tajwid = Math.min(100, Math.max(0, Math.round(num)));
        } else if (c.includes('makhraj') || c.includes('makhorij') || c.includes('makharij')) {
          const num = parseFloat(String(val));
          if (!isNaN(num)) target!.alQuran.makhraj = Math.min(100, Math.max(0, Math.round(num)));
        } else if (c.includes('lancar') || c.includes('kelancaran') || c.includes('fashahah')) {
          const num = parseFloat(String(val));
          if (!isNaN(num)) target!.alQuran.kelancaran = Math.min(100, Math.max(0, Math.round(num)));
        } else if (
          c.includes('capaian') ||
          c.includes('surat_ayat') ||
          c.includes('surat & ayat') ||
          c.includes('surat ujian')
        ) {
          target!.alQuran.capaianSuratAyat = String(val).trim();
        } else if ((c.includes('al-quran') || c.includes("al-qur'an") || c.includes('alquran')) && c.includes('catatan')) {
          target!.alQuran.customNotes = String(val).trim();
        }
      });

      // 4. Ekstrak Nilai Tahfiz Surat (1-114)
      colToSurahNum.forEach((sNum, col) => {
        const val = row[col];
        if (val !== undefined && val !== '' && val !== '-') {
          const num = parseFloat(String(val));
          if (!isNaN(num)) {
            target!.tahfizScores[sNum] = Math.min(100, Math.max(0, Math.round(num)));
          }
        }
      });

      // 5. Ekstrak Bagian B Hasil Ujian Akhir & Adab
      sheetColumns.forEach((col) => {
        const c = col.toLowerCase();
        const val = row[col];
        if (val === undefined || val === '' || val === '-') return;

        if (c.includes('nilai ujian tahfiz')) {
          const num = parseFloat(String(val));
          if (!isNaN(num)) target!.examResults!.tahfizScore = Math.min(100, Math.max(0, Math.round(num)));
        } else if (c.includes('catatan') && c.includes('ujian tahfiz')) {
          target!.examResults!.tahfizNotes = String(val).trim();
        } else if (c.includes('nilai ujian tahsin')) {
          const num = parseFloat(String(val));
          if (!isNaN(num)) target!.examResults!.tahsinScore = Math.min(100, Math.max(0, Math.round(num)));
        } else if (c.includes('catatan') && c.includes('ujian tahsin')) {
          target!.examResults!.tahsinNotes = String(val).trim();
        } else if (c.includes('kedisiplinan')) {
          target!.adab!.kedisiplinan = parseAdabLetter(val);
        } else if (c.includes('adab mushaf')) {
          target!.adab!.adabMushaf = parseAdabLetter(val);
        } else if (c.includes('murojaah')) {
          target!.adab!.kerajinanMurojaah = parseAdabLetter(val);
        } else if (c.includes('semangat')) {
          target!.adab!.semangatHalaqah = parseAdabLetter(val);
        } else if (
          c.includes('catatan umum') ||
          c.includes('catatan_guru') ||
          c.includes('catatan guru') ||
          c.includes('catatan perkembangan')
        ) {
          target!.notes = String(val).trim();
        }
      });
    });
  });

  const parsedRows = Array.from(studentRowMap.values());
  if (parsedRows.length === 0) {
    throw new Error(
      'File Excel tidak memiliki baris data santri yang dapat dibaca. Pastikan kolom NIS/NISN atau Nama Santri tersedia.'
    );
  }

  const matchedCount = parsedRows.filter((r) => r.isMatched).length;

  return {
    totalRows: parsedRows.length,
    matchedCount,
    unmatchedCount: parsedRows.length - matchedCount,
    rows: parsedRows,
    detectedColumns: Array.from(allDetectedColumns),
    sheetName: sheetsRead.join(', ') || workbook.SheetNames[0],
    sheetsRead,
  };
}

/**
 * Menggabungkan satu baris hasil impor Excel (dari seluruh sheet) langsung ke objek StudentReportData (Rapot Resmi)
 */
export function mergeParsedExcelRowIntoReport(params: {
  student: Student;
  currentReport: StudentReportData;
  parsedRow: ParsedStudentGradeRow;
  teacherName?: string;
}): StudentReportData {
  const { student, currentReport, parsedRow, teacherName = 'Ustadz Pembimbing' } = params;
  const todayStr = new Date().toISOString().split('T')[0];

  // 1. Gabungkan seluruh aspek Iqro Jilid 1 s.d. 6 berdasarkan kurikulum kanonik Rapot Al-Azhar
  const mergedAspects: IqroMaterialAspect[] = [];
  const iqroGroups = ALAZHAR_TAHSIN_CURRICULUM.filter((g) => g.jilid <= 6);
  const existingJilidHistory = currentReport.tahsin?.jilidHistory || ({} as Record<IqroJilid, IqroJilidRecord>);
  const updatedJilidHistory: Record<IqroJilid, IqroJilidRecord> = { ...existingJilidHistory };

  const activeJilid: IqroJilid = parsedRow.currentJilid || currentReport.tahsin?.jilid || 6;
  const activeHalaman: number = parsedRow.currentHalaman || currentReport.tahsin?.halaman || 30;
  const activeJilidStatus: IqroStatus =
    parsedRow.currentJilidStatus || currentReport.tahsin?.jilidStatus || 'Lulus (Naik Jilid)';

  iqroGroups.forEach((group) => {
    const j = group.jilid as IqroJilid;
    const prevHist = existingJilidHistory[j];
    const jScores: number[] = [];

    group.aspects.forEach((asp) => {
      const importedStr = parsedRow.iqraAspects[asp.id];
      let scoreNum: number | undefined;
      if (importedStr !== undefined && importedStr !== '' && importedStr !== '-') {
        const parsedNum = parseInt(importedStr, 10);
        if (!isNaN(parsedNum)) scoreNum = Math.min(100, Math.max(0, parsedNum));
      }

      if (scoreNum === undefined) {
        const existingAsp = currentReport.tahsin?.aspects?.find(
          (a) => a.key === asp.id || a.name.toLowerCase().includes(asp.name.toLowerCase().slice(0, 12))
        );
        if (existingAsp && existingAsp.score > 0) {
          scoreNum = existingAsp.score;
        } else if (prevHist?.score && prevHist.score > 0) {
          scoreNum = prevHist.score;
        } else {
          scoreNum = asp.defaultScore;
        }
      }

      jScores.push(scoreNum);
      mergedAspects.push({
        key: asp.id,
        name: asp.name,
        score: scoreNum,
        predicate: getPredicate(scoreNum),
        criteria: scoreNum >= 91 ? 'Sangat Baik' : scoreNum >= 81 ? 'Baik' : 'Cukup',
      });
    });

    const jAvg = Math.round(jScores.reduce((a, b) => a + b, 0) / jScores.length);
    const ketExcel = parsedRow.iqraJilidKeterangan[j];
    const statusExcel = parsedRow.iqraStatus[j];
    const noteExcel = parsedRow.iqraJilidNotes[j];

    let resolvedStatus: IqroStatus = prevHist?.status || (j < activeJilid ? 'Lulus (Naik Jilid)' : activeJilidStatus);
    const combinedKet = `${ketExcel || ''} ${statusExcel || ''}`.toLowerCase();
    if (combinedKet.includes('tetap') || combinedKet.includes('ulang')) {
      resolvedStatus = 'Perlu Pengulangan';
    } else if (combinedKet.includes('naik') || combinedKet.includes('lulus')) {
      resolvedStatus = 'Lulus (Naik Jilid)';
    } else if (combinedKet.includes('sedang') || combinedKet.includes('tempuh')) {
      resolvedStatus = 'Sedang Ditempuh';
    }

    const resolvedKet =
      ketExcel && ketExcel.trim().length > 0
        ? ketExcel.trim()
        : statusExcel && statusExcel.trim().length > 0
        ? statusExcel.trim()
        : prevHist?.keterangan;

    updatedJilidHistory[j] = {
      ...(prevHist || {}),
      jilid: j,
      status: resolvedStatus,
      score: jAvg,
      predicate: getPredicate(jAvg),
      completedHalaman: j === activeJilid ? activeHalaman : prevHist?.completedHalaman || 32,
      date: todayStr,
      keterangan: resolvedKet,
      notes:
        noteExcel && noteExcel.trim().length > 0
          ? noteExcel.trim()
          : prevHist?.notes || getAutomatedTahsinJilidNote(j, jAvg, student.name),
    };
  });

  // Hitung rata-rata aspek aktif (atau keseluruhan)
  const validAspectScores = mergedAspects.map((a) => a.score).filter((s) => s > 0);
  const newTahsinAvg =
    validAspectScores.length > 0
      ? Math.round(validAspectScores.reduce((a, b) => a + b, 0) / validAspectScores.length)
      : currentReport.tahsin?.averageScore || 85;

  // 2. Gabungkan Tahfiz Records (Juz 1-30 / 114 Surat)
  const updatedTahfizRecords = [...(currentReport.tahfizRecords || [])];
  Object.entries(parsedRow.tahfizScores).forEach(([sNumStr, sScore]) => {
    const sNum = parseInt(sNumStr, 10);
    const fullSurah = QURAN_SURAHS.find((s) => s.number === sNum);
    const sheetSurah = TAHFIZ_SPREADSHEET_SURAHS.find((s) => s.surahNumber === sNum);
    const sName = fullSurah?.name || sheetSurah?.name;
    if (!sName) return;

    const existingIdx = updatedTahfizRecords.findIndex((r) => r.surahNumber === sNum);
    const totalAyat = fullSurah?.totalAyat || (existingIdx >= 0 ? updatedTahfizRecords[existingIdx].ayatTo : 10);
    const juzNum = fullSurah?.juz || sheetSurah?.juz || 30;

    const newRecord = {
      id: existingIdx >= 0 ? updatedTahfizRecords[existingIdx].id : `rec-${student.id}-${sNum}`,
      surahNumber: sNum,
      surahName: sName,
      juzNumber: juzNum,
      ayatFrom: 1,
      ayatTo: totalAyat,
      gradeScore: sScore,
      predicate: getPredicate(sScore),
      isMutqin: sScore >= 75,
      date: todayStr,
      examinerTeacherName: teacherName,
    };

    if (existingIdx >= 0) {
      updatedTahfizRecords[existingIdx] = newRecord;
    } else {
      updatedTahfizRecords.push(newRecord);
    }
  });

  const uniqueLulus = Array.from(new Set(updatedTahfizRecords.filter((r) => r.isMutqin).map((r) => r.surahNumber)));
  const totalAyatHafal = updatedTahfizRecords.reduce((acc, r) => acc + (r.ayatTo - r.ayatFrom + 1), 0);
  const targetCount = student.targetSurahCount || 37;
  const completionPct = Math.min(100, Math.round((uniqueLulus.length / targetCount) * 100));

  // Cek Juz yang telah tuntas (30: 37 surat, 29: 11 surat, 28: 9 surat)
  const juzCompleted: number[] = [];
  if (updatedTahfizRecords.filter((r) => r.juzNumber === 30 && r.isMutqin).length >= 37) juzCompleted.push(30);
  if (updatedTahfizRecords.filter((r) => r.juzNumber === 29 && r.isMutqin).length >= 11) juzCompleted.push(29);
  if (updatedTahfizRecords.filter((r) => r.juzNumber === 28 && r.isMutqin).length >= 9) juzCompleted.push(28);

  // 3. Gabungkan Nilai Ujian Al-Qur'an & Capaian Surat & Ayat
  const prevAlq = currentReport.tahsin?.alQuranExam;
  const tScore = parsedRow.alQuran.tajwid ?? prevAlq?.tajwidScore ?? currentReport.tahsin?.ahkamutTajwid ?? 94;
  const mScore = parsedRow.alQuran.makhraj ?? prevAlq?.makhrajScore ?? currentReport.tahsin?.makharijulHuruf ?? 93;
  const kScore = parsedRow.alQuran.kelancaran ?? prevAlq?.kelancaranScore ?? currentReport.tahsin?.fashahahTartil ?? 95;
  const alqAvg = Math.round((tScore + mScore + kScore) / 3);
  const alqPred = getPredicate(alqAvg);
  const capaianText =
    parsedRow.alQuran.capaianSuratAyat ||
    prevAlq?.surahUjian ||
    getAlQuranCapaianSuratAyat(student, currentReport.tahsin, updatedTahfizRecords);
  const alqCustomNotes = parsedRow.alQuran.customNotes ?? prevAlq?.customNotes;

  const autoEval = generateAlQuranExamAutoEvaluation({
    tajwidScore: tScore,
    makhrajScore: mScore,
    kelancaranScore: kScore,
    studentName: student.name,
    customNotes: alqCustomNotes,
    surahUjian: capaianText,
  });

  const updatedAlqExam: AlQuranExamRecord = {
    ...(prevAlq || {}),
    tajwidScore: tScore,
    makhrajScore: mScore,
    kelancaranScore: kScore,
    averageScore: alqAvg,
    letterGrade: getLetterScore(alqAvg),
    predicate: alqPred,
    status: alqAvg >= 71 ? 'Lulus' : 'Perlu Pembinaan',
    surahUjian: capaianText,
    customNotes: alqCustomNotes,
    autoEvaluation: autoEval,
    date: todayStr,
    examinerName: teacherName || prevAlq?.examinerName || 'Andi Krisdianto, S.Pd.I',
  };

  // 4. Gabungkan Bagian B Rapot: Hasil Ujian Akhir (Tahfiz & Tahsin)
  const validTahfizScores = updatedTahfizRecords.map((r) => r.gradeScore).filter((s) => s > 0);
  const derivedTahfizAvg =
    validTahfizScores.length > 0
      ? Math.round(validTahfizScores.reduce((a, b) => a + b, 0) / validTahfizScores.length)
      : currentReport.examResults?.[0]?.score ?? 92;

  const finalTahfizExamScore = parsedRow.examResults?.tahfizScore ?? derivedTahfizAvg;
  const finalTahsinExamScore = parsedRow.examResults?.tahsinScore ?? alqAvg;

  const finalTahfizExamNotes =
    parsedRow.examResults?.tahfizNotes ||
    currentReport.examResults?.[0]?.notes ||
    (finalTahfizExamScore >= 91
      ? `Hafalan Ananda ${student.name} sangat mutqin, makharijul huruf tepat, waqaf-ibtida' tertib, dan tartil.`
      : finalTahfizExamScore >= 81
      ? `Hafalan baik dan lancar, perlu meningkatkan ketelitian pada sambung ayat dan tanda waqaf.`
      : `Hafalan cukup, disarankan memperbanyak frekuensi muroja'ah mandiri dan simakan di rumah.`);

  const finalTahsinExamNotes = parsedRow.examResults?.tahsinNotes || autoEval;

  const updatedExamResults: ExamResult[] = [
    {
      id: 'exam-1',
      name: "Tahfiz Al-Qur'an (Kelancaran & Ketepatan Hafalan)",
      category: 'Tahfiz',
      score: finalTahfizExamScore,
      letterGrade: getLetterScore(finalTahfizExamScore),
      predicate:
        finalTahfizExamScore >= 91
          ? 'Mumtaz'
          : finalTahfizExamScore >= 81
          ? 'Jayyid Jiddan'
          : finalTahfizExamScore >= 71
          ? 'Jayyid'
          : finalTahfizExamScore >= 61
          ? 'Maqbul'
          : 'Rasib',
      notes: finalTahfizExamNotes,
      date: todayStr,
      examinerName: teacherName,
    },
    {
      id: 'exam-2',
      name: "Tahsin Al-Qur'an (Tajwid, Makhorijul Huruf & Kelancaran)",
      category: 'Tahsin',
      score: finalTahsinExamScore,
      letterGrade: getLetterScore(finalTahsinExamScore),
      predicate:
        finalTahsinExamScore >= 91
          ? 'Mumtaz'
          : finalTahsinExamScore >= 81
          ? 'Jayyid Jiddan'
          : finalTahsinExamScore >= 71
          ? 'Jayyid'
          : finalTahsinExamScore >= 61
          ? 'Maqbul'
          : 'Rasib',
      notes: finalTahsinExamNotes,
      date: todayStr,
      examinerName: teacherName,
    },
  ];

  // 5. Gabungkan Adab & Catatan Umum
  const updatedAdab = {
    kedisiplinan: parsedRow.adab?.kedisiplinan || currentReport.adab?.kedisiplinan || 'A',
    adabMushaf: parsedRow.adab?.adabMushaf || currentReport.adab?.adabMushaf || 'A',
    kerajinanMurojaah: parsedRow.adab?.kerajinanMurojaah || currentReport.adab?.kerajinanMurojaah || 'A',
    semangatHalaqah: parsedRow.adab?.semangatHalaqah || currentReport.adab?.semangatHalaqah || 'A',
    generalNotes: parsedRow.notes || currentReport.adab?.generalNotes || '',
  };

  return {
    ...currentReport,
    tahsin: {
      ...currentReport.tahsin,
      jilid: activeJilid,
      halaman: activeHalaman,
      jilidStatus: activeJilidStatus,
      levelBook: `Iqro' Jilid ${activeJilid} (Hal. ${activeHalaman}) - AMM Yogyakarta`,
      aspects: mergedAspects,
      averageScore: newTahsinAvg,
      overallPredicate: getPredicate(newTahsinAvg),
      lastUpdated: todayStr,
      jilidHistory: updatedJilidHistory,
      alQuranExam: updatedAlqExam,
      makharijulHuruf: mScore,
      ahkamutTajwid: tScore,
      fashahahTartil: kScore,
    },
    tahfizRecords: updatedTahfizRecords,
    examResults: updatedExamResults,
    adab: updatedAdab,
    summaryHafalan: {
      ...currentReport.summaryHafalan,
      totalSurahLulus: uniqueLulus.length,
      totalAyatHafal: totalAyatHafal,
      juzCompleted: juzCompleted.length > 0 ? juzCompleted : currentReport.summaryHafalan?.juzCompleted || [],
      completionPercentage: completionPct,
    },
  };
}

