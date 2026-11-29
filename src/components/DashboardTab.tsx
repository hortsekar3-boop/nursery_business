import {
  ArrowRight,
  ChevronRight,
  FilePlus2,
  FileText,
  IndianRupee,
  ReceiptText,
  Wand2,
} from 'lucide-react';
import { DocumentType, NurseryDocument } from '../types';
import {
  calculateDocumentTotals,
  formatDisplayDate,
  formatINR,
} from '../utils/formatters';
import { MonthlyRevenueChart } from './MonthlyRevenueChart';
import { StatusBadge } from './StatusText';

interface DashboardTabProps {
  documents: NurseryDocument[];
  onCreateNew: (type: DocumentType) => void;
  onOpenAiEstimator: () => void;
  onSelectDocument: (doc: NurseryDocument) => void;
  onOpenRecords: () => void;
}

export function DashboardTab({
  documents,
  onCreateNew,
  onOpenAiEstimator,
  onSelectDocument,
  onOpenRecords,
}: DashboardTabProps) {
  const paidInvoices = documents.filter(
    (d) => d.type === 'INVOICE' && d.status === 'Paid'
  );
  const unpaidInvoices = documents.filter(
    (d) => d.type === 'INVOICE' && d.status === 'Unpaid'
  );
  const pendingQuotes = documents.filter(
    (d) =>
      d.type === 'QUOTATION' &&
      (d.status === 'Draft' || d.status === 'Sent' || d.status === 'Accepted')
  );

  const totalRevenue = paidInvoices.reduce(
    (sum, doc) =>
      sum +
      calculateDocumentTotals(
        doc.items,
        doc.overallDiscountPercent,
        doc.transportCharges
      ).grandTotal,
    0
  );

  const pendingQuotesValue = pendingQuotes.reduce(
    (sum, doc) =>
      sum +
      calculateDocumentTotals(
        doc.items,
        doc.overallDiscountPercent,
        doc.transportCharges
      ).grandTotal,
    0
  );

  const unpaidInvoiceValue = unpaidInvoices.reduce(
    (sum, doc) =>
      sum +
      calculateDocumentTotals(
        doc.items,
        doc.overallDiscountPercent,
        doc.transportCharges
      ).grandTotal,
    0
  );

  const totalInvoicesCount = documents.filter((d) => d.type === 'INVOICE').length;
  const totalQuotesCount = documents.filter((d) => d.type === 'QUOTATION').length;

  const recentDocs = [...documents]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6);

  return (
    <div className="px-4 pt-4 pb-6 space-y-5">
      {/* Primary Revenue Anchor Card */}
      <section className="rounded-2xl bg-[#1B4332] text-white p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#B7E4C7]">
              Total Revenue (Paid Invoices)
            </p>
            <p className="font-display text-[30px] leading-tight font-bold tracking-tight tabular-nums mt-1">
              {formatINR(totalRevenue)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
            <IndianRupee className="w-5 h-5 text-[#D8F3DC]" />
          </div>
        </div>

        <div className="mt-4 pt-3.5 border-t border-white/15 flex items-center justify-between text-xs text-[#D8F3DC]">
          <span>
            {paidInvoices.length} paid {paidInvoices.length === 1 ? 'invoice' : 'invoices'}
          </span>
          <span className="tabular-nums">
            Unpaid dues: {formatINR(unpaidInvoiceValue)}
          </span>
        </div>
      </section>

      {/* Secondary KPIs Grid */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white border border-[#E2EAE4] p-4">
          <p className="text-xs font-medium text-[#52635A]">Pending Quotes</p>
          <p className="font-display text-xl font-bold text-[#D97706] tabular-nums mt-1.5">
            {formatINR(pendingQuotesValue)}
          </p>
          <p className="text-xs text-[#6B7C72] mt-1 tabular-nums">
            {pendingQuotes.length} open {pendingQuotes.length === 1 ? 'quote' : 'quotes'}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E2EAE4] p-4">
          <p className="text-xs font-medium text-[#52635A]">Total Orders</p>
          <p className="font-display text-xl font-bold text-[#14231B] tabular-nums mt-1.5">
            {documents.length}
          </p>
          <p className="text-xs text-[#6B7C72] mt-1 tabular-nums">
            {totalInvoicesCount} invoices · {totalQuotesCount} quotes
          </p>
        </div>
      </section>

      {/* Quick Actions */}
      <section aria-label="Quick actions" className="space-y-2.5">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onCreateNew('QUOTATION')}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] active:scale-[0.98] text-white font-display font-semibold text-sm flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4 shrink-0" />
            <span>+ Create Quote</span>
          </button>

          <button
            type="button"
            onClick={() => onCreateNew('INVOICE')}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-white hover:bg-[#F2F7F3] active:scale-[0.98] text-[#1B4332] border border-[#1B4332]/25 font-display font-semibold text-sm flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer"
          >
            <ReceiptText className="w-4 h-4 shrink-0" />
            <span>+ Create Invoice</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenAiEstimator}
          className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#E6F4EC] hover:bg-[#D8F3DC] active:scale-[0.99] border border-[#C2E0CC] text-[#1B4332] font-display font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <Wand2 className="w-4 h-4 shrink-0 text-[#2D6A4F]" />
          <span>AI Draft Quote from WhatsApp Text or Site Photo</span>
        </button>
      </section>

      {/* Monthly Revenue Chart */}
      <MonthlyRevenueChart documents={documents} />

      {/* Recent Activity */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-base font-bold text-[#14231B]">
            Recent Activity
          </h2>
          <button
            type="button"
            onClick={onOpenRecords}
            className="min-h-[40px] px-2 text-xs font-semibold text-[#2D6A4F] hover:text-[#1B4332] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentDocs.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E2EAE4] p-8 text-center">
            <p className="text-sm font-medium text-[#52635A]">
              No quotes or invoices yet
            </p>
            <p className="text-xs text-[#6B7C72] mt-1">
              Create your first quotation or tax invoice above.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-[#E2EAE4] divide-y divide-[#EEF3F0] overflow-hidden">
            {recentDocs.map((doc) => {
              const totals = calculateDocumentTotals(
                doc.items,
                doc.overallDiscountPercent,
                doc.transportCharges
              );
              const isQuote = doc.type === 'QUOTATION';
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onSelectDocument(doc)}
                  className="w-full text-left px-4 py-3.5 hover:bg-[#F8FAF8] active:bg-[#EFF5F0] transition-colors flex items-center gap-3 cursor-pointer"
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isQuote
                        ? 'bg-[#FEF3C7]/70 text-[#B45309]'
                        : 'bg-[#E6F4EC] text-[#1B4332]'
                    }`}
                  >
                    {isQuote ? (
                      <FileText className="w-4 h-4" />
                    ) : (
                      <ReceiptText className="w-4 h-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#14231B] truncate">
                        {doc.customer.name}
                      </p>
                      <p className="text-sm font-bold text-[#14231B] tabular-nums shrink-0">
                        {formatINR(totals.grandTotal)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <p className="text-xs text-[#6B7C72] truncate">
                        <span className="font-mono text-[11px] text-[#52635A]">
                          {doc.docNumber}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{formatDisplayDate(doc.date)}</span>
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <StatusBadge status={doc.status} />
                        <ChevronRight className="w-4 h-4 text-[#94A39B]" />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
