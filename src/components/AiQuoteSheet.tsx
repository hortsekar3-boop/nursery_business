import { useRef, useState } from 'react';
import {
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { AiQuoteDraftResult, requestAiQuoteDraft } from '../services/aiService';
import { CatalogItem } from '../types';
import { formatINR } from '../utils/formatters';

interface AiQuoteSheetProps {
  catalog: CatalogItem[];
  onApplyDraft: (draft: AiQuoteDraftResult) => void;
  onClose: () => void;
}

const SAMPLE_PROMPTS = [
  'Need 12 Areca Palms, 300 sq ft Mexican grass, 6 bags vermicompost and soil prep labor for Suresh (98401 55210) in Adyar.',
  'Suggest a sunny terrace garden setup under ₹18,000 with matte grey planters, flowering plants, and organic potting mix.',
];

async function compressImageToBase64(
  file: File
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 1024;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ base64, mimeType: 'image/jpeg', previewUrl: dataUrl });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function AiQuoteSheet({
  catalog,
  onApplyDraft,
  onClose,
}: AiQuoteSheetProps) {
  const [message, setMessage] = useState('');
  const [photo, setPhoto] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    fileName: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiQuoteDraftResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const catalogById = new Map(catalog.map((c) => [c.id, c]));

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageToBase64(file);
      setPhoto({ ...compressed, fileName: file.name });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load image.');
    }
    e.target.value = '';
  };

  const handleGenerate = async () => {
    if (!message.trim() && !photo) {
      setError('Paste a customer inquiry or upload a site photo to continue.');
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const draft = await requestAiQuoteDraft({
        message: message.trim(),
        imageBase64: photo?.base64,
        imageMimeType: photo?.mimeType,
        catalog,
      });
      setResult(draft);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate quote draft. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const validMatched = (result?.matchedCatalogItems || []).filter((m) =>
    catalogById.has(m.catalogItemId)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-quote-title"
    >
      <div className="w-full max-w-[440px] max-h-[90dvh] rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl flex flex-col overflow-hidden">
        <div className="w-10 h-1 bg-[#DCE5DF] rounded-full mx-auto mt-3 sm:hidden shrink-0" />

        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-[#EEF3F0] flex items-start justify-between gap-3 shrink-0">
          <div>
            <h3
              id="ai-quote-title"
              className="font-display text-base font-bold text-[#14231B]"
            >
              AI Quote &amp; Site Estimator
            </h3>
            <p className="text-xs text-[#6B7C72] mt-0.5">
              Paste a customer WhatsApp message or upload a site photo to auto-match your catalog.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI estimator"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#6B7C72] hover:bg-[#F2F7F3] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto app-scroll space-y-4">
          {/* Inquiry Textarea */}
          <div>
            <label
              htmlFor="ai-inquiry-input"
              className="block text-xs font-semibold text-[#52635A] mb-1.5"
            >
              Customer Message or Site Requirements
            </label>
            <textarea
              id="ai-inquiry-input"
              rows={3}
              maxLength={2000}
              placeholder="e.g. Need 10 Areca palms, 4 FRP grey planters, and 5 bags vermicompost for my Velachery terrace..."
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (error) setError(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] text-xs text-[#14231B] placeholder:text-[#94A39B] focus:outline-none focus:bg-white focus:border-[#2D6A4F] resize-none leading-relaxed"
            />
          </div>

          {/* Sample Prompt Shortcuts */}
          {!result && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-[#6B7C72]">
                Try an example
              </p>
              <div className="space-y-1.5">
                {SAMPLE_PROMPTS.map((sample, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setMessage(sample)}
                    className="w-full text-left px-3 py-2 rounded-xl bg-[#F4F8F5] hover:bg-[#E6F4EC] text-[11px] text-[#2D6A4F] leading-snug transition-colors cursor-pointer"
                  >
                    “{sample}”
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Optional Site Photo Upload */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            {photo ? (
              <div className="rounded-xl border border-[#DCE5DF] bg-[#F8FAF8] p-2.5 flex items-center gap-3">
                <img
                  src={photo.previewUrl}
                  alt="Uploaded garden or terrace site"
                  className="w-14 h-14 rounded-lg object-cover shrink-0 border border-[#DCE5DF]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#14231B] truncate">
                    {photo.fileName}
                  </p>
                  <p className="text-[11px] text-[#6B7C72] mt-0.5">
                    Site photo attached for plant &amp; planter recommendations
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPhoto(null)}
                  aria-label="Remove site photo"
                  className="min-h-[38px] min-w-[38px] rounded-lg text-[#8A9A91] hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-dashed border-[#B7CCC0] hover:border-[#2D6A4F] bg-[#F8FAF8] hover:bg-[#F2F7F3] text-xs font-semibold text-[#2D6A4F] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                <span>Add Optional Site / Terrace Photo</span>
                <Camera className="w-3.5 h-3.5 opacity-70" />
              </button>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          {/* Generate Button */}
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || (!message.trim() && !photo)}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#1B4332] hover:bg-[#2D6A4F] disabled:opacity-50 text-white font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Matching Nursery Catalog...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                <span>{result ? 'Re-Generate Draft' : 'Generate Quote Draft'}</span>
              </>
            )}
          </button>

          {/* Draft Preview */}
          {result && (
            <div className="rounded-2xl bg-[#F4F8F5] border border-[#D4E3D9] p-4 space-y-3">
              <div>
                <p className="text-[11px] font-bold text-[#1B4332]">
                  Horticultural Estimate Summary
                </p>
                <p className="text-xs text-[#33463C] mt-1 leading-relaxed">
                  {result.recommendationSummary}
                </p>
              </div>

              {(result.customerName || result.customerPhone || result.customerAddress) && (
                <div className="text-[11px] text-[#52635A] pt-2 border-t border-[#DCE8E0] space-y-0.5">
                  <p className="font-semibold text-[#14231B]">
                    Detected Client Details
                  </p>
                  <p>
                    {[result.customerName, result.customerPhone, result.customerAddress]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              )}

              <div className="pt-2 border-t border-[#DCE8E0] space-y-1.5">
                <p className="text-[11px] font-semibold text-[#14231B]">
                  Suggested Items ({validMatched.length + result.customItems.length})
                </p>
                <div className="space-y-1.5">
                  {validMatched.map((m, idx) => {
                    const cat = catalogById.get(m.catalogItemId)!;
                    return (
                      <div
                        key={`${m.catalogItemId}-${idx}`}
                        className="flex items-start justify-between gap-2 text-xs bg-white rounded-xl px-3 py-2 border border-[#E2EAE4]"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#14231B] truncate">
                            {cat.name}
                          </p>
                          {m.reason && (
                            <p className="text-[10px] text-[#6B7C72] mt-0.5">
                              {m.reason}
                            </p>
                          )}
                        </div>
                        <span className="font-mono text-[11px] font-bold text-[#1B4332] whitespace-nowrap shrink-0 tabular-nums">
                          {m.quantity} {cat.unit} · {formatINR(cat.rate * m.quantity)}
                        </span>
                      </div>
                    );
                  })}

                  {result.customItems.map((ci, idx) => (
                    <div
                      key={`custom-${idx}`}
                      className="flex items-start justify-between gap-2 text-xs bg-white rounded-xl px-3 py-2 border border-[#E2EAE4]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#14231B] truncate">
                          {ci.name}
                        </p>
                        <p className="text-[10px] text-[#6B7C72]">
                          Custom charge · GST {ci.gstRate}%
                        </p>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-[#1B4332] whitespace-nowrap shrink-0 tabular-nums">
                        {ci.quantity} {ci.unit} · {formatINR(ci.rate * ci.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onApplyDraft(result)}
                className="w-full min-h-[46px] rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Apply to Quote Builder</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
