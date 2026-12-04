import React, { useState } from 'react';
import { 
  X, 
  RefreshCw, 
  CheckCircle2, 
  Cloud, 
  Laptop, 
  Monitor,
  Tablet, 
  Smartphone, 
  Download, 
  Upload, 
  Check, 
  Clock, 
  ShieldCheck, 
  AlertTriangle,
  Copy,
  Link as LinkIcon,
  ArrowUpCircle
} from 'lucide-react';
import { ConnectedDevicesMap, DeviceCategory, getSyncFailureReason } from '../services/syncService';

interface SyncStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  isSyncing: boolean;
  serverReachable: boolean | null;
  pendingLocalChanges: boolean;
  lastSyncTime: Date | null;
  lastUpdatedByDevice?: string;
  serverVersion: number;
  totalStudents: number;
  totalReports: number;
  connectedDevices?: ConnectedDevicesMap | null;
  currentDeviceCategory: DeviceCategory;
  onSelectDeviceCategory: (category: DeviceCategory) => void;
  onManualSync: () => Promise<void>;
  onPushLocalToServer: () => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (jsonContent: string) => void;
}

export const SyncStatusModal: React.FC<SyncStatusModalProps> = ({
  isOpen,
  onClose,
  isSyncing,
  serverReachable,
  pendingLocalChanges,
  lastSyncTime,
  lastUpdatedByDevice,
  serverVersion,
  totalStudents,
  totalReports,
  connectedDevices,
  currentDeviceCategory,
  onSelectDeviceCategory,
  onManualSync,
  onPushLocalToServer,
  onExportBackup,
  onImportBackup,
}) => {
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const currentOriginUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const isDevPreviewHost = typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-');
  const sharedAppUrl = isDevPreviewHost
    ? currentOriginUrl.replace('://ais-dev-', '://ais-pre-')
    : currentOriginUrl;

  if (!isOpen) return null;

  const handleCopyUrl = async (targetUrl = sharedAppUrl) => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setImportStatus('Salin link di atas untuk dibuka di Laptop, Komputer, iPad & HP.');
      setTimeout(() => setImportStatus(null), 3500);
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target?.result as string;
        onImportBackup(text);
        setImportStatus('Backup berhasil dipulihkan & dikirim ke server!');
        setTimeout(() => setImportStatus(null), 3500);
      } catch {
        setImportStatus('Gagal membaca file backup');
      }
    };
    reader.readAsText(file);
  };

  const formatTimeAgo = (date: Date | null) => {
    if (!date) return 'Belum pernah';
    const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSec < 10) return 'Baru saja';
    if (diffSec < 60) return `${diffSec} detik lalu`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} menit lalu`;
    return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  };

  const formatIsoAgo = (iso?: string) => {
    if (!iso) return 'Belum terhubung';
    const parsed = new Date(iso);
    if (isNaN(parsed.getTime())) return 'Belum terhubung';
    return formatTimeAgo(parsed);
  };

  const isConnected = serverReachable === true;

  const deviceCards: {
    key: DeviceCategory;
    title: string;
    icon: React.ReactNode;
  }[] = [
    { key: 'laptop', title: 'Laptop', icon: <Laptop className="w-5 h-5 text-emerald-700" /> },
    { key: 'komputer', title: 'Komputer (PC)', icon: <Monitor className="w-5 h-5 text-emerald-700" /> },
    { key: 'ipad', title: 'iPad / Tablet', icon: <Tablet className="w-5 h-5 text-emerald-700" /> },
    { key: 'hp', title: 'HP (Ponsel)', icon: <Smartphone className="w-5 h-5 text-emerald-700" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200 animate-in fade-in zoom-in duration-200 max-h-[92vh] flex flex-col">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-800 via-emerald-900 to-slate-900 p-6 text-white relative shrink-0">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
              <Cloud className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                  isConnected
                    ? 'bg-emerald-400/20 text-emerald-300 border-emerald-400/30'
                    : 'bg-amber-400/20 text-amber-200 border-amber-400/30'
                }`}>
                  {isConnected ? 'Sinkronisasi Cloud Real-Time Aktif' : 'Koneksi Server Terputus / Offline'}
                </span>
                <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
              </div>
              <h2 className="text-xl font-bold text-white mt-1">
                Sinkronkan Laptop, Komputer, iPad & HP
              </h2>
            </div>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-6 space-y-4 overflow-y-auto">
          
          {/* Connection Status Banner */}
          {serverReachable === false && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                {getSyncFailureReason() === 'static_hosting' ? (
                  <>
                    <strong>Hosting statis ini belum terhubung ke database cloud.</strong>
                    <p className="mt-1">
                      Domain ini hanya menyajikan aplikasi frontend statis tanpa server/database bersama, sehingga perubahan tersimpan lokal per perangkat. Gunakan tombol <strong>Cadangkan / Pulihkan Data (.json)</strong> di bawah untuk memindahkan data antar perangkat, atau aktifkan database cloud (Firebase/PostgreSQL) agar Laptop, Komputer, iPad, dan HP sinkron otomatis.
                    </p>
                  </>
                ) : (
                  <>
                    <strong>Server sinkronisasi belum terjangkau dari perangkat ini.</strong>
                    <p className="mt-1">
                      Perubahan sementara disimpan di perangkat ini. Pastikan koneksi internet aktif atau gunakan tombol <strong>Cadangkan / Pulihkan Data</strong> untuk memindahkan data antar perangkat.
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          {pendingLocalChanges && isConnected && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
              <span className="font-semibold">Ada perubahan lokal yang belum terkirim ke server.</span>
              <button
                type="button"
                onClick={onPushLocalToServer}
                disabled={isSyncing}
                className="px-2.5 py-1 bg-amber-600 text-white rounded-lg font-bold hover:bg-amber-700 cursor-pointer shrink-0"
              >
                Kirim Sekarang
              </button>
            </div>
          )}

          {/* Multi-Device Visual Indicators (4 Perangkat: Laptop, Komputer, iPad, HP) */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
            <div className="text-xs font-bold text-slate-700 mb-3 flex flex-wrap items-center justify-between gap-2">
              <span>Status 4 Perangkat Terhubung (Klik kartu untuk menandai perangkat ini):</span>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                isConnected
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                  : 'text-amber-700 bg-amber-50 border-amber-200'
              }`}>
                {isConnected ? 'Terhubung ke Cloud Server' : 'Penyimpanan Lokal'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              {deviceCards.map((card) => {
                const isThisDevice = currentDeviceCategory === card.key;
                const presence = connectedDevices?.[card.key];
                const hasEverSynced = Boolean(presence?.lastSeen);
                const lastSeenMs = presence?.lastSeen ? new Date(presence.lastSeen).getTime() : 0;
                const isRecentlyActive = Boolean(lastSeenMs && Date.now() - lastSeenMs < 15000);
                const isLiveOnline = Boolean(presence && (presence.activeStreams > 0 || isRecentlyActive));

                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => onSelectDeviceCategory(card.key)}
                    className={`p-3 rounded-xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                      isThisDevice
                        ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-400 shadow-xs'
                        : hasEverSynced
                        ? 'bg-white border-emerald-200 hover:border-emerald-300 text-slate-700'
                        : 'bg-white border-slate-200 hover:border-slate-300 text-slate-600'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 relative">
                      {card.icon}
                      {(isLiveOnline || (isThisDevice && isConnected)) && (
                        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white"></span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-slate-800">{card.title}</div>
                    <div className={`text-[10px] font-medium flex items-center gap-1 ${
                      isThisDevice && isConnected
                        ? 'text-emerald-700'
                        : hasEverSynced
                        ? 'text-emerald-600'
                        : 'text-slate-400'
                    }`}>
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span className="truncate max-w-[100px]">
                        {isThisDevice
                          ? isConnected ? 'Aktif (Ini)' : 'Lokal (Ini)'
                          : isLiveOnline
                          ? 'Online Live'
                          : hasEverSynced
                          ? formatIsoAgo(presence?.lastSeen)
                          : 'Siap Sinkron'}
                      </span>
                    </div>
                    {isThisDevice && (
                      <span className="text-[9px] bg-emerald-700 text-white px-1.5 py-0.2 rounded font-bold">
                        Perangkat Ini
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Same-URL Check Box */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-950 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-blue-900">
              <LinkIcon className="w-3.5 h-3.5" />
              <span>
                {isDevPreviewHost
                  ? 'Link Bersama untuk iPad, HP, Laptop & Komputer:'
                  : 'Link Aplikasi Cloud Aktif (Buka Link yang Sama di Laptop, Komputer, iPad & HP):'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={sharedAppUrl}
                className="flex-1 bg-white border border-blue-200 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-700 select-all"
              />
              <button
                type="button"
                onClick={() => handleCopyUrl(sharedAppUrl)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Tersalin!' : 'Salin Link'}</span>
              </button>
            </div>
            <p className="text-[11px] text-blue-800 leading-relaxed">
              {isDevPreviewHost ? (
                <>
                  Saat ini Anda membuka mode pratinjau editor. Untuk sinkronisasi penuh ke <strong>iPad, HP, Laptop, dan Komputer</strong>, buka link bersama di atas di keempat perangkat Anda agar terhubung ke server cloud yang sama.
                </>
              ) : (
                <>
                  Pastikan <strong>Laptop, Komputer, iPad, dan HP</strong> membuka alamat link yang <strong>sama persis</strong> di atas agar perubahan nilai, absensi, dan rapot langsung tersinkron otomatis secara real-time.
                </>
              )}
            </p>
          </div>

          {/* Sync Stats Info */}
          <div className="space-y-2 text-xs text-slate-600">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="flex items-center gap-1.5 text-slate-500">
                <Clock className="w-3.5 h-3.5" /> Terakhir Disinkronkan:
              </span>
              <span className="font-bold text-slate-800">{formatTimeAgo(lastSyncTime)}</span>
            </div>
            
            {lastUpdatedByDevice && (
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Terakhir Diperbarui Oleh:</span>
                <span className="font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  {lastUpdatedByDevice}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Jumlah Data Aktif:</span>
              <span className="font-bold text-slate-800">{totalStudents} Siswa • {totalReports} Rapot</span>
            </div>

            <div className="flex items-center justify-between py-1.5">
              <span className="text-slate-500">Revisi Versi Server:</span>
              <span className="font-mono font-bold text-slate-700">v{serverVersion}</span>
            </div>
          </div>

          {/* Explanation Alert */}
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Setiap kali Anda menyimpan nilai di <strong>Laptop</strong> atau <strong>Komputer</strong>, data langsung terkirim ke cloud server sehingga <strong>iPad</strong> dan <strong>HP</strong> otomatis ikut terbarui dalam hitungan detik.
            </p>
          </div>

          {importStatus && (
            <div className="p-2.5 rounded-lg bg-slate-800 text-white text-xs font-semibold text-center animate-in fade-in">
              {importStatus}
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onManualSync}
                disabled={isSyncing}
                className="py-2.5 px-3 bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Menyinkronkan...' : 'Tarik Data Terbaru'}</span>
              </button>

              <button
                type="button"
                onClick={onPushLocalToServer}
                disabled={isSyncing}
                className="py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ArrowUpCircle className="w-4 h-4" />
                <span>Kirim Data Perangkat Ini</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="flex-1 py-2 px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                title="Unduh seluruh basis data siswa dan nilai rapot dalam format JSON"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Cadangkan Data (.json)</span>
              </button>

              <label className="flex-1 py-2 px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer text-center">
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                <span>Pulihkan Cadangan</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleFileImport}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Footer note */}
        <div className="bg-slate-50 px-6 py-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 shrink-0">
          <span>SMP Islam Al Azhar 9 Bekasi</span>
          <button 
            type="button" 
            onClick={onClose} 
            className="font-bold text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            Tutup
          </button>
        </div>

      </div>
    </div>
  );
};
