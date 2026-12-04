import React, { useState, useEffect } from 'react';
import { Zap, Check, X, Eraser, Filter, Save } from 'lucide-react';
import { Student } from '../types';
import { IQRA_SECTIONS, TAHFIZ_SPREADSHEET_SURAHS } from '../data/spreadsheetCurriculum';

export type IqraSectionFilter = 'all' | 1 | 2 | 3 | 4 | 5 | 6 | 'alquran';
export type TahfizQuickTarget = 'visible' | 'juz30' | 'juz29' | 'juz28' | 'juz27' | 'juz26' | 'surah';

const QUICK_SCORE_PRESETS = ['95', '92', '90', '88', '85', '80'];

interface ExcelQuickFillBarProps {
  mode: 'iqra' | 'tahfiz';
  studentCount: number;
  selectedClass: string;
  // Iqra props
  iqraSectionFilter?: IqraSectionFilter;
  onChangeIqraSectionFilter?: (filter: IqraSectionFilter) => void;
  selectedIqraTarget?: 'all' | 1 | 2 | 3 | 4 | 5 | 6 | 'alquran';
  onChangeSelectedIqraTarget?: (target: 'all' | 1 | 2 | 3 | 4 | 5 | 6 | 'alquran') => void;
  onApplyIqraBatch?: (params: {
    target: 'all' | 1 | 2 | 3 | 4 | 5 | 6 | 'alquran';
    score: string;
    overwrite: boolean;
  }) => void;
  // Tahfiz props
  selectedTahfizTarget?: TahfizQuickTarget;
  onChangeSelectedTahfizTarget?: (target: TahfizQuickTarget) => void;
  selectedTahfizSurah?: number;
  onChangeSelectedTahfizSurah?: (surahNumber: number) => void;
  onApplyTahfizBatch?: (params: {
    targetType: TahfizQuickTarget;
    surahNumber?: number;
    score: string;
    overwrite: boolean;
  }) => void;
  onSaveAllToReports?: () => void;
}

export const ExcelQuickFillBar: React.FC<ExcelQuickFillBarProps> = ({
  mode,
  studentCount,
  selectedClass,
  iqraSectionFilter: iqraSectionFilterProp,
  onChangeIqraSectionFilter,
  selectedIqraTarget = 1,
  onChangeSelectedIqraTarget,
  onApplyIqraBatch,
  selectedTahfizTarget = 'juz30',
  onChangeSelectedTahfizTarget,
  selectedTahfizSurah = 114,
  onChangeSelectedTahfizSurah,
  onApplyTahfizBatch,
  onSaveAllToReports,
}) => {
  const iqraSectionFilter: IqraSectionFilter = iqraSectionFilterProp ?? 'all';
  const [quickScore, setQuickScore] = useState<string>('90');
  const [overwriteExisting, setOverwriteExisting] = useState<boolean>(false);

  const sanitizeScore = (raw: string): string => {
    const trimmed = raw.trim();
    if (trimmed === '-' || trimmed === '') return '-';
    const num = parseInt(trimmed, 10);
    if (isNaN(num)) return '90';
    return String(Math.min(100, Math.max(0, num)));
  };

  const handleApplyBatch = (overrideScore?: string) => {
    const finalScore = sanitizeScore(overrideScore ?? quickScore);
    if (mode === 'iqra' && onApplyIqraBatch) {
      onApplyIqraBatch({
        target: selectedIqraTarget,
        score: finalScore,
        overwrite: overrideScore === '-' ? true : overwriteExisting,
      });
    } else if (mode === 'tahfiz' && onApplyTahfizBatch) {
      onApplyTahfizBatch({
        targetType: selectedTahfizTarget,
        surahNumber: selectedTahfizSurah,
        score: finalScore,
        overwrite: overrideScore === '-' ? true : overwriteExisting,
      });
    }
  };

  return (
    <div className="bg-slate-50 border-b border-slate-300 px-3 sm:px-4 py-2.5 space-y-2.5">
      {/* Row 1: Focus / Filter Strip */}
      {mode === 'iqra' && onChangeIqraSectionFilter && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 mr-1 whitespace-nowrap">
            <Filter className="w-3.5 h-3.5 text-emerald-700" />
            <span>Tampilan Kolom:</span>
          </span>
          <button
            type="button"
            onClick={() => onChangeIqraSectionFilter('all')}
            className={`h-8 px-3 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
              iqraSectionFilter === 'all'
                ? 'bg-emerald-800 text-white border-emerald-800'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            Semua (Iqro 1–6 & Al-Qur'an)
          </button>
          {IQRA_SECTIONS.map((sec) => (
            <button
              key={sec.jilid}
              type="button"
              onClick={() => {
                onChangeIqraSectionFilter(sec.jilid);
                if (onChangeSelectedIqraTarget) onChangeSelectedIqraTarget(sec.jilid);
              }}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                Number(iqraSectionFilter) === sec.jilid
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {sec.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              onChangeIqraSectionFilter('alquran');
              if (onChangeSelectedIqraTarget) onChangeSelectedIqraTarget('alquran');
            }}
            className={`h-8 px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
              iqraSectionFilter === 'alquran'
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-white text-teal-800 border-teal-300 hover:bg-teal-50'
            }`}
          >
            Al-Qur'an
          </button>
        </div>
      )}

      {/* Row 2: Rapid Batch Fill Controls */}
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 whitespace-nowrap shrink-0">
          <Zap className="w-4 h-4 text-amber-600" />
          <span>Isian Cepat Nilai:</span>
        </div>

        {/* Target Selector */}
        {mode === 'iqra' ? (
          <select
            value={selectedIqraTarget}
            onChange={(e) => {
              const v = e.target.value;
              const parsed = v === 'all' || v === 'alquran' ? v : (Number(v) as 1 | 2 | 3 | 4 | 5 | 6);
              if (onChangeSelectedIqraTarget) onChangeSelectedIqraTarget(parsed);
            }}
            className="h-9 bg-white border border-slate-300 rounded-lg px-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-600 cursor-pointer"
          >
            <option value={1}>Iqro 1 (3 Aspek)</option>
            <option value={2}>Iqro 2 (3 Aspek)</option>
            <option value={3}>Iqro 3 (3 Aspek)</option>
            <option value={4}>Iqro 4 (4 Aspek)</option>
            <option value={5}>Iqro 5 (9 Aspek)</option>
            <option value={6}>Iqro 6 (6 Aspek)</option>
            <option value="all">Semua Iqro 1–6</option>
            <option value="alquran">Ujian Al-Qur'an (Tajwid/Makhraj/Kelancaran)</option>
          </select>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={selectedTahfizTarget}
              onChange={(e) => {
                if (onChangeSelectedTahfizTarget) {
                  onChangeSelectedTahfizTarget(e.target.value as TahfizQuickTarget);
                }
              }}
              className="h-9 bg-white border border-slate-300 rounded-lg px-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-600 cursor-pointer"
            >
              <option value="juz30">Semua Surat Juz 30 (37 Surat)</option>
              <option value="juz29">Semua Surat Juz 29 (11 Surat)</option>
              <option value="juz28">Semua Surat Juz 28 (9 Surat)</option>
              <option value="juz27">Semua Surat Juz 27 (7 Surat)</option>
              <option value="juz26">Semua Surat Juz 26 (5 Surat)</option>
              <option value="visible">Semua Surat yang Ditampilkan</option>
              <option value="surah">1 Kolom Surat Spesifik</option>
            </select>

            {selectedTahfizTarget === 'surah' && (
              <select
                value={selectedTahfizSurah}
                onChange={(e) => {
                  if (onChangeSelectedTahfizSurah) onChangeSelectedTahfizSurah(Number(e.target.value));
                }}
                className="h-9 bg-white border border-emerald-400 rounded-lg px-2.5 text-xs font-bold text-emerald-900 focus:ring-2 focus:ring-emerald-600 cursor-pointer"
              >
                {TAHFIZ_SPREADSHEET_SURAHS.map((s) => (
                  <option key={s.surahNumber} value={s.surahNumber}>
                    QS. {s.name} (Juz {s.juz})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {/* Quick Preset Score Buttons */}
        <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg p-1">
          {QUICK_SCORE_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setQuickScore(preset)}
              className={`h-7 px-2.5 rounded-md font-mono tabular-nums text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                quickScore === preset
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {preset}
            </button>
          ))}
          <input
            type="text"
            inputMode="numeric"
            value={quickScore}
            onChange={(e) => setQuickScore(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            className="w-12 h-7 text-center font-mono tabular-nums text-xs font-bold bg-slate-50 border border-slate-300 rounded-md text-slate-900 focus:ring-2 focus:ring-emerald-600"
            title="Ketik nilai bebas 0-100"
          />
        </div>

        {/* Mode: Empty vs Overwrite */}
        <label className="inline-flex items-center gap-1.5 h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-700 cursor-pointer select-none whitespace-nowrap">
          <input
            type="checkbox"
            checked={overwriteExisting}
            onChange={(e) => setOverwriteExisting(e.target.checked)}
            className="rounded border-slate-400 text-emerald-700 focus:ring-emerald-600"
          />
          <span>Timpa sel yang sudah terisi</span>
        </label>

        {/* Apply CTA */}
        <button
          type="button"
          onClick={() => handleApplyBatch()}
          className="h-9 inline-flex items-center gap-1.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Check className="w-3.5 h-3.5" />
          <span>
            Terapkan ke {studentCount} Santri ({selectedClass === 'all' ? 'Semua' : selectedClass})
          </span>
        </button>

        {/* Clear Target Cells */}
        <button
          type="button"
          onClick={() => handleApplyBatch('-')}
          className="h-9 inline-flex items-center gap-1 px-3 bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-300 hover:border-rose-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Kosongkan nilai pada target yang dipilih menjadi '-'"
        >
          <Eraser className="w-3.5 h-3.5" />
          <span>Kosongkan</span>
        </button>

        {onSaveAllToReports && (
          <button
            type="button"
            onClick={onSaveAllToReports}
            className="h-9 inline-flex items-center gap-1.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ml-auto"
            title="Simpan semua perubahan matriks ke Rapot resmi"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Simpan ke Rapot</span>
          </button>
        )}
      </div>

      {/* Helpful Micro-Hint */}
      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span>
          {mode === 'iqra'
            ? 'Klik judul jilid (Iqro 1–6) atau tombol "Isi Cepat" di samping nama santri untuk mengisi nilai satu anak sekaligus.'
            : 'Klik judul surat di tabel untuk memilih kolom surat, atau klik "Isi Cepat" di samping nama santri untuk menuntaskan hafalan berurutan.'}
        </span>
        <span aria-hidden="true">·</span>
        <span>Tekan Enter / Panah Atas-Bawah untuk pindah baris otomatis.</span>
      </div>
    </div>
  );
};

interface StudentQuickGradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  student: Student | null;
  mode: 'iqra' | 'tahfiz';
  onApplyStudentIqra: (params: {
    studentId: string;
    upToJilid: 1 | 2 | 3 | 4 | 5 | 6;
    onlySingleJilid: boolean;
    score: string;
    includeAlQuran: boolean;
    statusType: 'naik' | 'tetap';
  }) => void;
  onApplyStudentTahfiz: (params: {
    studentId: string;
    upToSurahNumber: number;
    score: string;
    overwrite: boolean;
  }) => void;
}

export const StudentQuickGradeModal: React.FC<StudentQuickGradeModalProps> = ({
  isOpen,
  onClose,
  student,
  mode,
  onApplyStudentIqra,
  onApplyStudentTahfiz,
}) => {
  const [iqraUpToJilid, setIqraUpToJilid] = useState<1 | 2 | 3 | 4 | 5 | 6>(6);
  const [onlySingleJilid, setOnlySingleJilid] = useState<boolean>(false);
  const [includeAlQuran, setIncludeAlQuran] = useState<boolean>(false);
  const [iqraStatusType, setIqraStatusType] = useState<'naik' | 'tetap'>('naik');
  const [tahfizUpToSurah, setTahfizUpToSurah] = useState<number>(78); // An-Naba' (Full Juz 30)
  const [score, setScore] = useState<string>('90');
  const [overwrite, setOverwrite] = useState<boolean>(false);

  useEffect(() => {
    if (student) {
      const kel = (student.kelompok || '').toUpperCase();
      if (kel === 'ALQ' || kel === '6') setIqraUpToJilid(6);
      else if (kel === '5') setIqraUpToJilid(5);
      else if (kel === '4') setIqraUpToJilid(4);
      else if (kel === '3') setIqraUpToJilid(3);
      else if (kel === '2') setIqraUpToJilid(2);
      else if (kel === '1') setIqraUpToJilid(1);
      setIncludeAlQuran(kel === 'ALQ');
    }
  }, [student]);

  if (!isOpen || !student) return null;

  const cleanScore = (raw: string) => {
    const t = raw.trim();
    if (t === '-' || t === '') return '-';
    const n = parseInt(t, 10);
    if (isNaN(n)) return '90';
    return String(Math.min(100, Math.max(0, n)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalScore = cleanScore(score);
    if (mode === 'iqra') {
      onApplyStudentIqra({
        studentId: student.id,
        upToJilid: iqraUpToJilid,
        onlySingleJilid,
        score: finalScore,
        includeAlQuran,
        statusType: iqraStatusType,
      });
    } else {
      onApplyStudentTahfiz({
        studentId: student.id,
        upToSurahNumber: tahfizUpToSurah,
        score: finalScore,
        overwrite: finalScore === '-' ? true : overwrite,
      });
    }
    onClose();
  };

  // Count how many surahs are from An-Naas (114) down to tahfizUpToSurah
  const tahfizSurahRangeCount = TAHFIZ_SPREADSHEET_SURAHS.filter(
    (s) => s.surahNumber >= tahfizUpToSurah
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-emerald-300">
              {mode === 'iqra' ? "Isian Cepat Nilai Iqro' & Al-Qur'an" : 'Isian Cepat Hafalan Tahfiz'}
            </div>
            <h3 className="text-base font-bold mt-0.5">{student.name}</h3>
            <div className="text-[11px] text-slate-300 mt-0.5">
              NIS {student.nis} · Kelas {student.className} · Kelompok {student.kelompok || '6'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {mode === 'iqra' ? (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-2">
                  Pilih Jilid Iqro' yang Dinilai
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {([1, 2, 3, 4, 5, 6] as const).map((j) => (
                    <button
                      key={j}
                      type="button"
                      onClick={() => setIqraUpToJilid(j)}
                      className={`h-10 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        iqraUpToJilid === j
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      Iqro {j}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="iqraRange"
                    checked={!onlySingleJilid}
                    onChange={() => setOnlySingleJilid(false)}
                    className="text-emerald-700"
                  />
                  <span className="font-semibold text-slate-800">
                    Tuntaskan berurutan Iqro 1 s.d. {iqraUpToJilid}
                  </span>
                </label>
                <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="iqraRange"
                    checked={onlySingleJilid}
                    onChange={() => setOnlySingleJilid(true)}
                    className="text-emerald-700"
                  />
                  <span className="font-semibold text-slate-800">Hanya isi Iqro {iqraUpToJilid} saja</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeAlQuran}
                    onChange={(e) => setIncludeAlQuran(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  <span>Isi juga Nilai Ujian Al-Qur'an</span>
                </label>

                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setIqraStatusType('naik')}
                    className={`h-8 px-2.5 rounded-md text-[11px] font-bold cursor-pointer ${
                      iqraStatusType === 'naik' ? 'bg-emerald-700 text-white' : 'text-slate-700'
                    }`}
                  >
                    Naik Jilid
                  </button>
                  <button
                    type="button"
                    onClick={() => setIqraStatusType('tetap')}
                    className={`h-8 px-2.5 rounded-md text-[11px] font-bold cursor-pointer ${
                      iqraStatusType === 'tetap' ? 'bg-amber-600 text-white' : 'text-slate-700'
                    }`}
                  >
                    Tetap Jilid
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-2">
                  Pintasan Tuntas Juz
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setTahfizUpToSurah(78)}
                    className={`h-10 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      tahfizUpToSurah === 78
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    Penuh Juz 30 (An-Naba')
                  </button>
                  <button
                    type="button"
                    onClick={() => setTahfizUpToSurah(67)}
                    className={`h-10 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      tahfizUpToSurah === 67
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    s.d. Juz 29 (Al-Mulk)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTahfizUpToSurah(58)}
                    className={`h-10 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      tahfizUpToSurah === 58
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    s.d. Juz 28 (Mujadalah)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Atau Pilih Capaian Surat Terakhir (otomatis mengisi dari QS. An-Naas s.d. surat ini)
                </label>
                <select
                  value={tahfizUpToSurah}
                  onChange={(e) => setTahfizUpToSurah(Number(e.target.value))}
                  className="w-full h-10 bg-white border border-slate-300 rounded-xl px-3 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-600 cursor-pointer"
                >
                  {TAHFIZ_SPREADSHEET_SURAHS.map((s) => (
                    <option key={s.surahNumber} value={s.surahNumber}>
                      s.d. QS. {s.name} (Surat ke-{s.surahNumber} · Juz {s.juz})
                    </option>
                  ))}
                </select>
                <div className="text-[11px] text-emerald-800 font-semibold mt-1">
                  Akan mengisi {tahfizSurahRangeCount} surat berurutan (QS. An-Naas s.d. target).
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={overwrite}
                  onChange={(e) => setOverwrite(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700"
                />
                <span>Timpa nilai surat yang sudah terisi sebelumnya</span>
              </label>
            </>
          )}

          {/* Score Picker */}
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-2">
              Pilih Nilai (0–100) atau '-' untuk Kosongkan
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_SCORE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setScore(preset)}
                  className={`h-10 px-3.5 rounded-xl font-mono tabular-nums text-sm font-bold border transition-colors cursor-pointer ${
                    score === preset
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {preset}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setScore('-')}
                className={`h-10 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  score === '-'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white text-rose-700 border-rose-300 hover:bg-rose-50'
                }`}
              >
                Kosongkan (-)
              </button>
              <input
                type="text"
                inputMode="numeric"
                value={score}
                onChange={(e) => setScore(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
                className="w-16 h-10 text-center font-mono tabular-nums text-sm font-bold bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="h-10 px-5 rounded-xl text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Terapkan Nilai</span>
          </button>
        </div>
      </form>
    </div>
  );
};
