import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Save, RotateCcw, Copy, AlertCircle, CheckCircle2, Eye } from 'lucide-react';
import { DEFAULT_TEMPLATE, GROUP_LABELS, TEMPLATE_VARS } from '../data/defaults';
import type { TemplateGroup, TemplateRatings, TicketRow } from '../types/csat';
import { fillTemplate, groupLabel, msgValues, nameOf } from '../utils/csatHelpers';

interface TemplateTabProps {
  rows: TicketRow[];
  names: Record<string, string>;
  template: string;
  tplR: TemplateRatings;
  truncateCase: boolean;
  maxCaseLen: number;
  onSaveTemplate: (group: TemplateGroup, text: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const TemplateTab: React.FC<TemplateTabProps> = ({
  rows,
  names,
  template,
  tplR,
  truncateCase,
  maxCaseLen,
  onSaveTemplate,
  onNotify,
}) => {
  const [group, setGroup] = useState<TemplateGroup>('all');
  const savedFor = (g: TemplateGroup) => (g === 'all' ? template : tplR[g] || '');
  const [draft, setDraft] = useState<string>(() => savedFor('all'));
  const [sampleIdx, setSampleIdx] = useState<number>(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setDraft(savedFor(group));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, template, tplR.low, tplR.mid]);

  useEffect(() => {
    if (sampleIdx >= rows.length && rows.length > 0) {
      setSampleIdx(0);
    }
  }, [rows.length, sampleIdx]);

  const sampleRow = rows[sampleIdx];

  const unknownVars = useMemo(() => {
    if (!rows[0]) return [];
    const known = msgValues(rows[0], names, truncateCase, maxCaseLen);
    const matches = draft.match(/\{\w+\}/g) || [];
    return [...new Set(matches.filter((m) => !Object.prototype.hasOwnProperty.call(known, m.slice(1, -1))))];
  }, [draft, rows, names, truncateCase, maxCaseLen]);

  const previewText = useMemo(() => {
    if (!sampleRow) return 'Tidak ada data tiket.';
    return fillTemplate(draft, sampleRow, names, truncateCase, maxCaseLen);
  }, [draft, sampleRow, names, truncateCase, maxCaseLen]);

  const isSaved = draft === savedFor(group);

  const insertVar = (k: string) => {
    const el = textareaRef.current;
    const token = `{${k}}`;
    if (!el) {
      setDraft((prev) => prev + token);
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + token + draft.slice(end);
    setDraft(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleDefault = () => {
    if (group === 'all') {
      setDraft(DEFAULT_TEMPLATE);
      onNotify('Template bawaan dimuat, klik Simpan untuk menerapkan');
    } else {
      setDraft('');
      onNotify('Dikosongkan, klik Simpan untuk kembali memakai template umum');
    }
  };

  const handleCopyFromAll = () => {
    setDraft(template);
    onNotify('Disalin dari template umum, klik Simpan');
  };

  const handleSave = () => {
    if (group === 'all' && !draft.trim()) {
      onNotify('Template umum tidak boleh kosong', 'warning');
      return;
    }
    onSaveTemplate(group, draft);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Editor */}
      <div className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--text)]">Editor Template Pesan</h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Klik variabel untuk menyisipkannya di posisi kursor. Isinya otomatis mengikuti data tiket.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="tGroup" className="text-xs font-medium text-[var(--muted)]">
              Kelompok:
            </label>
            <select
              id="tGroup"
              value={group}
              onChange={(e) => setGroup(e.target.value as TemplateGroup)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="all">Umum (semua rating)</option>
              <option value="low">Rating 1–2</option>
              <option value="mid">Rating 3</option>
            </select>
          </div>
        </div>

        <p className="mt-2.5 text-xs text-[var(--muted)]">
          {group === 'all'
            ? 'Dipakai untuk semua rating, kecuali rating yang memiliki template khusus.'
            : `Khusus ${GROUP_LABELS[group]}. Kosongkan lalu Simpan untuk kembali memakai template umum.`}
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Variabel template">
          {TEMPLATE_VARS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => insertVar(k)}
              className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 font-mono-num text-[11px] font-medium text-[var(--text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
            >
              {`{${k}}`}
            </button>
          ))}
        </div>

        <textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          spellCheck={false}
          aria-label="Template pesan WA"
          placeholder={
            group === 'all'
              ? 'Masukkan isi template WA...'
              : 'Kosongkan untuk memakai template umum, atau tulis pesan khusus...'
          }
          className="mt-3 min-h-[380px] w-full flex-1 resize-y rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3 font-mono-num text-xs leading-relaxed text-[var(--text)] focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none"
        />

        <div
          role="status"
          className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
        >
          <span
            className={`inline-flex items-center gap-1.5 font-medium ${
              isSaved ? 'text-[var(--success)]' : 'text-[var(--warning)]'
            }`}
          >
            {isSaved ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5" />
            )}
            {isSaved ? 'Tersimpan.' : 'Ada perubahan yang belum disimpan.'}
          </span>
          {unknownVars.length > 0 && (
            <span className="font-mono-num font-medium text-[var(--danger)]">
              Variabel tidak dikenal: {unknownVars.join(' ')}
            </span>
          )}
          {sampleRow && (
            <span className="text-[var(--muted)]">
              • Tiket contoh memakai template: <strong>{groupLabel(sampleRow, tplR)}</strong>
            </span>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Save className="h-3.5 w-3.5" />
            Simpan template
          </button>
          <button
            type="button"
            onClick={() => setDraft(savedFor(group))}
            disabled={isSaved}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--text)] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            Batalkan perubahan
          </button>
          <button
            type="button"
            onClick={handleDefault}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Kembalikan bawaan
          </button>
          {group !== 'all' && (
            <button
              type="button"
              onClick={handleCopyFromAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Copy className="h-3.5 w-3.5" />
              Salin dari template umum
            </button>
          )}
        </div>
      </div>

      {/* Live Preview */}
      <div className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-bold text-[var(--text)]">Pratinjau Pesan</h2>
          </div>
          <select
            value={sampleIdx}
            onChange={(e) => setSampleIdx(Number(e.target.value))}
            aria-label="Tiket contoh"
            className="max-w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
          >
            {rows.map((r, i) => (
              <option key={r['Ticket No']} value={i}>
                {r['Ticket No']} – {nameOf(r, names)}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex-1 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
          <pre className="whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed text-[var(--text)]">
            {previewText}
          </pre>
        </div>
      </div>
    </div>
  );
};
