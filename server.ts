import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  app.post('/api/generate-opinion', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({error: 'Prompt is required'});
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({error: 'GEMINI_API_KEY is not configured'});
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: prompt.slice(0, 24000),
        system_instruction:
          'Eres el analista principal de Cisteks Studio Analysis. Responde en español en máximo 2 párrafos bien estructurados, directos y objetivos, sin viñetas ni markdown excesivo.',
        store: false,
      });

      const text = interaction.output_text?.trim() || '';
      if (!text) {
        res.status(502).json({error: 'Empty response from Gemini'});
        return;
      }

      res.json({text});
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error generating opinion';
      res.status(500).json({error: message});
    }
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cisteks Studio Analysis server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
