import type {User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../firebase';
import type {
  CommunityPost,
  MediaCategory,
  ReviewItem,
  WorkProfile,
  WorkspaceState,
} from '../types/review';
import {
  buildWorkKey,
  buildWorkProfileId,
  calculateMetricsForTab,
  normalizeMediaCategory,
  normalizeReviewItem,
  STORAGE_KEYS,
} from '../utils/reviewEngine';

function clampString(val: unknown, max: number): string {
  const s = typeof val === 'string' ? val : String(val ?? '');
  return s.slice(0, max);
}

function sanitizeId(id: string, fallbackPrefix: string): string {
  const clean = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return clean.length > 0 ? clean : `${fallbackPrefix}_${Date.now()}`;
}

function buildSanitizedReviewFields(uid: string, review: ReviewItem) {
  const norm = normalizeReviewItem(review);
  const metrics = calculateMetricsForTab(norm);
  const safeId = sanitizeId(norm.id, 'rev');
  const title = (norm.title || '').trim() || `${norm.category} sin título`;

  return {
    id: safeId,
    ownerId: uid,
    title: clampString(title, 250),
    category: norm.category,
    platform: clampString(norm.platform, 150),
    genre: clampString(norm.genre, 150),
    duration: clampString(norm.duration, 150),
    isCompleted: Boolean(norm.isCompleted),
    includeSessionsInManual: Boolean(norm.includeSessionsInManual),
    generationMode: norm.generationMode,
    verdictText: clampString(norm.verdictText, 50000),
    sessions: (norm.sessions || []).slice(0, 200).map((s, i) => ({
      id: clampString(s.id || `ses_${i}`, 80),
      number: Number(s.number) || i + 1,
      date: clampString(s.date, 60),
      progress: clampString(s.progress, 200),
      notes: clampString(s.notes, 2000),
    })),
    sections: (norm.sections || []).slice(0, 50).map((s, i) => ({
      id: clampString(s.id || `sec_${i}`, 80),
      icon: clampString(s.icon || '🎮', 12),
      title: clampString(s.title, 120),
      rating: clampString(s.rating, 10),
      content: clampString(s.content, 4000),
    })),
    positives: (norm.positives || []).slice(0, 100).map((p, i) => ({
      id: clampString(p.id || `pt_${i}`, 80),
      text: clampString(p.text, 500),
      weight: Math.min(5, Math.max(1, Number(p.weight) || 3)),
    })),
    negatives: (norm.negatives || []).slice(0, 100).map((n, i) => ({
      id: clampString(n.id || `pt_${i}`, 80),
      text: clampString(n.text, 500),
      weight: Math.min(5, Math.max(1, Number(n.weight) || 3)),
    })),
    score10:
      metrics.score10 !== null
        ? Math.min(10, Math.max(0, Number(metrics.score10)))
        : null,
    steamLabel: clampString(metrics.steamLabel, 80),
    posPercent: Math.min(100, Math.max(0, Math.round(metrics.posPercent))),
    negPercent: Math.min(100, Math.max(0, Math.round(metrics.negPercent))),
    clientUpdatedAt: clampString(
      norm.updatedAt || new Date().toISOString(),
      50,
    ),
  };
}

export async function ensureUserProfile(
  user: User,
  lastBackupLabel = '',
): Promise<{lastBackupLabel: string; tutorialCompleted: boolean}> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: clampString(user.email || '', 320),
        displayName: clampString(user.displayName || 'Usuario Google', 120),
        photoURL: clampString(user.photoURL || '', 500),
        lastBackupLabel: clampString(lastBackupLabel, 80),
        tutorialCompleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {lastBackupLabel, tutorialCompleted: false};
    } else {
      const existingData = snap.data();
      const nextBackup = lastBackupLabel || existingData.lastBackupLabel || '';
      const tutorialCompleted = Boolean(existingData.tutorialCompleted);
      await updateDoc(ref, {
        email: clampString(user.email || existingData.email || '', 320),
        displayName: clampString(
          user.displayName || existingData.displayName || 'Usuario Google',
          120,
        ),
        photoURL: clampString(user.photoURL || existingData.photoURL || '', 500),
        lastBackupLabel: clampString(nextBackup, 80),
        tutorialCompleted,
        updatedAt: serverTimestamp(),
      });
      return {lastBackupLabel: nextBackup, tutorialCompleted};
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markTutorialCompletedInCloud(
  user: User,
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingData = snap.data();
      await updateDoc(ref, {
        email: clampString(user.email || existingData.email || '', 320),
        displayName: clampString(
          user.displayName || existingData.displayName || 'Usuario Google',
          120,
        ),
        photoURL: clampString(user.photoURL || existingData.photoURL || '', 500),
        lastBackupLabel: clampString(existingData.lastBackupLabel || '', 80),
        tutorialCompleted: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveReviewToCloud(
  uid: string,
  review: ReviewItem,
): Promise<void> {
  const fields = buildSanitizedReviewFields(uid, review);
  const path = `users/${uid}/reviews/${fields.id}`;
  const ref = doc(db, 'users', uid, 'reviews', fields.id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const {id: _id, ownerId: _ownerId, ...updatable} = fields;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteReviewFromCloud(
  uid: string,
  reviewId: string,
): Promise<void> {
  const safeId = sanitizeId(reviewId, 'rev');
  const path = `users/${uid}/reviews/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reviews', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkspaceToCloud(
  uid: string,
  workspace: WorkspaceState,
): Promise<void> {
  const path = `users/${uid}/workspace/active`;
  const ref = doc(db, 'users', uid, 'workspace', 'active');
  const safeTabs = (workspace.tabs || [])
    .slice(0, 20)
    .map((tab) => buildSanitizedReviewFields(uid, tab));

  if (safeTabs.length === 0) return;

  const safeIndex = Math.min(
    Math.max(0, Math.trunc(workspace.activeTabIndex || 0)),
    safeTabs.length - 1,
  );

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        activeTabIndex: safeIndex,
        tabs: safeTabs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        activeTabIndex: safeIndex,
        tabs: safeTabs,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserWorkspaceFromCloud(
  uid: string,
): Promise<WorkspaceState | null> {
  const path = `users/${uid}/workspace/active`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'workspace', 'active'));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (!Array.isArray(data.tabs) || data.tabs.length === 0) return null;
    const tabs = data.tabs.map((t: Partial<ReviewItem>) =>
      normalizeReviewItem(t),
    );
    const activeTabIndex = Math.min(
      Math.max(0, Number(data.activeTabIndex) || 0),
      tabs.length - 1,
    );
    return {tabs, activeTabIndex};
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserReviewsOnce(uid: string): Promise<ReviewItem[]> {
  const path = `users/${uid}/reviews`;
  try {
    const q = query(
      collection(db, 'users', uid, 'reviews'),
      where('ownerId', '==', uid),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return normalizeReviewItem({
          ...data,
          updatedAt:
            typeof data.clientUpdatedAt === 'string'
              ? data.clientUpdatedAt
              : new Date().toISOString(),
        } as Partial<ReviewItem>);
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToUserReviews(
  uid: string,
  onData: (reviews: ReviewItem[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = `users/${uid}/reviews`;
  const q = query(
    collection(db, 'users', uid, 'reviews'),
    where('ownerId', '==', uid),
    limit(200),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data();
          return normalizeReviewItem({
            ...data,
            updatedAt:
              typeof data.clientUpdatedAt === 'string'
                ? data.clientUpdatedAt
                : new Date().toISOString(),
          } as Partial<ReviewItem>);
        })
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

// ==========================================
// PERFILES CANÓNICOS DE OBRAS + SERVIDOR COMUNITARIO
// ==========================================
export async function ensureWorkProfileInCloud(
  user: User,
  input: {
    title: string;
    category: MediaCategory;
    platform?: string;
    genre?: string;
    releaseYear?: string;
    coverImage?: string;
    summary?: string;
    source?: string;
    externalId?: string;
    workKey?: string;
  },
): Promise<{profile: WorkProfile; created: boolean}> {
  const cleanTitle = clampString((input.title || '').trim(), 250);
  if (!cleanTitle) {
    throw new Error('Title is required to create a work profile');
  }
  const workKey = clampString(
    input.workKey || buildWorkKey(cleanTitle, input.category),
    280,
  );
  const profileId = sanitizeId(
    buildWorkProfileId(cleanTitle, input.category),
    'wp',
  );
  const path = `workProfiles/${profileId}`;
  const ref = doc(db, 'workProfiles', profileId);

  const nowIso = new Date().toISOString().slice(0, 50);
  const payload: WorkProfile = {
    id: profileId,
    workKey,
    title: cleanTitle,
    category: input.category,
    platform: clampString(input.platform || '', 150),
    genre: clampString(input.genre || '', 150),
    releaseYear: clampString(input.releaseYear || '', 20),
    coverImage: clampString(input.coverImage || '', 800),
    summary: clampString(input.summary || '', 1500),
    source: clampString(input.source || 'community', 60),
    externalId: clampString(input.externalId || '', 120),
    isPublic: true,
    createdByUid: user.uid,
    createdByName: clampString(user.displayName || 'Analista', 120),
    clientUpdatedAt: nowIso,
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {profile: payload, created: true};
    } else {
      const existingData = snap.data();
      const existingProfile: WorkProfile = {
        id: String(existingData.id || profileId),
        workKey: String(existingData.workKey || workKey),
        title: String(existingData.title || cleanTitle),
        category: normalizeMediaCategory(existingData.category),
        platform: String(existingData.platform || ''),
        genre: String(existingData.genre || ''),
        releaseYear: String(existingData.releaseYear || ''),
        coverImage: String(existingData.coverImage || ''),
        summary: String(existingData.summary || ''),
        source: String(existingData.source || 'community'),
        externalId: String(existingData.externalId || ''),
        isPublic: true,
        createdByUid: String(existingData.createdByUid || ''),
        createdByName: String(existingData.createdByName || 'Analista'),
        clientUpdatedAt: String(existingData.clientUpdatedAt || nowIso),
      };

      // Si el mismo creador agrega metadatos faltantes (carátula/sinopsis), enriquecer sin romper
      if (
        existingProfile.createdByUid === user.uid &&
        ((!existingProfile.coverImage && payload.coverImage) ||
          (!existingProfile.summary && payload.summary) ||
          (!existingProfile.genre && payload.genre))
      ) {
        await updateDoc(ref, {
          platform: existingProfile.platform || payload.platform,
          genre: existingProfile.genre || payload.genre,
          releaseYear: existingProfile.releaseYear || payload.releaseYear,
          coverImage: existingProfile.coverImage || payload.coverImage,
          summary: existingProfile.summary || payload.summary,
          source: existingProfile.source || payload.source,
          externalId: existingProfile.externalId || payload.externalId,
          clientUpdatedAt: nowIso,
          updatedAt: serverTimestamp(),
        });
      }

      return {profile: existingProfile, created: false};
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToWorkProfiles(
  onData: (profiles: WorkProfile[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = 'workProfiles';
  const q = query(
    collection(db, 'workProfiles'),
    where('isPublic', '==', true),
    limit(200),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: WorkProfile[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            workKey: String(data.workKey || ''),
            title: String(data.title || 'Sin título'),
            category: normalizeMediaCategory(data.category),
            platform: String(data.platform || ''),
            genre: String(data.genre || ''),
            releaseYear: String(data.releaseYear || ''),
            coverImage: String(data.coverImage || ''),
            summary: String(data.summary || ''),
            source: String(data.source || 'community'),
            externalId: String(data.externalId || ''),
            isPublic: true,
            createdByUid: String(data.createdByUid || ''),
            createdByName: String(data.createdByName || 'Analista'),
            clientUpdatedAt: String(data.clientUpdatedAt || ''),
          };
        })
        .sort((a, b) =>
          (b.clientUpdatedAt || '').localeCompare(a.clientUpdatedAt || ''),
        );
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

export async function publishReviewToCommunity(
  user: User,
  review: ReviewItem,
): Promise<string> {
  const norm = normalizeReviewItem(review);
  const metrics = calculateMetricsForTab(norm);
  const cleanTitle = (norm.title || '').trim() || `${norm.category} sin título`;
  const reviewId = sanitizeId(norm.id, 'rev');
  const postId = sanitizeId(`${user.uid}_${reviewId}`, 'post');
  const workKey = clampString(
    norm.workKey || buildWorkKey(cleanTitle, norm.category),
    280,
  );
  const path = `communityReviews/${postId}`;
  const ref = doc(db, 'communityReviews', postId);

  // Garantizar que exista el perfil canónico de la obra para agrupar calificaciones
  await ensureWorkProfileInCloud(user, {
    title: cleanTitle,
    category: norm.category,
    platform: norm.platform,
    genre: norm.genre,
    releaseYear: norm.releaseYear,
    coverImage: norm.coverImage,
    summary: norm.summary,
    source: norm.externalSource || 'community',
    externalId: norm.externalId || '',
    workKey,
  });

  const payload = {
    id: postId,
    reviewId,
    authorUid: user.uid,
    authorName: clampString(user.displayName || 'Analista', 120),
    authorPhotoURL: clampString(user.photoURL || '', 500),
    workKey,
    title: clampString(cleanTitle, 250),
    category: norm.category,
    platform: clampString(norm.platform, 150),
    genre: clampString(norm.genre, 150),
    duration: clampString(norm.duration, 150),
    isCompleted: Boolean(norm.isCompleted),
    isPublished: true,
    verdictText: clampString(norm.verdictText, 50000),
    positives: (norm.positives || []).slice(0, 100).map((p, i) => ({
      id: clampString(p.id || `pt_${i}`, 80),
      text: clampString(p.text, 500),
      weight: Math.min(5, Math.max(1, Number(p.weight) || 3)),
    })),
    negatives: (norm.negatives || []).slice(0, 100).map((n, i) => ({
      id: clampString(n.id || `pt_${i}`, 80),
      text: clampString(n.text, 500),
      weight: Math.min(5, Math.max(1, Number(n.weight) || 3)),
    })),
    score10:
      metrics.score10 !== null
        ? Math.min(10, Math.max(0, Number(metrics.score10)))
        : null,
    steamLabel: clampString(metrics.steamLabel, 80),
    posPercent: Math.min(100, Math.max(0, Math.round(metrics.posPercent))),
    negPercent: Math.min(100, Math.max(0, Math.round(metrics.negPercent))),
    clientUpdatedAt: new Date().toISOString().slice(0, 50),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const {id: _id, reviewId: _revId, authorUid: _uid, ...updatable} = payload;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
    return postId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCommunityPost(postId: string): Promise<void> {
  const safeId = sanitizeId(postId, 'post');
  const path = `communityReviews/${safeId}`;
  try {
    await deleteDoc(doc(db, 'communityReviews', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToCommunityPosts(
  onData: (posts: CommunityPost[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = 'communityReviews';
  const q = query(
    collection(db, 'communityReviews'),
    where('isPublished', '==', true),
    limit(200),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CommunityPost[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            reviewId: String(data.reviewId || ''),
            authorUid: String(data.authorUid || ''),
            authorName: String(data.authorName || 'Analista'),
            authorPhotoURL: String(data.authorPhotoURL || ''),
            workKey: String(data.workKey || ''),
            title: String(data.title || 'Sin título'),
            category: normalizeMediaCategory(data.category),
            platform: String(data.platform || ''),
            genre: String(data.genre || ''),
            duration: String(data.duration || ''),
            isCompleted: Boolean(data.isCompleted),
            isPublished: true,
            verdictText: String(data.verdictText || ''),
            positives: Array.isArray(data.positives) ? data.positives : [],
            negatives: Array.isArray(data.negatives) ? data.negatives : [],
            score10:
              typeof data.score10 === 'number' ? Number(data.score10) : null,
            steamLabel: String(data.steamLabel || 'Sin datos'),
            posPercent: Number(data.posPercent) || 0,
            negPercent: Number(data.negPercent) || 0,
            clientUpdatedAt: String(data.clientUpdatedAt || ''),
          };
        })
        .sort((a, b) =>
          (b.clientUpdatedAt || '').localeCompare(a.clientUpdatedAt || ''),
        );
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

// ==========================================
// COLA OFFLINE PERSISTENTE PARA SUBIR AL RECONECTAR
// ==========================================
export interface OfflineWorkProfileInput {
  title: string;
  category: MediaCategory;
  platform?: string;
  genre?: string;
  releaseYear?: string;
  coverImage?: string;
  summary?: string;
  source?: string;
  externalId?: string;
  workKey?: string;
}

export interface OfflineSyncQueue {
  workspace?: WorkspaceState;
  upsertReviews: Record<string, ReviewItem>;
  deleteReviewIds: string[];
  communityPosts: Record<string, ReviewItem>;
  workProfiles: Record<string, OfflineWorkProfileInput>;
}

const EMPTY_QUEUE: OfflineSyncQueue = {
  upsertReviews: {},
  deleteReviewIds: [],
  communityPosts: {},
  workProfiles: {},
};

export function isOfflineOrNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  const msg = (
    error instanceof Error ? error.message : String(error || '')
  ).toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('deadline-exceeded')
  );
}

export function readOfflineQueue(): OfflineSyncQueue {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.OFFLINE_QUEUE);
    if (!raw) return {...EMPTY_QUEUE};
    const parsed = JSON.parse(raw) as Partial<OfflineSyncQueue>;
    return {
      workspace: parsed.workspace,
      upsertReviews:
        parsed.upsertReviews && typeof parsed.upsertReviews === 'object'
          ? parsed.upsertReviews
          : {},
      deleteReviewIds: Array.isArray(parsed.deleteReviewIds)
        ? parsed.deleteReviewIds
        : [],
      communityPosts:
        parsed.communityPosts && typeof parsed.communityPosts === 'object'
          ? parsed.communityPosts
          : {},
      workProfiles:
        parsed.workProfiles && typeof parsed.workProfiles === 'object'
          ? parsed.workProfiles
          : {},
    };
  } catch {
    return {...EMPTY_QUEUE};
  }
}

function writeOfflineQueue(queue: OfflineSyncQueue): void {
  try {
    localStorage.setItem(STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify(queue));
  } catch {
    // ignore storage quota errors
  }
}

export function getOfflineQueueCount(queue = readOfflineQueue()): number {
  return (
    (queue.workspace ? 1 : 0) +
    Object.keys(queue.upsertReviews).length +
    queue.deleteReviewIds.length +
    Object.keys(queue.communityPosts).length +
    Object.keys(queue.workProfiles).length
  );
}

export function enqueueOfflineWorkspace(workspace: WorkspaceState): number {
  const q = readOfflineQueue();
  q.workspace = workspace;
  writeOfflineQueue(q);
  return getOfflineQueueCount(q);
}

export function enqueueOfflineReviewUpsert(review: ReviewItem): number {
  const q = readOfflineQueue();
  const safeId = sanitizeId(review.id, 'rev');
  q.upsertReviews[safeId] = normalizeReviewItem(review);
  q.deleteReviewIds = q.deleteReviewIds.filter((id) => id !== safeId);
  writeOfflineQueue(q);
  return getOfflineQueueCount(q);
}

export function enqueueOfflineReviewDelete(reviewId: string): number {
  const q = readOfflineQueue();
  const safeId = sanitizeId(reviewId, 'rev');
  delete q.upsertReviews[safeId];
  delete q.communityPosts[safeId];
  if (!q.deleteReviewIds.includes(safeId)) {
    q.deleteReviewIds.push(safeId);
  }
  writeOfflineQueue(q);
  return getOfflineQueueCount(q);
}

export function enqueueOfflineWorkProfile(
  input: OfflineWorkProfileInput,
): number {
  const q = readOfflineQueue();
  const key = input.workKey || buildWorkKey(input.title, input.category);
  q.workProfiles[key] = {...input, workKey: key};
  writeOfflineQueue(q);
  return getOfflineQueueCount(q);
}

export function enqueueOfflineCommunityPublish(review: ReviewItem): number {
  const q = readOfflineQueue();
  const safeId = sanitizeId(review.id, 'rev');
  q.communityPosts[safeId] = normalizeReviewItem(review);
  writeOfflineQueue(q);
  return getOfflineQueueCount(q);
}

export async function flushOfflineSyncQueue(
  user: User,
): Promise<{syncedCount: number; remainingCount: number}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {syncedCount: 0, remainingCount: getOfflineQueueCount()};
  }

  const q = readOfflineQueue();
  let syncedCount = 0;

  if (q.workspace && q.workspace.tabs.length > 0) {
    try {
      await saveWorkspaceToCloud(user.uid, q.workspace);
      delete q.workspace;
      syncedCount++;
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        writeOfflineQueue(q);
        return {syncedCount, remainingCount: getOfflineQueueCount(q)};
      }
    }
  }

  for (const [id, review] of Object.entries(q.upsertReviews)) {
    try {
      await saveReviewToCloud(user.uid, review);
      delete q.upsertReviews[id];
      syncedCount++;
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        writeOfflineQueue(q);
        return {syncedCount, remainingCount: getOfflineQueueCount(q)};
      }
    }
  }

  const remainingDeletes: string[] = [];
  for (const id of q.deleteReviewIds) {
    try {
      await deleteReviewFromCloud(user.uid, id);
      syncedCount++;
    } catch (err) {
      remainingDeletes.push(id);
      if (isOfflineOrNetworkError(err)) {
        q.deleteReviewIds = remainingDeletes;
        writeOfflineQueue(q);
        return {syncedCount, remainingCount: getOfflineQueueCount(q)};
      }
    }
  }
  q.deleteReviewIds = remainingDeletes;

  for (const [key, profileInput] of Object.entries(q.workProfiles)) {
    try {
      await ensureWorkProfileInCloud(user, profileInput);
      delete q.workProfiles[key];
      syncedCount++;
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        writeOfflineQueue(q);
        return {syncedCount, remainingCount: getOfflineQueueCount(q)};
      }
    }
  }

  for (const [id, review] of Object.entries(q.communityPosts)) {
    try {
      await publishReviewToCommunity(user, review);
      delete q.communityPosts[id];
      syncedCount++;
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        writeOfflineQueue(q);
        return {syncedCount, remainingCount: getOfflineQueueCount(q)};
      }
    }
  }

  writeOfflineQueue(q);
  return {syncedCount, remainingCount: getOfflineQueueCount(q)};
}
