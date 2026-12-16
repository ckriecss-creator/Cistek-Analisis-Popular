import React, {useEffect, useMemo, useState} from 'react';
import type {User} from 'firebase/auth';
import {
  Award,
  ChevronDown,
  ChevronUp,
  Globe,
  LogIn,
  PenTool,
  Search,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  CommunityPost,
  CommunityWorkAggregate,
  MediaCategory,
  WorkProfile,
} from '../types/review';
import {
  aggregateCommunityWorks,
  getCategoryEmoji,
} from '../utils/reviewEngine';

interface CommunityServerModalProps {
  isOpen: boolean;
  user: User | null;
  posts: CommunityPost[];
  workProfiles: WorkProfile[];
  initialWorkKey?: string | null;
  publishing: boolean;
  canPublishActiveTab: boolean;
  activeTabTitle: string;
  onClose: () => void;
  onPublishActiveTab: () => void;
  onDeletePost: (postId: string) => void;
  onAnalyzeWork: (work: CommunityWorkAggregate) => void;
  onSignInGoogle: () => void;
}

export const CommunityServerModal: React.FC<CommunityServerModalProps> = ({
  isOpen,
  user,
  posts,
  workProfiles,
  initialWorkKey,
  publishing,
  canPublishActiveTab,
  activeTabTitle,
  onClose,
  onPublishActiveTab,
  onDeletePost,
  onAnalyzeWork,
  onSignInGoogle,
}) => {
  const [viewMode, setViewMode] = useState<'ranking' | 'feed'>('ranking');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | MediaCategory>(
    'ALL',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedWorkKey, setExpandedWorkKey] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialWorkKey) {
      setViewMode('ranking');
      setExpandedWorkKey(initialWorkKey);
    }
  }, [isOpen, initialWorkKey]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const hay =
        `${p.title} ${p.authorName} ${p.platform} ${p.genre}`.toLowerCase();
      return hay.includes(q);
    });
  }, [posts, categoryFilter, searchQuery]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workProfiles.filter((wp) => {
      if (categoryFilter !== 'ALL' && wp.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const hay =
        `${wp.title} ${wp.platform} ${wp.genre} ${wp.releaseYear}`.toLowerCase();
      return hay.includes(q);
    });
  }, [workProfiles, categoryFilter, searchQuery]);

  const aggregatedWorks = useMemo(
    () => aggregateCommunityWorks(filteredPosts, filteredProfiles),
    [filteredPosts, filteredProfiles],
  );

  if (!isOpen) return null;

  const podiumWorks = aggregatedWorks.slice(0, 3);
  const restWorks = aggregatedWorks.slice(3);

  const PODIUM_STYLES = [
    {
      label: 'Primero',
      rankText: '#1',
      border: 'border-amber-400/70',
      bg: 'bg-gradient-to-br from-amber-500/20 via-steam-card to-[#101822]',
      badge: 'bg-amber-400 text-[#12151a]',
      icon: '🥇',
    },
    {
      label: 'Segundo',
      rankText: '#2',
      border: 'border-slate-300/60',
      bg: 'bg-gradient-to-br from-slate-300/15 via-steam-card to-[#101822]',
      badge: 'bg-slate-200 text-[#12151a]',
      icon: '🥈',
    },
    {
      label: 'Tercero',
      rankText: '#3',
      border: 'border-orange-400/60',
      bg: 'bg-gradient-to-br from-orange-500/15 via-steam-card to-[#101822]',
      badge: 'bg-orange-400 text-[#12151a]',
      icon: '🥉',
    },
  ] as const;

  const renderWorkExpandedBody = (work: CommunityWorkAggregate) => (
    <div className="border-t border-white/10 bg-[#101822]/85 p-4 space-y-3">
      {/* Ficha del Perfil de la Obra */}
      <div className="bg-steam-topbar/80 border border-steam-blue/25 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          {(work.platform || work.genre) && (
            <div className="text-[11px] text-steam-blue font-semibold">
              {[work.platform, work.genre].filter(Boolean).join(' • ')}
            </div>
          )}
          {work.summary && (
            <p className="text-xs text-steam-text/90 leading-relaxed line-clamp-3">
              {work.summary}
            </p>
          )}
          {!work.summary && !work.platform && !work.genre && (
            <p className="text-xs text-steam-muted">
              Perfil oficial de la comunidad para agrupar todas las
              calificaciones de &quot;{work.title}&quot;.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => onAnalyzeWork(work)}
          className="btn-steam-blue px-3.5 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 shrink-0 shadow cursor-pointer"
        >
          <PenTool className="w-3.5 h-3.5" />
          <span>Calificar esta Obra</span>
        </button>
      </div>

      {work.posts.length === 0 ? (
        <div className="text-center py-6 px-3 rounded-lg border border-dashed border-white/10 text-xs text-steam-muted">
          Perfil creado y listo. Aún no hay reseñas publicadas aquí — pulsa
          &quot;Calificar esta Obra&quot; para ser el primero en sumar puntos.
        </div>
      ) : (
        work.posts.map((post) => (
          <CommunityPostCard
            key={post.id}
            post={post}
            isAuthor={Boolean(user && user.uid === post.authorUid)}
            onDelete={() => onDeletePost(post.id)}
          />
        ))
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-steam-topbar border border-steam-blue/40 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl animate-modal overflow-hidden">
        {/* Header del Servidor Comunitario */}
        <div className="p-4 sm:p-5 border-b border-white/10 bg-[#12151a] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-steam-blue/20 border border-steam-blue/40 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5 text-steam-blue" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-white">
                  Servidor Comunitario — Cisteks Studio Analysis
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-steam-blue/20 text-steam-blue border border-steam-blue/30">
                  {workProfiles.length} perfiles
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-steam-posBg/40 text-steam-pos border border-steam-pos/30">
                  {posts.length} reseñas
                </span>
              </div>
              <p className="text-[11px] text-steam-muted">
                Ranking por popularidad de videojuegos, cine, series, libros,
                páginas web y tiendas con Puntaje General comunitario.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-steam-cardLight text-steam-muted hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barra superior de Publicación y Filtros */}
        <div className="p-4 border-b border-white/10 bg-steam-card/60 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#101822] border border-steam-blue/25 rounded-xl p-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {user
                  ? `Publicar tu análisis actual: "${activeTabTitle || 'Sin título'}"`
                  : 'Inicia sesión con Google para generar perfiles y publicar tus reseñas'}
              </div>
              <div className="text-[11px] text-steam-muted">
                {user
                  ? 'Tu calificación se guardará en el perfil y se sumará al ranking de popularidad.'
                  : 'Como invitado puedes explorar el podio, perfiles, reseñas y puntajes globales.'}
              </div>
            </div>

            {user ? (
              <button
                type="button"
                disabled={publishing || !canPublishActiveTab}
                onClick={onPublishActiveTab}
                className="btn-steam-green px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 shrink-0 shadow cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {publishing ? 'Publicando...' : 'Publicar Reseña Actual'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="btn-steam-blue px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 shrink-0 shadow cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Conectar con Google</span>
              </button>
            )}
          </div>

          {/* Controles de vista + búsqueda */}
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
              <div className="grid grid-cols-2 gap-1.5 bg-[#101822] p-1 rounded-lg border border-steam-cardLight shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('ranking')}
                  className={`px-3 py-1.5 rounded text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    viewMode === 'ranking'
                      ? 'bg-steam-cardLight text-white shadow'
                      : 'text-steam-muted hover:text-white'
                  }`}
                >
                  <Award className="w-3.5 h-3.5 text-steam-pos" />
                  <span>Top Popularidad ({aggregatedWorks.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('feed')}
                  className={`px-3 py-1.5 rounded text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    viewMode === 'feed'
                      ? 'bg-steam-cardLight text-white shadow'
                      : 'text-steam-muted hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-steam-blue" />
                  <span>Publicaciones ({filteredPosts.length})</span>
                </button>
              </div>

              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-steam-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar juego, cine, serie, libro, tienda, página web o usuario..."
                  className="w-full bg-[#101822] border border-steam-cardLight focus:border-steam-blue rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-steam-muted/50 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  {key: 'ALL', label: 'Todos'},
                  {key: 'Videojuego', label: '🎮 Juegos'},
                  {key: 'Película', label: '🎬 Cine'},
                  {key: 'Serie', label: '📺 Series'},
                  {key: 'Libro', label: '📚 Libros'},
                  {key: 'Página Web', label: '🌐 Páginas Web'},
                  {key: 'Tienda', label: '🛒 Tiendas'},
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setCategoryFilter(f.key)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    categoryFilter === f.key
                      ? 'bg-steam-cardLight text-white border-steam-blue/60 shadow'
                      : 'bg-[#101822] text-steam-muted border-white/10 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Contenido Scrollable */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {(viewMode === 'ranking' ? aggregatedWorks : filteredPosts).length ===
          0 ? (
            <div className="text-center py-12 px-4 border border-dashed border-white/10 rounded-xl space-y-2">
              <Globe className="w-8 h-8 text-steam-blue mx-auto opacity-70" />
              <div className="text-sm font-bold text-white">
                Aún no hay perfiles ni reseñas con este filtro
              </div>
              <p className="text-xs text-steam-muted max-w-md mx-auto">
                Escribe el nombre de un juego, película, serie, libro, página
                web o tienda en Ficha Técnica para buscarlo y generar su perfil
                en la comunidad.
              </p>
            </div>
          ) : viewMode === 'ranking' ? (
            <>
              {/* PODIO DE POPULARIDAD: PRIMERO, SEGUNDO, TERCERO EN GRANDE */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Award className="w-4 h-4" />
                    Podio de Popularidad — Más Analizados
                  </span>
                  <span className="text-[11px] text-steam-muted">
                    Toca cualquiera para ver reseñas o calificar
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {podiumWorks.map((work, idx) => {
                    const style = PODIUM_STYLES[idx] || PODIUM_STYLES[2];
                    const isExpanded = expandedWorkKey === work.workKey;

                    return (
                      <div
                        key={work.workKey}
                        className={`${style.bg} border-2 ${style.border} rounded-2xl overflow-hidden shadow-xl flex flex-col transition ${
                          idx === 0 ? 'md:ring-2 md:ring-amber-400/30' : ''
                        }`}
                      >
                        <div
                          onClick={() =>
                            setExpandedWorkKey(isExpanded ? null : work.workKey)
                          }
                          className="p-4 flex-1 flex flex-col justify-between gap-3 cursor-pointer"
                        >
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-black uppercase tracking-wider shadow ${style.badge}`}
                              >
                                <span>{style.icon}</span>
                                <span>
                                  {style.rankText} {style.label}
                                </span>
                              </span>
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-black/40 text-white border border-white/15">
                                {work.posts.length}{' '}
                                {work.posts.length === 1 ? 'reseña' : 'reseñas'}
                              </span>
                            </div>

                            <div className="flex items-start gap-3">
                              {work.coverImage ? (
                                <img
                                  src={work.coverImage}
                                  alt={work.title}
                                  className="w-16 h-20 rounded-xl object-cover border border-white/20 shrink-0 bg-[#101822] shadow-md"
                                />
                              ) : (
                                <div className="w-16 h-20 rounded-xl bg-[#101822] border border-white/15 flex items-center justify-center text-3xl shrink-0">
                                  {getCategoryEmoji(work.category)}
                                </div>
                              )}

                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-steam-cardLight text-steam-blue">
                                    {work.category}
                                  </span>
                                  {work.releaseYear && (
                                    <span className="text-[10px] text-steam-muted font-semibold">
                                      {work.releaseYear}
                                    </span>
                                  )}
                                </div>
                                <h4 className="text-base sm:text-lg font-black text-white leading-tight line-clamp-2">
                                  {work.title}
                                </h4>
                                <div
                                  className={`text-xs font-bold ${work.labelColor}`}
                                >
                                  {work.steamLabel}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                            <div>
                              <div className="text-[10px] uppercase tracking-wider font-bold text-steam-muted">
                                Puntaje General
                              </div>
                              <div className="flex items-baseline gap-1">
                                <span className="text-3xl font-black text-white leading-none">
                                  {work.averageScore10 !== null
                                    ? work.averageScore10.toFixed(1)
                                    : '--'}
                                </span>
                                <span className="text-xs font-bold text-steam-muted">
                                  / 10
                                </span>
                              </div>
                              {work.ratedCount > 0 && (
                                <div className="text-[10px] text-steam-pos font-semibold mt-0.5">
                                  {work.sumScores} pts total ·{' '}
                                  {work.averagePosPercent}% Pos
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onAnalyzeWork(work);
                                }}
                                className="btn-steam-blue px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold uppercase tracking-wide flex items-center gap-1 cursor-pointer"
                              >
                                <PenTool className="w-3 h-3" />
                                <span>Calificar</span>
                              </button>
                              <div className="p-1 text-steam-muted">
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4" />
                                ) : (
                                  <ChevronDown className="w-4 h-4" />
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Detalle expandido si alguno del Podio está seleccionado */}
                {podiumWorks.map((work) =>
                  expandedWorkKey === work.workKey ? (
                    <div
                      key={`expanded_${work.workKey}`}
                      className="bg-steam-card border border-steam-blue/40 rounded-xl overflow-hidden shadow-xl"
                    >
                      <div className="px-4 py-2.5 bg-[#12151a] border-b border-white/10 flex items-center justify-between">
                        <span className="text-xs font-black text-white">
                          Detalle del Perfil: {work.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpandedWorkKey(null)}
                          className="text-xs text-steam-blue hover:underline cursor-pointer"
                        >
                          Cerrar detalle
                        </button>
                      </div>
                      {renderWorkExpandedBody(work)}
                    </div>
                  ) : null,
                )}
              </div>

              {/* RESTO DE OBRAS EN LISTA COMPACTA (#4 en adelante) */}
              {restWorks.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-steam-muted">
                    Listado General (#4 en adelante)
                  </div>

                  {restWorks.map((work, rIdx) => {
                    const rankNumber = rIdx + 4;
                    const isExpanded = expandedWorkKey === work.workKey;
                    return (
                      <div
                        key={work.workKey}
                        className="bg-steam-card border border-white/10 hover:border-steam-blue/40 rounded-xl overflow-hidden transition shadow-md"
                      >
                        <div
                          onClick={() =>
                            setExpandedWorkKey(isExpanded ? null : work.workKey)
                          }
                          className="p-3.5 flex flex-wrap items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-8 h-8 rounded-lg bg-[#101822] border border-white/15 flex items-center justify-center text-xs font-black text-steam-blue shrink-0">
                              #{rankNumber}
                            </div>

                            {work.coverImage ? (
                              <img
                                src={work.coverImage}
                                alt={work.title}
                                className="w-11 h-14 rounded-lg object-cover border border-white/15 shrink-0 bg-[#101822]"
                              />
                            ) : (
                              <div className="w-11 h-14 rounded-lg bg-[#101822] border border-white/10 flex items-center justify-center text-xl shrink-0">
                                {getCategoryEmoji(work.category)}
                              </div>
                            )}

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-steam-cardLight text-steam-blue">
                                  {work.category}
                                </span>
                                {work.releaseYear && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#101822] text-steam-muted border border-white/10">
                                    {work.releaseYear}
                                  </span>
                                )}
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#101822] text-steam-text border border-white/10">
                                  {work.posts.length}{' '}
                                  {work.posts.length === 1
                                    ? 'reseña'
                                    : 'reseñas'}
                                </span>
                              </div>
                              <h4 className="text-sm sm:text-base font-black text-white truncate">
                                {work.title}
                              </h4>
                              <div className="flex items-center gap-2 text-[11px] flex-wrap">
                                <span className={`font-bold ${work.labelColor}`}>
                                  {work.steamLabel}
                                </span>
                                {work.posts.length > 0 && (
                                  <span className="text-steam-muted">
                                    • {work.averagePosPercent}% Positivo
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="bg-[#101822] border border-steam-blue/30 rounded-lg px-3 py-1.5 text-right">
                              <div className="text-[9px] uppercase tracking-wider font-bold text-steam-muted">
                                Puntaje
                              </div>
                              <div className="flex items-baseline justify-end gap-0.5">
                                <span className="text-xl font-black text-white">
                                  {work.averageScore10 !== null
                                    ? work.averageScore10.toFixed(1)
                                    : '--'}
                                </span>
                                <span className="text-[11px] font-bold text-steam-muted">
                                  /10
                                </span>
                              </div>
                            </div>

                            <div className="text-steam-muted">
                              {isExpanded ? (
                                <ChevronUp className="w-5 h-5" />
                              ) : (
                                <ChevronDown className="w-5 h-5" />
                              )}
                            </div>
                          </div>
                        </div>

                        {isExpanded && renderWorkExpandedBody(work)}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              {filteredPosts.map((post) => (
                <CommunityPostCard
                  key={post.id}
                  post={post}
                  isAuthor={Boolean(user && user.uid === post.authorUid)}
                  onDelete={() => onDeletePost(post.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const CommunityPostCard: React.FC<{
  post: CommunityPost;
  isAuthor: boolean;
  onDelete: () => void;
}> = ({post, isAuthor, onDelete}) => {
  const dateStr = post.clientUpdatedAt
    ? new Date(post.clientUpdatedAt).toLocaleDateString('es-MX', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';

  return (
    <div className="bg-steam-card border border-white/10 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {post.authorPhotoURL ? (
            <img
              src={post.authorPhotoURL}
              alt={post.authorName}
              className="w-8 h-8 rounded-full border border-steam-blue/40 object-cover shrink-0"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-steam-cardLight flex items-center justify-center text-xs font-bold text-white shrink-0">
              {post.authorName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-white truncate">
                {post.authorName}
              </span>
              <span className="text-[10px] text-steam-muted">• {dateStr}</span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  post.isCompleted
                    ? 'bg-steam-posBg/40 text-steam-pos'
                    : 'bg-steam-warn/20 text-steam-warn'
                }`}
              >
                {post.isCompleted ? 'Completado' : 'En Progreso'}
              </span>
            </div>
            <div className="text-xs font-semibold text-steam-blue truncate">
              {getCategoryEmoji(post.category)} {post.title}
              {post.platform ? ` • ${post.platform}` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right bg-[#101822] border border-white/10 rounded-lg px-2.5 py-1">
            <div className="text-sm font-black text-white">
              {post.score10 !== null ? post.score10.toFixed(1) : '--'}
              <span className="text-[10px] text-steam-muted">/10</span>
            </div>
            <div className="text-[10px] text-steam-pos font-semibold">
              {post.posPercent}% Pos
            </div>
          </div>

          {isAuthor && (
            <button
              type="button"
              onClick={onDelete}
              title="Eliminar mi publicación del servidor"
              className="p-1.5 rounded bg-[#101822] hover:bg-steam-negBg text-steam-muted hover:text-white transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {post.verdictText && (
        <p className="text-xs sm:text-sm text-steam-text leading-relaxed whitespace-pre-line bg-[#101822]/70 border border-white/5 rounded-lg p-3">
          {post.verdictText}
        </p>
      )}

      {(post.positives.length > 0 || post.negatives.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
          {post.positives.length > 0 && (
            <div className="bg-steam-posBg/15 border border-steam-pos/25 rounded-lg p-2.5 space-y-1">
              <div className="font-bold text-steam-pos flex items-center gap-1">
                <ThumbsUp className="w-3 h-3" /> Lo Positivo
              </div>
              {post.positives.slice(0, 4).map((p, idx) => (
                <div key={p.id || idx} className="text-steam-text truncate">
                  + [{p.weight}/5] {p.text}
                </div>
              ))}
            </div>
          )}

          {post.negatives.length > 0 && (
            <div className="bg-steam-negBg/15 border border-steam-neg/25 rounded-lg p-2.5 space-y-1">
              <div className="font-bold text-steam-neg flex items-center gap-1">
                <ThumbsDown className="w-3 h-3" /> Lo Negativo
              </div>
              {post.negatives.slice(0, 4).map((n, idx) => (
                <div key={n.id || idx} className="text-steam-text truncate">
                  - [{n.weight}/5] {n.text}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
