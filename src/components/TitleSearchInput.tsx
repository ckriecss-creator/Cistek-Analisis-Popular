import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  CommunityWorkAggregate,
  MediaCategory,
  MediaSearchResult,
} from '../types/review';
import {buildWorkKey, getCategoryEmoji} from '../utils/reviewEngine';
import {searchMediaDirectClient} from '../utils/clientMediaSearch';

interface TitleSearchInputProps {
  value: string;
  category: MediaCategory;
  linkedProfileId?: string;
  linkedCoverImage?: string;
  linkedReleaseYear?: string;
  communityWorks: CommunityWorkAggregate[];
  onChangeTitle: (nextTitle: string) => void;
  onBlurTitle: () => void;
  onSelectWork: (item: MediaSearchResult) => void;
  onUnlinkProfile: () => void;
  onOpenCommunityProfile: () => void;
}

const SOURCE_LABELS: Record<MediaSearchResult['source'], string> = {
  community: 'Perfil Comunidad',
  steam: 'Steam',
  tvmaze: 'TVMaze',
  imdb: 'IMDb',
  openlibrary: 'OpenLibrary',
  wikipedia: 'Wikipedia',
  ai_search: 'Web IA',
};

const CATEGORY_PLACEHOLDERS: Record<MediaCategory, string> = {
  Videojuego: 'Ej. Elden Ring, Hollow Knight, Hades II...',
  Película: 'Ej. Dune: Parte Dos, Interstellar, Parasite...',
  Serie: 'Ej. Severance, Breaking Bad, Arcane...',
  Libro: 'Ej. El Imperio Final, Dune, 1984...',
  'Página Web': 'Ej. Wikipedia, Notion, GitHub, Reddit...',
  Tienda: 'Ej. Amazon, Mercado Libre, Steam Store, AliExpress...',
};

export const TitleSearchInput: React.FC<TitleSearchInputProps> = ({
  value,
  category,
  linkedProfileId,
  linkedCoverImage,
  linkedReleaseYear,
  communityWorks,
  onChangeTitle,
  onBlurTitle,
  onSelectWork,
  onUnlinkProfile,
  onOpenCommunityProfile,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deepLoading, setDeepLoading] = useState(false);
  const [internetResults, setInternetResults] = useState<MediaSearchResult[]>([]);
  const [lastSearchedKey, setLastSearchedKey] = useState('');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const skipNextFetchRef = useRef(false);

  // Coincidencias instantáneas con perfiles ya creados en el Servidor Comunitario
  const localCommunityMatches = useMemo<MediaSearchResult[]>(() => {
    const q = value.trim().toLowerCase();
    if (q.length < 2) return [];
    return communityWorks
      .filter((w) => {
        const titleLower = w.title.toLowerCase();
        return titleLower.includes(q);
      })
      .slice(0, 4)
      .map((w) => ({
        externalId: w.workProfileId,
        source: 'community' as const,
        title: w.title,
        category: w.category,
        platform: w.platform,
        genre: w.genre,
        releaseYear: w.releaseYear,
        coverImage: w.coverImage,
        summary: w.summary,
        workProfileId: w.workProfileId,
        workKey: w.workKey,
        existingAverageScore10: w.averageScore10,
        existingReviewsCount: w.posts.length,
      }));
  }, [value, communityWorks]);

  // Cerrar dropdown al hacer clic fuera
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Búsqueda automática en internet con debounce al escribir en Ficha Técnica
  useEffect(() => {
    const q = value.trim();
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    if (!isOpen || q.length < 2) {
      if (q.length < 2) {
        setInternetResults([]);
        setLastSearchedKey('');
      }
      return;
    }

    const searchKey = `${category}::${q.toLowerCase()}`;
    if (searchKey === lastSearchedKey) return;

    const timer = setTimeout(async () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      try {
        let rows: MediaSearchResult[] = [];
        try {
          const res = await fetch(
            `/api/search-media?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}`,
            {signal: controller.signal},
          );
          const contentType = res.headers.get('content-type') || '';
          if (res.ok && contentType.includes('application/json')) {
            const data = await res.json();
            rows = Array.isArray(data?.results) ? data.results : [];
          } else {
            rows = await searchMediaDirectClient(q, category, controller.signal);
          }
        } catch (innerErr) {
          if ((innerErr as Error)?.name === 'AbortError') throw innerErr;
          rows = await searchMediaDirectClient(q, category, controller.signal);
        }
        setInternetResults(rows);
        setLastSearchedKey(searchKey);
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setInternetResults([]);
        }
      } finally {
        setLoading(false);
      }
    }, 360);

    return () => clearTimeout(timer);
  }, [value, category, isOpen, lastSearchedKey]);

  const handleDeepSearch = async () => {
    const q = value.trim();
    if (q.length < 2 || deepLoading) return;
    setIsOpen(true);
    setDeepLoading(true);
    try {
      let rows: MediaSearchResult[] = [];
      try {
        const res = await fetch(
          `/api/search-media?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}&deep=1`,
        );
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          rows = Array.isArray(data?.results) ? data.results : [];
        } else {
          rows = await searchMediaDirectClient(q, category);
        }
      } catch {
        rows = await searchMediaDirectClient(q, category);
      }
      setInternetResults(rows);
      setLastSearchedKey(`${category}::${q.toLowerCase()}`);
    } catch {
      // ignore
    } finally {
      setDeepLoading(false);
    }
  };

  // Combinar perfiles existentes de comunidad + resultados frescos de internet
  const combinedResults = useMemo(() => {
    const seenKeys = new Set<string>();
    const list: MediaSearchResult[] = [];

    for (const item of localCommunityMatches) {
      const k = item.workKey || buildWorkKey(item.title, item.category);
      if (!seenKeys.has(k)) {
        seenKeys.add(k);
        list.push(item);
      }
    }

    for (const item of internetResults) {
      const k = buildWorkKey(item.title, item.category);
      if (!seenKeys.has(k)) {
        seenKeys.add(k);
        const existingMatch = communityWorks.find((w) => w.workKey === k);
        list.push(
          existingMatch
            ? {
                ...item,
                workProfileId: existingMatch.workProfileId,
                workKey: existingMatch.workKey,
                existingAverageScore10: existingMatch.averageScore10,
                existingReviewsCount: existingMatch.posts.length,
              }
            : item,
        );
      }
    }

    return list;
  }, [localCommunityMatches, internetResults, communityWorks]);

  const handleChooseResult = (item: MediaSearchResult) => {
    skipNextFetchRef.current = true;
    setIsOpen(false);
    onSelectWork(item);
  };

  const showDropdown = isOpen && value.trim().length >= 2;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          type="text"
          id="workTitle"
          value={value}
          onFocus={() => {
            if (value.trim().length >= 2) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setIsOpen(false);
          }}
          onChange={(e) => {
            const nextVal = e.target.value;
            onChangeTitle(nextVal);
            if (nextVal.trim().length >= 2) {
              setIsOpen(true);
            } else {
              setIsOpen(false);
            }
          }}
          onBlur={onBlurTitle}
          placeholder={
            CATEGORY_PLACEHOLDERS[category] ||
            'Escribe un título, libro, tienda o página web...'
          }
          autoComplete="off"
          className="w-full bg-[#101822] border border-steam-cardLight focus:border-steam-blue rounded pl-3.5 pr-16 py-2.5 text-sm text-white placeholder-steam-muted/50 focus:outline-none transition"
        />

        <div className="absolute right-2 flex items-center gap-1">
          {(loading || deepLoading) && (
            <Loader2 className="w-4 h-4 text-steam-blue animate-spin" />
          )}
          <button
            type="button"
            onClick={() => {
              if (!isOpen && value.trim().length >= 2) {
                setIsOpen(true);
              }
              handleDeepSearch();
            }}
            title="Buscar en Internet y Comunidad para vincular perfil"
            className="p-1.5 rounded bg-steam-card hover:bg-steam-blue/25 text-steam-blue border border-white/10 transition cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Lista desplegable de coincidencias en Comunidad + Internet */}
      {showDropdown && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-steam-topbar border border-steam-blue/50 rounded-xl shadow-2xl overflow-hidden max-h-80 flex flex-col">
          <div className="px-3 py-2 bg-[#101822] border-b border-white/10 flex items-center justify-between text-[11px] text-steam-muted">
            <span className="flex items-center gap-1.5 font-bold text-steam-blue">
              <Globe className="w-3.5 h-3.5" />
              Resultados en Comunidad e Internet ({category})
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-steam-muted hover:text-white p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-y-auto divide-y divide-white/5">
            {combinedResults.length === 0 ? (
              <div className="p-4 text-center text-xs text-steam-muted space-y-2">
                <div>
                  {loading || deepLoading
                    ? 'Buscando en internet y comunidad...'
                    : `No se encontraron coincidencias rápidas para "${value.trim()}".`}
                </div>
              </div>
            ) : (
              combinedResults.map((item, idx) => {
                const isCommunityProfile = Boolean(item.workProfileId);
                return (
                  <button
                    key={`${item.source}_${item.externalId}_${idx}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleChooseResult(item);
                    }}
                    className="w-full text-left px-3 py-2.5 hover:bg-steam-cardLight/60 transition flex items-center gap-3 cursor-pointer"
                  >
                    {item.coverImage ? (
                      <img
                        src={item.coverImage}
                        alt={item.title}
                        className="w-10 h-12 object-cover rounded border border-white/10 shrink-0 bg-[#101822]"
                      />
                    ) : (
                      <div className="w-10 h-12 rounded bg-[#101822] border border-white/10 flex items-center justify-center text-lg shrink-0">
                        {getCategoryEmoji(item.category)}
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-white truncate">
                          {item.title}
                        </span>
                        {item.releaseYear && (
                          <span className="text-[10px] font-semibold text-steam-muted">
                            ({item.releaseYear})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                        <span className="px-1.5 py-0.5 rounded bg-steam-card text-steam-blue font-bold">
                          {item.category}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#101822] text-steam-muted border border-white/10 font-semibold">
                          {SOURCE_LABELS[item.source]}
                        </span>
                        {isCommunityProfile && (
                          <span className="px-1.5 py-0.5 rounded bg-steam-posBg/40 text-steam-pos border border-steam-pos/30 font-bold flex items-center gap-1">
                            <Users className="w-2.5 h-2.5" />
                            En Comunidad
                            {typeof item.existingReviewsCount === 'number' &&
                            item.existingReviewsCount > 0
                              ? ` · ${item.existingReviewsCount} reseñas`
                              : ''}
                            {typeof item.existingAverageScore10 === 'number'
                              ? ` (${item.existingAverageScore10.toFixed(1)}/10)`
                              : ''}
                          </span>
                        )}
                      </div>

                      {(item.platform || item.genre) && (
                        <div className="text-[11px] text-steam-muted truncate">
                          {[item.platform, item.genre]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="px-3 py-2 bg-[#101822] border-t border-white/10 flex items-center justify-between gap-2">
            <span className="text-[10px] text-steam-muted">
              Al elegir, se crea o vincula su perfil en Comunidad.
            </span>
            <button
              type="button"
              disabled={deepLoading || value.trim().length < 2}
              onMouseDown={(e) => {
                e.preventDefault();
                handleDeepSearch();
              }}
              className="px-2.5 py-1 rounded bg-steam-blue/15 hover:bg-steam-blue text-steam-blue hover:text-steam-topbar text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 transition cursor-pointer shrink-0 disabled:opacity-50"
            >
              <Sparkles className="w-3 h-3" />
              <span>{deepLoading ? 'Buscando...' : 'Buscar con IA Web'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Indicador de perfil vinculado en Comunidad */}
      {linkedProfileId && (
        <div className="mt-2 flex items-center justify-between gap-2 bg-[#101822]/90 border border-steam-pos/35 rounded-lg px-2.5 py-1.5 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            {linkedCoverImage ? (
              <img
                src={linkedCoverImage}
                alt={value}
                className="w-6 h-7 rounded object-cover border border-white/10 shrink-0"
              />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-steam-pos shrink-0" />
            )}
            <span className="text-steam-pos font-bold truncate">
              Perfil vinculado{linkedReleaseYear ? ` (${linkedReleaseYear})` : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenCommunityProfile}
              className="text-steam-blue hover:underline font-semibold flex items-center gap-0.5 cursor-pointer"
            >
              <span>Ver perfil</span>
              <ExternalLink className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onUnlinkProfile}
              title="Desvincular perfil de comunidad"
              className="p-0.5 text-steam-muted hover:text-steam-neg transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
