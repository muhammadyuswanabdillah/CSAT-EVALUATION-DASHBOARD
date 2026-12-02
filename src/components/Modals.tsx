import React, { useEffect, useState } from 'react';
import {
  X,
  Send,
  Copy,
  RotateCcw,
  SkipForward,
  Save,
  Trash2,
  HardDrive,
  AlertTriangle,
} from 'lucide-react';
import { STORE_LABELS } from '../data/defaults';
import type {
  ConfirmState,
  DateRange,
  FormResponse,
  RespColMap,
  TicketRow,
  TicketStatus,
  ToastMessage,
} from '../types/csat';
import {
  fmtDate,
  formatKB,
  getStorageStats,
  gVal,
  inRange,
  nameOf,
  normPhone,
  phoneOf,
  ratingOf,
  statusOf,
  validPhone,
} from '../utils/csatHelpers';
import { CsatGauge } from './CsatGauge';
import { RatingDistribution } from './RatingDistribution';

/* ===== 1. Message Preview / Sequential Queue Modal ===== */
interface PreviewQueueModalProps {
  row: TicketRow | null;
  queueInfo: { pos: number; total: number } | null;
  mode?: 'initial' | 'followup';
  initialText: string;
  initialPhone: string;
  onClose: () => void;
  onSavePhone: (row: TicketRow, phone: string) => boolean;
  onResetTemplate: (row: TicketRow) => string;
  onSendWA: (text: string, phone: string) => void;
  onSkip: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const PreviewQueueModal: React.FC<PreviewQueueModalProps> = ({
  row,
  queueInfo,
  mode = 'initial',
  initialText,
  initialPhone,
  onClose,
  onSavePhone,
  onResetTemplate,
  onSendWA,
  onSkip,
  onNotify,
}) => {
  const [phone, setPhone] = useState(initialPhone);
  const [text, setText] = useState(initialText);

  useEffect(() => {
    setPhone(initialPhone);
    setText(initialText);
  }, [row, initialPhone, initialText]);

  if (!row) return null;

  const isPhoneValid = validPhone(normPhone(phone));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Teks disalin', 'success');
    } catch {
      onNotify('Gagal menyalin teks', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-[var(--accent)]">
              {queueInfo
                ? `${mode === 'followup' ? 'Antrian Follow-up' : 'Antrian'} ${queueInfo.pos + 1} dari ${queueInfo.total} • Ka ${nameOf(row, {})}`
                : `${mode === 'followup' ? 'Follow-up WA untuk' : 'Pesan untuk'} Ka ${nameOf(row, {})}`}
            </h2>
            <p className="mt-0.5 font-mono-num text-xs text-[var(--muted)]">
              {row['Ticket No']} · {row['Client Name']}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--muted)] hover:border-[var(--text)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <label
              htmlFor="modalPhoneInput"
              className="text-xs font-semibold text-[var(--muted)]"
            >
              Nomor penerima
            </label>
            <input
              id="modalPhoneInput"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="08xxxxxxxxxx"
              className="w-52 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 font-mono-num text-sm text-[var(--text)] focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (onSavePhone(row, phone)) {
                  setPhone(normPhone(phone));
                  onNotify('Nomor penerima disimpan', 'success');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Save className="h-3.5 w-3.5" />
              Simpan nomor
            </button>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            rows={15}
            className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 font-mono-num text-xs leading-relaxed text-[var(--text)] focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none"
          />

          <p className="text-xs text-[var(--muted)]">
            Perubahan teks hanya berlaku untuk pengiriman pesan ini. Untuk mengubah semua pesan,
            buka menu <strong>Template WA &amp; Email</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-3.5">
          <button
            type="button"
            onClick={() => setText(onResetTemplate(row))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Kembalikan ke template
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
          >
            <Copy className="h-3.5 w-3.5" />
            Salin teks
          </button>
          {queueInfo && (
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--text)]"
            >
              <SkipForward className="h-3.5 w-3.5" />
              Lewati
            </button>
          )}
          <button
            type="button"
            disabled={!isPhoneValid}
            onClick={() => onSendWA(text, phone)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              mode === 'followup'
                ? 'bg-[var(--warning)] text-white hover:opacity-90'
                : 'bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]'
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            {mode === 'followup' ? 'Kirim Follow-up WA' : 'Kirim WA'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ===== 2. Form Response Detail Modal ===== */
interface ResponseDetailModalProps {
  item: FormResponse | null;
  respCols: string[];
  respMap: RespColMap;
  onClose: () => void;
}

export const ResponseDetailModal: React.FC<ResponseDetailModalProps> = ({
  item,
  respCols,
  respMap,
  onClose,
}) => {
  if (!item) return null;
  const title =
    [gVal(item, respMap, 'kode'), gVal(item, respMap, 'nama')].filter(Boolean).join(' – ') ||
    'Detail respons';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <h2 className="text-base font-bold text-[var(--accent)]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail"
            className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--muted)] hover:border-[var(--text)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {respCols.map((h, idx) => {
            const v = String(item.v[idx] || '').trim();
            if (!v || !h) return null;
            return (
              <div
                key={idx}
                className="border-b border-[var(--border)] pb-3 last:border-b-0 last:pb-0"
              >
                <div className="text-xs font-semibold text-[var(--muted)]">{h}</div>
                <div className="mt-1 whitespace-pre-wrap break-words text-sm text-[var(--text)]">
                  {v}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ===== 3. Storage Inspector Modal ===== */
interface StorageModalProps {
  open: boolean;
  bannerCount: number;
  onClose: () => void;
  onClearBanners: () => void;
}

export const StorageModal: React.FC<StorageModalProps> = ({
  open,
  bannerCount,
  onClose,
  onClearBanners,
}) => {
  if (!open) return null;
  const { items, total, pct, limit } = getStorageStats();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-base font-bold text-[var(--text)]">Penyimpanan browser</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal penyimpanan"
            className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--muted)] hover:border-[var(--text)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="text-[var(--text)] font-mono-num">
                Terpakai ± {pct}% ({formatKB(total)} dari perkiraan {formatKB(limit)})
              </span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
              <div
                className={`h-full transition-all ${
                  pct >= 80 ? 'bg-[var(--danger)]' : 'bg-[var(--accent)]'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
              Batas sebenarnya berbeda tiap browser dan dipakai bersama data lokal situs ini.{' '}
              {pct >= 80 && (
                <strong className="text-[var(--danger)]">
                  Hampir penuh: cadangkan data, lalu hapus banner tambahan atau data yang tidak
                  dipakai.
                </strong>
              )}
            </p>
          </div>

          <div className="overflow-hidden rounded-xl border border-[var(--border)]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[11px] uppercase tracking-wider text-[var(--muted)]">
                  <th className="px-3.5 py-2.5">Isi Penyimpanan</th>
                  <th className="px-3.5 py-2.5 text-right">Ukuran</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="px-3.5 py-6 text-center text-[var(--muted)]">
                      Kosong atau tidak bisa dibaca.
                    </td>
                  </tr>
                ) : (
                  items.map(([k, n]) => (
                    <tr
                      key={k}
                      className="border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--surface-subtle)]"
                    >
                      <td className="px-3.5 py-2 font-medium text-[var(--text)]">
                        {STORE_LABELS[k] || `Lainnya: ${k}`}
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono-num text-[var(--muted)]">
                        {formatKB(n)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {bannerCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClearBanners}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus {bannerCount} banner tambahan
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ===== 4. Presentation Mode Overlay ===== */
interface PresentationModalProps {
  open: boolean;
  rows: TicketRow[];
  sourceName: string;
  period: DateRange | null;
  target: number;
  statuses: Record<string, TicketStatus>;
  sent: Record<string, string>;
  onClose: () => void;
}

export const PresentationModal: React.FC<PresentationModalProps> = ({
  open,
  rows,
  sourceName,
  period,
  target,
  statuses,
  sent,
  onClose,
}) => {
  if (!open) return null;

  const R = period ? rows.filter((r) => inRange(r, period.a, period.b)) : rows;
  const list = R.map(ratingOf).filter((v): v is number => v !== null);
  const n = R.length;
  const contacted = R.filter((r) => statusOf(r, statuses, sent) !== 'Belum').length;
  const doneCount = R.filter((r) => statusOf(r, statuses, sent) === 'Selesai').length;
  const lowCount = list.filter((v) => v <= 2).length;
  const onlyLow = list.length > 0 && list.every((v) => v <= 2);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mode presentasi"
      className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg)] px-4 py-6 text-[var(--text)] sm:px-10 sm:py-8"
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-[var(--accent)] sm:text-3xl">
              Evaluasi CSAT L1 DMS
            </h2>
            <p className="mt-1 font-mono-num text-xs text-[var(--muted)] sm:text-sm">
              Sumber: {sourceName} • {n} tiket, {list.length} dengan rating
              {period ? ` • periode ${fmtDate(period.a)} – ${fmtDate(period.b)}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--text)]"
          >
            <X className="h-4 w-4" />
            Tutup (Esc)
          </button>
        </div>

        {onlyLow && (
          <div className="flex items-center gap-2 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-soft)] px-4 py-3 text-sm font-medium text-[var(--warning)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Catatan: data ini hanya berisi rating 1–2, sehingga rata-ratanya bukan skor CSAT
              keseluruhan.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <h3 className="mb-2 text-sm font-bold text-[var(--text)]">Rata-rata CSAT</h3>
            <CsatGauge ratings={list} target={target} />
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
            <h3 className="mb-2 text-sm font-bold text-[var(--text)]">Sebaran rating</h3>
            <RatingDistribution ratings={list} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: 'Total tiket', val: n },
            { label: 'Rating ≤ 2', val: lowCount },
            { label: 'Sudah dihubungi', val: `${contacted} / ${n}` },
            { label: 'Selesai', val: `${doneCount} / ${n}` },
          ].map((c) => (
            <div
              key={c.label}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center"
            >
              <div className="font-mono-num text-3xl font-extrabold text-[var(--accent)] sm:text-4xl">
                {c.val}
              </div>
              <div className="mt-1.5 text-sm font-medium text-[var(--muted)]">{c.label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ===== 5. In-App Confirm / Notice Dialog (Replaces native confirm/alert) ===== */
interface ConfirmDialogProps {
  state: ConfirmState | null;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ state, onCancel }) => {
  if (!state) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
      >
        <div className="border-b border-[var(--border)] px-5 py-4">
          <h3 className="text-base font-bold text-[var(--text)]">{state.title}</h3>
        </div>
        <div className="px-5 py-4 text-sm leading-relaxed text-[var(--muted)] whitespace-pre-line">
          {state.message}
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-3">
          {state.cancelLabel !== '' && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--text)]"
            >
              {state.cancelLabel || 'Batal'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const fn = state.onConfirm;
              onCancel();
              fn();
            }}
            className={`rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors ${
              state.destructive
                ? 'bg-[var(--danger)] hover:opacity-90'
                : 'bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]'
            }`}
          >
            {state.confirmLabel || 'Lanjutkan'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ===== 6. Toast Stack ===== */
export const ToastBar: React.FC<{ toasts: ToastMessage[] }> = ({ toasts }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-[70] flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="rounded-lg border border-slate-700/60 bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg"
        >
          {t.text}
        </div>
      ))}
    </div>
  );
};
