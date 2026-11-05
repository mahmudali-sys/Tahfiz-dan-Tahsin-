import { SurahMeta } from '../types';

/**
 * Daftar Lengkap 114 Surat dalam Al-Qur'anul Karim (Surat 1 s.d. 114)
 * Lengkap dengan Nomor Surat, Nama Transliterasi, Teks Arab, Jumlah Ayat, dan Juz Utama.
 */
export const QURAN_SURAHS: SurahMeta[] = [
  { number: 1, name: "Al-Fatihah", arabic: "الفاتحة", totalAyat: 7, juz: 1 },
  { number: 2, name: "Al-Baqarah", arabic: "البقرة", totalAyat: 286, juz: 1 },
  { number: 3, name: "Ali 'Imran", arabic: "آل عمران", totalAyat: 200, juz: 3 },
  { number: 4, name: "An-Nisa'", arabic: "النساء", totalAyat: 176, juz: 4 },
  { number: 5, name: "Al-Ma'idah", arabic: "المائدة", totalAyat: 120, juz: 6 },
  { number: 6, name: "Al-An'am", arabic: "الأنعام", totalAyat: 165, juz: 7 },
  { number: 7, name: "Al-A'raf", arabic: "الأعراف", totalAyat: 206, juz: 8 },
  { number: 8, name: "Al-Anfal", arabic: "الأنفال", totalAyat: 75, juz: 9 },
  { number: 9, name: "At-Taubah", arabic: "التوبة", totalAyat: 129, juz: 10 },
  { number: 10, name: "Yunus", arabic: "يونس", totalAyat: 109, juz: 11 },
  { number: 11, name: "Hud", arabic: "هود", totalAyat: 123, juz: 11 },
  { number: 12, name: "Yusuf", arabic: "يوسف", totalAyat: 111, juz: 12 },
  { number: 13, name: "Ar-Ra'd", arabic: "الرعد", totalAyat: 43, juz: 13 },
  { number: 14, name: "Ibrahim", arabic: "إبراهيم", totalAyat: 52, juz: 13 },
  { number: 15, name: "Al-Hijr", arabic: "الحجر", totalAyat: 99, juz: 14 },
  { number: 16, name: "An-Nahl", arabic: "النحل", totalAyat: 128, juz: 14 },
  { number: 17, name: "Al-Isra'", arabic: "الإسراء", totalAyat: 111, juz: 15 },
  { number: 18, name: "Al-Kahf", arabic: "الكهف", totalAyat: 110, juz: 15 },
  { number: 19, name: "Maryam", arabic: "مريم", totalAyat: 98, juz: 16 },
  { number: 20, name: "Taha", arabic: "طه", totalAyat: 135, juz: 16 },
  { number: 21, name: "Al-Anbiya'", arabic: "الأنبياء", totalAyat: 112, juz: 17 },
  { number: 22, name: "Al-Hajj", arabic: "الحج", totalAyat: 78, juz: 17 },
  { number: 23, name: "Al-Mu'minun", arabic: "المؤمنون", totalAyat: 118, juz: 18 },
  { number: 24, name: "An-Nur", arabic: "النور", totalAyat: 64, juz: 18 },
  { number: 25, name: "Al-Furqan", arabic: "الفرقان", totalAyat: 77, juz: 18 },
  { number: 26, name: "Asy-Syu'ara'", arabic: "الشعراء", totalAyat: 227, juz: 19 },
  { number: 27, name: "An-Naml", arabic: "النمل", totalAyat: 93, juz: 19 },
  { number: 28, name: "Al-Qasas", arabic: "القصص", totalAyat: 88, juz: 20 },
  { number: 29, name: "Al-'Ankabut", arabic: "العنكبوت", totalAyat: 69, juz: 20 },
  { number: 30, name: "Ar-Rum", arabic: "الروم", totalAyat: 60, juz: 21 },
  { number: 31, name: "Luqman", arabic: "لقمان", totalAyat: 34, juz: 21 },
  { number: 32, name: "As-Sajdah", arabic: "السجدة", totalAyat: 30, juz: 21 },
  { number: 33, name: "Al-Ahzab", arabic: "الأحزاب", totalAyat: 73, juz: 21 },
  { number: 34, name: "Saba'", arabic: "سبأ", totalAyat: 54, juz: 22 },
  { number: 35, name: "Fatir", arabic: "فاطر", totalAyat: 45, juz: 22 },
  { number: 36, name: "Yasin", arabic: "يس", totalAyat: 83, juz: 22 },
  { number: 37, name: "As-Saffat", arabic: "الصافات", totalAyat: 182, juz: 23 },
  { number: 38, name: "Sad", arabic: "ص", totalAyat: 88, juz: 23 },
  { number: 39, name: "Az-Zumar", arabic: "الزمر", totalAyat: 75, juz: 23 },
  { number: 40, name: "Ghafir", arabic: "غافر", totalAyat: 85, juz: 24 },
  { number: 41, name: "Fussilat", arabic: "فصلت", totalAyat: 54, juz: 24 },
  { number: 42, name: "Asy-Syura", arabic: "الشورى", totalAyat: 53, juz: 25 },
  { number: 43, name: "Az-Zukhruf", arabic: "الزخرف", totalAyat: 89, juz: 25 },
  { number: 44, name: "Ad-Dukhan", arabic: "الدخان", totalAyat: 59, juz: 25 },
  { number: 45, name: "Al-Jatsiyah", arabic: "الجاثية", totalAyat: 37, juz: 25 },
  { number: 46, name: "Al-Ahqaf", arabic: "الأحقاف", totalAyat: 35, juz: 26 },
  { number: 47, name: "Muhammad", arabic: "محمد", totalAyat: 38, juz: 26 },
  { number: 48, name: "Al-Fath", arabic: "الفتح", totalAyat: 29, juz: 26 },
  { number: 49, name: "Al-Hujurat", arabic: "الحجرات", totalAyat: 18, juz: 26 },
  { number: 50, name: "Qaf", arabic: "ق", totalAyat: 45, juz: 26 },
  { number: 51, name: "Adz-Dzariyat", arabic: "الذاريات", totalAyat: 60, juz: 26 },
  { number: 52, name: "At-Tur", arabic: "الطور", totalAyat: 49, juz: 27 },
  { number: 53, name: "An-Najm", arabic: "النجم", totalAyat: 62, juz: 27 },
  { number: 54, name: "Al-Qamar", arabic: "القمر", totalAyat: 55, juz: 27 },
  { number: 55, name: "Ar-Rahman", arabic: "الرحمن", totalAyat: 78, juz: 27 },
  { number: 56, name: "Al-Waqi'ah", arabic: "الواقعة", totalAyat: 96, juz: 27 },
  { number: 57, name: "Al-Hadid", arabic: "الحديد", totalAyat: 29, juz: 27 },
  { number: 58, name: "Al-Mujadilah", arabic: "المجادلة", totalAyat: 22, juz: 28 },
  { number: 59, name: "Al-Hasyr", arabic: "الحشر", totalAyat: 24, juz: 28 },
  { number: 60, name: "Al-Mumtahanah", arabic: "الممتحنة", totalAyat: 13, juz: 28 },
  { number: 61, name: "As-Saff", arabic: "الصف", totalAyat: 14, juz: 28 },
  { number: 62, name: "Al-Jumu'ah", arabic: "الجمعة", totalAyat: 11, juz: 28 },
  { number: 63, name: "Al-Munafiqun", arabic: "المنافقون", totalAyat: 11, juz: 28 },
  { number: 64, name: "At-Taghabun", arabic: "التغابن", totalAyat: 18, juz: 28 },
  { number: 65, name: "At-Talaq", arabic: "الطلاق", totalAyat: 12, juz: 28 },
  { number: 66, name: "At-Tahrim", arabic: "التحريم", totalAyat: 12, juz: 28 },
  { number: 67, name: "Al-Mulk", arabic: "الملك", totalAyat: 30, juz: 29 },
  { number: 68, name: "Al-Qalam", arabic: "القلم", totalAyat: 52, juz: 29 },
  { number: 69, name: "Al-Haqqah", arabic: "الحاقة", totalAyat: 52, juz: 29 },
  { number: 70, name: "Al-Ma'arij", arabic: "المعارج", totalAyat: 44, juz: 29 },
  { number: 71, name: "Nuh", arabic: "نوح", totalAyat: 28, juz: 29 },
  { number: 72, name: "Al-Jinn", arabic: "الجن", totalAyat: 28, juz: 29 },
  { number: 73, name: "Al-Muzzammil", arabic: "المزمل", totalAyat: 20, juz: 29 },
  { number: 74, name: "Al-Muddatstsir", arabic: "المدثر", totalAyat: 56, juz: 29 },
  { number: 75, name: "Al-Qiyamah", arabic: "القيامة", totalAyat: 40, juz: 29 },
  { number: 76, name: "Al-Insan", arabic: "الإنسان", totalAyat: 31, juz: 29 },
  { number: 77, name: "Al-Mursalat", arabic: "المرسلات", totalAyat: 50, juz: 29 },
  { number: 78, name: "An-Naba'", arabic: "النبأ", totalAyat: 40, juz: 30 },
  { number: 79, name: "An-Nazi'at", arabic: "النازعات", totalAyat: 46, juz: 30 },
  { number: 80, name: "'Abasa", arabic: "عبس", totalAyat: 42, juz: 30 },
  { number: 81, name: "At-Takwir", arabic: "التكوير", totalAyat: 29, juz: 30 },
  { number: 82, name: "Al-Infitar", arabic: "الانفطار", totalAyat: 19, juz: 30 },
  { number: 83, name: "Al-Muthaffifin", arabic: "المطففين", totalAyat: 36, juz: 30 },
  { number: 84, name: "Al-Insyiqaq", arabic: "الانشقاق", totalAyat: 25, juz: 30 },
  { number: 85, name: "Al-Buruj", arabic: "البروج", totalAyat: 22, juz: 30 },
  { number: 86, name: "At-Tariq", arabic: "الطارق", totalAyat: 17, juz: 30 },
  { number: 87, name: "Al-A'la", arabic: "الأعلى", totalAyat: 19, juz: 30 },
  { number: 88, name: "Al-Ghasyiyah", arabic: "الغاشية", totalAyat: 26, juz: 30 },
  { number: 89, name: "Al-Fajr", arabic: "الفجر", totalAyat: 30, juz: 30 },
  { number: 90, name: "Al-Balad", arabic: "البلد", totalAyat: 20, juz: 30 },
  { number: 91, name: "Asy-Syams", arabic: "الشمس", totalAyat: 15, juz: 30 },
  { number: 92, name: "Al-Lail", arabic: "الليل", totalAyat: 21, juz: 30 },
  { number: 93, name: "Ad-Duha", arabic: "الضحى", totalAyat: 11, juz: 30 },
  { number: 94, name: "Al-Insyirah", arabic: "الشرح", totalAyat: 8, juz: 30 },
  { number: 95, name: "At-Tin", arabic: "التين", totalAyat: 8, juz: 30 },
  { number: 96, name: "Al-'Alaq", arabic: "العلق", totalAyat: 19, juz: 30 },
  { number: 97, name: "Al-Qadr", arabic: "القدر", totalAyat: 5, juz: 30 },
  { number: 98, name: "Al-Bayyinah", arabic: "البينة", totalAyat: 8, juz: 30 },
  { number: 99, name: "Az-Zalzalah", arabic: "الزلزلة", totalAyat: 8, juz: 30 },
  { number: 100, name: "Al-'Adiyat", arabic: "العاديات", totalAyat: 11, juz: 30 },
  { number: 101, name: "Al-Qari'ah", arabic: "القارعة", totalAyat: 11, juz: 30 },
  { number: 102, name: "At-Takatsur", arabic: "التكاثر", totalAyat: 8, juz: 30 },
  { number: 103, name: "Al-'Asr", arabic: "العصر", totalAyat: 3, juz: 30 },
  { number: 104, name: "Al-Humazah", arabic: "الهمزة", totalAyat: 9, juz: 30 },
  { number: 105, name: "Al-Fil", arabic: "الفيل", totalAyat: 5, juz: 30 },
  { number: 106, name: "Quraisy", arabic: "قريش", totalAyat: 4, juz: 30 },
  { number: 107, name: "Al-Ma'un", arabic: "الماعون", totalAyat: 7, juz: 30 },
  { number: 108, name: "Al-Kautsar", arabic: "الكوثر", totalAyat: 3, juz: 30 },
  { number: 109, name: "Al-Kafirun", arabic: "الكافرون", totalAyat: 6, juz: 30 },
  { number: 110, name: "An-Nasr", arabic: "النصر", totalAyat: 3, juz: 30 },
  { number: 111, name: "Al-Lahab", arabic: "المسد", totalAyat: 5, juz: 30 },
  { number: 112, name: "Al-Ikhlas", arabic: "الإخلاص", totalAyat: 4, juz: 30 },
  { number: 113, name: "Al-Falaq", arabic: "الفلق", totalAyat: 5, juz: 30 },
  { number: 114, name: "An-Nas", arabic: "الناس", totalAyat: 6, juz: 30 }
];

export function getSurahByNumber(num: number): SurahMeta | undefined {
  return QURAN_SURAHS.find((s) => s.number === num);
}

export function getPredicate(score: number): 'Mumtaz' | 'Jayyid Jiddan' | 'Jayyid' | 'Maqbul' {
  if (score >= 90) return 'Mumtaz';
  if (score >= 80) return 'Jayyid Jiddan';
  if (score >= 70) return 'Jayyid';
  return 'Maqbul';
}

export function getPredicateColor(predicate: string): string {
  switch (predicate) {
    case 'Mumtaz':
      return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    case 'Jayyid Jiddan':
      return 'text-blue-700 bg-blue-50 border-blue-200';
    case 'Jayyid':
      return 'text-amber-700 bg-amber-50 border-amber-200';
    default:
      return 'text-rose-700 bg-rose-50 border-rose-200';
  }
}
