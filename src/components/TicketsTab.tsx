import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ChevronDown,
  Play,
  SkipForward,
  Send,
  Mail,
  Eye,
  Clock,
  AlertTriangle,
  PhoneOff,
  CheckCircle2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Star,
} from 'lucide-react';
import { STATUSES } from '../data/defaults';
import type {
  FormResponse,
  RespColMap,
  SortKey,
  TicketRow,
  TicketStatus,
} from '../types/csat';
import {
  ageDays,
  canEmail,
  emailsOf,
  findMatches,
  nameOf,
  needFu,
  phoneOf,
  ratingOf,
  statusOf,
  validPhone,
} from '../utils/csatHelpers';

interface TicketsTabProps {
  rows: TicketRow[];
  statuses: Record<string, TicketStatus>;
  sent: Record<string, string>;
  notes: Record<string, string>;
  via: Record<string, string>;
  phones: Record<string, string>;
  names: Record<string, string>;
  resp: FormResponse[];
  respMap: RespColMap;
  truncateCase: boolean;
  maxCaseLen: number;
  fuDaysThreshold: number;
  pageSize: number;
  onChangeTruncate: (v: boolean) => void;
  onChangeMaxCaseLen: (v: number) => void;
  onChangeFuDays: (v: number) => void;
  onChangePageSize: (v: number) => void;
  onChangeStatus: (row: TicketRow, status: TicketStatus) => void;
  onChangeNote: (row: TicketRow, note: string) => void;
  onSendWA: (idx: number) => void;
  onOpenPreview: (idx: number) => void;
  onSendEmail: (idx: number) => void;
  onStartQueue: (indices: number[]) => void;
  onOpenRespDetail: (item: FormResponse) => void;
}

export const TicketsTab: React.FC<TicketsTabProps> = ({
  rows,
  statuses,
  sent,
  notes,
  via,
  phones,
  names,
  resp,
  respMap,
  truncateCase,
  maxCaseLen,
  fuDaysThreshold,
  pageSize,
  onChangeTruncate,
  onChangeMaxCaseLen,
  onChangeFuDays,
  onChangePageSize,
  onChangeStatus,
  onChangeNote,
  onSendWA,
  onOpenPreview,
  onSendEmail,
  onStartQueue,
  onOpenRespDetail,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedRatings, setSelectedRatings] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [ratingPopOpen, setRatingPopOpen] = useState(false);
  const [statusPopOpen, setStatusPopOpen] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('');
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [page, setPage] = useState(1);

  const ratingRef = useRef<HTMLDivElement | null>(null);
  const statusRef = useRef<HTMLDivElement | null>(null);
  const tableWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim().toLowerCase());
      setPage(1);
    }, 150);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ratingPopOpen && ratingRef.current && !ratingRef.current.contains(e.target as Node)) {
        setRatingPopOpen(false);
      }
      if (statusPopOpen && statusRef.current && !statusRef.current.contains(e.target as Node)) {
        setStatusPopOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRatingPopOpen(false);
        setStatusPopOpen(false);
      }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [ratingPopOpen, statusPopOpen]);

  const phoneCounts = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r) => {
      const p = phoneOf(r, phones);
      if (p) m.set(p, (m.get(p) || 0) + 1);
    });
    return m;
  }, [rows, phones]);

  const filteredAndSorted = useMemo(() => {
    const list = rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => {
        if (debouncedSearch) {
          const hay = [
            r['Request For Name'],
            nameOf(r, names),
            r['Ticket No'],
            r['Client Code'],
            r['Client Name'],
            r['Resolver'],
            r['Client Employee Phone Number'],
            phoneOf(r, phones),
            notes[r['Ticket No']] || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(debouncedSearch)) return false;
        }
        const n = ratingOf(r);
        if (selectedRatings.length > 0 && !(n !== null && selectedRatings.includes(String(n)))) {
          return false;
        }
        if (selectedStatuses.length > 0) {
          const st = statusOf(r, statuses, sent);
          const ok = selectedStatuses.some((v) => {
            if (v === '__fu') return needFu(r, statuses, sent, fuDaysThreshold);
            if (v === '__ph') return !validPhone(phoneOf(r, phones));
            return st === v;
          });
          if (!ok) return false;
        }
        return true;
      });

    if (!sortKey) return list;

    const val = (r: TicketRow): string | number | null => {
      if (sortKey === 'ticket') {
        // Parse ticket date or return 0
        const m = String(r['Date'] || '').match(
          /(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/
        );
        if (!m) return 0;
        const months: Record<string, number> = {
          jan: 0,
          feb: 1,
          mar: 2,
          apr: 3,
          mei: 4,
          may: 4,
          jun: 5,
          jul: 6,
          agu: 7,
          aug: 7,
          sep: 8,
          okt: 9,
          oct: 9,
          nov: 10,
          des: 11,
          dec: 11,
        };
        const mo = months[m[2].toLowerCase()];
        return mo == null ? 0 : new Date(+m[3], mo, +m[1], +(m[4] || 0), +(m[5] || 0)).valueOf();
      }
      if (sortKey === 'dt') return String(r['Client Code'] || '');
      if (sortKey === 'req') return nameOf(r, names);
      if (sortKey === 'agent') return String(r['Resolver'] || '');
      if (sortKey === 'rating') return ratingOf(r);
      return STATUSES.indexOf(statusOf(r, statuses, sent));
    };

    return list.slice().sort((x, y) => {
      const a = val(x.r);
      const b = val(y.r);
      if (a === null && b !== null) return 1;
      if (b === null && a !== null) return -1;
      const c =
        typeof a === 'string' && typeof b === 'string'
          ? a.localeCompare(b, 'id', { numeric: true })
          : ((a as number) || 0) - ((b as number) || 0);
      return c * sortDir || x.i - y.i;
    });
  }, [
    rows,
    debouncedSearch,
    selectedRatings,
    selectedStatuses,
    sortKey,
    sortDir,
    names,
    phones,
    notes,
    statuses,
    sent,
    fuDaysThreshold,
  ]);

  const queueIndices = useMemo(
    () =>
      filteredAndSorted
        .filter(
          ({ r }) => statusOf(r, statuses, sent) === 'Belum' && validPhone(phoneOf(r, phones))
        )
        .map((x) => x.i),
    [filteredAndSorted, statuses, sent, phones]
  );

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredAndSorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const kpis = useMemo(() => {
    const ratings = rows.map(ratingOf).filter((n): n is number => n !== null);
    const avg = ratings.length
      ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2)
      : '–';
    const low = ratings.filter((n) => n <= 2).length;
    const nNew = rows.filter((r) => statusOf(r, statuses, sent) === 'Belum').length;
    const nSent = rows.length - nNew;
    const nDone = rows.filter((r) => statusOf(r, statuses, sent) === 'Selesai').length;
    const nFu = rows.filter((r) => needFu(r, statuses, sent, fuDaysThreshold)).length;
    const nBadPh = rows.filter((r) => !validPhone(phoneOf(r, phones))).length;
    return { total: rows.length, avg, low, nSent, nNew, nDone, nFu, nBadPh };
  }, [rows, statuses, sent, fuDaysThreshold, phones]);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) {
      if (sortDir === 1) setSortDir(-1);
      else {
        setSortKey('');
        setSortDir(1);
      }
    } else {
      setSortKey(k);
      setSortDir(1);
    }
    setPage(1);
  };

  const renderSortIcon = (k: SortKey) => {
    if (sortKey !== k) return <ArrowUpDown className="h-3 w-3 opacity-35" />;
    return sortDir === 1 ? (
      <ArrowUp className="h-3 w-3 text-[var(--accent)]" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[var(--accent)]" />
    );
  };

  const ratingLabel =
    selectedRatings.length === 0
      ? 'Semua rating'
      : selectedRatings.slice().sort().join(',') === '1,2'
        ? 'Rating ≤ 2'
        : `Rating ${selectedRatings.slice().sort().join(', ')}`;

  const statusNameMap: Record<string, string> = {
    __fu: 'Follow-up',
    __ph: 'Nomor bermasalah',
  };
  const statusLabel =
    selectedStatuses.length === 0
      ? 'Semua status'
      : selectedStatuses.length > 2
        ? `${selectedStatuses.length} status dipilih`
        : selectedStatuses.map((s) => statusNameMap[s] || s).join(', ');

  const pageNums = useMemo(() => {
    const nums: number[] = [];
    for (let p = 1; p <= totalPages; p++) {
      if (p === 1 || p === totalPages || Math.abs(p - safePage) <= 1) nums.push(p);
    }
    return nums;
  }, [totalPages, safePage]);

  const goPage = (p: number) => {
    setPage(p);
    tableWrapRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  return (
    <div className="space-y-4">
      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {[
          { label: 'Total tiket', val: kpis.total, accent: 'text-[var(--text)]' },
          { label: 'Rata-rata CSAT', val: kpis.avg, accent: 'text-[var(--accent)]' },
          {
            label: 'Rating ≤ 2',
            val: kpis.low,
            accent: kpis.low > 0 ? 'text-[var(--danger)]' : 'text-[var(--text)]',
          },
          { label: 'Sudah dikirim', val: kpis.nSent, accent: 'text-[var(--success)]' },
          {
            label: 'Belum dikirim',
            val: kpis.nNew,
            accent: kpis.nNew > 0 ? 'text-[var(--warning)]' : 'text-[var(--text)]',
          },
          { label: 'Selesai', val: kpis.nDone, accent: 'text-[var(--success)]' },
          {
            label: 'Perlu follow-up',
            val: kpis.nFu,
            accent: kpis.nFu > 0 ? 'text-[var(--danger)]' : 'text-[var(--muted)]',
          },
          {
            label: 'Nomor bermasalah',
            val: kpis.nBadPh,
            accent: kpis.nBadPh > 0 ? 'text-[var(--danger)]' : 'text-[var(--muted)]',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 transition-colors hover:border-[var(--accent)]/40"
          >
            <div className={`font-mono-num text-2xl font-bold leading-tight ${card.accent}`}>
              {card.val}
            </div>
            <div className="mt-1 text-[11px] font-medium text-[var(--muted)]">{card.label}</div>
          </div>
        ))}
      </div>

      {/* Filter & Controls Toolbar */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search */}
          <div className="relative min-w-[230px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nama, tiket, DT code, DT name, resolver…"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] py-2 pl-9 pr-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none"
            />
          </div>

          {/* Multi-select Rating */}
          <div ref={ratingRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setRatingPopOpen((o) => !o);
                setStatusPopOpen(false);
              }}
              aria-haspopup="true"
              aria-expanded={ratingPopOpen}
              className={`inline-flex min-w-[155px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                selectedRatings.length > 0
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
              }`}
            >
              <span>{ratingLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            </button>

            {ratingPopOpen && (
              <div
                role="group"
                aria-label="Pilih rating"
                className="absolute left-0 top-[calc(100%+6px)] z-30 w-52 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-lg"
              >
                <div className="mb-1.5 flex gap-1.5 border-b border-[var(--border)] pb-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRatings(['1', '2']);
                      setPage(1);
                    }}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    Rating ≤ 2
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRatings([]);
                      setPage(1);
                    }}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    Hapus pilihan
                  </button>
                </div>
                {['1', '2', '3', '4', '5'].map((val) => {
                  const checked = selectedRatings.includes(val);
                  return (
                    <label
                      key={val}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setSelectedRatings((prev) =>
                            checked ? prev.filter((x) => x !== val) : [...prev, val]
                          );
                          setPage(1);
                        }}
                        className="h-3.5 w-3.5 rounded border-[var(--border)]"
                      />
                      <span>Rating {val}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Multi-select Status */}
          <div ref={statusRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setStatusPopOpen((o) => !o);
                setRatingPopOpen(false);
              }}
              aria-haspopup="true"
              aria-expanded={statusPopOpen}
              className={`inline-flex min-w-[165px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                selectedStatuses.length > 0
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
              }`}
            >
              <span className="truncate max-w-[140px]">{statusLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
            </button>

            {statusPopOpen && (
              <div
                role="group"
                aria-label="Pilih status"
                className="absolute left-0 top-[calc(100%+6px)] z-30 w-56 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-lg"
              >
                <div className="mb-1.5 border-b border-[var(--border)] pb-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStatuses([]);
                      setPage(1);
                    }}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    Hapus pilihan
                  </button>
                </div>
                {[
                  { val: 'Belum', label: 'Belum' },
                  { val: 'Dikirim', label: 'Dikirim' },
                  { val: 'Dibalas', label: 'Dibalas' },
                  { val: 'Selesai', label: 'Selesai' },
                  { val: '__fu', label: 'Perlu follow-up' },
                  { val: '__ph', label: 'Nomor bermasalah' },
                ].map((item) => {
                  const checked = selectedStatuses.includes(item.val);
                  return (
                    <label
                      key={item.val}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setSelectedStatuses((prev) =>
                            checked
                              ? prev.filter((x) => x !== item.val)
                              : [...prev, item.val]
                          );
                          setPage(1);
                        }}
                        className="h-3.5 w-3.5 rounded border-[var(--border)]"
                      />
                      <span>{item.label}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Secondary options & sequential queue CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--muted)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={truncateCase}
                onChange={(e) => onChangeTruncate(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[var(--border)]"
              />
              <span>Ringkas Description maks</span>
              <input
                type="number"
                min={50}
                max={2000}
                step={50}
                value={maxCaseLen}
                onChange={(e) => onChangeMaxCaseLen(Number(e.target.value) || 350)}
                className="w-16 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-center font-mono-num text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
              <span>karakter</span>
            </label>

            <label className="inline-flex items-center gap-2">
              <span>Follow-up setelah</span>
              <input
                type="number"
                min={1}
                max={30}
                value={fuDaysThreshold}
                onChange={(e) => onChangeFuDays(Math.max(1, Number(e.target.value) || 2))}
                className="w-14 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-center font-mono-num text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
              <span>hari belum dibalas</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[11px] text-[var(--muted)]">
              Mengikuti pencarian, filter &amp; urutan tabel.
            </span>
            <button
              type="button"
              disabled={queueIndices.length === 0}
              onClick={() => onStartQueue(queueIndices)}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Kirim berurutan ({queueIndices.length} belum)
            </button>
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div
        ref={tableWrapRef}
        className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1020px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                <th className="px-3 py-3 w-10">No</th>
                <th
                  onClick={() => toggleSort('ticket')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSort('ticket');
                    }
                  }}
                  tabIndex={0}
                  aria-sort={
                    sortKey === 'ticket'
                      ? sortDir === 1
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="cursor-pointer select-none px-3 py-3 hover:text-[var(--accent)] whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    Ticket {renderSortIcon('ticket')}
                  </span>
                </th>
                <th
                  onClick={() => toggleSort('dt')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSort('dt');
                    }
                  }}
                  tabIndex={0}
                  aria-sort={
                    sortKey === 'dt'
                      ? sortDir === 1
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="cursor-pointer select-none px-3 py-3 hover:text-[var(--accent)] whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    DT Code – Name {renderSortIcon('dt')}
                  </span>
                </th>
                <th
                  onClick={() => toggleSort('req')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSort('req');
                    }
                  }}
                  tabIndex={0}
                  aria-sort={
                    sortKey === 'req'
                      ? sortDir === 1
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="cursor-pointer select-none px-3 py-3 hover:text-[var(--accent)] whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    Requestor {renderSortIcon('req')}
                  </span>
                </th>
                <th
                  onClick={() => toggleSort('agent')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSort('agent');
                    }
                  }}
                  tabIndex={0}
                  aria-sort={
                    sortKey === 'agent'
                      ? sortDir === 1
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="cursor-pointer select-none px-3 py-3 hover:text-[var(--accent)] whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    Agent L1 {renderSortIcon('agent')}
                  </span>
                </th>
                <th
                  onClick={() => toggleSort('rating')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSort('rating');
                    }
                  }}
                  tabIndex={0}
                  aria-sort={
                    sortKey === 'rating'
                      ? sortDir === 1
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="cursor-pointer select-none px-3 py-3 hover:text-[var(--accent)] whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    CSAT {renderSortIcon('rating')}
                  </span>
                </th>
                <th className="px-3 py-3">CSAT Answer</th>
                <th className="px-3 py-3">Respons Form</th>
                <th
                  onClick={() => toggleSort('status')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSort('status');
                    }
                  }}
                  tabIndex={0}
                  aria-sort={
                    sortKey === 'status'
                      ? sortDir === 1
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="cursor-pointer select-none px-3 py-3 hover:text-[var(--accent)] whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    Status &amp; Catatan {renderSortIcon('status')}
                  </span>
                </th>
                <th className="px-3 py-3">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map(({ r, i }) => {
                const k = r['Ticket No'];
                const st = statusOf(r, statuses, sent);
                const n = ratingOf(r);
                const ph = phoneOf(r, phones);
                const phoneValid = validPhone(ph);
                const dupCount = ph ? phoneCounts.get(ph) || 0 : 0;
                const matches = findMatches(r, resp, respMap);
                const isNeedFu = needFu(r, statuses, sent, fuDaysThreshold);
                const age = ageDays(r, statuses, sent);
                const emailReady = canEmail(r, phones);

                return (
                  <tr
                    key={k}
                    className="border-b border-[var(--border)] transition-colors hover:bg-[var(--surface-subtle)] last:border-b-0"
                  >
                    <td className="px-3 py-3 align-top font-mono-num text-[var(--muted)]">
                      {r['No']}
                    </td>

                    <td className="px-3 py-3 align-top whitespace-nowrap">
                      <div className="font-mono-num font-bold text-[var(--text)]">{k}</div>
                      <div className="mt-0.5 font-mono-num text-[11px] text-[var(--muted)]">
                        {r['Date']}
                      </div>
                    </td>

                    <td className="max-w-[200px] px-3 py-3 align-top">
                      <div className="font-mono-num font-semibold text-[var(--text)]">
                        {r['Client Code']}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-[var(--muted)]">
                        {r['Client Name']}
                      </div>
                    </td>

                    <td className="min-w-[155px] px-3 py-3 align-top">
                      <div className="font-semibold text-[var(--text)]">
                        {nameOf(r, names)}
                      </div>
                      <div className="mt-0.5 font-mono-num text-[11px] text-[var(--muted)]">
                        {ph ? `+${ph}` : 'No HP kosong'}
                        {phones[k] ? ' (diubah)' : ''}
                      </div>
                      {ph && !phoneValid && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded bg-[var(--danger-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--danger)]">
                          <PhoneOff className="h-3 w-3" />
                          Nomor tidak valid
                        </div>
                      )}
                      {ph && phoneValid && dupCount > 1 && (
                        <div className="mt-1 text-[11px] font-medium text-[var(--warning)]">
                          Dipakai {dupCount} tiket
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-3 align-top font-medium text-[var(--text)]">
                      {r['Resolver'] || '–'}
                    </td>

                    <td className="px-3 py-3 align-top">
                      {n === null ? (
                        <span className="font-mono-num text-[var(--muted)]">–</span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono-num text-xs font-bold ${
                            n <= 2
                              ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                              : n === 3
                                ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                                : 'bg-[var(--success-soft)] text-[var(--success)]'
                          }`}
                        >
                          <span>{n}</span>
                          <Star className="h-3 w-3 fill-current" />
                        </span>
                      )}
                    </td>

                    <td className="min-w-[190px] max-w-[260px] px-3 py-3 align-top whitespace-pre-wrap break-words leading-relaxed text-[var(--text)]">
                      {r['CSAT Answer'] || '–'}
                    </td>

                    <td className="px-3 py-3 align-top whitespace-nowrap">
                      {matches.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => onOpenRespDetail(matches[0])}
                          title="Lihat jawaban form"
                          className="inline-flex flex-col items-start rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-left transition-colors hover:border-[var(--accent)]"
                        >
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--success)]">
                            <CheckCircle2 className="h-3 w-3" />
                            Sudah isi{matches.length > 1 ? ` (${matches.length}x)` : ''}
                          </span>
                          {matches[0].d && (
                            <span className="font-mono-num text-[10px] text-[var(--muted)]">
                              {String(matches[0].d.getDate()).padStart(2, '0')}/
                              {String(matches[0].d.getMonth() + 1).padStart(2, '0')}
                            </span>
                          )}
                        </button>
                      ) : (
                        <span className="text-[11px] text-[var(--muted)]">
                          {resp.length ? 'Belum ada' : '–'}
                        </span>
                      )}
                    </td>

                    <td className="w-[155px] px-3 py-3 align-top">
                      <select
                        value={st}
                        onChange={(e) => onChangeStatus(r, e.target.value as TicketStatus)}
                        aria-label={`Status ${k}`}
                        className={`w-full rounded-md border border-[var(--border)] px-2 py-1 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-[var(--accent)] ${
                          st === 'Belum'
                            ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                            : 'bg-[var(--success-soft)] text-[var(--success)]'
                        }`}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>

                      {sent[k] && (
                        <div className="mt-1 font-mono-num text-[10px] text-[var(--muted)]">
                          Kirim {sent[k]}
                          {via[k] ? ' · via Email' : ''}
                        </div>
                      )}

                      {isNeedFu && age !== null && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--danger)]">
                          <Clock className="h-3 w-3" />
                          {age} hari belum dibalas
                        </div>
                      )}

                      <textarea
                        rows={2}
                        value={notes[k] || ''}
                        onChange={(e) => onChangeNote(r, e.target.value)}
                        placeholder="Catatan…"
                        aria-label={`Catatan ${k}`}
                        className="mt-1.5 w-full resize-y rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-[11px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none"
                      />
                    </td>

                    <td className="px-3 py-3 align-top">
                      <div className="flex flex-col gap-1.5">
                        <button
                          type="button"
                          disabled={!phoneValid}
                          onClick={() => onSendWA(i)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                        >
                          <Send className="h-3 w-3" />
                          Kirim WA
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPreview(i)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] whitespace-nowrap"
                        >
                          <Eye className="h-3 w-3" />
                          Lihat/Edit
                        </button>
                        <button
                          type="button"
                          disabled={!emailReady}
                          onClick={() => onSendEmail(i)}
                          title={
                            emailReady
                              ? `Kirim follow-up lewat email ke ${emailsOf(r).join(', ')}`
                              : 'Aktif jika nomor WA bermasalah dan email tersedia'
                          }
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                        >
                          <Mail className="h-3 w-3" />
                          Follow-up Email
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredAndSorted.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
            <AlertTriangle className="h-6 w-6 text-[var(--muted)]" />
            <p className="text-sm font-medium text-[var(--muted)]">
              Tidak ada data tiket yang cocok dengan filter aktif.
            </p>
          </div>
        )}
      </div>

      {/* Pagination */}
      {filteredAndSorted.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs">
          <div className="font-mono-num text-[var(--muted)]">
            Menampilkan {(safePage - 1) * pageSize + 1}–
            {Math.min(filteredAndSorted.length, safePage * pageSize)} dari{' '}
            {filteredAndSorted.length} tiket
          </div>

          <label className="flex items-center gap-2 text-[var(--muted)]">
            <span>Tampilkan</span>
            <select
              value={pageSize}
              onChange={(e) => {
                onChangePageSize(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Jumlah data per halaman"
              className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 font-mono-num text-xs font-semibold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
            >
              {[10, 20, 30, 40, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span>per halaman</span>
          </label>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => goPage(safePage - 1)}
              aria-label="Sebelumnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {pageNums.map((p, idx) => {
              const prev = pageNums[idx - 1];
              return (
                <React.Fragment key={p}>
                  {prev && p - prev > 1 && (
                    <span className="px-1 text-[var(--muted)]">…</span>
                  )}
                  <button
                    type="button"
                    onClick={() => goPage(p)}
                    aria-label={`Halaman ${p}`}
                    aria-current={p === safePage ? 'page' : undefined}
                    className={`h-8 min-w-[32px] rounded-lg border px-2 font-mono-num text-xs font-semibold transition-colors ${
                      p === safePage
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                    }`}
                  >
                    {p}
                  </button>
                </React.Fragment>
              );
            })}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => goPage(safePage + 1)}
              aria-label="Berikutnya"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
