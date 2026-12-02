import { Student, Teacher, StudentReportData, SchoolSettings } from '../types';

export interface SyncStatus {
  version: number;
  lastUpdated: string;
  updatedByDevice?: string;
  instanceId?: string;
  studentsCount: number;
  reportsCount: number;
  isInitialSeed?: boolean;
}

export interface FullSyncData {
  version: number;
  lastUpdated: string;
  updatedByDevice?: string;
  instanceId?: string;
  isInitialSeed?: boolean;
  students: Student[];
  teachers: Teacher[];
  reports: Record<string, StudentReportData>;
  settings: SchoolSettings;
  attendance?: Record<string, Record<string, 'H' | 'S' | 'I' | 'A'>>;
  attendanceNotes?: Record<string, string>;
}

export interface SyncMutationResult {
  success: boolean;
  version?: number;
  lastUpdated?: string;
  instanceId?: string;
  updatedCount?: number;
}

export function detectDeviceName(): string {
  if (typeof window === 'undefined') return 'Server';
  const ua = navigator.userAgent;
  const isIPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIPad) return 'iPad';
  if (/Tablet|Android(?!.*Mobile)/i.test(ua)) return 'Tablet';
  if (/iPhone|Android.*Mobile|Mobile/i.test(ua)) return 'HP (Smartphone)';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Laptop (Mac)';
  if (/Windows/i.test(ua)) return 'Laptop/PC (Windows)';
  return 'Laptop/PC';
}

/**
 * Fetch the latest synchronized database from the centralized server
 * Uses cache: 'no-store' + cache-buster timestamp to prevent iOS/iPadOS Safari caching.
 */
export async function fetchServerData(): Promise<FullSyncData | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const res = await fetch(`/api/sync?_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        'Accept': 'application/json',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`Sync fetch failed with status ${res.status}`);
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Server did not return JSON');
    }

    const data = await res.json();
    if (data && Array.isArray(data.students) && data.reports) {
      return data as FullSyncData;
    }
    return null;
  } catch (err) {
    console.warn('[Sync] Could not fetch server database:', err);
    return null;
  }
}

/**
 * Fast lightweight polling status check (bypasses iOS/iPadOS cache)
 */
export async function checkServerStatus(): Promise<SyncStatus | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);

    const res = await fetch(`/api/sync/status?_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        'Accept': 'application/json',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;

    return (await res.json()) as SyncStatus;
  } catch {
    return null;
  }
}

/**
 * Subscribe to real-time SSE stream for instant updates (< 1 second) across Laptop, iPad, and HP
 */
export function subscribeToSyncStream(
  onSyncEvent: (status: SyncStatus) => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let es: EventSource | null = null;
  let closed = false;

  try {
    es = new EventSource(`/api/sync/stream?_t=${Date.now()}`);

    es.onopen = () => {
      if (!closed && onStatusChange) onStatusChange(true);
    };

    es.addEventListener('sync', (evt: MessageEvent) => {
      if (closed) return;
      try {
        const parsed = JSON.parse(evt.data) as SyncStatus;
        onSyncEvent(parsed);
      } catch {
        // ignore malformed chunk
      }
    });

    es.onerror = () => {
      if (!closed && onStatusChange) onStatusChange(false);
    };
  } catch {
    if (onStatusChange) onStatusChange(false);
  }

  return () => {
    closed = true;
    if (es) {
      es.close();
      es = null;
    }
  };
}

/**
 * Sync entire dataset to server (when importing, modifying settings, or recovering offline edits)
 */
export async function pushFullSyncData(payload: {
  students?: Student[];
  teachers?: Teacher[];
  reports?: Record<string, StudentReportData>;
  settings?: SchoolSettings;
  attendance?: Record<string, Record<string, 'H' | 'S' | 'I' | 'A'>>;
  attendanceNotes?: Record<string, string>;
}): Promise<SyncMutationResult> {
  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        deviceName: detectDeviceName(),
      }),
    });

    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error('[Sync] Error pushing full sync data:', err);
    return { success: false };
  }
}

/**
 * Sync a single student's report immediately to the server
 */
export async function pushSingleReport(
  studentId: string,
  report: StudentReportData
): Promise<SyncMutationResult> {
  try {
    const res = await fetch('/api/sync/report', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId,
        report,
        deviceName: detectDeviceName(),
      }),
    });

    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error(`[Sync] Error pushing report for student ${studentId}:`, err);
    return { success: false };
  }
}

/**
 * Sync a batch of student reports (used by Pengolahan Nilai Excel matrix & Excel import)
 */
export async function pushBatchReports(
  reports: Record<string, StudentReportData>
): Promise<SyncMutationResult> {
  try {
    const res = await fetch('/api/sync/reports-batch', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reports,
        deviceName: detectDeviceName(),
      }),
    });

    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error('[Sync] Error pushing batch reports:', err);
    return { success: false };
  }
}

/**
 * Sync attendance & daily notes to the server
 */
export async function pushAttendanceSync(params: {
  dateKey: string;
  attendanceMap: Record<string, 'H' | 'S' | 'I' | 'A'>;
  notesMap?: Record<string, string>;
}): Promise<SyncMutationResult> {
  try {
    const res = await fetch('/api/sync/attendance', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...params,
        deviceName: detectDeviceName(),
      }),
    });

    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error('[Sync] Error pushing attendance:', err);
    return { success: false };
  }
}

/**
 * Reset server database to initial mock state
 */
export async function pushResetDatabase(): Promise<boolean> {
  try {
    const res = await fetch('/api/sync/reset', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
    });
    return res.ok;
  } catch (err) {
    console.error('[Sync] Error resetting server database:', err);
    return false;
  }
}
