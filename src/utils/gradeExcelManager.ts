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
  findTahsinAspect,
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
  const found = findTahsinAspect(report.tahsin.aspects, aspectId, aspectName);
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

function setCellValue(
  ws: XLSX.WorkSheet,
  rowIdx: number,
  colIdx: number,
  value: string | number
) {
  const addr = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
  if (typeof value === 'number') {
    ws[addr] = { t: 'n', v: value };
  } else {
    ws[addr] = { t: 's', v: value };
  }
}

function buildPredicateFormula(avgRef: string): string {
  return `IF(${avgRef}="","",IF(${avgRef}>=91,"Mumtaz",IF(${avgRef}>=81,"Jayyid Jiddan",IF(${avgRef}>=71,"Jayyid",IF(${avgRef}>=61,"Maqbul","Rasib")))))`;
}

function buildHurufFormula(avgRef: string): string {
  return `IF(${avgRef}="","",IF(${avgRef}>=91,"A",IF(${avgRef}>=81,"B",IF(${avgRef}>=71,"C",IF(${avgRef}>=61,"D","E")))))`;
}

/**
 * Unduh Program Excel Penilaian Tahsin & Tahfiz Terintegrasi Rapot (.xlsx)
 * Berisi 5 Sheet Saling Terhubung Rumus Otomatis:
 * 0. `0_Program_Rekap_Rapot` (Dashboard Kelas & Rekap Nilai Rapot Otomatis via rumus lintas-sheet)
 * 1. `1_Tahsin_Iqro_AlQuran` (Iqro 1-6 dg rumus Jumlah/Rerata/Keterangan Jilid + Al-Qur'an 3 Pilar)
 * 2. `2_Tahfiz_Hafalan_Surat` (69 Surat Juz 30-26 dg rumus Total Setoran, Mutqin >=75, % Target, Rata-rata)
 * 3. `3_Ujian_Akhir_Adab_Rapot` (Bagian B Ujian Akhir + Kehadiran + Adab & Catatan)
 * 4. `4_Panduan_&_114_Surat` (Petunjuk Guru + Rentang Nilai + Daftar Lengkap 114 Surat)
 */
export function downloadRapotIntegratedExcelTemplate(params: {
  students: Student[];
  selectedClass: string;
  reports?: Record<string, StudentReportData>;
  settings?: SchoolSettings;
  teacherName?: string;
  mode?: ExcelTemplateMode;
  attendanceData?: Record<string, 'H' | 'S' | 'I' | 'A'>;
  attendanceNotes?: Record<string, string>;
  customFileName?: string;
}): void {
  const {
    students,
    selectedClass,
    reports = {},
    settings,
    teacherName,
    mode = 'prefilled',
    attendanceData = {},
    attendanceNotes = {},
    customFileName,
  } = params;

  const isBlank = mode === 'blank';
  const wb = XLSX.utils.book_new();
  const classLabel = selectedClass === 'all' ? 'Semua Kelas' : `Kelas ${selectedClass}`;
  const schoolName = settings?.schoolName || 'SMP ISLAM AL AZHAR 9 BEKASI';
  const academicYear = settings?.academicYear || '2025/2026';
  const semester = settings?.semester || 'I (Satu)';
  const guruName = teacherName || settings?.coordinatorName || 'Guru Pengampu';
  const iqroGroups = ALAZHAR_TAHSIN_CURRICULUM.filter((g) => g.jilid <= 6);
  const studentCount = students.length;

  // =========================================================================
  // SHEET 1 STRUCTURE PRE-CALC: 1_Tahsin_Iqro_AlQuran
  // =========================================================================
  const s1GroupRow: string[] = [
    'IDENTITAS SANTRI (JANGAN UBAH NIS / NISN)', '', '', '', '', '',
    'POSISI IQRO SAAT INI', '', '',
  ];
  const s1Headers: string[] = [
    'No',
    'NIS',
    'NISN',
    'Nama Peserta Didik',
    'Kelas',
    'Kelompok',
    'Jilid Saat Ini (1-6)',
    'Halaman Terakhir',
    'Status Jilid Saat Ini',
  ];

  const jilidHeaderMeta: Array<{
    jilid: number;
    passKeterangan: string;
    aspectColIndices: number[];
    jumlahColIdx: number;
    rerataColIdx: number;
    ketColIdx: number;
    noteColIdx: number;
  }> = [];

  iqroGroups.forEach((group) => {
    const aspectColIndices: number[] = [];
    group.aspects.forEach((asp) => {
      s1GroupRow.push(`TAHSIN IQRO' JILID ${group.jilid} (Nilai 0-100)`);
      s1Headers.push(`Iqro ${group.jilid} - ${asp.name}`);
      aspectColIndices.push(s1Headers.length - 1);
    });

    s1GroupRow.push(`TAHSIN IQRO' JILID ${group.jilid} (Nilai 0-100)`);
    s1Headers.push(`Iqro ${group.jilid} - Jumlah (Otomatis)`);
    const jumlahColIdx = s1Headers.length - 1;

    s1GroupRow.push(`TAHSIN IQRO' JILID ${group.jilid} (Nilai 0-100)`);
    s1Headers.push(`Iqro ${group.jilid} - Rerata (Otomatis)`);
    const rerataColIdx = s1Headers.length - 1;

    s1GroupRow.push(`TAHSIN IQRO' JILID ${group.jilid} (Nilai 0-100)`);
    s1Headers.push(`Iqro ${group.jilid} - Keterangan`);
    const ketColIdx = s1Headers.length - 1;

    s1GroupRow.push(`TAHSIN IQRO' JILID ${group.jilid} (Nilai 0-100)`);
    s1Headers.push(`Iqro ${group.jilid} - Catatan Evaluasi (Opsional)`);
    const noteColIdx = s1Headers.length - 1;

    jilidHeaderMeta.push({
      jilid: group.jilid,
      passKeterangan: group.keterangan,
      aspectColIndices,
      jumlahColIdx,
      rerataColIdx,
      ketColIdx,
      noteColIdx,
    });
  });

  // Overall Iqro' 1-6 summary columns
  const iqroOverallAvgColIdx = s1Headers.length;
  s1GroupRow.push("REKAP KESELURUHAN IQRO' 1-6");
  s1Headers.push('Tahsin Iqro - Rerata 1-6 (Otomatis)');

  const iqroOverallHurufColIdx = s1Headers.length;
  s1GroupRow.push("REKAP KESELURUHAN IQRO' 1-6");
  s1Headers.push('Tahsin Iqro - Huruf (Otomatis)');

  const iqroOverallPredColIdx = s1Headers.length;
  s1GroupRow.push("REKAP KESELURUHAN IQRO' 1-6");
  s1Headers.push('Tahsin Iqro - Predikat (Otomatis)');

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
    [`PROGRAM EXCEL PENILAIAN TAHSIN IQRO' 1-6 & AL-QUR'AN - ${schoolName}`],
    [
      `${classLabel} | Tahun Pelajaran: ${academicYear} | Semester: ${semester} | Guru: ${guruName} | Petunjuk: Isi angka 0-100 pada kolom aspek; Jumlah, Rerata, Huruf, Predikat & Kenaikan Jilid terhitung otomatis.`,
    ],
    s1GroupRow,
    s1Headers,
  ];

  // Build Sheet 1 data rows
  const s1DataRows: any[][] = students.map((std, idx) => {
    const rep = reports[std.id];
    const row: any[] = [
      idx + 1,
      std.nis,
      std.nisn,
      std.name,
      std.className,
      std.kelompok || '6',
      rep?.tahsin?.jilid || 6,
      isBlank ? '' : (rep?.tahsin?.halaman || 30),
      isBlank ? 'Lulus (Naik Jilid)' : (rep?.tahsin?.jilidStatus || 'Lulus (Naik Jilid)'),
    ];

    const jilidAvgs: number[] = [];

    iqroGroups.forEach((group) => {
      const jHist = rep?.tahsin?.jilidHistory?.[group.jilid as IqroJilid];
      const aspVals: number[] = [];
      group.aspects.forEach((asp) => {
        if (isBlank) {
          row.push('');
        } else {
          const val = getAspectValueFromReport(rep, group.jilid, asp.id, asp.name);
          const numVal = val !== '' ? val : asp.defaultScore;
          row.push(numVal);
          aspVals.push(numVal);
        }
      });

      const jSum = aspVals.length > 0 ? aspVals.reduce((a, b) => a + b, 0) : '';
      const jAvg = aspVals.length > 0 ? Number((Number(jSum) / aspVals.length).toFixed(1)) : '';
      if (typeof jAvg === 'number') jilidAvgs.push(jAvg);

      row.push(isBlank ? '' : jSum);
      row.push(isBlank ? '' : jAvg);

      const ketVal =
        jHist?.keterangan ||
        (jHist?.status === 'Perlu Pengulangan' ? `TETAP DI JILID ${group.jilid}` : group.keterangan);
      row.push(isBlank ? '' : ketVal);
      row.push(isBlank ? '' : (jHist?.notes || ''));
    });

    const overallIqroAvg =
      !isBlank && jilidAvgs.length > 0
        ? Number((jilidAvgs.reduce((a, b) => a + b, 0) / jilidAvgs.length).toFixed(1))
        : '';
    row.push(overallIqroAvg);
    row.push(typeof overallIqroAvg === 'number' ? getLetterScore(overallIqroAvg) : '');
    row.push(typeof overallIqroAvg === 'number' ? getPredicate(overallIqroAvg) : '');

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

  // Sheet 1 footer summary rows (RATA-RATA KELAS, NILAI TERTINGGI, NILAI TERENDAH)
  const s1EmptyFooterRow = (label: string) => {
    const r = Array(s1Headers.length).fill('');
    r[3] = label;
    return r;
  };
  const s1FooterRows =
    studentCount > 0
      ? [
          s1EmptyFooterRow('RATA-RATA KELAS'),
          s1EmptyFooterRow('NILAI TERTINGGI'),
          s1EmptyFooterRow('NILAI TERENDAH'),
        ]
      : [];

  const ws1 = XLSX.utils.aoa_to_sheet([...s1TitleRows, ...s1DataRows, ...s1FooterRows]);

  const s1DataStartRow = 4; // 0-indexed row 4 = Excel row 5
  const s1FirstExcelRow = 5;
  const s1LastExcelRow = s1FirstExcelRow + Math.max(0, studentCount - 1);

  const colT = XLSX.utils.encode_col(alqTajwidColIdx);
  const colK = XLSX.utils.encode_col(alqKelancaranColIdx);
  const colAvg = XLSX.utils.encode_col(alqAvgColIdx);
  const colIqroOverallAvg = XLSX.utils.encode_col(iqroOverallAvgColIdx);

  students.forEach((std, idx) => {
    const r = s1DataStartRow + idx;
    const excelRow = r + 1;
    const rep = reports[std.id];
    const rerataCellRefs: string[] = [];

    // Formulas for every Iqro jilid 1..6
    jilidHeaderMeta.forEach((jm) => {
      const firstAspCol = XLSX.utils.encode_col(jm.aspectColIndices[0]);
      const lastAspCol = XLSX.utils.encode_col(jm.aspectColIndices[jm.aspectColIndices.length - 1]);
      const jumlahColLetter = XLSX.utils.encode_col(jm.jumlahColIdx);
      const rerataColLetter = XLSX.utils.encode_col(jm.rerataColIdx);
      rerataCellRefs.push(`${rerataColLetter}${excelRow}`);

      setFormulaCell(
        ws1,
        r,
        jm.jumlahColIdx,
        `IF(COUNT(${firstAspCol}${excelRow}:${lastAspCol}${excelRow})=0,"",SUM(${firstAspCol}${excelRow}:${lastAspCol}${excelRow}))`,
        s1DataRows[idx][jm.jumlahColIdx]
      );
      setFormulaCell(
        ws1,
        r,
        jm.rerataColIdx,
        `IF(COUNT(${firstAspCol}${excelRow}:${lastAspCol}${excelRow})=0,"",ROUND(AVERAGE(${firstAspCol}${excelRow}:${lastAspCol}${excelRow}),1))`,
        s1DataRows[idx][jm.rerataColIdx]
      );

      // Keterangan Jilid formula when blank OR when teacher hasn't customized override
      const hasCustomKet = !isBlank && Boolean(rep?.tahsin?.jilidHistory?.[jm.jilid as IqroJilid]?.keterangan);
      if (!hasCustomKet) {
        const safePassKet = jm.passKeterangan.replace(/"/g, '""');
        setFormulaCell(
          ws1,
          r,
          jm.ketColIdx,
          `IF(${rerataColLetter}${excelRow}="","",IF(${rerataColLetter}${excelRow}>=80,"${safePassKet}","TETAP DI JILID ${jm.jilid}"))`,
          s1DataRows[idx][jm.ketColIdx]
        );
      }
      void jumlahColLetter;
    });

    // Overall Iqro' 1-6 Rerata, Huruf, Predikat
    const nonContigRefs = rerataCellRefs.join(',');
    setFormulaCell(
      ws1,
      r,
      iqroOverallAvgColIdx,
      `IF(COUNT(${nonContigRefs})=0,"",ROUND(AVERAGE(${nonContigRefs}),1))`,
      s1DataRows[idx][iqroOverallAvgColIdx]
    );
    setFormulaCell(
      ws1,
      r,
      iqroOverallHurufColIdx,
      buildHurufFormula(`${colIqroOverallAvg}${excelRow}`),
      s1DataRows[idx][iqroOverallHurufColIdx]
    );
    setFormulaCell(
      ws1,
      r,
      iqroOverallPredColIdx,
      buildPredicateFormula(`${colIqroOverallAvg}${excelRow}`),
      s1DataRows[idx][iqroOverallPredColIdx]
    );

    // Al-Qur'an Rerata, Huruf & Predikat
    setFormulaCell(
      ws1,
      r,
      alqAvgColIdx,
      `IF(COUNT(${colT}${excelRow}:${colK}${excelRow})=0,"",ROUND(AVERAGE(${colT}${excelRow}:${colK}${excelRow}),0))`,
      s1DataRows[idx][alqAvgColIdx]
    );
    setFormulaCell(
      ws1,
      r,
      alqHurufColIdx,
      buildHurufFormula(`${colAvg}${excelRow}`),
      s1DataRows[idx][alqHurufColIdx]
    );
    setFormulaCell(
      ws1,
      r,
      alqPredColIdx,
      buildPredicateFormula(`${colAvg}${excelRow}`),
      s1DataRows[idx][alqPredColIdx]
    );
  });

  // Footer class stats formulas on Sheet 1
  if (studentCount > 0) {
    const s1StatCols: number[] = [];
    jilidHeaderMeta.forEach((jm) => {
      s1StatCols.push(...jm.aspectColIndices, jm.jumlahColIdx, jm.rerataColIdx);
    });
    s1StatCols.push(
      iqroOverallAvgColIdx,
      alqTajwidColIdx,
      alqMakhrajColIdx,
      alqKelancaranColIdx,
      alqAvgColIdx
    );

    const footerStartRow = s1DataStartRow + studentCount;
    s1StatCols.forEach((colIdx) => {
      const colL = XLSX.utils.encode_col(colIdx);
      const range = `${colL}${s1FirstExcelRow}:${colL}${s1LastExcelRow}`;
      setFormulaCell(ws1, footerStartRow, colIdx, `IF(COUNT(${range})=0,"",ROUND(AVERAGE(${range}),1))`, '');
      setFormulaCell(ws1, footerStartRow + 1, colIdx, `IF(COUNT(${range})=0,"",MAX(${range}))`, '');
      setFormulaCell(ws1, footerStartRow + 2, colIdx, `IF(COUNT(${range})=0,"",MIN(${range}))`, '');
    });

    ws1['!autofilter'] = {
      ref: `A4:${XLSX.utils.encode_col(s1Headers.length - 1)}${s1LastExcelRow}`,
    };
  }

  const s1Merges: XLSX.Range[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: Math.min(18, s1Headers.length - 1) } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: Math.min(18, s1Headers.length - 1) } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 5 } },
    { s: { r: 2, c: 6 }, e: { r: 2, c: 8 } },
  ];
  let cursorCol = 9;
  jilidHeaderMeta.forEach((jm) => {
    const span = jm.aspectColIndices.length + 4;
    s1Merges.push({ s: { r: 2, c: cursorCol }, e: { r: 2, c: cursorCol + span - 1 } });
    cursorCol += span;
  });
  // Overall Iqro 1-6 group merge (3 cols)
  s1Merges.push({ s: { r: 2, c: cursorCol }, e: { r: 2, c: cursorCol + 2 } });
  cursorCol += 3;
  // Al-Qur'an group merge
  s1Merges.push({ s: { r: 2, c: cursorCol }, e: { r: 2, c: s1Headers.length - 1 } });
  ws1['!merges'] = s1Merges;

  ws1['!cols'] = s1Headers.map((h) => {
    if (h === 'No') return { wch: 5 };
    if (h === 'NIS' || h === 'NISN') return { wch: 13 };
    if (h === 'Nama Peserta Didik') return { wch: 28 };
    if (h === 'Kelas' || h === 'Kelompok') return { wch: 10 };
    if (h.includes('Capaian')) return { wch: 26 };
    if (h.includes('Catatan')) return { wch: 28 };
    if (h.includes('Keterangan')) return { wch: 23 };
    if (h.includes('Status')) return { wch: 20 };
    if (h.includes('Jumlah') || h.includes('Huruf')) return { wch: 14 };
    if (h.includes('Rerata') || h.includes('Predikat')) return { wch: 16 };
    return { wch: 16 };
  });

  // =========================================================================
  // SHEET 2 STRUCTURE: 2_Tahfiz_Hafalan_Surat
  // =========================================================================
  const s2Headers: string[] = [
    'No',
    'NIS',
    'NISN',
    'Nama Peserta Didik',
    'Kelas',
    'Target Juz',
    'Target Surah',
    'Jumlah Surat Disetor (Otomatis)',
    'Surat Lulus Mutqin >=75 (Otomatis)',
    '% Capaian Target (Otomatis)',
    'Rata-Rata Tahfiz (Otomatis)',
    'Predikat Tahfiz (Otomatis)',
    ...RAPOT_TAHFIZ_SURAHS.map((s) => `${s.surahNumber}. ${s.name} (Juz ${s.juz})`),
  ];

  const s2GroupRow: string[] = [
    'IDENTITAS SANTRI & TARGET', '', '', '', '', '', '',
    'REKAP HAFALAN OTOMATIS (TIDAK PERLU ISI MANUAL)', '', '', '', '',
    ...RAPOT_TAHFIZ_SURAHS.map((s) => `JUZ ${s.juz}`),
  ];

  const s2TargetColIdx = 6;
  const s2CountColIdx = 7;
  const s2MutqinColIdx = 8;
  const s2PctColIdx = 9;
  const s2AvgColIdx = 10;
  const s2PredColIdx = 11;
  const s2FirstSurahColIdx = 12;
  const s2LastSurahColIdx = s2Headers.length - 1;

  const s2DataRows: any[][] = students.map((std, idx) => {
    const rep = reports[std.id];
    const targetSurahCount = std.targetSurahCount || 37;
    const surahValues = RAPOT_TAHFIZ_SURAHS.map((s) =>
      isBlank ? '' : getSurahScoreFromReport(rep, s.surahNumber)
    );
    const validScores = surahValues.filter((v): v is number => typeof v === 'number' && v > 0);
    const mutqinCount = validScores.filter((v) => v >= 75).length;
    const pctVal = targetSurahCount > 0 ? Math.min(100, Math.round((mutqinCount / targetSurahCount) * 100)) : 0;
    const avg =
      validScores.length > 0
        ? Number((validScores.reduce((a, b) => a + b, 0) / validScores.length).toFixed(1))
        : '';
    const pred = typeof avg === 'number' ? getPredicate(avg) : '';

    return [
      idx + 1,
      std.nis,
      std.nisn,
      std.name,
      std.className,
      std.targetJuz,
      targetSurahCount,
      isBlank ? 0 : validScores.length,
      isBlank ? 0 : mutqinCount,
      isBlank ? 0 : pctVal,
      avg,
      pred,
      ...surahValues,
    ];
  });

  const s2EmptyFooterRow = (label: string) => {
    const r = Array(s2Headers.length).fill('');
    r[3] = label;
    return r;
  };
  const s2FooterRows =
    studentCount > 0
      ? [
          s2EmptyFooterRow('RATA-RATA KELAS'),
          s2EmptyFooterRow('NILAI TERTINGGI'),
          s2EmptyFooterRow('NILAI TERENDAH'),
        ]
      : [];

  const ws2 = XLSX.utils.aoa_to_sheet([
    [`PROGRAM EXCEL PENILAIAN TAHFIZ AL-QUR'AN PER SURAT (69 SURAT JUZ 30-26) - ${schoolName}`],
    [
      `${classLabel} | Tahun Pelajaran: ${academicYear} | Semester: ${semester} | Isi nilai 0-100 pada kolom surat yang telah disetor (Mutqin >= 75). Anda dapat menambah kolom surat Juz 1-25 di sebelah kanan (misal: "36. Yasin").`,
    ],
    s2GroupRow,
    s2Headers,
    ...s2DataRows,
    ...s2FooterRows,
  ]);

  const s2FirstSurahColLetter = XLSX.utils.encode_col(s2FirstSurahColIdx);
  const s2LastSurahColLetter = XLSX.utils.encode_col(s2LastSurahColIdx);
  const s2TargetColLetter = XLSX.utils.encode_col(s2TargetColIdx);
  const s2MutqinColLetter = XLSX.utils.encode_col(s2MutqinColIdx);
  const s2CountColLetter = XLSX.utils.encode_col(s2CountColIdx);
  const s2PctColLetter = XLSX.utils.encode_col(s2PctColIdx);
  const s2AvgColLetter = XLSX.utils.encode_col(s2AvgColIdx);
  const s2PredColLetter = XLSX.utils.encode_col(s2PredColIdx);

  students.forEach((_, idx) => {
    const r = 4 + idx;
    const excelRow = r + 1;
    const surahRange = `${s2FirstSurahColLetter}${excelRow}:${s2LastSurahColLetter}${excelRow}`;

    setFormulaCell(
      ws2,
      r,
      s2CountColIdx,
      `COUNT(${surahRange})`,
      s2DataRows[idx][s2CountColIdx]
    );
    setFormulaCell(
      ws2,
      r,
      s2MutqinColIdx,
      `COUNTIF(${surahRange},">=75")`,
      s2DataRows[idx][s2MutqinColIdx]
    );
    setFormulaCell(
      ws2,
      r,
      s2PctColIdx,
      `IF(${s2TargetColLetter}${excelRow}=0,0,MIN(100,ROUND(${s2MutqinColLetter}${excelRow}/${s2TargetColLetter}${excelRow}*100,0)))`,
      s2DataRows[idx][s2PctColIdx]
    );
    setFormulaCell(
      ws2,
      r,
      s2AvgColIdx,
      `IF(COUNT(${surahRange})=0,"",ROUND(AVERAGE(${surahRange}),1))`,
      s2DataRows[idx][s2AvgColIdx]
    );
    setFormulaCell(
      ws2,
      r,
      s2PredColIdx,
      buildPredicateFormula(`${s2AvgColLetter}${excelRow}`),
      s2DataRows[idx][s2PredColIdx]
    );
  });

  if (studentCount > 0) {
    const s2FirstExcelRow = 5;
    const s2LastExcelRow = 5 + studentCount - 1;
    const s2FooterStartRow = 4 + studentCount;
    for (let colIdx = s2CountColIdx; colIdx <= s2LastSurahColIdx; colIdx++) {
      if (colIdx === s2PredColIdx) continue;
      const colL = XLSX.utils.encode_col(colIdx);
      const range = `${colL}${s2FirstExcelRow}:${colL}${s2LastExcelRow}`;
      setFormulaCell(ws2, s2FooterStartRow, colIdx, `IF(COUNT(${range})=0,"",ROUND(AVERAGE(${range}),1))`, '');
      setFormulaCell(ws2, s2FooterStartRow + 1, colIdx, `IF(COUNT(${range})=0,"",MAX(${range}))`, '');
      setFormulaCell(ws2, s2FooterStartRow + 2, colIdx, `IF(COUNT(${range})=0,"",MIN(${range}))`, '');
    }

    ws2['!autofilter'] = {
      ref: `A4:${XLSX.utils.encode_col(s2Headers.length - 1)}${s2LastExcelRow}`,
    };
  }

  ws2['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 15 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 15 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 6 } },
    { s: { r: 2, c: 7 }, e: { r: 2, c: 11 } },
  ];
  ws2['!cols'] = s2Headers.map((h) => {
    if (h === 'No') return { wch: 5 };
    if (h === 'NIS' || h === 'NISN') return { wch: 13 };
    if (h === 'Nama Peserta Didik') return { wch: 28 };
    if (h === 'Kelas') return { wch: 8 };
    if (h === 'Target Juz') return { wch: 20 };
    if (h === 'Target Surah') return { wch: 12 };
    if (h.includes('(Otomatis)')) return { wch: 18 };
    return { wch: 15 };
  });

  // =========================================================================
  // SHEET 3 STRUCTURE: 3_Ujian_Akhir_Adab_Rapot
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
    'Kehadiran (Hadir/Sakit/Izin/Alpa)',
    'Adab - Kedisiplinan (A/B/C)',
    'Adab - Adab Mushaf (A/B/C)',
    'Adab - Kerajinan Murojaah (A/B/C)',
    'Adab - Semangat Halaqah (A/B/C)',
    'Catatan Umum Pembimbing / Adab',
  ];

  const s3GroupRow: string[] = [
    'IDENTITAS SANTRI', '', '', '', '',
    'BAGIAN B RAPOT: HASIL UJIAN & EVALUASI AKHIR', '', '', '', '', '',
    'PRESENSI, SIKAP ADAB HALAQAH & CATATAN UMUM', '', '', '', '', '',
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

    const presCode = attendanceData[std.id] || 'H';
    const presLabel =
      presCode === 'H' ? 'Hadir' : presCode === 'S' ? 'Sakit' : presCode === 'I' ? 'Izin' : 'Alpa';
    const generalNote = attendanceNotes[std.id] ?? rep?.adab?.generalNotes ?? '';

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
      presLabel,
      isBlank ? 'A' : (rep?.adab?.kedisiplinan || 'A'),
      isBlank ? 'A' : (rep?.adab?.adabMushaf || 'A'),
      isBlank ? 'A' : (rep?.adab?.kerajinanMurojaah || 'A'),
      isBlank ? 'A' : (rep?.adab?.semangatHalaqah || 'A'),
      isBlank ? '' : generalNote,
    ];
  });

  const s3EmptyFooterRow = (label: string) => {
    const r = Array(s3Headers.length).fill('');
    r[3] = label;
    return r;
  };
  const s3FooterRows =
    studentCount > 0
      ? [
          s3EmptyFooterRow('RATA-RATA KELAS'),
          s3EmptyFooterRow('NILAI TERTINGGI'),
          s3EmptyFooterRow('NILAI TERENDAH'),
        ]
      : [];

  const ws3 = XLSX.utils.aoa_to_sheet([
    [`HASIL UJIAN AKHIR, PRESENSI & ADAB HALAQAH (BAGIAN B RAPOT) - ${schoolName}`],
    [
      `${classLabel} | Nilai Ujian Tahfiz & Tahsin otomatis terhubung dengan rata-rata Sheet 1 & Sheet 2 jika menggunakan format kosong, namun tetap bisa diisi manual.`,
    ],
    s3GroupRow,
    s3Headers,
    ...s3DataRows,
    ...s3FooterRows,
  ]);

  students.forEach((_, idx) => {
    const r = 4 + idx;
    const excelRow = r + 1;

    // In blank mode, auto-link Ujian Tahfiz (col F / idx 5) to Sheet 2 Average
    if (isBlank) {
      setFormulaCell(
        ws3,
        r,
        5,
        `IF('2_Tahfiz_Hafalan_Surat'!${s2AvgColLetter}${excelRow}="","",ROUND('2_Tahfiz_Hafalan_Surat'!${s2AvgColLetter}${excelRow},0))`,
        ''
      );
    }

    // Predikat Ujian Tahfiz (col G / idx 6)
    setFormulaCell(
      ws3,
      r,
      6,
      buildPredicateFormula(`F${excelRow}`),
      s3DataRows[idx][6]
    );

    // In blank mode, auto-link Ujian Tahsin (col I / idx 8) to Sheet 1 Al-Qur'an Avg
    if (isBlank) {
      setFormulaCell(
        ws3,
        r,
        8,
        `IF('1_Tahsin_Iqro_AlQuran'!${colAvg}${excelRow}="","",'1_Tahsin_Iqro_AlQuran'!${colAvg}${excelRow})`,
        ''
      );
    }

    // Predikat Ujian Tahsin (col J / idx 9)
    setFormulaCell(
      ws3,
      r,
      9,
      buildPredicateFormula(`I${excelRow}`),
      s3DataRows[idx][9]
    );
  });

  if (studentCount > 0) {
    const s3FirstExcelRow = 5;
    const s3LastExcelRow = 5 + studentCount - 1;
    const s3FooterStartRow = 4 + studentCount;
    [5, 8].forEach((colIdx) => {
      const colL = XLSX.utils.encode_col(colIdx);
      const range = `${colL}${s3FirstExcelRow}:${colL}${s3LastExcelRow}`;
      setFormulaCell(ws3, s3FooterStartRow, colIdx, `IF(COUNT(${range})=0,"",ROUND(AVERAGE(${range}),1))`, '');
      setFormulaCell(ws3, s3FooterStartRow + 1, colIdx, `IF(COUNT(${range})=0,"",MAX(${range}))`, '');
      setFormulaCell(ws3, s3FooterStartRow + 2, colIdx, `IF(COUNT(${range})=0,"",MIN(${range}))`, '');
    });

    ws3['!autofilter'] = {
      ref: `A4:${XLSX.utils.encode_col(s3Headers.length - 1)}${s3LastExcelRow}`,
    };
  }

  ws3['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 15 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 15 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 4 } },
    { s: { r: 2, c: 5 }, e: { r: 2, c: 10 } },
    { s: { r: 2, c: 11 }, e: { r: 2, c: 16 } },
  ];
  ws3['!cols'] = [
    { wch: 5 },  // No
    { wch: 13 }, // NIS
    { wch: 13 }, // NISN
    { wch: 28 }, // Nama
    { wch: 8 },  // Kelas
    { wch: 22 }, // Nilai Ujian Tahfiz
    { wch: 20 }, // Predikat Tahfiz
    { wch: 34 }, // Catatan Tahfiz
    { wch: 22 }, // Nilai Ujian Tahsin
    { wch: 20 }, // Predikat Tahsin
    { wch: 34 }, // Catatan Tahsin
    { wch: 16 }, // Kehadiran
    { wch: 18 }, // Kedisiplinan
    { wch: 18 }, // Adab Mushaf
    { wch: 20 }, // Murojaah
    { wch: 20 }, // Semangat
    { wch: 36 }, // Catatan Umum
  ];

  // =========================================================================
  // SHEET 0 STRUCTURE: 0_Program_Rekap_Rapot (Dashboard Otomatis Lintas-Sheet)
  // =========================================================================
  const s0Headers: string[] = [
    'No',
    'NIS',
    'NISN',
    'Nama Peserta Didik',
    'Kelas',
    'Jilid Aktif',
    'Status Jilid',
    'Rerata Iqro 1-6 (Otomatis)',
    'Predikat Iqro (Otomatis)',
    "Nilai Al-Qur'an (Otomatis)",
    "Predikat Al-Qur'an (Otomatis)",
    'Surat Disetor (Otomatis)',
    'Surat Mutqin >=75 (Otomatis)',
    '% Target Tahfiz (Otomatis)',
    'Rata-Rata Tahfiz (Otomatis)',
    'Predikat Tahfiz (Otomatis)',
    'Ujian Tahfiz Bag. B',
    'Ujian Tahsin Bag. B',
  ];

  const s0GroupRow: string[] = [
    'IDENTITAS SANTRI', '', '', '', '',
    'RINGKASAN TAHSIN (TERHUBUNG SHEET 1)', '', '', '', '', '',
    'RINGKASAN TAHFIZ (TERHUBUNG SHEET 2)', '', '', '', '',
    'BAGIAN B RAPOT (SHEET 3)', '',
  ];

  const s0TopRows: any[][] = [
    [`PROGRAM EXCEL PENILAIAN TAHSIN & TAHFIZ TERINTEGRASI RAPOT - ${schoolName}`],
    [
      `Rombel: ${classLabel} | Tahun Ajaran: ${academicYear} | Semester: ${semester} | Pengampu: ${guruName}`,
    ],
    [''],
    [
      'RINGKASAN STATISTIK KELAS (OTOMATIS)', '', '',
      'Total Santri', studentCount,
      'Rerata Iqro Kelas', '',
      "Rerata Al-Qur'an Kelas", '',
      'Rerata Tahfiz Kelas', '',
      'Mumtaz Tahsin', '',
      'Mumtaz Tahfiz', '',
      '', '', '',
    ],
    [''],
    [
      'CATATAN: Halaman ini otomatis menghitung rekap Rapot dari Sheet 1, 2, dan 3. Untuk menginput nilai, silakan isi di tab Sheet 1 (Tahsin) & Sheet 2 (Tahfiz).',
    ],
    s0GroupRow,
    s0Headers,
  ];

  const s0DataRows: any[][] = students.map((std, idx) => {
    const s1Row = s1DataRows[idx];
    const s2Row = s2DataRows[idx];
    const s3Row = s3DataRows[idx];
    return [
      idx + 1,
      std.nis,
      std.nisn,
      std.name,
      std.className,
      s1Row[6],
      s1Row[8],
      s1Row[iqroOverallAvgColIdx],
      s1Row[iqroOverallPredColIdx],
      s1Row[alqAvgColIdx],
      s1Row[alqPredColIdx],
      s2Row[s2CountColIdx],
      s2Row[s2MutqinColIdx],
      s2Row[s2PctColIdx],
      s2Row[s2AvgColIdx],
      s2Row[s2PredColIdx],
      s3Row[5],
      s3Row[8],
    ];
  });

  const s0EmptyFooterRow = (label: string) => {
    const r = Array(s0Headers.length).fill('');
    r[3] = label;
    return r;
  };
  const s0FooterRows =
    studentCount > 0
      ? [
          s0EmptyFooterRow('RATA-RATA KELAS'),
          s0EmptyFooterRow('NILAI TERTINGGI'),
          s0EmptyFooterRow('NILAI TERENDAH'),
        ]
      : [];

  const ws0 = XLSX.utils.aoa_to_sheet([...s0TopRows, ...s0DataRows, ...s0FooterRows]);
  const s0DataStartRow = 8; // 0-indexed row 8 = Excel row 9
  const s0FirstExcelRow = 9;
  const s0LastExcelRow = s0FirstExcelRow + Math.max(0, studentCount - 1);

  students.forEach((_, idx) => {
    const r = s0DataStartRow + idx;
    const srcRow = 5 + idx; // Student row in Sheets 1, 2, 3

    setFormulaCell(ws0, r, 5, `'1_Tahsin_Iqro_AlQuran'!G${srcRow}`, s0DataRows[idx][5]);
    setFormulaCell(ws0, r, 6, `'1_Tahsin_Iqro_AlQuran'!I${srcRow}`, s0DataRows[idx][6]);
    setFormulaCell(ws0, r, 7, `'1_Tahsin_Iqro_AlQuran'!${colIqroOverallAvg}${srcRow}`, s0DataRows[idx][7]);
    setFormulaCell(
      ws0,
      r,
      8,
      `'1_Tahsin_Iqro_AlQuran'!${XLSX.utils.encode_col(iqroOverallPredColIdx)}${srcRow}`,
      s0DataRows[idx][8]
    );
    setFormulaCell(ws0, r, 9, `'1_Tahsin_Iqro_AlQuran'!${colAvg}${srcRow}`, s0DataRows[idx][9]);
    setFormulaCell(
      ws0,
      r,
      10,
      `'1_Tahsin_Iqro_AlQuran'!${XLSX.utils.encode_col(alqPredColIdx)}${srcRow}`,
      s0DataRows[idx][10]
    );
    setFormulaCell(ws0, r, 11, `'2_Tahfiz_Hafalan_Surat'!${s2CountColLetter}${srcRow}`, s0DataRows[idx][11]);
    setFormulaCell(ws0, r, 12, `'2_Tahfiz_Hafalan_Surat'!${s2MutqinColLetter}${srcRow}`, s0DataRows[idx][12]);
    setFormulaCell(ws0, r, 13, `'2_Tahfiz_Hafalan_Surat'!${s2PctColLetter}${srcRow}`, s0DataRows[idx][13]);
    setFormulaCell(ws0, r, 14, `'2_Tahfiz_Hafalan_Surat'!${s2AvgColLetter}${srcRow}`, s0DataRows[idx][14]);
    setFormulaCell(ws0, r, 15, `'2_Tahfiz_Hafalan_Surat'!${s2PredColLetter}${srcRow}`, s0DataRows[idx][15]);
    setFormulaCell(ws0, r, 16, `'3_Ujian_Akhir_Adab_Rapot'!F${srcRow}`, s0DataRows[idx][16]);
    setFormulaCell(ws0, r, 17, `'3_Ujian_Akhir_Adab_Rapot'!I${srcRow}`, s0DataRows[idx][17]);
  });

  if (studentCount > 0) {
    // KPI row formulas (row index 3 = Excel row 4)
    setFormulaCell(ws0, 3, 4, `COUNTA(D${s0FirstExcelRow}:D${s0LastExcelRow})`, studentCount);
    setFormulaCell(
      ws0,
      3,
      6,
      `IF(COUNT(H${s0FirstExcelRow}:H${s0LastExcelRow})=0,"-",ROUND(AVERAGE(H${s0FirstExcelRow}:H${s0LastExcelRow}),1))`,
      ''
    );
    setFormulaCell(
      ws0,
      3,
      8,
      `IF(COUNT(J${s0FirstExcelRow}:J${s0LastExcelRow})=0,"-",ROUND(AVERAGE(J${s0FirstExcelRow}:J${s0LastExcelRow}),1))`,
      ''
    );
    setFormulaCell(
      ws0,
      3,
      10,
      `IF(COUNT(O${s0FirstExcelRow}:O${s0LastExcelRow})=0,"-",ROUND(AVERAGE(O${s0FirstExcelRow}:O${s0LastExcelRow}),1))`,
      ''
    );
    setFormulaCell(ws0, 3, 12, `COUNTIF(K${s0FirstExcelRow}:K${s0LastExcelRow},"Mumtaz")`, '');
    setFormulaCell(ws0, 3, 14, `COUNTIF(P${s0FirstExcelRow}:P${s0LastExcelRow},"Mumtaz")`, '');

    const s0FooterStartRow = s0DataStartRow + studentCount;
    [7, 9, 11, 12, 13, 14, 16, 17].forEach((colIdx) => {
      const colL = XLSX.utils.encode_col(colIdx);
      const range = `${colL}${s0FirstExcelRow}:${colL}${s0LastExcelRow}`;
      setFormulaCell(ws0, s0FooterStartRow, colIdx, `IF(COUNT(${range})=0,"",ROUND(AVERAGE(${range}),1))`, '');
      setFormulaCell(ws0, s0FooterStartRow + 1, colIdx, `IF(COUNT(${range})=0,"",MAX(${range}))`, '');
      setFormulaCell(ws0, s0FooterStartRow + 2, colIdx, `IF(COUNT(${range})=0,"",MIN(${range}))`, '');
    });

    ws0['!autofilter'] = {
      ref: `A8:${XLSX.utils.encode_col(s0Headers.length - 1)}${s0LastExcelRow}`,
    };
  } else {
    setCellValue(ws0, 3, 4, 0);
  }

  ws0['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: s0Headers.length - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: s0Headers.length - 1 } },
    { s: { r: 3, c: 0 }, e: { r: 3, c: 2 } },
    { s: { r: 5, c: 0 }, e: { r: 5, c: s0Headers.length - 1 } },
    { s: { r: 6, c: 0 }, e: { r: 6, c: 4 } },
    { s: { r: 6, c: 5 }, e: { r: 6, c: 10 } },
    { s: { r: 6, c: 11 }, e: { r: 6, c: 15 } },
    { s: { r: 6, c: 16 }, e: { r: 6, c: 17 } },
  ];
  ws0['!cols'] = s0Headers.map((h) => {
    if (h === 'No') return { wch: 5 };
    if (h === 'NIS' || h === 'NISN') return { wch: 13 };
    if (h === 'Nama Peserta Didik') return { wch: 28 };
    if (h === 'Kelas') return { wch: 8 };
    if (h.includes('Status')) return { wch: 18 };
    return { wch: 18 };
  });

  // =========================================================================
  // SHEET 4 STRUCTURE: 4_Panduan_&_114_Surat
  // =========================================================================
  const guideRows: any[][] = [
    [`PANDUAN PROGRAM EXCEL PENILAIAN TAHSIN & TAHFIZ TERINTEGRASI RAPOT - ${schoolName}`],
    [''],
    ['INFORMASI DOKUMEN', ''],
    ['Kelas / Rombel', classLabel],
    ['Tahun Pelajaran', academicYear],
    ['Semester', semester],
    ['Guru Pengampu', guruName],
    ['Koordinator Tahfiz', settings?.coordinatorName || 'Mahmud Ali Yafi, S.S, M.Pd.I.'],
    ['Kepala Sekolah', settings?.principalName || 'Andi Krisdianto, S.Pd.I'],
    ['Tanggal Rapot', settings?.reportDate || '22 Desember 2025'],
    [''],
    ['STRUKTUR 5 SHEET PROGRAM EXCEL & CARA KERJA RUMUS OTOMATIS', ''],
    ['Sheet 0 (0_Program_Rekap_Rapot)', 'Dashboard & Rekap Rapot Otomatis per santri. Seluruh angka berasal dari rumus lintas-sheet Sheet 1, 2, dan 3 + Statistik Rata-rata Kelas.'],
    ['Sheet 1 (1_Tahsin_Iqro_AlQuran)', 'Input nilai aspek Iqro Jilid 1-6 (0-100) & Al-Qur\'an (Tajwid, Makhorijul Huruf, Kelancaran). Jumlah, Rerata Jilid, Kenaikan Jilid (>=80 Naik), Rerata Total, Huruf & Predikat terhitung OTOMATIS.'],
    ['Sheet 2 (2_Tahfiz_Hafalan_Surat)', 'Input nilai hafalan per surat (0-100) untuk 69 Surat (Juz 30 s.d. 26). Jumlah Setoran, Surat Mutqin (>=75), % Capaian Target, Rata-rata & Predikat terhitung OTOMATIS.'],
    ['Sheet 3 (3_Ujian_Akhir_Adab_Rapot)', 'Bagian B Rapot (Nilai Ujian Akhir Tahfiz & Tahsin), Presensi Halaqah, Adab (A/B/C) & Catatan Guru. Pada Format Kosong, nilai ujian otomatis tersambung ke Sheet 1 & Sheet 2.'],
    ['Sheet 4 (4_Panduan_&_114_Surat)', 'Referensi rentang nilai Al-Azhar & daftar lengkap 114 Surat Al-Qur\'an untuk penulisan Capaian Surat & Ayat.'],
    [''],
    ['LANGKAH UPLOAD KEMBALI KE APLIKASI RAPOT', ''],
    ['1. Jangan ubah kolom NIS & NISN', 'Kolom NIS dan NISN menjadi kunci pencocokan data santri agar langsung masuk ke Rapot masing-masing.'],
    ['2. Simpan file (.xlsx)', 'Setelah selesai mengisi nilai di Excel/Google Sheets/Numbers, simpan perubahan file .xlsx Anda.'],
    ['3. Impor ke Aplikasi', 'Buka menu Dashboard Guru atau Pengolahan Nilai -> klik "Impor Excel" -> unggah file .xlsx ini -> klik "Terapkan Nilai ke Rapot".'],
    [''],
    ['STANDAR RENTANG NILAI AL-AZHAR', 'Rentang Angka', 'Predikat', 'Keterangan'],
    ...RENTANG_NILAI_STANDARDS.map((r) => [r.letter, r.range, r.pred, r.desc]),
    [''],
    ["DAFTAR LENGKAP 114 SURAT AL-QUR'AN (REFERENSI COPY-PASTE CAPAIAN SURAT & AYAT)"],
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
    { wch: 36 },
    { wch: 62 },
    { wch: 18 },
    { wch: 16 },
    { wch: 12 },
    { wch: 32 },
  ];

  // Append sheets in clean workflow order: 0 Dashboard -> 1 Tahsin -> 2 Tahfiz -> 3 Ujian/Adab -> 4 Panduan
  XLSX.utils.book_append_sheet(wb, ws0, '0_Program_Rekap_Rapot');
  XLSX.utils.book_append_sheet(wb, ws1, '1_Tahsin_Iqro_AlQuran');
  XLSX.utils.book_append_sheet(wb, ws2, '2_Tahfiz_Hafalan_Surat');
  XLSX.utils.book_append_sheet(wb, ws3, '3_Ujian_Akhir_Adab_Rapot');
  XLSX.utils.book_append_sheet(wb, ws4, '4_Panduan_&_114_Surat');

  const suffix = isBlank ? 'Kosong_Siap_Isi' : 'Terisi_Data';
  const fileName =
    customFileName ||
    `Program_Excel_Tahsin_Tahfiz_Kelas_${selectedClass || 'Semua'}_${suffix}_SMPIA9.xlsx`;
  XLSX.writeFile(wb, fileName);
}

export const downloadTahsinTahfizExcelProgram = downloadRapotIntegratedExcelTemplate;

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
 * Ekspor Lembar Pengolahan Nilai ke File Program Microsoft Excel (.xlsx) Resmi SMPIA 9
 * Menggunakan struktur 5 sheet berumus otomatis agar bisa langsung dibuka, dihitung otomatis, & diimpor kembali.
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

  const todayIso = new Date().toISOString().split('T')[0];
  const mergedReports: Record<string, StudentReportData> = {};

  students.forEach((std) => {
    const baseReport = reports[std.id];
    if (!baseReport) return;

    const sIqra = iqraMatrixData[std.id] || {};
    const sStatus = iqraStatusData[std.id] || {};
    const sTahfiz = tahfizMatrixData[std.id] || {};
    const sAlq = alQuranMatrixData[std.id];

    // Overlay live iqra aspects & jilid history
    const updatedAspects: IqroMaterialAspect[] = [];
    const updatedJilidHistory: Record<IqroJilid, IqroJilidRecord> = {
      ...(baseReport.tahsin?.jilidHistory || ({} as Record<IqroJilid, IqroJilidRecord>)),
    };

    ALAZHAR_TAHSIN_CURRICULUM.filter((g) => g.jilid <= 6).forEach((group) => {
      const j = group.jilid as IqroJilid;
      const prevHist = updatedJilidHistory[j];
      const scores: number[] = [];

      group.aspects.forEach((asp) => {
        const raw = sIqra[asp.id];
        let scoreNum: number | undefined;
        if (raw !== undefined && raw !== '' && raw !== '-') {
          const parsed = parseInt(raw, 10);
          if (!isNaN(parsed)) scoreNum = Math.min(100, Math.max(0, parsed));
        }
        if (scoreNum === undefined) {
          const existing = findTahsinAspect(baseReport.tahsin?.aspects, asp.id, asp.name);
          scoreNum = existing && existing.score > 0 ? existing.score : (prevHist?.score || asp.defaultScore);
        }
        scores.push(scoreNum);
        updatedAspects.push({
          key: asp.id,
          name: asp.name,
          score: scoreNum,
          predicate: getPredicate(scoreNum),
          criteria: scoreNum >= 91 ? 'Sangat Baik' : scoreNum >= 81 ? 'Baik' : 'Cukup',
        });
      });

      const jAvg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      const matrixStatusStr = sStatus[j];
      let resolvedStatus: IqroStatus = prevHist?.status || 'Lulus (Naik Jilid)';
      let resolvedKet = prevHist?.keterangan;
      if (matrixStatusStr) {
        resolvedKet = matrixStatusStr;
        const lower = matrixStatusStr.toLowerCase();
        if (lower.includes('tetap') || lower.includes('ulang')) resolvedStatus = 'Perlu Pengulangan';
        else if (lower.includes('naik') || lower.includes('lulus')) resolvedStatus = 'Lulus (Naik Jilid)';
      }

      updatedJilidHistory[j] = {
        ...(prevHist || {}),
        jilid: j,
        status: resolvedStatus,
        score: jAvg,
        predicate: getPredicate(jAvg),
        completedHalaman: prevHist?.completedHalaman || 32,
        date: prevHist?.date || todayIso,
        keterangan: resolvedKet,
        notes: prevHist?.notes || getAutomatedTahsinJilidNote(j, jAvg, std.name),
      };
    });

    // Overlay live tahfiz scores
    const updatedTahfiz = [...(baseReport.tahfizRecords || [])];
    Object.entries(sTahfiz).forEach(([sNumStr, val]) => {
      const sNum = parseInt(sNumStr, 10);
      const fullSurah = QURAN_SURAHS.find((q) => q.number === sNum);
      const idx = updatedTahfiz.findIndex((r) => r.surahNumber === sNum);
      const trimmed = String(val || '').trim();
      if (trimmed && trimmed !== '-') {
        const parsed = parseInt(trimmed, 10);
        if (isNaN(parsed)) return;
        const numScore = Math.min(100, Math.max(0, parsed));
        if (idx >= 0) {
          updatedTahfiz[idx] = { ...updatedTahfiz[idx], gradeScore: numScore, predicate: getPredicate(numScore), isMutqin: numScore >= 75 };
        } else if (fullSurah) {
          updatedTahfiz.push({
            id: `rec-${std.id}-${sNum}`,
            surahNumber: sNum,
            surahName: fullSurah.name,
            juzNumber: fullSurah.juz,
            ayatFrom: 1,
            ayatTo: fullSurah.totalAyat,
            gradeScore: numScore,
            predicate: getPredicate(numScore),
            isMutqin: numScore >= 75,
            date: todayIso,
            examinerTeacherName: settings.coordinatorName || 'Guru Pengampu',
          });
        }
      } else if (idx >= 0 && trimmed === '-') {
        updatedTahfiz.splice(idx, 1);
      }
    });

    // Overlay live Al-Qur'an values
    const prevAlq = baseReport.tahsin?.alQuranExam;
    const parseAlq = (raw: string | undefined, fb: number) => {
      const p = parseInt(String(raw ?? ''), 10);
      return isNaN(p) ? fb : Math.min(100, Math.max(0, p));
    };
    const tVal = parseAlq(sAlq?.tajwid, prevAlq?.tajwidScore ?? baseReport.tahsin?.ahkamutTajwid ?? 94);
    const mVal = parseAlq(sAlq?.makhraj, prevAlq?.makhrajScore ?? baseReport.tahsin?.makharijulHuruf ?? 93);
    const kVal = parseAlq(sAlq?.kelancaran, prevAlq?.kelancaranScore ?? baseReport.tahsin?.fashahahTartil ?? 95);
    const alqAvg = Math.round((tVal + mVal + kVal) / 3);

    mergedReports[std.id] = {
      ...baseReport,
      tahsin: {
        ...baseReport.tahsin,
        aspects: updatedAspects,
        jilidHistory: updatedJilidHistory,
        alQuranExam: {
          ...(prevAlq || {}),
          tajwidScore: tVal,
          makhrajScore: mVal,
          kelancaranScore: kVal,
          averageScore: alqAvg,
          letterGrade: getLetterScore(alqAvg),
          predicate: getPredicate(alqAvg),
          status: alqAvg >= 71 ? 'Lulus' : 'Perlu Pembinaan',
          surahUjian: sAlq?.capaianSuratAyat || prevAlq?.surahUjian || getAlQuranCapaianSuratAyat(std, baseReport.tahsin, updatedTahfiz),
          autoEvaluation: prevAlq?.autoEvaluation || '',
          date: prevAlq?.date || todayIso,
          examinerName: prevAlq?.examinerName || settings.coordinatorName || 'Guru Pengampu',
        },
        ahkamutTajwid: tVal,
        makharijulHuruf: mVal,
        fashahahTartil: kVal,
      },
      tahfizRecords: updatedTahfiz,
    };
  });

  downloadRapotIntegratedExcelTemplate({
    students,
    selectedClass,
    reports: mergedReports,
    settings,
    teacherName: settings?.coordinatorName,
    mode: 'prefilled',
    attendanceData,
    attendanceNotes,
    customFileName: `Program_Excel_Pengolahan_Nilai_Kelas_${selectedClass || 'Semua'}_SMPIA9_${todayIso}.xlsx`,
  });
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

function isCalculatedSummaryColumn(col: string): boolean {
  const l = col.toLowerCase();
  return (
    l.includes('(otomatis)') ||
    l.includes('rerata') ||
    l.includes('rata-rata') ||
    l.includes('rata rata') ||
    l.includes('predikat') ||
    l.includes('mutqin') ||
    l.includes('% capaian') ||
    l.includes('jumlah surat')
  );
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

  // Ambil semua sheet input data (abaikan sheet Panduan / Referensi / Dashboard Rekap lintas-sheet)
  const dataSheetNames = workbook.SheetNames.filter((name) => {
    const l = name.toLowerCase();
    return (
      !l.includes('panduan') &&
      !l.includes('referensi') &&
      !l.includes('petunjuk') &&
      !l.includes('program_rekap') &&
      !l.startsWith('0_')
    );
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
      if (isCalculatedSummaryColumn(col)) return;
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

      // Abaikan baris statistik footer kelas (RATA-RATA KELAS, NILAI TERTINGGI, NILAI TERENDAH)
      const nameUpper = rawName.toUpperCase();
      if (
        !rawNis &&
        !rawNisn &&
        (nameUpper.includes('RATA-RATA') ||
          nameUpper.includes('NILAI TERTINGGI') ||
          nameUpper.includes('NILAI TERENDAH') ||
          nameUpper === 'TOTAL')
      ) {
        return;
      }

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
          if (isCalculatedSummaryColumn(col)) return false;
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
            if (matchedCanonicalCols.has(col) || isCalculatedSummaryColumn(col)) return false;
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
        if (isCalculatedSummaryColumn(col)) return;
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
        if (isCalculatedSummaryColumn(col)) return;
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
        const existingAsp = findTahsinAspect(currentReport.tahsin?.aspects, asp.id, asp.name);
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

