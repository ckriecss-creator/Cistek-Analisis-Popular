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

type ServerMediaCategory =
  | 'Videojuego'
  | 'Película'
  | 'Serie'
  | 'Libro'
  | 'Página Web'
  | 'Tienda';

interface ServerMediaResult {
  externalId: string;
  source:
    | 'steam'
    | 'tvmaze'
    | 'imdb'
    | 'openlibrary'
    | 'wikipedia'
    | 'ai_search';
  title: string;
  category: ServerMediaCategory;
  platform: string;
  genre: string;
  releaseYear: string;
  coverImage: string;
  summary: string;
}

function stripHtmlTags(input: string): string {
  return input.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = 3500,
  headers: Record<string, string> = {},
): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'CisteksStudioAnalysis/2.0',
        Accept: 'application/json',
        ...headers,
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function searchSteamGames(q: string): Promise<ServerMediaResult[]> {
  const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(q)}&l=spanish&cc=US`;
  const data = await fetchJsonWithTimeout(url, 3500);
  const items = Array.isArray(data?.items) ? data.items : [];
  return items.slice(0, 6).map((item: any) => {
    const platList: string[] = [];
    if (item?.platforms?.windows) platList.push('PC (Steam)');
    if (item?.platforms?.mac) platList.push('Mac');
    if (item?.platforms?.linux) platList.push('Linux');
    return {
      externalId: `steam_${item.id}`,
      source: 'steam' as const,
      title: String(item.name || '').trim(),
      category: 'Videojuego' as const,
      platform: platList.join(', ') || 'PC (Steam)',
      genre: '',
      releaseYear: '',
      coverImage: String(item.tiny_image || ''),
      summary: '',
    };
  });
}

async function searchTvMazeSeries(q: string): Promise<ServerMediaResult[]> {
  const url = `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`;
  const data = await fetchJsonWithTimeout(url, 3500);
  if (!Array.isArray(data)) return [];
  return data.slice(0, 6).map((entry: any) => {
    const show = entry?.show || {};
    const network =
      show?.webChannel?.name || show?.network?.name || 'Streaming / TV';
    const genres = Array.isArray(show?.genres) ? show.genres.join(', ') : '';
    const year =
      typeof show?.premiered === 'string' ? show.premiered.slice(0, 4) : '';
    return {
      externalId: `tvmaze_${show.id}`,
      source: 'tvmaze' as const,
      title: String(show.name || '').trim(),
      category: 'Serie' as const,
      platform: String(network),
      genre: genres,
      releaseYear: year,
      coverImage: String(show?.image?.medium || show?.image?.original || ''),
      summary: stripHtmlTags(String(show?.summary || '')).slice(0, 600),
    };
  });
}

async function searchImdbSuggest(
  q: string,
  targetCategory: 'Película' | 'Serie' | 'Videojuego' | 'ALL',
): Promise<ServerMediaResult[]> {
  const cleaned = q
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
  if (!cleaned) return [];
  const firstChar = cleaned[0];
  const url = `https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encodeURIComponent(q.trim())}.json`;
  const data = await fetchJsonWithTimeout(url, 3500);
  const rows = Array.isArray(data?.d) ? data.d : [];

  const results: ServerMediaResult[] = [];
  for (const row of rows) {
    const qid = String(row?.qid || '');
    let cat: 'Videojuego' | 'Película' | 'Serie' | null = null;
    if (qid === 'movie' || qid === 'tvMovie') cat = 'Película';
    else if (qid === 'tvSeries' || qid === 'tvMiniSeries') cat = 'Serie';
    else if (qid === 'videoGame') cat = 'Videojuego';

    if (!cat) continue;
    if (targetCategory !== 'ALL' && cat !== targetCategory) continue;

    results.push({
      externalId: `imdb_${row.id}`,
      source: 'imdb',
      title: String(row.l || '').trim(),
      category: cat,
      platform:
        cat === 'Película'
          ? 'Cine / Streaming'
          : cat === 'Serie'
            ? 'TV / Streaming'
            : 'Consola / PC',
      genre: '',
      releaseYear: row.y ? String(row.y) : '',
      coverImage: String(row?.i?.imageUrl || ''),
      summary: row.s ? `Reparto / Claves: ${String(row.s)}` : '',
    });
    if (results.length >= 6) break;
  }
  return results;
}

async function searchOpenLibraryBooks(q: string): Promise<ServerMediaResult[]> {
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=6&fields=key,title,author_name,first_publish_year,cover_i,subject,publisher`;
  const data = await fetchJsonWithTimeout(url, 3800);
  const docs = Array.isArray(data?.docs) ? data.docs : [];
  return docs
    .filter((d: any) => d?.title)
    .slice(0, 6)
    .map((d: any) => {
      const authors = Array.isArray(d.author_name)
        ? d.author_name.slice(0, 2).join(', ')
        : '';
      const subjects = Array.isArray(d.subject)
        ? d.subject.slice(0, 2).join(', ')
        : '';
      const publisher = Array.isArray(d.publisher)
        ? String(d.publisher[0] || '')
        : '';
      const coverId = Number(d.cover_i);
      return {
        externalId: `ol_${String(d.key || d.title).replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        source: 'openlibrary' as const,
        title: String(d.title || '').trim(),
        category: 'Libro' as const,
        platform: publisher || 'Libro Impreso / Digital',
        genre: [authors, subjects].filter(Boolean).join(' · ').slice(0, 140),
        releaseYear: d.first_publish_year ? String(d.first_publish_year) : '',
        coverImage:
          Number.isFinite(coverId) && coverId > 0
            ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`
            : '',
        summary: authors
          ? `Autor: ${authors}${subjects ? ` • Temas: ${subjects}` : ''}`
          : '',
      };
    });
}

async function searchWikipediaMedia(
  q: string,
  category: ServerMediaCategory,
): Promise<ServerMediaResult[]> {
  const hint =
    category === 'Videojuego'
      ? 'videojuego'
      : category === 'Película'
        ? 'pelicula'
        : category === 'Serie'
          ? 'serie de television'
          : category === 'Libro'
            ? 'libro novela'
            : category === 'Tienda'
              ? 'comercio electronico tienda'
              : 'sitio web plataforma';
  const url = `https://es.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(`${q} ${hint}`)}&gsrlimit=4&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=2&pithumbsize=320&format=json`;
  const data = await fetchJsonWithTimeout(url, 3500);
  const pagesObj = data?.query?.pages;
  if (!pagesObj || typeof pagesObj !== 'object') return [];

  const pages = Object.values(pagesObj) as any[];
  return pages
    .filter(
      (p) =>
        p?.title &&
        !String(p.title).toLowerCase().includes('(desambiguación)') &&
        !String(p.title).toLowerCase().startsWith('anexo:'),
    )
    .slice(0, 4)
    .map((p) => {
      const cleanTitle = String(p.title)
        .replace(
          /\s*\((videojuego|película|serie de televisión|serie|novela|libro|sitio web|empresa)\)\s*$/i,
          '',
        )
        .trim();
      const defaultPlatform =
        category === 'Videojuego'
          ? 'Multiplataforma / Consola / PC'
          : category === 'Película'
            ? 'Cine / Streaming'
            : category === 'Serie'
              ? 'Streaming / TV'
              : category === 'Libro'
                ? 'Libro / Editorial'
                : category === 'Tienda'
                  ? 'Tienda Online / Física'
                  : 'Web / Navegador';
      return {
        externalId: `wiki_${p.pageid}`,
        source: 'wikipedia' as const,
        title: cleanTitle,
        category,
        platform: defaultPlatform,
        genre: '',
        releaseYear: '',
        coverImage: String(p?.thumbnail?.source || ''),
        summary: String(p?.extract || '').slice(0, 550),
      };
    });
}

async function searchWithGeminiGrounding(
  q: string,
  category: ServerMediaCategory | 'ALL',
): Promise<ServerMediaResult[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return [];
  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    });
    const catHint =
      category === 'ALL'
        ? 'videojuegos, películas, series, libros, páginas web o tiendas'
        : category === 'Videojuego'
          ? 'videojuegos'
          : category === 'Película'
            ? 'películas'
            : category === 'Serie'
              ? 'series'
              : category === 'Libro'
                ? 'libros'
                : category === 'Tienda'
                  ? 'tiendas físicas o en línea'
                  : 'páginas web o plataformas digitales';

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Busca en internet obras, sitios o tiendas reales (${catHint}) que coincidan con "${q}". Devuelve EXCLUSIVAMENTE un arreglo JSON válido (máximo 4 elementos, sin texto adicional) donde cada objeto tenga: title (nombre oficial), category ("Videojuego" | "Película" | "Serie" | "Libro" | "Página Web" | "Tienda"), platform (plataforma, editorial, dominio web o ubicación), genre (género, categoría o estudio/autor), releaseYear (año en 4 dígitos o vacío), summary (resumen breve en español de 1 oración).`,
      tools: [{type: 'google_search'}],
      store: false,
    });

    const raw = interaction.output_text?.trim() || '';
    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) return [];
    const parsed = JSON.parse(match[0]);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.title === 'string' && item.title.trim())
      .slice(0, 4)
      .map((item, idx) => {
        const cat: ServerMediaCategory =
          item.category === 'Película' ||
          item.category === 'Serie' ||
          item.category === 'Libro' ||
          item.category === 'Página Web' ||
          item.category === 'Tienda'
            ? item.category
            : category === 'ALL'
              ? 'Videojuego'
              : category;
        return {
          externalId: `ai_${Date.now()}_${idx}`,
          source: 'ai_search' as const,
          title: String(item.title).trim(),
          category: cat,
          platform: String(item.platform || '').slice(0, 140),
          genre: String(item.genre || '').slice(0, 140),
          releaseYear: String(item.releaseYear || '').slice(0, 10),
          coverImage: '',
          summary: String(item.summary || '').slice(0, 500),
        };
      });
  } catch {
    return [];
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  app.get('/api/search-media', async (req, res) => {
    const q = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
    const rawCat =
      typeof req.query?.category === 'string' ? req.query.category : 'Videojuego';
    const category: ServerMediaCategory | 'ALL' =
      rawCat === 'Película' ||
      rawCat === 'Serie' ||
      rawCat === 'Libro' ||
      rawCat === 'Página Web' ||
      rawCat === 'Tienda' ||
      rawCat === 'ALL'
        ? rawCat
        : 'Videojuego';
    const deep = req.query?.deep === '1';

    if (q.length < 2) {
      res.json({results: []});
      return;
    }

    try {
      let combined: ServerMediaResult[] = [];

      if (category === 'Videojuego') {
        const [steam, wiki, imdb] = await Promise.all([
          searchSteamGames(q),
          searchWikipediaMedia(q, 'Videojuego'),
          searchImdbSuggest(q, 'Videojuego'),
        ]);
        combined = [...steam, ...imdb, ...wiki];
      } else if (category === 'Película') {
        const [imdb, wiki] = await Promise.all([
          searchImdbSuggest(q, 'Película'),
          searchWikipediaMedia(q, 'Película'),
        ]);
        combined = [...imdb, ...wiki];
      } else if (category === 'Serie') {
        const [tvmaze, imdb] = await Promise.all([
          searchTvMazeSeries(q),
          searchImdbSuggest(q, 'Serie'),
        ]);
        combined = [...tvmaze, ...imdb];
      } else if (category === 'Libro') {
        const [books, wiki] = await Promise.all([
          searchOpenLibraryBooks(q),
          searchWikipediaMedia(q, 'Libro'),
        ]);
        combined = [...books, ...wiki];
      } else if (category === 'Página Web' || category === 'Tienda') {
        const wiki = await searchWikipediaMedia(q, category);
        combined = [...wiki];
        // Si el usuario escribe un dominio web directo (ej. amazon.com, github.com)
        const cleanDomain = q
          .replace(/^https?:\/\//i, '')
          .replace(/^www\./i, '')
          .split('/')[0]
          .trim();
        if (/^[a-zA-Z0-9-]+\.[a-zA-Z]{2,}$/.test(cleanDomain)) {
          combined.unshift({
            externalId: `web_${cleanDomain.toLowerCase()}`,
            source: 'ai_search',
            title: cleanDomain,
            category,
            platform: `https://${cleanDomain}`,
            genre: category === 'Tienda' ? 'Tienda Online' : 'Sitio Web',
            releaseYear: '',
            coverImage: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanDomain)}&sz=128`,
            summary: `${category} oficial en https://${cleanDomain}`,
          });
        }
      } else {
        const [steam, tvmaze, imdb, books] = await Promise.all([
          searchSteamGames(q),
          searchTvMazeSeries(q),
          searchImdbSuggest(q, 'ALL'),
          searchOpenLibraryBooks(q),
        ]);
        combined = [...steam, ...tvmaze, ...imdb, ...books];
      }

      // Deduplicar por título normalizado + categoría conservando el más completo
      const dedup = new Map<string, ServerMediaResult>();
      for (const item of combined) {
        if (!item.title) continue;
        const key = `${item.category}::${item.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()}`;
        const prev = dedup.get(key);
        if (!prev) {
          dedup.set(key, item);
        } else {
          dedup.set(key, {
            ...prev,
            coverImage: prev.coverImage || item.coverImage,
            genre: prev.genre || item.genre,
            platform: prev.platform || item.platform,
            releaseYear: prev.releaseYear || item.releaseYear,
            summary: prev.summary || item.summary,
          });
        }
      }

      let results = Array.from(dedup.values()).slice(0, 10);

      if ((results.length === 0 || deep) && process.env.GEMINI_API_KEY) {
        const aiResults = await searchWithGeminiGrounding(q, category);
        for (const item of aiResults) {
          const key = `${item.category}::${item.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()}`;
          if (!dedup.has(key)) {
            dedup.set(key, item);
          }
        }
        results = Array.from(dedup.values()).slice(0, 12);
      }

      res.json({results});
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Error searching media';
      res.status(500).json({error: message, results: []});
    }
  });

  app.get('/api/media-details', async (req, res) => {
    const externalId =
      typeof req.query?.externalId === 'string' ? req.query.externalId : '';
    if (!externalId.startsWith('steam_')) {
      res.json({details: null});
      return;
    }
    const appId = externalId.replace('steam_', '').replace(/[^0-9]/g, '');
    if (!appId) {
      res.json({details: null});
      return;
    }
    const data = await fetchJsonWithTimeout(
      `https://store.steampowered.com/api/appdetails?appids=${appId}&l=spanish`,
      4000,
    );
    const appData = data?.[appId]?.success ? data[appId].data : null;
    if (!appData) {
      res.json({details: null});
      return;
    }
    const genres = Array.isArray(appData.genres)
      ? appData.genres.map((g: any) => g.description).filter(Boolean).join(', ')
      : '';
    const devs = Array.isArray(appData.developers)
      ? appData.developers.slice(0, 2).join(', ')
      : '';
    const yearMatch = String(appData?.release_date?.date || '').match(/\b(19|20)\d{2}\b/);
    res.json({
      details: {
        genre: [genres, devs].filter(Boolean).join(' · ').slice(0, 150),
        coverImage: String(appData.header_image || ''),
        releaseYear: yearMatch ? yearMatch[0] : '',
        summary: stripHtmlTags(String(appData.short_description || '')).slice(0, 800),
      },
    });
  });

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

  app.get('/manifest.webmanifest', (_req, res) => {
    const distManifest = path.resolve(__dirname, 'dist', 'manifest.webmanifest');
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    if (fs.existsSync(distManifest)) {
      res.sendFile(distManifest);
      return;
    }
    res.json({
      id: '/',
      name: 'Cisteks Studio Analysis',
      short_name: 'Cisteks',
      description:
        'Análisis por puntos de videojuegos, cine, series, libros, páginas web y tiendas con bitácora, servidor comunitario y sincronización en la nube.',
      theme_color: '#171a21',
      background_color: '#1b2838',
      display: 'standalone',
      start_url: '/',
      scope: '/',
      orientation: 'portrait-primary',
      icons: [
        {src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
        {src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
        {
          src: '/pwa-maskable-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    });
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'disable-hmr-websocket-client',
          enforce: 'post',
          transform(code, id) {
            if (
              id.includes('vite/dist/client/client') ||
              id.includes('@vite/client')
            ) {
              const patched = code.replace(
                /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                'const transport = normalizeModuleRunnerTransport({ connect() {}, disconnect() {}, send() {} });',
              );
              if (patched !== code) {
                return {code: patched, map: null};
              }
            }
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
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
