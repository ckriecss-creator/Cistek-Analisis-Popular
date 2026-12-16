import React, {useEffect, useState} from 'react';
import type {User} from 'firebase/auth';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  FolderOpen,
  FolderSync,
  GitMerge,
  Globe,
  HardDriveDownload,
  History,
  Library,
  Loader2,
  LogOut,
  Monitor,
  MonitorSmartphone,
  PlusCircle,
  RefreshCw,
  Share2,
  Smartphone,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type {AuthChoiceMode, ReviewItem} from '../types/review';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {
  calculateMetricsForTab,
  getCategoryEmoji,
} from '../utils/reviewEngine';
import {
  buildFacebookShareHref,
  buildXShareHref,
} from '../utils/socialShare';
import {
  buildReleaseUrls,
  checkLatestGitHubRelease,
  getEmbeddedBuildInfo,
  normalizeGitHubRepoSlug,
  readRuntimeOtaVersion,
  saveStoredGitHubRepo,
  type GitHubReleaseCheckResult,
  type OtaVersionInfo,
} from '../utils/otaUpdater';

/* ========================================================================= */
/* MODAL 1: PANTALLA DE BIENVENIDA + INICIO DE SESIÓN GOOGLE / MODO INVITADO */
/* ========================================================================= */
interface StartupModalProps {
  isOpen: boolean;
  user: User | null;
  authMode: AuthChoiceMode;
  authBusy: boolean;
  hasPrevSession: boolean;
  prevTabsCount: number;
  reviewsDb: ReviewItem[];
  onSignInGoogle: () => void;
  onContinueAsGuest: () => void;
  onSignOut: () => void;
  onStartNew: () => void;
  onContinuePrev: () => void;
  onOpenSavedWork: (workId: string) => void;
  onTriggerImport: () => void;
}

export const StartupModal: React.FC<StartupModalProps> = ({
  isOpen,
  user,
  authMode,
  authBusy,
  hasPrevSession,
  prevTabsCount,
  reviewsDb,
  onSignInGoogle,
  onContinueAsGuest,
  onSignOut,
  onStartNew,
  onContinuePrev,
  onOpenSavedWork,
  onTriggerImport,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-steam-topbar border border-steam-blue/40 rounded-2xl max-w-2xl w-full p-5 sm:p-7 shadow-2xl space-y-5 animate-modal my-auto">
        {/* Encabezado */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#2a475e] to-[#101822] border border-steam-blue/50 flex items-center justify-center shrink-0 shadow-lg">
              <svg
                className="w-7 h-7"
                viewBox="0 0 32 32"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect
                  x="3"
                  y="5"
                  width="26"
                  height="22"
                  rx="5"
                  stroke="#66c0f4"
                  strokeWidth="2.2"
                />
                <path
                  d="M9 19L13.5 14L17 17.5L23 11"
                  stroke="#a4d007"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="23" cy="11" r="2.2" fill="#a4d007" />
              </svg>
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded bg-steam-blue/15 text-steam-blue border border-steam-blue/30">
                Cisteks Studio
              </span>
              <h2 className="text-lg sm:text-xl font-black text-white mt-1">
                Bienvenido a Cisteks Studio Analysis
              </h2>
              <p className="text-xs text-steam-muted">
                Elige tu cuenta o modo invitado y comienza tu sesión de análisis.
              </p>
            </div>
          </div>
        </div>

        {/* Selector de Cuenta Google vs Modo Invitado */}
        <div className="bg-[#101822] border border-steam-blue/30 rounded-xl p-4 space-y-3">
          {user ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Google'}
                    className="w-10 h-10 rounded-full border border-steam-pos object-cover shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-steam-posBg/40 border border-steam-pos flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5 text-steam-pos" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs sm:text-sm font-bold text-white truncate">
                      {user.displayName || 'Cuenta Google'}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-steam-posBg/40 text-steam-pos border border-steam-pos/30 flex items-center gap-1">
                      <Cloud className="w-3 h-3" /> Sincronizado en la nube
                    </span>
                  </div>
                  <p className="text-[11px] text-steam-muted truncate">
                    {user.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="px-3 py-1.5 rounded-lg bg-steam-card hover:bg-steam-negBg text-steam-muted hover:text-white text-xs font-bold border border-white/10 transition flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cambiar a Invitado</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-steam-blue">
                  Acceso y Guardado en la Nube
                </span>
                {authMode === 'guest' && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-steam-warn/15 text-steam-warn border border-steam-warn/30">
                    Modo Invitado Activo (Local)
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onSignInGoogle}
                  className="flex items-center gap-3 p-3 rounded-xl bg-white hover:bg-gray-100 text-[#171a21] font-bold text-left transition shadow-md disabled:opacity-60 cursor-pointer"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  <div className="min-w-0">
                    <div className="text-xs font-black">
                      {authBusy ? 'Conectando...' : 'Iniciar sesión con Google'}
                    </div>
                    <div className="text-[10px] text-gray-600 leading-tight">
                      Guarda todo en tu cuenta y publica en Comunidad.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onContinueAsGuest}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition cursor-pointer ${
                    authMode === 'guest'
                      ? 'bg-steam-cardLight/60 border-steam-blue text-white'
                      : 'bg-steam-card border-white/15 hover:border-steam-blue/50 text-steam-text'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-steam-cardLight/70 flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4 text-steam-blue" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white">
                      Solo Invitado
                    </div>
                    <div className="text-[10px] text-steam-muted leading-tight">
                      Guarda localmente en este dispositivo sin cuenta.
                    </div>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Botones principales de inicio */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onStartNew}
            className="btn-steam-green p-4 rounded-xl text-left flex items-center gap-3 shadow-lg cursor-pointer"
          >
            <div className="w-10 h-10 rounded-lg bg-black/25 flex items-center justify-center shrink-0">
              <FilePlus2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black uppercase tracking-wide text-white">
                Iniciar Nuevo Análisis
              </div>
              <div className="text-[11px] text-white/85 mt-0.5">
                Abrir una plantilla en blanco limpia.
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={!hasPrevSession}
            onClick={onContinuePrev}
            className="btn-steam-blue p-4 rounded-xl text-left flex items-center gap-3 shadow-lg cursor-pointer"
          >
            <div className="w-10 h-10 rounded-lg bg-black/25 flex items-center justify-center shrink-0">
              <History className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black uppercase tracking-wide text-white">
                Continuar Sesión Anterior
              </div>
              <div className="text-[11px] text-white/85 mt-0.5">
                {hasPrevSession
                  ? `${prevTabsCount} ${prevTabsCount === 1 ? 'pestaña activa' : 'pestañas activas'} listas para retomar.`
                  : 'No hay pestañas previas sin cerrar.'}
              </div>
            </div>
          </button>
        </div>

        {/* Listado de Obras Guardadas */}
        <div className="bg-[#101822] border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-steam-blue flex items-center gap-1.5">
              <FolderOpen className="w-4 h-4" />
              Obras Guardadas (En Progreso y Completadas)
            </span>
            <span className="text-[11px] text-steam-muted">
              {reviewsDb.length} {reviewsDb.length === 1 ? 'obra' : 'obras'}
            </span>
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {reviewsDb.length === 0 ? (
              <div className="text-center py-6 px-3 text-xs text-steam-muted border border-dashed border-white/10 rounded-lg">
                Aún no tienes análisis guardados en{' '}
                {user ? 'tu cuenta de Google' : 'este dispositivo'}. Inicia uno
                nuevo o importa un respaldo externo (.json).
              </div>
            ) : (
              reviewsDb.map((item) => {
                const emoji = getCategoryEmoji(item.category);
                const m = calculateMetricsForTab(item);
                const scoreStr =
                  m.score10 !== null ? `${m.score10.toFixed(1)}/10` : '--/10';
                const dateStr = item.updatedAt
                  ? new Date(item.updatedAt).toLocaleDateString('es-MX', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })
                  : '';

                return (
                  <div
                    key={item.id}
                    className="bg-steam-card border border-white/10 hover:border-steam-blue/40 rounded-lg p-3 flex items-center justify-between gap-3 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{emoji}</span>
                        <span className="text-xs sm:text-sm font-bold text-white truncate">
                          {item.title || 'Sin título'}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            item.isCompleted
                              ? 'bg-steam-posBg/40 text-steam-pos'
                              : 'bg-steam-warn/20 text-steam-warn'
                          }`}
                        >
                          {item.isCompleted ? 'Completado' : 'En Progreso'}
                        </span>
                      </div>
                      <div className="text-[11px] text-steam-muted mt-0.5 truncate">
                        {item.duration || 'Sin avance registrado'} • Nota:{' '}
                        <strong className="text-steam-blue">{scoreStr}</strong> •{' '}
                        {dateStr}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSavedWork(item.id)}
                      className="btn-steam-blue px-3 py-1.5 rounded text-xs font-bold shrink-0 shadow cursor-pointer"
                    >
                      Continuar
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Pie: Importar respaldo externo (.json) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
          <span className="text-[11px] text-steam-muted">
            ¿Cambias de computadora o tienes un respaldo?
          </span>
          <button
            type="button"
            onClick={onTriggerImport}
            className="px-3.5 py-2 rounded-lg bg-steam-warn/15 hover:bg-steam-warn text-steam-warn hover:text-steam-topbar text-xs font-bold border border-steam-warn/40 transition flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Importar Respaldo Externo (.json)</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* MODAL 2: GUARDIA DE "+ NUEVA RESEÑA" / CERRAR PESTAÑA CON DATOS           */
/* ========================================================================= */
interface GuardModalProps {
  isOpen: boolean;
  heading: string;
  workTitle: string;
  onSaveAndContinue: () => void;
  onDiscardAndPurge: () => void;
  onCancel: () => void;
}

export const NewReviewGuardModal: React.FC<GuardModalProps> = ({
  isOpen,
  heading,
  workTitle,
  onSaveAndContinue,
  onDiscardAndPurge,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-steam-topbar border border-steam-warn/50 rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-modal">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-steam-warn/20 border border-steam-warn flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-steam-warn" />
          </div>
          <div>
            <h3 className="text-base font-black text-white">{heading}</h3>
            <p className="text-xs text-steam-muted mt-1 leading-relaxed">
              Tienes avances escritos en{' '}
              <strong className="text-white">"{workTitle}"</strong>. Elige si
              deseas guardar hasta donde avanzaste o borrarla por completo.
            </p>
          </div>
        </div>

        <div className="space-y-2.5 pt-2">
          <button
            type="button"
            onClick={onSaveAndContinue}
            className="w-full btn-steam-green py-3 px-4 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 shadow cursor-pointer"
          >
            <BookmarkCheck className="w-4 h-4" />
            <span>1. Guardar hasta donde agregué y continuar después</span>
          </button>

          <button
            type="button"
            onClick={onDiscardAndPurge}
            className="w-full py-3 px-4 rounded-lg bg-steam-negBg hover:bg-steam-neg text-white text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 border border-steam-neg transition shadow cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>2. Cerrar sin guardar (Borrar datos)</span>
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="w-full py-2.5 px-4 rounded-lg bg-[#101822] hover:bg-steam-cardLight text-steam-text text-xs font-bold border border-white/10 transition cursor-pointer"
          >
            3. Cancelar y seguir editando
          </button>
        </div>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* MODAL 3: CONFIRMACIÓN AL GUARDAR O FINALIZAR RESEÑA                       */
/* ========================================================================= */
interface ArchiveModalProps {
  record: ReviewItem | null;
  isFinal: boolean;
  onClose: () => void;
  onViewInHistory: () => void;
  onPublishRecord: (record: ReviewItem) => void;
  onInstagramShare: (record: ReviewItem) => void;
}

export const ArchiveConfirmationModal: React.FC<ArchiveModalProps> = ({
  record,
  isFinal,
  onClose,
  onViewInHistory,
  onPublishRecord,
  onInstagramShare,
}) => {
  if (!record) return null;

  const m = calculateMetricsForTab(record);
  const scoreText =
    m.score10 !== null
      ? `${m.score10.toFixed(1)} / 10 (${m.steamLabel})`
      : 'Sin puntaje aún';

  const progressVerb =
    record.category === 'Serie'
      ? 'Aún continúas viendo la serie '
      : record.category === 'Película'
        ? 'Aún continúas viendo la película '
        : record.category === 'Libro'
          ? 'Aún continúas leyendo el libro '
          : record.category === 'Página Web'
            ? 'Aún continúas evaluando la página web '
            : record.category === 'Tienda'
              ? 'Aún continúas evaluando la tienda '
              : 'Aún continúas jugando ';

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-steam-topbar border border-steam-blue/40 rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-5 animate-modal">
        <div className="flex items-start gap-3.5 border-b border-white/10 pb-4">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
              isFinal
                ? 'bg-steam-posBg/40 border-steam-pos'
                : 'bg-steam-warn/20 border-steam-warn'
            }`}
          >
            {isFinal ? (
              <Trophy className="w-6 h-6 text-steam-pos" />
            ) : (
              <BookmarkCheck className="w-6 h-6 text-steam-warn" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded bg-steam-blue/15 text-steam-blue border border-steam-blue/30">
              Cisteks Studio Analysis
            </span>
            <h3 className="text-lg font-black text-white mt-1">
              {isFinal
                ? '¡Reseña finalizada y enviada al Historial!'
                : '¡Se guardó en progreso para continuar después!'}
            </h3>
            <p className="text-xs sm:text-sm text-steam-text mt-1 leading-relaxed">
              {isFinal ? (
                <>
                  La obra{' '}
                  <strong className="text-white">&quot;{record.title}&quot;</strong>{' '}
                  se marcó como completada y quedó archivada en tu{' '}
                  <strong className="text-steam-pos">Historial</strong>.
                </>
              ) : (
                <>
                  {progressVerb}
                  <strong className="text-white">&quot;{record.title}&quot;</strong>.
                  Tu avance se guardó en{' '}
                  <strong className="text-steam-warn">En Progreso</strong>.
                </>
              )}
            </p>
          </div>
        </div>

        <div className="bg-[#101822] border border-white/10 rounded-lg p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-steam-muted">Elemento archivado:</span>
            <span className="font-bold text-white truncate max-w-[260px]">
              {record.title} ({record.category})
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-steam-muted">Análisis por Puntos Final:</span>
            <span className="font-extrabold text-steam-blue">{scoreText}</span>
          </div>
          <div className="pt-2 border-t border-white/10 flex items-center gap-2 text-steam-pos font-semibold">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>
              Se cargó una nueva plantilla en blanco en esta pestaña para
              analizar otro título.
            </span>
          </div>
        </div>

        {/* Compartir en redes */}
        <div className="bg-[#101822]/90 border border-white/10 rounded-lg p-3 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-steam-muted flex items-center gap-1.5">
            <Share2 className="w-3.5 h-3.5 text-steam-blue" />
            <span>Compartir resultado en redes sociales</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <a
              href={buildFacebookShareHref(record)}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2 px-2 rounded bg-[#1877F2]/20 hover:bg-[#1877F2] text-[#7fb5ff] hover:text-white border border-[#1877F2]/40 text-xs font-bold flex items-center justify-center gap-1 transition"
            >
              <span>Facebook</span>
            </a>
            <button
              type="button"
              onClick={() => onInstagramShare(record)}
              className="py-2 px-2 rounded bg-gradient-to-r from-[#833AB4]/30 via-[#FD1D1D]/25 to-[#F77737]/30 hover:from-[#833AB4] hover:to-[#F77737] text-pink-200 hover:text-white border border-pink-400/40 text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer"
            >
              <span>Instagram</span>
            </button>
            <a
              href={buildXShareHref(record)}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2 px-2 rounded bg-white/10 hover:bg-white text-white hover:text-[#12151a] border border-white/25 text-xs font-bold flex items-center justify-center gap-1 transition"
            >
              <span>X (Twitter)</span>
            </a>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => onPublishRecord(record)}
            className="w-full btn-steam-blue py-3 px-4 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 shadow cursor-pointer"
          >
            <Globe className="w-4 h-4" />
            <span>Publicar en Servidor Comunitario (Sumar Puntaje)</span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="btn-steam-green py-3 px-4 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Nueva Plantilla</span>
            </button>
            <button
              type="button"
              onClick={onViewInHistory}
              className="py-3 px-4 rounded-lg bg-steam-cardLight hover:bg-steam-blue text-white hover:text-steam-topbar text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Library className="w-4 h-4" />
              <span>Ver en Mis Obras</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* MODAL 4: IMPORTACIÓN DE RESPALDO JSON (COMBINAR O REEMPLAZAR)             */
/* ========================================================================= */
interface ImportChoiceModalProps {
  isOpen: boolean;
  fileName: string;
  count: number;
  onApply: (mode: 'merge' | 'replace') => void;
  onCancel: () => void;
}

export const ImportChoiceModal: React.FC<ImportChoiceModalProps> = ({
  isOpen,
  fileName,
  count,
  onApply,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-steam-topbar border border-steam-blue/40 rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-modal">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-steam-blue/20 border border-steam-blue flex items-center justify-center shrink-0">
            <FolderSync className="w-5 h-5 text-steam-blue" />
          </div>
          <div>
            <h3 className="text-base font-black text-white">
              Restaurar Respaldo Externo (.json)
            </h3>
            <p className="text-xs text-steam-muted mt-1 leading-relaxed">
              Se encontraron {count}{' '}
              {count === 1 ? 'obra guardada' : 'obras guardadas'} en "
              {fileName}". ¿Cómo deseas importarlas?
            </p>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={() => onApply('merge')}
            className="w-full btn-steam-green py-3 px-4 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 shadow cursor-pointer"
          >
            <GitMerge className="w-4 h-4" />
            <span>Combinar con historial actual (Sin duplicados)</span>
          </button>

          <button
            type="button"
            onClick={() => onApply('replace')}
            className="w-full btn-steam-blue py-3 px-4 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 shadow cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Reemplazar historial completo</span>
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="w-full py-2.5 px-4 rounded-lg bg-[#101822] hover:bg-steam-cardLight text-steam-text text-xs font-bold border border-white/10 transition cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* MODAL 5: CENTRO DE RESPALDO EXTERNO (ACCESO DESDE HEADER)                 */
/* ========================================================================= */
interface BackupHubModalProps {
  isOpen: boolean;
  totalSaved: number;
  openTabsCount: number;
  lastBackupLabel: string;
  onClose: () => void;
  onDownloadJson: () => void;
  onTriggerImport: () => void;
  onExportTxt: () => void;
}

export const BackupHubModal: React.FC<BackupHubModalProps> = ({
  isOpen,
  totalSaved,
  openTabsCount,
  lastBackupLabel,
  onClose,
  onDownloadJson,
  onTriggerImport,
  onExportTxt,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-steam-topbar border border-steam-warn/40 rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-modal">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-steam-warn/20 border border-steam-warn/40 flex items-center justify-center">
              <HardDriveDownload className="w-5 h-5 text-steam-warn" />
            </div>
            <div>
              <h3 className="font-extrabold text-white text-sm uppercase tracking-wider">
                Respaldo Externo y Migración
              </h3>
              <p className="text-[11px] text-steam-muted">
                Guarda o traslada tus reseñas entre equipos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-steam-muted hover:text-white p-1 rounded cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-[#101822] border border-white/10 rounded-lg p-3">
            <div className="text-lg font-black text-white">{totalSaved}</div>
            <div className="text-[10px] uppercase text-steam-muted">
              Guardadas
            </div>
          </div>
          <div className="bg-[#101822] border border-white/10 rounded-lg p-3">
            <div className="text-lg font-black text-steam-blue">
              {openTabsCount}
            </div>
            <div className="text-[10px] uppercase text-steam-muted">
              Pestañas
            </div>
          </div>
          <div className="bg-[#101822] border border-white/10 rounded-lg p-3">
            <div className="text-xs font-bold text-steam-warn mt-1">
              {lastBackupLabel || 'Nunca'}
            </div>
            <div className="text-[10px] uppercase text-steam-muted mt-1">
              Último Backup
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onDownloadJson}
            className="w-full btn-steam-green py-3 px-4 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 shadow cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Descargar Respaldo Completo (.json)</span>
          </button>

          <button
            type="button"
            onClick={onTriggerImport}
            className="w-full btn-steam-blue py-3 px-4 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 shadow cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Restaurar / Importar Respaldo (.json)</span>
          </button>

          <button
            type="button"
            onClick={onExportTxt}
            className="w-full py-2.5 px-4 rounded-lg bg-[#101822] hover:bg-steam-cardLight text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 border border-white/15 transition cursor-pointer"
          >
            <FileText className="w-4 h-4 text-steam-blue" />
            <span>Exportar Todo en Texto Legible (.txt)</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* MODAL 6: APP ANDROID (APK) / WINDOWS (.EXE) / ACTUALIZACIÓN OTA GITHUB    */
/* ========================================================================= */
interface ExeMobileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloadStandaloneHtml: () => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

export const ExeMobileModal: React.FC<ExeMobileModalProps> = ({
  isOpen,
  onClose,
  onDownloadStandaloneHtml,
  onNotify,
}) => {
  const {isInstallable, isInstalled, install} = usePWAInstall();
  const [buildInfo, setBuildInfo] = useState<OtaVersionInfo>(() =>
    getEmbeddedBuildInfo(),
  );
  const [repoInput, setRepoInput] = useState<string>(
    () => getEmbeddedBuildInfo().repo,
  );
  const [checkingOta, setCheckingOta] = useState(false);
  const [checkResult, setCheckResult] =
    useState<GitHubReleaseCheckResult | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    readRuntimeOtaVersion().then((info) => {
      if (!active) return;
      setBuildInfo(info);
      if (info.repo && !repoInput) {
        setRepoInput(info.repo);
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen, repoInput]);

  if (!isOpen) return null;

  const cleanRepo = normalizeGitHubRepoSlug(repoInput);
  const releaseUrls = buildReleaseUrls(cleanRepo);

  const handleCheckOta = async () => {
    const slug = saveStoredGitHubRepo(repoInput);
    if (!slug) {
      onNotify(
        'Ingresa tu repositorio en formato usuario/repositorio para buscar en GitHub.',
        'warning',
      );
      return;
    }
    setRepoInput(slug);
    setCheckingOta(true);
    try {
      const result = await checkLatestGitHubRelease(slug, buildInfo);
      setCheckResult(result);
    } finally {
      setCheckingOta(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-steam-topbar border border-steam-cardLight rounded-xl max-w-xl w-full p-5 sm:p-6 shadow-2xl space-y-4 animate-modal my-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-steam-blue/15 border border-steam-blue/30 flex items-center justify-center shrink-0">
              <MonitorSmartphone className="w-4 h-4 text-steam-blue" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-white text-sm uppercase tracking-wider truncate">
                App Android (.APK), Windows (.EXE) y OTA
              </h3>
              <p className="text-[11px] text-steam-muted">
                App embebida offline · Sincronización en nube · Auto-actualización
                desde GitHub
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-steam-muted hover:text-white rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Estado de compilación activa */}
        <div className="bg-[#101822] border border-white/10 rounded-lg p-3.5 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-steam-pos flex items-center gap-1.5">
              <Cloud className="w-4 h-4" /> Compilación Activa y Servidor OTA
            </span>
            <span className="text-[11px] text-steam-muted tabular-nums">
              {buildInfo.buildId
                ? `v${buildInfo.version} · Build ${buildInfo.buildId.slice(0, 7)}`
                : `Modo ${buildInfo.version}`}
            </span>
          </div>
          <p className="text-[11px] text-steam-muted leading-relaxed">
            El APK y el .EXE incluyen toda la app embebida dentro del archivo
            para abrir al instante sin depender de servidores externos. Al
            detectar cambios en GitHub (<strong className="text-white">Releases → latest</strong>),
            descargan automáticamente el paquete{' '}
            <strong className="text-steam-blue">Update-Bundle.zip</strong>.
          </p>
        </div>

        {/* Repositorio GitHub y comprobador OTA */}
        <div className="bg-[#101822] border border-steam-blue/30 rounded-lg p-3.5 space-y-3 text-xs">
          <div className="font-bold text-white flex items-center justify-between gap-2">
            <span>Descargas Oficiales y Actualización desde GitHub</span>
            {cleanRepo && (
              <a
                href={releaseUrls.releasePageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-steam-blue hover:underline flex items-center gap-1 font-semibold"
              >
                <span>Ver Releases</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={repoInput}
              onChange={(e) => setRepoInput(e.target.value)}
              placeholder="usuario/nombre-del-repositorio"
              className="flex-1 min-h-[44px] bg-steam-topbar border border-white/15 focus:border-steam-blue rounded-lg px-3 py-2 text-xs text-white placeholder-steam-muted/60 focus:outline-none"
            />
            <button
              type="button"
              disabled={checkingOta}
              onClick={handleCheckOta}
              className="min-h-[44px] btn-steam-blue px-4 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
            >
              {checkingOta ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>
                {checkingOta ? 'Buscando...' : 'Comprobar actualización'}
              </span>
            </button>
          </div>

          {checkResult && (
            <div
              className={`rounded-lg px-3 py-2 text-[11px] border ${
                checkResult.status === 'update-available'
                  ? 'bg-steam-warn/15 border-steam-warn/40 text-steam-warn'
                  : checkResult.status === 'up-to-date'
                    ? 'bg-steam-posBg/25 border-steam-pos/35 text-steam-pos'
                    : 'bg-steam-topbar border-white/10 text-steam-muted'
              }`}
            >
              {checkResult.message}
            </div>
          )}

          {cleanRepo ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <a
                href={checkResult?.apkDownloadUrl || releaseUrls.apkDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] btn-steam-green px-3 py-2 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1.5 shadow text-center"
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span>APK Completo</span>
              </a>
              <a
                href={checkResult?.exeDownloadUrl || releaseUrls.exeDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] btn-steam-blue px-3 py-2 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1.5 shadow text-center"
              >
                <Monitor className="w-3.5 h-3.5 shrink-0" />
                <span>Windows .EXE</span>
              </a>
              <a
                href={
                  checkResult?.otaBundleDownloadUrl ||
                  releaseUrls.otaBundleDownloadUrl
                }
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3 py-2 rounded-lg bg-steam-card hover:bg-steam-cardLight text-steam-blue border border-steam-blue/35 font-bold text-[11px] flex items-center justify-center gap-1.5 transition text-center"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Solo Update (.zip)</span>
              </a>
            </div>
          ) : (
            <p className="text-[11px] text-steam-muted leading-relaxed">
              Escribe tu repositorio (ej.{' '}
              <span className="text-white font-semibold">
                tu-usuario/cisteks-studio
              </span>
              ) o entra en GitHub a{' '}
              <strong className="text-white">Actions</strong> o{' '}
              <strong className="text-white">Releases → latest</strong> para
              descargar el APK completo, el .EXE y el paquete{' '}
              <span className="text-steam-blue">Update-Bundle.zip</span>.
            </p>
          )}
        </div>

        {/* Instalación directa en navegador + HTML Portátil */}
        <div className="bg-[#101822] border border-white/10 rounded-lg p-3.5 space-y-2.5 text-xs">
          <div className="font-bold text-white flex items-center gap-1.5">
            <Download className="w-4 h-4 text-steam-pos" /> Instalación Rápida
            sin GitHub (PWA y Portátil)
          </div>

          {isInstalled ? (
            <div className="flex items-center gap-2 text-steam-pos font-semibold bg-steam-posBg/25 border border-steam-pos/30 rounded-lg px-3 py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>¡Ya estás ejecutando la App instalada!</span>
            </div>
          ) : (
            isInstallable && (
              <button
                type="button"
                onClick={install}
                className="min-h-[44px] btn-steam-green w-full px-3 py-2 rounded-lg font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Instalar App Directa en este dispositivo</span>
              </button>
            )
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-steam-muted leading-relaxed">
              <strong className="text-white">Android Chrome:</strong> Menú (⋮) →{' '}
              Instalar aplicación · <strong className="text-white">iOS:</strong>{' '}
              Compartir → Agregar a inicio.
            </span>
            <button
              type="button"
              onClick={onDownloadStandaloneHtml}
              className="min-h-[44px] px-3.5 py-2 rounded-lg bg-steam-card hover:bg-steam-cardLight text-white font-bold text-[11px] flex items-center justify-center gap-1.5 border border-white/15 transition cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-steam-pos" />
              <span>HTML Offline</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
