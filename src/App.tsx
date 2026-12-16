import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {
  AlertTriangle,
  Bookmark,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Cloud,
  Code2,
  Copy,
  Cpu,
  Download,
  FilePlus2,
  FileText,
  Globe,
  HardDriveDownload,
  HelpCircle,
  Hourglass,
  LayoutList,
  Library,
  LogIn,
  LogOut,
  MonitorSmartphone,
  NotebookPen,
  PenTool,
  Plus,
  PlusCircle,
  Share2,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import {auth, signInWithGoogle, signOutGoogle} from './firebase';
import {
  deleteCommunityPost,
  deleteReviewFromCloud,
  enqueueOfflineCommunityPublish,
  enqueueOfflineReviewDelete,
  enqueueOfflineReviewUpsert,
  enqueueOfflineWorkProfile,
  enqueueOfflineWorkspace,
  ensureUserProfile,
  ensureWorkProfileInCloud,
  fetchUserReviewsOnce,
  flushOfflineSyncQueue,
  getOfflineQueueCount,
  isOfflineOrNetworkError,
  loadUserWorkspaceFromCloud,
  markTutorialCompletedInCloud,
  publishReviewToCommunity,
  saveReviewToCloud,
  saveWorkspaceToCloud,
  subscribeToCommunityPosts,
  subscribeToUserReviews,
  subscribeToWorkProfiles,
} from './services/cloudSync';
import type {
  AuthChoiceMode,
  CommunityPost,
  CommunityWorkAggregate,
  GenerationMode,
  MediaCategory,
  MediaSearchResult,
  ReviewItem,
  WorkProfile,
  WorkspaceState,
} from './types/review';
import {
  aggregateCommunityWorks,
  buildFormattedTextForWork,
  buildOfflineSmartOpinion,
  buildWorkKey,
  buildWorkProfileId,
  calculateMetricsForTab,
  compileManualSections,
  createBlankReviewObject,
  createSectionsFromPreset,
  getCategoryEmoji,
  getPresetSectionsForCategory,
  isNegativeAnalysisSection,
  isVoidOrUnratedSectionRating,
  normalizeReviewItem,
  STORAGE_KEYS,
  tabHasUserContent,
} from './utils/reviewEngine';
import {
  buildFacebookShareHref,
  buildSocialShareCaption,
  buildXShareHref,
  downloadInstagramScoreCard,
  resolveShareAppUrl,
} from './utils/socialShare';
import {
  ArchiveConfirmationModal,
  BackupHubModal,
  ExeMobileModal,
  ImportChoiceModal,
  NewReviewGuardModal,
  StartupModal,
} from './components/AppModals';
import {CommunityServerModal} from './components/CommunityServerModal';
import {ErrorBoundary} from './components/ErrorBoundary';
import {HistoryDrawer} from './components/HistoryDrawer';
import {InteractiveTutorial} from './components/InteractiveTutorial';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PWAInstallButton} from './components/PWAInstallButton';
import {TitleSearchInput} from './components/TitleSearchInput';

interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'warning' | 'error' | 'info';
}

function readLocalReviewsDb(): ReviewItem[] {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEYS.REVIEWS_DB) ||
      localStorage.getItem(STORAGE_KEYS.LEGACY_REVIEWS_DB);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.map((item) => normalizeReviewItem(item))
      : [];
  } catch {
    return [];
  }
}

function readLocalWorkspace(): WorkspaceState | null {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEYS.WORKSPACE) ||
      localStorage.getItem(STORAGE_KEYS.LEGACY_WORKSPACE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.tabs) && parsed.tabs.length > 0) {
      const tabs = parsed.tabs.map((t: Partial<ReviewItem>) =>
        normalizeReviewItem(t),
      );
      return {
        tabs,
        activeTabIndex: Math.min(
          Math.max(0, Number(parsed.activeTabIndex) || 0),
          tabs.length - 1,
        ),
      };
    }
  } catch {
    return null;
  }
  return null;
}

function isPageReload(): boolean {
  if (sessionStorage.getItem(STORAGE_KEYS.SESSION_FLAG) === '1') {
    return true;
  }
  try {
    const navEntries = performance.getEntriesByType(
      'navigation',
    ) as PerformanceNavigationTiming[];
    if (navEntries && navEntries.length > 0 && navEntries[0].type === 'reload') {
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

function DashboardApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMode, setAuthMode] = useState<AuthChoiceMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.USER_MODE_PREF);
    return saved === 'guest' ? 'guest' : 'pending';
  });

  // Mantener pestañas abiertas aunque se cierre la app hasta que el usuario las finalice o cierre
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => {
    const saved = readLocalWorkspace();
    if (saved) return saved;
    return {
      tabs: [createBlankReviewObject('Videojuego')],
      activeTabIndex: 0,
    };
  });

  const [reviewsDb, setReviewsDb] = useState<ReviewItem[]>(() =>
    readLocalReviewsDb(),
  );
  const [lastBackupLabel, setLastBackupLabel] = useState<string>(
    () =>
      localStorage.getItem(STORAGE_KEYS.LAST_BACKUP) ||
      localStorage.getItem(STORAGE_KEYS.LEGACY_LAST_BACKUP) ||
      'Sin respaldo aún',
  );
  const [autosaveTimeText, setAutosaveTimeText] = useState<string>(
    'Guardado automático · Listo',
  );
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() =>
    getOfflineQueueCount(),
  );
  const [isSyncingPending, setIsSyncingPending] = useState(false);

  // Inputs temporales de formularios
  const [sessionProgressTag, setSessionProgressTag] = useState('');
  const [sessionNotesInput, setSessionNotesInput] = useState('');
  const [inputPosText, setInputPosText] = useState('');
  const [inputPosWeight, setInputPosWeight] = useState(3);
  const [inputNegText, setInputNegText] = useState('');
  const [inputNegWeight, setInputNegWeight] = useState(4);
  const [newSectionIcon, setNewSectionIcon] = useState('🎮');
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  // Modales y Drawer
  const [showStartupModal, setShowStartupModal] = useState<boolean>(
    () => !isPageReload(),
  );
  const [guardState, setGuardState] = useState<{
    isOpen: boolean;
    action: 'reset_current' | 'close_tab';
    targetTabIndex: number | null;
    heading: string;
  }>({
    isOpen: false,
    action: 'reset_current',
    targetTabIndex: null,
    heading: '¿Qué deseas hacer con la reseña actual?',
  });
  const [archiveModalState, setArchiveModalState] = useState<{
    record: ReviewItem | null;
    isFinal: boolean;
  }>({record: null, isFinal: false});
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [showExeModal, setShowExeModal] = useState(false);
  const [showCommunityModal, setShowCommunityModal] = useState(false);
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [workProfiles, setWorkProfiles] = useState<WorkProfile[]>([]);
  const [communityInitialWorkKey, setCommunityInitialWorkKey] = useState<
    string | null
  >(null);
  const [publishingCommunity, setPublishingCommunity] = useState(false);
  const [cloudTutorialCompleted, setCloudTutorialCompleted] = useState<
    boolean | null
  >(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const [historyDrawer, setHistoryDrawer] = useState<{
    isOpen: boolean;
    tab: 'in_progress' | 'completed';
  }>({isOpen: false, tab: 'in_progress'});
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    reviewsDatabase: ReviewItem[];
    activeWorkspace: WorkspaceState | null;
    fromStartup: boolean;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cloudDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCloudWorkspaceHashRef = useRef<string>('');
  const lastCloudReviewHashMapRef = useRef<Map<string, string>>(new Map());
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  const activeTab = useMemo(() => {
    const safeIdx = Math.min(
      Math.max(0, workspace.activeTabIndex),
      Math.max(0, workspace.tabs.length - 1),
    );
    return workspace.tabs[safeIdx] || createBlankReviewObject('Videojuego');
  }, [workspace]);

  const metrics = useMemo(() => calculateMetricsForTab(activeTab), [activeTab]);

  const showToast = useCallback(
    (message: string, type: ToastItem['type'] = 'info') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, {id, message, type}]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    [],
  );

  // ==========================================
  // PERSISTENCIA LOCAL + SINCRONIZACIÓN GOOGLE + COLA OFFLINE
  // ==========================================
  const runPendingQueueFlush = useCallback(
    async (firebaseUser: User) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const before = getOfflineQueueCount();
      if (before === 0) return;

      setIsSyncingPending(true);
      try {
        const res = await flushOfflineSyncQueue(firebaseUser);
        setPendingSyncCount(res.remainingCount);
        if (res.syncedCount > 0) {
          showToast(
            `Conexión recuperada: ${res.syncedCount} ${res.syncedCount === 1 ? 'cambio subido' : 'cambios subidos'} a tu cuenta Google.`,
            'success',
          );
        }
      } finally {
        setIsSyncingPending(false);
      }
    },
    [showToast],
  );

  const syncTabToCloud = useCallback(
    async (uid: string, tab: ReviewItem, ws: WorkspaceState) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        enqueueOfflineWorkspace(ws);
        if (tabHasUserContent(tab)) {
          enqueueOfflineReviewUpsert(tab);
        }
        setPendingSyncCount(getOfflineQueueCount());
        return;
      }

      setCloudSyncing(true);
      try {
        const wsPayloadHash = JSON.stringify(ws);
        if (wsPayloadHash !== lastCloudWorkspaceHashRef.current) {
          await saveWorkspaceToCloud(uid, ws);
          lastCloudWorkspaceHashRef.current = wsPayloadHash;
        }
        if (tabHasUserContent(tab)) {
          const revHash = JSON.stringify(tab);
          if (lastCloudReviewHashMapRef.current.get(tab.id) !== revHash) {
            await saveReviewToCloud(uid, tab);
            lastCloudReviewHashMapRef.current.set(tab.id, revHash);
          }
        }
      } catch (err) {
        console.error('Error syncing to Google Cloud:', err);
        if (isOfflineOrNetworkError(err)) {
          enqueueOfflineWorkspace(ws);
          if (tabHasUserContent(tab)) {
            enqueueOfflineReviewUpsert(tab);
          }
          setPendingSyncCount(getOfflineQueueCount());
        }
      } finally {
        setCloudSyncing(false);
      }
    },
    [],
  );

  const persistWorkspaceAndDb = useCallback(
    (
      nextWorkspace: WorkspaceState,
      options?: {immediateCloud?: boolean; skipDbUpsert?: boolean},
    ) => {
      const safeIdx = Math.min(
        Math.max(0, nextWorkspace.activeTabIndex),
        Math.max(0, nextWorkspace.tabs.length - 1),
      );
      const currentTab = nextWorkspace.tabs[safeIdx];
      const stampedTab: ReviewItem = {
        ...currentTab,
        updatedAt: new Date().toISOString(),
      };
      const updatedTabs = nextWorkspace.tabs.map((t, i) =>
        i === safeIdx ? stampedTab : t,
      );
      const normalizedWs: WorkspaceState = {
        tabs: updatedTabs,
        activeTabIndex: safeIdx,
      };

      // 1. LocalStorage (siempre actualizado para soporte offline inmediato)
      try {
        localStorage.setItem(
          STORAGE_KEYS.WORKSPACE,
          JSON.stringify(normalizedWs),
        );
      } catch {
        // ignore quota issues
      }

      if (!options?.skipDbUpsert && tabHasUserContent(stampedTab)) {
        const m = calculateMetricsForTab(stampedTab);
        const record: ReviewItem = {
          ...stampedTab,
          title:
            (stampedTab.title || '').trim() ||
            `${stampedTab.category} sin título`,
          score10: m.score10,
          steamLabel: m.steamLabel,
          posPercent: m.posPercent,
          negPercent: m.negPercent,
        };
        setReviewsDb((prev) => {
          const idx = prev.findIndex((item) => item.id === record.id);
          const nextDb =
            idx >= 0
              ? prev.map((item, i) => (i === idx ? record : item))
              : [record, ...prev];
          try {
            localStorage.setItem(
              STORAGE_KEYS.REVIEWS_DB,
              JSON.stringify(nextDb),
            );
          } catch {
            // ignore
          }
          return nextDb;
        });
      }

      const timeStr = new Date().toTimeString().split(' ')[0];
      const isCurrentlyOffline =
        typeof navigator !== 'undefined' && !navigator.onLine;
      setAutosaveTimeText(
        isCurrentlyOffline
          ? `Guardado offline · ${timeStr}`
          : user
            ? `Sincronizado Google · ${timeStr}`
            : `Guardado automático · ${timeStr}`,
      );

      // 2. Sincronización en la nube (o encolado offline automático) si inició sesión con Google
      if (user) {
        if (cloudDebounceRef.current) {
          clearTimeout(cloudDebounceRef.current);
        }
        if (options?.immediateCloud) {
          syncTabToCloud(user.uid, stampedTab, normalizedWs);
        } else {
          cloudDebounceRef.current = setTimeout(() => {
            syncTabToCloud(user.uid, stampedTab, normalizedWs);
          }, 1500);
        }
      }
    },
    [user, syncTabToCloud],
  );

  // Al recuperar internet, subir automáticamente todo lo registrado offline
  useEffect(() => {
    const handleOnlineReconnect = () => {
      if (user) {
        runPendingQueueFlush(user);
      }
    };
    window.addEventListener('online', handleOnlineReconnect);
    return () => window.removeEventListener('online', handleOnlineReconnect);
  }, [user, runPendingQueueFlush]);

  // Firebase Auth listener + Guest-to-Google merge
  useEffect(() => {
    let unsubReviews: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (unsubReviews) {
        unsubReviews();
        unsubReviews = null;
      }

      if (firebaseUser) {
        setAuthMode('google');
        try {
          // Primero subir cualquier cambio pendiente guardado offline
          await runPendingQueueFlush(firebaseUser);

          const localBackup =
            localStorage.getItem(STORAGE_KEYS.LAST_BACKUP) ||
            localStorage.getItem(STORAGE_KEYS.LEGACY_LAST_BACKUP) ||
            '';
          const profileRes = await ensureUserProfile(firebaseUser, localBackup);
          if (profileRes.lastBackupLabel) {
            setLastBackupLabel(profileRes.lastBackupLabel);
          }
          setCloudTutorialCompleted(profileRes.tutorialCompleted);

          // Combinar reseñas locales con la cuenta de Google para no perder nada
          const cloudExisting = await fetchUserReviewsOnce(firebaseUser.uid);
          const cloudIds = new Set(cloudExisting.map((r) => r.id));
          const localGuestDb = readLocalReviewsDb();
          const missingLocally = localGuestDb.filter(
            (r) => tabHasUserContent(r) && !cloudIds.has(r.id),
          );
          if (missingLocally.length > 0) {
            for (const item of missingLocally.slice(0, 30)) {
              await saveReviewToCloud(firebaseUser.uid, item);
            }
          }

          // Cargar workspace guardado en la nube si la sesión actual está vacía o es recarga
          const cloudWs = await loadUserWorkspaceFromCloud(firebaseUser.uid);
          const currentHasData = workspaceRef.current.tabs.some(tabHasUserContent);
          if (cloudWs && (!currentHasData || isPageReload())) {
            lastCloudWorkspaceHashRef.current = JSON.stringify(cloudWs);
            setWorkspace(cloudWs);
            try {
              localStorage.setItem(
                STORAGE_KEYS.WORKSPACE,
                JSON.stringify(cloudWs),
              );
            } catch {
              // ignore
            }
          } else if (currentHasData) {
            await saveWorkspaceToCloud(firebaseUser.uid, workspaceRef.current);
          }

          unsubReviews = subscribeToUserReviews(
            firebaseUser.uid,
            (cloudReviews) => {
              setReviewsDb(cloudReviews);
              try {
                localStorage.setItem(
                  STORAGE_KEYS.REVIEWS_DB,
                  JSON.stringify(cloudReviews),
                );
              } catch {
                // ignore
              }
              cloudReviews.forEach((r) => {
                lastCloudReviewHashMapRef.current.set(r.id, JSON.stringify(r));
              });
            },
            (err) => {
              console.error('Reviews subscription error:', err);
            },
          );
        } catch (err) {
          console.error('Error initializing Google user data:', err);
          setReviewsDb(readLocalReviewsDb());
        }
      } else {
        setCloudTutorialCompleted(null);
        setReviewsDb(readLocalReviewsDb());
      }
    });

    return () => {
      unsubAuth();
      if (unsubReviews) unsubReviews();
    };
  }, [runPendingQueueFlush]);

  // Suscripción en tiempo real al Servidor Comunitario (reseñas y perfiles canónicos)
  useEffect(() => {
    const unsubCommunity = subscribeToCommunityPosts(
      (posts) => {
        setCommunityPosts(posts);
      },
      (err) => {
        console.error('Community subscription error:', err);
      },
    );
    const unsubProfiles = subscribeToWorkProfiles(
      (profiles) => {
        setWorkProfiles(profiles);
      },
      (err) => {
        console.error('WorkProfiles subscription error:', err);
      },
    );
    return () => {
      unsubCommunity();
      unsubProfiles();
    };
  }, []);

  const communityWorks = useMemo(
    () => aggregateCommunityWorks(communityPosts, workProfiles),
    [communityPosts, workProfiles],
  );

  // Tutorial interactivo: solo en la primera sesión (después del registro si usa Google)
  const tutorialAutoShownRef = useRef(false);
  useEffect(() => {
    if (showStartupModal || !authReady || tutorialAutoShownRef.current) return;

    if (user) {
      if (cloudTutorialCompleted === false) {
        tutorialAutoShownRef.current = true;
        const timer = setTimeout(() => setShowTutorial(true), 350);
        return () => clearTimeout(timer);
      }
    } else if (authMode === 'guest') {
      const doneLocally =
        localStorage.getItem(STORAGE_KEYS.TUTORIAL_DONE) === '1';
      if (!doneLocally) {
        tutorialAutoShownRef.current = true;
        const timer = setTimeout(() => setShowTutorial(true), 350);
        return () => clearTimeout(timer);
      }
    }
  }, [showStartupModal, authReady, user, authMode, cloudTutorialCompleted]);

  const handleCompleteTutorial = useCallback(() => {
    setShowTutorial(false);
    localStorage.setItem(STORAGE_KEYS.TUTORIAL_DONE, '1');
    if (user) {
      setCloudTutorialCompleted(true);
      markTutorialCompletedInCloud(user).catch(console.error);
    }
  }, [user]);

  // Flujo al recargar (F5)
  useEffect(() => {
    if (isPageReload()) {
      sessionStorage.setItem(STORAGE_KEYS.SESSION_FLAG, '1');
    }
  }, []);

  // Actualizar activeTab inmutablemente
  const updateActiveTab = useCallback(
    (
      updater: (tab: ReviewItem) => ReviewItem,
      options?: {immediateCloud?: boolean},
    ) => {
      setWorkspace((prev) => {
        const safeIdx = Math.min(
          Math.max(0, prev.activeTabIndex),
          Math.max(0, prev.tabs.length - 1),
        );
        const nextTabs = prev.tabs.map((t, i) =>
          i === safeIdx ? updater(t) : t,
        );
        const nextWs: WorkspaceState = {
          tabs: nextTabs,
          activeTabIndex: safeIdx,
        };
        persistWorkspaceAndDb(nextWs, options);
        return nextWs;
      });
    },
    [persistWorkspaceAndDb],
  );

  // ==========================================
  // INICIO DE SESIÓN GOOGLE Y MODO INVITADO
  // ==========================================
  const handleSignInGoogle = async () => {
    setAuthBusy(true);
    const startedAt = Date.now();
    try {
      await signInWithGoogle();
      localStorage.setItem(STORAGE_KEYS.USER_MODE_PREF, 'google');
      setAuthMode('google');
      showToast('Sesión iniciada con Google. Tus datos se guardan en tu cuenta.', 'success');
    } catch (err: unknown) {
      const errObj = err as {code?: string; message?: string} | null;
      const code = String(errObj?.code || '');
      const msg = err instanceof Error ? err.message : String(errObj?.message || '');
      const elapsed = Date.now() - startedAt;
      console.error('Google Sign-In error:', code || msg, err);

      if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        if (elapsed < 1800) {
          showToast(
            'La ventana de Google se cerró automáticamente antes de cargar. Verifica tu conexión o actualiza la app desde GitHub.',
            'error',
          );
        }
      } else if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        showToast(
          `Dominio no autorizado en Firebase (${window.location.hostname}). Actualiza la app a la última compilación.`,
          'error',
        );
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        showToast(
          'Se bloqueó la ventana de Google Sign-In. Permite ventanas emergentes e intenta de nuevo.',
          'error',
        );
      } else if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
        showToast(
          'Sin conexión a internet para iniciar sesión con Google. Puedes seguir en Modo Invitado offline.',
          'error',
        );
      } else {
        showToast(
          `No se pudo completar el inicio de sesión con Google${code ? ` (${code})` : ''}.`,
          'error',
        );
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleContinueAsGuest = () => {
    localStorage.setItem(STORAGE_KEYS.USER_MODE_PREF, 'guest');
    setAuthMode('guest');
    showToast('Modo Invitado activado (guardado local en este dispositivo).', 'info');
  };

  const handleSignOutToGuest = async () => {
    try {
      await signOutGoogle();
      localStorage.setItem(STORAGE_KEYS.USER_MODE_PREF, 'guest');
      setAuthMode('guest');
      lastCloudWorkspaceHashRef.current = '';
      lastCloudReviewHashMapRef.current.clear();
      setReviewsDb(readLocalReviewsDb());
      showToast('Sesión cerrada. Ahora estás en Modo Invitado local.', 'info');
    } catch {
      showToast('No se pudo cerrar la sesión.', 'error');
    }
  };

  // ==========================================
  // MODAL DE BIENVENIDA (STARTUP)
  // ==========================================
  const markSessionActiveAndCloseStartup = () => {
    sessionStorage.setItem(STORAGE_KEYS.SESSION_FLAG, '1');
    setShowStartupModal(false);
  };

  const savedWorkspaceSnapshot = useMemo(
    () => readLocalWorkspace(),
    [showStartupModal],
  );

  const hasPreviousWorkspaceSession = useMemo(() => {
    const ws = user ? workspace : savedWorkspaceSnapshot;
    return Boolean(ws && ws.tabs.some(tabHasUserContent));
  }, [user, workspace, savedWorkspaceSnapshot]);

  const handleStartupStartNew = () => {
    if (!user && authMode === 'pending') {
      localStorage.setItem(STORAGE_KEYS.USER_MODE_PREF, 'guest');
      setAuthMode('guest');
    }
    const fresh: WorkspaceState = {
      tabs: [createBlankReviewObject('Videojuego')],
      activeTabIndex: 0,
    };
    setWorkspace(fresh);
    persistWorkspaceAndDb(fresh, {immediateCloud: true, skipDbUpsert: true});
    markSessionActiveAndCloseStartup();
    showToast('Nuevo análisis iniciado.', 'info');
  };

  const handleStartupContinuePrev = () => {
    if (!user && authMode === 'pending') {
      localStorage.setItem(STORAGE_KEYS.USER_MODE_PREF, 'guest');
      setAuthMode('guest');
    }
    if (!user && savedWorkspaceSnapshot) {
      setWorkspace(savedWorkspaceSnapshot);
    }
    markSessionActiveAndCloseStartup();
    showToast('Sesión anterior restaurada.', 'success');
  };

  const handleStartupOpenSavedWork = (workId: string) => {
    const found = reviewsDb.find((w) => w.id === workId);
    if (!found) return;
    if (!user && authMode === 'pending') {
      localStorage.setItem(STORAGE_KEYS.USER_MODE_PREF, 'guest');
      setAuthMode('guest');
    }
    const nextWs: WorkspaceState = {
      tabs: [normalizeReviewItem(JSON.parse(JSON.stringify(found)))],
      activeTabIndex: 0,
    };
    setWorkspace(nextWs);
    persistWorkspaceAndDb(nextWs, {immediateCloud: true});
    markSessionActiveAndCloseStartup();
    showToast(`Continuando "${found.title}".`, 'success');
  };

  // ==========================================
  // GESTIÓN MULTI-PESTAÑA
  // ==========================================
  const switchToTab = (targetIndex: number) => {
    if (targetIndex === workspace.activeTabIndex) return;
    if (targetIndex < 0 || targetIndex >= workspace.tabs.length) return;
    const nextWs: WorkspaceState = {
      ...workspace,
      activeTabIndex: targetIndex,
    };
    setWorkspace(nextWs);
    persistWorkspaceAndDb(nextWs, {immediateCloud: true});
  };

  const createNewTab = (announce = true) => {
    const nextTabs = [...workspace.tabs, createBlankReviewObject('Videojuego')];
    const nextWs: WorkspaceState = {
      tabs: nextTabs,
      activeTabIndex: nextTabs.length - 1,
    };
    setWorkspace(nextWs);
    persistWorkspaceAndDb(nextWs, {immediateCloud: true, skipDbUpsert: true});
    if (announce) {
      showToast(`Pestaña #${nextTabs.length} creada.`, 'info');
    }
  };

  const executeCloseTabWithoutSaving = (
    tabIndex: number,
    purgeFromDb: boolean,
  ) => {
    const targetTab = workspace.tabs[tabIndex];
    if (purgeFromDb && targetTab) {
      setReviewsDb((prev) => {
        const next = prev.filter((item) => item.id !== targetTab.id);
        try {
          localStorage.setItem(STORAGE_KEYS.REVIEWS_DB, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      if (user) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setPendingSyncCount(enqueueOfflineReviewDelete(targetTab.id));
        } else {
          deleteReviewFromCloud(user.uid, targetTab.id).catch((err) => {
            if (isOfflineOrNetworkError(err)) {
              setPendingSyncCount(enqueueOfflineReviewDelete(targetTab.id));
            }
          });
        }
      }
    }

    const nextTabs = workspace.tabs.filter((_, i) => i !== tabIndex);
    const finalTabs =
      nextTabs.length > 0 ? nextTabs : [createBlankReviewObject('Videojuego')];
    const nextIdx =
      workspace.activeTabIndex >= finalTabs.length
        ? finalTabs.length - 1
        : workspace.activeTabIndex;
    const nextWs: WorkspaceState = {tabs: finalTabs, activeTabIndex: nextIdx};
    setWorkspace(nextWs);
    persistWorkspaceAndDb(nextWs, {immediateCloud: true, skipDbUpsert: true});
  };

  const requestCloseTab = (tabIndex: number) => {
    const targetTab = workspace.tabs[tabIndex];
    if (!targetTab) return;
    if (!tabHasUserContent(targetTab)) {
      executeCloseTabWithoutSaving(tabIndex, false);
      return;
    }
    setGuardState({
      isOpen: true,
      action: 'close_tab',
      targetTabIndex: tabIndex,
      heading: '¿Deseas guardar esta pestaña antes de cerrarla?',
    });
  };

  const requestNewReview = () => {
    if (!tabHasUserContent(activeTab)) {
      const nextTabs = workspace.tabs.map((t, i) =>
        i === workspace.activeTabIndex
          ? createBlankReviewObject(activeTab.category || 'Videojuego')
          : t,
      );
      const nextWs: WorkspaceState = {
        tabs: nextTabs,
        activeTabIndex: workspace.activeTabIndex,
      };
      setWorkspace(nextWs);
      persistWorkspaceAndDb(nextWs, {immediateCloud: true, skipDbUpsert: true});
      showToast('Plantilla lista para una nueva reseña.', 'info');
      return;
    }

    setGuardState({
      isOpen: true,
      action: 'reset_current',
      targetTabIndex: workspace.activeTabIndex,
      heading: '¿Qué deseas hacer con la reseña actual?',
    });
  };

  const saveTabToDatabaseExplicitly = async (
    tab: ReviewItem,
    markAsCompleted: boolean,
  ): Promise<ReviewItem> => {
    const m = calculateMetricsForTab(tab);
    const record: ReviewItem = {
      ...JSON.parse(JSON.stringify(tab)),
      isCompleted: Boolean(markAsCompleted),
      title: (tab.title || '').trim() || `${tab.category} sin título`,
      score10: m.score10,
      steamLabel: m.steamLabel,
      posPercent: m.posPercent,
      negPercent: m.negPercent,
      updatedAt: new Date().toISOString(),
    };

    setReviewsDb((prev) => {
      const idx = prev.findIndex((item) => item.id === record.id);
      const next =
        idx >= 0
          ? prev.map((item, i) => (i === idx ? record : item))
          : [record, ...prev];
      try {
        localStorage.setItem(STORAGE_KEYS.REVIEWS_DB, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    if (user) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setPendingSyncCount(enqueueOfflineReviewUpsert(record));
      } else {
        try {
          await saveReviewToCloud(user.uid, record);
        } catch (err) {
          if (isOfflineOrNetworkError(err)) {
            setPendingSyncCount(enqueueOfflineReviewUpsert(record));
          }
        }
      }
    }

    return record;
  };

  const confirmGuardSaveAndContinue = async () => {
    setGuardState((prev) => ({...prev, isOpen: false}));
    if (
      guardState.action === 'close_tab' &&
      guardState.targetTabIndex !== null
    ) {
      const tab = workspace.tabs[guardState.targetTabIndex];
      if (tab) {
        await saveTabToDatabaseExplicitly(tab, tab.isCompleted);
        executeCloseTabWithoutSaving(guardState.targetTabIndex, false);
        showToast(`"${tab.title || 'Reseña'}" guardada en Mis Obras.`, 'success');
      }
    } else {
      await saveTabToDatabaseExplicitly(activeTab, activeTab.isCompleted);
      const savedName = (activeTab.title || '').trim() || activeTab.category;
      const nextTabs = workspace.tabs.map((t, i) =>
        i === workspace.activeTabIndex
          ? createBlankReviewObject(activeTab.category || 'Videojuego')
          : t,
      );
      const nextWs: WorkspaceState = {
        tabs: nextTabs,
        activeTabIndex: workspace.activeTabIndex,
      };
      setWorkspace(nextWs);
      persistWorkspaceAndDb(nextWs, {immediateCloud: true, skipDbUpsert: true});
      showToast(`"${savedName}" guardada. Nueva plantilla lista.`, 'success');
    }
  };

  const confirmGuardDiscardAndPurge = () => {
    setGuardState((prev) => ({...prev, isOpen: false}));
    if (
      guardState.action === 'close_tab' &&
      guardState.targetTabIndex !== null
    ) {
      executeCloseTabWithoutSaving(guardState.targetTabIndex, true);
      showToast('Pestaña cerrada y datos eliminados.', 'warning');
    } else {
      const targetId = activeTab.id;
      setReviewsDb((prev) => {
        const next = prev.filter((item) => item.id !== targetId);
        try {
          localStorage.setItem(STORAGE_KEYS.REVIEWS_DB, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      if (user) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setPendingSyncCount(enqueueOfflineReviewDelete(targetId));
        } else {
          deleteReviewFromCloud(user.uid, targetId).catch((err) => {
            if (isOfflineOrNetworkError(err)) {
              setPendingSyncCount(enqueueOfflineReviewDelete(targetId));
            }
          });
        }
      }

      const nextTabs = workspace.tabs.map((t, i) =>
        i === workspace.activeTabIndex
          ? createBlankReviewObject(activeTab.category || 'Videojuego')
          : t,
      );
      const nextWs: WorkspaceState = {
        tabs: nextTabs,
        activeTabIndex: workspace.activeTabIndex,
      };
      setWorkspace(nextWs);
      persistWorkspaceAndDb(nextWs, {immediateCloud: true, skipDbUpsert: true});
      showToast(
        'Reseña actual borrada por completo. Plantilla limpia.',
        'warning',
      );
    }
  };

  // ==========================================
  // ACCIONES DE LA FICHA, SESIONES, PUNTOS Y APARTADOS
  // ==========================================
  const handleSetCategory = (category: MediaCategory) => {
    updateActiveTab(
      (tab) => {
        const allEmpty = (tab.sections || []).every(
          (s) => !(s.content || '').trim() && !s.rating,
        );
        const nextSections =
          allEmpty && tab.category !== category
            ? createSectionsFromPreset(getPresetSectionsForCategory(category))
            : tab.sections;
        return {...tab, category, sections: nextSections};
      },
      {immediateCloud: true},
    );
  };

  const handleAddSessionLog = (e: React.FormEvent) => {
    e.preventDefault();
    const progress = sessionProgressTag.trim();
    const notes = sessionNotesInput.trim();
    if (!notes && !progress) {
      showToast(
        'Escribe el avance o notas de la sesión antes de registrar.',
        'warning',
      );
      return;
    }

    const now = new Date();
    const dateStr =
      now.toLocaleDateString('es-MX', {day: '2-digit', month: 'short'}) +
      ' ' +
      now.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});

    const newNumber = activeTab.sessions.length + 1;
    updateActiveTab(
      (tab) => ({
        ...tab,
        sessions: [
          ...tab.sessions,
          {
            id: `ses_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
            number: tab.sessions.length + 1,
            date: dateStr,
            progress: progress || 'Avance registrado',
            notes: notes || 'Sin notas detalladas.',
          },
        ],
      }),
      {immediateCloud: true},
    );

    setSessionProgressTag('');
    setSessionNotesInput('');
    showToast(`Sesión #${newNumber} guardada.`, 'success');
  };

  const handleDeleteSession = (sessionId: string) => {
    updateActiveTab(
      (tab) => ({
        ...tab,
        sessions: tab.sessions
          .filter((s) => s.id !== sessionId)
          .map((s, idx) => ({...s, number: idx + 1})),
      }),
      {immediateCloud: true},
    );
  };

  const handleConvertSessionToPoint = (
    sessionId: string,
    type: 'pos' | 'neg',
  ) => {
    const ses = activeTab.sessions.find((s) => s.id === sessionId);
    if (!ses) return;

    const pt = {
      id: `pt_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      text: `[Sesión #${ses.number}] ${ses.notes}`,
      weight: 3,
    };

    updateActiveTab(
      (tab) => ({
        ...tab,
        positives: type === 'pos' ? [...tab.positives, pt] : tab.positives,
        negatives: type === 'neg' ? [...tab.negatives, pt] : tab.negatives,
      }),
      {immediateCloud: true},
    );

    showToast(
      type === 'pos'
        ? 'Nota enviada a Puntos Positivos (3/5).'
        : 'Nota enviada a Puntos Negativos (3/5).',
      type === 'pos' ? 'success' : 'warning',
    );
  };

  const handleAddPoint = (e: React.FormEvent, type: 'pos' | 'neg') => {
    e.preventDefault();
    const text = (type === 'pos' ? inputPosText : inputNegText).trim();
    const weight = type === 'pos' ? inputPosWeight : inputNegWeight;

    if (!text) {
      showToast('Escribe la descripción antes de agregar.', 'warning');
      return;
    }

    const pt = {
      id: `pt_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      text,
      weight,
    };

    updateActiveTab(
      (tab) => ({
        ...tab,
        positives: type === 'pos' ? [...tab.positives, pt] : tab.positives,
        negatives: type === 'neg' ? [...tab.negatives, pt] : tab.negatives,
      }),
      {immediateCloud: true},
    );

    if (type === 'pos') setInputPosText('');
    else setInputNegText('');
  };

  const handleApplySectionPreset = (category: MediaCategory) => {
    const preset = getPresetSectionsForCategory(category);
    updateActiveTab(
      (tab) => ({...tab, sections: createSectionsFromPreset(preset)}),
      {immediateCloud: true},
    );
    showToast(`Plantilla de ${category} cargada.`, 'info');
  };

  const handleAddCustomSection = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newSectionTitle.trim();
    if (!title) {
      showToast('Escribe un nombre para el nuevo apartado.', 'warning');
      return;
    }
    updateActiveTab(
      (tab) => ({
        ...tab,
        sections: [
          ...tab.sections,
          {
            id: `sec_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            icon: newSectionIcon,
            title,
            rating: '',
            content: '',
          },
        ],
      }),
      {immediateCloud: true},
    );
    setNewSectionTitle('');
    showToast(`Apartado "${title}" agregado.`, 'success');
  };

  const handleMoveSection = (id: string, direction: -1 | 1) => {
    updateActiveTab(
      (tab) => {
        const idx = tab.sections.findIndex((s) => s.id === id);
        if (idx === -1) return tab;
        const target = idx + direction;
        if (target < 0 || target >= tab.sections.length) return tab;
        const copy = [...tab.sections];
        const temp = copy[idx];
        copy[idx] = copy[target];
        copy[target] = temp;
        return {...tab, sections: copy};
      },
      {immediateCloud: true},
    );
  };

  // ==========================================
  // GENERADOR DE OPINIÓN (3 MODOS)
  // ==========================================
  const handleGenerateOpinion = async () => {
    const scopeBanner = activeTab.isCompleted
      ? '=== RESEÑA FINAL COMPLETADA ===\n\n'
      : '=== IMPRESIONES HASTA EL MOMENTO (EN PROGRESO) ===\n\n';

    if (activeTab.generationMode === 'manual') {
      const manualText = compileManualSections(activeTab);
      if (!manualText) {
        showToast(
          'Escribe contenido o nota en al menos un apartado detallado.',
          'warning',
        );
        return;
      }
      const result = scopeBanner + manualText;
      updateActiveTab((tab) => ({...tab, verdictText: result}), {
        immediateCloud: true,
      });
      showToast('Análisis manual compilado.', 'success');
      return;
    }

    if (
      metrics.totalWeight === 0 &&
      activeTab.sections.every((s) => !(s.content || '').trim())
    ) {
      showToast(
        'Agrega puntos +/- o notas en los apartados antes de generar.',
        'warning',
      );
      return;
    }

    setAiLoading(true);
    const promptText = `
Eres el analista principal de "Cisteks Studio Analysis".
Redacta una crítica en español de máximo 2 párrafos bien estructurados, directa y objetiva (sin viñetas, solo prosa fluida).
DATOS DE LA OBRA:
- Título: ${activeTab.title || 'Obra sin título'}
- Categoría: ${activeTab.category}
- Estado: ${activeTab.isCompleted ? 'RESEÑA FINAL COMPLETADA (obra terminada al 100%)' : 'IMPRESIONES HASTA EL MOMENTO (obra aún en progreso/sin terminar; acláralo en el texto)'}
- Progreso: ${activeTab.duration || 'No especificado'}
- Puntuación en Análisis por Puntos Final: ${metrics.score10 !== null ? metrics.score10 + '/10' : 'Sin puntos'} (${metrics.posPercent}% positivo vs ${metrics.negPercent}% negativo - ${metrics.steamLabel})

APARTADOS DETALLADOS DEL USUARIO:
${activeTab.sections.filter((s) => (s.content || '').trim() || s.rating).map((s) => `- ${s.title}${s.rating ? ' (' + s.rating + '/5)' : ''}: ${s.content}`).join('\n') || 'Ninguno'}

PUNTOS POSITIVOS (1/5 a 5/5):
${activeTab.positives.map((p) => `- [${p.weight}/5] ${p.text}`).join('\n') || 'Ninguno'}

PUNTOS NEGATIVOS (1/5 a 5/5):
${activeTab.negatives.map((n) => `- [${n.weight}/5] ${n.text}`).join('\n') || 'Ninguno'}

SESIONES REGISTRADAS:
${activeTab.sessions.map((s) => `- Sesión #${s.number} (${s.progress}): ${s.notes}`).join('\n') || 'Ninguna'}

Concluye claramente si la obra vale la pena o deja que desear según el peso real de lo positivo frente a lo negativo.
    `.trim();

    let generatedText = '';
    try {
      const response = await fetch('/api/generate-opinion', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({prompt: promptText}),
      });
      if (!response.ok) throw new Error('API unavailable');
      const data = await response.json();
      generatedText = typeof data?.text === 'string' ? data.text.trim() : '';
      if (!generatedText) throw new Error('Empty response');
    } catch {
      generatedText = buildOfflineSmartOpinion(activeTab, metrics);
    } finally {
      setAiLoading(false);
    }

    const finalText =
      activeTab.generationMode === 'hybrid'
        ? (() => {
            const manualPart = compileManualSections(activeTab);
            return (
              scopeBanner +
              (manualPart ? manualPart + '\n\n' : '') +
              '🤖 VEREDICTO EJECUTIVO IA (CISTEKS STUDIO ANALYSIS):\n' +
              generatedText
            );
          })()
        : scopeBanner + generatedText;

    updateActiveTab((tab) => ({...tab, verdictText: finalText}), {
      immediateCloud: true,
    });
    showToast('Opinión generada correctamente.', 'success');
  };

  // ==========================================
  // GUARDAR Y CONTINUAR / FINALIZAR RESEÑA
  // ==========================================
  const handleSaveAndContinueLater = async () => {
    const saved = await saveTabToDatabaseExplicitly(activeTab, false);
    const nextTabs = workspace.tabs.map((t, i) =>
      i === workspace.activeTabIndex
        ? createBlankReviewObject(activeTab.category || 'Videojuego')
        : t,
    );
    const nextWs: WorkspaceState = {
      tabs: nextTabs,
      activeTabIndex: workspace.activeTabIndex,
    };
    setWorkspace(nextWs);
    persistWorkspaceAndDb(nextWs, {immediateCloud: true, skipDbUpsert: true});
    setArchiveModalState({record: saved, isFinal: false});
  };

  const handleFinalizeReview = async () => {
    const saved = await saveTabToDatabaseExplicitly(activeTab, true);
    const nextTabs = workspace.tabs.map((t, i) =>
      i === workspace.activeTabIndex
        ? createBlankReviewObject(activeTab.category || 'Videojuego')
        : t,
    );
    const nextWs: WorkspaceState = {
      tabs: nextTabs,
      activeTabIndex: workspace.activeTabIndex,
    };
    setWorkspace(nextWs);
    persistWorkspaceAndDb(nextWs, {immediateCloud: true, skipDbUpsert: true});
    setArchiveModalState({record: saved, isFinal: true});
  };

  // ==========================================
  // COPIADO EN 1 CLIC
  // ==========================================
  const copyToClipboard = (text: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.style.position = 'fixed';
        temp.style.left = '-9999px';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      });
    } else {
      const temp = document.createElement('textarea');
      temp.value = text;
      temp.style.position = 'fixed';
      temp.style.left = '-9999px';
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
    }
  };

  const handleCopyFormatted = (format: 'clean' | 'bbcode') => {
    const text = buildFormattedTextForWork(activeTab, format);
    copyToClipboard(text);
    showToast(
      format === 'bbcode'
        ? '¡Reseña copiada en BBCode!'
        : '¡Reseña copiada en Texto Limpio!',
      'success',
    );
  };

  const handleInstagramShare = (review: ReviewItem) => {
    const caption = buildSocialShareCaption(review);
    copyToClipboard(caption);
    const createdCard = downloadInstagramScoreCard(review);
    showToast(
      createdCard
        ? 'Imagen de calificación descargada y texto copiado para publicar en Instagram.'
        : 'Texto copiado al portapapeles para compartir en Instagram.',
      'success',
    );
  };

  const handleNativeSocialShare = async (review: ReviewItem) => {
    const caption = buildSocialShareCaption(review);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${review.title || review.category} — Cisteks Studio Analysis`,
          text: caption,
          url: resolveShareAppUrl(),
        });
        return;
      } catch {
        // Usuario canceló o navegador bloqueó share nativo
      }
    }
    copyToClipboard(`${caption}\n${resolveShareAppUrl()}`);
    showToast('Resumen y enlace copiados para compartir.', 'success');
  };

  // ==========================================
  // HISTORIAL DRAWER ACCIONES
  // ==========================================
  const handleOpenSavedWorkInTab = (workId: string, inNewTab: boolean) => {
    const found = reviewsDb.find((w) => w.id === workId);
    if (!found) return;

    const existingIdx = workspace.tabs.findIndex((t) => t.id === workId);
    if (existingIdx >= 0) {
      const nextWs = {...workspace, activeTabIndex: existingIdx};
      setWorkspace(nextWs);
      persistWorkspaceAndDb(nextWs, {immediateCloud: true});
      setHistoryDrawer((prev) => ({...prev, isOpen: false}));
      showToast(
        `"${found.title}" ya estaba abierta en la pestaña #${existingIdx + 1}.`,
        'info',
      );
      return;
    }

    const cloned = normalizeReviewItem(JSON.parse(JSON.stringify(found)));
    let nextWs: WorkspaceState;
    if (inNewTab) {
      const nextTabs = [...workspace.tabs, cloned];
      nextWs = {tabs: nextTabs, activeTabIndex: nextTabs.length - 1};
    } else {
      const nextTabs = workspace.tabs.map((t, i) =>
        i === workspace.activeTabIndex ? cloned : t,
      );
      nextWs = {tabs: nextTabs, activeTabIndex: workspace.activeTabIndex};
    }

    setWorkspace(nextWs);
    persistWorkspaceAndDb(nextWs, {immediateCloud: true});
    setHistoryDrawer((prev) => ({...prev, isOpen: false}));
    showToast(`"${cloned.title}" abierta correctamente.`, 'success');
  };

  const handleDeleteHistoryItem = async (workId: string) => {
    setReviewsDb((prev) => {
      const next = prev.filter((w) => w.id !== workId);
      try {
        localStorage.setItem(STORAGE_KEYS.REVIEWS_DB, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (user) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setPendingSyncCount(enqueueOfflineReviewDelete(workId));
      } else {
        try {
          await deleteReviewFromCloud(user.uid, workId);
        } catch (err) {
          if (isOfflineOrNetworkError(err)) {
            setPendingSyncCount(enqueueOfflineReviewDelete(workId));
          }
        }
      }
    }
    showToast('Obra eliminada del historial.', 'warning');
  };

  // ==========================================
  // SERVIDOR COMUNITARIO (PERFILES, PUBLICAR Y ANALIZAR)
  // ==========================================
  const handleSelectMediaFromSearch = async (item: MediaSearchResult) => {
    const targetCategory = item.category;
    const workKey = item.workKey || buildWorkKey(item.title, targetCategory);
    const profileId =
      item.workProfileId || buildWorkProfileId(item.title, targetCategory);
    const currentTabId = activeTab.id;

    let resolvedPlatform = item.platform || '';
    let resolvedGenre = item.genre || '';
    let resolvedYear = item.releaseYear || '';
    let resolvedCover = item.coverImage || '';
    let resolvedSummary = item.summary || '';

    updateActiveTab(
      (tab) => {
        const allEmpty = (tab.sections || []).every(
          (s) => !(s.content || '').trim() && !s.rating,
        );
        const nextSections =
          allEmpty && tab.category !== targetCategory
            ? createSectionsFromPreset(
                getPresetSectionsForCategory(targetCategory),
              )
            : tab.sections;
        return {
          ...tab,
          title: item.title,
          category: targetCategory,
          platform: resolvedPlatform || tab.platform,
          genre: resolvedGenre || tab.genre,
          sections: nextSections,
          workProfileId: profileId,
          workKey,
          coverImage: resolvedCover || tab.coverImage || '',
          releaseYear: resolvedYear || tab.releaseYear || '',
          summary: resolvedSummary || tab.summary || '',
          externalSource: item.source,
          externalId: item.externalId,
        };
      },
      {immediateCloud: true},
    );

    // Enriquecer detalles de Steam si faltan género o sinopsis
    if (
      item.source === 'steam' &&
      item.externalId.startsWith('steam_') &&
      (!resolvedGenre || !resolvedSummary)
    ) {
      try {
        const detailRes = await fetch(
          `/api/media-details?externalId=${encodeURIComponent(item.externalId)}`,
        );
        if (detailRes.ok) {
          const detailData = await detailRes.json();
          if (detailData?.details) {
            resolvedPlatform = detailData.details.platform || resolvedPlatform;
            resolvedGenre = detailData.details.genre || resolvedGenre;
            resolvedYear = detailData.details.releaseYear || resolvedYear;
            resolvedCover = detailData.details.coverImage || resolvedCover;
            resolvedSummary = detailData.details.summary || resolvedSummary;

            updateActiveTab(
              (tab) =>
                tab.id === currentTabId && tab.workProfileId === profileId
                  ? {
                      ...tab,
                      platform: resolvedPlatform || tab.platform,
                      genre: resolvedGenre || tab.genre,
                      coverImage: resolvedCover || tab.coverImage || '',
                      releaseYear: resolvedYear || tab.releaseYear || '',
                      summary: resolvedSummary || tab.summary || '',
                    }
                  : tab,
              {immediateCloud: true},
            );
          }
        }
      } catch {
        // Ignorar si falla enriquecimiento opcional
      }
    }

    if (user) {
      const profilePayload = {
        title: item.title,
        category: targetCategory,
        platform: resolvedPlatform,
        genre: resolvedGenre,
        releaseYear: resolvedYear,
        coverImage: resolvedCover,
        summary: resolvedSummary,
        source: item.source,
        externalId: item.externalId,
        workKey,
      };
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setPendingSyncCount(enqueueOfflineWorkProfile(profilePayload));
        showToast(
          `Ficha completada offline para "${item.title}". Se sincronizará al volver internet.`,
          'info',
        );
      } else {
        try {
          const {profile, created} = await ensureWorkProfileInCloud(
            user,
            profilePayload,
          );

          updateActiveTab(
            (tab) =>
              tab.id === currentTabId
                ? {
                    ...tab,
                    workProfileId: profile.id,
                    workKey: profile.workKey,
                  }
                : tab,
            {immediateCloud: true},
          );

          showToast(
            created
              ? `Perfil comunitario creado para "${profile.title}". Las calificaciones se sumarán en su ficha.`
              : `Perfil comunitario vinculado: "${profile.title}".`,
            'success',
          );
        } catch (err) {
          console.error('Error ensuring work profile:', err);
          if (isOfflineOrNetworkError(err)) {
            setPendingSyncCount(enqueueOfflineWorkProfile(profilePayload));
          }
          showToast(`Ficha completada para "${item.title}".`, 'info');
        }
      }
    } else {
      showToast(
        `Ficha completada para "${item.title}". Inicia sesión con Google para sincronizar su perfil comunitario.`,
        'info',
      );
    }
  };

  const handleUnlinkWorkProfile = () => {
    updateActiveTab(
      (tab) => ({
        ...tab,
        workProfileId: '',
        workKey: '',
        coverImage: '',
        releaseYear: '',
        summary: '',
        externalSource: '',
        externalId: '',
      }),
      {immediateCloud: true},
    );
    showToast('Perfil comunitario desvinculado de esta pestaña.', 'info');
  };

  const handleOpenActiveCommunityProfile = () => {
    const key =
      activeTab.workKey || buildWorkKey(activeTab.title, activeTab.category);
    setCommunityInitialWorkKey(key);
    setShowCommunityModal(true);
  };

  const handleAnalyzeWorkFromCommunity = (work: CommunityWorkAggregate) => {
    const existingIdx = workspace.tabs.findIndex(
      (t) =>
        (t.workProfileId && t.workProfileId === work.workProfileId) ||
        buildWorkKey(t.title, t.category) === work.workKey,
    );

    if (existingIdx >= 0) {
      const nextWs: WorkspaceState = {
        ...workspace,
        activeTabIndex: existingIdx,
      };
      setWorkspace(nextWs);
      persistWorkspaceAndDb(nextWs, {immediateCloud: true});
      setShowCommunityModal(false);
      setCommunityInitialWorkKey(null);
      showToast(
        `"${work.title}" ya estaba abierta en la pestaña #${existingIdx + 1}.`,
        'info',
      );
      return;
    }

    const baseTab = createBlankReviewObject(work.category);
    const preparedTab: ReviewItem = {
      ...baseTab,
      title: work.title,
      category: work.category,
      platform: work.platform || '',
      genre: work.genre || '',
      workProfileId: work.workProfileId,
      workKey: work.workKey,
      coverImage: work.coverImage || '',
      releaseYear: work.releaseYear || '',
      summary: work.summary || '',
      externalSource: work.source || 'community',
    };

    let nextWs: WorkspaceState;
    if (!tabHasUserContent(activeTab)) {
      const nextTabs = workspace.tabs.map((t, i) =>
        i === workspace.activeTabIndex ? {...preparedTab, id: t.id} : t,
      );
      nextWs = {tabs: nextTabs, activeTabIndex: workspace.activeTabIndex};
    } else {
      const nextTabs = [...workspace.tabs, preparedTab];
      nextWs = {tabs: nextTabs, activeTabIndex: nextTabs.length - 1};
    }

    setWorkspace(nextWs);
    persistWorkspaceAndDb(nextWs, {immediateCloud: true});
    setShowCommunityModal(false);
    setCommunityInitialWorkKey(null);
    showToast(
      `"${work.title}" vinculada a tu espacio de análisis para calificar.`,
      'success',
    );
  };

  const handlePublishReviewToCommunity = async (reviewToPublish: ReviewItem) => {
    if (!user) {
      showToast(
        'Inicia sesión con Google para publicar reseñas en el Servidor Comunitario.',
        'warning',
      );
      return;
    }
    if (!tabHasUserContent(reviewToPublish)) {
      showToast(
        'Agrega un título o puntos antes de publicar en la comunidad.',
        'warning',
      );
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setPendingSyncCount(enqueueOfflineCommunityPublish(reviewToPublish));
      showToast(
        `Sin conexión: "${reviewToPublish.title || reviewToPublish.category}" quedó en cola y se publicará automáticamente al volver internet.`,
        'info',
      );
      return;
    }

    setPublishingCommunity(true);
    try {
      await publishReviewToCommunity(user, reviewToPublish);
      const key =
        reviewToPublish.workKey ||
        buildWorkKey(reviewToPublish.title, reviewToPublish.category);
      setCommunityInitialWorkKey(key);
      showToast(
        `"${reviewToPublish.title || reviewToPublish.category}" publicada en el Servidor Comunitario.`,
        'success',
      );
      setShowCommunityModal(true);
    } catch (err) {
      console.error('Error publishing to community:', err);
      if (isOfflineOrNetworkError(err)) {
        setPendingSyncCount(enqueueOfflineCommunityPublish(reviewToPublish));
        showToast(
          'Sin red detectada: la publicación se enviará al recuperar conexión.',
          'warning',
        );
      } else {
        showToast('No se pudo publicar en el servidor comunitario.', 'error');
      }
    } finally {
      setPublishingCommunity(false);
    }
  };

  const handleDeleteCommunityPost = async (postId: string) => {
    try {
      await deleteCommunityPost(postId);
      showToast('Publicación eliminada del Servidor Comunitario.', 'warning');
    } catch (err) {
      console.error('Error deleting community post:', err);
      showToast('No se pudo eliminar la publicación.', 'error');
    }
  };

  // ==========================================
  // RESPALDO EXTERNO (.JSON / .TXT) Y .EXE
  // ==========================================
  const handleDownloadBackupJson = async () => {
    const today = new Date().toISOString().split('T')[0];
    const filename = `Cisteks_Studio_Respaldo_${today}.json`;
    const backupPayload = {
      app: 'Cisteks Studio Analysis',
      version: '2.0',
      exportedAt: new Date().toISOString(),
      reviewsDatabase: reviewsDb,
      activeWorkspace: workspace,
    };

    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    const stamp =
      new Date().toLocaleDateString('es-MX', {day: '2-digit', month: 'short'}) +
      ' ' +
      new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
    localStorage.setItem(STORAGE_KEYS.LAST_BACKUP, stamp);
    setLastBackupLabel(stamp);
    if (user) {
      ensureUserProfile(user, stamp).catch(console.error);
    }
    showToast(`Respaldo descargado: ${filename}`, 'success');
  };

  const importOriginFromStartupRef = useRef(false);

  const handleTriggerJsonImport = (fromStartup = false) => {
    importOriginFromStartupRef.current = fromStartup;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || ''));
        if (!parsed || typeof parsed !== 'object') throw new Error('Invalid');

        let incomingReviews: ReviewItem[] = [];
        if (Array.isArray(parsed.reviewsDatabase)) {
          incomingReviews = parsed.reviewsDatabase.map((r: Partial<ReviewItem>) =>
            normalizeReviewItem(r),
          );
        } else if (Array.isArray(parsed.savedReviews)) {
          incomingReviews = parsed.savedReviews.map((r: Partial<ReviewItem>) =>
            normalizeReviewItem(r),
          );
        } else if (parsed.title !== undefined) {
          incomingReviews = [normalizeReviewItem(parsed)];
        }

        const incomingWs: WorkspaceState | null =
          parsed.activeWorkspace && Array.isArray(parsed.activeWorkspace.tabs)
            ? {
                tabs: parsed.activeWorkspace.tabs.map((t: Partial<ReviewItem>) =>
                  normalizeReviewItem(t),
                ),
                activeTabIndex: Number(parsed.activeWorkspace.activeTabIndex) || 0,
              }
            : null;

        if (incomingReviews.length === 0 && !incomingWs) {
          throw new Error('No reviews');
        }

        setPendingImport({
          fileName: file.name,
          reviewsDatabase: incomingReviews,
          activeWorkspace: incomingWs,
          fromStartup: importOriginFromStartupRef.current,
        });
      } catch {
        showToast(
          'El archivo seleccionado no es un respaldo JSON válido de Cisteks Studio Analysis.',
          'error',
        );
      }
    };
    reader.readAsText(file);
  };

  const handleApplyImport = async (mode: 'merge' | 'replace') => {
    if (!pendingImport) return;

    const incomingList = pendingImport.reviewsDatabase;
    let nextDb: ReviewItem[] = [];

    if (mode === 'replace') {
      nextDb = incomingList;
      if (
        pendingImport.activeWorkspace &&
        pendingImport.activeWorkspace.tabs.length > 0
      ) {
        setWorkspace(pendingImport.activeWorkspace);
        persistWorkspaceAndDb(pendingImport.activeWorkspace, {
          immediateCloud: true,
          skipDbUpsert: true,
        });
      } else if (incomingList.length > 0) {
        const nextWs: WorkspaceState = {
          tabs: [JSON.parse(JSON.stringify(incomingList[0]))],
          activeTabIndex: 0,
        };
        setWorkspace(nextWs);
        persistWorkspaceAndDb(nextWs, {
          immediateCloud: true,
          skipDbUpsert: true,
        });
      }
    } else {
      const mapById = new Map<string, ReviewItem>();
      reviewsDb.forEach((item) => mapById.set(item.id, item));
      incomingList.forEach((item) => mapById.set(item.id, item));
      nextDb = Array.from(mapById.values());
    }

    setReviewsDb(nextDb);
    try {
      localStorage.setItem(STORAGE_KEYS.REVIEWS_DB, JSON.stringify(nextDb));
    } catch {
      // ignore
    }
    if (user) {
      for (const item of incomingList.slice(0, 100)) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          enqueueOfflineReviewUpsert(item);
        } else {
          try {
            await saveReviewToCloud(user.uid, item);
          } catch (err) {
            if (isOfflineOrNetworkError(err)) {
              enqueueOfflineReviewUpsert(item);
            }
          }
        }
      }
      setPendingSyncCount(getOfflineQueueCount());
    }

    if (pendingImport.fromStartup) {
      markSessionActiveAndCloseStartup();
    }

    setPendingImport(null);
    setShowBackupModal(false);
    showToast(
      mode === 'replace'
        ? 'Historial reemplazado con el respaldo externo.'
        : 'Respaldo externo combinado sin duplicados.',
      'success',
    );
  };

  const handleExportTxt = () => {
    if (reviewsDb.length === 0) {
      showToast('No hay reseñas guardadas para exportar en texto.', 'warning');
      return;
    }

    const header = [
      '============================================================',
      'CISTEKS STUDIO ANALYSIS',
      `EXPORTACIÓN COMPLETA DE RESEÑAS (${reviewsDb.length} obras)`,
      `Fecha: ${new Date().toLocaleString('es-MX')}`,
      '============================================================\n\n',
    ].join('\n');

    const body = reviewsDb
      .map((item) => buildFormattedTextForWork(item, 'clean'))
      .join('\n\n\n');
    const blob = new Blob([header + body], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = new Date().toISOString().split('T')[0];
    a.href = url;
    a.download = `Cisteks_Studio_Resenas_${today}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Archivo .txt con todas tus reseñas descargado.', 'success');
  };

  const handleDownloadStandaloneHtml = async () => {
    try {
      const res = await fetch(
        '/assets/aistudio/Ckriecs_Studio_Analysis_09e12352.html',
      );
      if (!res.ok) throw new Error('not found');
      const html = await res.text();
      const blob = new Blob([html], {type: 'text/html;charset=utf-8'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'cisteks_studio_analysis.html';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Descargado cisteks_studio_analysis.html', 'success');
    } catch {
      showToast('No se pudo descargar el HTML portátil.', 'error');
    }
  };

  // Estadísticas calculadas
  const inProgressCount = reviewsDb.filter((r) => !r.isCompleted).length;
  const completedCount = reviewsDb.filter((r) => r.isCompleted).length;
  const verdictWordCount = activeTab.verdictText.trim()
    ? activeTab.verdictText.trim().split(/\s+/).length
    : 0;

  return (
    <div className="min-h-screen flex flex-col">
      {/* ================================================================= */}
      {/* BARRA SUPERIOR DE NAVEGACIÓN (HEADER)                             */}
      {/* ================================================================= */}
      <header className="bg-steam-topbar border-b border-black/60 sticky top-0 z-40 shadow-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          {/* Logo SVG personalizado Ckriecs Studio Analysis */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-[#2a475e] to-[#101822] border border-steam-blue/40 flex items-center justify-center shadow-md shrink-0">
              <svg
                className="w-6 h-6"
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
                <circle cx="9" cy="19" r="1.8" fill="#66c0f4" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-black tracking-wide text-white text-sm sm:text-lg uppercase truncate">
                  CISTEKS{' '}
                  <span className="text-steam-blue font-semibold">
                    STUDIO ANALYSIS
                  </span>
                </span>
                <span className="hidden lg:inline-block text-[10px] font-bold uppercase tracking-widest bg-steam-cardLight text-steam-blue px-2 py-0.5 rounded border border-steam-blue/30">
                  Cisteks Studio
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-steam-muted">
                <span className="inline-flex items-center gap-1.5 text-steam-pos font-medium">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      cloudSyncing
                        ? 'bg-steam-blue animate-ping'
                        : 'bg-steam-pos animate-pulse'
                    }`}
                  />
                  <span>
                    {cloudSyncing ? 'Sincronizando nube...' : autosaveTimeText}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Botones de Acción Rápida + Comunidad + Cuenta Google / Invitado + Instalar App */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-tour="tour-new-review"
              onClick={requestNewReview}
              title="Iniciar nueva reseña en esta pestaña (solicita guardar o cerrar la actual)"
              className="btn-steam-green flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded text-xs font-extrabold uppercase tracking-wider shadow cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              <span className="hidden sm:inline">+ Nueva Reseña</span>
            </button>

            <div
              data-tour="tour-community-header"
              className="flex items-center gap-1.5 sm:gap-2"
            >
              <button
                type="button"
                onClick={() => setShowCommunityModal(true)}
                title="Servidor Comunitario: ver análisis de otros usuarios y Puntaje General"
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded bg-steam-blue/20 hover:bg-steam-blue text-steam-blue hover:text-steam-topbar text-xs font-bold border border-steam-blue/40 transition shadow cursor-pointer"
              >
                <Globe className="w-4 h-4" />
                <span className="hidden lg:inline">Comunidad</span>
                <span className="bg-steam-topbar text-steam-pos px-1.5 py-0.2 rounded-full text-[11px] font-extrabold">
                  {communityPosts.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setHistoryDrawer((prev) => ({...prev, isOpen: !prev.isOpen}))
                }
                title="Ver obras en progreso e historial completado"
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded bg-steam-cardLight hover:bg-steam-blue hover:text-steam-topbar text-xs font-bold text-white border border-white/10 transition shadow cursor-pointer"
              >
                <Library className="w-4 h-4" />
                <span className="hidden md:inline">Mis Obras</span>
                <span className="bg-steam-topbar text-steam-blue px-1.5 py-0.2 rounded-full text-[11px] font-extrabold">
                  {reviewsDb.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowBackupModal(true)}
                title="Guardar externamente o restaurar historial en otra PC"
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded bg-steam-warn/15 hover:bg-steam-warn text-steam-warn hover:text-steam-topbar text-xs font-bold border border-steam-warn/40 transition shadow cursor-pointer"
              >
                <HardDriveDownload className="w-4 h-4" />
                <span className="hidden xl:inline">Respaldo</span>
              </button>

              <button
                type="button"
                onClick={() => setShowExeModal(true)}
                title="Instalar en Android, iOS o crear .EXE para Windows"
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded bg-steam-blue/15 hover:bg-steam-blue text-steam-blue hover:text-steam-topbar text-xs font-bold border border-steam-blue/30 transition cursor-pointer"
              >
                <MonitorSmartphone className="w-4 h-4" />
                <span className="hidden xl:inline">.EXE / Móvil</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTutorial(true)}
                title="Abrir tutorial interactivo paso a paso"
                className="p-2 rounded bg-[#101822] hover:bg-steam-cardLight text-steam-muted hover:text-white border border-white/10 transition cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </div>

            <PWAInstallButton compact />

            {/* Botón Google Sign-In o Estado Invitado */}
            {authReady && (
              user ? (
                <div className="flex items-center gap-1.5 bg-[#101822] border border-steam-pos/40 rounded px-2 py-1">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Google'}
                      className="w-6 h-6 rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <Cloud className="w-4 h-4 text-steam-pos" />
                  )}
                  <span className="hidden lg:inline text-xs font-bold text-white max-w-[95px] truncate">
                    {user.displayName?.split(' ')[0] || 'Google'}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOutToGuest}
                    title="Cerrar sesión de Google (volver a Modo Invitado)"
                    className="p-1 rounded hover:bg-steam-negBg text-steam-muted hover:text-white transition cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleSignInGoogle}
                  title="Iniciar sesión con Google para guardar en la nube (actualmente en Modo Invitado)"
                  className="flex items-center gap-1.5 px-2.5 py-2 rounded bg-[#101822] hover:bg-steam-cardLight text-white text-xs font-bold border border-white/15 transition cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-steam-blue" />
                  <span className="hidden sm:inline">
                    {authBusy ? 'Conectando...' : 'Google / Invitado'}
                  </span>
                </button>
              )
            )}
          </div>
        </div>

        {/* ================================================================= */}
        {/* BARRA MULTI-PESTAÑAS ACTIVAS (ESTILO STEAM)                       */}
        {/* ================================================================= */}
        <div
          data-tour="tour-tabs"
          className="bg-[#101822] border-t border-white/10"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1.5 py-1.5 overflow-x-auto tabs-scroll">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-steam-muted mr-1 shrink-0 hidden sm:inline">
              Pestañas Activas:
            </span>

            <div className="flex items-center gap-1.5">
              {workspace.tabs.map((tab, index) => {
                const isActive = index === workspace.activeTabIndex;
                const emoji = getCategoryEmoji(tab.category);
                const label =
                  (tab.title || '').trim() || `Nuevo Análisis #${index + 1}`;

                return (
                  <div
                    key={tab.id}
                    onClick={() => switchToTab(index)}
                    className={`group flex items-center gap-2 px-3 py-1.5 rounded-t-md border text-xs font-semibold cursor-pointer transition max-w-[210px] shrink-0 ${
                      isActive
                        ? 'bg-steam-card border-steam-blue/60 text-white shadow-md'
                        : 'bg-steam-topbar/80 border-white/10 text-steam-muted hover:text-white hover:bg-steam-card/60'
                    }`}
                  >
                    <span className="shrink-0">{emoji}</span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        tab.isCompleted ? 'bg-steam-pos' : 'bg-steam-warn'
                      }`}
                      title={tab.isCompleted ? 'Completado' : 'En progreso'}
                    />
                    <span className="truncate">{label}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        requestCloseTab(index);
                      }}
                      title="Cerrar pestaña"
                      className="ml-1 w-4 h-4 rounded hover:bg-steam-negBg hover:text-white flex items-center justify-center text-[13px] leading-none transition cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => createNewTab(true)}
              title="Abrir una nueva pestaña paralela sin cerrar las actuales"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-steam-card hover:bg-steam-cardLight text-steam-blue hover:text-white text-xs font-bold border border-steam-blue/30 transition shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva Pestaña</span>
            </button>
          </div>
        </div>
      </header>

      {/* Notificaciones Toast */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => {
          const colors = {
            success: 'bg-steam-posBg border-steam-pos text-white',
            warning: 'bg-[#4d3812] border-steam-warn text-steam-warn',
            error: 'bg-steam-negBg border-steam-neg text-white',
            info: 'bg-steam-topbar border-steam-blue text-steam-blue',
          };
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-lg border shadow-2xl text-xs font-semibold animate-modal ${colors[t.type]}`}
            >
              <span>{t.message}</span>
            </div>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* CONTENIDO PRINCIPAL DEL ESPACIO DE TRABAJO                        */}
      {/* ================================================================= */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 w-full flex-1">
        {/* Banner Contextual de Pestaña Activa */}
        <div className="bg-steam-card/90 border border-steam-blue/25 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-steam-blue/15 border border-steam-blue/30 flex items-center justify-center shrink-0 text-base">
              {getCategoryEmoji(activeTab.category)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-bold text-white truncate">
                  {activeTab.title.trim()
                    ? `${activeTab.title.trim()} (${activeTab.category})`
                    : `Nuevo Análisis (Pestaña ${workspace.activeTabIndex + 1})`}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#101822] text-steam-blue border border-steam-blue/20">
                  {activeTab.sessions.length}{' '}
                  {activeTab.sessions.length === 1 ? 'sesión' : 'sesiones'}
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-steam-cardLight/60 text-steam-text">
                  {workspace.tabs.length}{' '}
                  {workspace.tabs.length === 1
                    ? 'pestaña abierta'
                    : 'pestañas abiertas'}
                </span>
                {user ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-steam-posBg/35 text-steam-pos border border-steam-pos/30 inline-flex items-center gap-1">
                    <Cloud className="w-3 h-3" /> Cuenta Google
                  </span>
                ) : (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-steam-warn/15 text-steam-warn border border-steam-warn/30 inline-flex items-center gap-1">
                    <UserCheck className="w-3 h-3" /> Modo Invitado
                  </span>
                )}
              </div>
              <p className="text-[11px] text-steam-muted truncate">
                Puedes mantener abiertas varias pestañas (ej. una serie y un
                videojuego a la vez). Todo se guarda automáticamente.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                setHistoryDrawer({isOpen: true, tab: 'in_progress'})
              }
              className="px-2.5 py-1.5 rounded bg-[#101822] hover:bg-steam-cardLight text-xs font-semibold text-steam-warn border border-steam-warn/30 transition flex items-center gap-1.5 cursor-pointer"
            >
              <Hourglass className="w-3.5 h-3.5" />
              <span>En Progreso ({inProgressCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setHistoryDrawer({isOpen: true, tab: 'completed'})}
              className="px-2.5 py-1.5 rounded bg-[#101822] hover:bg-steam-cardLight text-xs font-semibold text-steam-pos border border-steam-pos/30 transition flex items-center gap-1.5 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Historial ({completedCount})</span>
            </button>
          </div>
        </div>

        {/* Grid Principal: 7 Cols Izquierda / 5 Cols Derecha */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* COLUMNA IZQUIERDA (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            {/* 1. Ficha Técnica de la Obra */}
            <section
              data-tour="tour-ficha"
              className="bg-steam-card/90 backdrop-blur border border-white/10 rounded-lg p-5 shadow-xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="text-sm font-bold uppercase tracking-wider text-steam-blue flex items-center gap-2">
                  <Clapperboard className="w-4 h-4" />
                  1. Ficha Técnica y Estado de Avance
                </h2>
                {activeTab.isCompleted ? (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded bg-steam-posBg/40 text-steam-pos border border-steam-pos/30 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Completado / Terminado
                  </span>
                ) : (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded bg-steam-warn/20 text-steam-warn border border-steam-warn/40 flex items-center gap-1.5">
                    <Hourglass className="w-3.5 h-3.5" />
                    En Progreso / Sin Terminar
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-7">
                  <label
                    htmlFor="workTitle"
                    className="block text-xs font-medium text-steam-muted mb-1.5"
                  >
                    Título de la Obra (Busca en Internet y Comunidad)
                  </label>
                  <TitleSearchInput
                    value={activeTab.title}
                    category={activeTab.category}
                    linkedProfileId={activeTab.workProfileId}
                    linkedCoverImage={activeTab.coverImage}
                    linkedReleaseYear={activeTab.releaseYear}
                    communityWorks={communityWorks}
                    onChangeTitle={(nextTitle) =>
                      updateActiveTab((tab) => {
                        const keepLink =
                          tab.workProfileId &&
                          buildWorkKey(nextTitle, tab.category) === tab.workKey;
                        return {
                          ...tab,
                          title: nextTitle,
                          ...(keepLink
                            ? {}
                            : {
                                workProfileId: '',
                                workKey: '',
                                coverImage: '',
                                releaseYear: '',
                                summary: '',
                                externalSource: '',
                                externalId: '',
                              }),
                        };
                      })
                    }
                    onBlurTitle={() =>
                      persistWorkspaceAndDb(workspace, {immediateCloud: true})
                    }
                    onSelectWork={handleSelectMediaFromSearch}
                    onUnlinkProfile={handleUnlinkWorkProfile}
                    onOpenCommunityProfile={handleOpenActiveCommunityProfile}
                  />
                </div>

                <div className="md:col-span-5">
                  <label className="block text-xs font-medium text-steam-muted mb-1.5">
                    Categoría / Tipo
                  </label>
                  <div className="grid grid-cols-3 gap-1 bg-[#101822] p-1 rounded border border-steam-cardLight">
                    {(
                      [
                        {key: 'Videojuego', emoji: '🎮', label: 'Juego'},
                        {key: 'Película', emoji: '🎬', label: 'Cine'},
                        {key: 'Serie', emoji: '📺', label: 'Serie'},
                        {key: 'Libro', emoji: '📚', label: 'Libro'},
                        {key: 'Página Web', emoji: '🌐', label: 'Web'},
                        {key: 'Tienda', emoji: '🛒', label: 'Tienda'},
                      ] as const
                    ).map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => handleSetCategory(c.key)}
                        className={`py-1.5 px-1.5 rounded text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
                          activeTab.category === c.key
                            ? 'bg-steam-cardLight text-white shadow'
                            : 'text-steam-muted hover:text-white'
                        }`}
                      >
                        <span>{c.emoji}</span>
                        <span className="truncate">{c.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="md:col-span-6">
                  <label
                    htmlFor="workPlatform"
                    className="block text-xs font-medium text-steam-muted mb-1.5"
                  >
                    {activeTab.category === 'Libro'
                      ? 'Editorial / Formato'
                      : activeTab.category === 'Página Web' ||
                          activeTab.category === 'Tienda'
                        ? 'Sitio Web / Plataforma / Sucursal'
                        : 'Plataforma / Streaming'}
                  </label>
                  <input
                    type="text"
                    id="workPlatform"
                    value={activeTab.platform}
                    onChange={(e) =>
                      updateActiveTab((tab) => ({
                        ...tab,
                        platform: e.target.value,
                      }))
                    }
                    onBlur={() =>
                      persistWorkspaceAndDb(workspace, {immediateCloud: true})
                    }
                    placeholder={
                      activeTab.category === 'Libro'
                        ? 'Ej. Minotauro, Kindle, Tapa dura...'
                        : activeTab.category === 'Página Web'
                          ? 'Ej. Web Desktop / App Móvil, github.com...'
                          : activeTab.category === 'Tienda'
                            ? 'Ej. Tienda Online, App, Amazon.com...'
                            : 'Ej. PC (Steam), PS5, Netflix, Max, IMAX...'
                    }
                    className="w-full bg-[#101822] border border-steam-cardLight focus:border-steam-blue rounded px-3.5 py-2 text-xs sm:text-sm text-white placeholder-steam-muted/50 focus:outline-none transition"
                  />
                </div>

                <div className="md:col-span-6">
                  <label
                    htmlFor="workGenre"
                    className="block text-xs font-medium text-steam-muted mb-1.5"
                  >
                    {activeTab.category === 'Libro'
                      ? 'Autor / Género Literario'
                      : activeTab.category === 'Página Web' ||
                          activeTab.category === 'Tienda'
                        ? 'Rubro / Tipo de Servicio'
                        : 'Género / Estudio'}
                  </label>
                  <input
                    type="text"
                    id="workGenre"
                    value={activeTab.genre}
                    onChange={(e) =>
                      updateActiveTab((tab) => ({...tab, genre: e.target.value}))
                    }
                    onBlur={() =>
                      persistWorkspaceAndDb(workspace, {immediateCloud: true})
                    }
                    placeholder={
                      activeTab.category === 'Libro'
                        ? 'Ej. Brandon Sanderson • Fantasía Épica'
                        : activeTab.category === 'Página Web'
                          ? 'Ej. Herramienta, Foro, Streaming, IA...'
                          : activeTab.category === 'Tienda'
                            ? 'Ej. Electrónica, Ropa, Marketplace...'
                            : 'Ej. RPG Acción, Thriller Sci-Fi, Drama...'
                    }
                    className="w-full bg-[#101822] border border-steam-cardLight focus:border-steam-blue rounded px-3.5 py-2 text-xs sm:text-sm text-white placeholder-steam-muted/50 focus:outline-none transition"
                  />
                </div>

                <div className="md:col-span-12">
                  <label
                    htmlFor="workDuration"
                    className="block text-xs font-medium text-steam-muted mb-1.5"
                  >
                    {activeTab.category === 'Videojuego'
                      ? 'Horas Jugadas / Progreso Actual'
                      : activeTab.category === 'Película'
                        ? 'Duración / Minuto Actual'
                        : activeTab.category === 'Serie'
                          ? 'Temporadas / Episodios Vistos'
                          : activeTab.category === 'Libro'
                            ? 'Páginas / Capítulo Leído'
                            : activeTab.category === 'Tienda'
                              ? 'Compra / Experiencia Evaluada'
                              : 'Tiempo de Uso / Versión Evaluada'}
                  </label>
                  <input
                    type="text"
                    id="workDuration"
                    value={activeTab.duration}
                    onChange={(e) =>
                      updateActiveTab((tab) => ({
                        ...tab,
                        duration: e.target.value,
                      }))
                    }
                    onBlur={() =>
                      persistWorkspaceAndDb(workspace, {immediateCloud: true})
                    }
                    placeholder={
                      activeTab.category === 'Videojuego'
                        ? 'Ej. 28.5 hrs • Acto II / Misión Principal'
                        : activeTab.category === 'Película'
                          ? 'Ej. 2h 35m • Vista completa'
                          : activeTab.category === 'Serie'
                            ? 'Ej. Temp 1 Ep 6 de 8'
                            : activeTab.category === 'Libro'
                              ? 'Ej. Pág. 240 / 510 • Terminado'
                              : activeTab.category === 'Tienda'
                                ? 'Ej. 3 pedidos realizados • Envío nacional'
                                : 'Ej. Uso diario durante 6 meses'
                    }
                    className="w-full bg-[#101822] border border-steam-cardLight focus:border-steam-blue rounded px-3.5 py-2 text-xs sm:text-sm text-white placeholder-steam-muted/50 focus:outline-none transition"
                  />
                </div>

                <div className="md:col-span-12 pt-1">
                  <label className="block text-xs font-medium text-steam-muted mb-1.5">
                    Estado de Visualización o Juego
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveTab(
                          (tab) => ({...tab, isCompleted: false}),
                          {immediateCloud: true},
                        )
                      }
                      className={`flex items-center gap-3 p-3 rounded border text-left transition cursor-pointer ${
                        !activeTab.isCompleted
                          ? 'border-steam-warn/60 bg-steam-warn/15 shadow'
                          : 'border-white/10 bg-[#101822]/70 hover:border-steam-warn/40 opacity-75'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-full bg-steam-warn/20 flex items-center justify-center shrink-0">
                        <Hourglass className="w-4 h-4 text-steam-warn" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">
                          En Progreso / Sin Terminar
                        </div>
                        <div className="text-[11px] text-steam-text/80">
                          Aún lo estás jugando o viendo ("Hasta este momento").
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updateActiveTab(
                          (tab) => ({...tab, isCompleted: true}),
                          {immediateCloud: true},
                        )
                      }
                      className={`flex items-center gap-3 p-3 rounded border text-left transition cursor-pointer ${
                        activeTab.isCompleted
                          ? 'border-steam-pos/60 bg-steam-posBg/30 shadow'
                          : 'border-white/10 bg-[#101822]/70 hover:border-steam-pos/40 opacity-75'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-full bg-steam-pos/20 flex items-center justify-center shrink-0">
                        <Trophy className="w-4 h-4 text-steam-pos" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">
                          Completado / Terminado
                        </div>
                        <div className="text-[11px] text-steam-muted">
                          Obra terminada; reseña definitiva lista para historial.
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Bitácora de Sesiones */}
            <section
              data-tour="tour-sessions"
              className="bg-steam-card/90 backdrop-blur border border-steam-warn/35 rounded-lg p-5 shadow-xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wider text-steam-warn flex items-center gap-2">
                    <NotebookPen className="w-4 h-4" />
                    2. Bitácora de Sesiones (Apuntes por Partida / Episodio)
                  </h2>
                  <p className="text-[11px] text-steam-muted mt-0.5">
                    Registra avances por sesión y convíertelos en puntos
                    +Positivo o +Negativo con un clic.
                  </p>
                </div>
                <span className="text-xs font-bold bg-steam-warn/15 text-steam-warn px-2.5 py-1 rounded border border-steam-warn/30">
                  {activeTab.sessions.length}{' '}
                  {activeTab.sessions.length === 1 ? 'sesión' : 'sesiones'}
                </span>
              </div>

              <form
                onSubmit={handleAddSessionLog}
                className="bg-[#101822]/95 border border-white/10 rounded-lg p-3.5 mb-4 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="flex items-center gap-2 sm:w-32 shrink-0 bg-steam-card border border-steam-cardLight rounded px-2.5 py-1.5">
                    <span className="text-[11px] font-extrabold text-steam-warn uppercase">
                      Sesión #{activeTab.sessions.length + 1}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={sessionProgressTag}
                    onChange={(e) => setSessionProgressTag(e.target.value)}
                    placeholder="Avance (Ej. Cap. 3 - 8h, Temp 1 Ep 4, Minuto 55...)"
                    className="flex-1 bg-steam-card border border-steam-cardLight focus:border-steam-warn rounded px-3 py-1.5 text-xs sm:text-sm text-white placeholder-steam-muted/50 focus:outline-none"
                  />
                </div>

                <textarea
                  rows={2}
                  value={sessionNotesInput}
                  onChange={(e) => setSessionNotesInput(e.target.value)}
                  placeholder="¿Qué pasó en esta sesión? Ej. El jefe del templo tiene gran diseño, pero hubo crasheos en la misión principal..."
                  className="w-full bg-steam-card border border-steam-cardLight focus:border-steam-warn rounded px-3 py-2 text-xs sm:text-sm text-steam-text placeholder-steam-muted/45 focus:outline-none resize-y leading-relaxed"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <label className="inline-flex items-center gap-2 text-[11px] text-steam-muted cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={activeTab.includeSessionsInManual}
                      onChange={(e) =>
                        updateActiveTab(
                          (tab) => ({
                            ...tab,
                            includeSessionsInManual: e.target.checked,
                          }),
                          {immediateCloud: true},
                        )
                      }
                      className="rounded bg-steam-card border-steam-cardLight text-steam-blue focus:ring-0 cursor-pointer"
                    />
                    <span>Incluir bitácora en compilación manual</span>
                  </label>

                  <button
                    type="submit"
                    className="bg-steam-warn/90 hover:bg-steam-warn text-steam-topbar px-4 py-1.5 rounded text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 shadow transition cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Registrar Sesión</span>
                  </button>
                </div>
              </form>

              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {activeTab.sessions.length === 0 ? (
                  <div className="text-center py-4 px-3 rounded border border-dashed border-white/10 text-xs text-steam-muted">
                    Aún no hay sesiones registradas en esta obra.
                  </div>
                ) : (
                  activeTab.sessions
                    .slice()
                    .reverse()
                    .map((ses) => (
                      <div
                        key={ses.id}
                        className="bg-[#101822]/90 border border-white/10 rounded-lg p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded bg-steam-warn/20 text-steam-warn border border-steam-warn/30">
                              Sesión #{ses.number}
                            </span>
                            <span className="text-xs font-semibold text-white">
                              {ses.progress}
                            </span>
                            <span className="text-[10px] text-steam-muted">
                              • {ses.date}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleConvertSessionToPoint(ses.id, 'pos')
                              }
                              className="px-2 py-0.5 rounded bg-steam-posBg/40 hover:bg-steam-posBg text-steam-pos hover:text-white text-[10px] font-bold border border-steam-pos/30 transition cursor-pointer"
                            >
                              + Positivo
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleConvertSessionToPoint(ses.id, 'neg')
                              }
                              className="px-2 py-0.5 rounded bg-steam-negBg/40 hover:bg-steam-negBg text-steam-neg hover:text-white text-[10px] font-bold border border-steam-neg/30 transition cursor-pointer"
                            >
                              + Negativo
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSession(ses.id)}
                              title="Eliminar sesión"
                              className="p-1 rounded text-steam-muted hover:text-steam-neg transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-steam-text/90 leading-relaxed whitespace-pre-line">
                          {ses.notes}
                        </p>
                      </div>
                    ))
                )}
              </div>
            </section>

            {/* 3. Ponderación Positiva y Negativa (1/5 a 5/5) */}
            <div data-tour="tour-points" className="grid grid-cols-1 gap-6">
              {/* Puntos Positivos */}
              <section className="bg-steam-card/90 backdrop-blur border border-steam-pos/30 rounded-lg p-5 shadow-xl">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded bg-steam-posBg flex items-center justify-center shadow">
                      <ThumbsUp className="w-4 h-4 text-white fill-white/20" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-white uppercase tracking-wide">
                        3A. Puntos Positivos (+)
                      </h2>
                      <p className="text-[11px] text-steam-muted">
                        Aciertos con peso de impacto (1/5 leve a 5/5 determinante
                        / obra maestra)
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold bg-steam-posBg/40 text-steam-pos px-2.5 py-1 rounded border border-steam-pos/30">
                    {metrics.posSum} pts
                  </span>
                </div>

                <form
                  onSubmit={(e) => handleAddPoint(e, 'pos')}
                  className="flex flex-col sm:flex-row gap-2 mb-4"
                >
                  <input
                    type="text"
                    value={inputPosText}
                    onChange={(e) => setInputPosText(e.target.value)}
                    placeholder="Ej. Combate táctico profundo y jefes memorables..."
                    className="flex-1 bg-[#101822] border border-steam-cardLight focus:border-steam-pos rounded px-3 py-2 text-sm text-white placeholder-steam-muted/50 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <select
                      aria-label="Peso positivo"
                      value={inputPosWeight}
                      onChange={(e) =>
                        setInputPosWeight(Number(e.target.value))
                      }
                      className="bg-[#101822] border border-steam-cardLight focus:border-steam-pos rounded px-2.5 py-2 text-xs font-semibold text-steam-pos focus:outline-none cursor-pointer"
                    >
                      <option value={1}>1/5 • Leve</option>
                      <option value={2}>2/5 • Agradable</option>
                      <option value={3}>3/5 • Muy bueno</option>
                      <option value={4}>4/5 • Excelente</option>
                      <option value={5}>5/5 • Determinante</option>
                    </select>
                    <button
                      type="submit"
                      className="btn-steam-green px-4 py-2 rounded text-xs font-bold uppercase tracking-wider flex items-center gap-1 shrink-0 shadow cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Agregar
                    </button>
                  </div>
                </form>

                <ul className="space-y-2">
                  {activeTab.positives.length === 0 ? (
                    <li className="text-xs text-steam-muted/70 italic py-2 px-3 bg-[#101822]/50 rounded border border-white/5">
                      Sin puntos positivos registrados.
                    </li>
                  ) : (
                    activeTab.positives.map((pt) => (
                      <li
                        key={pt.id}
                        className="flex items-center justify-between gap-2 bg-[#101822] border border-steam-pos/25 rounded px-3 py-1.5"
                      >
                        <span className="text-steam-pos font-bold shrink-0">
                          +
                        </span>
                        <input
                          type="text"
                          value={pt.text}
                          onChange={(e) =>
                            updateActiveTab((tab) => ({
                              ...tab,
                              positives: tab.positives.map((p) =>
                                p.id === pt.id
                                  ? {...p, text: e.target.value}
                                  : p,
                              ),
                            }))
                          }
                          onBlur={() =>
                            persistWorkspaceAndDb(workspace, {
                              immediateCloud: true,
                            })
                          }
                          className="flex-1 bg-transparent border-b border-transparent focus:border-steam-pos text-steam-text focus:text-white focus:outline-none py-0.5 text-xs sm:text-sm"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <select
                            value={pt.weight}
                            onChange={(e) =>
                              updateActiveTab(
                                (tab) => ({
                                  ...tab,
                                  positives: tab.positives.map((p) =>
                                    p.id === pt.id
                                      ? {...p, weight: Number(e.target.value)}
                                      : p,
                                  ),
                                }),
                                {immediateCloud: true},
                              )
                            }
                            className="bg-steam-posBg/40 border border-steam-pos/40 rounded px-2 py-0.5 text-[11px] font-bold text-steam-pos focus:outline-none cursor-pointer"
                          >
                            {[1, 2, 3, 4, 5].map((w) => (
                              <option key={w} value={w}>
                                {w}/5
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveTab(
                                (tab) => ({
                                  ...tab,
                                  positives: tab.positives.filter(
                                    (p) => p.id !== pt.id,
                                  ),
                                }),
                                {immediateCloud: true},
                              )
                            }
                            className="text-steam-muted hover:text-steam-neg p-1 transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </section>

              {/* Puntos Negativos */}
              <section className="bg-steam-card/90 backdrop-blur border border-steam-neg/30 rounded-lg p-5 shadow-xl">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded bg-steam-negBg flex items-center justify-center shadow">
                      <ThumbsDown className="w-4 h-4 text-white fill-white/20" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-white uppercase tracking-wide">
                        3B. Puntos Negativos (-)
                      </h2>
                      <p className="text-[11px] text-steam-muted">
                        Fallos con gravedad (1/5 leve, 4/5 afecta tiempo de
                        juego, 5/5 crítico)
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold bg-steam-negBg/40 text-steam-neg px-2.5 py-1 rounded border border-steam-neg/30">
                    {metrics.negSum} pts
                  </span>
                </div>

                <form
                  onSubmit={(e) => handleAddPoint(e, 'neg')}
                  className="flex flex-col sm:flex-row gap-2 mb-4"
                >
                  <input
                    type="text"
                    value={inputNegText}
                    onChange={(e) => setInputNegText(e.target.value)}
                    placeholder="Ej. Crashea tanto tiempo en esta misión y afecta tiempo de juego..."
                    className="flex-1 bg-[#101822] border border-steam-cardLight focus:border-steam-neg rounded px-3 py-2 text-sm text-white placeholder-steam-muted/50 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <select
                      aria-label="Gravedad negativa"
                      value={inputNegWeight}
                      onChange={(e) =>
                        setInputNegWeight(Number(e.target.value))
                      }
                      className="bg-[#101822] border border-steam-cardLight focus:border-steam-neg rounded px-2.5 py-2 text-xs font-semibold text-steam-neg focus:outline-none cursor-pointer"
                    >
                      <option value={1}>1/5 • Leve</option>
                      <option value={2}>2/5 • Mejorable</option>
                      <option value={3}>3/5 • Notable</option>
                      <option value={4}>4/5 • Grave (afecta mucho)</option>
                      <option value={5}>5/5 • Crítico / Determinante</option>
                    </select>
                    <button
                      type="submit"
                      className="bg-steam-negBg hover:bg-steam-neg text-white px-4 py-2 rounded text-xs font-bold uppercase tracking-wider flex items-center gap-1 shrink-0 transition shadow cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Agregar
                    </button>
                  </div>
                </form>

                <ul className="space-y-2">
                  {activeTab.negatives.length === 0 ? (
                    <li className="text-xs text-steam-muted/70 italic py-2 px-3 bg-[#101822]/50 rounded border border-white/5">
                      Sin puntos negativos registrados.
                    </li>
                  ) : (
                    activeTab.negatives.map((pt) => (
                      <li
                        key={pt.id}
                        className="flex items-center justify-between gap-2 bg-[#101822] border border-steam-neg/25 rounded px-3 py-1.5"
                      >
                        <span className="text-steam-neg font-bold shrink-0">
                          -
                        </span>
                        <input
                          type="text"
                          value={pt.text}
                          onChange={(e) =>
                            updateActiveTab((tab) => ({
                              ...tab,
                              negatives: tab.negatives.map((p) =>
                                p.id === pt.id
                                  ? {...p, text: e.target.value}
                                  : p,
                              ),
                            }))
                          }
                          onBlur={() =>
                            persistWorkspaceAndDb(workspace, {
                              immediateCloud: true,
                            })
                          }
                          className="flex-1 bg-transparent border-b border-transparent focus:border-steam-neg text-steam-text focus:text-white focus:outline-none py-0.5 text-xs sm:text-sm"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <select
                            value={pt.weight}
                            onChange={(e) =>
                              updateActiveTab(
                                (tab) => ({
                                  ...tab,
                                  negatives: tab.negatives.map((p) =>
                                    p.id === pt.id
                                      ? {...p, weight: Number(e.target.value)}
                                      : p,
                                  ),
                                }),
                                {immediateCloud: true},
                              )
                            }
                            className="bg-steam-negBg/40 border border-steam-neg/40 rounded px-2 py-0.5 text-[11px] font-bold text-steam-neg focus:outline-none cursor-pointer"
                          >
                            {[1, 2, 3, 4, 5].map((w) => (
                              <option key={w} value={w}>
                                {w}/5
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveTab(
                                (tab) => ({
                                  ...tab,
                                  negatives: tab.negatives.filter(
                                    (p) => p.id !== pt.id,
                                  ),
                                }),
                                {immediateCloud: true},
                              )
                            }
                            className="text-steam-muted hover:text-steam-neg p-1 transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </section>
            </div>

            {/* 4. Apartados de Análisis Detallado Personalizables */}
            <section
              data-tour="tour-sections"
              className="bg-steam-card/90 backdrop-blur border border-steam-blue/30 rounded-lg p-5 shadow-xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wider text-steam-blue flex items-center gap-2">
                    <LayoutList className="w-4 h-4" />
                    4. Apartados de Análisis Detallado
                  </h2>
                  <p className="text-[11px] text-steam-muted mt-0.5">
                    Edita títulos, reordena o asigna nota (1-5). Cada nota suma
                    directamente en tu{' '}
                    <strong className="text-steam-blue">
                      Análisis por Puntos Final
                    </strong>
                    .
                  </p>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      {cat: 'Videojuego', label: '🎮 Juego'},
                      {cat: 'Película', label: '🎬 Cine/Serie'},
                      {cat: 'Libro', label: '📚 Libro'},
                      {cat: 'Página Web', label: '🌐 Web'},
                      {cat: 'Tienda', label: '🛒 Tienda'},
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.cat}
                      type="button"
                      onClick={() => handleApplySectionPreset(p.cat)}
                      className="px-2 py-1 rounded bg-[#101822] hover:bg-steam-cardLight text-[11px] font-semibold text-steam-text border border-white/10 transition flex items-center gap-1 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleAddCustomSection}
                className="bg-[#101822]/90 border border-white/10 rounded-lg p-3 mb-4"
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-steam-muted mb-2 flex items-center gap-1.5">
                  <PlusCircle className="w-3.5 h-3.5 text-steam-blue" />+
                  Agregar Apartado Personalizado
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    aria-label="Ícono del apartado"
                    value={newSectionIcon}
                    onChange={(e) => setNewSectionIcon(e.target.value)}
                    className="bg-steam-card border border-steam-cardLight rounded px-2.5 py-2 text-sm text-white focus:outline-none cursor-pointer sm:w-20"
                  >
                    {[
                      '🎮',
                      '📖',
                      '🌍',
                      '🎨',
                      '🎵',
                      '⚙️',
                      '⭐',
                      '💀',
                      '🎭',
                      '🎬',
                      '⏱️',
                      '🔥',
                      '🏆',
                    ].map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newSectionTitle}
                    onChange={(e) => setNewSectionTitle(e.target.value)}
                    placeholder="Nombre del apartado (Ej. Multijugador, Banda Sonora, Doblaje, Rejugabilidad...)"
                    className="flex-1 bg-steam-card border border-steam-cardLight focus:border-steam-blue rounded px-3 py-2 text-xs sm:text-sm text-white placeholder-steam-muted/50 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="btn-steam-blue px-4 py-2 rounded text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 shrink-0 shadow cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Agregar
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                {activeTab.sections.length === 0 ? (
                  <div className="text-center py-4 px-3 rounded border border-dashed border-white/10 text-xs text-steam-muted">
                    Sin apartados. Crea uno arriba o usa las plantillas rápidas.
                  </div>
                ) : (
                  activeTab.sections.map((sec, index) => {
                    const isNegSection = isNegativeAnalysisSection(sec.title);
                    const isVoidRating = isVoidOrUnratedSectionRating(sec.rating);
                    const selectColorClass = isVoidRating
                      ? 'text-steam-muted border-white/15'
                      : isNegSection
                        ? 'text-steam-neg border-steam-neg/50 bg-steam-negBg/20'
                        : 'text-steam-blue border-steam-cardLight';

                    return (
                    <div
                      key={sec.id}
                      className={`bg-[#101822]/90 border rounded-lg p-3.5 transition ${
                        isNegSection
                          ? 'border-steam-neg/25 hover:border-steam-neg/50'
                          : 'border-white/10 hover:border-steam-blue/30'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 flex-1 min-w-[170px]">
                          <span className="text-base select-none">
                            {sec.icon}
                          </span>
                          <input
                            type="text"
                            value={sec.title}
                            onChange={(e) =>
                              updateActiveTab((tab) => ({
                                ...tab,
                                sections: tab.sections.map((s) =>
                                  s.id === sec.id
                                    ? {...s, title: e.target.value}
                                    : s,
                                ),
                              }))
                            }
                            onBlur={() =>
                              persistWorkspaceAndDb(workspace, {
                                immediateCloud: true,
                              })
                            }
                            className="bg-transparent border-b border-transparent focus:border-steam-blue text-xs sm:text-sm font-bold text-white focus:outline-none px-1 py-0.5 w-full"
                          />
                        </div>

                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label="Nota opcional del apartado"
                            value={sec.rating}
                            onChange={(e) =>
                              updateActiveTab(
                                (tab) => ({
                                  ...tab,
                                  sections: tab.sections.map((s) =>
                                    s.id === sec.id
                                      ? {...s, rating: e.target.value}
                                      : s,
                                  ),
                                }),
                                {immediateCloud: true},
                              )
                            }
                            className={`bg-steam-card border rounded px-2 py-1 text-[11px] font-semibold focus:outline-none cursor-pointer ${selectColorClass}`}
                          >
                            <option value="">Nota: -- (no contar)</option>
                            <option value="anular">Anular (no contar)</option>
                            {['5', '4', '3', '2', '1'].map((r) => (
                              <option key={r} value={r}>
                                {isNegSection
                                  ? `${r}/5 (Negativo -${r} pts)`
                                  : `${r}/5`}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => handleMoveSection(sec.id, -1)}
                            title="Subir"
                            className="p-1 rounded bg-steam-card hover:bg-steam-cardLight text-steam-muted hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === activeTab.sections.length - 1}
                            onClick={() => handleMoveSection(sec.id, 1)}
                            title="Bajar"
                            className="p-1 rounded bg-steam-card hover:bg-steam-cardLight text-steam-muted hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveTab(
                                (tab) => ({
                                  ...tab,
                                  sections: tab.sections.filter(
                                    (s) => s.id !== sec.id,
                                  ),
                                }),
                                {immediateCloud: true},
                              )
                            }
                            title="Eliminar apartado"
                            className="p-1 rounded bg-steam-card hover:bg-steam-negBg text-steam-muted hover:text-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={sec.content}
                        onChange={(e) =>
                          updateActiveTab((tab) => ({
                            ...tab,
                            sections: tab.sections.map((s) =>
                              s.id === sec.id
                                ? {...s, content: e.target.value}
                                : s,
                            ),
                          }))
                        }
                        onBlur={() =>
                          persistWorkspaceAndDb(workspace, {
                            immediateCloud: true,
                          })
                        }
                        placeholder={
                          isNegSection
                            ? `Describe lo peor (si eliges Anular o Nota --, este comentario NO afectará el puntaje)...`
                            : `Escribe tu análisis sobre ${sec.title}...`
                        }
                        className="w-full bg-steam-card/80 border border-white/5 focus:border-steam-blue rounded px-3 py-2 text-xs sm:text-sm text-steam-text placeholder-steam-muted/40 focus:outline-none resize-y leading-relaxed"
                      />
                      {isNegSection && (
                        <p
                          className={`mt-1.5 text-[10px] font-medium ${
                            isVoidRating ? 'text-steam-muted' : 'text-steam-neg'
                          }`}
                        >
                          {isVoidRating
                            ? 'Sin puntaje o Anulado: los comentarios en "Lo Peor" no suman ni restan al veredicto.'
                            : `Nota negativa activa: suma -${sec.rating} pts negativos (nunca suma como positivo).`}
                        </p>
                      )}
                    </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>

          {/* COLUMNA DERECHA (5 cols) */}
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-28">
            {/* 5. Análisis por Puntos Final (Puntos +/- + Apartados Detallados) */}
            <section
              data-tour="tour-verdict"
              className="bg-gradient-to-b from-steam-cardLight/80 to-steam-card border border-steam-blue/25 rounded-lg p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-steam-blue">
                  Análisis por Puntos Final
                </span>
                <span className={`text-sm font-extrabold ${metrics.labelColor}`}>
                  {metrics.steamLabel}
                </span>
              </div>

              <div className="flex items-center justify-between bg-[#101822]/80 rounded-lg p-4 border border-white/5 mb-4">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-steam-muted font-semibold">
                    Calificación Final
                  </div>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-4xl font-black text-white tracking-tight">
                      {metrics.score10 !== null
                        ? metrics.score10.toFixed(1)
                        : '--'}
                    </span>
                    <span className="text-sm font-bold text-steam-muted">
                      / 10
                    </span>
                  </div>
                </div>

                <div className="text-right space-y-1">
                  <div className="text-xs font-semibold text-steam-pos flex items-center justify-end gap-1.5">
                    <span>{metrics.posPercent}%</span> Positivo
                    <ThumbsUp className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-xs font-semibold text-steam-neg flex items-center justify-end gap-1.5">
                    <span>{metrics.negPercent}%</span> Negativo
                    <ThumbsDown className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-[11px] text-steam-muted">
                    Peso combinado:{' '}
                    <span className="text-white font-semibold">
                      {metrics.totalWeight}
                    </span>{' '}
                    pts
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="w-full h-3.5 bg-[#101822] rounded-full overflow-hidden flex p-0.5 border border-white/10">
                  <div
                    style={{
                      width: `${metrics.totalWeight === 0 ? 50 : metrics.posPercent}%`,
                    }}
                    className="bg-gradient-to-r from-steam-blue to-steam-pos h-full rounded-l-full transition-all duration-500"
                  />
                  <div
                    style={{
                      width: `${metrics.totalWeight === 0 ? 50 : metrics.negPercent}%`,
                    }}
                    className="bg-steam-neg h-full rounded-r-full transition-all duration-500"
                  />
                </div>
                <div className="flex justify-between text-[10px] text-steam-muted font-medium">
                  <span>Total Positivo: +{metrics.posSum} pts</span>
                  <span>Total Negativo: -{metrics.negSum} pts</span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 text-[10px]">
                  <div className="bg-[#101822]/80 border border-white/10 rounded px-2.5 py-1.5">
                    <div className="text-steam-muted uppercase font-bold">
                      Puntos (+/-)
                    </div>
                    <div className="text-white font-semibold mt-0.5">
                      +{metrics.pointsPosSum} / -{metrics.pointsNegSum} pts
                    </div>
                  </div>
                  <div className="bg-[#101822]/80 border border-steam-blue/20 rounded px-2.5 py-1.5">
                    <div className="text-steam-blue uppercase font-bold">
                      Apartados ({metrics.ratedSectionsCount})
                    </div>
                    <div className="text-white font-semibold mt-0.5">
                      {metrics.sectionsAvg5 !== null
                        ? `${metrics.sectionsAvg5}/5 (+${metrics.sectionsPosSum}/-${metrics.sectionsNegSum})`
                        : 'Sin notas (1-5)'}
                    </div>
                  </div>
                </div>
              </div>

              {metrics.severe4PlusCount > 0 && (
                <div className="mt-4 bg-steam-negBg/40 border border-steam-neg rounded-md p-3 flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-steam-neg shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold text-white uppercase tracking-wide">
                      {metrics.hasCritical5
                        ? '¡Fallo Crítico 5/5 Detectado!'
                        : `¡${metrics.severe4PlusCount} Fallo(s) Grave(s) 4/5 Detectado(s)!`}
                    </div>
                    <p className="text-[11px] text-steam-text/90 mt-0.5">
                      {metrics.hasCritical5
                        ? 'Existe un fallo de gravedad máxima (5/5) que penaliza directamente la nota.'
                        : 'Los fallos graves (4/5) afectan significativamente la experiencia y reducen el puntaje.'}
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* 6. Generador de Opinión en 3 Modos + Copiado */}
            <section
              data-tour="tour-generator"
              className="bg-steam-card/95 border border-white/10 rounded-lg p-5 shadow-xl"
            >
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-steam-blue" />
                  5. Generador de Opinión (3 Modos)
                </h2>
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                    activeTab.isCompleted
                      ? 'bg-steam-posBg/40 text-steam-pos border-steam-pos/30'
                      : 'bg-steam-warn/20 text-steam-warn border-steam-warn/30'
                  }`}
                >
                  {activeTab.isCompleted
                    ? 'RESEÑA FINAL COMPLETADA'
                    : 'IMPRESIONES HASTA EL MOMENTO'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 bg-[#101822] p-1 rounded-lg border border-steam-cardLight mb-3">
                {(
                  [
                    {
                      key: 'manual',
                      label: 'Solo Manual',
                      Icon: PenTool,
                    },
                    {
                      key: 'ai',
                      label: 'IA Completa',
                      Icon: Bot,
                    },
                    {
                      key: 'hybrid',
                      label: 'Híbrido (Tú+IA)',
                      Icon: Sparkles,
                    },
                  ] as const
                ).map(({key, label, Icon}) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      updateActiveTab(
                        (tab) => ({
                          ...tab,
                          generationMode: key as GenerationMode,
                        }),
                        {immediateCloud: true},
                      )
                    }
                    className={`py-2 px-2 rounded text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                      activeTab.generationMode === key
                        ? 'bg-steam-cardLight text-white shadow'
                        : 'text-steam-muted hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 ${
                        key === 'ai' ? 'text-steam-blue' : ''
                      }`}
                    />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <p className="text-[11px] text-steam-muted bg-[#101822]/70 border border-white/5 rounded px-3 py-2 mb-3 leading-relaxed">
                {activeTab.generationMode === 'manual' ? (
                  <>
                    <strong className="text-white">Solo Manual:</strong> Compila
                    directamente tus apartados detallados y puntuación sin
                    intervención de IA.
                  </>
                ) : activeTab.generationMode === 'hybrid' ? (
                  <>
                    <strong className="text-steam-blue">
                      Híbrido (Tú + IA):
                    </strong>{' '}
                    Conserva tus apartados escritos íntegros y añade al final un
                    veredicto ejecutivo generado por IA.
                  </>
                ) : (
                  <>
                    <strong className="text-steam-blue">IA Completa:</strong>{' '}
                    Gemini analiza tus pesos positivos/negativos (1/5–5/5),
                    apartados personalizados, bitácora y estado de avance.
                  </>
                )}
              </p>

              <button
                type="button"
                disabled={aiLoading}
                onClick={handleGenerateOpinion}
                className="w-full btn-steam-blue py-3 px-4 rounded font-bold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg mb-4 cursor-pointer"
              >
                <Wand2 className="w-4 h-4" />
                <span>
                  {activeTab.generationMode === 'manual'
                    ? 'Compilar Análisis Manual'
                    : activeTab.generationMode === 'hybrid'
                      ? 'Compilar Manual + Veredicto IA'
                      : 'Generar Opinión con IA'}
                </span>
              </button>

              {aiLoading && (
                <div className="py-6 flex flex-col items-center justify-center text-center space-y-2.5 bg-[#101822]/60 rounded border border-steam-blue/20 mb-3">
                  <div className="w-7 h-7 border-2 border-steam-blue border-t-transparent rounded-full animate-spin" />
                  <div className="text-xs font-medium text-steam-blue">
                    Procesando ponderación, sesiones y redactando crítica...
                  </div>
                </div>
              )}

              <div className="mb-4">
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="aiVerdictText"
                    className="text-[11px] text-steam-muted"
                  >
                    Resultado final (editable):
                  </label>
                  <span className="text-[10px] text-steam-muted">
                    {verdictWordCount}{' '}
                    {verdictWordCount === 1 ? 'palabra' : 'palabras'}
                  </span>
                </div>
                <textarea
                  id="aiVerdictText"
                  rows={7}
                  value={activeTab.verdictText}
                  onChange={(e) =>
                    updateActiveTab((tab) => ({
                      ...tab,
                      verdictText: e.target.value,
                    }))
                  }
                  onBlur={() =>
                    persistWorkspaceAndDb(workspace, {immediateCloud: true})
                  }
                  placeholder="Aquí se generará la crítica en modo Solo Manual, IA Completa o Híbrido..."
                  className="w-full bg-[#101822] border border-steam-cardLight focus:border-steam-blue rounded-md p-3.5 text-xs sm:text-sm text-steam-text leading-relaxed focus:outline-none resize-y"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 mb-3">
                <button
                  type="button"
                  onClick={() => handleCopyFormatted('clean')}
                  className="py-2.5 px-3 rounded bg-[#101822] hover:bg-steam-cardLight text-white font-bold text-xs flex items-center justify-center gap-1.5 border border-white/10 transition cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-steam-pos" />
                  <span>Texto Limpio</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyFormatted('bbcode')}
                  className="py-2.5 px-3 rounded bg-[#101822] hover:bg-steam-cardLight text-white font-bold text-xs flex items-center justify-center gap-1.5 border border-white/10 transition cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5 text-steam-blue" />
                  <span>BBCode Foros</span>
                </button>
              </div>

              {/* Compartir directo en Facebook, Instagram y X */}
              <div className="bg-[#101822]/90 border border-white/10 rounded-lg p-3 mb-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-steam-muted flex items-center gap-1.5">
                    <Share2 className="w-3.5 h-3.5 text-steam-blue" />
                    Compartir en Redes Sociales
                  </span>
                  <button
                    type="button"
                    onClick={() => handleNativeSocialShare(activeTab)}
                    className="text-[10px] font-bold text-steam-blue hover:underline cursor-pointer"
                  >
                    Copiar / Enlace rápido
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <a
                    href={buildFacebookShareHref(activeTab)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-2 rounded bg-[#1877F2]/20 hover:bg-[#1877F2] text-[#7fb5ff] hover:text-white border border-[#1877F2]/40 text-xs font-bold flex items-center justify-center gap-1 transition"
                  >
                    <span>Facebook</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleInstagramShare(activeTab)}
                    title="Descarga tarjeta visual PNG y copia tu reseña para Instagram"
                    className="py-2 px-2 rounded bg-gradient-to-r from-[#833AB4]/30 via-[#FD1D1D]/25 to-[#F77737]/30 hover:from-[#833AB4] hover:to-[#F77737] text-pink-200 hover:text-white border border-pink-400/40 text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <span>Instagram</span>
                  </button>
                  <a
                    href={buildXShareHref(activeTab)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-2 rounded bg-white/10 hover:bg-white text-white hover:text-[#12151a] border border-white/25 text-xs font-bold flex items-center justify-center gap-1 transition"
                  >
                    <span>X</span>
                  </a>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={handleSaveAndContinueLater}
                  className="w-full py-3 px-4 rounded bg-steam-warn/20 hover:bg-steam-warn text-steam-warn hover:text-steam-topbar text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 border border-steam-warn/45 transition shadow-lg cursor-pointer"
                >
                  <Bookmark className="w-4 h-4" />
                  <span>Guardar y continuar después</span>
                </button>

                <button
                  type="button"
                  onClick={handleFinalizeReview}
                  className="w-full btn-steam-green py-3 px-4 rounded text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Finalizar Reseña (Enviar a Historial)</span>
                </button>

                <button
                  type="button"
                  disabled={publishingCommunity}
                  onClick={() => handlePublishReviewToCommunity(activeTab)}
                  className="w-full py-2.5 px-4 rounded bg-steam-blue/15 hover:bg-steam-blue text-steam-blue hover:text-steam-topbar text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 border border-steam-blue/40 transition cursor-pointer"
                >
                  <Globe className="w-4 h-4" />
                  <span>
                    {publishingCommunity
                      ? 'Publicando en Comunidad...'
                      : 'Publicar en Servidor Comunitario'}
                  </span>
                </button>
              </div>
            </section>
          </div>
        </div>

        {/* ================================================================= */}
        {/* 6. CENTRO DE RESPALDO EXTERNO Y MIGRACIÓN DE PC (CARD INFERIOR)   */}
        {/* ================================================================= */}
        <section className="bg-steam-card/95 border border-steam-warn/35 rounded-xl p-5 sm:p-6 shadow-2xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-steam-warn/20 border border-steam-warn/40 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-steam-warn" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold uppercase tracking-wider text-white">
                  Respaldo Externo y Migración de PC (Guardar Externamente)
                </h2>
                <p className="text-xs text-steam-muted mt-0.5">
                  Exporta todo tu historial, obras en progreso y pestañas activas
                  en un archivo externo para cambiar de computadora sin perder
                  ningún análisis.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0">
              <div className="bg-[#101822] border border-white/10 rounded-lg px-3 py-2 text-center min-w-[92px]">
                <div className="text-base font-black text-white">
                  {reviewsDb.length}
                </div>
                <div className="text-[10px] uppercase text-steam-muted font-semibold">
                  Total Guardadas
                </div>
              </div>
              <div className="bg-[#101822] border border-white/10 rounded-lg px-3 py-2 text-center min-w-[92px]">
                <div className="text-base font-black text-steam-blue">
                  {workspace.tabs.length}
                </div>
                <div className="text-[10px] uppercase text-steam-muted font-semibold">
                  Pestañas Activas
                </div>
              </div>
              <div className="bg-[#101822] border border-white/10 rounded-lg px-3 py-2 text-center min-w-[125px]">
                <div className="text-xs font-bold text-steam-warn">
                  {lastBackupLabel}
                </div>
                <div className="text-[10px] uppercase text-steam-muted font-semibold mt-0.5">
                  Último Respaldo
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4">
            <button
              type="button"
              onClick={handleDownloadBackupJson}
              className="btn-steam-green py-3 px-4 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 shadow cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Descargar Respaldo Completo (.json)</span>
            </button>

            <button
              type="button"
              onClick={() => handleTriggerJsonImport(false)}
              className="btn-steam-blue py-3 px-4 rounded-lg text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 shadow cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Restaurar / Importar Respaldo (.json)</span>
            </button>

            <button
              type="button"
              onClick={handleExportTxt}
              className="py-3 px-4 rounded-lg bg-[#101822] hover:bg-steam-cardLight text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 border border-white/15 transition cursor-pointer"
            >
              <FileText className="w-4 h-4 text-steam-blue" />
              <span>Exportar Todo en Texto Legible (.txt)</span>
            </button>
          </div>
        </section>
      </main>

      {/* Input oculto para importar JSON */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleFileSelected}
        className="hidden"
      />

      {/* MODALES Y DRAWER */}
      <StartupModal
        isOpen={showStartupModal}
        user={user}
        authMode={authMode}
        authBusy={authBusy}
        hasPrevSession={hasPreviousWorkspaceSession}
        prevTabsCount={
          user
            ? workspace.tabs.length
            : savedWorkspaceSnapshot?.tabs.length || 0
        }
        reviewsDb={reviewsDb}
        onSignInGoogle={handleSignInGoogle}
        onContinueAsGuest={handleContinueAsGuest}
        onSignOut={handleSignOutToGuest}
        onStartNew={handleStartupStartNew}
        onContinuePrev={handleStartupContinuePrev}
        onOpenSavedWork={handleStartupOpenSavedWork}
        onTriggerImport={() => handleTriggerJsonImport(true)}
      />

      <NewReviewGuardModal
        isOpen={guardState.isOpen}
        heading={guardState.heading}
        workTitle={
          (guardState.targetTabIndex !== null
            ? workspace.tabs[guardState.targetTabIndex]?.title
            : activeTab.title
          )?.trim() || `${activeTab.category} actual`
        }
        onSaveAndContinue={confirmGuardSaveAndContinue}
        onDiscardAndPurge={confirmGuardDiscardAndPurge}
        onCancel={() => setGuardState((prev) => ({...prev, isOpen: false}))}
      />

      <ArchiveConfirmationModal
        record={archiveModalState.record}
        isFinal={archiveModalState.isFinal}
        onClose={() => setArchiveModalState({record: null, isFinal: false})}
        onViewInHistory={() => {
          const isFinal = archiveModalState.isFinal;
          setArchiveModalState({record: null, isFinal: false});
          setHistoryDrawer({
            isOpen: true,
            tab: isFinal ? 'completed' : 'in_progress',
          });
        }}
        onPublishRecord={(rec) => {
          setArchiveModalState({record: null, isFinal: false});
          handlePublishReviewToCommunity(rec);
        }}
        onInstagramShare={handleInstagramShare}
      />

      <ImportChoiceModal
        isOpen={Boolean(pendingImport)}
        fileName={pendingImport?.fileName || ''}
        count={pendingImport?.reviewsDatabase.length || 0}
        onApply={handleApplyImport}
        onCancel={() => setPendingImport(null)}
      />

      <BackupHubModal
        isOpen={showBackupModal}
        totalSaved={reviewsDb.length}
        openTabsCount={workspace.tabs.length}
        lastBackupLabel={lastBackupLabel}
        onClose={() => setShowBackupModal(false)}
        onDownloadJson={handleDownloadBackupJson}
        onTriggerImport={() => handleTriggerJsonImport(false)}
        onExportTxt={handleExportTxt}
      />

      <ExeMobileModal
        isOpen={showExeModal}
        onClose={() => setShowExeModal(false)}
        onDownloadStandaloneHtml={handleDownloadStandaloneHtml}
        onNotify={showToast}
      />

      <HistoryDrawer
        isOpen={historyDrawer.isOpen}
        initialTab={historyDrawer.tab}
        reviewsDb={reviewsDb}
        onClose={() => setHistoryDrawer((prev) => ({...prev, isOpen: false}))}
        onOpenWorkInTab={handleOpenSavedWorkInTab}
        onCopyClean={(workId) => {
          const found = reviewsDb.find((w) => w.id === workId);
          if (!found) return;
          copyToClipboard(buildFormattedTextForWork(found, 'clean'));
          showToast(`Resultado de "${found.title}" copiado.`, 'success');
        }}
        onPublishWork={(work) => {
          setHistoryDrawer((prev) => ({...prev, isOpen: false}));
          handlePublishReviewToCommunity(work);
        }}
        onDeleteWork={handleDeleteHistoryItem}
      />

      <CommunityServerModal
        isOpen={showCommunityModal}
        user={user}
        posts={communityPosts}
        workProfiles={workProfiles}
        initialWorkKey={communityInitialWorkKey}
        publishing={publishingCommunity}
        canPublishActiveTab={tabHasUserContent(activeTab)}
        activeTabTitle={activeTab.title}
        onClose={() => {
          setShowCommunityModal(false);
          setCommunityInitialWorkKey(null);
        }}
        onPublishActiveTab={() => handlePublishReviewToCommunity(activeTab)}
        onDeletePost={handleDeleteCommunityPost}
        onAnalyzeWork={handleAnalyzeWorkFromCommunity}
        onSignInGoogle={handleSignInGoogle}
      />

      <InteractiveTutorial
        isOpen={showTutorial}
        onComplete={handleCompleteTutorial}
      />

      <OfflineIndicator
        pendingSyncCount={pendingSyncCount}
        isSyncingPending={isSyncingPending}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardApp />
    </ErrorBoundary>
  );
}
