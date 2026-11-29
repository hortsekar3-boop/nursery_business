import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 500, message: raw };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Gemini API key permission error. Please check your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'AI request quota reached right now. Please wait a moment and try again.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: 'Selected Gemini model was not found. Please check server configuration.',
    };
  }
  return {
    status: 500,
    message: raw || 'Unable to reach AI service. Please try again.',
  };
}

interface CatalogSummaryInput {
  id: string;
  name: string;
  category: string;
  unit: string;
  rate: number;
  gstRate: number;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // 1. Draft Quote from WhatsApp message / site brief / optional site photo
  app.post('/api/ai/draft-quote', async (req: Request, res: Response) => {
    try {
      const { message, imageBase64, imageMimeType, catalog } = req.body as {
        message?: string;
        imageBase64?: string;
        imageMimeType?: string;
        catalog?: CatalogSummaryInput[];
      };

      const trimmedMessage = typeof message === 'string' ? message.trim().slice(0, 2000) : '';
      const hasImage =
        typeof imageBase64 === 'string' &&
        imageBase64.length > 0 &&
        typeof imageMimeType === 'string' &&
        imageMimeType.startsWith('image/');

      if (!trimmedMessage && !hasImage) {
        res.status(400).json({
          error: 'Please paste a customer inquiry or upload a site photo first.',
        });
        return;
      }

      const safeCatalog = Array.isArray(catalog)
        ? catalog.slice(0, 100).map((c) => ({
            id: String(c.id ?? ''),
            name: String(c.name ?? ''),
            category: String(c.category ?? ''),
            unit: String(c.unit ?? ''),
            rate: Number(c.rate ?? 0),
            gstRate: Number(c.gstRate ?? 0),
          }))
        : [];

      const ai = getAiClient();

      const promptText = [
        'You are an expert horticultural sales estimator for SUPER GROWER NURSERY in Adambakkam, Chennai, India.',
        'Analyze the customer inquiry text and/or site photo and draft a practical nursery quotation using items from the live catalog below.',
        '',
        'LIVE NURSERY CATALOG (match exact catalogItemId whenever possible):',
        JSON.stringify(safeCatalog),
        '',
        `CUSTOMER INQUIRY / SITE BRIEF:\n${trimmedMessage || '(See attached site photo — recommend suitable plants, planters, growing media, and tools for this space in Chennai climate.)'}`,
        '',
        'Rules:',
        '- Match requested products to the closest catalogItemId with realistic quantities.',
        '- If the inquiry describes a space, budget, sunlight, or includes a site photo without naming exact items, recommend 3 to 7 well-paired items from the catalog (plants + matching pots + vermicompost/coco peat).',
        '- If labor, lawn laying, soil preparation, or delivery/transport is mentioned, add custom items in customItems (or set suggestedTransportCharges in INR).',
        '- Extract customer name, phone, and address only if present in the message; otherwise leave them as empty strings.',
        '- Keep recommendationSummary concise (2 to 3 plain sentences tailored to Chennai tropical landscaping).',
      ].join('\n');

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (hasImage && imageBase64 && imageMimeType) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }
      parts.push({ text: promptText });

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              customerName: { type: Type.STRING },
              customerPhone: { type: Type.STRING },
              customerAddress: { type: Type.STRING },
              recommendationSummary: { type: Type.STRING },
              suggestedTransportCharges: { type: Type.NUMBER },
              matchedCatalogItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    catalogItemId: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    reason: { type: Type.STRING },
                  },
                  required: ['catalogItemId', 'quantity'],
                },
              },
              customItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    unit: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    rate: { type: Type.NUMBER },
                    gstRate: { type: Type.NUMBER },
                  },
                  required: ['name', 'unit', 'quantity', 'rate', 'gstRate'],
                },
              },
            },
            required: [
              'customerName',
              'customerPhone',
              'customerAddress',
              'recommendationSummary',
              'suggestedTransportCharges',
              'matchedCatalogItems',
              'customItems',
            ],
          },
        },
      });

      const text = (response.text ?? '{}').trim();
      const parsed = JSON.parse(text);
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 2. Plant Care Guide tailored to a Quote or Invoice
  app.post('/api/ai/care-guide', async (req: Request, res: Response) => {
    try {
      const { customerName, items } = req.body as {
        customerName?: string;
        items?: { name: string; category: string; quantity: number; unit: string }[];
      };

      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'Document must contain at least one item.' });
        return;
      }

      const itemLines = items
        .slice(0, 30)
        .map((i) => `- ${i.name} (${i.category}, Qty: ${i.quantity} ${i.unit})`)
        .join('\n');

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: [
          `Write a concise, practical Plant & Garden Care Sheet for ${customerName || 'our customer'} from SUPER GROWER NURSERY (Adambakkam, Chennai).`,
          'Tailor advice to Chennai warm coastal climate (watering frequency, sunlight, fertilizer schedule using organic vermicompost/neem cake, and potting tips).',
          'Format cleanly for WhatsApp sharing (plain text with short bullet points, under 180 words, no markdown tables).',
          '',
          'Items purchased/quoted:',
          itemLines,
        ].join('\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a friendly senior horticulturist at Super Grower Nursery in Chennai. Keep care instructions accurate, practical, warm, and ready to paste into WhatsApp.',
        },
      });

      res.json({ text: (response.text ?? '').trim() });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 3. Polite WhatsApp Follow-Up / Payment Reminder Message
  app.post('/api/ai/followup', async (req: Request, res: Response) => {
    try {
      const {
        docNumber,
        docType,
        status,
        customerName,
        grandTotalFormatted,
        validUntilOrDueDate,
        itemNames,
        upiId,
        nurseryPhone,
      } = req.body as {
        docNumber?: string;
        docType?: 'QUOTATION' | 'INVOICE';
        status?: string;
        customerName?: string;
        grandTotalFormatted?: string;
        validUntilOrDueDate?: string;
        itemNames?: string[];
        upiId?: string;
        nurseryPhone?: string;
      };

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: [
          'Draft a warm, professional, concise WhatsApp message (under 110 words) from SUPER GROWER NURSERY, Adambakkam, Chennai.',
          `Document: ${docType === 'INVOICE' ? 'Tax Invoice' : 'Quotation'} ${docNumber || ''}`,
          `Status: ${status || ''}`,
          `Customer: ${customerName || 'Valued Client'}`,
          `Total Amount: ${grandTotalFormatted || ''}`,
          `${docType === 'INVOICE' ? 'Due Date' : 'Valid Until'}: ${validUntilOrDueDate || ''}`,
          `Key Items: ${(itemNames || []).slice(0, 6).join(', ')}`,
          status === 'Unpaid' && upiId ? `Include UPI ID for quick payment: ${upiId}` : '',
          nurseryPhone ? `Nursery Contact: ${nurseryPhone}` : '',
          '',
          'Tone guidelines:',
          '- For Draft/Sent/Accepted Quotation: polite follow-up checking if they would like to confirm the order and reserve fresh nursery stock.',
          '- For Unpaid Invoice: courteous payment reminder with UPI option.',
          '- For Paid Invoice or Converted Quote: warm thank-you note offering ongoing plant care support.',
          '- Output ONLY the WhatsApp message text, ready to copy and send.',
        ]
          .filter(Boolean)
          .join('\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You write clear, courteous Indian business WhatsApp messages for a family-run horticultural nursery in Chennai. Avoid stiff corporate jargon.',
        },
      });

      res.json({ text: (response.text ?? '').trim() });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  const isProduction =
    process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Super Grower Nursery server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
