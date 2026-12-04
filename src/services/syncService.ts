import { Student, Teacher, StudentReportData, SchoolSettings } from '../types';

export type DeviceCategory = 'laptop' | 'komputer' | 'ipad' | 'hp';

export interface DevicePresence {
  type: DeviceCategory;
  label: string;
  lastSeen: string;
  activeStreams: number;
}

export type ConnectedDevicesMap = Record<DeviceCategory, DevicePresence>;

export interface SyncStatus {
  version: number;
  lastUpdated: string;
  updatedByDevice?: string;
  updatedByClientId?: string;
  instanceId?: string;
  studentsCount: number;
  reportsCount: number;
  isInitialSeed?: boolean;
  connectedDevices?: ConnectedDevicesMap;
}

export interface FullSyncData {
  version: number;
  lastUpdated: string;
  updatedByDevice?: string;
  updatedByClientId?: string;
  instanceId?: string;
  isInitialSeed?: boolean;
  connectedDevices?: ConnectedDevicesMap;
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

const DEVICE_CATEGORY_STORAGE_KEY = 'smpia9_device_category_v1';
const DEVICE_MANUAL_STORAGE_KEY = 'smpia9_device_manual_v1';
const CLIENT_ID_STORAGE_KEY = 'smpia9_client_id_v1';

export type SyncFailureReason = 'none' | 'static_hosting' | 'network';
let lastSyncFailureReason: SyncFailureReason = 'none';

export function getSyncFailureReason(): SyncFailureReason {
  return lastSyncFailureReason;
}

export function getClientId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing) return existing;
    const created = `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(CLIENT_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return 'cli-fallback';
  }
}

export function autoDetectDeviceCategory(): DeviceCategory {
  if (typeof window === 'undefined') return 'komputer';
  const ua = navigator.userAgent;
  const isCoarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasTouch = navigator.maxTouchPoints > 1 || (typeof document !== 'undefined' && 'ontouchend' in document) || isCoarsePointer;
  const minScreen = window.screen ? Math.min(window.screen.width, window.screen.height) : 0;
  const isIPad =
    /iPad/i.test(ua) ||
    (/Macintosh/i.test(ua) && hasTouch) ||
    (isCoarsePointer && minScreen >= 600);
  if (isIPad || /Tablet|Android(?!.*Mobile)/i.test(ua)) return 'ipad';
  if (/iPhone|Android.*Mobile|Mobile/i.test(ua) || (isCoarsePointer && minScreen > 0 && minScreen < 600)) return 'hp';
  if (window.screen && window.screen.width >= 1920 && !hasTouch && !/Macintosh/i.test(ua)) {
    return 'komputer';
  }
  return 'laptop';
}

export function getDeviceCategory(): DeviceCategory {
  if (typeof window === 'undefined') return 'komputer';
  try {
    const isManual = localStorage.getItem(DEVICE_MANUAL_STORAGE_KEY) === 'true';
    const saved = localStorage.getItem(DEVICE_CATEGORY_STORAGE_KEY) as DeviceCategory | null;
    if (isManual && saved && ['laptop', 'komputer', 'ipad', 'hp'].includes(saved)) {
      return saved;
    }
  } catch {}
  const detected = autoDetectDeviceCategory();
  try {
    localStorage.setItem(DEVICE_CATEGORY_STORAGE_KEY, detected);
  } catch {}
  return detected;
}

export function setDeviceCategory(category: DeviceCategory): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DEVICE_CATEGORY_STORAGE_KEY, category);
    localStorage.setItem(DEVICE_MANUAL_STORAGE_KEY, 'true');
  } catch {}
}

export function detectDeviceName(): string {
  if (typeof window === 'undefined') return 'Server';
  const category = getDeviceCategory();
  switch (category) {
    case 'laptop':
      return 'Laptop';
    case 'komputer':
      return 'Komputer (PC)';
    case 'ipad':
      return 'iPad / Tablet';
    case 'hp':
      return 'HP (Ponsel)';
  }
}

function getDeviceQueryParams(): string {
  const deviceType = getDeviceCategory();
  const deviceLabel = encodeURIComponent(detectDeviceName());
  const clientId = encodeURIComponent(getClientId());
  return `deviceType=${deviceType}&deviceLabel=${deviceLabel}&clientId=${clientId}`;
}

/**
 * Fetch the latest synchronized database from the centralized server
 * Uses cache: 'no-store' + cache-buster timestamp to prevent iOS/iPadOS Safari caching.
 */
export async function fetchServerData(): Promise<FullSyncData | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const res = await fetch(`/api/sync?${getDeviceQueryParams()}&_t=${Date.now()}`, {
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
      lastSyncFailureReason = 'static_hosting';
      throw new Error('Server did not return JSON');
    }

    const data = await res.json();
    if (data && Array.isArray(data.students) && data.reports) {
      lastSyncFailureReason = 'none';
      return data as FullSyncData;
    }
    lastSyncFailureReason = 'network';
    return null;
  } catch (err) {
    if (lastSyncFailureReason !== 'static_hosting') {
      lastSyncFailureReason = 'network';
    }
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

    const res = await fetch(`/api/sync/status?${getDeviceQueryParams()}&_t=${Date.now()}`, {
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
      lastSyncFailureReason = 'network';
      return null;
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      lastSyncFailureReason = 'static_hosting';
      return null;
    }

    lastSyncFailureReason = 'none';
    return (await res.json()) as SyncStatus;
  } catch {
    if (lastSyncFailureReason !== 'static_hosting') {
      lastSyncFailureReason = 'network';
    }
    return null;
  }
}

/**
 * Subscribe to real-time SSE stream for instant updates (< 1 second) across Laptop, Komputer, iPad, and HP
 * Includes automatic reconnection if iOS/iPadOS Safari or Cloud Run closes the stream.
 */
export function subscribeToSyncStream(
  onSyncEvent: (status: SyncStatus) => void,
  onStatusChange?: (connected: boolean) => void,
  onPresenceEvent?: (devices: ConnectedDevicesMap) => void
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let es: EventSource | null = null;
  let closed = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    if (closed) return;
    if (es) {
      es.close();
      es = null;
    }

    try {
      es = new EventSource(`/api/sync/stream?${getDeviceQueryParams()}&_t=${Date.now()}`);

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

      es.addEventListener('presence', (evt: MessageEvent) => {
        if (closed || !onPresenceEvent) return;
        try {
          const parsed = JSON.parse(evt.data) as { connectedDevices?: ConnectedDevicesMap };
          if (parsed.connectedDevices) {
            onPresenceEvent(parsed.connectedDevices);
          }
        } catch {
          // ignore malformed chunk
        }
      });

      es.onerror = () => {
        if (closed) return;
        if (onStatusChange) onStatusChange(false);
        if (es && es.readyState === EventSource.CLOSED) {
          es.close();
          es = null;
          if (!reconnectTimer) {
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              connect();
            }, 3000);
          }
        }
      };
    } catch {
      if (onStatusChange) onStatusChange(false);
      if (!reconnectTimer) {
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          connect();
        }, 4000);
      }
    }
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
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
        deviceType: getDeviceCategory(),
        deviceName: detectDeviceName(),
        clientId: getClientId(),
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
        deviceType: getDeviceCategory(),
        deviceName: detectDeviceName(),
        clientId: getClientId(),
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
        deviceType: getDeviceCategory(),
        deviceName: detectDeviceName(),
        clientId: getClientId(),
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
        deviceType: getDeviceCategory(),
        deviceName: detectDeviceName(),
        clientId: getClientId(),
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
