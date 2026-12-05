import React, { useState, useRef } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Check,
  AlertCircle,
  FilePlus2,
  Layers,
} from 'lucide-react';
import { Student, StudentReportData, SchoolSettings } from '../types';
import {
  parseGradeExcelFile,
  downloadRapotIntegratedExcelTemplate,
  ParseExcelResult,
  ParsedStudentGradeRow,
} from '../utils/gradeExcelManager';

interface ImportNilaiExcelModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  selectedClass: string;
  reports?: Record<string, StudentReportData>;
  settings?: SchoolSettings;
  teacherName?: string;
  onApplyGrades: (parsedRows: ParsedStudentGradeRow[]) => void;
}

export const ImportNilaiExcelModal: React.FC<ImportNilaiExcelModalProps> = ({
  isOpen,
  onClose,
  students,
  selectedClass,
  reports = {},
  settings,
  teacherName,
  onApplyGrades,
}) => {
  if (!isOpen) return null;

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [parseResult, setParseResult] = useState<ParseExcelResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (file: File) => {
    setSelectedFile(file);
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const result = await parseGradeExcelFile(file, students);
      setParseResult(result);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Gagal membaca file Excel. Pastikan format file sesuai.');
      setParseResult(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleApply = () => {
    if (!parseResult) return;
    const matchedOnly = parseResult.rows.filter((r) => r.isMatched && r.studentId);
    if (matchedOnly.length === 0) {
      alert('Tidak ada data santri yang cocok untuk diterapkan.');
      return;
    }
    onApplyGrades(matchedOnly);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-emerald-800 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/10 rounded-xl border border-white/20 text-emerald-200">
              <FileSpreadsheet className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black flex items-center gap-2">
                <span>Program Excel Penilaian Tahsin & Tahfiz (Terintegrasi Rapot)</span>
              </h3>
              <p className="text-xs text-emerald-200 mt-0.5">
                5 Sheet berumus otomatis (Rekap Rapot, Iqro' 1–6 & Al-Qur'an, Tahfiz 69 Surat, Ujian Akhir & Adab) • Kelas {selectedClass === 'all' ? 'Semua' : selectedClass}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-emerald-200 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Top Instruction & Template Download Banner */}
          <div className="bg-emerald-50/90 border border-emerald-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>Langkah 1: Unduh Program Excel Penilaian Tahsin & Tahfiz (.xlsx)</span>
                </div>
                <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                  Sudah dilengkapi rumus otomatis Excel (Jumlah & Rerata per Jilid Iqro' 1–6, Status Kenaikan Jilid, Surat Mutqin &ge;75, % Target Tahfiz, Predikat Mumtaz–Rasib, &amp; Rekap Lintas-Sheet untuk {students.length} santri kelas {selectedClass === 'all' ? 'terpilih' : selectedClass}).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    downloadRapotIntegratedExcelTemplate({
                      students,
                      selectedClass,
                      reports,
                      settings,
                      teacherName,
                      mode: 'blank',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold shadow-2xs transition-all cursor-pointer whitespace-nowrap"
                  title="Unduh program Excel kosong berisi nama & NIS santri + seluruh rumus otomatis siap isi dari awal"
                >
                  <FilePlus2 className="w-4 h-4 text-emerald-700" />
                  <span>Program Kosong (.xlsx)</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadRapotIntegratedExcelTemplate({
                      students,
                      selectedClass,
                      reports,
                      settings,
                      teacherName,
                      mode: 'prefilled',
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap"
                  title="Unduh program Excel terisi data & nilai saat ini beserta seluruh rumus otomatis"
                >
                  <Download className="w-4 h-4" />
                  <span>Program Terisi Data (.xlsx)</span>
                </button>
              </div>
            </div>

            {/* 5 Integrated Sheets Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-2 border-t border-emerald-200/80 text-[11px]">
              <div className="bg-white/90 rounded-lg p-2 border border-teal-200">
                <div className="font-bold text-teal-900">0. Rekap Rapot Otomatis</div>
                <div className="text-slate-600 mt-0.5">Dashboard kelas & rekap seluruh nilai santri lewat rumus lintas-sheet.</div>
              </div>
              <div className="bg-white/90 rounded-lg p-2 border border-emerald-200/70">
                <div className="font-bold text-emerald-900">1. Tahsin Iqro' 1–6</div>
                <div className="text-slate-600 mt-0.5">Nilai aspek Iqro' 1–6 + Jumlah, Rerata, Naik Jilid & Al-Qur'an otomatis.</div>
              </div>
              <div className="bg-white/90 rounded-lg p-2 border border-blue-200/70">
                <div className="font-bold text-blue-900">2. Tahfiz (69 Surat)</div>
                <div className="text-slate-600 mt-0.5">Setoran Juz 30–26 + Mutqin &ge;75, % Target & Predikat otomatis.</div>
              </div>
              <div className="bg-white/90 rounded-lg p-2 border border-amber-200/70">
                <div className="font-bold text-amber-900">3. Ujian Akhir & Adab</div>
                <div className="text-slate-600 mt-0.5">Ujian Bagian B Rapot, Kehadiran, Adab (A/B/C) & Catatan Guru.</div>
              </div>
              <div className="bg-white/90 rounded-lg p-2 border border-purple-200/70">
                <div className="font-bold text-purple-900">4. Panduan & 114 Surat</div>
                <div className="text-slate-600 mt-0.5">Petunjuk rumus, rentang nilai Al-Azhar & daftar 114 surat Al-Qur'an.</div>
              </div>
            </div>
          </div>

          {/* Upload Drop Zone */}
          {!parseResult && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
                isDragging
                  ? 'border-emerald-500 bg-emerald-50/50 scale-[0.99]'
                  : 'border-slate-300 hover:border-emerald-400 bg-slate-50/60 hover:bg-slate-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileChange(e.target.files[0]);
                  }
                }}
                className="hidden"
              />

              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-700 mb-3 shadow-xs">
                <Upload className="w-7 h-7" />
              </div>

              <div className="font-bold text-slate-800 text-sm">
                Langkah 2: Klik untuk mengunggah file Excel hasil isian Anda atau seret ke sini
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Mendukung file multi-sheet format <strong>.xlsx</strong>, <strong>.xls</strong>, dan <strong>.csv</strong>
              </div>
              <div className="text-[11px] text-slate-400 mt-2">
                Sistem otomatis membaca seluruh sheet & menyinkronkan nilai Iqro' 1–6, Al-Qur'an, Hafalan Surat, Ujian Akhir & Adab ke Rapot santri
              </div>
            </div>
          )}

          {/* Loading Indicator */}
          {isLoading && (
            <div className="p-8 text-center space-y-2">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-emerald-600 border-t-transparent"></div>
              <div className="text-xs font-bold text-slate-700">Membaca dan memvalidasi seluruh sheet Excel...</div>
            </div>
          )}

          {/* Error Message */}
          {errorMessage && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 text-xs text-rose-800">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Terjadi Kesalahan</div>
                <div>{errorMessage}</div>
              </div>
            </div>
          )}

          {/* Parse Result Summary & Preview */}
          {parseResult && (
            <div className="space-y-4">
              {/* Stats Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">File & Sheet Terbaca</div>
                  <div className="text-sm font-bold text-slate-800 mt-0.5 truncate">{selectedFile?.name}</div>
                  <div className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1 mt-0.5 truncate">
                    <Layers className="w-3 h-3 shrink-0" />
                    <span>{parseResult.sheetsRead.length} Sheet: {parseResult.sheetName}</span>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Total Baris</div>
                  <div className="text-xl font-black text-slate-800 mt-0.5">{parseResult.totalRows} Baris</div>
                  <div className="text-[10px] text-slate-400">Data Teridentifikasi</div>
                </div>

                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <div className="text-[11px] font-semibold text-emerald-700 uppercase">Santri Cocok</div>
                  <div className="text-xl font-black text-emerald-800 mt-0.5">{parseResult.matchedCount} Santri</div>
                  <div className="text-[10px] text-emerald-600">Siap Disinkronkan ke Rapot</div>
                </div>

                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
                  <div className="text-[11px] font-semibold text-amber-700 uppercase">Kolom Terdeteksi</div>
                  <div className="text-xl font-black text-amber-800 mt-0.5">{parseResult.detectedColumns.length} Kolom</div>
                  <div className="text-[10px] text-amber-600">Iqro', Al-Qur'an, Tahfiz & Ujian</div>
                </div>
              </div>

              {/* Upload Another File Button */}
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700">
                  Pratinjau Data Nilai yang akan Diterapkan ke Rapot:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setParseResult(null);
                    setSelectedFile(null);
                    setErrorMessage(null);
                  }}
                  className="text-emerald-700 hover:text-emerald-900 font-bold hover:underline cursor-pointer"
                >
                  Ganti File Excel Lain
                </button>
              </div>

              {/* Table Preview */}
              <div className="overflow-x-auto max-h-[38vh] border border-slate-200 rounded-xl shadow-xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] sticky top-0 z-10 font-bold border-b border-slate-300">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-10">No</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">NIS</th>
                      <th className="py-2.5 px-3 min-w-[165px]">Nama Santri</th>
                      <th className="py-2.5 px-2 text-center">Kelas</th>
                      <th className="py-2.5 px-3 text-center">Iqro' (1–6)</th>
                      <th className="py-2.5 px-3 text-center">Al-Qur'an (T/M/K)</th>
                      <th className="py-2.5 px-3 min-w-[150px]">Capaian Surat & Ayat</th>
                      <th className="py-2.5 px-3 text-center">Tahfiz</th>
                      <th className="py-2.5 px-3 text-center">Ujian & Adab</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-sans text-xs">
                    {parseResult.rows.map((row, idx) => {
                      const iqraCount = Object.keys(row.iqraAspects).length;
                      const hasAlq = row.alQuran.tajwid || row.alQuran.makhraj || row.alQuran.kelancaran;
                      const tahfizCount = Object.keys(row.tahfizScores).length;
                      const hasExam = row.examResults?.tahfizScore !== undefined || row.examResults?.tahsinScore !== undefined;
                      const hasAdab = row.adab?.kedisiplinan || row.adab?.adabMushaf;

                      return (
                        <tr
                          key={idx}
                          className={row.isMatched ? 'hover:bg-slate-50' : 'bg-rose-50/50 hover:bg-rose-50'}
                        >
                          <td className="py-2 px-3 text-center font-bold text-slate-500">
                            {idx + 1}
                          </td>

                          <td className="py-2 px-3">
                            {row.isMatched ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full border border-emerald-300">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Cocok</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full border border-rose-300">
                                <AlertTriangle className="w-3 h-3 text-rose-600" />
                                <span>Tidak Ditemukan</span>
                              </span>
                            )}
                          </td>

                          <td className="py-2 px-3 font-mono font-medium text-slate-800">
                            {row.nis}
                          </td>

                          <td className="py-2 px-3 font-bold text-slate-900">
                            {row.name}
                          </td>

                          <td className="py-2 px-2 text-center font-semibold text-slate-700">
                            {row.className}
                          </td>

                          <td className="py-2 px-3 text-center font-mono">
                            {iqraCount > 0 ? (
                              <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                {iqraCount} Aspek {row.currentJilid ? `(J.${row.currentJilid})` : ''}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-center font-mono">
                            {hasAlq ? (
                              <div className="text-[11px] font-bold text-teal-800">
                                {row.alQuran.tajwid ?? '-'} / {row.alQuran.makhraj ?? '-'} / {row.alQuran.kelancaran ?? '-'}
                              </div>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-[11px] font-medium text-slate-700">
                            {row.alQuran.capaianSuratAyat || (
                              <span className="text-slate-400 italic">Otomatis sistem</span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-center font-mono">
                            {tahfizCount > 0 ? (
                              <span className="text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                {tahfizCount} Surat
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-center text-[11px]">
                            {hasExam || hasAdab ? (
                              <span className="text-amber-800 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                {hasExam ? `Ujian ${row.examResults?.tahfizScore ?? '-'}` : 'Adab OK'}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            {parseResult
              ? `${parseResult.matchedCount} dari ${parseResult.totalRows} santri siap diperbarui nilainya langsung ke Rapot resmi.`
              : 'Unduh format Excel di atas, isi nilai secara offline di Excel, lalu unggah kembali ke sini.'}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              Batal
            </button>

            {parseResult && (
              <button
                type="button"
                onClick={handleApply}
                disabled={parseResult.matchedCount === 0}
                className={`inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer ${
                  parseResult.matchedCount > 0
                    ? 'bg-emerald-700 hover:bg-emerald-600 text-white hover:shadow-lg'
                    : 'bg-slate-300 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>Terapkan {parseResult.matchedCount} Nilai ke Rapot</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
