import { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  FileText,
  ReceiptText,
  Search,
  Trash2,
} from 'lucide-react';
import { BUSINESS_PROFILE } from '../data/initialData';
import { DocumentType, NurseryDocument } from '../types';
import {
  calculateDocumentTotals,
  formatDisplayDate,
  formatINR,
  generateWhatsAppSummary,
} from '../utils/formatters';
import { StatusBadge } from './StatusText';

interface RecordsTabProps {
  documents: NurseryDocument[];
  onPreview: (doc: NurseryDocument) => void;
  onEdit: (doc: NurseryDocument) => void;
  onDelete: (id: string) => void;
  onConvertToInvoice: (quote: NurseryDocument) => void;
  onOpenPaymentModal: (invoice: NurseryDocument) => void;
  onCreateNew: (type: DocumentType) => void;
  onNotify: (msg: string) => void;
}

type TypeFilter = 'ALL' | 'QUOTATION' | 'INVOICE';
type StatusFilter = 'ALL' | 'OPEN_QUOTES' | 'CONVERTED' | 'PAID' | 'UNPAID';

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback
  }
  try {
    const ta = window.document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    window.document.body.appendChild(ta);
    ta.select();
    const ok = window.document.execCommand('copy');
    window.document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function RecordsTab({
  documents,
  onPreview,
  onEdit,
  onDelete,
  onConvertToInvoice,
  onOpenPaymentModal,
  onCreateNew,
  onNotify,
}: RecordsTabProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...documents]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .filter((doc) => {
        if (typeFilter !== 'ALL' && doc.type !== typeFilter) return false;
        if (statusFilter === 'OPEN_QUOTES') {
          if (doc.type !== 'QUOTATION' || doc.status === 'Converted') return false;
        } else if (statusFilter === 'CONVERTED') {
          if (doc.status !== 'Converted') return false;
        } else if (statusFilter === 'PAID') {
          if (doc.status !== 'Paid') return false;
        } else if (statusFilter === 'UNPAID') {
          if (doc.status !== 'Unpaid') return false;
        }

        if (!q) return true;
        return (
          doc.customer.name.toLowerCase().includes(q) ||
          doc.docNumber.toLowerCase().includes(q) ||
          doc.customer.phone.toLowerCase().includes(q) ||
          doc.items.some((i) => i.name.toLowerCase().includes(q))
        );
      });
  }, [documents, search, typeFilter, statusFilter]);

  const quoteCount = documents.filter((d) => d.type === 'QUOTATION').length;
  const invoiceCount = documents.filter((d) => d.type === 'INVOICE').length;

  const handleQuickCopy = async (doc: NurseryDocument) => {
    const summary = generateWhatsAppSummary(doc, BUSINESS_PROFILE);
    const ok = await copyText(summary);
    if (ok) {
      onNotify(`WhatsApp summary copied for ${doc.docNumber}`);
    }
  };

  return (
    <div className="px-4 pt-4 pb-8 space-y-4">
      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#7D8E84] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          placeholder="Search customer, QT/INV no., or plant..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[#DCE5DF] bg-white text-sm text-[#14231B] placeholder:text-[#94A39B] focus:outline-none focus:border-[#2D6A4F]"
        />
      </div>

      {/* Type Segmented Control */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-[#E7EFEA] rounded-xl">
        {(
          [
            { key: 'ALL', label: `All (${documents.length})` },
            { key: 'QUOTATION', label: `Quotes (${quoteCount})` },
            { key: 'INVOICE', label: `Invoices (${invoiceCount})` },
          ] as { key: TypeFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setTypeFilter(tab.key)}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              typeFilter === tab.key
                ? 'bg-white text-[#1B4332] shadow-sm'
                : 'text-[#52635A] hover:text-[#14231B]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Status Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { key: 'ALL', label: 'All Status' },
            { key: 'OPEN_QUOTES', label: 'Pending Quotes' },
            { key: 'UNPAID', label: 'Unpaid' },
            { key: 'PAID', label: 'Paid' },
            { key: 'CONVERTED', label: 'Converted' },
          ] as { key: StatusFilter; label: string }[]
        ).map((sf) => (
          <button
            key={sf.key}
            type="button"
            onClick={() => setStatusFilter(sf.key)}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              statusFilter === sf.key
                ? 'bg-[#1B4332] text-white'
                : 'bg-white border border-[#E2EAE4] text-[#52635A] hover:bg-[#F2F7F3]'
            }`}
          >
            {sf.label}
          </button>
        ))}
      </div>

      {/* Records List */}
      {filteredDocs.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E2EAE4] p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[#14231B]">
            No matching records found
          </p>
          <p className="text-xs text-[#6B7C72]">
            Try clearing your filters or create a new quotation or invoice.
          </p>
          <div className="flex justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onCreateNew('QUOTATION')}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#2D6A4F] text-white text-xs font-semibold cursor-pointer"
            >
              + Create Quote
            </button>
            <button
              type="button"
              onClick={() => onCreateNew('INVOICE')}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#DCE5DF] text-[#1B4332] text-xs font-semibold cursor-pointer"
            >
              + Create Invoice
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredDocs.map((doc) => {
            const totals = calculateDocumentTotals(
              doc.items,
              doc.overallDiscountPercent,
              doc.transportCharges
            );
            const isQuote = doc.type === 'QUOTATION';
            const canConvert = isQuote && doc.status !== 'Converted';

            return (
              <article
                key={doc.id}
                className="rounded-2xl bg-white border border-[#E2EAE4] p-4 space-y-3"
              >
                {/* Header Row */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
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
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-[#1B4332]">
                          {doc.docNumber}
                        </span>
                        <StatusBadge status={doc.status} />
                      </div>
                      <h3 className="font-display text-sm font-bold text-[#14231B] truncate mt-0.5">
                        {doc.customer.name}
                      </h3>
                      <p className="text-[11px] text-[#6B7C72] mt-0.5">
                        {formatDisplayDate(doc.date)} · {doc.items.length}{' '}
                        {doc.items.length === 1 ? 'item' : 'items'}
                        {doc.paymentMode ? ` · Paid via ${doc.paymentMode}` : ''}
                        {doc.convertedInvoiceNumber
                          ? ` · → ${doc.convertedInvoiceNumber}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-display text-base font-extrabold text-[#14231B] tabular-nums">
                      {formatINR(totals.grandTotal)}
                    </p>
                    {totals.totalGst > 0 && (
                      <p className="text-[10px] text-[#6B7C72] tabular-nums">
                        incl. GST {formatINR(totals.totalGst)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Primary Workflow CTA: Convert to Invoice OR Mark Paid */}
                {canConvert && (
                  <button
                    type="button"
                    onClick={() => onConvertToInvoice(doc)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] active:scale-[0.99] text-white text-xs font-display font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <ArrowRightLeft className="w-4 h-4" />
                    <span>Convert to Invoice</span>
                  </button>
                )}

                {!isQuote && doc.status === 'Unpaid' && (
                  <button
                    type="button"
                    onClick={() => onOpenPaymentModal(doc)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#E6F4EC] hover:bg-[#D8F3DC] text-[#1B4332] text-xs font-display font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Record Payment (UPI / Cash / Bank)</span>
                  </button>
                )}

                {/* Secondary Action Strip */}
                <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-[#EEF3F0]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPreview(doc)}
                      className="min-h-[38px] px-2.5 rounded-lg bg-[#F2F7F3] hover:bg-[#E6F4EC] text-[#1B4332] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview / PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQuickCopy(doc)}
                      className="min-h-[38px] px-2.5 rounded-lg border border-[#E2EAE4] hover:bg-[#F8FAF8] text-[#52635A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {!isQuote && doc.status === 'Paid' && (
                      <button
                        type="button"
                        onClick={() => onOpenPaymentModal(doc)}
                        aria-label="Update payment status"
                        className="min-h-[38px] min-w-[38px] rounded-lg text-[#2D6A4F] hover:bg-[#E6F4EC] flex items-center justify-center cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}

                    {doc.status !== 'Converted' && (
                      <button
                        type="button"
                        onClick={() => onEdit(doc)}
                        aria-label={`Edit ${doc.docNumber}`}
                        className="min-h-[38px] min-w-[38px] rounded-lg text-[#52635A] hover:bg-[#F2F7F3] flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}

                    {confirmDeleteId === doc.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          onDelete(doc.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[38px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(doc.id)}
                        aria-label={`Delete ${doc.docNumber}`}
                        className="min-h-[38px] min-w-[38px] rounded-lg text-[#8A9A91] hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
