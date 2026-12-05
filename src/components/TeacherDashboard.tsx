import React, { useState } from 'react';
import { 
  BookOpen, 
  Download, 
  Edit3, 
  FileText, 
  Plus, 
  Search, 
  Filter, 
  CheckCircle2, 
  Clock, 
  Users, 
  Award,
  Sparkles,
  FileSpreadsheet, 
  ChevronRight,
  Calendar,
  Upload
} from 'lucide-react';
import { Student, Teacher, StudentReportData, SchoolSettings } from '../types';
import { getPredicate, getPredicateColor } from '../data/quranData';
import { generateRapotPDF } from '../utils/pdfGenerator';
import { GradeInputModal } from './GradeInputModal';
import { RapotPreviewModal } from './RapotPreviewModal';
import { QuranSimakanModal } from './QuranSimakanModal';
import { BulkStudentImportModal } from './BulkStudentImportModal';
import { ImportNilaiExcelModal } from './ImportNilaiExcelModal';
import { AttendanceAndHafalanModal } from './AttendanceAndHafalanModal';
import { SertifikatTahfizModal } from './SertifikatTahfizModal';
import { formatToIndonesianDate, getTodayIso, toIsoDate } from './IndonesianDatePicker';
import { TahfizSurahRecord } from '../types';
import { SMPIA9_VALID_CLASSES } from '../utils/studentImporter';
import { getAlQuranCapaianSuratAyat } from '../data/alazharReportFormat';
import {
  downloadRapotIntegratedExcelTemplate,
  mergeParsedExcelRowIntoReport,
  ParsedStudentGradeRow,
} from '../utils/gradeExcelManager';

interface TeacherDashboardProps {
  currentTeacher: Teacher;
  students: Student[];
  reports: Record<string, StudentReportData>;
  settings: SchoolSettings;
  onUpdateReport: (studentId: string, updatedReport: StudentReportData) => void;
  onBatchUpdateReports?: (updatedReports: Record<string, StudentReportData>) => void;
  onImportStudents?: (students: Student[], mode: 'append' | 'replace') => void;
  onOpenProcessingMenu?: (className?: string) => void;
  teachers?: Teacher[];
  onUpdateSettings?: (newSettings: SchoolSettings) => void;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  currentTeacher,
  students,
  reports,
  settings,
  onUpdateReport,
  onBatchUpdateReports,
  onImportStudents,
  onOpenProcessingMenu,
  teachers = [],
  onUpdateSettings,
}) => {
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [excelToast, setExcelToast] = useState<string | null>(null);
  
  // Modals
  const [selectedStudentForGrading, setSelectedStudentForGrading] = useState<StudentReportData | null>(null);
  const [selectedStudentForPreview, setSelectedStudentForPreview] = useState<StudentReportData | null>(null);
  const [selectedStudentForCert, setSelectedStudentForCert] = useState<StudentReportData | null>(null);
  const [simakanStudent, setSimakanStudent] = useState<Student | null>(null);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [isExcelGradeImportOpen, setIsExcelGradeImportOpen] = useState(false);
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [modalInitialStudentId, setModalInitialStudentId] = useState<string | undefined>(undefined);
  const [attendanceDate, setAttendanceDate] = useState<string>(() => getTodayIso());

  const handleApplyExcelGrades = (parsedRows: ParsedStudentGradeRow[]) => {
    const updatedBatch: Record<string, StudentReportData> = {};
    parsedRows.forEach((row) => {
      if (!row.studentId) return;
      const student = students.find((s) => s.id === row.studentId);
      const curReport = reports[row.studentId];
      if (!student || !curReport) return;

      const updated = mergeParsedExcelRowIntoReport({
        student,
        currentReport: curReport,
        parsedRow: row,
        teacherName: currentTeacher.name,
      });
      updatedBatch[student.id] = updated;
    });

    if (onBatchUpdateReports && Object.keys(updatedBatch).length > 0) {
      onBatchUpdateReports(updatedBatch);
    } else {
      Object.entries(updatedBatch).forEach(([id, rep]) => onUpdateReport(id, rep));
    }

    setExcelToast(`Berhasil mengimpor dan mengintegrasikan nilai ${parsedRows.length} santri dari Excel langsung ke Rapot & Server!`);
    setTimeout(() => setExcelToast(null), 5000);
  };

  const handleSaveAttendanceAndSetoran = (params: {
    studentId: string;
    attendanceDate: string;
    attendanceStatus: 'H' | 'S' | 'I' | 'A';
    attendanceNote: string;
    hafalanRecord?: TahfizSurahRecord;
  }) => {
    const student = students.find((s) => s.id === params.studentId);
    const curReport = reports[params.studentId];
    if (student && curReport) {
      let updatedRecords = curReport.tahfizRecords;
      let uniqueSurahsCount = curReport.summaryHafalan.totalSurahLulus;
      let totalAyat = curReport.summaryHafalan.totalAyatHafal;
      let completionPct = curReport.summaryHafalan.completionPercentage;

      if (params.hafalanRecord) {
        const filtered = curReport.tahfizRecords.filter((r) => r.surahNumber !== params.hafalanRecord!.surahNumber);
        updatedRecords = [params.hafalanRecord, ...filtered];
        totalAyat = updatedRecords.reduce((acc, r) => acc + (r.ayatTo - r.ayatFrom + 1), 0);
        const uniqueSurahs = Array.from(new Set(updatedRecords.map((r) => r.surahNumber)));
        uniqueSurahsCount = uniqueSurahs.length;
        const targetCount = student.targetSurahCount || 37;
        completionPct = Math.min(100, Math.round((uniqueSurahsCount / targetCount) * 100));
      }

      const updatedReport: StudentReportData = {
        ...curReport,
        tahfizRecords: updatedRecords,
        summaryHafalan: {
          ...curReport.summaryHafalan,
          totalSurahLulus: uniqueSurahsCount,
          totalAyatHafal: totalAyat,
          completionPercentage: completionPct,
        },
        adab: {
          ...curReport.adab,
          generalNotes: params.attendanceNote || curReport.adab.generalNotes,
        },
      };

      onUpdateReport(params.studentId, updatedReport);
    }
  };

  const handleSaveSimakanResult = (newRecord: TahfizSurahRecord) => {
    if (!simakanStudent) return;
    const currentReport = reports[simakanStudent.id];
    if (!currentReport) return;

    const updatedRecords = [newRecord, ...currentReport.tahfizRecords];
    const totalAyat = updatedRecords.reduce((acc, r) => acc + (r.ayatTo - r.ayatFrom + 1), 0);
    const uniqueSurahs = Array.from(new Set(updatedRecords.map((r) => r.surahNumber)));
    const targetCount = simakanStudent.targetSurahCount || 37;
    const completionPct = Math.min(100, Math.round((uniqueSurahs.length / targetCount) * 100));

    const updatedReport: StudentReportData = {
      ...currentReport,
      tahfizRecords: updatedRecords,
      summaryHafalan: {
        ...currentReport.summaryHafalan,
        totalSurahLulus: uniqueSurahs.length,
        totalAyatHafal: totalAyat,
        completionPercentage: completionPct,
      },
    };

    onUpdateReport(simakanStudent.id, updatedReport);
    setSimakanStudent(null);
  };

  // Filter students based on teacher assigned classes, selected filter, and search
  const filteredStudents = students.filter((std) => {
    const matchesClass = selectedClass === 'all' || std.className === selectedClass;
    const matchesSearch =
      std.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      std.nisn.includes(searchQuery) ||
      std.nis.includes(searchQuery);
    return matchesClass && matchesSearch;
  });

  // Calculate quick stats
  const totalStudents = filteredStudents.length;
  const gradedStudents = filteredStudents.filter((s) => reports[s.id]?.tahfizRecords.length > 0).length;

  return (
    <div className="space-y-6">
      {/* Teacher Welcome Header */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-800 text-white flex items-center justify-center font-bold text-lg shrink-0">
            {currentTeacher.name.charAt(4) || 'U'}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Guru Pengampu: {currentTeacher.specialty}
              </span>
              <span className="text-xs text-slate-500 font-medium">
                NIP: {currentTeacher.nip}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
              {currentTeacher.name}
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Kelas Bimbingan: <strong className="text-emerald-800">{currentTeacher.assignedClasses.join(', ')}</strong> • SMP Islam Al Azhar 9 Bekasi
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-end md:self-auto">
          <div className="text-right">
            <div className="text-xs text-slate-500">Santri Dinilai</div>
            <div className="text-base sm:text-lg font-bold text-emerald-800">
              {gradedStudents} / {totalStudents} Santri
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Featured Banner: Menu Khusus Pengolahan Nilai (Matriks Excel) */}
      {onOpenProcessingMenu && (
        <div className="bg-gradient-to-r from-emerald-800 via-emerald-900 to-slate-900 rounded-2xl p-4 sm:p-5 text-white shadow-md border border-emerald-700/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-emerald-700/60 border border-emerald-500/40 flex items-center justify-center text-emerald-200 shrink-0 shadow-inner">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  Menu Khusus Pengolahan Nilai
                </span>
                <span className="text-xs text-emerald-200/90 font-medium hidden sm:inline">
                  Matriks Rekap & Edit Manual Seluruh Santri
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-white mt-1">
                Lembar Kerja Pengolahan Nilai (Iqra & Tahfiz)
              </h2>
              <p className="text-xs text-emerald-100/80 mt-0.5 max-w-2xl leading-relaxed">
                Edit nilai manual langsung di kisi-kisi spreadsheet per kelas (misal: <strong>Kelas 7B</strong>), hitung rata-rata otomatis, lengkapi target hafalan, dan simpan massal ke seluruh rapot santri.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto">
            <button
              type="button"
              onClick={() => {
                downloadRapotIntegratedExcelTemplate({
                  students: filteredStudents,
                  selectedClass,
                  reports,
                  settings,
                  teacherName: currentTeacher.name,
                  mode: 'prefilled',
                });
                setExcelToast(`Program Excel Tahsin & Tahfiz (.xlsx) berhasil diunduh (${filteredStudents.length} santri).`);
                setTimeout(() => setExcelToast(null), 4500);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-emerald-400/40 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap justify-center"
              title="Unduh Program Excel (.xlsx) berumus otomatis untuk mengisi nilai Tahsin (Iqro 1-6 & Al-Qur'an) dan Tahfiz"
            >
              <Download className="w-4 h-4 text-emerald-300" />
              <span>Program Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => setIsExcelGradeImportOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-blue-500 hover:bg-blue-400 text-white rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer whitespace-nowrap justify-center"
              title="Unduh Format Kosong / Impor Program Excel langsung ke Rapot santri"
            >
              <Upload className="w-4 h-4" />
              <span>Impor Nilai Excel</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenProcessingMenu(selectedClass !== 'all' ? selectedClass : '7B')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer whitespace-nowrap justify-center"
            >
              <FileSpreadsheet className="w-4 h-4 text-slate-950" />
              <span>Buka Lembar Pengolahan Nilai</span>
              <ChevronRight className="w-4 h-4 text-slate-950" />
            </button>
          </div>
        </div>
      )}

      {excelToast && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{excelToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setExcelToast(null)}
            className="text-emerald-700 font-bold hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Control Bar: Filters & Search */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-slate-400" />
          <span className="text-xs font-bold text-slate-700">Filter Kelas:</span>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 font-semibold focus:ring-2 focus:ring-emerald-600 cursor-pointer"
          >
            <option value="all">Semua Kelas ({students.length} Santri)</option>
            <optgroup label="Bimbingan Saya">
              {currentTeacher.assignedClasses.map((cls) => (
                <option key={`my-${cls}`} value={cls}>
                  Kelas {cls} (Rombel Guru)
                </option>
              ))}
            </optgroup>
            <optgroup label="Semua Rombel SMPIA 9">
              {Array.from(new Set([...SMPIA9_VALID_CLASSES, ...students.map((s) => s.className)]))
                .sort()
                .map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls} ({students.filter((s) => s.className === cls).length} santri)
                  </option>
                ))}
            </optgroup>
          </select>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama santri atau NISN..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Date Selector for Active Halaqah Session */}
          <div className="flex items-center gap-1.5 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-xl text-xs">
            <Calendar className="w-3.5 h-3.5 text-blue-700" />
            <span className="text-[11px] font-bold text-blue-900 hidden sm:inline">Tanggal:</span>
            <input
              type="date"
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
              className="bg-white border border-blue-300 text-blue-950 font-bold px-2 py-0.5 rounded-lg text-xs cursor-pointer shadow-2xs focus:ring-2 focus:ring-blue-500"
              title="Pilih tanggal halaqah & presensi"
            />
          </div>

          <button
            onClick={() => {
              setModalInitialStudentId(undefined);
              setIsAttendanceModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-700 hover:bg-blue-600 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
            title="Buka form input tanggal kehadiran dan tanggal murid menghafal / setoran hafalan"
          >
            <Calendar className="w-4 h-4 text-blue-200" />
            <span>Form Kehadiran & Setoran</span>
          </button>

          {onOpenProcessingMenu && (
            <button
              onClick={() => onOpenProcessingMenu(selectedClass !== 'all' ? selectedClass : '7B')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
              title="Buka menu pengolahan nilai matriks lembar kerja Excel"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-300" />
              <span>Menu Pengolahan Nilai</span>
            </button>
          )}

          {onImportStudents && (
            <button
              onClick={() => setIsBulkImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
              title="Impor murid massal Kelas 7 sampai 9 dari Excel atau salin-tempel"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Impor Murid Massal</span>
            </button>
          )}

          {filteredStudents.length > 0 && (
            <>
              <button
                onClick={() => setSimakanStudent(filteredStudents[0])}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
                title="Buka Lembaran Mushaf Al-Qur'an untuk menyimak & koreksi hafalan santri (Makhorijul Huruf, Tajwid, Mad)"
              >
                <BookOpen className="w-4 h-4 text-emerald-300" />
                <span>Koreksi Tasmi' Al-Qur'an</span>
              </button>

              <button
                onClick={() => setSelectedStudentForCert(reports[filteredStudents[0].id])}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
                title="Cetak & Unduh Sertifikat Kelulusan Tahfiz Per Juz Resmi (Kertas A4)"
              >
                <Award className="w-4 h-4 text-amber-200" />
                <span>Sertifikat Tahfiz Juz</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Table of Students */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-emerald-800" />
              Daftar Santri & Rekap Setoran Bacaan / Hafalan
            </h2>
            <p className="text-xs text-slate-500">
              Pilih santri untuk menambah atau mengubah nilai setoran tahsin dan tahfiz.
            </p>
          </div>
          <span className="text-xs font-bold text-slate-500">
            {filteredStudents.length} Santri Terdaftar
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-700 uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4">Murid / NISN</th>
                <th className="py-3 px-4 text-center">Kelas</th>
                <th className="py-3 px-4">Target Kurikulum</th>
                <th className="py-3 px-4 text-center">Rata-rata Tahsin</th>
                <th className="py-3 px-4 text-center">Setoran Tahfiz</th>
                <th className="py-3 px-4 text-center">Tuntas Mutqin</th>
                <th className="py-3 px-4 text-center">Aksi Guru</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.map((student) => {
                const report = reports[student.id] || {
                  student,
                  tahsin: {
                    makharijulHuruf: 80,
                    ahkamutTajwid: 80,
                    ahkamulWaqf: 80,
                    fashahahTartil: 80,
                    levelBook: "Al-Qur'an",
                    notes: '',
                    lastUpdated: '',
                  },
                  tahfizRecords: [],
                  adab: {
                    kedisiplinan: 'A',
                    adabMushaf: 'A',
                    kerajinanMurojaah: 'B',
                    semangatHalaqah: 'A',
                    generalNotes: '',
                  },
                  summaryHafalan: {
                    totalSurahLulus: 0,
                    totalAyatHafal: 0,
                    juzCompleted: [],
                    currentJuzInProgress: 30,
                    completionPercentage: 0,
                  },
                };

                const avgTahsin = Math.round(
                  (report.tahsin.makharijulHuruf +
                    report.tahsin.ahkamutTajwid +
                    report.tahsin.ahkamulWaqf +
                    report.tahsin.fashahahTartil) /
                    4
                );

                return (
                  <tr key={student.id} className="hover:bg-slate-50/80 transition-colors">
                    {/* Murid Name & NISN */}
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 text-xs sm:text-sm">
                        {student.name}
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                        <span>NISN: {student.nisn}</span>
                        <span>•</span>
                        <span>NIS: {student.nis}</span>
                      </div>
                    </td>

                    {/* Kelas */}
                    <td className="py-3 px-4 text-center">
                      <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 font-bold text-xs">
                        {student.className}
                      </span>
                    </td>

                    {/* Target Kurikulum */}
                    <td className="py-3 px-4">
                      <span className="font-semibold text-emerald-800">
                        {student.targetJuz}
                      </span>
                      <div className="text-[11px] text-slate-500">
                        Target {student.targetSurahCount} Surat
                      </div>
                    </td>

                    {/* Rata-rata Tahsin & Al-Qur'an */}
                    <td className="py-3 px-4 text-center">
                      <div className="font-semibold text-xs text-slate-800">
                        {report.tahsin.levelBook || `Iqro' Jilid ${report.tahsin.jilid || 6}`}
                      </div>
                      <div className="flex items-center justify-center gap-1 mt-0.5">
                        <span className="font-bold text-sm text-slate-900">
                          {avgTahsin}
                        </span>
                        <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${getPredicateColor(getPredicate(avgTahsin))}`}>
                          {getPredicate(avgTahsin)}
                        </span>
                      </div>
                      {/* Al-Qur'an Exam Score & Capaian */}
                      {(() => {
                        const alq = report.tahsin.alQuranExam;
                        const alqAvg = alq?.averageScore || 94;
                        const alqPred = alq?.predicate || getPredicate(alqAvg);
                        const capaian = alq?.surahUjian || getAlQuranCapaianSuratAyat(student, report.tahsin, report.tahfizRecords);
                        return (
                          <div className="mt-1 pt-1 border-t border-slate-100 text-[10px]">
                            <div className="text-teal-800 font-bold flex items-center justify-center gap-1">
                              <span>Al-Qur'an:</span>
                              <span className="font-mono text-emerald-800">{alqAvg}</span>
                              <span className="text-[9px] px-1 py-0.2 rounded bg-teal-50 border border-teal-200 text-teal-800 font-semibold">{alqPred}</span>
                            </div>
                            <div className="text-slate-600 font-medium text-[9px] truncate max-w-[150px] mx-auto mt-0.5" title={capaian}>
                              {capaian}
                            </div>
                          </div>
                        );
                      })()}
                    </td>

                    {/* Setoran Tahfiz & Tanggal (Klik Kolom untuk Form) */}
                    <td
                      onClick={() => {
                        setModalInitialStudentId(student.id);
                        setIsAttendanceModalOpen(true);
                      }}
                      className="py-3 px-4 text-center hover:bg-blue-50/70 transition-colors cursor-pointer group"
                      title={`Klik untuk membuka form tanggal & setoran: ${student.name}`}
                    >
                      {report.tahfizRecords.length > 0 ? (
                        <div className="space-y-0.5">
                          <div className="font-bold text-xs text-slate-800 group-hover:text-blue-900">
                            {report.tahfizRecords[0].surahName}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {report.tahfizRecords.length} Catatan • {report.summaryHafalan.totalAyatHafal} Ayat
                          </div>
                          <div className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-900 bg-blue-100 border border-blue-300 px-1.5 py-0.5 rounded shadow-2xs group-hover:bg-blue-200">
                            <Calendar className="w-3 h-3 text-blue-700" />
                            <span>{formatToIndonesianDate(report.tahfizRecords[0].date, true)}</span>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <span className="font-semibold text-xs text-slate-400 italic">
                            Belum ada setoran
                          </span>
                          <div className="text-[10px] text-blue-600 group-hover:underline font-bold mt-0.5">
                            + Input Setoran
                          </div>
                        </div>
                      )}
                    </td>

                    {/* Tuntas Mutqin */}
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1 text-emerald-700 font-bold bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{report.summaryHafalan.totalSurahLulus} Surat</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1">
                        {report.summaryHafalan.completionPercentage}% Capaian
                      </div>
                    </td>

                    {/* Aksi Guru */}
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {/* Form Tanggal Kehadiran & Setoran Button */}
                        <button
                          onClick={() => {
                            setModalInitialStudentId(student.id);
                            setIsAttendanceModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-700 hover:bg-blue-600 text-white font-bold rounded-lg shadow-xs transition-colors cursor-pointer text-xs"
                          title="Input tanggal kehadiran dan tanggal setoran hafalan santri ini"
                        >
                          <Calendar className="w-3.5 h-3.5 text-blue-200" />
                          <span>Absen & Setor</span>
                        </button>

                        {/* Simak / Koreksi Tasmi' Al-Qur'an Live Button */}
                        <button
                          onClick={() => setSimakanStudent(student)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-lg shadow-xs transition-colors cursor-pointer text-xs"
                          title="Buka layar Al-Qur'an untuk menyimak & koreksi hafalan santri (Makhorijul Huruf, Tajwid, Mad, & Evaluasi)"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-emerald-200" />
                          <span>Tasmi' Qur'an</span>
                        </button>

                        {/* Input/Ubah Nilai Button */}
                        <button
                          onClick={() => setSelectedStudentForGrading(report)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-lg shadow-xs transition-colors cursor-pointer text-xs"
                          title="Input dan ubah nilai setoran santri"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Input Nilai</span>
                        </button>

                        {/* Pratinjau Rapot Button */}
                        <button
                          onClick={() => setSelectedStudentForPreview(report)}
                          className="p-1.5 text-slate-600 hover:text-emerald-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          title="Pratinjau Rapot Resmi"
                        >
                          <FileText className="w-4 h-4" />
                        </button>

                        {/* Download PDF Button */}
                        <button
                          onClick={() => generateRapotPDF(report, settings, currentTeacher.name)}
                          className="p-1.5 text-slate-600 hover:text-emerald-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          title="Unduh Rapot PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>

                        {/* Cetak Sertifikat Tahfiz Per Juz Button */}
                        <button
                          onClick={() => setSelectedStudentForCert(report)}
                          className="p-1.5 text-amber-700 hover:text-amber-900 hover:bg-amber-100/80 rounded-lg transition-colors cursor-pointer"
                          title="Cetak & Unduh Sertifikat Kelulusan Tahfiz Per Juz Resmi (Kertas A4)"
                        >
                          <Award className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Grade Input Modal */}
      {selectedStudentForGrading && (
        <GradeInputModal
          isOpen={!!selectedStudentForGrading}
          onClose={() => setSelectedStudentForGrading(null)}
          reportData={selectedStudentForGrading}
          teacherName={currentTeacher.name}
          onSave={(updated) => {
            onUpdateReport(updated.student.id, updated);
            setSelectedStudentForGrading(null);
          }}
          onSaveAndOpenProcessing={(updated) => {
            onUpdateReport(updated.student.id, updated);
            setSelectedStudentForGrading(null);
            if (onOpenProcessingMenu) {
              onOpenProcessingMenu(updated.student.className);
            }
          }}
        />
      )}

      {/* Rapot Preview Modal */}
      {selectedStudentForPreview && (
        <RapotPreviewModal
          isOpen={!!selectedStudentForPreview}
          onClose={() => setSelectedStudentForPreview(null)}
          reportData={reports[selectedStudentForPreview.student.id] || selectedStudentForPreview}
          settings={settings}
          teacherName={currentTeacher.name}
          onUpdateSettings={onUpdateSettings}
          onUpdateReport={(studentId, updatedReport) => {
            onUpdateReport(studentId, updatedReport);
            setSelectedStudentForPreview(updatedReport);
          }}
        />
      )}

      {/* Quran Simakan Modal (Layar Al-Qur'an Live untuk Menyimak Santri) */}
      {simakanStudent && (
        <QuranSimakanModal
          isOpen={!!simakanStudent}
          onClose={() => setSimakanStudent(null)}
          student={simakanStudent}
          teacherName={currentTeacher.name}
          onSaveTahfizResult={handleSaveSimakanResult}
          settings={settings}
          report={reports[simakanStudent.id]}
        />
      )}

      {/* Bulk Student Import Modal */}
      {isBulkImportOpen && onImportStudents && (
        <BulkStudentImportModal
          isOpen={isBulkImportOpen}
          onClose={() => setIsBulkImportOpen(false)}
          teachers={teachers}
          existingStudents={students}
          onImportStudents={(imported, mode) => {
            onImportStudents(imported, mode);
            setIsBulkImportOpen(false);
          }}
        />
      )}

      {/* Attendance & Hafalan Date Modal */}
      {isAttendanceModalOpen && (
        <AttendanceAndHafalanModal
          isOpen={isAttendanceModalOpen}
          onClose={() => {
            setIsAttendanceModalOpen(false);
            setModalInitialStudentId(undefined);
          }}
          students={students}
          reports={reports}
          teacherName={currentTeacher.name}
          currentTeacher={currentTeacher}
          teachers={teachers}
          selectedClass={selectedClass}
          initialStudentId={modalInitialStudentId}
          initialAttendanceDate={attendanceDate}
          onSaveAttendanceAndSetoran={handleSaveAttendanceAndSetoran}
        />
      )}

      {/* Sertifikat Kelulusan Tahfiz Per Juz Modal */}
      {selectedStudentForCert && (
        <SertifikatTahfizModal
          isOpen={!!selectedStudentForCert}
          onClose={() => setSelectedStudentForCert(null)}
          student={selectedStudentForCert.student}
          report={selectedStudentForCert}
          settings={settings}
          teacherName={currentTeacher.name}
          defaultJuz={selectedStudentForCert.summaryHafalan?.juzCompleted?.[0] || 30}
        />
      )}

      {/* Modal Format Excel Input Nilai & Impor ke Rapot */}
      {isExcelGradeImportOpen && (
        <ImportNilaiExcelModal
          isOpen={isExcelGradeImportOpen}
          onClose={() => setIsExcelGradeImportOpen(false)}
          students={filteredStudents}
          selectedClass={selectedClass}
          reports={reports}
          settings={settings}
          teacherName={currentTeacher.name}
          onApplyGrades={handleApplyExcelGrades}
        />
      )}
    </div>
  );
};
