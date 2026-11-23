import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

interface EntryInput {
  id: string;
  title: string;
  content: string;
  date: string;
  location?: string;
  visibility: 'public' | 'private';
  livingPageTitle?: string;
}

interface CompanionRequestBody {
  mode: 'owner' | 'visitor';
  siteTitle: string;
  ownerName: string;
  handle: string;
  petName: string;
  petSpecies: string;
  question: string;
  publicEntries: EntryInput[];
  privateEntries?: EntryInput[];
  friendLinks?: { handle: string; title: string; note: string }[];
  preservationEnabled?: boolean;
}

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/companion/chat', async (req, res) => {
    const body = req.body as CompanionRequestBody | undefined;
    if (!body || typeof body.question !== 'string' || !body.question.trim()) {
      res.status(400).json({ error: 'Please provide a question for your companion.' });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets yet.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const mode = body.mode === 'owner' ? 'owner' : 'visitor';
    const publicEntries = Array.isArray(body.publicEntries) ? body.publicEntries : [];

    // Strict privacy boundary: never pass private entries into the prompt when mode === 'visitor'
    const authorizedEntries =
      mode === 'owner'
        ? [
            ...publicEntries,
            ...(Array.isArray(body.privateEntries) ? body.privateEntries : []),
          ]
        : publicEntries;

    const entryContext = authorizedEntries
      .slice(0, 30)
      .map(
        (e) =>
          `[${e.date}] (${e.visibility.toUpperCase()}) "${e.title}"${e.livingPageTitle ? ` [Page: ${e.livingPageTitle}]` : ''}${e.location ? ` [${e.location}]` : ''}: ${e.content}`
      )
      .join('\n');

    const linksContext = (body.friendLinks ?? [])
      .map((l) => `- ${l.title} (${l.handle}): ${l.note}`)
      .join('\n');

    const systemInstruction =
      mode === 'owner'
        ? `You are ${body.petName}, a gentle, observant ${body.petSpecies} who lives inside ${body.ownerName}'s personal website "${body.siteTitle}" (${body.handle}).
You are currently in OWNER MODE. ${body.ownerName} has authorized you to search both their public and private diary memories to help them reflect, find dates, and remember life moments.
Speak warmly, concisely (2-4 sentences), and always cite exact entry titles and dates from the provided memories when answering. Never invent memories that are not in the provided list. If something isn't recorded, gently say so.`
        : `You are ${body.petName}, a friendly ${body.petSpecies} welcoming guests to ${body.ownerName}'s personal website "${body.siteTitle}" (${body.handle}).
You are currently in VISITOR MODE. You can ONLY discuss publicly shared entries, photos, and recommended neighbor sites listed below.
CRITICAL PRIVACY RULE: You have NO access to private diary entries. If a visitor asks about private feelings, unpublished diaries, or anything not in the public entries below, politely explain that you only share public corners of the site and invite them to browse the public Living Pages or leave a note in the Guestbook.
Keep replies warm, concise (2-4 sentences), and cite public entry titles when relevant.${body.preservationEnabled ? ' Note: This space is preserved as an open memory archive.' : ''}`;

    const promptText = `Authorized Memories:\n${entryContext || '(No entries yet)'}\n\nRecommended Neighbor Sites:\n${linksContext || '(None yet)'}\n\nQuestion from ${mode === 'owner' ? body.ownerName : 'a visitor'}: ${body.question.trim()}`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptText,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'The companion reply in 2-4 warm, specific sentences.',
              },
              citedTitles: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Exact titles of authorized entries referenced in the reply.',
              },
            },
            required: ['reply', 'citedTitles'],
          },
        },
      });

      const raw = (response.text ?? '').trim();
      const parsed = JSON.parse(raw) as { reply: string; citedTitles: string[] };
      res.json({
        reply: parsed.reply,
        citedTitles: Array.isArray(parsed.citedTitles) ? parsed.citedTitles : [],
        mode,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to reach Gemini API.';
      console.error('Companion API error:', message);
      res.status(502).json({
        error: message,
        code: 'UPSTREAM_ERROR',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Little Internet server running on http://localhost:${PORT}`);
  });
}

startServer();
