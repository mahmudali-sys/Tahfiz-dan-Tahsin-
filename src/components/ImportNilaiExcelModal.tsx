import React, { useState, useRef } from 'react';
import { 
  X, 
  Upload, 
  FileSpreadsheet, 
  Download, 
  CheckCircle2, 
  AlertTriangle, 
  Users, 
  Sparkles, 
  ArrowRight,
  BookOpen,
  Check,
  AlertCircle
} from 'lucide-react';
import { Student } from '../types';
import { 
  parseGradeExcelFile, 
  downloadGradeExcelTemplate, 
  ParseExcelResult, 
  ParsedStudentGradeRow 
} from '../utils/gradeExcelManager';

interface ImportNilaiExcelModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  selectedClass: string;
  onApplyGrades: (parsedRows: ParsedStudentGradeRow[]) => void;
}

export const ImportNilaiExcelModal: React.FC<ImportNilaiExcelModalProps> = ({
  isOpen,
  onClose,
  students,
  selectedClass,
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
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-emerald-800 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/10 rounded-xl border border-white/20 text-emerald-200">
              <FileSpreadsheet className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black flex items-center gap-2">
                <span>Impor Nilai dari Microsoft Excel / CSV</span>
              </h3>
              <p className="text-xs text-emerald-200 mt-0.5">
                Pengolahan Nilai Tahsin Iqro', Ujian Al-Qur'an & Tahfiz Santri • Kelas {selectedClass === 'all' ? 'Semua' : selectedClass}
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
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Top Instruction & Template Download Banner */}
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span>Format File Excel Resmi SMPIA 9</span>
              </div>
              <p className="text-xs text-emerald-800 mt-0.5 leading-relaxed">
                Anda dapat mengunduh template Excel yang sudah terisi nama & NIS santri kelas {selectedClass === 'all' ? 'pilihan' : selectedClass}, lalu mengisi nilai secara offline di Microsoft Excel.
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadGradeExcelTemplate(students, selectedClass)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer shrink-0"
              title="Unduh Template Excel Pengisian Nilai"
            >
              <Download className="w-4 h-4" />
              <span>Unduh Template (.xlsx)</span>
            </button>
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
                Klik untuk memilih file Excel atau seret file ke sini
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Mendukung format <strong>.xlsx</strong>, <strong>.xls</strong>, dan <strong>.csv</strong>
              </div>
              <div className="text-[11px] text-slate-400 mt-2">
                Otomatis mengenali NIS/Nama santri, nilai Iqro 3-6, Tajwid, Makhorijul Huruf, Kelancaran, Capaian Surat & Hafalan
              </div>
            </div>
          )}

          {/* Loading Indicator */}
          {isLoading && (
            <div className="p-8 text-center space-y-2">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-emerald-600 border-t-transparent"></div>
              <div className="text-xs font-bold text-slate-700">Membaca dan memvalidasi file Excel...</div>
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
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">File Terbaca</div>
                  <div className="text-sm font-bold text-slate-800 mt-0.5 truncate">{selectedFile?.name}</div>
                  <div className="text-[10px] text-slate-400">{parseResult.sheetName}</div>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Total Baris</div>
                  <div className="text-xl font-black text-slate-800 mt-0.5">{parseResult.totalRows} Baris</div>
                  <div className="text-[10px] text-slate-400">Data Teridentifikasi</div>
                </div>

                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <div className="text-[11px] font-semibold text-emerald-700 uppercase">Santri Cocok</div>
                  <div className="text-xl font-black text-emerald-800 mt-0.5">{parseResult.matchedCount} Santri</div>
                  <div className="text-[10px] text-emerald-600">Siap Diperbarui</div>
                </div>

                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
                  <div className="text-[11px] font-semibold text-amber-700 uppercase">Kolom Terdeteksi</div>
                  <div className="text-xl font-black text-amber-800 mt-0.5">{parseResult.detectedColumns.length} Kolom</div>
                  <div className="text-[10px] text-amber-600">Iqro, Al-Qur'an & Tahfiz</div>
                </div>
              </div>

              {/* Upload Another File Button */}
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700">
                  Pratinjau Data Nilai yang akan Diterapkan:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setParseResult(null);
                    setSelectedFile(null);
                  }}
                  className="text-emerald-700 hover:text-emerald-900 font-bold hover:underline cursor-pointer"
                >
                  Ganti File Excel Lain
                </button>
              </div>

              {/* Table Preview */}
              <div className="overflow-x-auto max-h-[40vh] border border-slate-200 rounded-xl shadow-xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] sticky top-0 z-10 font-bold border-b border-slate-300">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-12">No</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">NIS</th>
                      <th className="py-2.5 px-4 min-w-[170px]">Nama Santri</th>
                      <th className="py-2.5 px-3 text-center">Kelas</th>
                      <th className="py-2.5 px-3 text-center">Iqro Aspek</th>
                      <th className="py-2.5 px-3 text-center">Al-Qur'an (T/M/K)</th>
                      <th className="py-2.5 px-3 min-w-[160px]">Capaian Surat & Ayat</th>
                      <th className="py-2.5 px-3 text-center">Hafalan Surat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-sans text-xs">
                    {parseResult.rows.map((row, idx) => {
                      const iqraCount = Object.keys(row.iqraAspects).length;
                      const hasAlq = row.alQuran.tajwid || row.alQuran.makhraj || row.alQuran.kelancaran;
                      const tahfizCount = Object.keys(row.tahfizScores).length;

                      return (
                        <tr
                          key={idx}
                          className={row.isMatched ? 'hover:bg-slate-50' : 'bg-rose-50/50 hover:bg-rose-50'}
                        >
                          <td className="py-2 px-3 text-center font-bold text-slate-500">
                            {idx + 1}
                          </td>

                          {/* Status Cocok */}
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

                          <td className="py-2 px-4 font-bold text-slate-900">
                            {row.name}
                          </td>

                          <td className="py-2 px-3 text-center font-semibold text-slate-700">
                            {row.className}
                          </td>

                          {/* Iqro */}
                          <td className="py-2 px-3 text-center font-mono">
                            {iqraCount > 0 ? (
                              <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                {iqraCount} Aspek
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>

                          {/* Al-Qur'an */}
                          <td className="py-2 px-3 text-center font-mono">
                            {hasAlq ? (
                              <div className="text-[11px] font-bold text-teal-800">
                                {row.alQuran.tajwid || '-'} / {row.alQuran.makhraj || '-'} / {row.alQuran.kelancaran || '-'}
                              </div>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>

                          {/* Capaian */}
                          <td className="py-2 px-3 text-[11px] font-medium text-slate-700">
                            {row.alQuran.capaianSuratAyat || (
                              <span className="text-slate-400 italic">Otomatis sistem</span>
                            )}
                          </td>

                          {/* Tahfiz */}
                          <td className="py-2 px-3 text-center font-mono">
                            {tahfizCount > 0 ? (
                              <span className="text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                {tahfizCount} Surat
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
              ? `${parseResult.matchedCount} dari ${parseResult.totalRows} santri akan diperbarui nilainya ke database rapot.`
              : 'Unggah file Excel hasil isian Anda untuk memproses nilai santri.'}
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
