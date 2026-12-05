import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  FileSpreadsheet, 
  Save, 
  Download, 
  RefreshCw, 
  Search, 
  Filter, 
  Check, 
  Eye, 
  ArrowLeft, 
  Sparkles,
  Layers,
  BookOpen,
  Info,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  UserCheck,
  Printer,
  Calendar,
  X,
  Edit3,
  Award,
  AlertCircle,
  Plus,
  Upload,
  Zap
} from 'lucide-react';
import {
  ExcelQuickFillBar,
  StudentQuickGradeModal,
  IqraSectionFilter,
  TahfizQuickTarget,
} from './ExcelQuickFillBar';
import {
  Student,
  StudentReportData,
  SchoolSettings,
  Teacher,
  TahfizSurahRecord,
  AlQuranExamRecord,
  IqroMaterialAspect,
  IqroJilid,
  IqroJilidRecord,
  IqroStatus,
  ExamResult,
} from '../types';
import { 
  IQRA_SECTIONS, 
  TAHFIZ_SPREADSHEET_SURAHS, 
  StudentIqraMatrixRow,
  TahfizSpreadsheetSurah,
  ALQURAN_SPREADSHEET_SECTION
} from '../data/spreadsheetCurriculum';
import { RapotPreviewModal } from './RapotPreviewModal';
import { GradeInputModal } from './GradeInputModal';
import { QuranSimakanModal } from './QuranSimakanModal';
import { AttendanceAndHafalanModal, formatIndonesianDate } from './AttendanceAndHafalanModal';
import { ImportNilaiExcelModal } from './ImportNilaiExcelModal';
import { getTodayIso, getYesterdayIso } from './IndonesianDatePicker';
import { getPredicate, getPredicateColor, QURAN_SURAHS } from '../data/quranData';
import {
  ALAZHAR_TAHSIN_CURRICULUM,
  getAlQuranCapaianSuratAyat,
  generateAlQuranExamAutoEvaluation,
  getLetterScore,
  getAutomatedTahsinJilidNote,
} from '../data/alazharReportFormat';

const CANONICAL_TO_SPREADSHEET_IQRA_KEY: Record<string, string> = {
  j6_1: 'j5_9',
  j6_2: 'j6_1',
  j6_3: 'j6_2',
  j6_4: 'j6_3',
  j6_5: 'j6_4',
  j6_6: 'j6_5',
  j6_7: 'j6_6',
};

const SPREADSHEET_TO_CANONICAL_IQRA_KEY: Record<string, string> = {
  j5_9: 'j6_1',
  j6_1: 'j6_2',
  j6_2: 'j6_3',
  j6_3: 'j6_4',
  j6_4: 'j6_5',
  j6_5: 'j6_6',
  j6_6: 'j6_7',
};

function hasCanonicalJilid6Keys(aspects?: IqroMaterialAspect[]): boolean {
  if (!aspects || aspects.length === 0) return false;
  return aspects.some(
    (a) => a.key === 'j6_7' || (a.key === 'j6_1' && a.name.toLowerCase().includes('idgham nun'))
  );
}

function extractIqraMatrixFromAspects(aspects?: IqroMaterialAspect[]): Record<string, string> {
  const result: Record<string, string> = {};
  if (!aspects || aspects.length === 0) return result;
  const isCanonical = hasCanonicalJilid6Keys(aspects);
  aspects.forEach((asp) => {
    const targetKey = isCanonical ? CANONICAL_TO_SPREADSHEET_IQRA_KEY[asp.key] || asp.key : asp.key;
    result[targetKey] = asp.score ? String(asp.score) : '-';
  });
  return result;
}

function formatIqraStatusForMatrix(jilid: number, rec?: Partial<IqroJilidRecord>): string {
  if (rec?.keterangan && rec.keterangan.trim().length > 0) return rec.keterangan.trim();
  if (rec?.status === 'Lulus (Naik Jilid)') {
    return jilid === 6 ? "NAIK AL QUR'AN/TAHFIZ" : `NAIK JILID ${jilid + 1}`;
  }
  return `TETAP DI JILID ${jilid}`;
}
import {
  exportPengolahanNilaiToExcel,
  downloadRapotIntegratedExcelTemplate,
  mergeParsedExcelRowIntoReport,
  ParsedStudentGradeRow,
} from '../utils/gradeExcelManager';

interface PengolahanNilaiViewProps {
  students: Student[];
  reports: Record<string, StudentReportData>;
  settings: SchoolSettings;
  teachers: Teacher[];
  currentTeacher?: Teacher;
  onUpdateReport: (studentId: string, updatedReport: StudentReportData) => void;
  onBatchUpdateReports?: (updatedReports: Record<string, StudentReportData>) => void;
  onBackToDashboard?: () => void;
  initialClass?: string;
  onUpdateSettings?: (newSettings: SchoolSettings) => void;
  attendanceByKey?: Record<string, Record<string, 'H' | 'S' | 'I' | 'A'>>;
  attendanceNotes?: Record<string, string>;
  onUpdateAttendance?: (params: {
    dateKey: string;
    attendanceMap: Record<string, 'H' | 'S' | 'I' | 'A'>;
    notesMap?: Record<string, string>;
  }) => void;
}

export const PengolahanNilaiView: React.FC<PengolahanNilaiViewProps> = ({
  students,
  reports,
  settings,
  teachers,
  currentTeacher,
  onUpdateReport,
  onBatchUpdateReports,
  onBackToDashboard,
  initialClass = '7B',
  onUpdateSettings,
  attendanceByKey = {},
  attendanceNotes: remoteAttendanceNotes = {},
  onUpdateAttendance,
}) => {
  // Active Sheet Tab: 'absen' | 'iqra' | 'tahfiz' | 'rapot'
  const [activeSheet, setActiveSheet] = useState<'absen' | 'iqra' | 'tahfiz' | 'rapot'>('absen');
  const [selectedClass, setSelectedClass] = useState<string>(initialClass);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [tahfizJuzFilter, setTahfizJuzFilter] = useState<'all' | '30' | '29' | '28' | '27_26'>('all');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Selected student for quick modals
  const [previewStudentReport, setPreviewStudentReport] = useState<StudentReportData | null>(null);
  const [selectedStudentForGrading, setSelectedStudentForGrading] = useState<StudentReportData | null>(null);
  const [simakanStudent, setSimakanStudent] = useState<Student | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);

  // Fast grading / quick-fill controls for Iqro 1-6 & Tahfiz
  const [showQuickFillBar, setShowQuickFillBar] = useState<boolean>(true);
  const [iqraSectionFilter, setIqraSectionFilter] = useState<IqraSectionFilter>('all');
  const [selectedIqraTarget, setSelectedIqraTarget] = useState<'all' | 1 | 2 | 3 | 4 | 5 | 6 | 'alquran'>(1);
  const [selectedTahfizTarget, setSelectedTahfizTarget] = useState<TahfizQuickTarget>('juz30');
  const [selectedTahfizSurah, setSelectedTahfizSurah] = useState<number>(114);
  const [quickGradeStudent, setQuickGradeStudent] = useState<Student | null>(null);

  // Track student IDs with unsaved local matrix edits so remote updates refresh all other students cleanly
  const dirtyIqraStudentsRef = useRef<Set<string>>(new Set());
  const dirtyTahfizStudentsRef = useRef<Set<string>>(new Set());
  const dirtyAlQuranStudentsRef = useRef<Set<string>>(new Set());
  const pendingAutoSyncIdsRef = useRef<Set<string>>(new Set());
  const autoSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Tanggal Presensi & Modal Setoran Halaqah
  const [attendanceDate, setAttendanceDate] = useState<string>(() => getTodayIso());
  const [isAttendanceHafalanModalOpen, setIsAttendanceHafalanModalOpen] = useState<boolean>(false);
  const [modalInitialStudentId, setModalInitialStudentId] = useState<string | undefined>(undefined);

  const currentAttendanceKey = `${attendanceDate}_${selectedClass}`;

  // Daily attendance state: studentId -> 'H' | 'S' | 'I' | 'A'
  const [attendanceData, setAttendanceData] = useState<Record<string, 'H' | 'S' | 'I' | 'A'>>(() => {
    if (attendanceByKey[currentAttendanceKey]) {
      return attendanceByKey[currentAttendanceKey];
    }
    const saved = localStorage.getItem(`SMPIA9_ATTENDANCE_${selectedClass}`);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // fallback
      }
    }
    const initial: Record<string, 'H' | 'S' | 'I' | 'A'> = {};
    students.forEach((s) => {
      initial[s.id] = 'H';
    });
    return initial;
  });

  // Daily attendance notes
  const [attendanceNotes, setAttendanceNotes] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    students.forEach((s) => {
      initial[s.id] = remoteAttendanceNotes[s.id] ?? reports[s.id]?.adab?.generalNotes ?? '';
    });
    return initial;
  });

  // Keep attendance synced when date, class, or remote server state changes
  useEffect(() => {
    const remoteMap = attendanceByKey[currentAttendanceKey];
    if (remoteMap) {
      setAttendanceData((prev) => ({
        ...prev,
        ...remoteMap,
      }));
    } else {
      const saved = localStorage.getItem(`SMPIA9_ATTENDANCE_${selectedClass}`);
      if (saved) {
        try {
          setAttendanceData(JSON.parse(saved));
          return;
        } catch {}
      }
      const fallback: Record<string, 'H' | 'S' | 'I' | 'A'> = {};
      students.forEach((s) => {
        fallback[s.id] = 'H';
      });
      setAttendanceData(fallback);
    }
  }, [attendanceByKey, currentAttendanceKey, selectedClass, students]);

  useEffect(() => {
    setAttendanceNotes((prev) => {
      const next = { ...prev };
      students.forEach((s) => {
        if (remoteAttendanceNotes[s.id] !== undefined) {
          next[s.id] = remoteAttendanceNotes[s.id];
        } else if (next[s.id] === undefined) {
          next[s.id] = reports[s.id]?.adab?.generalNotes || '';
        }
      });
      return next;
    });
  }, [remoteAttendanceNotes, reports, students]);

  // Filter students based on selected class and search
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchClass = selectedClass === 'all' || s.className === selectedClass;
      const matchSearch =
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.nis.includes(searchQuery) ||
        s.nisn.includes(searchQuery);
      return matchClass && matchSearch;
    });
  }, [students, selectedClass, searchQuery]);

  // Determine assigned teacher for currently selected class
  const assignedTeacher = useMemo(() => {
    const found = teachers.find((t) => t.assignedClasses.includes(selectedClass));
    return found || currentTeacher || teachers[0];
  }, [teachers, selectedClass, currentTeacher]);

  // Save attendance state to localStorage + server whenever changed
  const handleAttendanceChange = (studentId: string, status: 'H' | 'S' | 'I' | 'A') => {
    const updated = { ...attendanceData, [studentId]: status };
    setAttendanceData(updated);
    localStorage.setItem(`SMPIA9_ATTENDANCE_${selectedClass}`, JSON.stringify(updated));
    if (onUpdateAttendance) {
      onUpdateAttendance({
        dateKey: currentAttendanceKey,
        attendanceMap: updated,
      });
    }
  };

  const handleMarkAllPresent = () => {
    const updated: Record<string, 'H' | 'S' | 'I' | 'A'> = { ...attendanceData };
    filteredStudents.forEach((s) => {
      updated[s.id] = 'H';
    });
    setAttendanceData(updated);
    localStorage.setItem(`SMPIA9_ATTENDANCE_${selectedClass}`, JSON.stringify(updated));
    if (onUpdateAttendance) {
      onUpdateAttendance({
        dateKey: currentAttendanceKey,
        attendanceMap: updated,
      });
    }
    setSaveSuccessMsg(`Seluruh ${filteredStudents.length} santri ditandai Hadir (H) & disinkronkan.`);
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  const handleAttendanceNoteChange = (studentId: string, note: string) => {
    setAttendanceNotes((prev) => ({
      ...prev,
      [studentId]: note,
    }));
    if (onUpdateAttendance) {
      onUpdateAttendance({
        dateKey: currentAttendanceKey,
        attendanceMap: attendanceData,
        notesMap: { [studentId]: note },
      });
    }
  };

  const handleSaveAttendanceAndSetoran = (params: {
    studentId: string;
    attendanceDate: string;
    attendanceStatus: 'H' | 'S' | 'I' | 'A';
    attendanceNote: string;
    hafalanRecord?: TahfizSurahRecord;
  }) => {
    // 1. Update attendance & sync to server
    const targetKey = `${params.attendanceDate}_${selectedClass}`;
    const updatedAtt = { ...attendanceData, [params.studentId]: params.attendanceStatus };
    setAttendanceData(updatedAtt);
    localStorage.setItem(`SMPIA9_ATTENDANCE_${selectedClass}`, JSON.stringify(updatedAtt));
    if (params.attendanceNote) {
      setAttendanceNotes((prev) => ({ ...prev, [params.studentId]: params.attendanceNote }));
    }
    if (onUpdateAttendance) {
      onUpdateAttendance({
        dateKey: targetKey,
        attendanceMap: updatedAtt,
        notesMap: params.attendanceNote ? { [params.studentId]: params.attendanceNote } : undefined,
      });
    }
    setAttendanceDate(params.attendanceDate);

    // 2. Update hafalan setoran if provided
    if (params.hafalanRecord) {
      const student = students.find((s) => s.id === params.studentId);
      const curReport = reports[params.studentId];
      if (student && curReport) {
        const filtered = curReport.tahfizRecords.filter((r) => r.surahNumber !== params.hafalanRecord!.surahNumber);
        const updatedRecords = [params.hafalanRecord, ...filtered];
        const totalAyat = updatedRecords.reduce((acc, r) => acc + (r.ayatTo - r.ayatFrom + 1), 0);
        const uniqueSurahs = Array.from(new Set(updatedRecords.map((r) => r.surahNumber)));
        const targetCount = student.targetSurahCount || 37;
        const completionPct = Math.min(100, Math.round((uniqueSurahs.length / targetCount) * 100));

        const updatedReport: StudentReportData = {
          ...curReport,
          tahfizRecords: updatedRecords,
          summaryHafalan: {
            ...curReport.summaryHafalan,
            totalSurahLulus: uniqueSurahs.length,
            totalAyatHafal: totalAyat,
            completionPercentage: completionPct,
          },
        };
        onUpdateReport(params.studentId, updatedReport);
      }
    }

    setSaveSuccessMsg(`Data kehadiran (${formatIndonesianDate(params.attendanceDate)}) dan setoran santri berhasil dicatat!`);
    setTimeout(() => setSaveSuccessMsg(null), 3500);
  };

  // Live Al-Qur'an Simakan Save Handler
  const handleSaveSimakanResult = (newRecord: TahfizSurahRecord) => {
    if (!simakanStudent) return;
    const currentReport = reports[simakanStudent.id];
    if (!currentReport) return;

    const filtered = currentReport.tahfizRecords.filter((r) => r.surahNumber !== newRecord.surahNumber);
    const updatedRecords = [newRecord, ...filtered];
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
    setTahfizMatrixData((prev) => ({
      ...prev,
      [simakanStudent.id]: {
        ...(prev[simakanStudent.id] || {}),
        [newRecord.surahNumber]: String(newRecord.gradeScore),
      },
    }));
    setSimakanStudent(null);
    setSaveSuccessMsg(`Hasil simakan Al-Qur'an ${simakanStudent.name} (${newRecord.surahName} Nilai: ${newRecord.gradeScore}) berhasil dicatat!`);
    setTimeout(() => setSaveSuccessMsg(null), 4000);
  };

  // Local editable state for Nilai Iqra Matrix: studentId -> aspectId -> score
  // Also statusOverride: studentId -> jilid -> status
  const [iqraMatrixData, setIqraMatrixData] = useState<Record<string, Record<string, string>>>(() => {
    const initial: Record<string, Record<string, string>> = {};
    students.forEach((s) => {
      const rep = reports[s.id];
      initial[s.id] = extractIqraMatrixFromAspects(rep?.tahsin?.aspects);
    });
    return initial;
  });

  const [iqraStatusData, setIqraStatusData] = useState<Record<string, Record<number, string>>>(() => {
    const initial: Record<string, Record<number, string>> = {};
    students.forEach((s) => {
      initial[s.id] = {};
      const rep = reports[s.id];
      if (rep && rep.tahsin.jilidHistory) {
        Object.entries(rep.tahsin.jilidHistory).forEach(([j, rec]: [string, any]) => {
          initial[s.id][Number(j)] = formatIqraStatusForMatrix(Number(j), rec);
        });
      }
    });
    return initial;
  });

  // Local editable state for Tahfiz Matrix: studentId -> surahNumber -> score (string)
  const [tahfizMatrixData, setTahfizMatrixData] = useState<Record<string, Record<number, string>>>(() => {
    const initial: Record<string, Record<number, string>> = {};
    students.forEach((s) => {
      initial[s.id] = {};
      const rep = reports[s.id];
      if (rep && rep.tahfizRecords) {
        rep.tahfizRecords.forEach((rec) => {
          initial[s.id][rec.surahNumber] = rec.gradeScore ? String(rec.gradeScore) : '-';
        });
      }
    });
    return initial;
  });

  // Local editable state for Nilai Al-Qur'an Matrix & Capaian: studentId -> AlQuranMatrixItem
  // Tajwid, Makhorijul Huruf, Kelancaran, Capaian Surat & Ayat
  const [alQuranMatrixData, setAlQuranMatrixData] = useState<Record<string, {
    tajwid: string;
    makhraj: string;
    kelancaran: string;
    capaianSuratAyat: string;
  }>>(() => {
    const initial: Record<string, { tajwid: string; makhraj: string; kelancaran: string; capaianSuratAyat: string }> = {};
    students.forEach((s) => {
      const rep = reports[s.id];
      const alq = rep?.tahsin?.alQuranExam;
      const defaultCapaian = getAlQuranCapaianSuratAyat(s, rep?.tahsin, rep?.tahfizRecords);
      initial[s.id] = {
        tajwid: alq?.tajwidScore !== undefined ? String(alq.tajwidScore) : rep?.tahsin?.ahkamutTajwid ? String(rep.tahsin.ahkamutTajwid) : '94',
        makhraj: alq?.makhrajScore !== undefined ? String(alq.makhrajScore) : rep?.tahsin?.makharijulHuruf ? String(rep.tahsin.makharijulHuruf) : '93',
        kelancaran: alq?.kelancaranScore !== undefined ? String(alq.kelancaranScore) : rep?.tahsin?.fashahahTartil ? String(rep.tahsin.fashahahTartil) : '95',
        capaianSuratAyat: alq?.surahUjian && !alq.surahUjian.includes("Al-A'la s.d. An-Nas") && (alq.surahUjian.includes(':') || alq.surahUjian.includes('QS.'))
          ? alq.surahUjian
          : defaultCapaian,
      };
    });
    return initial;
  });

  // Keep live mirror refs so auto-sync, quick-fill, and preview always read the latest edits synchronously
  const iqraMatrixRef = useRef(iqraMatrixData);
  const iqraStatusRef = useRef(iqraStatusData);
  const tahfizMatrixRef = useRef(tahfizMatrixData);
  const alQuranMatrixRef = useRef(alQuranMatrixData);
  const reportsRef = useRef(reports);
  const studentsRef = useRef(students);
  const currentTeacherRef = useRef(currentTeacher);
  const onUpdateReportRef = useRef(onUpdateReport);
  const onBatchUpdateReportsRef = useRef(onBatchUpdateReports);

  iqraMatrixRef.current = iqraMatrixData;
  iqraStatusRef.current = iqraStatusData;
  tahfizMatrixRef.current = tahfizMatrixData;
  alQuranMatrixRef.current = alQuranMatrixData;
  reportsRef.current = reports;
  studentsRef.current = students;
  currentTeacherRef.current = currentTeacher;
  onUpdateReportRef.current = onUpdateReport;
  onBatchUpdateReportsRef.current = onBatchUpdateReports;

  // Keep local matrix updated whenever reports prop updates from cloud sync or modals
  useEffect(() => {
    setIqraMatrixData((prev) => {
      const next = { ...prev };
      students.forEach((s) => {
        if (dirtyIqraStudentsRef.current.has(s.id)) return;
        const rep = reports[s.id];
        if (rep && rep.tahsin.aspects) {
          next[s.id] = extractIqraMatrixFromAspects(rep.tahsin.aspects);
        }
      });
      iqraMatrixRef.current = next;
      return next;
    });

    setIqraStatusData((prev) => {
      const next = { ...prev };
      students.forEach((s) => {
        if (dirtyIqraStudentsRef.current.has(s.id)) return;
        const rep = reports[s.id];
        if (rep && rep.tahsin.jilidHistory) {
          const updatedStatus: Record<number, string> = {};
          Object.entries(rep.tahsin.jilidHistory).forEach(([j, rec]: [string, any]) => {
            updatedStatus[Number(j)] = formatIqraStatusForMatrix(Number(j), rec);
          });
          next[s.id] = updatedStatus;
        }
      });
      iqraStatusRef.current = next;
      return next;
    });

    setTahfizMatrixData((prev) => {
      const next = { ...prev };
      students.forEach((s) => {
        if (dirtyTahfizStudentsRef.current.has(s.id)) return;
        const rep = reports[s.id];
        if (rep && rep.tahfizRecords) {
          const updatedRow: Record<number, string> = {};
          rep.tahfizRecords.forEach((rec) => {
            updatedRow[rec.surahNumber] = rec.gradeScore ? String(rec.gradeScore) : '-';
          });
          next[s.id] = updatedRow;
        }
      });
      tahfizMatrixRef.current = next;
      return next;
    });

    setAlQuranMatrixData((prev) => {
      const next = { ...prev };
      students.forEach((s) => {
        if (dirtyAlQuranStudentsRef.current.has(s.id)) return;
        const rep = reports[s.id];
        if (rep) {
          const alq = rep.tahsin?.alQuranExam;
          const defaultCapaian = getAlQuranCapaianSuratAyat(s, rep.tahsin, rep.tahfizRecords);
          next[s.id] = {
            tajwid: alq?.tajwidScore !== undefined ? String(alq.tajwidScore) : rep.tahsin?.ahkamutTajwid ? String(rep.tahsin.ahkamutTajwid) : '94',
            makhraj: alq?.makhrajScore !== undefined ? String(alq.makhrajScore) : rep.tahsin?.makharijulHuruf ? String(rep.tahsin.makharijulHuruf) : '93',
            kelancaran: alq?.kelancaranScore !== undefined ? String(alq.kelancaranScore) : rep.tahsin?.fashahahTartil ? String(rep.tahsin.fashahahTartil) : '95',
            capaianSuratAyat: alq?.surahUjian && !alq.surahUjian.includes("Al-A'la s.d. An-Nas") && (alq.surahUjian.includes(':') || alq.surahUjian.includes('QS.'))
              ? alq.surahUjian
              : defaultCapaian,
          };
        }
      });
      alQuranMatrixRef.current = next;
      return next;
    });
  }, [reports, students]);

  // Sanitize numeric score cell input (e.g. typing "90" after "-" -> "90")
  const sanitizeMatrixScoreInput = (raw: string): string => {
    if (raw === '' || raw === '-') return raw;
    const stripped = raw.replace(/-/g, '').replace(/[^0-9]/g, '');
    if (!stripped) return '-';
    return stripped;
  };

  // Build updated StudentReportData cleanly from Excel matrix snapshot
  const buildUpdatedReportFromMatrix = (
    student: Student,
    currentReport: StudentReportData,
    snapshot?: {
      iqraData?: Record<string, string>;
      statusData?: Record<number, string>;
      tahfizData?: Record<number, string>;
      alqData?: {
        tajwid: string;
        makhraj: string;
        kelancaran: string;
        capaianSuratAyat: string;
      };
    }
  ): StudentReportData => {
    const sIqraData = snapshot?.iqraData ?? iqraMatrixRef.current[student.id] ?? {};
    const sStatusData = snapshot?.statusData ?? iqraStatusRef.current[student.id] ?? {};
    const sTahfizData = snapshot?.tahfizData ?? tahfizMatrixRef.current[student.id] ?? {};
    const alqData = snapshot?.alqData ?? alQuranMatrixRef.current[student.id];
    const todayIso = new Date().toISOString().split('T')[0];

    // 1. Canonical Tahsin Aspects (Iqro 1-6)
    const canonicalAspectIds = new Set<string>();
    ALAZHAR_TAHSIN_CURRICULUM.filter((g) => g.jilid <= 6).forEach((g) =>
      g.aspects.forEach((a) => canonicalAspectIds.add(a.id))
    );

    const existingNonCurriculum = (currentReport.tahsin.aspects || []).filter((asp) => {
      const legacyKey = CANONICAL_TO_SPREADSHEET_IQRA_KEY[asp.key] || asp.key;
      const inSpreadsheet = IQRA_SECTIONS.some((sec) => sec.aspects.some((a) => a.id === legacyKey));
      return !canonicalAspectIds.has(asp.key) && !inSpreadsheet;
    });

    const updatedAspects: IqroMaterialAspect[] = [...existingNonCurriculum];

    ALAZHAR_TAHSIN_CURRICULUM.filter((g) => g.jilid <= 6).forEach((group) => {
      group.aspects.forEach((canonAsp) => {
        const spreadsheetKey = CANONICAL_TO_SPREADSHEET_IQRA_KEY[canonAsp.id] || canonAsp.id;
        const rawVal = sIqraData[spreadsheetKey];
        if (rawVal === undefined || rawVal === '' || rawVal === '-') return;
        const parsedNum = parseInt(String(rawVal).trim(), 10);
        if (isNaN(parsedNum)) return;
        const num = Math.min(100, Math.max(0, parsedNum));
        updatedAspects.push({
          key: canonAsp.id,
          name: canonAsp.name,
          score: num,
          predicate: getPredicate(num),
          criteria: num >= 91 ? 'Sangat Baik' : num >= 81 ? 'Baik' : 'Cukup',
        });
      });
    });

    // 2. Sync jilidHistory for Iqro 1-6 & resolve active jilid
    const updatedJilidHistory: Record<IqroJilid, IqroJilidRecord> = {
      ...((currentReport.tahsin.jilidHistory || {}) as Record<IqroJilid, IqroJilidRecord>),
    };
    let highestActiveJilid = 0;

    IQRA_SECTIONS.forEach((sec) => {
      const j = sec.jilid as IqroJilid;
      const prevHist = updatedJilidHistory[j];
      const secScores: number[] = [];
      sec.aspects.forEach((asp) => {
        const raw = sIqraData[asp.id];
        if (raw !== undefined && raw !== '' && raw !== '-') {
          const parsedNum = parseInt(String(raw).trim(), 10);
          if (!isNaN(parsedNum)) secScores.push(Math.min(100, Math.max(0, parsedNum)));
        }
      });

      const rawStatusStr = sStatusData[sec.jilid]?.trim();
      const wasExplicitlyCleared = sec.aspects.some((a) =>
        Object.prototype.hasOwnProperty.call(sIqraData, a.id)
      );

      if (secScores.length === 0 && (!rawStatusStr || rawStatusStr === '-')) {
        if (prevHist && wasExplicitlyCleared) {
          delete updatedJilidHistory[j];
        }
        return;
      }

      highestActiveJilid = Math.max(highestActiveJilid, sec.jilid);
      const secAvg =
        secScores.length > 0
          ? Math.round(secScores.reduce((a, b) => a + b, 0) / secScores.length)
          : prevHist?.score || 85;

      let resolvedStatus: IqroStatus =
        prevHist?.status || (secAvg >= 80 ? 'Lulus (Naik Jilid)' : 'Perlu Pengulangan');
      const statusCheck = (rawStatusStr || '').toLowerCase();
      if (statusCheck.includes('tetap') || statusCheck.includes('ulang')) {
        resolvedStatus = 'Perlu Pengulangan';
      } else if (statusCheck.includes('naik') || statusCheck.includes('lulus')) {
        resolvedStatus = 'Lulus (Naik Jilid)';
      } else if (statusCheck.includes('sedang') || statusCheck.includes('tempuh')) {
        resolvedStatus = 'Sedang Ditempuh';
      } else if (secScores.length > 0) {
        resolvedStatus = secAvg >= 80 ? 'Lulus (Naik Jilid)' : 'Perlu Pengulangan';
      }

      const resolvedKet =
        rawStatusStr && rawStatusStr !== '-'
          ? rawStatusStr
          : resolvedStatus === 'Lulus (Naik Jilid)'
          ? sec.defaultPassStatus
          : sec.defaultFailStatus;

      const prevWasAuto =
        !prevHist?.notes ||
        prevHist.notes.startsWith('Target kurikulum') ||
        (prevHist.score !== undefined &&
          prevHist.notes === getAutomatedTahsinJilidNote(j, prevHist.score, student.name));

      updatedJilidHistory[j] = {
        ...(prevHist || {}),
        jilid: j,
        status: resolvedStatus,
        score: secAvg,
        predicate: getPredicate(secAvg),
        completedHalaman: prevHist?.completedHalaman || (resolvedStatus === 'Lulus (Naik Jilid)' ? 32 : 15),
        date: todayIso,
        keterangan: resolvedKet,
        notes: prevWasAuto ? getAutomatedTahsinJilidNote(j, secAvg, student.name) : prevHist!.notes,
      };
    });

    const validScores = updatedAspects.map((a) => a.score).filter((s) => s > 0);
    const newTahsinAvg =
      validScores.length > 0
        ? Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length)
        : currentReport.tahsin.averageScore || 85;

    // 3. Sync Tahfiz records using exact QURAN_SURAHS metadata
    const updatedTahfizRecords = [...(currentReport.tahfizRecords || [])];
    Object.entries(sTahfizData).forEach(([surahNumStr, scoreStr]) => {
      const sNum = parseInt(surahNumStr, 10);
      const meta = TAHFIZ_SPREADSHEET_SURAHS.find((s) => s.surahNumber === sNum);
      const fullMeta = QURAN_SURAHS.find((s) => s.number === sNum);
      if (!meta && !fullMeta) return;

      const existingIdx = updatedTahfizRecords.findIndex((r) => r.surahNumber === sNum);
      const scoreVal = String(scoreStr ?? '').trim();
      if (scoreVal && scoreVal !== '-') {
        const parsed = parseInt(scoreVal, 10);
        if (isNaN(parsed)) return;
        const numScore = Math.min(100, Math.max(0, parsed));
        const existingRec = existingIdx >= 0 ? updatedTahfizRecords[existingIdx] : undefined;
        const newRecord: TahfizSurahRecord = {
          id: existingRec?.id || `rec-${student.id}-${sNum}`,
          surahNumber: sNum,
          surahName: fullMeta?.name || meta?.name || existingRec?.surahName || `Surat ${sNum}`,
          juzNumber: fullMeta?.juz || meta?.juz || existingRec?.juzNumber || 30,
          ayatFrom: existingRec?.ayatFrom || 1,
          ayatTo: fullMeta?.totalAyat || existingRec?.ayatTo || 10,
          gradeScore: numScore,
          predicate: getPredicate(numScore),
          isMutqin: numScore >= 75,
          date: todayIso,
          examinerTeacherName:
            existingRec?.examinerTeacherName || currentTeacherRef.current?.name || 'Ustadz Pembimbing',
        };

        if (existingIdx >= 0) {
          updatedTahfizRecords[existingIdx] = newRecord;
        } else {
          updatedTahfizRecords.push(newRecord);
        }
      } else if (existingIdx >= 0 && (scoreVal === '-' || scoreVal === '')) {
        updatedTahfizRecords.splice(existingIdx, 1);
      }
    });

    const uniqueLulus = Array.from(
      new Set(updatedTahfizRecords.filter((r) => r.isMutqin).map((r) => r.surahNumber))
    );
    const totalAyat = updatedTahfizRecords.reduce((acc, r) => acc + Math.max(1, r.ayatTo - r.ayatFrom + 1), 0);
    const targetCount = student.targetSurahCount || 37;
    const completionPct = Math.min(100, Math.round((uniqueLulus.length / targetCount) * 100));

    const juzCompleted: number[] = [];
    if (updatedTahfizRecords.filter((r) => r.juzNumber === 30 && r.isMutqin).length >= 37) juzCompleted.push(30);
    if (updatedTahfizRecords.filter((r) => r.juzNumber === 29 && r.isMutqin).length >= 11) juzCompleted.push(29);
    if (updatedTahfizRecords.filter((r) => r.juzNumber === 28 && r.isMutqin).length >= 9) juzCompleted.push(28);

    // 4. Sync Al-Qur'an Exam & Capaian Surat & Ayat
    const prevAlq = currentReport.tahsin.alQuranExam;
    const parseAlqField = (raw: string | undefined, fallback: number): number => {
      const trimmed = String(raw ?? '').trim();
      if (!trimmed || trimmed === '-') return fallback;
      const p = parseInt(trimmed, 10);
      return isNaN(p) ? fallback : Math.min(100, Math.max(0, p));
    };

    const tScore = parseAlqField(alqData?.tajwid, prevAlq?.tajwidScore ?? currentReport.tahsin.ahkamutTajwid ?? 94);
    const mScore = parseAlqField(alqData?.makhraj, prevAlq?.makhrajScore ?? currentReport.tahsin.makharijulHuruf ?? 93);
    const kScore = parseAlqField(alqData?.kelancaran, prevAlq?.kelancaranScore ?? currentReport.tahsin.fashahahTartil ?? 95);
    const alqAvg = Math.round((tScore + mScore + kScore) / 3);
    const alqPred = getPredicate(alqAvg);
    const capaianText =
      alqData?.capaianSuratAyat?.trim() ||
      getAlQuranCapaianSuratAyat(student, currentReport.tahsin, updatedTahfizRecords);

    const autoEvaluation = generateAlQuranExamAutoEvaluation({
      tajwidScore: tScore,
      makhrajScore: mScore,
      kelancaranScore: kScore,
      studentName: student.name,
      customNotes: prevAlq?.customNotes,
      surahUjian: capaianText,
    });

    const updatedAlQuranExam: AlQuranExamRecord = {
      ...(prevAlq || {}),
      tajwidScore: tScore,
      makhrajScore: mScore,
      kelancaranScore: kScore,
      averageScore: alqAvg,
      letterGrade: getLetterScore(alqAvg),
      predicate: alqPred,
      status: alqAvg >= 71 ? 'Lulus' : 'Perlu Pembinaan',
      surahUjian: capaianText,
      autoEvaluation,
      date: todayIso,
      examinerName:
        currentTeacherRef.current?.name || prevAlq?.examinerName || 'Andi Krisdianto, S.Pd.I',
    };

    // 5. Sync Bagian B Rapot: examResults (Tahfiz & Tahsin)
    const validTahfizScores = updatedTahfizRecords.map((r) => r.gradeScore).filter((s) => s > 0);
    const derivedTahfizAvg =
      validTahfizScores.length > 0
        ? Math.round(validTahfizScores.reduce((a, b) => a + b, 0) / validTahfizScores.length)
        : currentReport.examResults?.[0]?.score ?? 92;

    const tahfizAutoNote =
      derivedTahfizAvg >= 91
        ? `Hafalan Ananda ${student.name} sangat mutqin, makharijul huruf tepat, waqaf-ibtida' tertib, dan tartil.`
        : derivedTahfizAvg >= 81
        ? `Hafalan baik dan lancar, perlu meningkatkan ketelitian pada sambung ayat dan tanda waqaf.`
        : `Hafalan cukup, disarankan memperbanyak frekuensi muroja'ah mandiri dan simakan di rumah.`;

    const prevExam1 = currentReport.examResults?.[0];
    const prevExam2 = currentReport.examResults?.[1];
    const examinerLabel =
      currentTeacherRef.current?.name || prevExam1?.examinerName || 'Ustadz Pembimbing';

    const toPredLabel = (sc: number): ExamResult['predicate'] =>
      sc >= 91 ? 'Mumtaz' : sc >= 81 ? 'Jayyid Jiddan' : sc >= 71 ? 'Jayyid' : sc >= 61 ? 'Maqbul' : 'Rasib';

    const updatedExamResults: ExamResult[] = [
      {
        ...(prevExam1 || {}),
        id: 'exam-1',
        name: "Tahfiz Al-Qur'an (Kelancaran & Ketepatan Hafalan)",
        category: 'Tahfiz',
        score: derivedTahfizAvg,
        letterGrade: getLetterScore(derivedTahfizAvg),
        predicate: toPredLabel(derivedTahfizAvg),
        notes: validTahfizScores.length > 0 ? tahfizAutoNote : prevExam1?.notes || tahfizAutoNote,
        date: todayIso,
        examinerName: examinerLabel,
      },
      {
        ...(prevExam2 || {}),
        id: 'exam-2',
        name: "Tahsin Al-Qur'an (Tajwid, Makhorijul Huruf & Kelancaran)",
        category: 'Tahsin',
        score: alqAvg,
        letterGrade: getLetterScore(alqAvg),
        predicate: toPredLabel(alqAvg),
        notes: autoEvaluation,
        date: todayIso,
        examinerName: examinerLabel,
      },
    ];

    const activeJilid = (highestActiveJilid > 0 ? highestActiveJilid : currentReport.tahsin.jilid) as IqroJilid;
    const activeJilidStatus: IqroStatus =
      updatedJilidHistory[activeJilid]?.status || currentReport.tahsin.jilidStatus;
    const updatedLevelBook =
      highestActiveJilid > 0
        ? `Iqro' Jilid ${activeJilid} (Hal. ${currentReport.tahsin.halaman || 30}) - AMM Yogyakarta`
        : currentReport.tahsin.levelBook;

    return {
      ...currentReport,
      tahsin: {
        ...currentReport.tahsin,
        jilid: activeJilid,
        jilidStatus: activeJilidStatus,
        levelBook: updatedLevelBook,
        aspects: updatedAspects,
        averageScore: newTahsinAvg,
        overallPredicate: getPredicate(newTahsinAvg),
        lastUpdated: todayIso,
        jilidHistory: updatedJilidHistory,
        alQuranExam: updatedAlQuranExam,
        makharijulHuruf: mScore,
        ahkamutTajwid: tScore,
        fashahahTartil: kScore,
      },
      tahfizRecords: updatedTahfizRecords,
      examResults: updatedExamResults,
      summaryHafalan: {
        ...currentReport.summaryHafalan,
        totalSurahLulus: uniqueLulus.length,
        totalAyatHafal: totalAyat,
        juzCompleted: juzCompleted.length > 0 ? juzCompleted : currentReport.summaryHafalan?.juzCompleted || [],
        completionPercentage: completionPct,
      },
    };
  };

  // Commit batch of student IDs to global reports + cloud sync
  const commitStudentIdsToReports = (
    studentIds: string[],
    overrideMatrices?: {
      iqra?: Record<string, Record<string, string>>;
      status?: Record<string, Record<number, string>>;
      tahfiz?: Record<string, Record<number, string>>;
      alQuran?: Record<
        string,
        { tajwid: string; makhraj: string; kelancaran: string; capaianSuratAyat: string }
      >;
    }
  ): Record<string, StudentReportData> => {
    const uniqueIds = Array.from(new Set(studentIds));
    const updatedBatch: Record<string, StudentReportData> = {};

    uniqueIds.forEach((id) => {
      const student = studentsRef.current.find((s) => s.id === id);
      const currentReport = reportsRef.current[id];
      if (!student || !currentReport) return;

      updatedBatch[id] = buildUpdatedReportFromMatrix(student, currentReport, {
        iqraData: overrideMatrices?.iqra?.[id] ?? iqraMatrixRef.current[id],
        statusData: overrideMatrices?.status?.[id] ?? iqraStatusRef.current[id],
        tahfizData: overrideMatrices?.tahfiz?.[id] ?? tahfizMatrixRef.current[id],
        alqData: overrideMatrices?.alQuran?.[id] ?? alQuranMatrixRef.current[id],
      });

      dirtyIqraStudentsRef.current.delete(id);
      dirtyTahfizStudentsRef.current.delete(id);
      dirtyAlQuranStudentsRef.current.delete(id);
      pendingAutoSyncIdsRef.current.delete(id);
    });

    const keys = Object.keys(updatedBatch);
    if (keys.length === 1) {
      onUpdateReportRef.current(keys[0], updatedBatch[keys[0]]);
    } else if (keys.length > 1) {
      if (onBatchUpdateReportsRef.current) {
        onBatchUpdateReportsRef.current(updatedBatch);
      } else {
        keys.forEach((id) => onUpdateReportRef.current(id, updatedBatch[id]));
      }
    }

    return updatedBatch;
  };

  const flushPendingAutoSync = () => {
    if (autoSyncTimerRef.current) {
      clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = null;
    }
    const idSet = new Set<string>();
    pendingAutoSyncIdsRef.current.forEach((id) => idSet.add(id));
    dirtyIqraStudentsRef.current.forEach((id) => idSet.add(id));
    dirtyTahfizStudentsRef.current.forEach((id) => idSet.add(id));
    dirtyAlQuranStudentsRef.current.forEach((id) => idSet.add(id));
    const ids: string[] = [];
    idSet.forEach((id) => ids.push(id));
    if (ids.length === 0) return;
    commitStudentIdsToReports(ids);
  };

  const scheduleAutoSyncForStudent = (studentId: string) => {
    pendingAutoSyncIdsRef.current.add(studentId);
    if (autoSyncTimerRef.current) {
      clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = setTimeout(() => {
      flushPendingAutoSync();
    }, 450);
  };

  // Flush any pending matrix edits automatically if teacher navigates back to Dashboard
  useEffect(() => {
    return () => {
      flushPendingAutoSync();
    };
  }, []);

  // Immediately sync latest matrix edits for a student and open their A4 Rapot Preview
  const handleOpenStudentRapotPreview = (student: Student) => {
    const currentReport = reportsRef.current[student.id];
    if (!currentReport) return;
    const batch = commitStudentIdsToReports([student.id]);
    const freshReport = batch[student.id] || currentReport;
    setPreviewStudentReport(freshReport);
  };

  // Handlers for Al-Qur'an Matrix editing
  const handleAlQuranCellChange = (
    studentId: string,
    field: 'tajwid' | 'makhraj' | 'kelancaran' | 'capaianSuratAyat',
    value: string
  ) => {
    dirtyAlQuranStudentsRef.current.add(studentId);
    const nextVal = field === 'capaianSuratAyat' ? value : sanitizeMatrixScoreInput(value);
    const cur = alQuranMatrixRef.current[studentId] || {
      tajwid: '94',
      makhraj: '93',
      kelancaran: '95',
      capaianSuratAyat: "QS. An-Naba': 1 - 40",
    };
    const nextMap = {
      ...alQuranMatrixRef.current,
      [studentId]: {
        ...cur,
        [field]: nextVal,
      },
    };
    alQuranMatrixRef.current = nextMap;
    setAlQuranMatrixData(nextMap);
    scheduleAutoSyncForStudent(studentId);
  };

  // Helper calculations for Al-Qur'an stats
  const getAlQuranStats = (studentId: string) => {
    const data = alQuranMatrixData[studentId];
    if (!data) return { rerata: '-', predikat: '-', capaian: '-' };

    const t = parseFloat(data.tajwid);
    const m = parseFloat(data.makhraj);
    const k = parseFloat(data.kelancaran);

    const validScores = [t, m, k].filter((val) => !isNaN(val) && val > 0);
    if (validScores.length === 0) {
      return {
        rerata: '-',
        predikat: '-',
        capaian: data.capaianSuratAyat || '-',
      };
    }

    const avg = Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length);
    return {
      rerata: String(avg),
      predikat: getPredicate(avg),
      capaian: data.capaianSuratAyat || '-',
    };
  };

  // Handlers for Nilai Iqra Matrix editing
  const handleIqraCellChange = (studentId: string, aspectId: string, value: string) => {
    dirtyIqraStudentsRef.current.add(studentId);
    const nextVal = sanitizeMatrixScoreInput(value);
    const nextMap = {
      ...iqraMatrixRef.current,
      [studentId]: {
        ...(iqraMatrixRef.current[studentId] || {}),
        [aspectId]: nextVal,
      },
    };
    iqraMatrixRef.current = nextMap;
    setIqraMatrixData(nextMap);
    scheduleAutoSyncForStudent(studentId);
  };

  const handleIqraStatusChange = (studentId: string, jilid: number, value: string) => {
    dirtyIqraStudentsRef.current.add(studentId);
    const nextMap = {
      ...iqraStatusRef.current,
      [studentId]: {
        ...(iqraStatusRef.current[studentId] || {}),
        [jilid]: value,
      },
    };
    iqraStatusRef.current = nextMap;
    setIqraStatusData(nextMap);
    scheduleAutoSyncForStudent(studentId);
  };

  // Handlers for Tahfiz Matrix editing
  const handleTahfizCellChange = (studentId: string, surahNumber: number, value: string) => {
    dirtyTahfizStudentsRef.current.add(studentId);
    const nextVal = sanitizeMatrixScoreInput(value);
    const nextMap = {
      ...tahfizMatrixRef.current,
      [studentId]: {
        ...(tahfizMatrixRef.current[studentId] || {}),
        [surahNumber]: nextVal,
      },
    };
    tahfizMatrixRef.current = nextMap;
    setTahfizMatrixData(nextMap);
    scheduleAutoSyncForStudent(studentId);
  };

  // Helper calculations for an Iqra Jilid Section
  const getSectionStats = (studentId: string, section: typeof IQRA_SECTIONS[0]) => {
    const sData = iqraMatrixData[studentId] || {};
    let sum = 0;
    let count = 0;
    let hasAnyValue = false;

    section.aspects.forEach((asp) => {
      const raw = sData[asp.id];
      if (raw !== undefined && raw !== '' && raw !== '-') {
        const num = parseFloat(raw);
        if (!isNaN(num)) {
          sum += num;
          count += 1;
          hasAnyValue = true;
        }
      }
    });

    if (!hasAnyValue) {
      return {
        jumlah: '-',
        rerata: '-',
        recommendedStatus: '-',
      };
    }

    const rerataNum = count > 0 ? sum / count : 0;
    const rerata = rerataNum > 0 ? rerataNum.toFixed(1) : '-';
    const recommendedStatus = rerataNum >= 80 ? section.defaultPassStatus : section.defaultFailStatus;

    return {
      jumlah: sum > 0 ? String(Math.round(sum)) : '-',
      rerata,
      recommendedStatus,
    };
  };

  // Calculate Overall Rata-Rata for Nilai Iqra
  const getOverallIqraAverage = (studentId: string) => {
    let totalScore = 0;
    let totalAspects = 0;
    const sData = iqraMatrixData[studentId] || {};

    IQRA_SECTIONS.forEach((sec) => {
      sec.aspects.forEach((asp) => {
        const raw = sData[asp.id];
        if (raw !== undefined && raw !== '' && raw !== '-') {
          const num = parseFloat(raw);
          if (!isNaN(num)) {
            totalScore += num;
            totalAspects += 1;
          }
        }
      });
    });

    if (totalAspects === 0) return '-';
    // Weighted formula as in Excel sample
    return (totalScore / totalAspects).toFixed(2);
  };

  // Save changes to Global Reports & local state
  const handleSaveAllToReports = () => {
    if (autoSyncTimerRef.current) {
      clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = null;
    }

    const idSet = new Set<string>();
    filteredStudents.forEach((s) => idSet.add(s.id));
    pendingAutoSyncIdsRef.current.forEach((id) => idSet.add(id));
    dirtyIqraStudentsRef.current.forEach((id) => idSet.add(id));
    dirtyTahfizStudentsRef.current.forEach((id) => idSet.add(id));
    dirtyAlQuranStudentsRef.current.forEach((id) => idSet.add(id));
    const targetIds: string[] = [];
    idSet.forEach((id) => targetIds.push(id));

    const updatedBatch = commitStudentIdsToReports(targetIds);
    const savedCount = Object.keys(updatedBatch).length || filteredStudents.length;

    setSaveSuccessMsg(
      `Berhasil menyimpan & menghubungkan nilai ${savedCount} santri ke Rapot resmi & Server.`
    );
    setTimeout(() => setSaveSuccessMsg(null), 4000);
  };

  // Toggle/Open fast grading bar without browser confirm()
  const handleAutoFillPassingGrades = () => {
    if (activeSheet === 'absen' || activeSheet === 'rapot') {
      setActiveSheet('iqra');
      setShowQuickFillBar(true);
    } else {
      setShowQuickFillBar((prev) => !prev);
    }
  };

  // Batch Quick-Fill for Iqro 1-6 & Al-Qur'an (immediately syncs to Rapot)
  const handleApplyIqraBatch = ({
    target,
    score,
    overwrite,
  }: {
    target: 'all' | 1 | 2 | 3 | 4 | 5 | 6 | 'alquran';
    score: string;
    overwrite: boolean;
  }) => {
    if (filteredStudents.length === 0) return;

    if (target === 'alquran') {
      const fallbackScore = score === '-' ? '-' : score;
      const nextAlq = { ...alQuranMatrixRef.current };
      filteredStudents.forEach((student) => {
        const cur = nextAlq[student.id] || {
          tajwid: '94',
          makhraj: '93',
          kelancaran: '95',
          capaianSuratAyat: getAlQuranCapaianSuratAyat(
            student,
            reportsRef.current[student.id]?.tahsin,
            reportsRef.current[student.id]?.tahfizRecords
          ),
        };
        nextAlq[student.id] = {
          ...cur,
          tajwid: overwrite || !cur.tajwid || cur.tajwid === '-' ? fallbackScore : cur.tajwid,
          makhraj: overwrite || !cur.makhraj || cur.makhraj === '-' ? fallbackScore : cur.makhraj,
          kelancaran: overwrite || !cur.kelancaran || cur.kelancaran === '-' ? fallbackScore : cur.kelancaran,
        };
      });
      alQuranMatrixRef.current = nextAlq;
      setAlQuranMatrixData(nextAlq);

      commitStudentIdsToReports(
        filteredStudents.map((s) => s.id),
        { alQuran: nextAlq }
      );

      setSaveSuccessMsg(
        score === '-'
          ? `Nilai Ujian Al-Qur'an untuk ${filteredStudents.length} santri dikosongkan & langsung tersambung ke Rapot.`
          : `Nilai Ujian Al-Qur'an (${score}) untuk ${filteredStudents.length} santri otomatis tersambung ke Rapot!`
      );
      setTimeout(() => setSaveSuccessMsg(null), 4000);
      return;
    }

    const targetSections =
      target === 'all' ? IQRA_SECTIONS : IQRA_SECTIONS.filter((sec) => sec.jilid === target);

    const nextIqra = { ...iqraMatrixRef.current };
    filteredStudents.forEach((student) => {
      const rowCopy = { ...(nextIqra[student.id] || {}) };
      targetSections.forEach((sec) => {
        sec.aspects.forEach((asp) => {
          const cur = rowCopy[asp.id];
          if (overwrite || !cur || cur === '-') {
            rowCopy[asp.id] = score;
          }
        });
      });
      nextIqra[student.id] = rowCopy;
    });
    iqraMatrixRef.current = nextIqra;
    setIqraMatrixData(nextIqra);

    const numVal = parseInt(score, 10);
    const nextStatus = { ...iqraStatusRef.current };
    filteredStudents.forEach((student) => {
      const stCopy = { ...(nextStatus[student.id] || {}) };
      targetSections.forEach((sec) => {
        if (score === '-') {
          if (overwrite) delete stCopy[sec.jilid];
        } else if (overwrite || !stCopy[sec.jilid] || stCopy[sec.jilid] === '-') {
          stCopy[sec.jilid] = !isNaN(numVal) && numVal < 80 ? sec.defaultFailStatus : sec.defaultPassStatus;
        }
      });
      nextStatus[student.id] = stCopy;
    });
    iqraStatusRef.current = nextStatus;
    setIqraStatusData(nextStatus);

    commitStudentIdsToReports(
      filteredStudents.map((s) => s.id),
      { iqra: nextIqra, status: nextStatus }
    );

    const label = target === 'all' ? 'Iqro 1–6' : `Iqro ${target}`;
    setSaveSuccessMsg(
      score === '-'
        ? `Nilai ${label} untuk ${filteredStudents.length} santri dikosongkan & langsung tersambung ke Rapot.`
        : `Nilai ${label} (${score}) untuk ${filteredStudents.length} santri otomatis tersambung ke Rapot!`
    );
    setTimeout(() => setSaveSuccessMsg(null), 4000);
  };

  // Batch Quick-Fill for Tahfiz (per Juz, visible, or single Surah column; immediately syncs to Rapot)
  const handleApplyTahfizBatch = ({
    targetType,
    surahNumber,
    score,
    overwrite,
  }: {
    targetType: TahfizQuickTarget;
    surahNumber?: number;
    score: string;
    overwrite: boolean;
  }) => {
    if (filteredStudents.length === 0) return;

    let targetSurahs = TAHFIZ_SPREADSHEET_SURAHS;
    let label = 'Surat Tahfiz';
    if (targetType === 'juz30') {
      targetSurahs = TAHFIZ_SPREADSHEET_SURAHS.filter((s) => s.juz === 30);
      label = 'Juz 30 (37 Surat)';
    } else if (targetType === 'juz29') {
      targetSurahs = TAHFIZ_SPREADSHEET_SURAHS.filter((s) => s.juz === 29);
      label = 'Juz 29 (11 Surat)';
    } else if (targetType === 'juz28') {
      targetSurahs = TAHFIZ_SPREADSHEET_SURAHS.filter((s) => s.juz === 28);
      label = 'Juz 28 (9 Surat)';
    } else if (targetType === 'juz27') {
      targetSurahs = TAHFIZ_SPREADSHEET_SURAHS.filter((s) => s.juz === 27);
      label = 'Juz 27 (7 Surat)';
    } else if (targetType === 'juz26') {
      targetSurahs = TAHFIZ_SPREADSHEET_SURAHS.filter((s) => s.juz === 26);
      label = 'Juz 26 (5 Surat)';
    } else if (targetType === 'visible') {
      targetSurahs = displayedTahfizSurahs;
      label = 'Surat Tampil';
    } else if (targetType === 'surah' && surahNumber) {
      targetSurahs = TAHFIZ_SPREADSHEET_SURAHS.filter((s) => s.surahNumber === surahNumber);
      label = targetSurahs[0] ? `QS. ${targetSurahs[0].name}` : `Surat #${surahNumber}`;
    }

    const nextTahfiz = { ...tahfizMatrixRef.current };
    filteredStudents.forEach((student) => {
      const rowCopy = { ...(nextTahfiz[student.id] || {}) };
      targetSurahs.forEach((surah) => {
        const cur = rowCopy[surah.surahNumber];
        if (overwrite || !cur || cur === '-') {
          rowCopy[surah.surahNumber] = score;
        }
      });
      nextTahfiz[student.id] = rowCopy;
    });
    tahfizMatrixRef.current = nextTahfiz;
    setTahfizMatrixData(nextTahfiz);

    commitStudentIdsToReports(
      filteredStudents.map((s) => s.id),
      { tahfiz: nextTahfiz }
    );

    setSaveSuccessMsg(
      score === '-'
        ? `Nilai ${label} untuk ${filteredStudents.length} santri dikosongkan & langsung tersambung ke Rapot.`
        : `Nilai ${label} (${score}) untuk ${filteredStudents.length} santri otomatis tersambung ke Rapot!`
    );
    setTimeout(() => setSaveSuccessMsg(null), 4000);
  };

  // Single-student quick fill for Iqro 1-6 (+ optional Al-Qur'an; immediately syncs to Rapot)
  const handleApplyStudentIqra = ({
    studentId,
    upToJilid,
    onlySingleJilid,
    score,
    includeAlQuran,
    statusType,
  }: {
    studentId: string;
    upToJilid: 1 | 2 | 3 | 4 | 5 | 6;
    onlySingleJilid: boolean;
    score: string;
    includeAlQuran: boolean;
    statusType: 'naik' | 'tetap';
  }) => {
    const targetSections = onlySingleJilid
      ? IQRA_SECTIONS.filter((s) => s.jilid === upToJilid)
      : IQRA_SECTIONS.filter((s) => s.jilid <= upToJilid);

    const rowCopy = { ...(iqraMatrixRef.current[studentId] || {}) };
    targetSections.forEach((sec) => {
      sec.aspects.forEach((asp) => {
        rowCopy[asp.id] = score;
      });
    });
    const nextIqra = { ...iqraMatrixRef.current, [studentId]: rowCopy };
    iqraMatrixRef.current = nextIqra;
    setIqraMatrixData(nextIqra);

    const stCopy = { ...(iqraStatusRef.current[studentId] || {}) };
    targetSections.forEach((sec) => {
      if (score === '-') {
        delete stCopy[sec.jilid];
      } else if (sec.jilid === upToJilid) {
        stCopy[sec.jilid] = statusType === 'naik' ? sec.defaultPassStatus : sec.defaultFailStatus;
      } else {
        stCopy[sec.jilid] = sec.defaultPassStatus;
      }
    });
    const nextStatus = { ...iqraStatusRef.current, [studentId]: stCopy };
    iqraStatusRef.current = nextStatus;
    setIqraStatusData(nextStatus);

    let nextAlq = alQuranMatrixRef.current;
    if (includeAlQuran) {
      const studentObj = studentsRef.current.find((s) => s.id === studentId);
      const cur = nextAlq[studentId] || {
        tajwid: '94',
        makhraj: '93',
        kelancaran: '95',
        capaianSuratAyat: getAlQuranCapaianSuratAyat(
          studentObj,
          reportsRef.current[studentId]?.tahsin,
          reportsRef.current[studentId]?.tahfizRecords
        ),
      };
      nextAlq = {
        ...nextAlq,
        [studentId]: {
          ...cur,
          tajwid: score,
          makhraj: score,
          kelancaran: score,
        },
      };
      alQuranMatrixRef.current = nextAlq;
      setAlQuranMatrixData(nextAlq);
    }

    commitStudentIdsToReports([studentId], {
      iqra: nextIqra,
      status: nextStatus,
      alQuran: nextAlq,
    });

    const stName = studentsRef.current.find((s) => s.id === studentId)?.name || 'Santri';
    setSaveSuccessMsg(
      `Nilai ${onlySingleJilid ? `Iqro ${upToJilid}` : `Iqro 1–${upToJilid}`} untuk ${stName} (${score}) otomatis tersambung ke Rapot!`
    );
    setTimeout(() => setSaveSuccessMsg(null), 3500);
  };

  // Single-student quick fill for Tahfiz (sequential from An-Naas up to target surah; immediately syncs to Rapot)
  const handleApplyStudentTahfiz = ({
    studentId,
    upToSurahNumber,
    score,
    overwrite,
  }: {
    studentId: string;
    upToSurahNumber: number;
    score: string;
    overwrite: boolean;
  }) => {
    const rangeSurahs = TAHFIZ_SPREADSHEET_SURAHS.filter((s) => s.surahNumber >= upToSurahNumber);
    const rowCopy = { ...(tahfizMatrixRef.current[studentId] || {}) };
    rangeSurahs.forEach((s) => {
      const cur = rowCopy[s.surahNumber];
      if (overwrite || !cur || cur === '-') {
        rowCopy[s.surahNumber] = score;
      }
    });
    const nextTahfiz = { ...tahfizMatrixRef.current, [studentId]: rowCopy };
    tahfizMatrixRef.current = nextTahfiz;
    setTahfizMatrixData(nextTahfiz);

    commitStudentIdsToReports([studentId], { tahfiz: nextTahfiz });

    const stName = studentsRef.current.find((s) => s.id === studentId)?.name || 'Santri';
    const targetName = TAHFIZ_SPREADSHEET_SURAHS.find((s) => s.surahNumber === upToSurahNumber)?.name || '';
    setSaveSuccessMsg(
      `Hafalan ${stName} (${rangeSurahs.length} surat s.d. QS. ${targetName}) nilai ${score} otomatis tersambung ke Rapot!`
    );
    setTimeout(() => setSaveSuccessMsg(null), 3500);
  };

  // Quick toggle for NAIK/TETAP JILID (immediately syncs to Rapot)
  const toggleIqraStatusQuick = (studentId: string, sec: (typeof IQRA_SECTIONS)[0]) => {
    const current = iqraStatusRef.current[studentId]?.[sec.jilid] || '';
    const isCurrentlyNaik = current.toUpperCase().includes('NAIK');
    const nextVal = isCurrentlyNaik ? sec.defaultFailStatus : sec.defaultPassStatus;
    const nextMap = {
      ...iqraStatusRef.current,
      [studentId]: {
        ...(iqraStatusRef.current[studentId] || {}),
        [sec.jilid]: nextVal,
      },
    };
    iqraStatusRef.current = nextMap;
    setIqraStatusData(nextMap);
    commitStudentIdsToReports([studentId], { status: nextMap });
  };

  // Smooth Enter / ArrowUp / ArrowDown navigation down the same column
  const handleGridKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    gridPrefix: 'iqra' | 'tahfiz',
    rowIdx: number,
    colKey: string | number
  ) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextInput = document.querySelector<HTMLInputElement>(
        `input[data-grid-cell="${gridPrefix}-${rowIdx + 1}-${colKey}"]`
      );
      if (nextInput) {
        nextInput.focus();
        nextInput.select();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevInput = document.querySelector<HTMLInputElement>(
        `input[data-grid-cell="${gridPrefix}-${rowIdx - 1}-${colKey}"]`
      );
      if (prevInput) {
        prevInput.focus();
        prevInput.select();
      }
    }
  };

  // Export all pengolahan nilai sheets to real Microsoft Excel (.xlsx) file
  const handleExportExcel = () => {
    try {
      exportPengolahanNilaiToExcel({
        students: filteredStudents,
        reports,
        iqraMatrixData,
        iqraStatusData,
        alQuranMatrixData,
        tahfizMatrixData,
        selectedClass,
        settings,
        attendanceData,
        attendanceNotes,
      });
      setSaveSuccessMsg(`File Excel (.xlsx) pengolahan nilai kelas ${selectedClass} berhasil diunduh!`);
      setTimeout(() => setSaveSuccessMsg(null), 3500);
    } catch (err: any) {
      alert(`Gagal mengekspor file Excel: ${err?.message || 'Error tidak diketahui'}`);
    }
  };

  // Apply grades imported from Excel file (Terintegrasi penuh 5 Sheet ke Rapot Resmi)
  const handleApplyImportedGrades = (parsedRows: ParsedStudentGradeRow[]) => {
    const updatedBatch: Record<string, StudentReportData> = {};

    // 1. Update both refs & state in PengolahanNilaiView synchronously
    const nextIqra: Record<string, Record<string, string>> = { ...iqraMatrixRef.current };
    const nextStatus: Record<string, Record<number, string>> = { ...iqraStatusRef.current };
    const nextAlQuran: Record<
      string,
      { tajwid: string; makhraj: string; kelancaran: string; capaianSuratAyat: string }
    > = { ...alQuranMatrixRef.current };
    const nextTahfiz: Record<string, Record<number, string>> = { ...tahfizMatrixRef.current };

    parsedRows.forEach((row) => {
      if (!row.studentId) return;

      nextIqra[row.studentId] = { ...(nextIqra[row.studentId] || {}) };
      Object.entries(row.iqraAspects).forEach(([aspId, score]) => {
        if (score && score !== '-') {
          nextIqra[row.studentId][aspId] = score;
        }
      });

      nextStatus[row.studentId] = { ...(nextStatus[row.studentId] || {}) };
      Object.entries(row.iqraStatus).forEach(([jNum, st]) => {
        if (st) nextStatus[row.studentId][Number(jNum)] = st;
      });
      Object.entries(row.iqraJilidKeterangan).forEach(([jNum, ket]) => {
        if (ket) nextStatus[row.studentId][Number(jNum)] = ket;
      });

      const curAlq = nextAlQuran[row.studentId] || {
        tajwid: '94',
        makhraj: '93',
        kelancaran: '95',
        capaianSuratAyat: "QS. An-Naba': 1 - 40",
      };
      nextAlQuran[row.studentId] = {
        tajwid: row.alQuran.tajwid !== undefined ? String(row.alQuran.tajwid) : curAlq.tajwid,
        makhraj: row.alQuran.makhraj !== undefined ? String(row.alQuran.makhraj) : curAlq.makhraj,
        kelancaran: row.alQuran.kelancaran !== undefined ? String(row.alQuran.kelancaran) : curAlq.kelancaran,
        capaianSuratAyat: row.alQuran.capaianSuratAyat || curAlq.capaianSuratAyat,
      };

      nextTahfiz[row.studentId] = { ...(nextTahfiz[row.studentId] || {}) };
      Object.entries(row.tahfizScores).forEach(([sNum, score]) => {
        if (score) nextTahfiz[row.studentId][Number(sNum)] = String(score);
      });
    });

    iqraMatrixRef.current = nextIqra;
    iqraStatusRef.current = nextStatus;
    alQuranMatrixRef.current = nextAlQuran;
    tahfizMatrixRef.current = nextTahfiz;

    setIqraMatrixData(nextIqra);
    setIqraStatusData(nextStatus);
    setAlQuranMatrixData(nextAlQuran);
    setTahfizMatrixData(nextTahfiz);

    setAttendanceNotes((prev) => {
      const next = { ...prev };
      parsedRows.forEach((row) => {
        if (row.studentId && row.notes) {
          next[row.studentId] = row.notes;
        }
      });
      return next;
    });

    // 2. Sync ALL parsed Excel sections to Global Rapot Reports immediately
    parsedRows.forEach((row) => {
      if (!row.studentId) return;
      const curReport = reportsRef.current[row.studentId] || reports[row.studentId];
      const student = studentsRef.current.find((s) => s.id === row.studentId);
      if (!curReport || !student) return;

      const updatedReport = mergeParsedExcelRowIntoReport({
        student,
        currentReport: curReport,
        parsedRow: row,
        teacherName: currentTeacher?.name || assignedTeacher.name,
      });

      updatedBatch[student.id] = updatedReport;
    });

    dirtyIqraStudentsRef.current.clear();
    dirtyTahfizStudentsRef.current.clear();
    dirtyAlQuranStudentsRef.current.clear();
    pendingAutoSyncIdsRef.current.clear();

    if (onBatchUpdateReports && Object.keys(updatedBatch).length > 0) {
      onBatchUpdateReports(updatedBatch);
    } else {
      Object.entries(updatedBatch).forEach(([id, rep]) => onUpdateReport(id, rep));
    }

    setSaveSuccessMsg(
      `Berhasil mengimpor dan mengintegrasikan nilai ${parsedRows.length} santri dari Program Excel langsung ke Rapot Resmi & Server!`
    );
    setTimeout(() => setSaveSuccessMsg(null), 5000);
  };

  // Export current active view to CSV
  const handleExportCSV = () => {
    if (activeSheet === 'absen') {
      let csvContent = 'data:text/csv;charset=utf-8,';
      const headers = [
        'No. Absen',
        'NISN',
        'NIS',
        'Nama Lengkap Santri',
        'L/P',
        'Kelas',
        'Status Presensi',
        'Target Kurikulum',
        'Capaian Tahsin',
        'Rata-rata Tahsin',
        'Predikat Tahsin',
        'Surat Tahfiz Terakhir',
        'Nilai Tahfiz',
        'Predikat Tahfiz',
        'Catatan Guru'
      ];
      csvContent += headers.map((h) => `"${h}"`).join(',') + '\n';

      filteredStudents.forEach((std, idx) => {
        const rep = reports[std.id];
        const pres = attendanceData[std.id] || 'H';
        const lastTahfiz = rep?.tahfizRecords?.[0];
        const row = [
          String(idx + 1),
          std.nisn,
          std.nis,
          std.name,
          std.gender,
          std.className,
          pres === 'H' ? 'Hadir' : pres === 'S' ? 'Sakit' : pres === 'I' ? 'Izin' : 'Alpa',
          std.targetJuz,
          rep?.tahsin?.levelBook || `Iqro' Jilid ${rep?.tahsin?.jilid || 6}`,
          String(rep?.tahsin?.averageScore || 85),
          rep?.tahsin?.overallPredicate || 'Mumtaz',
          lastTahfiz ? `${lastTahfiz.surahName} (Ayat ${lastTahfiz.ayatFrom}-${lastTahfiz.ayatTo})` : 'Belum Ada',
          lastTahfiz ? String(lastTahfiz.gradeScore) : '-',
          lastTahfiz ? lastTahfiz.predicate : '-',
          attendanceNotes[std.id] || rep?.adab?.generalNotes || '-'
        ];
        csvContent += row.map((r) => `"${r}"`).join(',') + '\n';
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `Absen_Penilaian_${selectedClass}_SMPIA9.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (activeSheet === 'iqra') {
      let csvContent = 'data:text/csv;charset=utf-8,';
      // Headers
      const headers = ['NO', 'NIS', 'NAMA', 'KELOMPOK'];
      IQRA_SECTIONS.forEach((sec) => {
        sec.aspects.forEach((asp) => headers.push(`${sec.label} - ${asp.name}`));
        headers.push(`${sec.label} - Jumlah`);
        headers.push(`${sec.label} - Rerata`);
        headers.push(`${sec.label} - Status`);
      });
      // Al-Qur'an Exam and Capaian columns
      headers.push("Al-Qur'an - Tajwid");
      headers.push("Al-Qur'an - Makhorijul Huruf");
      headers.push("Al-Qur'an - Kelancaran");
      headers.push("Al-Qur'an - Rerata");
      headers.push("Al-Qur'an - Predikat");
      headers.push("Al-Qur'an - Capaian Surat & Ayat");
      headers.push('Rata-Rata Total');
      csvContent += headers.map((h) => `"${h}"`).join(',') + '\n';

      // Rows
      filteredStudents.forEach((std, idx) => {
        const row = [String(idx + 1), std.nis, std.name, std.kelompok || '6'];
        IQRA_SECTIONS.forEach((sec) => {
          sec.aspects.forEach((asp) => {
            row.push(iqraMatrixData[std.id]?.[asp.id] || '-');
          });
          const stats = getSectionStats(std.id, sec);
          row.push(stats.jumlah);
          row.push(stats.rerata);
          row.push(iqraStatusData[std.id]?.[sec.jilid] || stats.recommendedStatus);
        });
        const alqStats = getAlQuranStats(std.id);
        const alqItem = alQuranMatrixData[std.id];
        row.push(alqItem?.tajwid || '-');
        row.push(alqItem?.makhraj || '-');
        row.push(alqItem?.kelancaran || '-');
        row.push(alqStats.rerata);
        row.push(alqStats.predikat);
        row.push(alqStats.capaian);
        row.push(getOverallIqraAverage(std.id));
        csvContent += row.map((r) => `"${r}"`).join(',') + '\n';
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `Nilai_Iqra_AlQuran_${selectedClass}_SMPIA9.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      // Tahfiz CSV
      let csvContent = 'data:text/csv;charset=utf-8,';
      const visibleSurahs = displayedTahfizSurahs;
      const headers = ['NO', 'No Induk', 'NAMA'];
      visibleSurahs.forEach((s) => headers.push(`Juz ${s.juz} - ${s.name}`));
      csvContent += headers.map((h) => `"${h}"`).join(',') + '\n';

      filteredStudents.forEach((std, idx) => {
        const row = [String(idx + 1), std.nis, std.name];
        visibleSurahs.forEach((s) => {
          row.push(tahfizMatrixData[std.id]?.[s.surahNumber] || '-');
        });
        csvContent += row.map((r) => `"${r}"`).join(',') + '\n';
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `Rekap_Tahfiz_${selectedClass}_SMPIA9.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  // Filtered Tahfiz surahs for display
  const displayedTahfizSurahs = useMemo(() => {
    if (tahfizJuzFilter === 'all') return TAHFIZ_SPREADSHEET_SURAHS;
    if (tahfizJuzFilter === '30') return TAHFIZ_SPREADSHEET_SURAHS.filter((s) => s.juz === 30);
    if (tahfizJuzFilter === '29') return TAHFIZ_SPREADSHEET_SURAHS.filter((s) => s.juz === 29);
    if (tahfizJuzFilter === '28') return TAHFIZ_SPREADSHEET_SURAHS.filter((s) => s.juz === 28);
    return TAHFIZ_SPREADSHEET_SURAHS.filter((s) => s.juz === 27 || s.juz === 26);
  }, [tahfizJuzFilter]);

  // Filtered Iqro sections for focused grading on iPad/Desktop
  const displayedIqraSections = useMemo(() => {
    if (iqraSectionFilter === 'all') return IQRA_SECTIONS;
    if (iqraSectionFilter === 'alquran') return [];
    return IQRA_SECTIONS.filter((sec) => sec.jilid === iqraSectionFilter);
  }, [iqraSectionFilter]);

  const showAlQuranSection = iqraSectionFilter === 'all' || iqraSectionFilter === 'alquran';

  return (
    <div className="space-y-4">
      {/* Top Application Bar with Back Button & Breadcrumbs */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {onBackToDashboard && (
            <button
              onClick={onBackToDashboard}
              className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors cursor-pointer"
              title="Kembali ke Dashboard Guru"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                Menu Pengolahan Nilai (Matriks Excel)
              </span>
              <span className="text-xs text-slate-500 font-medium">
                Tahun Ajaran {settings.academicYear} • Semester {settings.semester}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                <ClipboardList className="w-3.5 h-3.5 text-emerald-700" />
                Lembar Absen & Pengolahan Nilai
              </span>
              <span className="text-xs text-slate-500 font-medium">
                Tahun Ajaran {settings.academicYear} • Semester {settings.semester}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1 flex items-center gap-2">
              <span>Buku Absensi & Lembar Penilaian Santri</span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                Kelas {selectedClass}
              </span>
            </h1>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 self-end md:self-auto">
          <button
            type="button"
            onClick={() => setIsPrintModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold transition-colors cursor-pointer border border-emerald-300"
            title="Cetak lembar absen dan penilaian resmi format A4"
          >
            <Printer className="w-3.5 h-3.5 text-emerald-700" />
            <span>Cetak Absen</span>
          </button>

          <button
            type="button"
            onClick={handleAutoFillPassingGrades}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
              showQuickFillBar && (activeSheet === 'iqra' || activeSheet === 'tahfiz')
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
            }`}
            title="Tampilkan atau sembunyikan bilah Isian Cepat Nilai Iqro' & Tahfiz"
          >
            <Zap className="w-3.5 h-3.5 text-amber-600" />
            <span>Isi Cepat</span>
          </button>

          {/* Tombol Unduh Program Excel Penilaian Tahsin & Tahfiz Terintegrasi Rapot */}
          <button
            type="button"
            onClick={() => {
              downloadRapotIntegratedExcelTemplate({
                students: filteredStudents,
                selectedClass,
                reports,
                settings,
                teacherName: currentTeacher?.name || assignedTeacher.name,
                mode: 'prefilled',
                attendanceData,
                attendanceNotes,
              });
              setSaveSuccessMsg(
                `Program Excel Tahsin & Tahfiz Kelas ${selectedClass} (.xlsx) berhasil diunduh! Isi nilai di Excel (rumus otomatis aktif), lalu unggah via Impor Excel.`
              );
              setTimeout(() => setSaveSuccessMsg(null), 5000);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-900 rounded-xl text-xs font-bold transition-colors cursor-pointer border border-teal-300 shadow-2xs whitespace-nowrap"
            title="Unduh Program Excel (.xlsx) berumus otomatis untuk Tahsin (Iqro 1-6 & Al-Qur'an) dan Tahfiz (69 Surat)"
          >
            <Download className="w-3.5 h-3.5 text-teal-700" />
            <span>Program Excel (.xlsx)</span>
          </button>

          {/* Tombol Impor Nilai Excel */}
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-xl text-xs font-bold transition-colors cursor-pointer border border-blue-300 shadow-2xs whitespace-nowrap"
            title="Impor nilai santri dari file Program Microsoft Excel (.xlsx, .xls) atau CSV langsung ke Rapot"
          >
            <Upload className="w-3.5 h-3.5 text-blue-700" />
            <span>Impor Excel</span>
          </button>

          {/* Tombol Ekspor Nilai Excel (.xlsx) */}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs whitespace-nowrap"
            title="Ekspor seluruh lembar pengolahan nilai beserta rumus otomatis ke file Microsoft Excel (.xlsx)"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-100" />
            <span>Ekspor Excel (.xlsx)</span>
          </button>

          {/* Tombol Ekspor CSV */}
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer border border-slate-200"
            title="Ekspor tabel aktif ke file CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAllToReports}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer"
            title="Simpan semua sel penilaian ke Rapot resmi murid"
          >
            <Save className="w-4 h-4" />
            <span>Simpan Semua ke Rapot</span>
          </button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {saveSuccessMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs text-emerald-900 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{saveSuccessMsg}</span>
          </div>
          <button
            onClick={() => setSaveSuccessMsg(null)}
            className="text-emerald-700 font-bold hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-slate-400" />
          <span className="text-xs font-bold text-slate-700">Pilih Kelas:</span>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 font-bold focus:ring-2 focus:ring-emerald-600 cursor-pointer"
          >
            <option value="all">Semua Kelas ({students.length} Santri)</option>
            <optgroup label="Kelas 7 (Target Juz 30)">
              <option value="7A">Kelas 7A</option>
              <option value="7B">Kelas 7B (Sesuai File Excel)</option>
              <option value="7C">Kelas 7C</option>
            </optgroup>
            <optgroup label="Kelas 8 (Target Juz 29 & 30)">
              <option value="8A">Kelas 8A</option>
              <option value="8B">Kelas 8B</option>
              <option value="8C">Kelas 8C</option>
            </optgroup>
            <optgroup label="Kelas 9 (Target Juz 28, 29, 30)">
              <option value="9A">Kelas 9A</option>
              <option value="9B">Kelas 9B</option>
              <option value="9C">Kelas 9C</option>
            </optgroup>
          </select>
          <span className="text-xs font-medium text-slate-500 ml-1">
            {filteredStudents.length} santri ditampilkan
          </span>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari santri berdasarkan Nama atau NIS..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
          />
        </div>
      </div>

      {/* SPREADSHEET TABS: Like Google Sheets / Excel Tabs */}
      <div className="flex items-center justify-between border-b border-slate-300 bg-slate-200/80 px-2 pt-2 rounded-t-xl overflow-x-auto">
        <div className="flex items-center gap-1">
          {/* Sheet 0: Absen & Penilaian */}
          <button
            type="button"
            onClick={() => setActiveSheet('absen')}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-t-xl text-xs font-bold transition-all cursor-pointer border-t border-x ${
              activeSheet === 'absen'
                ? 'bg-white text-emerald-800 border-slate-300 shadow-xs border-b-white z-10'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-50 border-transparent hover:text-slate-900'
            }`}
          >
            <ClipboardList className="w-4 h-4 text-emerald-600" />
            <span>Absen & Penilaian</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800">
              Presensi & Harian
            </span>
          </button>

          {/* Sheet 1: Nilai Iqra' & Al-Qur'an */}
          <button
            type="button"
            onClick={() => setActiveSheet('iqra')}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-t-xl text-xs font-bold transition-all cursor-pointer border-t border-x ${
              activeSheet === 'iqra'
                ? 'bg-white text-emerald-800 border-slate-300 shadow-xs border-b-white z-10'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-50 border-transparent hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Nilai Iqra' & Al-Qur'an</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800">
              Iqro 1–6 & Al-Qur'an
            </span>
          </button>

          {/* Sheet 2: tAHFIZ */}
          <button
            type="button"
            onClick={() => setActiveSheet('tahfiz')}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-t-xl text-xs font-bold transition-all cursor-pointer border-t border-x ${
              activeSheet === 'tahfiz'
                ? 'bg-white text-emerald-800 border-slate-300 shadow-xs border-b-white z-10'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-50 border-transparent hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-4 h-4 text-emerald-600" />
            <span>tAHFIZ</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800">
              Juz 30–26
            </span>
          </button>

          {/* Sheet 3: Rapot (Quick Preview) */}
          <button
            type="button"
            onClick={() => {
              if (filteredStudents.length > 0) {
                handleOpenStudentRapotPreview(filteredStudents[0]);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-t-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-all cursor-pointer border-t border-x border-transparent"
            title="Pratinjau Rapot Resmi Santri"
          >
            <Eye className="w-3.5 h-3.5 text-slate-500" />
            <span>Rapot (Preview A4)</span>
          </button>
        </div>

        {/* Sub-toolbar for tAHFIZ sheet */}
        {activeSheet === 'tahfiz' && (
          <div className="flex items-center gap-1 pb-1.5 text-xs">
            <span className="text-slate-600 font-semibold text-[11px] mr-1">Tampilkan Juz:</span>
            <button
              onClick={() => setTahfizJuzFilter('all')}
              className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                tahfizJuzFilter === 'all' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Semua (30-26)
            </button>
            <button
              onClick={() => setTahfizJuzFilter('30')}
              className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                tahfizJuzFilter === '30' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Juz 30
            </button>
            <button
              onClick={() => setTahfizJuzFilter('29')}
              className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                tahfizJuzFilter === '29' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Juz 29
            </button>
            <button
              onClick={() => setTahfizJuzFilter('28')}
              className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                tahfizJuzFilter === '28' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Juz 28
            </button>
            <button
              onClick={() => setTahfizJuzFilter('27_26')}
              className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                tahfizJuzFilter === '27_26' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Juz 27 & 26
            </button>
          </div>
        )}
      </div>

      {/* SPREADSHEET BODY */}
      <div className="bg-white rounded-b-2xl border border-slate-300 shadow-sm overflow-hidden">
        {/* TAB 0: LEMBAR ABSEN & PENILAIAN */}
        {activeSheet === 'absen' && (
          <div className="p-4 sm:p-5 space-y-4">
            {/* Header Status & Attendance Counter Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">Total Santri</div>
                <div className="text-xl font-black text-slate-800 mt-0.5">{filteredStudents.length} Santri</div>
                <div className="text-[10px] text-slate-400">Kelas {selectedClass}</div>
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                <div className="text-[11px] font-semibold text-emerald-700 uppercase">Hadir (H)</div>
                <div className="text-xl font-black text-emerald-800 mt-0.5">
                  {filteredStudents.filter((s) => (attendanceData[s.id] || 'H') === 'H').length}
                </div>
                <div className="text-[10px] text-emerald-600">Presensi Aktif</div>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
                <div className="text-[11px] font-semibold text-amber-700 uppercase">Sakit (S)</div>
                <div className="text-xl font-black text-amber-800 mt-0.5">
                  {filteredStudents.filter((s) => attendanceData[s.id] === 'S').length}
                </div>
                <div className="text-[10px] text-amber-600">Izin Sakit</div>
              </div>

              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl">
                <div className="text-[11px] font-semibold text-blue-700 uppercase">Izin (I)</div>
                <div className="text-xl font-black text-blue-800 mt-0.5">
                  {filteredStudents.filter((s) => attendanceData[s.id] === 'I').length}
                </div>
                <div className="text-[10px] text-blue-600">Izin Keperluan</div>
              </div>

              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl">
                <div className="text-[11px] font-semibold text-rose-700 uppercase">Alpa (A)</div>
                <div className="text-xl font-black text-rose-800 mt-0.5">
                  {filteredStudents.filter((s) => attendanceData[s.id] === 'A').length}
                </div>
                <div className="text-[10px] text-rose-600">Tanpa Keterangan</div>
              </div>

              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl">
                <div className="text-[11px] font-semibold text-indigo-700 uppercase">% Kehadiran</div>
                <div className="text-xl font-black text-indigo-800 mt-0.5">
                  {filteredStudents.length > 0
                    ? Math.round(
                        (filteredStudents.filter((s) => (attendanceData[s.id] || 'H') === 'H').length /
                          filteredStudents.length) *
                          100
                      )
                    : 100}
                  %
                </div>
                <div className="text-[10px] text-indigo-600">Halaqah Pekan Ini</div>
              </div>
            </div>

            {/* Header Pengaturan Tanggal Presensi & Setoran Halaqah */}
            <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white p-4 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-emerald-800/80 rounded-xl border border-emerald-700 text-emerald-300">
                  <Calendar className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                    Presensi Halaqah & Setoran Al-Qur'an
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-white flex flex-wrap items-center gap-2">
                    <span>Tanggal Pertemuan:</span>
                    <span className="bg-emerald-700/90 border border-emerald-500/70 px-2.5 py-0.5 rounded-lg text-emerald-100 font-extrabold text-sm sm:text-base">
                      {formatIndonesianDate(attendanceDate, true)}
                    </span>
                  </h3>
                  <p className="text-[11px] text-emerald-200">
                    Kelas {selectedClass} • Guru Pengampu: {assignedTeacher.name}
                  </p>
                </div>
              </div>

              {/* Date Input and Open Form Button */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2 bg-emerald-950/70 p-1.5 rounded-xl border border-emerald-700/60 text-xs">
                  <span className="text-emerald-200 font-bold text-[11px] pl-1.5">Pilih Tanggal:</span>
                  <input
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    className="bg-white text-slate-900 font-bold px-2 py-1 rounded-lg text-xs cursor-pointer shadow-2xs focus:ring-2 focus:ring-emerald-400"
                    title="Klik untuk memilih tanggal dan hari"
                  />
                  <button
                    type="button"
                    onClick={() => setAttendanceDate(getTodayIso())}
                    className="px-2 py-1 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                  >
                    Hari Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttendanceDate(getYesterdayIso())}
                    className="px-2 py-1 bg-emerald-800/90 hover:bg-emerald-700 text-emerald-100 rounded-lg text-[10px] font-semibold cursor-pointer transition-colors"
                  >
                    Kemarin
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setModalInitialStudentId(undefined);
                    setIsAttendanceHafalanModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-emerald-950 font-black text-xs rounded-xl shadow-md transition-all cursor-pointer"
                  title="Buka form input tanggal kehadiran dan tanggal murid menghafal / setoran hafalan"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Form Tanggal Kehadiran & Setoran</span>
                </button>
              </div>
            </div>

            {/* Quick Presensi Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-700">Aksi Presensi:</span>
                <button
                  type="button"
                  onClick={handleMarkAllPresent}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs cursor-pointer transition-colors"
                >
                  ✓ Set Semua Hadir (H)
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg font-bold shadow-xs cursor-pointer transition-colors flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  Cetak Lembar Absen & Penilaian
                </button>
              </div>

              <div className="text-slate-500 font-medium">
                Guru Pengampu: <strong className="text-slate-800">{assignedTeacher.name}</strong> • Target: <span className="text-emerald-700 font-bold">{selectedClass.startsWith('9') ? 'Juz 28, 29, 30' : selectedClass.startsWith('8') ? 'Juz 29 & 30' : 'Juz 30'}</span>
              </div>
            </div>

            {/* Attendance & Grading Table */}
            <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-xs">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-100 text-slate-800 font-bold uppercase text-[11px] border-b border-slate-300">
                  <tr>
                    <th className="py-2.5 px-3 text-center w-12 bg-slate-200/80">No. Absen</th>
                    <th className="py-2.5 px-3 w-36">NISN / NIS</th>
                    <th className="py-2.5 px-4 min-w-[200px]">Nama Santri</th>
                    <th className="py-2.5 px-2 text-center w-16">L/P</th>
                    <th className="py-2.5 px-3 text-center min-w-[170px]">
                      Presensi ({formatIndonesianDate(attendanceDate, true)})
                    </th>
                    <th className="py-2.5 px-3 text-center min-w-[140px]">Tahsin / Iqra</th>
                    <th className="py-2.5 px-3 text-center min-w-[200px]">
                      <div>Setoran Tahfiz & Tanggal</div>
                      <div className="text-[9px] font-normal text-slate-500 normal-case tracking-normal">
                        (Klik kolom untuk buka form)
                      </div>
                    </th>
                    <th className="py-2.5 px-3 min-w-[180px]">Catatan Perkembangan</th>
                    <th className="py-2.5 px-3 text-center min-w-[180px]">Aksi Guru</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {filteredStudents.map((student, idx) => {
                    const rep = reports[student.id];
                    const currentPresensi = attendanceData[student.id] || 'H';
                    const lastTahfiz = rep?.tahfizRecords?.[0];
                    const tahsinAvg = rep?.tahsin?.averageScore || 85;

                    return (
                      <tr key={student.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* No. Absen */}
                        <td className="py-3 px-3 text-center font-bold text-slate-700 bg-slate-50/50">
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 font-extrabold text-xs">
                            {idx + 1}
                          </span>
                        </td>

                        {/* NISN & NIS */}
                        <td className="py-3 px-3">
                          <div className="font-mono font-bold text-slate-900 text-xs">{student.nisn}</div>
                          <div className="text-[10px] text-slate-500 font-mono">NIS: {student.nis}</div>
                        </td>

                        {/* Nama Santri */}
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 text-xs sm:text-sm">
                            {student.name}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                            <span className="font-semibold text-emerald-700">Kelas {student.className}</span>
                            <span>•</span>
                            <span>Kelompok {student.kelompok || '6'}</span>
                          </div>
                        </td>

                        {/* L/P */}
                        <td className="py-3 px-2 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-extrabold ${
                              student.gender === 'L'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-pink-100 text-pink-800'
                            }`}
                          >
                            {student.gender}
                          </span>
                        </td>

                        {/* Presensi Segmented Buttons */}
                        <td className="py-3 px-3 text-center">
                          <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                            {(['H', 'S', 'I', 'A'] as const).map((status) => {
                              const isActive = currentPresensi === status;
                              const activeColor =
                                status === 'H'
                                  ? 'bg-emerald-600 text-white shadow-xs font-bold'
                                  : status === 'S'
                                  ? 'bg-amber-500 text-white shadow-xs font-bold'
                                  : status === 'I'
                                  ? 'bg-blue-500 text-white shadow-xs font-bold'
                                  : 'bg-rose-600 text-white shadow-xs font-bold';

                              return (
                                <button
                                  key={status}
                                  type="button"
                                  onClick={() => handleAttendanceChange(student.id, status)}
                                  className={`px-2 py-1 text-[11px] rounded-md transition-all cursor-pointer ${
                                    isActive
                                      ? activeColor
                                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 font-semibold'
                                  }`}
                                  title={
                                    status === 'H'
                                      ? 'Hadir'
                                      : status === 'S'
                                      ? 'Sakit'
                                      : status === 'I'
                                      ? 'Izin'
                                      : 'Alpa'
                                  }
                                >
                                  {status}
                                </button>
                              );
                            })}
                          </div>
                        </td>

                        {/* Tahsin / Iqra & Al-Qur'an */}
                        <td className="py-3 px-3 text-center">
                          <div className="font-semibold text-slate-800 text-[11px]">
                            {rep?.tahsin?.levelBook || `Iqro' Jilid ${rep?.tahsin?.jilid || 6}`}
                          </div>
                          <div className="flex items-center justify-center gap-1 mt-0.5">
                            <span className="font-mono font-bold text-xs text-slate-900">{tahsinAvg}</span>
                            <span
                              className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${getPredicateColor(
                                rep?.tahsin?.overallPredicate || getPredicate(tahsinAvg)
                              )}`}
                            >
                              {rep?.tahsin?.overallPredicate || getPredicate(tahsinAvg)}
                            </span>
                          </div>
                          {/* Al-Qur'an Exam & Capaian Surat */}
                          {(() => {
                            const alqStats = getAlQuranStats(student.id);
                            return (
                              <div className="mt-1 pt-1 border-t border-slate-200/80 text-[10px]">
                                <div className="text-teal-800 font-bold flex items-center justify-center gap-1">
                                  <span>Al-Qur'an:</span>
                                  <span className="font-mono text-emerald-800">{alqStats.rerata !== '-' ? alqStats.rerata : (rep?.tahsin?.alQuranExam?.averageScore || 94)}</span>
                                  <span className="text-[9px] px-1 py-0.2 rounded bg-teal-50 border border-teal-200 text-teal-800 font-semibold">{alqStats.predikat !== '-' ? alqStats.predikat : 'Mumtaz'}</span>
                                </div>
                                <div className="text-slate-600 font-medium text-[9px] truncate max-w-[150px] mx-auto mt-0.5" title={alqStats.capaian}>
                                  {alqStats.capaian}
                                </div>
                              </div>
                            );
                          })()}
                        </td>

                        {/* Setoran Tahfiz Terakhir & Tanggal (Klik Kolom untuk Form) */}
                        <td
                          onClick={() => {
                            setModalInitialStudentId(student.id);
                            setIsAttendanceHafalanModalOpen(true);
                          }}
                          className="py-3 px-3 text-center hover:bg-blue-50/80 transition-colors cursor-pointer group"
                          title={`Klik untuk membuka form tanggal & setoran: ${student.name}`}
                        >
                          {lastTahfiz ? (
                            <div className="space-y-0.5">
                              <div className="font-bold text-slate-900 text-xs group-hover:text-blue-900">
                                {lastTahfiz.surahName}{' '}
                                <span className="text-[10px] font-normal text-slate-500">
                                  ({lastTahfiz.ayatFrom}–{lastTahfiz.ayatTo})
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Nilai: <strong className="text-emerald-700">{lastTahfiz.gradeScore}</strong> • Predikat: <span className="font-bold text-slate-700">{lastTahfiz.predicate || 'Mumtaz'}</span>
                              </div>
                              {/* Prominent Tanggal dan Hari Badge */}
                              <div className="inline-flex items-center gap-1 mt-1 text-[10px] font-bold text-blue-900 bg-blue-100 border border-blue-300 px-2 py-0.5 rounded shadow-2xs group-hover:bg-blue-200 transition-colors">
                                <Calendar className="w-3 h-3 text-blue-700" />
                                <span>{formatIndonesianDate(lastTahfiz.date, true)}</span>
                              </div>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1 text-[11px] text-blue-700 group-hover:text-blue-900 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg font-semibold group-hover:bg-blue-100 transition-colors">
                              <Plus className="w-3 h-3" />
                              <span>+ Form Tanggal & Setoran</span>
                            </div>
                          )}
                        </td>

                        {/* Catatan Perkembangan */}
                        <td className="py-3 px-3">
                          <input
                            type="text"
                            placeholder="Catatan perkembangan halaqah..."
                            value={attendanceNotes[student.id] || ''}
                            onChange={(e) => handleAttendanceNoteChange(student.id, e.target.value)}
                            className="w-full px-2.5 py-1 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:bg-white text-slate-800"
                          />
                        </td>

                        {/* Aksi Guru */}
                        <td className="py-3 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setModalInitialStudentId(student.id);
                                setIsAttendanceHafalanModalOpen(true);
                              }}
                              className="px-2 py-1 bg-blue-700 hover:bg-blue-600 text-white rounded-lg text-[11px] font-bold shadow-xs cursor-pointer transition-colors flex items-center gap-1"
                              title="Buka Form Tanggal Kehadiran & Setoran Santri Ini"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>Form</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSimakanStudent(student)}
                              className="px-2 py-1 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg text-[11px] font-bold shadow-xs cursor-pointer transition-colors flex items-center gap-1"
                              title="Buka Layar Simakan Al-Qur'an Live"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>Simak</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (rep) setSelectedStudentForGrading(rep);
                              }}
                              className="p-1 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors border border-slate-200"
                              title="Input Nilai Lengkap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenStudentRapotPreview(student)}
                              className="p-1 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 rounded-lg cursor-pointer transition-colors border border-emerald-200"
                              title="Lihat Rapot A4"
                            >
                              <Eye className="w-3.5 h-3.5" />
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
        )}

        {/* TAB 1: NILAI IQRA & AL-QUR'AN */}
        {activeSheet === 'iqra' && (
          <div>
            {showQuickFillBar && (
              <ExcelQuickFillBar
                mode="iqra"
                studentCount={filteredStudents.length}
                selectedClass={selectedClass}
                iqraSectionFilter={iqraSectionFilter}
                onChangeIqraSectionFilter={setIqraSectionFilter}
                selectedIqraTarget={selectedIqraTarget}
                onChangeSelectedIqraTarget={setSelectedIqraTarget}
                onApplyIqraBatch={handleApplyIqraBatch}
                onSaveAllToReports={handleSaveAllToReports}
              />
            )}

            <div className="overflow-x-auto max-h-[75vh]">
              <table className="w-full border-collapse text-[11px] text-slate-800 select-none">
                <thead className="sticky top-0 bg-slate-100 z-20 shadow-xs border-b border-black">
                  {/* Header Row 1: Jilid Group Banners & Al-Qur'an */}
                  <tr className="bg-slate-200/90 text-center font-bold text-slate-900">
                    <th
                      colSpan={2}
                      className="sticky left-0 z-30 border border-slate-300 py-1.5 px-2 bg-slate-300 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]"
                    >
                      SANTRI
                    </th>
                    <th colSpan={3} className="border border-slate-300 py-1.5 px-2 bg-slate-300/80">
                      DETAIL
                    </th>
                    {displayedIqraSections.map((sec) => (
                      <th
                        key={sec.jilid}
                        colSpan={sec.aspects.length + 3}
                        onClick={() => {
                          setShowQuickFillBar(true);
                          setSelectedIqraTarget(sec.jilid);
                        }}
                        className={`border border-slate-400 py-1.5 px-2 tracking-wide cursor-pointer transition-colors ${
                          selectedIqraTarget === sec.jilid
                            ? 'bg-emerald-700 text-white'
                            : 'bg-emerald-800 hover:bg-emerald-700 text-white'
                        }`}
                        title={`Klik untuk memilih ${sec.label} pada bilah Isian Cepat`}
                      >
                        {sec.label}
                      </th>
                    ))}
                    {/* AL-QUR'AN (UJIAN TILAWAH & CAPAIAN) */}
                    {showAlQuranSection && (
                      <th
                        colSpan={6}
                        onClick={() => {
                          setShowQuickFillBar(true);
                          setSelectedIqraTarget('alquran');
                        }}
                        className="border border-teal-600 py-1.5 px-2 bg-teal-800 hover:bg-teal-700 text-white tracking-wide uppercase font-extrabold cursor-pointer"
                        title="Klik untuk memilih Ujian Al-Qur'an pada bilah Isian Cepat"
                      >
                        AL-QUR'AN (UJIAN TILAWAH & CAPAIAN)
                      </th>
                    )}
                    <th rowSpan={2} className="border border-slate-400 py-2 px-3 bg-emerald-900 text-white font-bold text-center">
                      Rata-Rata
                    </th>
                  </tr>

                  {/* Header Row 2: Sub-aspects, Jumlah, Rerata, NAIK/TETAP JILID */}
                  <tr className="bg-slate-100 text-center font-semibold text-slate-800 text-[10px] leading-tight">
                    <th className="sticky left-0 z-30 border border-slate-300 py-2 px-1.5 w-10 min-w-[40px] text-center bg-slate-200">
                      NO
                    </th>
                    <th className="sticky left-[40px] z-30 border border-slate-300 py-2 px-3 min-w-[205px] text-left bg-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                      NAMA SANTRI
                    </th>
                    <th className="border border-slate-300 py-2 px-2 w-24 text-left bg-slate-200">NIS</th>
                    <th className="border border-slate-300 py-2 px-1 w-10 text-center bg-slate-200">L/P</th>
                    <th className="border border-slate-300 py-2 px-1.5 w-14 text-center bg-slate-200">Kelompok</th>

                    {/* Aspects per Jilid */}
                    {displayedIqraSections.map((sec) => (
                      <React.Fragment key={`sub-${sec.jilid}`}>
                        {sec.aspects.map((asp) => (
                          <th
                            key={asp.id}
                            className="border border-slate-300 py-2 px-1.5 min-w-[70px] max-w-[85px] bg-slate-50 font-normal hover:bg-slate-200 cursor-help"
                            title={asp.name}
                          >
                            <div className="line-clamp-2">{asp.name}</div>
                          </th>
                        ))}
                        <th className="border border-slate-300 py-2 px-1.5 w-14 bg-amber-50 text-amber-900 font-bold">
                          Jumlah
                        </th>
                        <th className="border border-slate-300 py-2 px-1.5 w-14 bg-amber-50 text-amber-900 font-bold">
                          Rerata
                        </th>
                        <th className="border border-slate-300 py-2 px-2 min-w-[138px] bg-emerald-50 text-emerald-950 font-bold">
                          NAIK/TETAP JILID
                        </th>
                      </React.Fragment>
                    ))}

                    {/* Aspects for Al-Qur'an */}
                    {showAlQuranSection && (
                      <>
                        <th
                          className="border border-teal-300 py-2 px-1.5 min-w-[70px] max-w-[85px] bg-teal-50 text-teal-950 font-bold hover:bg-teal-100 cursor-help"
                          title="Tajwid (Kaidah Nun/Mim Sukun, Mad, Ghunnah & Ikhfa)"
                        >
                          Tajwid
                        </th>
                        <th
                          className="border border-teal-300 py-2 px-1.5 min-w-[70px] max-w-[85px] bg-teal-50 text-teal-950 font-bold hover:bg-teal-100 cursor-help"
                          title="Makhorijul Huruf (Kefasihan Artikulasi & Sifat Huruf)"
                        >
                          Makhraj
                        </th>
                        <th
                          className="border border-teal-300 py-2 px-1.5 min-w-[70px] max-w-[85px] bg-teal-50 text-teal-950 font-bold hover:bg-teal-100 cursor-help"
                          title="Kelancaran (Kelancaran Tilawah, Waqaf & Ibtida')"
                        >
                          Kelancaran
                        </th>
                        <th className="border border-teal-300 py-2 px-1.5 w-14 bg-amber-50 text-amber-900 font-bold">
                          Rerata
                        </th>
                        <th className="border border-teal-300 py-2 px-1.5 w-16 bg-emerald-50 text-emerald-950 font-bold">
                          Predikat
                        </th>
                        <th
                          className="border border-teal-300 py-2 px-2 min-w-[175px] bg-teal-100/70 text-teal-950 font-extrabold"
                          title="Capaian Surat & Ayat untuk dicetak otomatis di kolom keterangan rapot"
                        >
                          Capaian Surat & Ayat
                        </th>
                      </>
                    )}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                  {filteredStudents.map((student, rowIdx) => {
                    const sData = iqraMatrixData[student.id] || {};
                    const overallAvg = getOverallIqraAverage(student.id);

                    return (
                      <tr
                        key={student.id}
                        className="hover:bg-amber-50/50 transition-colors group"
                      >
                        {/* NO (Sticky) */}
                        <td className="sticky left-0 z-10 border border-slate-300 py-1.5 px-1.5 text-center font-bold text-slate-600 bg-slate-50 tabular-nums">
                          {rowIdx + 1}
                        </td>

                        {/* NAMA (Sticky) with Quick-Fill + Preview */}
                        <td className="sticky left-[40px] z-10 border border-slate-300 py-1 px-2.5 font-sans font-semibold text-slate-900 whitespace-nowrap bg-white group-hover:bg-amber-50 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="truncate max-w-[140px]" title={student.name}>
                              {student.name}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setQuickGradeStudent(student)}
                                className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-50 hover:bg-emerald-700 text-emerald-800 hover:text-white border border-emerald-300 rounded transition-colors cursor-pointer inline-flex items-center gap-0.5"
                                title="Isian cepat seluruh jilid untuk santri ini"
                              >
                                <Zap className="w-2.5 h-2.5" />
                                <span>Isi</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenStudentRapotPreview(student)}
                                className="p-1 text-emerald-700 hover:bg-emerald-100 rounded transition-colors cursor-pointer"
                                title="Lihat Rapot Siswa"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </td>

                        {/* NIS */}
                        <td className="border border-slate-300 py-1.5 px-2 text-slate-700 font-medium tabular-nums">
                          {student.nis}
                        </td>

                        {/* L/P */}
                        <td className="border border-slate-300 py-1.5 px-1 text-center font-bold">
                          <span className={`px-1 py-0.2 rounded text-[10px] ${student.gender === 'L' ? 'bg-blue-100 text-blue-800' : 'bg-pink-100 text-pink-800'}`}>
                            {student.gender}
                          </span>
                        </td>

                        {/* Kelompok */}
                        <td className="border border-slate-300 py-1.5 px-1.5 text-center">
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                            {student.kelompok || '6'}
                          </span>
                        </td>

                        {/* Jilid Sections */}
                        {displayedIqraSections.map((sec) => {
                          const stats = getSectionStats(student.id, sec);
                          const currentStatus =
                            iqraStatusData[student.id]?.[sec.jilid] || stats.recommendedStatus;

                          return (
                            <React.Fragment key={`cells-${student.id}-${sec.jilid}`}>
                              {sec.aspects.map((asp) => {
                                const val = sData[asp.id] || '-';
                                const isFilled = val !== '-' && val !== '';

                                return (
                                  <td
                                    key={`c-${asp.id}`}
                                    className={`border border-slate-300 p-0 text-center ${
                                      isFilled ? 'bg-white' : 'bg-slate-50/40 text-slate-400'
                                    }`}
                                  >
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      data-grid-cell={`iqra-${rowIdx}-${asp.id}`}
                                      value={val}
                                      onFocus={(e) => e.currentTarget.select()}
                                      onKeyDown={(e) => handleGridKeyDown(e, 'iqra', rowIdx, asp.id)}
                                      onChange={(e) => handleIqraCellChange(student.id, asp.id, e.target.value)}
                                      className="w-full h-9 text-center bg-transparent border-0 focus:ring-2 focus:ring-emerald-500 font-mono tabular-nums text-[11px] text-slate-900 focus:bg-white"
                                    />
                                  </td>
                                );
                              })}

                              {/* Jumlah */}
                              <td className="border border-slate-300 py-1.5 px-1 text-center font-bold bg-amber-50/40 text-slate-800 tabular-nums">
                                {stats.jumlah}
                              </td>

                              {/* Rerata */}
                              <td className="border border-slate-300 py-1.5 px-1 text-center font-bold bg-amber-50/40 text-slate-900 tabular-nums">
                                {stats.rerata}
                              </td>

                              {/* NAIK/TETAP JILID + 1-Tap Toggle */}
                              <td className="border border-slate-300 p-0 bg-emerald-50/30 text-center font-sans text-[10px]">
                                <div className="flex items-center">
                                  <input
                                    type="text"
                                    value={currentStatus}
                                    onChange={(e) => handleIqraStatusChange(student.id, sec.jilid, e.target.value)}
                                    className={`w-full h-9 px-1 text-center font-semibold bg-transparent border-0 focus:ring-2 focus:ring-emerald-500 ${
                                      currentStatus.includes('NAIK')
                                        ? 'text-emerald-800 font-bold'
                                        : currentStatus.includes('TETAP')
                                        ? 'text-amber-800'
                                        : 'text-slate-400'
                                    }`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => toggleIqraStatusQuick(student.id, sec)}
                                    className="h-9 px-1.5 text-[9px] font-bold border-l border-slate-200 bg-slate-100 hover:bg-emerald-700 hover:text-white text-slate-700 cursor-pointer shrink-0 transition-colors"
                                    title="Ketuk untuk ganti cepat antara NAIK / TETAP JILID"
                                  >
                                    Ganti
                                  </button>
                                </div>
                              </td>
                            </React.Fragment>
                          );
                        })}

                        {/* Al-Qur'an Cells & Capaian */}
                        {showAlQuranSection &&
                          (() => {
                            const alq = alQuranMatrixData[student.id] || {
                              tajwid: '94',
                              makhraj: '93',
                              kelancaran: '95',
                              capaianSuratAyat: "QS. An-Naba': 1 - 40",
                            };
                            const stats = getAlQuranStats(student.id);

                            return (
                              <React.Fragment key={`alq-${student.id}`}>
                                {/* Tajwid */}
                                <td className="border border-teal-300 p-0 text-center bg-white">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    data-grid-cell={`iqra-${rowIdx}-alq_tajwid`}
                                    value={alq.tajwid}
                                    onFocus={(e) => e.currentTarget.select()}
                                    onKeyDown={(e) => handleGridKeyDown(e, 'iqra', rowIdx, 'alq_tajwid')}
                                    onChange={(e) => handleAlQuranCellChange(student.id, 'tajwid', e.target.value)}
                                    className="w-full h-9 text-center bg-transparent border-0 focus:ring-2 focus:ring-teal-500 font-mono tabular-nums text-[11px] text-slate-900 focus:bg-white"
                                    title="Nilai Tajwid Al-Qur'an (0-100)"
                                  />
                                </td>

                                {/* Makhraj */}
                                <td className="border border-teal-300 p-0 text-center bg-white">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    data-grid-cell={`iqra-${rowIdx}-alq_makhraj`}
                                    value={alq.makhraj}
                                    onFocus={(e) => e.currentTarget.select()}
                                    onKeyDown={(e) => handleGridKeyDown(e, 'iqra', rowIdx, 'alq_makhraj')}
                                    onChange={(e) => handleAlQuranCellChange(student.id, 'makhraj', e.target.value)}
                                    className="w-full h-9 text-center bg-transparent border-0 focus:ring-2 focus:ring-teal-500 font-mono tabular-nums text-[11px] text-slate-900 focus:bg-white"
                                    title="Nilai Makhorijul Huruf Al-Qur'an (0-100)"
                                  />
                                </td>

                                {/* Kelancaran */}
                                <td className="border border-teal-300 p-0 text-center bg-white">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    data-grid-cell={`iqra-${rowIdx}-alq_kelancaran`}
                                    value={alq.kelancaran}
                                    onFocus={(e) => e.currentTarget.select()}
                                    onKeyDown={(e) => handleGridKeyDown(e, 'iqra', rowIdx, 'alq_kelancaran')}
                                    onChange={(e) => handleAlQuranCellChange(student.id, 'kelancaran', e.target.value)}
                                    className="w-full h-9 text-center bg-transparent border-0 focus:ring-2 focus:ring-teal-500 font-mono tabular-nums text-[11px] text-slate-900 focus:bg-white"
                                    title="Nilai Kelancaran Al-Qur'an (0-100)"
                                  />
                                </td>

                                {/* Rerata Al-Qur'an */}
                                <td className="border border-teal-300 py-1.5 px-1 text-center font-bold bg-amber-50/60 text-slate-900 tabular-nums">
                                  {stats.rerata}
                                </td>

                                {/* Predikat */}
                                <td className="border border-teal-300 py-1.5 px-1 text-center font-bold bg-emerald-50/50">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getPredicateColor(
                                      stats.predikat as any
                                    )}`}
                                  >
                                    {stats.predikat}
                                  </span>
                                </td>

                                {/* Capaian Surat & Ayat */}
                                <td className="border border-teal-300 p-0 bg-teal-50/40 text-center font-sans text-[10px]">
                                  <div className="flex items-center">
                                    <input
                                      type="text"
                                      value={alq.capaianSuratAyat}
                                      onChange={(e) => handleAlQuranCellChange(student.id, 'capaianSuratAyat', e.target.value)}
                                      placeholder="QS. Surat: Ayat..."
                                      className="w-full h-9 px-1.5 text-center font-bold text-teal-950 border-0 focus:ring-1 focus:ring-teal-500 bg-transparent focus:bg-white truncate"
                                      title="Capaian Surat & Ayat untuk dicetak otomatis di kolom keterangan rapot"
                                    />
                                    <select
                                      onChange={(e) => {
                                        const sNum = Number(e.target.value);
                                        const sMeta = QURAN_SURAHS.find((s) => s.number === sNum);
                                        if (sMeta) {
                                          handleAlQuranCellChange(student.id, 'capaianSuratAyat', `QS. ${sMeta.name}: 1 - ${sMeta.totalAyat}`);
                                        }
                                      }}
                                      value=""
                                      className="h-9 w-7 bg-teal-100 hover:bg-teal-200 text-teal-900 border-l border-teal-300 cursor-pointer text-[10px] shrink-0 font-bold"
                                      title="Pilih langsung dari 114 Surat Al-Qur'an"
                                    >
                                      <option value="" disabled>▼</option>
                                      <optgroup label="Juz 30 (Surat 78 - 114)">
                                        {QURAN_SURAHS.filter((s) => s.juz === 30).map((s) => (
                                          <option key={s.number} value={s.number}>No {s.number}. QS. {s.name} (1-{s.totalAyat})</option>
                                        ))}
                                      </optgroup>
                                      <optgroup label="Juz 29 (Surat 67 - 77)">
                                        {QURAN_SURAHS.filter((s) => s.juz === 29).map((s) => (
                                          <option key={s.number} value={s.number}>No {s.number}. QS. {s.name} (1-{s.totalAyat})</option>
                                        ))}
                                      </optgroup>
                                      <optgroup label="Juz 28 (Surat 58 - 66)">
                                        {QURAN_SURAHS.filter((s) => s.juz === 28).map((s) => (
                                          <option key={s.number} value={s.number}>No {s.number}. QS. {s.name} (1-{s.totalAyat})</option>
                                        ))}
                                      </optgroup>
                                      <optgroup label="Juz 26 & 27 (Surat 46 - 57)">
                                        {QURAN_SURAHS.filter((s) => s.juz === 26 || s.juz === 27).map((s) => (
                                          <option key={s.number} value={s.number}>No {s.number}. QS. {s.name} (1-{s.totalAyat})</option>
                                        ))}
                                      </optgroup>
                                      <optgroup label="Juz 1 s.d. 25 (Surat 1 - 45)">
                                        {QURAN_SURAHS.filter((s) => s.juz < 26).map((s) => (
                                          <option key={s.number} value={s.number}>No {s.number}. QS. {s.name} (1-{s.totalAyat})</option>
                                        ))}
                                      </optgroup>
                                    </select>
                                  </div>
                                </td>
                              </React.Fragment>
                            );
                          })()}

                        {/* Rata-Rata Total */}
                        <td className="border border-slate-300 py-1.5 px-2 text-center font-bold font-mono tabular-nums text-emerald-950 bg-emerald-50/60">
                          {overallAvg}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: tAHFIZ */}
        {activeSheet === 'tahfiz' && (
          <div>
            {showQuickFillBar && (
              <ExcelQuickFillBar
                mode="tahfiz"
                studentCount={filteredStudents.length}
                selectedClass={selectedClass}
                selectedTahfizTarget={selectedTahfizTarget}
                onChangeSelectedTahfizTarget={setSelectedTahfizTarget}
                selectedTahfizSurah={selectedTahfizSurah}
                onChangeSelectedTahfizSurah={setSelectedTahfizSurah}
                onApplyTahfizBatch={handleApplyTahfizBatch}
                onSaveAllToReports={handleSaveAllToReports}
              />
            )}

            <div className="overflow-x-auto max-h-[75vh]">
              <table className="w-full border-collapse text-[11px] text-slate-800 select-none">
                <thead className="sticky top-0 bg-slate-100 z-20 shadow-xs border-b border-black">
                  {/* Header Row 1 */}
                  <tr className="bg-slate-200 text-center font-bold text-slate-900">
                    <th
                      colSpan={2}
                      className="sticky left-0 z-30 border border-slate-300 py-1.5 px-2 bg-slate-300 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]"
                    >
                      SANTRI
                    </th>
                    <th colSpan={2} className="border border-slate-300 py-1.5 px-2 bg-slate-300/80">
                      DETAIL
                    </th>
                    <th
                      colSpan={displayedTahfizSurahs.length}
                      className="border border-slate-400 py-1.5 px-2 bg-emerald-800 text-white tracking-widest uppercase"
                    >
                      Hafalan Al-Qur'an (Klik Nama Surat untuk Isi Cepat 1 Kolom)
                    </th>
                  </tr>

                  {/* Header Row 2: Surah Names */}
                  <tr className="text-center font-bold text-[10px]">
                    <th className="sticky left-0 z-30 border border-slate-300 py-2 px-1.5 w-10 min-w-[40px] text-center bg-slate-200">
                      No
                    </th>
                    <th className="sticky left-[40px] z-30 border border-slate-300 py-2 px-3 min-w-[205px] text-left bg-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                      Nama Santri
                    </th>
                    <th className="border border-slate-300 py-2 px-2 w-24 text-left bg-slate-200">No Induk</th>
                    <th className="border border-slate-300 py-2 px-1 w-10 text-center bg-slate-200">L/P</th>

                    {displayedTahfizSurahs.map((surah) => {
                      const isSelectedCol =
                        selectedTahfizTarget === 'surah' && selectedTahfizSurah === surah.surahNumber;
                      return (
                        <th
                          key={surah.surahNumber}
                          onClick={() => {
                            setShowQuickFillBar(true);
                            setSelectedTahfizTarget('surah');
                            setSelectedTahfizSurah(surah.surahNumber);
                          }}
                          className={`border border-slate-300 py-2 px-1 min-w-[48px] max-w-[58px] font-semibold text-center cursor-pointer transition-all ${surah.groupBg} ${surah.groupColor} ${
                            isSelectedCol ? 'ring-2 ring-inset ring-slate-950 brightness-110' : 'hover:brightness-95'
                          }`}
                          title={`Klik untuk mengisi cepat kolom QS. ${surah.name} (Juz ${surah.juz}) ke semua santri`}
                        >
                          <div className="text-[9px] truncate max-w-[52px] mx-auto">
                            {surah.name}
                          </div>
                          <div className="text-[8px] opacity-80">J.{surah.juz}</div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                  {filteredStudents.map((student, rowIdx) => {
                    const sTahfiz = tahfizMatrixData[student.id] || {};

                    return (
                      <tr
                        key={student.id}
                        className="hover:bg-amber-50/50 transition-colors group"
                      >
                        {/* No (Sticky) */}
                        <td className="sticky left-0 z-10 border border-slate-300 py-1.5 px-1.5 text-center font-bold text-slate-600 bg-slate-50 tabular-nums">
                          {rowIdx + 1}
                        </td>

                        {/* Nama (Sticky) with Quick-Fill + Preview */}
                        <td className="sticky left-[40px] z-10 border border-slate-300 py-1 px-2.5 font-sans font-semibold text-slate-900 whitespace-nowrap bg-white group-hover:bg-amber-50 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="truncate max-w-[140px]" title={student.name}>
                              {student.name}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setQuickGradeStudent(student)}
                                className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-50 hover:bg-emerald-700 text-emerald-800 hover:text-white border border-emerald-300 rounded transition-colors cursor-pointer inline-flex items-center gap-0.5"
                                title="Isi cepat hafalan berurutan untuk santri ini"
                              >
                                <Zap className="w-2.5 h-2.5" />
                                <span>Isi</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenStudentRapotPreview(student)}
                                className="p-1 text-emerald-700 hover:bg-emerald-100 rounded transition-colors cursor-pointer"
                                title="Lihat Rapot Siswa"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </td>

                        {/* No Induk */}
                        <td className="border border-slate-300 py-1.5 px-2 text-slate-700 font-medium tabular-nums">
                          {student.nis}
                        </td>

                        {/* L/P */}
                        <td className="border border-slate-300 py-1.5 px-1 text-center font-bold">
                          <span className={`px-1 py-0.2 rounded text-[10px] ${student.gender === 'L' ? 'bg-blue-100 text-blue-800' : 'bg-pink-100 text-pink-800'}`}>
                            {student.gender}
                          </span>
                        </td>

                        {/* Surah Score Cells */}
                        {displayedTahfizSurahs.map((surah) => {
                          const val = sTahfiz[surah.surahNumber] || '-';
                          const isFilled = val !== '-' && val !== '';

                          return (
                            <td
                              key={`tahfiz-${student.id}-${surah.surahNumber}`}
                              className={`border border-slate-300 p-0 text-center ${
                                isFilled ? 'bg-emerald-50/40 text-emerald-950 font-bold' : 'bg-slate-50/30 text-slate-400'
                              }`}
                            >
                              <input
                                type="text"
                                inputMode="numeric"
                                data-grid-cell={`tahfiz-${rowIdx}-${surah.surahNumber}`}
                                value={val}
                                onFocus={(e) => e.currentTarget.select()}
                                onKeyDown={(e) => handleGridKeyDown(e, 'tahfiz', rowIdx, surah.surahNumber)}
                                onChange={(e) =>
                                  handleTahfizCellChange(student.id, surah.surahNumber, e.target.value)
                                }
                                className="w-full h-9 text-center bg-transparent border-0 focus:ring-2 focus:ring-emerald-500 font-mono tabular-nums text-[11px] text-slate-900 focus:bg-white"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Footer Info Bar */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-emerald-700" />
            <span>
              Setiap nilai Iqro' 1–6, Al-Qur'an, dan Tahfiz yang diisi atau diubah <strong>otomatis tersambung langsung ke Rapot</strong> & tersinkron ke perangkat lain.
            </span>
          </div>
          <div className="font-semibold text-slate-700">
            {filteredStudents.length} Santri • {settings.schoolName}
          </div>
        </div>
      </div>

      {/* Official Rapot Preview Modal (when clicked from any student row) */}
      {previewStudentReport && (
        <RapotPreviewModal
          isOpen={!!previewStudentReport}
          onClose={() => setPreviewStudentReport(null)}
          reportData={reports[previewStudentReport.student.id] || previewStudentReport}
          settings={settings}
          teacherName={currentTeacher?.name || teachers[0]?.name || 'Ustadz Pembimbing'}
          onUpdateSettings={onUpdateSettings}
          onUpdateReport={(studentId, updatedReport) => {
            dirtyIqraStudentsRef.current.delete(studentId);
            dirtyTahfizStudentsRef.current.delete(studentId);
            dirtyAlQuranStudentsRef.current.delete(studentId);
            pendingAutoSyncIdsRef.current.delete(studentId);
            onUpdateReport(studentId, updatedReport);
            setPreviewStudentReport(updatedReport);
          }}
        />
      )}

      {/* Grade Input Modal (when edit button clicked) */}
      {selectedStudentForGrading && (
        <GradeInputModal
          isOpen={!!selectedStudentForGrading}
          onClose={() => setSelectedStudentForGrading(null)}
          reportData={selectedStudentForGrading}
          teacherName={currentTeacher?.name || assignedTeacher.name}
          onSave={(updatedReport) => {
            dirtyIqraStudentsRef.current.delete(updatedReport.student.id);
            dirtyTahfizStudentsRef.current.delete(updatedReport.student.id);
            dirtyAlQuranStudentsRef.current.delete(updatedReport.student.id);
            pendingAutoSyncIdsRef.current.delete(updatedReport.student.id);
            onUpdateReport(updatedReport.student.id, updatedReport);
            setSelectedStudentForGrading(null);
            setSaveSuccessMsg(`Data nilai santri ${updatedReport.student.name} berhasil diperbarui!`);
            setTimeout(() => setSaveSuccessMsg(null), 3000);
          }}
        />
      )}

      {/* Live Al-Qur'an Simakan Modal */}
      {simakanStudent && (
        <QuranSimakanModal
          isOpen={!!simakanStudent}
          onClose={() => setSimakanStudent(null)}
          student={simakanStudent}
          teacherName={currentTeacher?.name || assignedTeacher.name}
          onSaveTahfizResult={handleSaveSimakanResult}
        />
      )}

      {/* Form Tanggal Kehadiran & Setoran Santri Modal */}
      {isAttendanceHafalanModalOpen && (
        <AttendanceAndHafalanModal
          isOpen={isAttendanceHafalanModalOpen}
          onClose={() => {
            setIsAttendanceHafalanModalOpen(false);
            setModalInitialStudentId(undefined);
          }}
          students={students}
          reports={reports}
          teacherName={currentTeacher?.name || assignedTeacher.name}
          teachers={teachers}
          selectedClass={selectedClass}
          initialStudentId={modalInitialStudentId}
          initialAttendanceDate={attendanceDate}
          onSaveAttendanceAndSetoran={handleSaveAttendanceAndSetoran}
        />
      )}

      {/* Official Printable Lembar Absen & Penilaian Modal */}
      {isPrintModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-5xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[95vh]">
            {/* Modal Top Bar */}
            <div className="px-5 py-3.5 bg-emerald-800 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-emerald-300" />
                <span className="font-bold text-sm">
                  Cetak Lembar Absensi & Penilaian Santri Kelas {selectedClass}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 bg-white text-emerald-900 rounded-lg text-xs font-bold hover:bg-emerald-50 transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak / Simpan PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(false)}
                  className="p-1.5 hover:bg-emerald-700 rounded-lg text-emerald-200 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Document Sheet Preview */}
            <div className="p-4 sm:p-6 overflow-y-auto bg-slate-100 flex justify-center">
              <div className="bg-white p-6 sm:p-8 w-full max-w-4xl shadow-md border border-slate-300 text-slate-900 print:shadow-none print:border-none print:p-0">
                {/* Official Letterhead (KOP) */}
                <div className="border-b-2 border-slate-900 pb-3 mb-4 text-center">
                  <div className="text-[12px] font-bold tracking-wider uppercase text-emerald-800">
                    {settings.foundationName}
                  </div>
                  <div className="text-lg font-black tracking-wide uppercase text-slate-900">
                    {settings.schoolName}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {settings.address}, {settings.city} • Telp: {settings.phone} • Email: {settings.email}
                  </div>
                  <div className="mt-2 text-sm font-extrabold uppercase tracking-wide text-slate-900 bg-slate-100 py-1 rounded">
                    DAFTAR ABSENSI DAN LEMBAR PENILAIAN TAHSIN & TAHFIZ AL-QUR'AN
                  </div>
                  <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                    Tahun Ajaran {settings.academicYear} • Semester {settings.semester}
                  </div>
                </div>

                {/* Class & Teacher Details */}
                <div className="grid grid-cols-2 gap-4 text-xs mb-4 pb-2 border-b border-slate-200">
                  <div className="space-y-1">
                    <div className="flex">
                      <span className="w-28 font-semibold text-slate-600">Rombel:</span>
                      <span className="font-bold text-slate-900">Kelas {selectedClass}</span>
                    </div>
                    <div className="flex">
                      <span className="w-28 font-semibold text-slate-600">Target Kurikulum:</span>
                      <span className="font-bold text-emerald-800">
                        {selectedClass.startsWith('9') ? 'Juz 28, 29, 30 (59 Surat Mutqin)' : selectedClass.startsWith('8') ? 'Juz 29 & 30 (48 Surat Mutqin)' : 'Juz 30 (37 Surat Mutqin)'}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex">
                      <span className="w-28 font-semibold text-slate-600">Guru Pengampu:</span>
                      <span className="font-bold text-slate-900">{assignedTeacher.name}</span>
                    </div>
                    <div className="flex">
                      <span className="w-28 font-semibold text-slate-600">Total Santri:</span>
                      <span className="font-bold text-slate-900">{filteredStudents.length} Santri</span>
                    </div>
                    <div className="flex">
                      <span className="w-28 font-semibold text-slate-600">Tgl Kehadiran:</span>
                      <span className="font-bold text-emerald-900">{formatIndonesianDate(attendanceDate)}</span>
                    </div>
                  </div>
                </div>

                {/* Ledger Table */}
                <table className="w-full border-collapse border border-slate-400 text-[10px]">
                  <thead>
                    <tr className="bg-slate-200 text-center font-bold text-slate-900">
                      <th className="border border-slate-400 p-1 w-8">No</th>
                      <th className="border border-slate-400 p-1 w-24">NISN / NIS</th>
                      <th className="border border-slate-400 p-1 text-left min-w-[150px]">Nama Santri</th>
                      <th className="border border-slate-400 p-1 w-8">L/P</th>
                      <th className="border border-slate-400 p-1 w-12">Absen</th>
                      <th className="border border-slate-400 p-1 min-w-[110px]">Tahsin (Iqra/Hal)</th>
                      <th className="border border-slate-400 p-1 w-10">Nilai</th>
                      <th className="border border-slate-400 p-1 min-w-[130px]">Setoran Tahfiz & Tanggal</th>
                      <th className="border border-slate-400 p-1 w-10">Nilai</th>
                      <th className="border border-slate-400 p-1 min-w-[100px]">Catatan / Paraf</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStudents.map((student, idx) => {
                      const rep = reports[student.id];
                      const pres = attendanceData[student.id] || 'H';
                      const lastTahfiz = rep?.tahfizRecords?.[0];
                      const tahsinAvg = rep?.tahsin?.averageScore || 85;

                      return (
                        <tr key={`print-${student.id}`} className="text-slate-800">
                          <td className="border border-slate-400 p-1 text-center font-bold">{idx + 1}</td>
                          <td className="border border-slate-400 p-1 font-mono text-[9px] text-center">
                            {student.nisn}<br /><span className="text-slate-500">{student.nis}</span>
                          </td>
                          <td className="border border-slate-400 p-1 font-semibold">{student.name}</td>
                          <td className="border border-slate-400 p-1 text-center font-bold">{student.gender}</td>
                          <td className="border border-slate-400 p-1 text-center font-bold">
                            <span className={pres === 'H' ? 'text-emerald-700' : pres === 'S' ? 'text-amber-700' : pres === 'I' ? 'text-blue-700' : 'text-rose-700'}>
                              {pres}
                            </span>
                          </td>
                          <td className="border border-slate-400 p-1 text-center">
                            {rep?.tahsin?.levelBook || `Iqro' Jilid ${rep?.tahsin?.jilid || 6}`}
                          </td>
                          <td className="border border-slate-400 p-1 text-center font-bold">{tahsinAvg}</td>
                          <td className="border border-slate-400 p-1 text-center">
                            {lastTahfiz ? (
                              <div>
                                <span className="font-semibold">{lastTahfiz.surahName} ({lastTahfiz.ayatFrom}-{lastTahfiz.ayatTo})</span>
                                {lastTahfiz.date && (
                                  <div className="text-[8px] text-slate-500">Tgl: {lastTahfiz.date}</div>
                                )}
                              </div>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="border border-slate-400 p-1 text-center font-bold">
                            {lastTahfiz ? lastTahfiz.gradeScore : '-'}
                          </td>
                          <td className="border border-slate-400 p-1 text-left text-[9px]">
                            {attendanceNotes[student.id] || rep?.adab?.generalNotes || ''}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Signatures */}
                <div className="mt-8 grid grid-cols-2 text-center text-xs">
                  <div>
                    <div>Mengetahui,</div>
                    <div className="font-semibold text-slate-700">Koordinator Tahfiz & Al-Qur'an</div>
                    <div className="h-16"></div>
                    <div className="font-bold underline text-slate-900">
                      {settings.coordinatorName || 'Mahmud Ali Yafi, S.S, M.Pd.I.'}
                    </div>
                    <div className="text-[10px] text-slate-600">NIP: 19820415 200801 1 008</div>
                  </div>

                  <div>
                    <div>Bekasi, {settings.reportDate || '19 Desember 2025'}</div>
                    <div className="font-semibold text-slate-700">Guru Pengampu Halaqah</div>
                    <div className="h-16"></div>
                    <div className="font-bold underline text-slate-900">{assignedTeacher.name}</div>
                    <div className="text-[10px] text-slate-600">NIP: {assignedTeacher.nip || '19870512 201201 1 003'}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Impor Nilai & Format Excel Terintegrasi Rapot */}
      {isImportModalOpen && (
        <ImportNilaiExcelModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          students={filteredStudents}
          selectedClass={selectedClass}
          reports={reports}
          settings={settings}
          teacherName={currentTeacher?.name || assignedTeacher.name}
          onApplyGrades={handleApplyImportedGrades}
        />
      )}

      {/* Modal Isian Cepat Nilai 1 Santri (Iqro' & Tahfiz) */}
      {quickGradeStudent && (
        <StudentQuickGradeModal
          isOpen={!!quickGradeStudent}
          onClose={() => setQuickGradeStudent(null)}
          student={quickGradeStudent}
          mode={activeSheet === 'tahfiz' ? 'tahfiz' : 'iqra'}
          onApplyStudentIqra={handleApplyStudentIqra}
          onApplyStudentTahfiz={handleApplyStudentTahfiz}
        />
      )}
    </div>
  );
};
