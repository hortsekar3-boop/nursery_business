import { useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Leaf,
  Loader2,
  MessageSquareText,
  Printer,
  X,
} from 'lucide-react';
import { BUSINESS_PROFILE } from '../data/initialData';
import { requestAiCareGuide, requestAiFollowUp } from '../services/aiService';
import { NurseryDocument } from '../types';
import {
  amountToIndianWords,
  calculateDocumentTotals,
  calculateLineItem,
  formatDisplayDate,
  formatINR,
  formatINRNumber,
  generateWhatsAppSummary,
} from '../utils/formatters';
import { BrandLogo } from './BrandLogo';
import { StatusBadge } from './StatusText';

interface DocumentPreviewModalProps {
  document: NurseryDocument;
  onClose: () => void;
  onEdit: (doc: NurseryDocument) => void;
  onConvertToInvoice?: (quote: NurseryDocument) => void;
  onUpdatePayment?: (invoice: NurseryDocument) => void;
  onCopySuccess: (msg: string) => void;
}

async function copyToClipboardSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = window.document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    window.document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = window.document.execCommand('copy');
    window.document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function DocumentPreviewModal({
  document: doc,
  onClose,
  onEdit,
  onConvertToInvoice,
  onUpdatePayment,
  onCopySuccess,
}: DocumentPreviewModalProps) {
  const [copied, setCopied] = useState(false);
  const [aiMode, setAiMode] = useState<'care' | 'followup' | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiText, setAiText] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiCopied, setAiCopied] = useState(false);

  const totals = calculateDocumentTotals(
    doc.items,
    doc.overallDiscountPercent,
    doc.transportCharges
  );

  const isQuote = doc.type === 'QUOTATION';

  const handleCopyWhatsApp = async () => {
    const summary = generateWhatsAppSummary(doc, BUSINESS_PROFILE);
    const ok = await copyToClipboardSafe(summary);
    if (ok) {
      setCopied(true);
      onCopySuccess('WhatsApp summary copied to clipboard');
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleRunAiTool = async (mode: 'care' | 'followup') => {
    setAiMode(mode);
    setAiLoading(true);
    setAiError(null);
    setAiText('');
    try {
      const output =
        mode === 'care'
          ? await requestAiCareGuide(doc)
          : await requestAiFollowUp(doc);
      setAiText(output);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Unable to generate AI content.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleCopyAiText = async () => {
    if (!aiText) return;
    const ok = await copyToClipboardSafe(aiText);
    if (ok) {
      setAiCopied(true);
      onCopySuccess(
        aiMode === 'care'
          ? 'Plant care guide copied'
          : 'WhatsApp follow-up copied'
      );
      setTimeout(() => setAiCopied(false), 2200);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex flex-col items-center justify-start overflow-y-auto p-2 sm:p-6 print-only-container"
      role="dialog"
      aria-modal="true"
      aria-label={`${isQuote ? 'Quotation' : 'Tax Invoice'} Preview`}
    >
      {/* Top Action Bar (Hidden in Print) */}
      <div className="no-print w-full max-w-[794px] bg-[#1B4332] text-white rounded-2xl px-4 py-3 mb-3 flex flex-wrap items-center justify-between gap-2 shadow-lg sticky top-2 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-mono text-xs font-semibold text-[#D8F3DC] whitespace-nowrap">
            {doc.docNumber}
          </span>
          <StatusBadge status={doc.status} />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {isQuote && doc.status !== 'Converted' && onConvertToInvoice && (
            <button
              type="button"
              onClick={() => onConvertToInvoice(doc)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Convert to Invoice</span>
            </button>
          )}

          {!isQuote && onUpdatePayment && (
            <button
              type="button"
              onClick={() => onUpdatePayment(doc)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{doc.status === 'Paid' ? 'Payment Info' : 'Mark Paid'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy WhatsApp Summary'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white text-[#1B4332] hover:bg-[#EDF7F0] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>

          {doc.status !== 'Converted' && (
            <button
              type="button"
              onClick={() => onEdit(doc)}
              aria-label="Edit document"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* AI Client Communication Tools (Hidden in Print) */}
      <div className="no-print w-full max-w-[794px] bg-white rounded-2xl border border-[#DCE5DF] p-3.5 mb-3 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#1B4332]">
            AI Client Helpers
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => handleRunAiTool('care')}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                aiMode === 'care'
                  ? 'bg-[#1B4332] text-white'
                  : 'bg-[#E6F4EC] hover:bg-[#D8F3DC] text-[#1B4332]'
              }`}
            >
              <Leaf className="w-3.5 h-3.5" />
              <span>Generate Plant Care Guide</span>
            </button>

            <button
              type="button"
              disabled={aiLoading}
              onClick={() => handleRunAiTool('followup')}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                aiMode === 'followup'
                  ? 'bg-[#1B4332] text-white'
                  : 'bg-[#F2F7F3] hover:bg-[#E6F4EC] text-[#1B4332] border border-[#DCE5DF]'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              <span>
                {doc.status === 'Unpaid'
                  ? 'Draft Payment Reminder'
                  : 'Draft WhatsApp Follow-Up'}
              </span>
            </button>
          </div>
        </div>

        {aiLoading && (
          <div className="flex items-center gap-2 text-xs text-[#52635A] py-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#1B4332]" />
            <span>
              {aiMode === 'care'
                ? 'Preparing Chennai-climate care instructions for these items...'
                : 'Drafting polite WhatsApp message...'}
            </span>
          </div>
        )}

        {aiError && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700"
          >
            {aiError}
          </div>
        )}

        {aiText && !aiLoading && (
          <div className="rounded-xl bg-[#F8FAF8] border border-[#DCE5DF] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-[#1B4332]">
                {aiMode === 'care'
                  ? 'Custom Plant Care Guide'
                  : 'WhatsApp Message Draft'}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyAiText}
                  className="min-h-[34px] px-2.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  {aiCopied ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{aiCopied ? 'Copied' : 'Copy for WhatsApp'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAiMode(null);
                    setAiText('');
                  }}
                  aria-label="Close AI draft"
                  className="min-h-[34px] min-w-[34px] rounded-lg text-[#6B7C72] hover:bg-[#E6F4EC] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <p className="text-xs text-[#22332A] whitespace-pre-line leading-relaxed">
              {aiText}
            </p>
          </div>
        )}
      </div>

      {/* Formal A4 Printable Sheet */}
      <article className="w-full max-w-[794px] bg-white text-[#14231B] rounded-2xl sm:rounded-xl shadow-2xl border border-[#DCE5DF] overflow-hidden print-only-container">
        <div className="p-5 sm:p-8 space-y-6">
          {/* Nursery Header */}
          <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b-2 border-[#1B4332]">
            <div className="flex items-start gap-3.5">
              <BrandLogo size={46} variant="forest" />
              <div>
                <h1 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-[#1B4332]">
                  {BUSINESS_PROFILE.name}
                </h1>
                <p className="text-xs text-[#2D6A4F] font-medium">
                  {BUSINESS_PROFILE.tagline}
                </p>
                <p className="text-xs text-[#52635A] mt-1.5 leading-relaxed">
                  {BUSINESS_PROFILE.addressLine1}
                  <br />
                  {BUSINESS_PROFILE.addressLine2}
                  <br />
                  Ph: {BUSINESS_PROFILE.phone} · {BUSINESS_PROFILE.email}
                </p>
                <p className="font-mono text-[11px] font-semibold text-[#14231B] mt-1">
                  GSTIN: {BUSINESS_PROFILE.gstin}
                </p>
              </div>
            </div>

            <div className="sm:text-right shrink-0">
              <p className="font-display text-lg sm:text-xl font-extrabold tracking-wide text-[#1B4332]">
                {isQuote ? 'QUOTATION' : 'TAX INVOICE'}
              </p>
              <p className="font-mono text-sm font-bold text-[#14231B] mt-1">
                {doc.docNumber}
              </p>
              <div className="text-xs text-[#52635A] mt-2 space-y-0.5 tabular-nums">
                <p>
                  Date: <span className="font-semibold text-[#14231B]">{formatDisplayDate(doc.date)}</span>
                </p>
                <p>
                  {isQuote ? 'Valid Until' : 'Due Date'}:{' '}
                  <span className="font-semibold text-[#14231B]">
                    {formatDisplayDate(doc.validUntilOrDueDate)}
                  </span>
                </p>
                <p>
                  Status:{' '}
                  <span className="font-semibold text-[#14231B]">
                    {doc.status}
                    {doc.paymentMode ? ` (${doc.paymentMode})` : ''}
                  </span>
                </p>
                {doc.sourceQuoteNumber && (
                  <p>
                    Ref Quote:{' '}
                    <span className="font-mono font-medium text-[#14231B]">
                      {doc.sourceQuoteNumber}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </header>

          {/* Bill To Section */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F8FAF8] rounded-xl p-4 border border-[#E2EAE4]">
            <div>
              <p className="text-[11px] font-semibold text-[#52635A] tracking-wide">
                {isQuote ? 'Quotation Prepared For' : 'Billed To / Delivery Site'}
              </p>
              <p className="font-display text-sm font-bold text-[#14231B] mt-1">
                {doc.customer.name || 'Valued Client'}
              </p>
              {doc.customer.address && (
                <p className="text-xs text-[#52635A] mt-0.5 leading-relaxed">
                  {doc.customer.address}
                </p>
              )}
              {doc.customer.phone && (
                <p className="text-xs text-[#52635A] mt-1 tabular-nums">
                  Phone: {doc.customer.phone}
                </p>
              )}
              {doc.customer.gstin && (
                <p className="font-mono text-[11px] font-semibold text-[#14231B] mt-1">
                  Customer GSTIN: {doc.customer.gstin}
                </p>
              )}
            </div>

            <div className="sm:text-right flex flex-col justify-between">
              <div>
                <p className="text-[11px] font-semibold text-[#52635A]">
                  Place of Supply
                </p>
                <p className="text-xs font-semibold text-[#14231B] mt-0.5">
                  Tamil Nadu (State Code: 33)
                </p>
              </div>
              <div className="mt-3 sm:mt-0">
                <p className="text-[11px] font-semibold text-[#52635A]">
                  Total Payable
                </p>
                <p className="font-display text-2xl font-extrabold text-[#1B4332] tabular-nums">
                  {formatINR(totals.grandTotal)}
                </p>
              </div>
            </div>
          </section>

          {/* Itemized Table */}
          <section className="overflow-x-auto -mx-2 px-2">
            <table className="w-full border-collapse text-xs min-w-[540px]">
              <thead>
                <tr className="bg-[#1B4332] text-white">
                  <th className="py-2.5 px-2.5 text-left font-semibold rounded-tl-lg w-8">
                    #
                  </th>
                  <th className="py-2.5 px-2.5 text-left font-semibold">
                    Item Description
                  </th>
                  <th className="py-2.5 px-2 text-left font-semibold">
                    HSN / Cat.
                  </th>
                  <th className="py-2.5 px-2 text-right font-semibold">Qty</th>
                  <th className="py-2.5 px-2 text-right font-semibold">
                    Rate (₹)
                  </th>
                  <th className="py-2.5 px-2 text-right font-semibold">
                    Disc.
                  </th>
                  <th className="py-2.5 px-2 text-right font-semibold">GST</th>
                  <th className="py-2.5 px-2.5 text-right font-semibold rounded-tr-lg">
                    Amount (₹)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2EAE4]">
                {doc.items.map((item, idx) => {
                  const calc = calculateLineItem(item);
                  return (
                    <tr key={item.id} className="align-top">
                      <td className="py-2.5 px-2.5 text-[#6B7C72] tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2.5 font-medium text-[#14231B]">
                        {item.name}
                      </td>
                      <td className="py-2.5 px-2 text-[#52635A]">
                        <span className="font-mono text-[11px] block">
                          {item.hsn || '—'}
                        </span>
                        <span className="text-[10px] text-[#6B7C72]">
                          {item.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums whitespace-nowrap">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums">
                        {formatINRNumber(item.rate, true)}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums text-[#6B7C72]">
                        {item.discountPercent > 0 ? `${item.discountPercent}%` : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums">
                        {item.gstRate === 0 ? '0%' : `${item.gstRate}%`}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-semibold text-[#14231B] tabular-nums">
                        {formatINRNumber(calc.lineTotal, true)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          {/* Totals & Tax Summary */}
          <section className="grid grid-cols-1 sm:grid-cols-12 gap-5 pt-2">
            {/* Left: Amount in Words + Tax Slab Breakdown + Payment Info */}
            <div className="sm:col-span-7 space-y-4">
              <div className="rounded-xl bg-[#F8FAF8] border border-[#E2EAE4] p-3.5">
                <p className="text-[11px] font-semibold text-[#52635A]">
                  Amount in Words
                </p>
                <p className="text-xs font-bold text-[#14231B] mt-1 leading-relaxed">
                  {amountToIndianWords(totals.grandTotal)}
                </p>
              </div>

              {totals.taxSlabs.some((s) => s.gstRate > 0) && (
                <div>
                  <p className="text-[11px] font-semibold text-[#52635A] mb-1.5">
                    GST Summary (CGST + SGST)
                  </p>
                  <table className="w-full text-[11px] border border-[#E2EAE4] rounded-lg overflow-hidden">
                    <thead className="bg-[#F2F7F3] text-[#52635A]">
                      <tr>
                        <th className="py-1.5 px-2 text-left font-semibold">Slab</th>
                        <th className="py-1.5 px-2 text-right font-semibold">Taxable</th>
                        <th className="py-1.5 px-2 text-right font-semibold">CGST</th>
                        <th className="py-1.5 px-2 text-right font-semibold">SGST</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF3F0] tabular-nums">
                      {totals.taxSlabs.map((slab) => (
                        <tr key={slab.gstRate}>
                          <td className="py-1.5 px-2 font-medium text-[#14231B]">
                            {slab.gstRate === 0 ? 'Exempt (0%)' : `${slab.gstRate}% GST`}
                          </td>
                          <td className="py-1.5 px-2 text-right">
                            ₹{formatINRNumber(slab.taxableValue, true)}
                          </td>
                          <td className="py-1.5 px-2 text-right">
                            ₹{formatINRNumber(slab.cgst, true)}
                          </td>
                          <td className="py-1.5 px-2 text-right">
                            ₹{formatINRNumber(slab.sgst, true)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="text-[11px] text-[#52635A] space-y-1">
                <p className="font-semibold text-[#14231B]">Bank &amp; UPI Details</p>
                <p>
                  {BUSINESS_PROFILE.bankName} · A/c:{' '}
                  <span className="font-mono text-[#14231B]">{BUSINESS_PROFILE.accountNo}</span> ·
                  IFSC: <span className="font-mono text-[#14231B]">{BUSINESS_PROFILE.ifsc}</span>
                </p>
                <p>
                  UPI ID: <span className="font-mono font-medium text-[#1B4332]">{BUSINESS_PROFILE.upiId}</span>
                </p>
              </div>
            </div>

            {/* Right: Numeric Summary */}
            <div className="sm:col-span-5">
              <div className="rounded-xl border border-[#E2EAE4] p-4 space-y-2 text-xs tabular-nums">
                <div className="flex justify-between text-[#52635A]">
                  <span>Gross Subtotal</span>
                  <span>{formatINR(totals.grossSubtotal, true)}</span>
                </div>
                {totals.itemDiscountTotal > 0 && (
                  <div className="flex justify-between text-[#2D6A4F]">
                    <span>Item Discounts</span>
                    <span>-{formatINR(totals.itemDiscountTotal, true)}</span>
                  </div>
                )}
                {totals.overallDiscountAmount > 0 && (
                  <div className="flex justify-between text-[#2D6A4F]">
                    <span>Overall Discount ({doc.overallDiscountPercent}%)</span>
                    <span>-{formatINR(totals.overallDiscountAmount, true)}</span>
                  </div>
                )}
                <div className="flex justify-between font-medium text-[#14231B] pt-1 border-t border-[#EEF3F0]">
                  <span>Taxable Amount</span>
                  <span>{formatINR(totals.taxableSubtotal, true)}</span>
                </div>
                <div className="flex justify-between text-[#52635A]">
                  <span>CGST</span>
                  <span>{formatINR(totals.totalCgst, true)}</span>
                </div>
                <div className="flex justify-between text-[#52635A]">
                  <span>SGST</span>
                  <span>{formatINR(totals.totalSgst, true)}</span>
                </div>
                {totals.transportCharges > 0 && (
                  <div className="flex justify-between text-[#52635A]">
                    <span>Delivery / Transport</span>
                    <span>{formatINR(totals.transportCharges, true)}</span>
                  </div>
                )}
                {Math.abs(totals.roundOff) >= 0.01 && (
                  <div className="flex justify-between text-[#6B7C72]">
                    <span>Round Off</span>
                    <span>
                      {totals.roundOff >= 0 ? '+' : ''}
                      {totals.roundOff.toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-2.5 border-t-2 border-[#1B4332]">
                  <span className="font-display font-bold text-sm text-[#1B4332]">
                    Grand Total
                  </span>
                  <span className="font-display font-extrabold text-base text-[#1B4332]">
                    {formatINR(totals.grandTotal)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Terms & Authorized Signatory */}
          <footer className="grid grid-cols-1 sm:grid-cols-12 gap-5 pt-5 border-t border-[#E2EAE4]">
            <div className="sm:col-span-7">
              <p className="text-[11px] font-semibold text-[#14231B]">
                Terms &amp; Conditions
              </p>
              <p className="text-[11px] text-[#52635A] mt-1 leading-relaxed whitespace-pre-line">
                {doc.notes}
              </p>
            </div>
            <div className="sm:col-span-5 flex flex-col justify-between sm:items-end text-left sm:text-right pt-4 sm:pt-0">
              <p className="text-xs font-bold text-[#1B4332]">
                For {BUSINESS_PROFILE.name}
              </p>
              <div className="mt-10 sm:mt-12">
                <div className="w-40 border-t border-[#94A39B] sm:ml-auto" />
                <p className="text-[11px] font-medium text-[#52635A] mt-1">
                  Authorized Signatory
                </p>
              </div>
            </div>
          </footer>
        </div>
      </article>
    </div>
  );
}
