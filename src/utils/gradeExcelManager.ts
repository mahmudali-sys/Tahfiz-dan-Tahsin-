import * as XLSX from 'xlsx';
import { Student, StudentReportData, SchoolSettings } from '../types';
import { IQRA_SECTIONS, TAHFIZ_SPREADSHEET_SURAHS } from '../data/spreadsheetCurriculum';
import { getPredicate } from '../data/quranData';
import { getAlQuranCapaianSuratAyat } from '../data/alazharReportFormat';

export interface ParsedStudentGradeRow {
  studentId?: string;
  nis: string;
  nisn?: string;
  name: string;
  className: string;
  isMatched: boolean;
  iqraAspects: Record<string, string>; // aspectId -> score
  iqraStatus: Record<number, string>; // jilid -> status string
  alQuran: {
    tajwid?: number;
    makhraj?: number;
    kelancaran?: number;
    capaianSuratAyat?: string;
  };
  tahfizScores: Record<number, number>; // surahNumber -> score
  notes?: string;
}

export interface ParseExcelResult {
  totalRows: number;
  matchedCount: number;
  unmatchedCount: number;
  rows: ParsedStudentGradeRow[];
  detectedColumns: string[];
  sheetName: string;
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

    // Iqro 3 s/d 6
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
      row[`${sec.label} - Status`] = sStatus[sec.jilid] || (secCount > 0 && secSum / secCount >= 80 ? sec.defaultPassStatus : sec.defaultFailStatus);
    });

    // Al-Qur'an Tajwid, Makhorijul Huruf, Kelancaran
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

    // Rata-Rata Total
    row['Rata-Rata Total'] = totalCount > 0 ? (totalScore / totalCount).toFixed(2) : alqAvg;

    sheet1Rows.push(row);
  });

  const ws1 = XLSX.utils.json_to_sheet(sheet1Rows);
  // Widths
  ws1['!cols'] = [
    { wch: 6 },  // No
    { wch: 14 }, // NIS
    { wch: 14 }, // NISN
    { wch: 28 }, // Nama
    { wch: 6 },  // L/P
    { wch: 8 },  // Kelas
    { wch: 10 }, // Kelompok
    ...Array(30).fill({ wch: 16 }),
    { wch: 28 }, // Capaian
    { wch: 14 }, // Rerata Total
  ];
  XLSX.utils.book_append_sheet(workbook, ws1, "Nilai Iqro & Al-Quran");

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
      'Nama Santri': std.name,
      'Kelas': std.className,
      'Target Juz': std.targetJuz,
      'Total Surat Lulus': rep?.summaryHafalan?.totalSurahLulus || 0,
      'Total Ayat Hafal': rep?.summaryHafalan?.totalAyatHafal || 0,
    };

    // Columns for Surahs
    TAHFIZ_SPREADSHEET_SURAHS.forEach((surah) => {
      row[`Juz ${surah.juz} - ${surah.name}`] = sTahfiz[surah.surahNumber] || '-';
    });

    sheet2Rows.push(row);
  });

  const ws2 = XLSX.utils.json_to_sheet(sheet2Rows);
  ws2['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 28 },
    { wch: 8 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    ...Array(60).fill({ wch: 14 }),
  ];
  XLSX.utils.book_append_sheet(workbook, ws2, "Rekap Tahfiz Al-Quran");

  // ==========================================
  // SHEET 3: ABSENSI & CATATAN HARIAN
  // ==========================================
  const sheet3Rows: any[] = [];
  students.forEach((std, idx) => {
    const rep = reports[std.id];
    const pres = attendanceData[std.id] || 'H';
    const note = attendanceNotes[std.id] || rep?.adab?.generalNotes || '';

    sheet3Rows.push({
      'No': idx + 1,
      'NIS': std.nis,
      'NISN': std.nisn,
      'Nama Santri': std.name,
      'Kelas': std.className,
      'Kehadiran': pres === 'H' ? 'Hadir' : pres === 'S' ? 'Sakit' : pres === 'I' ? 'Izin' : 'Alpa',
      'Taraf Tahsin': rep?.tahsin?.levelBook || `Iqro' Jilid ${rep?.tahsin?.jilid || 6}`,
      'Nilai Tahsin': rep?.tahsin?.averageScore || 85,
      'Predikat Tahsin': rep?.tahsin?.overallPredicate || 'Mumtaz',
      'Capaian Al-Qur\'an': rep?.tahsin?.alQuranExam?.surahUjian || getAlQuranCapaianSuratAyat(std, rep?.tahsin, rep?.tahfizRecords),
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
    { wch: 12 },
    { wch: 15 },
    { wch: 26 },
    { wch: 35 },
  ];
  XLSX.utils.book_append_sheet(workbook, ws3, "Presensi & Catatan");

  // Tulis dan unduh file
  const fileName = `Pengolahan_Nilai_Kelas_${selectedClass || 'Semua'}_SMPIA9_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

/**
 * Unduh Template Excel untuk Pengisian Nilai oleh Guru
 */
export function downloadGradeExcelTemplate(students: Student[], selectedClass: string): void {
  const templateRows: any[] = [];

  students.forEach((std, idx) => {
    const defaultCapaian = getAlQuranCapaianSuratAyat(std);
    templateRows.push({
      'NIS': std.nis,
      'NISN': std.nisn,
      'Nama Santri': std.name,
      'Kelas': std.className,
      'Kelompok': std.kelompok || '6',
      // Iqro 3
      'Iqro3_Kasrah_Dhammah': 90,
      'Iqro3_Mad_Asli': 90,
      'Iqro3_Mad_Silah': 90,
      // Iqro 4
      'Iqro4_Tanwin': 90,
      'Iqro4_Huruf_Lin': 90,
      'Iqro4_Qolqolah': 90,
      'Iqro4_Sukun_Mati': 90,
      // Iqro 5
      'Iqro5_Alif_Lam': 90,
      'Iqro5_Mad_Aridh': 90,
      'Iqro5_Ta_Marbutoh': 90,
      'Iqro5_Ghunnah': 90,
      'Iqro5_Mad_Wajib_Jaiz': 90,
      'Iqro5_Tasydid': 90,
      'Iqro5_Lazim_Kilmi': 90,
      'Iqro5_Lafdzul_Jalalah': 90,
      'Iqro5_Idgham': 90,
      // Iqro 6
      'Iqro6_Idgham_Ya_Wawu': 90,
      'Iqro6_Iqlab_Ikhfa': 90,
      'Iqro6_Tanda_Waqaf': 90,
      'Iqro6_Waqaf_Sukun': 90,
      'Iqro6_Waqaf_Tasydid': 90,
      'Iqro6_Huruf_Muqothoah': 90,
      // Al-Qur'an (3 Pilar)
      'AlQuran_Tajwid': 94,
      'AlQuran_Makhorijul_Huruf': 93,
      'AlQuran_Kelancaran': 95,
      'Capaian_Surat_Ayat': defaultCapaian,
      // Tahfiz Surah Pilihan (Contoh Juz 30)
      'Nilai_An_Naba': 90,
      'Nilai_An_Naziat': 90,
      'Nilai_Abasa': 90,
      'Nilai_At_Takwir': 90,
      'Nilai_Al_Infitar': 90,
      'Nilai_Al_Muthaffifin': 90,
      'Catatan_Guru': 'Bagus, terus tingkatkan kelancaran tilawah.',
    });
  });

  const ws = XLSX.utils.json_to_sheet(templateRows);
  ws['!cols'] = [
    { wch: 14 }, // NIS
    { wch: 14 }, // NISN
    { wch: 28 }, // Nama
    { wch: 8 },  // Kelas
    { wch: 10 }, // Kelompok
    ...Array(30).fill({ wch: 18 }),
    { wch: 28 }, // Capaian
    ...Array(10).fill({ wch: 18 }),
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Template Nilai");
  XLSX.writeFile(wb, `Template_Nilai_Kelas_${selectedClass || 'SMPIA9'}.xlsx`);
}

/**
 * Parsing File Excel (.xlsx, .xls) atau CSV Nilai
 */
export async function parseGradeExcelFile(
  file: File,
  allStudents: Student[]
): Promise<ParseExcelResult> {
  const data = await file.arrayBuffer();
  const workbook = XLSX.read(data, { type: 'array' });

  // Ambil sheet pertama atau sheet bernama "Nilai"
  const targetSheetName =
    workbook.SheetNames.find((s) => s.toLowerCase().includes('nilai') || s.toLowerCase().includes('iqr')) ||
    workbook.SheetNames[0];

  const worksheet = workbook.Sheets[targetSheetName];
  if (!worksheet) {
    throw new Error('Tidak ditemukan lembar data dalam file Excel.');
  }

  const rawJson: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
  if (rawJson.length === 0) {
    throw new Error('File Excel tidak memiliki baris data.');
  }

  const detectedColumns = Object.keys(rawJson[0] || {});
  const parsedRows: ParsedStudentGradeRow[] = [];
  let matchedCount = 0;

  rawJson.forEach((row) => {
    // 1. Ekstrak Pengenal Siswa (NIS, NISN, atau Nama)
    const rawNis = String(
      row['NIS'] ||
      row['nis'] ||
      row['No Induk'] ||
      row['Nomor Induk'] ||
      row['No. Induk'] ||
      ''
    ).trim();

    const rawNisn = String(
      row['NISN'] ||
      row['nisn'] ||
      ''
    ).trim();

    const rawName = String(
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
      if (rawNis && s.nis && (s.nis === rawNis || s.nis.replace(/\D/g, '') === rawNis.replace(/\D/g, ''))) return true;
      if (rawNisn && s.nisn && (s.nisn === rawNisn || s.nisn.replace(/\D/g, '') === rawNisn.replace(/\D/g, ''))) return true;
      if (rawName && s.name.toLowerCase().trim() === rawName.toLowerCase().trim()) return true;
      return false;
    });

    // Fuzzy matching nama jika belum cocok
    if (!matchedStudent && rawName.length > 3) {
      matchedStudent = allStudents.find((s) =>
        s.name.toLowerCase().includes(rawName.toLowerCase()) ||
        rawName.toLowerCase().includes(s.name.toLowerCase())
      );
    }

    if (matchedStudent) matchedCount += 1;

    // 2. Ekstrak Nilai Iqro 3 s/d 6
    const iqraAspects: Record<string, string> = {};
    const iqraStatus: Record<number, string> = {};

    IQRA_SECTIONS.forEach((sec) => {
      sec.aspects.forEach((asp) => {
        // Cari kolom yang mengandung nama aspek atau id
        const keyMatch = detectedColumns.find((col) => {
          const colClean = col.toLowerCase().replace(/[^a-z0-9]/g, '');
          const idClean = asp.id.toLowerCase().replace(/[^a-z0-9]/g, '');
          const nameClean = asp.shortName.toLowerCase().replace(/[^a-z0-9]/g, '');
          const fullNameClean = asp.name.toLowerCase().replace(/[^a-z0-9]/g, '');
          return colClean.includes(idClean) || colClean.includes(nameClean) || colClean.includes(fullNameClean);
        });

        if (keyMatch && row[keyMatch] !== undefined && row[keyMatch] !== '') {
          iqraAspects[asp.id] = String(row[keyMatch]).trim();
        }
      });

      // Status Kenaikan Jilid
      const statusKey = detectedColumns.find((col) => {
        const c = col.toLowerCase();
        return c.includes(`iqro ${sec.jilid}`) && c.includes('status');
      });
      if (statusKey && row[statusKey]) {
        iqraStatus[sec.jilid] = String(row[statusKey]).trim();
      }
    });

    // 3. Ekstrak Nilai Al-Qur'an (Tajwid, Makhorijul Huruf, Kelancaran, Capaian)
    const alQuran: { tajwid?: number; makhraj?: number; kelancaran?: number; capaianSuratAyat?: string } = {};

    detectedColumns.forEach((col) => {
      const c = col.toLowerCase();
      const val = row[col];
      if (val === undefined || val === '') return;

      if (c.includes('tajwid') && !c.includes('iqro')) {
        const num = parseFloat(String(val));
        if (!isNaN(num)) alQuran.tajwid = Math.min(100, Math.max(0, num));
      } else if (c.includes('makhraj') || c.includes('makhorij') || c.includes('makharij')) {
        const num = parseFloat(String(val));
        if (!isNaN(num)) alQuran.makhraj = Math.min(100, Math.max(0, num));
      } else if (c.includes('lancar') || c.includes('kelancaran') || c.includes('fashahah')) {
        const num = parseFloat(String(val));
        if (!isNaN(num)) alQuran.kelancaran = Math.min(100, Math.max(0, num));
      } else if (c.includes('capaian') || c.includes('surat_ayat') || c.includes('surat & ayat') || c.includes('surat ujian')) {
        alQuran.capaianSuratAyat = String(val).trim();
      }
    });

    // 4. Ekstrak Nilai Tahfiz Surat
    const tahfizScores: Record<number, number> = {};
    TAHFIZ_SPREADSHEET_SURAHS.forEach((surah) => {
      const sMatch = detectedColumns.find((col) => {
        const c = col.toLowerCase();
        const sNameClean = surah.name.toLowerCase().replace(/[^a-z0-9]/g, '');
        return c.includes(sNameClean) || c.includes(`surat ${surah.surahNumber}`) || c.includes(`surat_${surah.surahNumber}`);
      });

      if (sMatch && row[sMatch] !== undefined && row[sMatch] !== '' && row[sMatch] !== '-') {
        const num = parseFloat(String(row[sMatch]));
        if (!isNaN(num)) {
          tahfizScores[surah.surahNumber] = Math.min(100, Math.max(0, num));
        }
      }
    });

    // Catatan guru
    const noteCol = detectedColumns.find((c) => c.toLowerCase().includes('catatan') || c.toLowerCase().includes('notes'));
    const notes = noteCol ? String(row[noteCol] || '').trim() : undefined;

    parsedRows.push({
      studentId: matchedStudent?.id,
      nis: rawNis || matchedStudent?.nis || '-',
      nisn: rawNisn || matchedStudent?.nisn || '-',
      name: matchedStudent?.name || rawName,
      className: matchedStudent?.className || String(row['Kelas'] || '-'),
      isMatched: !!matchedStudent,
      iqraAspects,
      iqraStatus,
      alQuran,
      tahfizScores,
      notes,
    });
  });

  return {
    totalRows: parsedRows.length,
    matchedCount,
    unmatchedCount: parsedRows.length - matchedCount,
    rows: parsedRows,
    detectedColumns,
    sheetName: targetSheetName,
  };
}
