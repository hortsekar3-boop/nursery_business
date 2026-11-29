import { useMemo, useState } from 'react';
import { NurseryDocument } from '../types';
import { calculateDocumentTotals, formatINR } from '../utils/formatters';

interface MonthlyRevenueChartProps {
  documents: NurseryDocument[];
}

interface MonthBucket {
  key: string; // YYYY-MM
  shortLabel: string; // Nov
  fullLabel: string; // Nov 2026
  paid: number;
  unpaid: number;
  quoted: number;
  invoiceCount: number;
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatCompactINR(value: number): string {
  if (value <= 0) return '₹0';
  if (value >= 10000000) return `₹${(value / 10000000).toFixed(1).replace(/\.0$/, '')}Cr`;
  if (value >= 100000) return `₹${(value / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(value >= 10000 ? 0 : 1).replace(/\.0$/, '')}k`;
  return `₹${Math.round(value)}`;
}

function getNiceScaleMax(rawMax: number): number {
  if (rawMax <= 0) return 10000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  let nice: number;
  if (normalized <= 1.2) nice = 1.2;
  else if (normalized <= 2) nice = 2;
  else if (normalized <= 2.5) nice = 2.5;
  else if (normalized <= 4) nice = 4;
  else if (normalized <= 5) nice = 5;
  else if (normalized <= 8) nice = 8;
  else nice = 10;
  return Math.ceil(nice * magnitude);
}

export function MonthlyRevenueChart({ documents }: MonthlyRevenueChartProps) {
  const [rangeMonths, setRangeMonths] = useState<6 | 12>(6);
  const [mode, setMode] = useState<'billed' | 'paid'>('billed');

  const buckets = useMemo<MonthBucket[]>(() => {
    // Anchor end month to the latest document date or today
    const now = new Date();
    let anchorYear = now.getFullYear();
    let anchorMonth = now.getMonth(); // 0-indexed

    for (const doc of documents) {
      const parts = doc.date.split('-').map(Number);
      if (parts.length === 3 && parts[0] > 2000 && parts[1] >= 1 && parts[1] <= 12) {
        const y = parts[0];
        const m = parts[1] - 1;
        if (y > anchorYear || (y === anchorYear && m > anchorMonth)) {
          anchorYear = y;
          anchorMonth = m;
        }
      }
    }

    const list: MonthBucket[] = [];
    const byKey = new Map<string, MonthBucket>();

    for (let offset = rangeMonths - 1; offset >= 0; offset--) {
      const d = new Date(anchorYear, anchorMonth - offset, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const bucket: MonthBucket = {
        key,
        shortLabel: MONTH_NAMES[m],
        fullLabel: `${MONTH_NAMES[m]} ${y}`,
        paid: 0,
        unpaid: 0,
        quoted: 0,
        invoiceCount: 0,
      };
      list.push(bucket);
      byKey.set(key, bucket);
    }

    for (const doc of documents) {
      const key = doc.date.slice(0, 7);
      const target = byKey.get(key);
      if (!target) continue;

      const total = calculateDocumentTotals(
        doc.items,
        doc.overallDiscountPercent,
        doc.transportCharges
      ).grandTotal;

      if (doc.type === 'INVOICE') {
        target.invoiceCount += 1;
        if (doc.status === 'Paid') {
          target.paid += total;
        } else {
          target.unpaid += total;
        }
      } else if (doc.status !== 'Converted') {
        target.quoted += total;
      }
    }

    return list;
  }, [documents, rangeMonths]);

  // Default selected month is the latest month with revenue, or the final month
  const defaultSelectedKey = useMemo(() => {
    for (let i = buckets.length - 1; i >= 0; i--) {
      if (buckets[i].paid + buckets[i].unpaid > 0) return buckets[i].key;
    }
    return buckets[buckets.length - 1]?.key ?? '';
  }, [buckets]);

  const [selectedKey, setSelectedKey] = useState<string>('');
  const activeKey = buckets.some((b) => b.key === selectedKey)
    ? selectedKey
    : defaultSelectedKey;

  const activeBucket =
    buckets.find((b) => b.key === activeKey) ?? buckets[buckets.length - 1];

  const maxValue = useMemo(() => {
    const peak = buckets.reduce((max, b) => {
      const val = mode === 'paid' ? b.paid : b.paid + b.unpaid;
      return Math.max(max, val);
    }, 0);
    return getNiceScaleMax(peak);
  }, [buckets, mode]);

  const periodTotal = useMemo(
    () =>
      buckets.reduce(
        (sum, b) => sum + (mode === 'paid' ? b.paid : b.paid + b.unpaid),
        0
      ),
    [buckets, mode]
  );

  const yTicks = [maxValue, Math.round(maxValue / 2), 0];

  return (
    <section className="rounded-2xl bg-white border border-[#E2EAE4] p-4 space-y-3.5">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-[#14231B]">
            Monthly Revenue
          </h2>
          <p className="text-xs text-[#6B7C72] mt-0.5 tabular-nums">
            {rangeMonths}M {mode === 'paid' ? 'collected' : 'billed'}:{' '}
            <span className="font-semibold text-[#1B4332]">
              {formatINR(periodTotal)}
            </span>
          </p>
        </div>

        {/* Interactive Mode & Range Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center p-0.5 bg-[#EEF3F0] rounded-lg">
            <button
              type="button"
              onClick={() => setMode('billed')}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'billed'
                  ? 'bg-white text-[#1B4332] shadow-2xs'
                  : 'text-[#52635A] hover:text-[#14231B]'
              }`}
            >
              All Bills
            </button>
            <button
              type="button"
              onClick={() => setMode('paid')}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'paid'
                  ? 'bg-white text-[#1B4332] shadow-2xs'
                  : 'text-[#52635A] hover:text-[#14231B]'
              }`}
            >
              Paid
            </button>
          </div>

          <button
            type="button"
            onClick={() => setRangeMonths((r) => (r === 6 ? 12 : 6))}
            aria-label={`Switch to ${rangeMonths === 6 ? '12' : '6'} month view`}
            className="px-2 py-1.5 rounded-lg border border-[#E2EAE4] text-[11px] font-mono font-semibold text-[#52635A] hover:bg-[#F2F7F3] whitespace-nowrap cursor-pointer"
          >
            {rangeMonths}M
          </button>
        </div>
      </div>

      {/* Selected Month Detail Readout (Unboxed clean metadata) */}
      {activeBucket && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F8FAF8] border border-[#EEF3F0] text-xs tabular-nums">
          <span className="font-display font-bold text-[#14231B]">
            {activeBucket.fullLabel}
          </span>
          <div className="flex items-center gap-2 text-[11px] text-[#52635A]">
            <span>
              Paid:{' '}
              <strong className="text-[#1B4332]">
                {formatINR(activeBucket.paid)}
              </strong>
            </span>
            {mode === 'billed' && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Unpaid:{' '}
                  <strong className="text-[#D97706]">
                    {formatINR(activeBucket.unpaid)}
                  </strong>
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {activeBucket.invoiceCount}{' '}
              {activeBucket.invoiceCount === 1 ? 'inv' : 'invs'}
            </span>
          </div>
        </div>
      )}

      {/* Bar Chart Plot Area */}
      <div className="relative pt-2">
        <div className="flex items-stretch gap-2">
          {/* Y-Axis Labels */}
          <div className="w-10 flex flex-col justify-between text-right pr-1 pb-6 text-[10px] font-mono text-[#7D8E84] tabular-nums select-none shrink-0">
            {yTicks.map((tick, idx) => (
              <span key={idx} className="leading-none">
                {formatCompactINR(tick)}
              </span>
            ))}
          </div>

          {/* Chart Columns */}
          <div className="relative flex-1 min-w-0">
            {/* Horizontal Gridlines */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between pointer-events-none"
            >
              <div className="border-t border-dashed border-[#E6EEE8]" />
              <div className="border-t border-dashed border-[#E6EEE8]" />
              <div className="border-t border-[#DCE5DF]" />
            </div>

            {/* Bars Row */}
            <div
              className="relative z-10 h-36 grid items-end gap-1"
              style={{
                gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))`,
              }}
            >
              {buckets.map((bucket) => {
                const isSelected = bucket.key === activeKey;
                const paidPct = Math.min(100, (bucket.paid / maxValue) * 100);
                const unpaidPct =
                  mode === 'billed'
                    ? Math.min(100 - paidPct, (bucket.unpaid / maxValue) * 100)
                    : 0;
                const totalPct = paidPct + unpaidPct;

                return (
                  <button
                    key={bucket.key}
                    type="button"
                    onClick={() => setSelectedKey(bucket.key)}
                    aria-label={`${bucket.fullLabel}: Paid ${formatINR(bucket.paid)}, Unpaid ${formatINR(bucket.unpaid)}`}
                    className="h-full flex flex-col items-center justify-end group cursor-pointer focus:outline-none"
                  >
                    {/* Bar Track */}
                    <div className="w-full flex-1 flex items-end justify-center px-0.5 sm:px-1.5">
                      <div
                        className={`w-full max-w-[28px] flex flex-col justify-end rounded-t-md overflow-hidden transition-opacity ${
                          isSelected
                            ? 'opacity-100 ring-2 ring-[#1B4332]/20 ring-offset-1'
                            : 'opacity-80 group-hover:opacity-100'
                        }`}
                        style={{
                          height: totalPct > 0 ? `${Math.max(totalPct, 4)}%` : '3px',
                        }}
                      >
                        {totalPct === 0 ? (
                          <div className="w-full h-full bg-[#E6EEE8] rounded-t-sm" />
                        ) : (
                          <>
                            {unpaidPct > 0 && (
                              <div
                                className="w-full bg-[#F59E0B] transition-all duration-200"
                                style={{
                                  height: `${(unpaidPct / totalPct) * 100}%`,
                                }}
                              />
                            )}
                            {paidPct > 0 && (
                              <div
                                className="w-full bg-[#1B4332] transition-all duration-200"
                                style={{
                                  height: `${(paidPct / totalPct) * 100}%`,
                                }}
                              />
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {/* X-Axis Month Label */}
                    <span
                      className={`mt-2 text-[10px] leading-none tracking-tight whitespace-nowrap ${
                        isSelected
                          ? 'font-bold text-[#1B4332]'
                          : 'font-medium text-[#6B7C72]'
                      }`}
                    >
                      {rangeMonths === 12
                        ? bucket.shortLabel.slice(0, 1)
                        : bucket.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Compact Legend */}
      <div className="flex items-center justify-between pt-2 border-t border-[#EEF3F0] text-[11px] text-[#6B7C72]">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#1B4332]" />
            <span>Paid Revenue</span>
          </span>
          {mode === 'billed' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#F59E0B]" />
              <span>Unpaid Dues</span>
            </span>
          )}
        </div>
        <span className="text-[10px] text-[#8A9A91]">Tap bar to inspect</span>
      </div>
    </section>
  );
}
