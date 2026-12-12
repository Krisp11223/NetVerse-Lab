import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const AI_MODEL = 'gemini-4-hydrogen';

function getConfiguredApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return key;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) return null;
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
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/ai/status', (_req: Request, res: Response) => {
    const configured = Boolean(getConfiguredApiKey());
    res.json({
      configured,
      message: configured
        ? 'AI network engineering assistant is enabled on the server.'
        : 'AI assistant requires server-side GEMINI_API_KEY configuration in Settings > Secrets.',
    });
  });

  app.post('/api/ai/design', async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'AI Design Assistant is not configured. Set GEMINI_API_KEY on the server (Settings > Secrets) to enable topology generation.',
      });
      return;
    }

    const body = req.body as { prompt?: unknown; catalogSummary?: unknown };
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    const catalogSummary =
      typeof body?.catalogSummary === 'string' ? body.catalogSummary.slice(0, 3500) : '';

    if (prompt.length < 6 || prompt.length > 2000) {
      res.status(400).json({
        error: 'Please enter a topology design description between 6 and 2000 characters.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: AI_MODEL,
        contents: [
          `Design a practical educational network topology proposal for NetVerse Lab based on the request below.`,
          `Allowed modelId catalog choices:\n${catalogSummary || 'router-enterprise, router-core, router-isp, switch-l2-24, switch-l3-24, firewall-ngfw, ap-enterprise, server-dhcp, server-dns, server-web, pc-desktop, gpon-olt, gpon-splitter, gpon-onu'}`,
          `Allowed cableType values: cat6-straight, fiber-smf, pon-feeder, pon-distribution, pon-drop, serial, wireless.`,
          `User design request: ${prompt}`,
        ].join('\n\n'),
        config: {
          systemInstruction:
            'You are a senior network architect. Produce clean, valid IPv4 addressing plans and practical topologies using only the allowed modelId and cableType strings. Keep device count between 3 and 10 nodes with non-overlapping canvas coordinates between x=120..960 and y=120..560.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              projectName: { type: Type.STRING },
              summary: { type: Type.STRING },
              devices: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    hostname: { type: Type.STRING },
                    modelId: { type: Type.STRING },
                    role: { type: Type.STRING },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    primaryIp: { type: Type.STRING },
                    subnetMask: { type: Type.STRING },
                  },
                },
              },
              connections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sourceHostname: { type: Type.STRING },
                    targetHostname: { type: Type.STRING },
                    cableType: { type: Type.STRING },
                  },
                },
              },
              vlans: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.INTEGER },
                    name: { type: Type.STRING },
                  },
                },
              },
              configNotes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Upstream AI model returned an empty proposal.' });
        return;
      }

      const proposal = JSON.parse(rawText) as Record<string, unknown>;
      res.json({ proposal });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `AI design request failed: ${err.message}`
            : 'AI design request failed.',
      });
    }
  });

  app.post('/api/ai/troubleshoot', async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'AI Troubleshooting Assistant is not configured. Set GEMINI_API_KEY on the server (Settings > Secrets) to enable live diagnostics.',
      });
      return;
    }

    const body = req.body as {
      question?: unknown;
      topologySnapshot?: unknown;
    };
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    const topologySnapshot =
      typeof body?.topologySnapshot === 'string' ? body.topologySnapshot.slice(0, 8000) : '';

    if (question.length < 4 || question.length > 2000) {
      res.status(400).json({
        error: 'Please enter a diagnostic question between 4 and 2000 characters.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: AI_MODEL,
        contents: [
          `Analyze the current NetVerse Lab topology state, faults, interfaces, routes, and recent simulation events to diagnose the user issue.`,
          `Question: ${question}`,
          `Live Topology & Simulation Snapshot:\n${topologySnapshot || 'No active topology loaded.'}`,
        ].join('\n\n'),
        config: {
          systemInstruction:
            'You are a network troubleshooting engineer. Base every finding strictly on the supplied topology snapshot, active faults, interfaces, routing tables, and simulation output. Do not invent devices that are not in the snapshot.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              probableCauses: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              affectedDevices: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedFixes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              verificationSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Upstream AI model returned an empty diagnostic.' });
        return;
      }

      const analysis = JSON.parse(rawText) as Record<string, unknown>;
      res.json({ analysis });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `AI troubleshooting request failed: ${err.message}`
            : 'AI troubleshooting request failed.',
      });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';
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
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NetVerse Lab server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
