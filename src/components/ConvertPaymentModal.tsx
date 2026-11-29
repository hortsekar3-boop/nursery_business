import { useState } from 'react';
import { Banknote, CheckCircle2, Landmark, Smartphone, X } from 'lucide-react';
import { InvoiceStatus, NurseryDocument, PaymentMode } from '../types';
import { calculateDocumentTotals, formatINR } from '../utils/formatters';

interface ConvertPaymentModalProps {
  invoice: NurseryDocument;
  isNewConversion?: boolean;
  onConfirm: (status: InvoiceStatus, paymentMode?: PaymentMode) => void;
  onClose: () => void;
}

const PAYMENT_MODES: { mode: PaymentMode; label: string; icon: typeof Smartphone }[] = [
  { mode: 'UPI', label: 'UPI', icon: Smartphone },
  { mode: 'Cash', label: 'Cash', icon: Banknote },
  { mode: 'Bank Transfer', label: 'Bank Transfer', icon: Landmark },
];

export function ConvertPaymentModal({
  invoice,
  isNewConversion = false,
  onConfirm,
  onClose,
}: ConvertPaymentModalProps) {
  const [status, setStatus] = useState<InvoiceStatus>(
    invoice.status === 'Paid' ? 'Paid' : 'Paid'
  );
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(
    invoice.paymentMode || 'UPI'
  );

  const totals = calculateDocumentTotals(
    invoice.items,
    invoice.overallDiscountPercent,
    invoice.transportCharges
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="w-full max-w-[430px] rounded-t-3xl sm:rounded-2xl bg-white p-5 shadow-2xl">
        <div className="w-10 h-1 bg-[#DCE5DF] rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div>
            {isNewConversion && (
              <p className="text-xs font-semibold text-[#2D6A4F] mb-0.5">
                Quote converted to invoice
              </p>
            )}
            <h3
              id="payment-modal-title"
              className="font-display text-lg font-bold text-[#14231B]"
            >
              {isNewConversion ? `Set Payment for ${invoice.docNumber}` : `Update Payment Status`}
            </h3>
            <p className="text-xs text-[#6B7C72] mt-0.5">
              {invoice.customer.name} ·{' '}
              <span className="font-semibold text-[#14231B] tabular-nums">
                {formatINR(totals.grandTotal)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#6B7C72] hover:bg-[#F2F7F3] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {/* Status Toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-[#EEF3F0] rounded-xl">
            <button
              type="button"
              onClick={() => setStatus('Paid')}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                status === 'Paid'
                  ? 'bg-[#1B4332] text-white shadow-sm'
                  : 'text-[#52635A] hover:text-[#14231B]'
              }`}
            >
              Mark as Paid
            </button>
            <button
              type="button"
              onClick={() => setStatus('Unpaid')}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                status === 'Unpaid'
                  ? 'bg-[#D97706] text-white shadow-sm'
                  : 'text-[#52635A] hover:text-[#14231B]'
              }`}
            >
              Keep Unpaid
            </button>
          </div>

          {status === 'Paid' && (
            <div>
              <p className="text-xs font-semibold text-[#52635A] mb-2">
                Payment Mode
              </p>
              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_MODES.map(({ mode, label, icon: Icon }) => {
                  const active = paymentMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPaymentMode(mode)}
                      className={`min-h-[52px] px-2 py-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                        active
                          ? 'border-[#1B4332] bg-[#E6F4EC] text-[#1B4332]'
                          : 'border-[#E2EAE4] bg-white text-[#52635A] hover:bg-[#F8FAF8]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="whitespace-nowrap">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] rounded-xl border border-[#DCE5DF] text-sm font-semibold text-[#52635A] hover:bg-[#F8FAF8] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                onConfirm(status, status === 'Paid' ? paymentMode : undefined)
              }
              className="flex-[1.5] min-h-[48px] rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Save Status</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
