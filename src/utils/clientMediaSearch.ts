import type {MediaCategory, MediaSearchResult} from '../types/review';

function stripHtml(input: string): string {
  return input.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function fetchJsonSafe(url: string, signal?: AbortSignal): Promise<any | null> {
  try {
    const res = await fetch(url, {signal});
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function searchWikipediaClient(
  q: string,
  category: MediaCategory,
  signal?: AbortSignal,
): Promise<MediaSearchResult[]> {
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
              ? 'tienda comercio electronico'
              : 'sitio web plataforma';

  const url = `https://es.wikipedia.org/w/api.php?action=query&origin=*&generator=search&gsrsearch=${encodeURIComponent(`${q} ${hint}`)}&gsrlimit=5&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=2&pithumbsize=320&format=json`;
  const data = await fetchJsonSafe(url, signal);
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
    .slice(0, 5)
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
        summary: String(p?.extract || '').slice(0, 500),
      };
    });
}

async function searchTvMazeClient(
  q: string,
  signal?: AbortSignal,
): Promise<MediaSearchResult[]> {
  const url = `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`;
  const data = await fetchJsonSafe(url, signal);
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
      summary: stripHtml(String(show?.summary || '')).slice(0, 500),
    };
  });
}

async function searchOpenLibraryClient(
  q: string,
  signal?: AbortSignal,
): Promise<MediaSearchResult[]> {
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=6&fields=key,title,author_name,first_publish_year,cover_i,subject,publisher`;
  const data = await fetchJsonSafe(url, signal);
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

export async function searchMediaDirectClient(
  q: string,
  category: MediaCategory,
  signal?: AbortSignal,
): Promise<MediaSearchResult[]> {
  const trimmed = q.trim();
  if (trimmed.length < 2) return [];

  let combined: MediaSearchResult[] = [];
  if (category === 'Serie') {
    const [tv, wiki] = await Promise.all([
      searchTvMazeClient(trimmed, signal),
      searchWikipediaClient(trimmed, 'Serie', signal),
    ]);
    combined = [...tv, ...wiki];
  } else if (category === 'Libro') {
    const [books, wiki] = await Promise.all([
      searchOpenLibraryClient(trimmed, signal),
      searchWikipediaClient(trimmed, 'Libro', signal),
    ]);
    combined = [...books, ...wiki];
  } else if (category === 'Página Web' || category === 'Tienda') {
    combined = await searchWikipediaClient(trimmed, category, signal);
    const cleanDomain = trimmed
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
    combined = await searchWikipediaClient(trimmed, category, signal);
  }

  const dedup = new Map<string, MediaSearchResult>();
  for (const item of combined) {
    if (!item.title) continue;
    const key = `${item.category}::${item.title.toLowerCase().trim()}`;
    if (!dedup.has(key)) dedup.set(key, item);
  }
  return Array.from(dedup.values()).slice(0, 10);
}
