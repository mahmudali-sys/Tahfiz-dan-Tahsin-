import React, { useState, useEffect, useMemo } from 'react';
import { Download, Printer, X, FileText, Image as ImageIcon, Upload, RotateCcw, Check, Sparkles, Edit3, Award, BookOpen, CheckCircle2 } from 'lucide-react';
import { StudentReportData, SchoolSettings, ExamResult, IqroStatus, AlQuranExamRecord } from '../types';
import {
  ALAZHAR_TAHSIN_CURRICULUM,
  getTahsinCurriculum,
  getTahfizTableConfig,
  TahfizScopeMode,
  TahfizColumnCell,
  getLetterScore,
  RENTANG_NILAI_STANDARDS,
  getAutomatedTahsinJilidNote,
  getExamResultRows,
  generateAlQuranExamAutoEvaluation,
  getAlQuranCapaianSuratAyat,
} from '../data/alazharReportFormat';
import { IQRO_AMM_JILID_DATA } from '../data/iqroData';
import { generateRapotPDF, isClassWithoutIqro } from '../utils/pdfGenerator';
import { SertifikatTahfizModal } from './SertifikatTahfizModal';
import { readAndCompressLogoFile } from '../utils/imageUtils';

interface RapotPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  reportData: StudentReportData | null;
  settings: SchoolSettings;
  teacherName?: string;
  onUpdateSettings?: (newSettings: SchoolSettings) => void;
  onUpdateReport?: (studentId: string, updatedReport: StudentReportData) => void;
}

export const RapotPreviewModal: React.FC<RapotPreviewModalProps> = ({
  isOpen,
  onClose,
  reportData,
  settings,
  teacherName,
  onUpdateSettings,
  onUpdateReport,
}) => {
  if (!isOpen || !reportData) return null;

  const { student, tahsin, tahfizRecords } = reportData;
  const isWithoutIqro = isClassWithoutIqro(student.className);
  const [startJilid, setStartJilid] = useState<number>(1); // Mulai dari Jilid 1
  const [tahfizScope, setTahfizScope] = useState<TahfizScopeMode>('all'); // Default: Lengkap Juz 30, 29, 28, 27, 26

  // Modal Sertifikat Tahfiz & Logo State
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);
  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);
  const [schoolLogoDraft, setSchoolLogoDraft] = useState<string>(settings.schoolLogo || '');
  const [foundationLogoDraft, setFoundationLogoDraft] = useState<string>(settings.foundationLogo || '');
  const [logoSaveSuccess, setLogoSaveSuccess] = useState(false);

  // Modal Edit Hasil Ujian & Catatan Evaluasi Jilid Iqro' & Ujian Al-Qur'an
  const [isExamModalOpen, setIsExamModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'alquran' | 'exams' | 'iqro'>('alquran');
  const [examSaveSuccess, setExamSaveSuccess] = useState(false);
  const examRows = getExamResultRows(reportData);
  const [examDrafts, setExamDrafts] = useState<Array<{ name: string; score: number; notes: string }>>(() => {
    return examRows.map((r) => ({ name: r.subject, score: r.score, notes: r.notes }));
  });

  // State untuk Ujian Al-Qur'an (Tajwid, Makhorijul Huruf, Kelancaran)
  const initialAlQuranDraft = useMemo(() => {
    const existing = reportData.tahsin.alQuranExam;
    const tajwid = existing?.tajwidScore ?? (reportData.tahsin.ahkamutTajwid || 94);
    const makhraj = existing?.makhrajScore ?? (reportData.tahsin.makharijulHuruf || 93);
    const kelancaran = existing?.kelancaranScore ?? (reportData.tahsin.fashahahTartil || 95);
    const defaultCapaian = getAlQuranCapaianSuratAyat(reportData.student, reportData.tahsin, reportData.tahfizRecords);
    const surah = existing?.surahUjian && !existing.surahUjian.includes("Al-A'la s.d. An-Nas") && (existing.surahUjian.includes(':') || existing.surahUjian.includes('QS.'))
      ? existing.surahUjian
      : defaultCapaian;
    const custom = existing?.customNotes || '';
    const autoNotes = existing?.autoEvaluation || generateAlQuranExamAutoEvaluation({
      tajwidScore: tajwid,
      makhrajScore: makhraj,
      kelancaranScore: kelancaran,
      studentName: reportData.student?.name,
      customNotes: custom,
      surahUjian: surah,
    });
    return {
      tajwidScore: tajwid,
      makhrajScore: makhraj,
      kelancaranScore: kelancaran,
      surahUjian: surah,
      customNotes: custom,
      autoEvaluation: autoNotes,
      status: existing?.status || 'Lulus',
    };
  }, [reportData]);

  const [alQuranDraft, setAlQuranDraft] = useState(initialAlQuranDraft);

  // State untuk Evaluasi Jilid Iqro' 1 s.d. 6
  const initialJilidDrafts = useMemo(() => {
    const list: Array<{ jilid: number; title: string; score: number; status: IqroStatus; notes: string }> = [];
    [1, 2, 3, 4, 5, 6].forEach((j) => {
      const hist = reportData?.tahsin?.jilidHistory?.[j as any];
      const curScore = hist?.score || (j <= (reportData?.tahsin?.jilid || 6) ? 92 : 88);
      const autoNote = getAutomatedTahsinJilidNote(j, curScore, reportData?.student?.name, hist?.notes);
      list.push({
        jilid: j,
        title: IQRO_AMM_JILID_DATA[j as any]?.title || `Iqro' Jilid ${j}`,
        score: curScore,
        status: (hist?.status as IqroStatus) || (j < (reportData?.tahsin?.jilid || 6) ? 'Lulus (Naik Jilid)' : 'Sedang Ditempuh'),
        notes: hist?.notes || autoNote,
      });
    });
    return list;
  }, [reportData]);

  const [jilidDrafts, setJilidDrafts] = useState(initialJilidDrafts);

  useEffect(() => {
    if (reportData) {
      const rows = getExamResultRows(reportData);
      setExamDrafts(rows.map((r) => ({ name: r.subject, score: r.score, notes: r.notes })));
      setJilidDrafts(initialJilidDrafts);
      setAlQuranDraft(initialAlQuranDraft);
    }
  }, [reportData, isOpen, initialJilidDrafts, initialAlQuranDraft]);

  const handleSaveExams = () => {
    if (!reportData) return;

    // Simpan juga pembaruan evaluasi per Jilid Iqro'
    const updatedJilidHistory: any = { ...(reportData.tahsin?.jilidHistory || {}) };
    jilidDrafts.forEach((jd) => {
      updatedJilidHistory[jd.jilid] = {
        jilid: jd.jilid,
        status: jd.status,
        score: jd.score,
        predicate: jd.score >= 91 ? 'Mumtaz' : jd.score >= 81 ? 'Jayyid Jiddan' : jd.score >= 71 ? 'Jayyid' : 'Maqbul',
        completedHalaman: jd.jilid < (reportData.tahsin?.jilid || 6) ? 30 : reportData.tahsin?.halaman || 15,
        notes: jd.notes,
      };
    });

    // Simpan juga pembaruan evaluasi Ujian Al-Qur'an (Tajwid, Makhorijul Huruf, Kelancaran)
    const alqAvg = Math.round((alQuranDraft.tajwidScore + alQuranDraft.makhrajScore + alQuranDraft.kelancaranScore) / 3);
    const liveAutoNotes = generateAlQuranExamAutoEvaluation({
      tajwidScore: alQuranDraft.tajwidScore,
      makhrajScore: alQuranDraft.makhrajScore,
      kelancaranScore: alQuranDraft.kelancaranScore,
      studentName: reportData.student?.name,
      customNotes: alQuranDraft.customNotes,
      surahUjian: alQuranDraft.surahUjian,
    });

    const updatedAlQuranExam: AlQuranExamRecord = {
      tajwidScore: alQuranDraft.tajwidScore,
      makhrajScore: alQuranDraft.makhrajScore,
      kelancaranScore: alQuranDraft.kelancaranScore,
      averageScore: alqAvg,
      letterGrade: getLetterScore(alqAvg),
      predicate: (['Mumtaz', 'Jayyid Jiddan', 'Jayyid', 'Maqbul'].includes(alQuranDraft.status) ? alQuranDraft.status : (alqAvg >= 91 ? 'Mumtaz' : alqAvg >= 81 ? 'Jayyid Jiddan' : alqAvg >= 71 ? 'Jayyid' : 'Maqbul')) as any,
      status: alQuranDraft.status as any,
      autoEvaluation: liveAutoNotes,
      customNotes: alQuranDraft.customNotes,
      surahUjian: alQuranDraft.surahUjian,
      date: new Date().toISOString().split('T')[0],
      examinerName: teacherName || settings.coordinatorName || 'Ustadz Pembimbing',
    };

    // Sinkronkan juga ke examDrafts baris 2 (Tahsin) jika belum ada custom text
    const updatedExamResults: ExamResult[] = examDrafts.map((d, idx) => {
      let scoreVal = d.score;
      let noteVal = d.notes;
      if (idx === 1) {
        scoreVal = alqAvg;
        if (!d.notes || d.notes.trim().length === 0 || d.notes.includes('Ujian Al-Qur\'an')) {
          noteVal = liveAutoNotes;
        }
      }
      return {
        id: `exam-${idx + 1}`,
        name: d.name,
        score: scoreVal,
        letterGrade: getLetterScore(scoreVal),
        predicate: scoreVal >= 91 ? 'Mumtaz' : scoreVal >= 81 ? 'Jayyid Jiddan' : scoreVal >= 71 ? 'Jayyid' : scoreVal >= 61 ? 'Maqbul' : 'Rasib',
        notes: noteVal,
        examinerName: teacherName || settings.coordinatorName || 'Ustadz Pembimbing',
      };
    });

    const updatedReport: StudentReportData = {
      ...reportData,
      examResults: updatedExamResults,
      tahsin: {
        ...reportData.tahsin,
        jilidHistory: updatedJilidHistory,
        alQuranExam: updatedAlQuranExam,
        // Backward compatibility
        ahkamutTajwid: alQuranDraft.tajwidScore,
        makharijulHuruf: alQuranDraft.makhrajScore,
        fashahahTartil: alQuranDraft.kelancaranScore,
      },
    };

    if (onUpdateReport) {
      onUpdateReport(reportData.student.id, updatedReport);
    }
    try {
      const saved = localStorage.getItem('smpia9_reports_v1');
      const allReps = saved ? JSON.parse(saved) : {};
      allReps[reportData.student.id] = updatedReport;
      localStorage.setItem('smpia9_reports_v1', JSON.stringify(allReps));
    } catch {}

    setExamSaveSuccess(true);
    setTimeout(() => {
      setExamSaveSuccess(false);
      setIsExamModalOpen(false);
    }, 700);
  };

  useEffect(() => {
    setSchoolLogoDraft(settings.schoolLogo || '');
    setFoundationLogoDraft(settings.foundationLogo || '');
  }, [settings.schoolLogo, settings.foundationLogo, isOpen]);

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'school' | 'foundation') => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndCompressLogoFile(file);
      if (target === 'school') {
        setSchoolLogoDraft(dataUrl);
      } else {
        setFoundationLogoDraft(dataUrl);
      }
    } catch {}
  };

  const handleSaveLogos = () => {
    const updated: SchoolSettings = {
      ...settings,
      schoolLogo: schoolLogoDraft || undefined,
      foundationLogo: foundationLogoDraft || undefined,
    };
    if (onUpdateSettings) {
      onUpdateSettings(updated);
    }
    try {
      localStorage.setItem('SMPIA9_SCHOOL_SETTINGS', JSON.stringify(updated));
      window.dispatchEvent(new Event('storage'));
    } catch {}
    setLogoSaveSuccess(true);
    setTimeout(() => {
      setLogoSaveSuccess(false);
      setIsLogoModalOpen(false);
    }, 700);
  };

  const handleResetLogos = () => {
    setSchoolLogoDraft('');
    setFoundationLogoDraft('');
  };

  const displayedCurriculum = getTahsinCurriculum(startJilid);
  const totalTahsinAspects = displayedCurriculum.reduce((acc, g) => acc + g.aspects.length, 0);

  const tahfizConfig = getTahfizTableConfig(tahfizScope);

  const handleDownloadPDF = () => {
    generateRapotPDF(reportData, settings, teacherName, startJilid, tahfizScope);
  };

  const handlePrint = () => {
    window.print();
  };

  // Helper untuk mencari nilai surah
  const findSurahScore = (surahNumber: number, surahName: string) => {
    const normName = surahName.toLowerCase().replace(/[^a-z]/g, '');
    const rec = tahfizRecords.find(
      (r) => r.surahNumber === surahNumber || r.surahName.toLowerCase().replace(/[^a-z]/g, '') === normName
    );
    if (rec && rec.gradeScore > 0) {
      return {
        nilai: rec.gradeScore.toString(),
        ket: getLetterScore(rec.gradeScore),
      };
    }
    return { nilai: '-', ket: '-' };
  };

  const renderTahfizCell = (cell: TahfizColumnCell | undefined) => {
    if (!cell || cell.type === 'empty') {
      return (
        <React.Fragment>
          <td className="border border-black py-0.5 px-1 text-center font-mono"></td>
          <td className="border border-black py-0.5 px-1 text-left"></td>
          <td className="border border-black py-0.5 px-1 text-center"></td>
          <td className="border border-black py-0.5 px-1 text-center font-semibold"></td>
        </React.Fragment>
      );
    }
    if (cell.type === 'banner') {
      return (
        <td
          colSpan={4}
          className="border border-black py-0.5 px-1 text-center font-bold bg-slate-100 text-black tracking-wider"
        >
          {cell.label}
        </td>
      );
    }
    const s = cell.item!;
    const sc = findSurahScore(s.surahNumber, s.name);
    return (
      <React.Fragment>
        <td className="border border-black py-0.5 px-1 text-center font-mono">{s.no}</td>
        <td className="border border-black py-0.5 px-1 text-left truncate max-w-[95px]">{s.name}</td>
        <td className="border border-black py-0.5 px-1 text-center">{sc.nilai}</td>
        <td className="border border-black py-0.5 px-1 text-center font-semibold">{sc.ket}</td>
      </React.Fragment>
    );
  };

  const coordinatorName = settings.coordinatorName || teacherName || 'Mahmud Ali Yafi, S.S, M.Pd.I.';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[96vh]">
        {/* Action Header */}
        <div className="bg-slate-900 text-white px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 no-print border-b border-slate-800">
          <div className="flex items-center space-x-2">
            <FileText className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-sm sm:text-base">
              Format Rapot Resmi 1 Lembar (Kertas A4) — SMP Islam Al Azhar 9
            </h3>
            <span className="bg-emerald-800 text-emerald-100 text-xs px-2.5 py-0.5 rounded-full font-medium">
              {student.className}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 bg-slate-800 text-emerald-300 text-xs px-2.5 py-0.5 rounded-full border border-slate-700 font-semibold" title="Ukuran Kertas Standar: A4 (210 x 297 mm)">
              <span>📄 A4 (210 × 297 mm)</span>
            </span>
          </div>

          <div className="flex items-center space-x-2">
            {/* Opsi Jilid Awal: Hanya untuk kelas yang menggunakan kurikulum Iqro' AMM (Bukan 8C/9C) */}
            {!isWithoutIqro && (
              <div className="inline-flex items-center bg-slate-800 p-0.5 rounded-lg text-xs border border-slate-700">
                <button
                  type="button"
                  onClick={() => setStartJilid(1)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                    startJilid === 1
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  title="Mulai kurikulum Tahsin dari Jilid 1 (Lengkap 1-6)"
                >
                  Mulai Jilid 1
                </button>
                <button
                  type="button"
                  onClick={() => setStartJilid(3)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                    startJilid === 3
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  title="Mulai kurikulum Tahsin dari Jilid 3 (Lanjutan 3-6)"
                >
                  Mulai Jilid 3
                </button>
              </div>
            )}

            {/* Opsi Cakupan Tahfiz: Default Juz 30 s.d 26 */}
            <div className="inline-flex items-center bg-slate-800 p-0.5 rounded-lg text-xs border border-slate-700">
              <button
                type="button"
                onClick={() => setTahfizScope('all')}
                className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                  tahfizScope === 'all'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
                title="Tampilkan seluruh Juz 30, 29, 28, 27, 26"
              >
                Juz 30–26 (Lengkap)
              </button>
              <button
                type="button"
                onClick={() => setTahfizScope('juz30_28')}
                className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                  tahfizScope === 'juz30_28'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
                title="Tampilkan Juz 30, 29, 28"
              >
                Juz 30–28
              </button>
              <button
                type="button"
                onClick={() => setTahfizScope('juz29_26')}
                className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                  tahfizScope === 'juz29_26'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
                title="Tampilkan Juz 29, 28, 27, 26"
              >
                Juz 29–26
              </button>
            </div>

            {/* Tombol Sertifikat Tahfiz Per Juz Resmi */}
            <button
              type="button"
              onClick={() => setIsCertModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-bold rounded-lg shadow-sm transition-all cursor-pointer border border-amber-400/60"
              title="Buka dan cetak Syahadah / Sertifikat Kelulusan Tahfiz Per Juz (Kertas A4 Landscape Resmi)"
            >
              <Award className="w-4 h-4 text-slate-950" />
              <span>Sertifikat Tahfiz Juz</span>
            </button>

            {/* Tombol Ganti Logo Sekolah & Yayasan */}
            <button
              type="button"
              onClick={() => setIsLogoModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg transition-colors cursor-pointer border border-slate-700"
              title="Ganti logo sekolah dan logo yayasan pada lembar rapot"
            >
              <ImageIcon className="w-4 h-4 text-amber-400" />
              <span>Logo</span>
            </button>

            {/* Tombol Edit Nilai & Catatan Evaluasi Ujian */}
            <button
              type="button"
              onClick={() => setIsExamModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
              title="Ubah nilai dan catatan evaluasi hasil ujian rapot santri"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Ujian</span>
            </button>

            <button
              onClick={handleDownloadPDF}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
              title="Unduh file dokumen Rapot format PDF ukuran kertas A4 (1 Lembar Pas)"
            >
              <Download className="w-4 h-4" />
              <span>Unduh PDF</span>
            </button>
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer border border-slate-700"
              title="Cetak langsung rapot dengan format kertas A4"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak (A4)</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sheet Container: A4 1 Lembar Persis Contoh */}
        <div className="flex-1 overflow-y-auto p-2 sm:p-4 bg-slate-200/80 flex justify-center">
          <div
            id="official-rapot-sheet"
            className="w-full max-w-[760px] bg-white p-5 sm:p-6 shadow-xl text-black font-sans leading-tight print:p-0 print:shadow-none print:max-w-none printable-rapot"
          >
            {/* TOP HEADER: LOGOS + TITLE */}
            <div className="relative pb-1.5 mb-2.5">
              {/* Baris Logo Kiri, Judul Tengah, dan Logo Kanan (Agak di tengah & Diperbesar) */}
              <div className="flex items-center justify-between px-6 sm:px-12 md:px-16 gap-3">
                {/* Logo Kiri: Sekolah (Dapat Diubah) */}
                <div
                  onClick={() => setIsLogoModalOpen(true)}
                  className="w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center shrink-0 cursor-pointer group relative"
                  title="Klik untuk mengubah Logo Sekolah pada rapot"
                >
                  {settings.schoolLogo ? (
                    <img
                      src={settings.schoolLogo}
                      alt="Logo Sekolah"
                      className="w-16 h-16 sm:w-20 sm:h-20 object-contain rounded-full border border-slate-300 shadow-sm bg-white p-0.5 group-hover:ring-2 group-hover:ring-amber-500 transition-all"
                    />
                  ) : (
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#006699] flex items-center justify-center border-2 border-white shadow-sm p-1.5 group-hover:ring-2 group-hover:ring-amber-500 transition-all">
                      <div className="w-full h-full rounded-full border border-white flex flex-col items-center justify-center text-white">
                        <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-tighter">AL-AZHAR</span>
                        <div className="w-2.5 h-2.5 rounded-full bg-amber-400 mt-1"></div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Teks Judul Tengah */}
                <div className="text-center flex-1 px-1">
                  <h1 className="text-[12.5px] sm:text-[14px] font-bold tracking-tight text-black uppercase leading-snug">
                    LAPORAN HASIL BELAJAR TAHFIZ DAN TAHSIN
                  </h1>
                  <h2 className="text-[13.5px] sm:text-[15px] font-bold text-black uppercase tracking-tight mt-0.5 leading-snug">
                    {settings.schoolName || 'SMP ISLAM AL AZHAR 9 BEKASI'}
                  </h2>
                  <h3 className="text-[11.5px] sm:text-[12.5px] font-bold text-black uppercase mt-0.5 leading-snug">
                    TAHUN PELAJARAN {settings.academicYear || '2025/2026'}
                  </h3>
                </div>

                {/* Logo Kanan: Yayasan (Dapat Diubah) */}
                <div
                  onClick={() => setIsLogoModalOpen(true)}
                  className="w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center shrink-0 cursor-pointer group relative"
                  title="Klik untuk mengubah Logo Yayasan pada rapot"
                >
                  {settings.foundationLogo ? (
                    <img
                      src={settings.foundationLogo}
                      alt="Logo Yayasan"
                      className="w-16 h-16 sm:w-20 sm:h-20 object-contain rounded-full border border-slate-300 shadow-sm bg-white p-0.5 group-hover:ring-2 group-hover:ring-amber-500 transition-all"
                    />
                  ) : (
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#008040] flex items-center justify-center border-2 border-white shadow-sm p-1.5 group-hover:ring-2 group-hover:ring-amber-500 transition-all">
                      <div className="w-full h-full rounded-full border border-white flex flex-col items-center justify-center text-white">
                        <span className="text-[9px] sm:text-[9.5px] font-bold uppercase tracking-tighter">YPIA</span>
                        <div className="w-3 h-2.5 rounded-t-full bg-white mt-1"></div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* IDENTITAS SISWA: 2 KOLOM RAPI & SEIMBANG (DITARIK KE KANAN & CENTER) */}
            <div className="flex items-center justify-between text-[10px] sm:text-[11px] mb-2.5 pb-1 px-1 border-b border-transparent">
              <div className="space-y-0.5">
                <div className="flex items-center">
                  <span className="w-32 sm:w-36 font-semibold text-black">Nama Peserta Didik</span>
                  <span className="font-normal text-black">: {student.name}</span>
                </div>
                <div className="flex items-center">
                  <span className="w-32 sm:w-36 font-semibold text-black">Nomor Induk Siswa</span>
                  <span className="font-normal text-black">: {student.nis}</span>
                </div>
              </div>
              <div className="space-y-0.5 min-w-[160px] sm:min-w-[190px] text-left">
                <div className="flex items-center">
                  <span className="w-20 sm:w-22 font-semibold text-black">Kelas</span>
                  <span className="font-normal text-black">: {student.className}</span>
                </div>
                <div className="flex items-center">
                  <span className="w-20 sm:w-22 font-semibold text-black">Semester</span>
                  <span className="font-normal text-black">: {settings.semester || 'I (Satu)'}</span>
                </div>
              </div>
            </div>

            {/* A. MATERI PELAJARAN */}
            <div className="text-[10.5px] sm:text-[11.5px] font-bold text-black mb-0.5">
              A. Materi Pelajaran
            </div>

            {!isWithoutIqro ? (
              <>
                {/* 1. TAHSIN */}
                <div className="text-[10.5px] sm:text-[11.5px] font-bold text-black mb-1 ml-1 flex items-center justify-between">
                  <span>1. Tahsin (Evaluasi Capaian Pembelajaran Metode Iqro' AMM Yogyakarta)</span>
                </div>

                {/* TABEL TAHSIN (LENGKAP EVALUASI PER JILID IQRO' & UJIAN AL-QUR'AN) */}
                <div className="overflow-x-auto mb-2.5">
                  <table className="w-full border-collapse border border-black text-[9px] sm:text-[9.5px]">
                    <thead>
                      <tr className="bg-white">
                        <th rowSpan={2} className="border border-black py-0.5 px-0.5 text-center font-bold w-5">
                          No
                        </th>
                        <th rowSpan={2} className="border border-black py-0.5 px-1 text-center font-bold w-14">
                          Mata Pelajaran
                        </th>
                        <th rowSpan={2} className="border border-black py-0.5 px-1 text-center font-bold w-14">
                          Jilid / Tingkat
                        </th>
                        <th colSpan={3} className="border border-black py-0.5 px-1 text-center font-bold">
                          Aspek Penilaian
                        </th>
                        <th rowSpan={2} className="border border-black py-0.5 px-1 text-center font-bold w-26">
                          Keterangan Kenaikan Jilid
                        </th>
                        <th rowSpan={2} className="border border-black py-0.5 px-1.5 text-center font-bold">
                          Hasil Evaluasi Tahsin (Iqro' & Ujian Al-Qur'an)
                        </th>
                      </tr>
                      <tr className="bg-white">
                        <th className="border border-black py-0.5 px-1 text-center font-bold">Materi Pokok (Iqro' & Al-Qur'an)</th>
                        <th className="border border-black py-0.5 px-0.5 text-center font-bold w-8">Angka</th>
                        <th className="border border-black py-0.5 px-0.5 text-center font-bold w-8">Huruf</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedCurriculum.flatMap((group, gIdx) => {
                        const isFirstGroup = gIdx === 0;
                        const isAlQuranGroup = group.jilid === 7 || group.jilidLabel === "Al-Qur'an";

                        // Ambil nilai untuk Ujian Al-Qur'an atau Jilid Iqro'
                        let jilidAutoNote = '';
                        const jHist = tahsin.jilidHistory?.[group.jilid as any];
                        let groupKeterangan =
                          jHist?.keterangan && jHist.keterangan.trim().length > 0
                            ? jHist.keterangan.trim()
                            : jHist?.status === 'Perlu Pengulangan'
                            ? `TETAP DI JILID ${group.jilid}`
                            : group.keterangan;

                        if (isAlQuranGroup) {
                          const alq = tahsin.alQuranExam;
                          const tScore = alq?.tajwidScore ?? 94;
                          const mScore = alq?.makhrajScore ?? 93;
                          const kScore = alq?.kelancaranScore ?? 95;
                          const capaianSuratAyat = getAlQuranCapaianSuratAyat(student, tahsin, tahfizRecords);
                          groupKeterangan = capaianSuratAyat;
                          jilidAutoNote = alq?.autoEvaluation || generateAlQuranExamAutoEvaluation({
                            tajwidScore: tScore,
                            makhrajScore: mScore,
                            kelancaranScore: kScore,
                            studentName: student.name,
                            customNotes: alq?.customNotes,
                            surahUjian: capaianSuratAyat,
                          });
                        } else {
                          // Hitung nilai rata-rata guru pada jilid ini untuk menghasilkan catatan otomatis
                          const jilidScores = group.aspects.map((aspect) => {
                            let sc = aspect.defaultScore;
                            if (tahsin.aspects && tahsin.aspects.length > 0) {
                              const found = tahsin.aspects.find(
                                (a) => a.key === aspect.id || a.name.toLowerCase().includes(aspect.name.toLowerCase().slice(0, 10))
                              );
                              if (found) sc = found.score;
                              else if (tahsin.jilidHistory && tahsin.jilidHistory[group.jilid as any]?.score) {
                                sc = tahsin.jilidHistory[group.jilid as any].score;
                              }
                            } else if (tahsin.jilidHistory && tahsin.jilidHistory[group.jilid as any]?.score) {
                              sc = tahsin.jilidHistory[group.jilid as any].score;
                            }
                            return sc;
                          });
                          const avgJilidScore = Math.round(jilidScores.reduce((a, b) => a + b, 0) / jilidScores.length);
                          jilidAutoNote = getAutomatedTahsinJilidNote(
                            group.jilid,
                            avgJilidScore,
                            student.name,
                            tahsin.jilidHistory?.[group.jilid as any]?.notes
                          );
                        }

                        return group.aspects.map((aspect, aIdx) => {
                          const isFirstOfGroup = aIdx === 0;

                          // Lookup nilai spesifik
                          let scoreVal = aspect.defaultScore;
                          if (isAlQuranGroup) {
                            const alq = tahsin.alQuranExam;
                            if (aspect.id === 'alq_tajwid') scoreVal = alq?.tajwidScore ?? 94;
                            else if (aspect.id === 'alq_makhraj') scoreVal = alq?.makhrajScore ?? 93;
                            else if (aspect.id === 'alq_kelancaran') scoreVal = alq?.kelancaranScore ?? 95;
                          } else if (tahsin.aspects && tahsin.aspects.length > 0) {
                            const found = tahsin.aspects.find(
                              (a) => a.key === aspect.id || a.name.toLowerCase().includes(aspect.name.toLowerCase().slice(0, 10))
                            );
                            if (found) scoreVal = found.score;
                            else if (tahsin.jilidHistory && tahsin.jilidHistory[group.jilid as any]?.score) {
                              scoreVal = tahsin.jilidHistory[group.jilid as any].score;
                            }
                          } else if (tahsin.jilidHistory && tahsin.jilidHistory[group.jilid as any]?.score) {
                            scoreVal = tahsin.jilidHistory[group.jilid as any].score;
                          }

                          const letterVal = getLetterScore(scoreVal);

                          return (
                            <tr key={aspect.id} className={isAlQuranGroup ? "bg-emerald-50/30 hover:bg-emerald-50/60" : "hover:bg-slate-50/50"}>
                              {isFirstGroup && isFirstOfGroup && (
                                <td
                                  rowSpan={totalTahsinAspects}
                                  className="border border-black text-center font-bold align-middle py-0.5 px-0.5"
                                >
                                  1
                                </td>
                              )}
                              {isFirstGroup && isFirstOfGroup && (
                                <td
                                  rowSpan={totalTahsinAspects}
                                  className="border border-black text-center font-bold align-middle py-0.5 px-1"
                                >
                                  Tahsin
                                </td>
                              )}
                              {isFirstOfGroup && (
                                <td
                                  rowSpan={group.aspects.length}
                                  className={`border border-black text-center font-bold align-middle py-0.5 px-0.5 text-[8.5px] sm:text-[9px] ${
                                    isAlQuranGroup ? 'bg-emerald-100/60 text-emerald-950 font-black' : ''
                                  }`}
                                >
                                  {isAlQuranGroup ? "Al-Qur'an" : `Iqro' ${group.jilid}`}
                                </td>
                              )}
                              <td className="border border-black py-0.5 px-1.5 text-left leading-tight">
                                {isAlQuranGroup ? (
                                  <span className="font-semibold text-slate-900">{aspect.name}</span>
                                ) : (
                                  aspect.name
                                )}
                              </td>
                              <td className="border border-black py-0.5 px-0.5 text-center font-mono font-semibold">
                                {scoreVal}
                              </td>
                              <td className="border border-black py-0.5 px-0.5 text-center font-bold">
                                {letterVal}
                              </td>
                              {isFirstOfGroup && (
                                <td
                                  rowSpan={group.aspects.length}
                                  className={`border border-black text-center font-bold align-middle py-0.5 px-1 text-[8px] sm:text-[8.5px] ${
                                    isAlQuranGroup ? 'bg-emerald-100/50 text-emerald-900' : ''
                                  }`}
                                >
                                  {groupKeterangan}
                                </td>
                              )}
                              {isFirstOfGroup && (
                                <td
                                  rowSpan={group.aspects.length}
                                  className={`border border-black text-left align-middle py-0.5 px-1.5 text-[7.5px] sm:text-[8px] leading-snug italic text-slate-800 ${
                                    isAlQuranGroup ? 'bg-emerald-50/40 text-emerald-950 font-medium' : ''
                                  }`}
                                >
                                  {jilidAutoNote}
                                </td>
                              )}
                            </tr>
                          );
                        });
                      })}
                    </tbody>
                  </table>
                </div>

                {/* 2. TAHFIZ */}
                <div className="text-[10.5px] sm:text-[11.5px] font-bold text-black mb-1 ml-1">
                  2. Tahfiz
                </div>
              </>
            ) : (
              /* KHUSUS KELAS 8C DAN 9C: TIDAK MEMAKAI KOLOM TAHSIN DARI BUKU IQRO' AMM YOGYAKARTA */
              <div className="text-[10.5px] sm:text-[11.5px] font-bold text-black mb-1.5 ml-1 flex items-center justify-between">
                <span>Tahfiz Al-Qur'an</span>
                <span className="text-[9px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-300">
                  Khusus Kelas {student.className}: Kurikulum Tahfiz Al-Qur'an (Bebas Kolom Tahsin Iqro' AMM)
                </span>
              </div>
            )}

            {/* TABEL TAHFIZ (3 KOLOM BERDAMPINGAN SECARA PARALEL) */}
            <div className="overflow-x-auto mb-2.5">
              <table className="w-full border-collapse border border-black text-[8px] sm:text-[8.5px]">
                <thead>
                  <tr className="bg-white">
                    <th colSpan={4} className="border border-black py-0.5 px-1 text-center font-bold">
                      {tahfizConfig.headerTitles[0]}
                    </th>
                    <th colSpan={4} className="border border-black py-0.5 px-1 text-center font-bold">
                      {tahfizConfig.headerTitles[1]}
                    </th>
                    <th colSpan={4} className="border border-black py-0.5 px-1 text-center font-bold">
                      {tahfizConfig.headerTitles[2]}
                    </th>
                  </tr>
                  <tr className="bg-white">
                    {/* Blok 1 */}
                    <th className="border border-black py-0.5 px-1 text-center font-bold w-5">No</th>
                    <th className="border border-black py-0.5 px-1 text-center font-bold">Surat</th>
                    <th className="border border-black py-0.5 px-1 text-center font-bold w-8">Nilai</th>
                    <th className="border border-black py-0.5 px-1 text-center font-bold w-8">Ket</th>
                    {/* Blok 2 */}
                    <th className="border border-black py-0.5 px-1 text-center font-bold w-5">No</th>
                    <th className="border border-black py-0.5 px-1 text-center font-bold">Surat</th>
                    <th className="border border-black py-0.5 px-1 text-center font-bold w-8">Nilai</th>
                    <th className="border border-black py-0.5 px-1 text-center font-bold w-8">Ket</th>
                    {/* Blok 3 */}
                    <th className="border border-black py-0.5 px-1 text-center font-bold w-5">No</th>
                    <th className="border border-black py-0.5 px-1 text-center font-bold">Surat</th>
                    <th className="border border-black py-0.5 px-1 text-center font-bold w-8">Nilai</th>
                    <th className="border border-black py-0.5 px-1 text-center font-bold w-8">Ket</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: tahfizConfig.rowCount }).map((_, r) => (
                    <tr key={r} className="hover:bg-slate-50/40">
                      {renderTahfizCell(tahfizConfig.col1[r])}
                      {renderTahfizCell(tahfizConfig.col2[r])}
                      {renderTahfizCell(tahfizConfig.col3[r])}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* B. HASIL UJIAN (Dengan Kolom Nilai & Catatan Evaluasi Sesuai Permintaan) */}
            <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold text-black mb-1">
              <span>B. Hasil Ujian & Evaluasi Akhir</span>
              <button
                type="button"
                onClick={() => setIsExamModalOpen(true)}
                className="no-print text-[9px] font-semibold text-emerald-700 hover:text-emerald-900 flex items-center gap-1 cursor-pointer bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 hover:bg-emerald-100 transition-colors"
                title="Klik untuk mengubah nilai ujian dan catatan evaluasi"
              >
                <Edit3 className="w-3 h-3" />
                <span>Ubah Hasil Ujian & Evaluasi Iqro'</span>
              </button>
            </div>

            {/* TABEL HASIL UJIAN */}
            <div className="overflow-x-auto mb-2.5">
              <table className="w-full border-collapse border border-black text-[8px] sm:text-[8.5px]">
                <thead>
                  <tr className="bg-white">
                    <th rowSpan={2} className="border border-black py-0.5 px-1 text-center font-bold w-5">
                      No
                    </th>
                    <th rowSpan={2} className="border border-black py-0.5 px-2 text-center font-bold w-52 sm:w-60">
                      Materi / Jenis Ujian
                    </th>
                    <th colSpan={3} className="border border-black py-0.5 px-1 text-center font-bold">
                      Hasil Nilai Ujian
                    </th>
                    <th rowSpan={2} className="border border-black py-0.5 px-2 text-center font-bold">
                      Catatan Evaluasi Penguji
                    </th>
                  </tr>
                  <tr className="bg-white">
                    <th className="border border-black py-0.5 px-0.5 text-center font-bold w-8">Angka</th>
                    <th className="border border-black py-0.5 px-0.5 text-center font-bold w-8">Huruf</th>
                    <th className="border border-black py-0.5 px-1 text-center font-bold w-16">Predikat</th>
                  </tr>
                </thead>
                <tbody>
                  {examRows.map((row) => (
                    <tr key={row.no} className="hover:bg-slate-50/50">
                      <td className="border border-black py-0.5 px-1 text-center font-bold font-mono">
                        {row.no}
                      </td>
                      <td className="border border-black py-0.5 px-2 text-left font-semibold">
                        {row.subject}
                      </td>
                      <td className="border border-black py-0.5 px-0.5 text-center font-mono font-bold">
                        {row.score}
                      </td>
                      <td className="border border-black py-0.5 px-0.5 text-center font-bold">
                        {row.letterGrade}
                      </td>
                      <td className="border border-black py-0.5 px-1 text-center text-[7.5px] sm:text-[8px] font-semibold">
                        {row.predicate}
                      </td>
                      <td className="border border-black py-0.5 px-2 text-left text-[7.5px] sm:text-[8px] italic text-slate-800 leading-snug">
                        {row.notes}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* FOOTER: RENTANG NILAI & TANDA TANGAN RESMI 3 KOLOM */}
            <div className="pt-1.5 space-y-2">
              {/* Rentang Nilai */}
              <div>
                <div className="text-[9.5px] font-bold uppercase mb-0.5">
                  RENTANG NILAI
                </div>
                <div className="space-y-0.5 text-[8.5px] sm:text-[9px]">
                  {RENTANG_NILAI_STANDARDS.map((r) => (
                    <div key={r.letter} className="flex">
                      <span className="w-18 font-bold">{r.letter} ({r.range})</span>
                      <span className="w-22">: {r.pred}</span>
                      <span className="text-slate-700">: {r.desc}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3 Kolom Tanda Tangan: Orang Tua, Koordinator Tahfiz, Kepala Sekolah */}
              <div className="grid grid-cols-3 gap-2 text-center text-[9px] sm:text-[9.5px] pt-1 border-t border-slate-200">
                {/* Kolom 1: Orang Tua */}
                <div className="flex flex-col justify-between h-20">
                  <div className="font-bold">Orang Tua/Wali,</div>
                  <div>(____________________________)</div>
                </div>

                {/* Kolom 2: Koordinator Tahfiz */}
                <div className="flex flex-col justify-between h-20">
                  <div className="font-bold">{settings.coordinatorTitle || 'Koordinator Tahfiz,'}</div>
                  <div className="font-bold underline">{coordinatorName}</div>
                </div>

                {/* Kolom 3: Kepala SMP Islam Al Azhar 9 */}
                <div className="flex flex-col justify-between h-20">
                  <div>
                    <div className="text-[8.5px] text-slate-700">
                      {settings.city || 'Bekasi'}, {settings.reportDate || '22 Desember 2025'}
                    </div>
                    <div className="font-bold mt-0.5">Kepala SMP Islam Al Azhar 9,</div>
                  </div>
                  <div className="font-bold underline">
                    {settings.principalName || 'Andi Krisdianto, S.Pd.I'}
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* MODAL KUSTOMISASI LOGO SEKOLAH & YAYASAN */}
      {isLogoModalOpen && (
        <div className="fixed inset-0 z-60 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Kustomisasi Logo Rapot (Seluruh Murid)</h3>
                  <p className="text-xs text-slate-500">
                    Perubahan logo sekolah (kiri) dan logo yayasan (kanan) otomatis tersimpan dan diterapkan pada rapot semua murid (168 santri).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsLogoModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* 1. LOGO SEKOLAH (KIRI) */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">1. Logo Sekolah (Kiri)</span>
                  {schoolLogoDraft && (
                    <button
                      type="button"
                      onClick={() => setSchoolLogoDraft('')}
                      className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                    >
                      Kembalikan ke Default Al-Azhar
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  {/* Preview Logo Sekolah */}
                  <div className="w-14 h-14 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center p-1 bg-white shrink-0 shadow-xs">
                    {schoolLogoDraft ? (
                      <img
                        src={schoolLogoDraft}
                        alt="Logo Sekolah Kustom"
                        className="w-full h-full object-contain rounded-full"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#006699] flex flex-col items-center justify-center text-white text-[6px] font-bold">
                        <span>AL-AZHAR</span>
                        <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-0.5"></div>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 space-y-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg font-semibold text-xs cursor-pointer shadow-xs">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Pilih File Logo (PNG / JPG)</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleLogoFileUpload(e, 'school')}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      placeholder="Atau masukkan tautan URL Logo Sekolah..."
                      value={schoolLogoDraft}
                      onChange={(e) => setSchoolLogoDraft(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg p-1.5 text-xs text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {/* 2. LOGO YAYASAN (KANAN) */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">2. Logo Yayasan / Lembaga (Kanan)</span>
                  {foundationLogoDraft && (
                    <button
                      type="button"
                      onClick={() => setFoundationLogoDraft('')}
                      className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                    >
                      Kembalikan ke Default YPIA
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  {/* Preview Logo Yayasan */}
                  <div className="w-14 h-14 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center p-1 bg-white shrink-0 shadow-xs">
                    {foundationLogoDraft ? (
                      <img
                        src={foundationLogoDraft}
                        alt="Logo Yayasan Kustom"
                        className="w-full h-full object-contain rounded-full"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#008040] flex flex-col items-center justify-center text-white text-[6px] font-bold">
                        <span>YPIA</span>
                        <div className="w-2 h-1.5 rounded-t-full bg-white mt-0.5"></div>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 space-y-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg font-semibold text-xs cursor-pointer shadow-xs">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Pilih File Logo (PNG / JPG)</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleLogoFileUpload(e, 'foundation')}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      placeholder="Atau masukkan tautan URL Logo Yayasan..."
                      value={foundationLogoDraft}
                      onChange={(e) => setFoundationLogoDraft(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg p-1.5 text-xs text-slate-800"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Tombol Aksi */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={handleResetLogos}
                className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset ke Standar Al-Azhar & YPIA</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsLogoModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveLogos}
                  disabled={logoSaveSuccess}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm transition-all cursor-pointer"
                >
                  {logoSaveSuccess ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-300" />
                      <span>Berhasil Disimpan untuk Semua Santri!</span>
                    </>
                  ) : (
                    <span>Simpan untuk Semua Rapot Murid</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KUSTOMISASI NILAI & CATATAN EVALUASI UJIAN SERTA TAHSIN PER JILID IQRO' */}
      {isExamModalOpen && (
        <div className="fixed inset-0 z-60 bg-black/70 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-5 sm:p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in duration-150 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-100 flex items-center justify-center text-teal-700">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    Hasil Evaluasi Tahsin per Jilid Iqro' & Hasil Ujian ({student.name})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Nilai dan catatan evaluasi akan langsung tercetak pada lembar Rapot resmi santri ini.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsExamModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* TAB SELECTOR: Ujian Al-Qur'an vs Hasil Ujian vs Evaluasi Jilid Iqro' */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setModalTab('alquran')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  modalTab === 'alquran'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Ujian Al-Qur'an (Tajwid, Makhraj, Kelancaran)</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('exams')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  modalTab === 'exams'
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <Award className="w-4 h-4 text-amber-500" />
                <span>Hasil Ujian Akhir (Rapot B)</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('iqro')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  modalTab === 'iqro'
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <BookOpen className="w-4 h-4 text-emerald-600" />
                <span>Evaluasi Jilid Iqro' (1 - 6)</span>
              </button>
            </div>

            {/* TAB 1: UJIAN AL-QUR'AN (TAJWID, MAKHORIJUL HURUF & KELANCARAN DENGAN KATA-KATA OTOMATIS) */}
            {modalTab === 'alquran' && (
              <div className="space-y-4">
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <strong>Ujian Al-Qur'an Tahsin:</strong> Tiga aspek utama yang dinilai adalah <strong>Tajwid</strong>, <strong>Makhorijul Huruf</strong>, dan <strong>Kelancaran</strong>.
                      <p className="text-[11px] text-emerald-800 mt-0.5">
                        Narasi hasil evaluasi akan <strong>dibuat otomatis</strong> secara dinamis dan tercetak langsung di baris Al-Qur'an pada tabel Tahsin & Ujian.
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-1 bg-emerald-800 text-white px-2.5 py-1 rounded-lg text-xs font-bold">
                    <span>Rata-rata: {Math.round((alQuranDraft.tajwidScore + alQuranDraft.makhrajScore + alQuranDraft.kelancaranScore) / 3)}</span>
                    <span className="text-emerald-300">({getLetterScore(Math.round((alQuranDraft.tajwidScore + alQuranDraft.makhrajScore + alQuranDraft.kelancaranScore) / 3))})</span>
                  </div>
                </div>

                {/* 3 ASPEK PENILAIAN */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* 1. TAJWID */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">1. Tajwid</span>
                      <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-teal-100 text-teal-800">
                        {getLetterScore(alQuranDraft.tajwidScore)}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 leading-tight">
                      Hukum nun/mim sukun, mad, ghunnah musyaddadah, ikhfa', dan idgham.
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="range"
                        min="50"
                        max="100"
                        value={alQuranDraft.tajwidScore}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setAlQuranDraft((prev) => ({ ...prev, tajwidScore: val }));
                        }}
                        className="flex-1 accent-emerald-700"
                      />
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={alQuranDraft.tajwidScore}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          setAlQuranDraft((prev) => ({ ...prev, tajwidScore: val }));
                        }}
                        className="w-14 bg-white border border-slate-300 rounded-lg p-1 text-center font-bold text-xs"
                      />
                    </div>
                  </div>

                  {/* 2. MAKHORIJUL HURUF */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">2. Makhorijul Huruf</span>
                      <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-teal-100 text-teal-800">
                        {getLetterScore(alQuranDraft.makhrajScore)}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 leading-tight">
                      Kefasihan tempat keluarnya huruf, sifat tebal-tipis, dan pembeda huruf serupa.
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="range"
                        min="50"
                        max="100"
                        value={alQuranDraft.makhrajScore}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setAlQuranDraft((prev) => ({ ...prev, makhrajScore: val }));
                        }}
                        className="flex-1 accent-emerald-700"
                      />
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={alQuranDraft.makhrajScore}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          setAlQuranDraft((prev) => ({ ...prev, makhrajScore: val }));
                        }}
                        className="w-14 bg-white border border-slate-300 rounded-lg p-1 text-center font-bold text-xs"
                      />
                    </div>
                  </div>

                  {/* 3. KELANCARAN */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">3. Kelancaran Tilawah</span>
                      <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-teal-100 text-teal-800">
                        {getLetterScore(alQuranDraft.kelancaranScore)}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 leading-tight">
                      Kelancaran membaca, disiplin waqaf-ibtida', irama tartil, dan fashahah.
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="range"
                        min="50"
                        max="100"
                        value={alQuranDraft.kelancaranScore}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setAlQuranDraft((prev) => ({ ...prev, kelancaranScore: val }));
                        }}
                        className="flex-1 accent-emerald-700"
                      />
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={alQuranDraft.kelancaranScore}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          setAlQuranDraft((prev) => ({ ...prev, kelancaranScore: val }));
                        }}
                        className="w-14 bg-white border border-slate-300 rounded-lg p-1 text-center font-bold text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* PARAMETER TAMBAHAN: SURAH & STATUS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Capaian Surat & Ayat (Tercetak di Rapot):
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const autoCapaian = getAlQuranCapaianSuratAyat(student, tahsin, tahfizRecords);
                          setAlQuranDraft((prev) => ({ ...prev, surahUjian: autoCapaian }));
                        }}
                        className="text-[10px] text-emerald-700 hover:text-emerald-900 underline font-semibold cursor-pointer"
                      >
                        Otomatiskan Capaian Anak
                      </button>
                    </div>
                    <input
                      type="text"
                      value={alQuranDraft.surahUjian}
                      onChange={(e) => setAlQuranDraft((prev) => ({ ...prev, surahUjian: e.target.value }))}
                      className="w-full bg-white border border-slate-300 rounded-lg p-1.5 text-xs text-slate-800 font-semibold"
                      placeholder="e.g. QS. An-Naba': 1 - 40"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Predikat Nilai Ujian Al-Qur'an:
                    </label>
                    <select
                      value={alQuranDraft.status}
                      onChange={(e) => setAlQuranDraft((prev) => ({ ...prev, status: e.target.value }))}
                      className="w-full bg-white border border-slate-300 rounded-lg p-1.5 text-xs text-slate-800 font-semibold"
                    >
                      <option value="Mumtaz">Mumtaz (Sangat Baik / A)</option>
                      <option value="Jayyid Jiddan">Jayyid Jiddan (Baik Sekali / B)</option>
                      <option value="Jayyid">Jayyid (Baik / C)</option>
                      <option value="Maqbul">Maqbul (Cukup / D)</option>
                    </select>
                  </div>
                </div>

                {/* PREVIEW KATA-KATA EVALUASI OTOMATIS */}
                <div className="p-3.5 bg-gradient-to-br from-emerald-50 via-teal-50 to-white border-2 border-emerald-300 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Kata-kata Evaluasi Otomatis (Hasil Generate Tajwid, Makhraj & Kelancaran):</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const regenerated = generateAlQuranExamAutoEvaluation({
                          tajwidScore: alQuranDraft.tajwidScore,
                          makhrajScore: alQuranDraft.makhrajScore,
                          kelancaranScore: alQuranDraft.kelancaranScore,
                          studentName: student.name,
                          surahUjian: alQuranDraft.surahUjian,
                        });
                        setAlQuranDraft((prev) => ({ ...prev, customNotes: '', autoEvaluation: regenerated }));
                      }}
                      className="text-[11px] text-emerald-800 hover:text-emerald-950 underline font-semibold cursor-pointer"
                    >
                      Segarkan Kata-kata Otomatis
                    </button>
                  </div>

                  <div className="p-2.5 bg-white border border-emerald-200 rounded-lg text-xs italic text-slate-800 leading-relaxed shadow-2xs font-serif">
                    "{generateAlQuranExamAutoEvaluation({
                      tajwidScore: alQuranDraft.tajwidScore,
                      makhrajScore: alQuranDraft.makhrajScore,
                      kelancaranScore: alQuranDraft.kelancaranScore,
                      studentName: student.name,
                      customNotes: alQuranDraft.customNotes,
                      surahUjian: alQuranDraft.surahUjian,
                    })}"
                  </div>

                  <div>
                    <label className="text-[11px] text-slate-600 font-medium block mb-1">
                      Catatan Kustom Guru (Opsional — kosongkan jika ingin menggunakan kata-kata otomatis di atas):
                    </label>
                    <textarea
                      rows={2}
                      value={alQuranDraft.customNotes}
                      onChange={(e) => setAlQuranDraft((prev) => ({ ...prev, customNotes: e.target.value }))}
                      placeholder="Ketik catatan khusus guru di sini, atau biarkan kosong untuk memakai narasi otomatis resmi..."
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: HASIL UJIAN */}
            {modalTab === 'exams' && (
              <div className="space-y-3.5">
                {examDrafts.map((draft, idx) => (
                  <div key={idx} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-teal-700 text-white flex items-center justify-center text-[10px]">
                          {idx + 1}
                        </span>
                        <span>{draft.name}</span>
                      </span>

                      <div className="flex items-center gap-2">
                        <label className="text-xs text-slate-600 font-semibold">Nilai Ujian (0-100):</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={draft.score}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                            setExamDrafts((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, score: val } : item))
                            );
                          }}
                          className="w-20 bg-white border border-slate-300 rounded-lg p-1.5 text-center font-bold text-slate-900 text-xs focus:ring-2 focus:ring-teal-600 focus:outline-none"
                        />
                        <span className="text-xs font-bold px-2 py-1 rounded bg-teal-100 text-teal-800 border border-teal-200">
                          {getLetterScore(draft.score)} ({draft.score >= 91 ? 'Mumtaz' : draft.score >= 81 ? 'Jayyid Jiddan' : draft.score >= 71 ? 'Jayyid' : draft.score >= 61 ? 'Maqbul' : 'Rasib'})
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs text-slate-700 font-medium">Catatan Evaluasi Penguji / Rekomendasi:</label>
                      <textarea
                        rows={2}
                        value={draft.notes}
                        onChange={(e) => {
                          const val = e.target.value;
                          setExamDrafts((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, notes: val } : item))
                          );
                        }}
                        className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:ring-2 focus:ring-teal-600 focus:outline-none leading-relaxed"
                        placeholder="Masukkan catatan evaluasi hasil ujian untuk santri ini..."
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* TAB 2: EVALUASI TAHSIN PER JILID IQRO' */}
            {modalTab === 'iqro' && (
              <div className="space-y-3.5">
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-center justify-between">
                  <span>
                    💡 <strong>Evaluasi Jilid Iqro':</strong> Ubah nilai rata-rata, keterangan kelulusan, dan catatan evaluasi pedagogis untuk masing-masing Iqro' Jilid 1 sampai 6.
                  </span>
                </div>

                {jilidDrafts.map((jd, idx) => (
                  <div key={jd.jilid} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-emerald-700 text-white flex items-center justify-center text-[10px]">
                          {jd.jilid}
                        </span>
                        <span>Iqro' Jilid {jd.jilid} ({jd.title})</span>
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1.5">
                          <label className="text-xs text-slate-600 font-medium">Status:</label>
                          <select
                            value={jd.status}
                            onChange={(e) => {
                              const val = e.target.value as IqroStatus;
                              setJilidDrafts((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, status: val } : item))
                              );
                            }}
                            className="bg-white border border-slate-300 rounded-lg py-1 px-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-600"
                          >
                            <option value="Lulus (Naik Jilid)">Lulus (Naik Jilid)</option>
                            <option value="Sedang Ditempuh">Sedang Ditempuh</option>
                            <option value="Perlu Pengulangan">Perlu Pengulangan</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <label className="text-xs text-slate-600 font-medium">Nilai:</label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={jd.score}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                              setJilidDrafts((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, score: val } : item))
                              );
                            }}
                            className="w-16 bg-white border border-slate-300 rounded-lg p-1 text-center font-bold text-slate-900 text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                          />
                          <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                            {getLetterScore(jd.score)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-xs text-slate-700 font-medium">Hasil Evaluasi Pembelajaran Iqro' Jilid {jd.jilid}:</label>
                        <button
                          type="button"
                          onClick={() => {
                            const autoNote = getAutomatedTahsinJilidNote(jd.jilid, jd.score, student.name);
                            setJilidDrafts((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, notes: autoNote } : item))
                            );
                          }}
                          className="text-[11px] text-teal-700 hover:text-teal-900 underline font-medium cursor-pointer"
                        >
                          Gunakan Rekomendasi Otomatis
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={jd.notes}
                        onChange={(e) => {
                          const val = e.target.value;
                          setJilidDrafts((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, notes: val } : item))
                          );
                        }}
                        className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:ring-2 focus:ring-emerald-600 focus:outline-none leading-relaxed"
                        placeholder={`Masukkan catatan evaluasi kompetensi tajwid & makhraj untuk Iqro' Jilid ${jd.jilid}...`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Tombol Simpan */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  const rows = getExamResultRows({ ...reportData, examResults: undefined });
                  setExamDrafts(rows.map((r) => ({ name: r.subject, score: r.score, notes: r.notes })));
                  setJilidDrafts(initialJilidDrafts);
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset ke Nilai & Evaluasi Otomatis</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsExamModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveExams}
                  disabled={examSaveSuccess}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold rounded-lg shadow-sm transition-all cursor-pointer"
                >
                  {examSaveSuccess ? (
                    <>
                      <Check className="w-4 h-4 text-teal-200" />
                      <span>Berhasil Disimpan ke Rapot!</span>
                    </>
                  ) : (
                    <span>Simpan Hasil Evaluasi & Ujian</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL SERTIFIKAT KELULUSAN TAHFIZ PER JUZ */}
      {isCertModalOpen && (
        <SertifikatTahfizModal
          isOpen={isCertModalOpen}
          onClose={() => setIsCertModalOpen(false)}
          student={student}
          report={reportData}
          settings={settings}
          teacherName={teacherName}
        />
      )}
    </div>
  );
};
