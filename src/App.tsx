import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  MessageSquare,
  BarChart3,
  ClipboardList,
  FileEdit,
  Phone,
  BookOpen,
  Upload,
  Download,
  Save,
  RotateCcw,
  HardDrive,
  Presentation,
  Undo2,
  Menu,
  X,
  Clock,
  Sun,
  Moon,
  Monitor,
  ShieldAlert,
} from 'lucide-react';
import {
  ACCENT_OPTIONS,
  DEFAULT_DATA,
  DEFAULT_SOURCE,
  DEFAULT_TEMPLATE,
  GROUP_LABELS,
  MAX_BANNER,
  RESP_DEFAULT_URL,
  STORAGE_KEYS,
} from './data/defaults';
import type {
  AccentKey,
  ConfirmState,
  FormResponse,
  PeriodPreset,
  RespColMap,
  TabKey,
  TemplateGroup,
  TemplateRatings,
  ThemeMode,
  ThemeSettings,
  TicketRow,
  TicketStatus,
  ToastMessage,
} from './types/csat';
import {
  applyBackup,
  buildMessage,
  canEmail,
  detectCols,
  detectDateOrder,
  emailsOf,
  findMatches,
  fromIso,
  gVal,
  gvizJsonp,
  makeBackup,
  nameOf,
  niceName,
  normPhone,
  openExternalLink,
  parseCSV,
  parseRespDate,
  phoneOf,
  readJSON,
  sheetRef,
  shrinkImage,
  statusOf,
  summaryRows,
  toCSV,
  validPhone,
  writeJSON,
} from './utils/csatHelpers';
import { BannerShowcase } from './components/BannerShowcase';
import { TicketsTab } from './components/TicketsTab';
import { ChartsTab } from './components/ChartsTab';
import { ResponsesTab } from './components/ResponsesTab';
import { TemplateTab } from './components/TemplateTab';
import { PhonesTab } from './components/PhonesTab';
import { GuideTab } from './components/GuideTab';
import {
  ConfirmDialog,
  PresentationModal,
  PreviewQueueModal,
  ResponseDetailModal,
  StorageModal,
  ToastBar,
} from './components/Modals';

const EMPTY_RESP_MAP: RespColMap = {
  ts: -1,
  email: -1,
  kode: -1,
  nama: -1,
  alasan: -1,
  saran: -1,
  role: -1,
  beda: -1,
  tahap: -1,
};

const TAB_META: Array<{
  key: TabKey;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'tickets',
    label: 'Tiket & Kirim WA',
    subtitle: 'Monitoring tiket CSAT, tindak lanjut WhatsApp, dan follow-up email',
    icon: MessageSquare,
  },
  {
    key: 'chart',
    label: 'Grafik CSAT',
    subtitle: 'Analitik rating, perbandingan periode, tren mingguan, dan performa Agent L1',
    icon: BarChart3,
  },
  {
    key: 'resp',
    label: 'Respons Form',
    subtitle: 'Sinkronisasi jawaban Google Form dan pencocokan otomatis ke tiket',
    icon: ClipboardList,
  },
  {
    key: 'tpl',
    label: 'Template WA',
    subtitle: 'Kelola pesan tindak lanjut dinamis berdasarkan kategori rating',
    icon: FileEdit,
  },
  {
    key: 'phone',
    label: 'Nama & Nomor',
    subtitle: 'Koreksi nama requestor dan nomor WhatsApp penerima secara lokal',
    icon: Phone,
  },
  {
    key: 'guide',
    label: 'Panduan',
    subtitle: 'Alur kerja operasional, export laporan, dan keamanan data browser',
    icon: BookOpen,
  },
];

export default function App() {
  /* ===== Core Data & Persistence State ===== */
  const [rows, setRows] = useState<TicketRow[]>(() => {
    const d = readJSON<{ name?: string; rows?: TicketRow[] }>(STORAGE_KEYS.DATA);
    return Array.isArray(d.rows) && d.rows.length ? d.rows : DEFAULT_DATA;
  });

  const [sourceName, setSourceName] = useState<string>(() => {
    const d = readJSON<{ name?: string; rows?: TicketRow[] }>(STORAGE_KEYS.DATA);
    return Array.isArray(d.rows) && d.rows.length ? d.name || 'File upload' : DEFAULT_SOURCE;
  });

  const isCustomData = rows !== DEFAULT_DATA;

  const [sent, setSent] = useState<Record<string, string>>(() =>
    readJSON<Record<string, string>>(STORAGE_KEYS.SENT)
  );
  const [statuses, setStatuses] = useState<Record<string, TicketStatus>>(() =>
    readJSON<Record<string, TicketStatus>>(STORAGE_KEYS.STATUS)
  );
  const [notes, setNotes] = useState<Record<string, string>>(() =>
    readJSON<Record<string, string>>(STORAGE_KEYS.NOTE)
  );
  const [via, setVia] = useState<Record<string, string>>(() =>
    readJSON<Record<string, string>>(STORAGE_KEYS.VIA)
  );
  const [phones, setPhones] = useState<Record<string, string>>(() =>
    readJSON<Record<string, string>>(STORAGE_KEYS.PHONE)
  );
  const [names, setNames] = useState<Record<string, string>>(() =>
    readJSON<Record<string, string>>(STORAGE_KEYS.NAME)
  );
  const [template, setTemplate] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.TPL) || DEFAULT_TEMPLATE;
    } catch {
      return DEFAULT_TEMPLATE;
    }
  });
  const [tplR, setTplR] = useState<TemplateRatings>(() => {
    const stored = readJSON<Partial<TemplateRatings>>(STORAGE_KEYS.TPL_R);
    return { low: stored.low || '', mid: stored.mid || '' };
  });

  const [banners, setBanners] = useState<string[]>(() => {
    try {
      const b = JSON.parse(localStorage.getItem(STORAGE_KEYS.BANNER) || '[]');
      return Array.isArray(b)
        ? b.filter((u) => typeof u === 'string' && /^data:image\/jpeg;base64,/.test(u))
        : [];
    } catch {
      return [];
    }
  });

  const [theme, setTheme] = useState<ThemeSettings>(() => {
    const stored = readJSON<Partial<ThemeSettings>>(STORAGE_KEYS.THEME);
    return {
      mode: stored.mode === 'light' || stored.mode === 'dark' || stored.mode === 'auto' ? stored.mode : 'auto',
      accent:
        stored.accent === 'wa' ||
        stored.accent === 'biru' ||
        stored.accent === 'ungu' ||
        stored.accent === 'oranye' ||
        stored.accent === 'merah'
          ? stored.accent
          : 'wa',
    };
  });

  const [target, setTarget] = useState<number>(() => {
    try {
      const t = Number(localStorage.getItem(STORAGE_KEYS.TARGET));
      return t >= 1 && t <= 5 ? t : 4;
    } catch {
      return 4;
    }
  });

  const [fuDaysThreshold, setFuDaysThreshold] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem(STORAGE_KEYS.FU_DAYS));
      return v >= 1 && v <= 30 ? v : 2;
    } catch {
      return 2;
    }
  });

  const [pageSize, setPageSize] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem(STORAGE_KEYS.PAGE_SIZE));
      return v >= 10 && v % 10 === 0 && v <= 100 ? v : 10;
    } catch {
      return 10;
    }
  });

  /* ===== UI & Navigation State ===== */
  const [activeTab, setActiveTab] = useState<TabKey>('tickets');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [truncateCase, setTruncateCase] = useState(true);
  const [maxCaseLen, setMaxCaseLen] = useState(350);

  // Chart Period state (shared with Presentation Mode & Export Summary)
  const [chartPreset, setChartPreset] = useState<PeriodPreset>('all');
  const [chartFrom, setChartFrom] = useState('');
  const [chartTo, setChartTo] = useState('');
  const chartPeriod = useMemo(() => {
    const a = fromIso(chartFrom);
    const b = fromIso(chartTo);
    return a && b && a <= b ? { a, b } : null;
  }, [chartFrom, chartTo]);

  // Responses Form state
  const [respUrl, setRespUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.RESP_URL) || RESP_DEFAULT_URL;
    } catch {
      return RESP_DEFAULT_URL;
    }
  });
  const [resp, setResp] = useState<FormResponse[]>([]);
  const [respCols, setRespCols] = useState<string[]>([]);
  const [respMap, setRespMap] = useState<RespColMap>(EMPTY_RESP_MAP);
  const [respStatusMsg, setRespStatusMsg] = useState('');
  const [isLoadingSheet, setIsLoadingSheet] = useState(false);

  // Modals & Toasts
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const [queue, setQueue] = useState<{ list: number[]; pos: number } | null>(null);
  const [detailResp, setDetailResp] = useState<FormResponse | null>(null);
  const [storageOpen, setStorageOpen] = useState(false);
  const [presentOpen, setPresentOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Real-time WIB clock
  const [clockText, setClockText] = useState('');

  // File refs
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  const notify = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 2400);
    },
    []
  );

  /* ===== Apply Theme to <html> ===== */
  useEffect(() => {
    writeJSON(STORAGE_KEYS.THEME, theme);
    const apply = () => {
      const sysDark =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      const isDark = theme.mode === 'dark' || (theme.mode === 'auto' && sysDark);
      const root = document.documentElement;
      root.classList.toggle('dark', isDark);
      root.setAttribute('data-accent', theme.accent);
      root.style.colorScheme = isDark ? 'dark' : 'light';
    };
    apply();
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme]);

  /* ===== WIB Clock ===== */
  useEffect(() => {
    const dateFmt = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const timeFmt = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const tick = () => {
      const d = new Date();
      setClockText(`${dateFmt.format(d)} • ${timeFmt.format(d)} WIB`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  /* ===== Global Escape Handler for Modals & Presentation ===== */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmState) {
        setConfirmState(null);
        return;
      }
      if (presentOpen) {
        setPresentOpen(false);
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        return;
      }
      if (detailResp) setDetailResp(null);
      if (storageOpen) setStorageOpen(false);
      if (previewIdx !== null) {
        setPreviewIdx(null);
        setQueue(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmState, presentOpen, detailResp, storageOpen, previewIdx]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        // Only close if user exited browser fullscreen manually
        setPresentOpen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  /* ===== Google Sheet & Form Responses Loader ===== */
  const applyRespTable = useCallback((table: string[][], src: string) => {
    if (!table.length) return;
    const head = table[0].map((x) => String(x == null ? '' : x).trim());
    const map = detectCols(head);
    const order = detectDateOrder(table.slice(1).map((r) => r[map.ts]));
    const parsed: FormResponse[] = table
      .slice(1)
      .filter((r) => r.some((c) => String(c == null ? '' : c).trim() !== ''))
      .map((r, i) => {
        const v = head.map((_, k) => String(r[k] == null ? '' : r[k]));
        return {
          v,
          i,
          d: parseRespDate(v[map.ts], order),
        };
      });

    setRespCols(head);
    setRespMap(map);
    setResp(parsed);

    let msg = `${parsed.length} respons dimuat dari ${src} (${new Date().toLocaleTimeString('id-ID')}).`;
    if (map.kode < 0) {
      msg += ' Kolom “Kode Distributor” tidak ditemukan, pencocokan ke tiket tidak aktif.';
    }
    setRespStatusMsg(msg);
  }, []);

  const loadFromSheet = useCallback(
    async (overrideUrl?: string) => {
      const url = (overrideUrl ?? respUrl).trim();
      const ref = sheetRef(url);
      if (!ref) {
        setRespStatusMsg('Link Google Sheet tidak valid.');
        return;
      }
      try {
        localStorage.setItem(STORAGE_KEYS.RESP_URL, url);
      } catch {
        // ignore
      }
      setIsLoadingSheet(true);
      setRespStatusMsg('Memuat respons dari Google Sheet…');

      let table: string[][] | null = null;
      let err = '';
      try {
        const res = await fetch(
          `https://docs.google.com/spreadsheets/d/${ref.id}/gviz/tq?tqx=out:csv&headers=1&gid=${ref.gid}`
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const txt = (await res.text()).replace(/^\uFEFF/, '');
        if (/^\s*</.test(txt)) throw new Error('sheet tidak publik');
        table = parseCSV(txt);
      } catch (e) {
        err = e instanceof Error ? e.message : String(e);
      }

      if (!table || !table.length) {
        try {
          table = await gvizJsonp(ref);
        } catch (e) {
          err += ' / ' + (e instanceof Error ? e.message : String(e));
        }
      }

      setIsLoadingSheet(false);
      if (!table || !table.length) {
        setRespStatusMsg(
          `Gagal memuat dari Google Sheet (${err}). Pastikan sheet dibagikan “Siapa saja yang memiliki link” (Viewer) dan perangkat terhubung internet, atau gunakan tombol Upload.`
        );
        return;
      }
      applyRespTable(table, 'Google Sheet');
    },
    [respUrl, applyRespTable]
  );

  useEffect(() => {
    loadFromSheet(respUrl);
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ===== Ticket Mutators ===== */
  const handleStatusChange = (row: TicketRow, newStatus: TicketStatus) => {
    const k = row['Ticket No'];
    const nextStatuses = { ...statuses, [k]: newStatus };
    setStatuses(nextStatuses);
    if (newStatus === 'Belum') {
      const nextSent = { ...sent };
      delete nextSent[k];
      setSent(nextSent);
      writeJSON(STORAGE_KEYS.SENT, nextSent);
      if (via[k]) {
        const nextVia = { ...via };
        delete nextVia[k];
        setVia(nextVia);
        writeJSON(STORAGE_KEYS.VIA, nextVia);
      }
    }
    if (!writeJSON(STORAGE_KEYS.STATUS, nextStatuses)) {
      notify('Browser tidak bisa menyimpan status', 'error');
    }
  };

  const handleNoteChange = (row: TicketRow, val: string) => {
    const k = row['Ticket No'];
    const nextNotes = { ...notes };
    if (val.trim()) nextNotes[k] = val;
    else delete nextNotes[k];
    setNotes(nextNotes);
    if (!writeJSON(STORAGE_KEYS.NOTE, nextNotes)) {
      notify('Browser tidak bisa menyimpan catatan', 'error');
    }
  };

  const handleSetPhone = (row: TicketRow, raw: string): boolean => {
    const d = normPhone(raw);
    const key = row['Ticket No'];
    if (String(raw).trim() && !validPhone(d)) {
      notify('Nomor tidak valid (contoh: 081234567890)', 'warning');
      return false;
    }
    const nextPhones = { ...phones };
    if (!d || d === normPhone(row['Client Employee Phone Number'])) {
      delete nextPhones[key];
    } else {
      nextPhones[key] = d;
    }
    setPhones(nextPhones);
    if (!writeJSON(STORAGE_KEYS.PHONE, nextPhones)) {
      notify('Browser tidak bisa menyimpan; berlaku sampai halaman ditutup', 'warning');
    }
    return true;
  };

  const handleSavePhoneAndName = (row: TicketRow, rawName: string, rawPhone: string): boolean => {
    if (!handleSetPhone(row, rawPhone)) return false;
    const key = row['Ticket No'];
    const clean = String(rawName).replace(/\s+/g, ' ').trim();
    const nextNames = { ...names };
    if (!clean || clean === niceName(row['Request For Name'])) {
      delete nextNames[key];
    } else {
      nextNames[key] = clean;
    }
    setNames(nextNames);
    if (!writeJSON(STORAGE_KEYS.NAME, nextNames)) {
      notify('Browser tidak bisa menyimpan; berlaku sampai halaman ditutup', 'warning');
    }
    notify('Perubahan disimpan', 'success');
    return true;
  };

  const handleResetPhoneRow = (row: TicketRow) => {
    const key = row['Ticket No'];
    const nextPhones = { ...phones };
    const nextNames = { ...names };
    delete nextPhones[key];
    delete nextNames[key];
    setPhones(nextPhones);
    setNames(nextNames);
    writeJSON(STORAGE_KEYS.PHONE, nextPhones);
    writeJSON(STORAGE_KEYS.NAME, nextNames);
    notify('Data asli dikembalikan', 'success');
  };

  const openWA = (idx: number, text: string, phoneOverride?: string) => {
    const r = rows[idx];
    if (!r) return;
    const ph = phoneOverride ? normPhone(phoneOverride) : phoneOf(r, phones);
    if (!ph) {
      notify('Nomor HP kosong', 'warning');
      return;
    }
    openExternalLink(`https://wa.me/${ph}?text=${encodeURIComponent(text)}`);

    const k = r['Ticket No'];
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    const stamp = `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;

    const nextSent = { ...sent, [k]: stamp };
    setSent(nextSent);
    writeJSON(STORAGE_KEYS.SENT, nextSent);

    if (via[k]) {
      const nextVia = { ...via };
      delete nextVia[k];
      setVia(nextVia);
      writeJSON(STORAGE_KEYS.VIA, nextVia);
    }

    if (statusOf(r, statuses, sent) === 'Belum' || !statuses[k]) {
      const nextStatuses = { ...statuses, [k]: 'Dikirim' as TicketStatus };
      setStatuses(nextStatuses);
      writeJSON(STORAGE_KEYS.STATUS, nextStatuses);
    }
  };

  const openEmail = (idx: number) => {
    const r = rows[idx];
    if (!r) return;
    const k = r['Ticket No'];
    if (!canEmail(r, phones)) {
      notify('Follow-up email aktif bila nomor WA bermasalah dan email tersedia', 'warning');
      return;
    }
    const full = buildMessage(r, template, tplR, names, truncateCase, maxCaseLen);
    const subject = `Follow-up CSAT Tiket ${k}`;
    let text = full;
    if (encodeURIComponent(text).length > 1800) {
      while (text.length > 50 && encodeURIComponent(text + '…').length > 1800) {
        text = text.slice(0, Math.floor(text.length * 0.95));
      }
      text += '…';
      navigator.clipboard
        .writeText(full)
        .then(() => notify('Pesan panjang dipotong; versi lengkap disalin ke clipboard', 'info'))
        .catch(() => notify('Pesan panjang dipotong oleh aplikasi email', 'warning'));
    }

    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    const stamp = `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
    const nextSent = { ...sent, [k]: stamp };
    const nextVia = { ...via, [k]: 'email' };
    setSent(nextSent);
    setVia(nextVia);
    writeJSON(STORAGE_KEYS.SENT, nextSent);
    writeJSON(STORAGE_KEYS.VIA, nextVia);

    if (statusOf(r, statuses, sent) === 'Belum' || !statuses[k]) {
      const nextStatuses = { ...statuses, [k]: 'Dikirim' as TicketStatus };
      setStatuses(nextStatuses);
      writeJSON(STORAGE_KEYS.STATUS, nextStatuses);
    }

    window.location.href = `mailto:${emailsOf(r).join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  };

  /* ===== Sequential Queue ===== */
  const handleStartQueue = (indices: number[]) => {
    if (!indices.length) return;
    setQueue({ list: indices, pos: 0 });
    setPreviewIdx(indices[0]);
  };

  const advanceQueue = () => {
    if (!queue) {
      setPreviewIdx(null);
      return;
    }
    const nextPos = queue.pos + 1;
    if (nextPos >= queue.list.length) {
      setQueue(null);
      setPreviewIdx(null);
      notify('Antrian selesai', 'success');
    } else {
      setQueue({ ...queue, pos: nextPos });
      setPreviewIdx(queue.list[nextPos]);
    }
  };

  /* ===== Excel / CSV Upload & Export ===== */
  const handleUploadTicketFile = async (file: File) => {
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawData = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
        defval: '',
        raw: false,
      });
      const data: TicketRow[] = rawData.map((o) => {
        const n: Record<string, string> = {};
        Object.keys(o).forEach((k) => {
          n[k.trim()] = String(o[k] ?? '').trim();
        });
        return n as TicketRow;
      });
      if (!data.length || !('Ticket No' in data[0])) {
        setConfirmState({
          title: 'Format File Tidak Dikenali',
          message: "Kolom wajib 'Ticket No' tidak ditemukan pada baris header sheet pertama.",
          confirmLabel: 'Mengerti',
          cancelLabel: '',
          onConfirm: () => {},
        });
        return;
      }

      setRows(data);
      setSourceName(file.name);

      const saved = writeJSON(STORAGE_KEYS.DATA, { name: file.name, rows: data });
      if (!saved && banners.length > 0) {
        setConfirmState({
          title: 'Penyimpanan Browser Penuh',
          message:
            'Penyimpanan browser penuh (kemungkinan karena banner tambahan). Hapus banner tambahan agar data tiket baru bisa disimpan secara permanen? Banner utama tetap ada.',
          confirmLabel: 'Hapus Banner Tambahan & Simpan',
          destructive: true,
          onConfirm: () => {
            setBanners([]);
            try {
              localStorage.setItem(STORAGE_KEYS.BANNER, '[]');
            } catch {
              // ignore
            }
            const retry = writeJSON(STORAGE_KEYS.DATA, { name: file.name, rows: data });
            if (retry) notify('Banner tambahan dihapus & data berhasil disimpan', 'success');
          },
        });
      } else if (!saved) {
        try {
          localStorage.removeItem(STORAGE_KEYS.DATA);
        } catch {
          // ignore
        }
        notify('Data tampil sementara namun penyimpanan browser penuh', 'warning');
      } else {
        notify(`${data.length} baris berhasil dimuat`, 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setConfirmState({
        title: 'Gagal Membaca File',
        message: `Terjadi kendala saat membaca file Excel/CSV: ${msg}`,
        confirmLabel: 'Tutup',
        cancelLabel: '',
        onConfirm: () => {},
      });
    }
  };

  const handleExportTickets = () => {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    const name = `evaluasi-csat-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
    const baseCols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    const head = baseCols.concat([
      'Nama Dipakai',
      'Nomor Penerima',
      'Status Tindak Lanjut',
      'Catatan',
      'Waktu Kirim',
      'Isi Form',
      'Waktu Isi Form',
      'Alasan Rating',
      'Tahap Belum Sesuai',
      'Kanal Kirim',
    ]);
    const table = [head].concat(
      rows.map((r) => {
        const k = r['Ticket No'];
        const m = findMatches(r, resp, respMap);
        const x = m[0];
        return baseCols
          .map((c) => (r[c] == null ? '' : String(r[c])))
          .concat([
            nameOf(r, names),
            phoneOf(r, phones),
            statusOf(r, statuses, sent),
            notes[k] || '',
            sent[k] || '',
            x ? 'Sudah' : resp.length ? 'Belum' : 'Respons belum dimuat',
            x ? gVal(x, respMap, 'ts') : '',
            x ? gVal(x, respMap, 'alasan') : '',
            x ? gVal(x, respMap, 'tahap') : '',
            via[k] ? 'Email' : sent[k] ? 'WA' : '',
          ]);
      })
    );

    try {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet(
          [['Ringkasan Evaluasi CSAT L1 DMS', '']].concat(
            summaryRows(rows, chartPeriod, target, statuses, sent).map(([k, v]) => [
              k,
              String(v),
            ])
          )
        ),
        'Ringkasan'
      );
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(table), 'Evaluasi CSAT');
      XLSX.writeFile(wb, `${name}.xlsx`);
      notify('File Excel diekspor', 'success');
    } catch {
      const blob = new Blob(['\uFEFF' + toCSV(table)], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${name}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      notify('Diunduh sebagai CSV', 'info');
    }
  };

  const handleUploadRespFile = async (file: File) => {
    try {
      if (/\.csv$/i.test(file.name)) {
        applyRespTable(parseCSV((await file.text()).replace(/^\uFEFF/, '')), file.name);
      } else {
        const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
        const aoa = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[wb.SheetNames[0]], {
          header: 1,
          defval: '',
          raw: false,
        });
        applyRespTable(aoa, file.name);
      }
      notify('File respons form berhasil dimuat', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setConfirmState({
        title: 'Gagal Membaca File Respons',
        message: `Terjadi kendala: ${msg}`,
        confirmLabel: 'Tutup',
        cancelLabel: '',
        onConfirm: () => {},
      });
    }
  };

  const handleExportResp = (list: FormResponse[]) => {
    if (!list.length) {
      notify('Tidak ada respons untuk diexport', 'warning');
      return;
    }
    const table = [respCols.concat(['Tiket Cocok'])].concat(
      list.map((x) =>
        respCols
          .map((_, i) => (x.v[i] == null ? '' : String(x.v[i])))
          .concat([
            rows
              .filter((r) => findMatches(r, resp, respMap)[0] === x)
              .map((r) => r['Ticket No'])
              .join(', '),
          ])
      )
    );
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    const name = `respons-form-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;

    try {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(table), 'Respons Form');
      XLSX.writeFile(wb, `${name}.xlsx`);
      notify('File respons diekspor ke Excel', 'success');
    } catch {
      const blob = new Blob(['\uFEFF' + toCSV(table)], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${name}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      notify('Diunduh sebagai CSV', 'info');
    }
  };

  /* ===== Backup, Restore, Reset, Banner ===== */
  const handleBackup = () => {
    const b = makeBackup();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' }));
    a.download = `cadangan-csat-${b.saved.slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    notify('File cadangan diunduh', 'success');
  };

  const handleRestoreFile = (file: File) => {
    setConfirmState({
      title: 'Pulihkan Cadangan',
      message:
        'Pulihkan akan MENGGANTI status, catatan, template, nama, nomor, dan data tiket di browser ini dengan isi file cadangan. Lanjutkan?',
      confirmLabel: 'Ya, Pulihkan Sekarang',
      destructive: true,
      onConfirm: async () => {
        try {
          applyBackup(await file.text());
          window.location.reload();
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          notify(`Gagal memulihkan: ${msg}`, 'error');
        }
      },
    });
  };

  const handleResetStatuses = () => {
    setConfirmState({
      title: 'Reset Semua Status',
      message: "Kembalikan semua status tiket ke 'Belum'? Catatan tindak lanjut tidak akan dihapus.",
      confirmLabel: 'Reset Status',
      destructive: true,
      onConfirm: () => {
        setSent({});
        setStatuses({});
        setVia({});
        writeJSON(STORAGE_KEYS.SENT, {});
        writeJSON(STORAGE_KEYS.STATUS, {});
        writeJSON(STORAGE_KEYS.VIA, {});
        notify('Semua status dikembalikan ke Belum', 'success');
      },
    });
  };

  const handleRevertDefaultData = () => {
    setConfirmState({
      title: 'Kembali ke Data Bawaan',
      message: 'Hapus data upload dari browser ini dan kembali menggunakan dataset bawaan?',
      confirmLabel: 'Gunakan Data Bawaan',
      destructive: true,
      onConfirm: () => {
        try {
          localStorage.removeItem(STORAGE_KEYS.DATA);
        } catch {
          // ignore
        }
        setRows(DEFAULT_DATA);
        setSourceName(DEFAULT_SOURCE);
        notify('Kembali ke data bawaan', 'success');
      },
    });
  };

  const handleAddBanners = async (files: FileList) => {
    const incoming = [...files];
    const next = [...banners];
    let added = 0;
    let failed = 0;
    for (const f of incoming) {
      if (next.length >= MAX_BANNER) break;
      try {
        next.push(await shrinkImage(f));
        added++;
      } catch {
        failed++;
      }
    }
    if (added > 0) {
      setBanners(next);
      const saved = writeJSON(STORAGE_KEYS.BANNER, next);
      if (!saved) {
        notify(
          'Banner tampil, tetapi penyimpanan browser penuh sehingga tidak tersimpan permanen',
          'warning'
        );
      } else {
        notify(
          `${added} banner ditambahkan${failed ? `, ${failed} gagal dibaca` : ''}${
            incoming.length - added - failed ? ` (maksimal ${MAX_BANNER})` : ''
          }`,
          'success'
        );
      }
    } else if (failed > 0) {
      notify('Gagal membaca file gambar', 'error');
    }
  };

  const handleDeleteBanner = (customIndex: number) => {
    setConfirmState({
      title: 'Hapus Banner Tambahan',
      message: 'Hapus banner tambahan yang sedang tampil? Banner utama akan tetap dipertahankan.',
      confirmLabel: 'Hapus Banner',
      destructive: true,
      onConfirm: () => {
        const next = banners.filter((_, idx) => idx !== customIndex);
        setBanners(next);
        writeJSON(STORAGE_KEYS.BANNER, next);
        notify('Banner tambahan dihapus', 'info');
      },
    });
  };

  const handleClearAllBanners = () => {
    setConfirmState({
      title: 'Hapus Semua Banner Tambahan',
      message: 'Hapus semua banner tambahan dari penyimpanan browser? Banner utama tetap ada.',
      confirmLabel: 'Hapus Semua',
      destructive: true,
      onConfirm: () => {
        setBanners([]);
        writeJSON(STORAGE_KEYS.BANNER, []);
        notify('Semua banner tambahan dihapus', 'info');
      },
    });
  };

  const handleSaveTemplate = (group: TemplateGroup, text: string) => {
    if (group === 'all') {
      setTemplate(text);
      try {
        if (text === DEFAULT_TEMPLATE) localStorage.removeItem(STORAGE_KEYS.TPL);
        else localStorage.setItem(STORAGE_KEYS.TPL, text);
        notify('Template umum disimpan', 'success');
      } catch {
        notify('Browser tidak bisa menyimpan; berlaku sampai halaman ditutup', 'warning');
      }
    } else {
      const next: TemplateRatings = {
        ...tplR,
        [group]: text.trim() ? text : '',
      };
      setTplR(next);
      try {
        if (!next.low && !next.mid) localStorage.removeItem(STORAGE_KEYS.TPL_R);
        else localStorage.setItem(STORAGE_KEYS.TPL_R, JSON.stringify(next));
        notify(
          next[group]
            ? `Template ${GROUP_LABELS[group]} disimpan`
            : `Template ${GROUP_LABELS[group]} dikosongkan, memakai template umum`,
          'success'
        );
      } catch {
        notify('Browser tidak bisa menyimpan; berlaku sampai halaman ditutup', 'warning');
      }
    }
  };

  const activeMeta = TAB_META.find((t) => t.key === activeTab) || TAB_META[0];
  const previewRow = previewIdx !== null ? rows[previewIdx] || null : null;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col lg:flex-row">
      {/* Hidden File Inputs */}
      <input
        ref={uploadInputRef}
        type="file"
        accept=".xls,.xlsx,.csv"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadTicketFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={restoreInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleRestoreFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={bannerInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleAddBanners(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation (260px Enterprise Workspace Rail) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[260px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-white shadow-sm">
              <img
                src="/assets/aistudio/Glossy_CSAT_Evaluation_Dashboard_Badge_4b490441.png"
                alt="Logo CSAT L1 DMS"
                referrerPolicy="no-referrer"
                className="h-full w-full scale-[1.03] object-cover"
              />
            </div>
            <div>
              <div className="text-sm font-extrabold leading-tight tracking-tight text-[var(--text)]">
                CSAT L1 DMS
              </div>
              <div className="text-[11px] font-medium text-[var(--muted)]">
                Evaluasi &amp; Tindak Lanjut
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup navigasi"
            className="rounded-lg p-1 text-[var(--muted)] hover:text-[var(--text)] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Modules */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          <nav aria-label="Menu utama" className="space-y-1">
            <div className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
              Workspace
            </div>
            {TAB_META.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.key);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.key === 'resp' && (
                    <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
                      {resp.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Data & System Operations */}
          <div className="space-y-1">
            <div className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
              Kelola Data
            </div>
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Upload Excel / CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportTickets}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={handleBackup}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <Save className="h-3.5 w-3.5 text-[var(--muted)]" />
              <span>Cadangkan JSON</span>
            </button>
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[var(--muted)]" />
              <span>Pulihkan Cadangan</span>
            </button>
            <button
              type="button"
              onClick={() => setStorageOpen(true)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            >
              <HardDrive className="h-3.5 w-3.5 text-[var(--muted)]" />
              <span>Penyimpanan Browser</span>
            </button>
            {isCustomData && (
              <button
                type="button"
                onClick={handleRevertDefaultData}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--warning)] hover:bg-[var(--warning-soft)]"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Kembalikan Data Bawaan</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleResetStatuses}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)]"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Reset Semua Status</span>
            </button>
          </div>
        </div>

        {/* Theme & Accent Switcher Footer */}
        <div className="border-t border-[var(--border)] p-3.5 space-y-3 bg-[var(--surface-subtle)]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Tampilan
            </span>
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
              {(
                [
                  { key: 'auto', icon: Monitor, title: 'Otomatis' },
                  { key: 'light', icon: Sun, title: 'Terang' },
                  { key: 'dark', icon: Moon, title: 'Gelap' },
                ] as Array<{
                  key: ThemeMode;
                  icon: React.ComponentType<{ className?: string }>;
                  title: string;
                }>
              ).map(({ key, icon: ModeIcon, title }) => (
                <button
                  key={key}
                  type="button"
                  title={title}
                  aria-label={`Mode ${title}`}
                  onClick={() => setTheme((prev) => ({ ...prev, mode: key }))}
                  className={`rounded-md p-1.5 transition-colors ${
                    theme.mode === key
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <ModeIcon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--muted)]">Aksen</span>
            <div className="flex items-center gap-1.5">
              {ACCENT_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  title={opt.label}
                  aria-label={opt.label}
                  onClick={() => setTheme((prev) => ({ ...prev, accent: opt.key as AccentKey }))}
                  style={{ backgroundColor: opt.color }}
                  className={`h-5 w-5 rounded-full transition-transform ${
                    theme.accent === opt.key
                      ? 'scale-110 ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--surface-subtle)]'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb/Title Left + Clock & 2 Primary Actions Right */}
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 px-4 py-3 backdrop-blur-sm sm:px-6">
          <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Buka menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                  <span>Dashboard Evaluasi CSAT L1 DMS</span>
                  <span>/</span>
                  <span className="font-semibold text-[var(--accent)]">{activeMeta.label}</span>
                </div>
                <h1 className="truncate text-lg font-extrabold tracking-tight text-[var(--text)]">
                  {activeMeta.label}
                </h1>
                <p className="truncate font-mono-num text-[11px] text-[var(--muted)]">
                  Sumber data: {sourceName} • {rows.length} baris
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div
                aria-label="Hari, tanggal, dan waktu"
                className="hidden items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 font-mono-num text-xs font-medium text-[var(--text)] md:inline-flex"
              >
                <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>{clockText}</span>
              </div>

              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Excel</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPreviewIdx(null);
                  setQueue(null);
                  setPresentOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0"
              >
                <Presentation className="h-3.5 w-3.5" />
                <span>Mode Presentasi</span>
              </button>
            </div>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 px-4 py-5 sm:px-6">
          <div className="mx-auto max-w-[1380px] space-y-5">
            <BannerShowcase
              banners={banners}
              onAddBannerClick={() => bannerInputRef.current?.click()}
              onDeleteBanner={handleDeleteBanner}
            />

            {activeTab === 'tickets' && (
              <TicketsTab
                rows={rows}
                statuses={statuses}
                sent={sent}
                notes={notes}
                via={via}
                phones={phones}
                names={names}
                resp={resp}
                respMap={respMap}
                truncateCase={truncateCase}
                maxCaseLen={maxCaseLen}
                fuDaysThreshold={fuDaysThreshold}
                pageSize={pageSize}
                onChangeTruncate={setTruncateCase}
                onChangeMaxCaseLen={setMaxCaseLen}
                onChangeFuDays={(v) => {
                  setFuDaysThreshold(v);
                  try {
                    localStorage.setItem(STORAGE_KEYS.FU_DAYS, String(v));
                  } catch {
                    // ignore
                  }
                }}
                onChangePageSize={(v) => {
                  setPageSize(v);
                  try {
                    localStorage.setItem(STORAGE_KEYS.PAGE_SIZE, String(v));
                  } catch {
                    // ignore
                  }
                }}
                onChangeStatus={handleStatusChange}
                onChangeNote={handleNoteChange}
                onSendWA={(i) =>
                  openWA(
                    i,
                    buildMessage(rows[i], template, tplR, names, truncateCase, maxCaseLen)
                  )
                }
                onOpenPreview={(i) => {
                  setQueue(null);
                  setPreviewIdx(i);
                }}
                onSendEmail={openEmail}
                onStartQueue={handleStartQueue}
                onOpenRespDetail={setDetailResp}
              />
            )}

            {activeTab === 'chart' && (
              <ChartsTab
                rows={rows}
                sourceName={sourceName}
                resp={resp}
                respMap={respMap}
                statuses={statuses}
                sent={sent}
                notes={notes}
                target={target}
                onChangeTarget={(t) => {
                  setTarget(t);
                  try {
                    localStorage.setItem(STORAGE_KEYS.TARGET, String(t));
                  } catch {
                    // ignore
                  }
                }}
                preset={chartPreset}
                fromStr={chartFrom}
                toStr={chartTo}
                period={chartPeriod}
                onChangePreset={setChartPreset}
                onChangeFrom={setChartFrom}
                onChangeTo={setChartTo}
                onNotify={notify}
              />
            )}

            {activeTab === 'resp' && (
              <ResponsesTab
                rows={rows}
                resp={resp}
                respCols={respCols}
                respMap={respMap}
                respUrl={respUrl}
                respStatusMsg={respStatusMsg}
                isLoadingSheet={isLoadingSheet}
                onChangeRespUrl={setRespUrl}
                onLoadSheet={loadFromSheet}
                onUploadRespFile={handleUploadRespFile}
                onExportResp={handleExportResp}
                onOpenDetail={setDetailResp}
              />
            )}

            {activeTab === 'tpl' && (
              <TemplateTab
                rows={rows}
                names={names}
                template={template}
                tplR={tplR}
                truncateCase={truncateCase}
                maxCaseLen={maxCaseLen}
                onSaveTemplate={handleSaveTemplate}
                onNotify={notify}
              />
            )}

            {activeTab === 'phone' && (
              <PhonesTab
                rows={rows}
                phones={phones}
                names={names}
                onSaveRow={handleSavePhoneAndName}
                onResetRow={handleResetPhoneRow}
                onResetAll={() =>
                  setConfirmState({
                    title: 'Kembalikan Semua Data Asli',
                    message:
                      'Kembalikan semua nama requestor dan nomor penerima WA ke data asli dari file?',
                    confirmLabel: 'Kembalikan Semua',
                    destructive: true,
                    onConfirm: () => {
                      setPhones({});
                      setNames({});
                      try {
                        localStorage.removeItem(STORAGE_KEYS.PHONE);
                        localStorage.removeItem(STORAGE_KEYS.NAME);
                      } catch {
                        // ignore
                      }
                      notify('Semua nama dan nomor dikembalikan ke data asli', 'success');
                    },
                  })
                }
              />
            )}

            {activeTab === 'guide' && <GuideTab />}
          </div>
        </main>

        <footer className="border-t border-[var(--border)] bg-[var(--surface)] px-6 py-4 text-center text-xs text-[var(--muted)] print:hidden">
          &copy; {new Date().getFullYear()} Dashboard Evaluasi CSAT L1 DMS. Hak cipta dilindungi.
          Data bersifat rahasia, gunakan hanya untuk keperluan internal.
        </footer>
      </div>

      {/* Modals & Overlays */}
      <PreviewQueueModal
        row={previewRow}
        queueInfo={queue ? { pos: queue.pos, total: queue.list.length } : null}
        initialText={
          previewRow
            ? buildMessage(previewRow, template, tplR, names, truncateCase, maxCaseLen)
            : ''
        }
        initialPhone={previewRow ? phoneOf(previewRow, phones) : ''}
        onClose={() => {
          setPreviewIdx(null);
          setQueue(null);
        }}
        onSavePhone={handleSetPhone}
        onResetTemplate={(r) => buildMessage(r, template, tplR, names, truncateCase, maxCaseLen)}
        onSendWA={(txt, ph) => {
          if (previewIdx === null || !previewRow) return;
          if (!handleSetPhone(previewRow, ph)) return;
          openWA(previewIdx, txt, ph);
          if (queue) {
            advanceQueue();
          } else {
            setPreviewIdx(null);
          }
        }}
        onSkip={advanceQueue}
        onNotify={notify}
      />

      <ResponseDetailModal
        item={detailResp}
        respCols={respCols}
        respMap={respMap}
        onClose={() => setDetailResp(null)}
      />

      <StorageModal
        open={storageOpen}
        bannerCount={banners.length}
        onClose={() => setStorageOpen(false)}
        onClearBanners={handleClearAllBanners}
      />

      <PresentationModal
        open={presentOpen}
        rows={rows}
        sourceName={sourceName}
        period={chartPeriod}
        target={target}
        statuses={statuses}
        sent={sent}
        onClose={() => setPresentOpen(false)}
      />

      <ConfirmDialog state={confirmState} onCancel={() => setConfirmState(null)} />
      <ToastBar toasts={toasts} />
    </div>
  );
}
