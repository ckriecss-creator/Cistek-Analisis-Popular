import type {
  AnalysisSection,
  CalculatedMetrics,
  CommunityPost,
  CommunityWorkAggregate,
  MediaCategory,
  ReviewItem,
  WorkProfile,
} from '../types/review';

export const STORAGE_KEYS = {
  WORKSPACE: 'cisteks_workspace_v2',
  REVIEWS_DB: 'cisteks_reviews_db_v2',
  LAST_BACKUP: 'cisteks_last_backup_v2',
  SESSION_FLAG: 'cisteks_session_active',
  USER_MODE_PREF: 'cisteks_user_mode_pref',
  TUTORIAL_DONE: 'cisteks_tutorial_done_v1',
  OFFLINE_QUEUE: 'cisteks_offline_sync_queue_v1',
  // Legacy fallback keys for seamless migration
  LEGACY_WORKSPACE: 'ckriecs_workspace_v2',
  LEGACY_REVIEWS_DB: 'ckriecs_reviews_db_v2',
  LEGACY_LAST_BACKUP: 'ckriecs_last_backup_v2',
};

export const ALL_MEDIA_CATEGORIES: MediaCategory[] = [
  'Videojuego',
  'Película',
  'Serie',
  'Libro',
  'Página Web',
  'Tienda',
];

export function normalizeMediaCategory(raw: unknown): MediaCategory {
  if (
    raw === 'Película' ||
    raw === 'Serie' ||
    raw === 'Libro' ||
    raw === 'Página Web' ||
    raw === 'Tienda'
  ) {
    return raw;
  }
  return 'Videojuego';
}

export const PRESET_SECTIONS_GAME = [
  {icon: '🎮', title: 'Jugabilidad'},
  {icon: '📖', title: 'Historia'},
  {icon: '🌍', title: 'Mundo / Ambientación'},
  {icon: '🎨', title: 'Gráficos'},
  {icon: '🎵', title: 'Sonido'},
  {icon: '⚙️', title: 'Rendimiento / Bugs'},
  {icon: '⭐', title: 'Lo Mejor'},
  {icon: '💀', title: 'Lo Peor'},
];

export const PRESET_SECTIONS_MEDIA = [
  {icon: '📖', title: 'Trama / Guion'},
  {icon: '🎭', title: 'Actuaciones'},
  {icon: '🎬', title: 'Dirección y Fotografía'},
  {icon: '⏱️', title: 'Ritmo'},
  {icon: '🎵', title: 'Banda Sonora'},
  {icon: '⭐', title: 'Lo Mejor'},
  {icon: '💀', title: 'Lo Peor'},
];

export const PRESET_SECTIONS_BOOK = [
  {icon: '📖', title: 'Historia / Trama'},
  {icon: '✍️', title: 'Escritura y Estilo'},
  {icon: '🧑', title: 'Personajes'},
  {icon: '⏱️', title: 'Ritmo de Lectura'},
  {icon: '💡', title: 'Profundidad / Mensaje'},
  {icon: '⭐', title: 'Lo Mejor'},
  {icon: '💀', title: 'Lo Peor'},
];

export const PRESET_SECTIONS_WEB = [
  {icon: '🎨', title: 'Diseño e Interfaz (UI/UX)'},
  {icon: '🧭', title: 'Utilidad / Contenido'},
  {icon: '⚡', title: 'Velocidad y Estabilidad'},
  {icon: '📱', title: 'Facilidad de Uso'},
  {icon: '🔒', title: 'Privacidad / Confianza'},
  {icon: '⭐', title: 'Lo Mejor'},
  {icon: '💀', title: 'Lo Peor'},
];

export const PRESET_SECTIONS_STORE = [
  {icon: '🛍️', title: 'Variedad y Calidad de Productos'},
  {icon: '💲', title: 'Precios y Ofertas'},
  {icon: '🎧', title: 'Atención al Cliente'},
  {icon: '🚚', title: 'Envíos y Tiempos de Entrega'},
  {icon: '🛡️', title: 'Seguridad / Métodos de Pago'},
  {icon: '⭐', title: 'Lo Mejor'},
  {icon: '💀', title: 'Lo Peor'},
];

export function getPresetSectionsForCategory(
  category: MediaCategory,
): Array<{icon: string; title: string}> {
  if (category === 'Videojuego') return PRESET_SECTIONS_GAME;
  if (category === 'Libro') return PRESET_SECTIONS_BOOK;
  if (category === 'Página Web') return PRESET_SECTIONS_WEB;
  if (category === 'Tienda') return PRESET_SECTIONS_STORE;
  return PRESET_SECTIONS_MEDIA;
}

export function createSectionsFromPreset(
  preset: Array<{icon: string; title: string}>,
): AnalysisSection[] {
  return preset.map((item, idx) => ({
    id: `sec_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
    icon: item.icon,
    title: item.title,
    rating: '',
    content: '',
  }));
}

export function createBlankReviewObject(
  category: MediaCategory = 'Videojuego',
): ReviewItem {
  const preset = getPresetSectionsForCategory(category);
  return {
    id: `rev_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    title: '',
    category,
    platform: '',
    genre: '',
    duration: '',
    isCompleted: false,
    sessions: [],
    includeSessionsInManual: false,
    sections: createSectionsFromPreset(preset),
    positives: [],
    negatives: [],
    generationMode: 'ai',
    verdictText: '',
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeReviewItem(raw: Partial<ReviewItem>): ReviewItem {
  const cat = normalizeMediaCategory(raw.category);
  const blank = createBlankReviewObject(cat);
  const safeId =
    typeof raw.id === 'string' && /^[a-zA-Z0-9_-]+$/.test(raw.id)
      ? raw.id
      : blank.id;

  return {
    ...blank,
    ...raw,
    id: safeId,
    category: cat,
    title: typeof raw.title === 'string' ? raw.title : '',
    platform: typeof raw.platform === 'string' ? raw.platform : '',
    genre: typeof raw.genre === 'string' ? raw.genre : '',
    duration: typeof raw.duration === 'string' ? raw.duration : '',
    isCompleted: Boolean(raw.isCompleted),
    includeSessionsInManual: Boolean(raw.includeSessionsInManual),
    generationMode:
      raw.generationMode === 'manual' || raw.generationMode === 'hybrid'
        ? raw.generationMode
        : 'ai',
    verdictText: typeof raw.verdictText === 'string' ? raw.verdictText : '',
    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
    sections:
      Array.isArray(raw.sections) && raw.sections.length > 0
        ? raw.sections
        : blank.sections,
    positives: Array.isArray(raw.positives) ? raw.positives : [],
    negatives: Array.isArray(raw.negatives) ? raw.negatives : [],
    updatedAt:
      typeof raw.updatedAt === 'string'
        ? raw.updatedAt
        : new Date().toISOString(),
    ...(typeof raw.workProfileId === 'string' && raw.workProfileId
      ? {workProfileId: raw.workProfileId}
      : {}),
    ...(typeof raw.workKey === 'string' && raw.workKey
      ? {workKey: raw.workKey}
      : {}),
    ...(typeof raw.coverImage === 'string' && raw.coverImage
      ? {coverImage: raw.coverImage}
      : {}),
    ...(typeof raw.releaseYear === 'string' && raw.releaseYear
      ? {releaseYear: raw.releaseYear}
      : {}),
    ...(typeof raw.summary === 'string' && raw.summary
      ? {summary: raw.summary}
      : {}),
    ...(typeof raw.externalSource === 'string' && raw.externalSource
      ? {externalSource: raw.externalSource}
      : {}),
    ...(typeof raw.externalId === 'string' && raw.externalId
      ? {externalId: raw.externalId}
      : {}),
  };
}

export function tabHasUserContent(tab?: ReviewItem | null): boolean {
  if (!tab) return false;
  if ((tab.title || '').trim().length > 0) return true;
  if ((tab.platform || '').trim().length > 0) return true;
  if ((tab.genre || '').trim().length > 0) return true;
  if ((tab.duration || '').trim().length > 0) return true;
  if ((tab.verdictText || '').trim().length > 0) return true;
  if (Array.isArray(tab.sessions) && tab.sessions.length > 0) return true;
  if (Array.isArray(tab.positives) && tab.positives.length > 0) return true;
  if (Array.isArray(tab.negatives) && tab.negatives.length > 0) return true;
  if (
    Array.isArray(tab.sections) &&
    tab.sections.some(
      (s) =>
        (s.content || '').trim().length > 0 || String(s.rating || '').length > 0,
    )
  ) {
    return true;
  }
  return false;
}

export function getCategoryEmoji(category?: string): string {
  if (category === 'Película') return '🎬';
  if (category === 'Serie') return '📺';
  if (category === 'Libro') return '📚';
  if (category === 'Página Web') return '🌐';
  if (category === 'Tienda') return '🛒';
  return '🎮';
}

export function getVerdictLabelFromPercent(
  posPercent: number,
  hasCritical5 = false,
): {steamLabel: string; labelColor: string} {
  if (posPercent >= 90 && !hasCritical5) {
    return {steamLabel: 'Extremadamente positivo', labelColor: 'text-steam-blue'};
  }
  if (posPercent >= 80) {
    return {steamLabel: 'Muy positivo', labelColor: 'text-steam-blue'};
  }
  if (posPercent >= 70) {
    return {steamLabel: 'Mayormente positivo', labelColor: 'text-steam-pos'};
  }
  if (posPercent >= 45) {
    return {steamLabel: 'Variado', labelColor: 'text-steam-warn'};
  }
  if (posPercent >= 25) {
    return {steamLabel: 'Mayormente negativo', labelColor: 'text-steam-neg'};
  }
  return {steamLabel: 'Extremadamente negativo', labelColor: 'text-steam-neg'};
}

// Alias compatible
export const getSteamLabelFromPercent = getVerdictLabelFromPercent;

export function isNegativeAnalysisSection(title?: string): boolean {
  const normalized = (title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return normalized === 'lo peor' || normalized.includes('lo peor');
}

export function isVoidOrUnratedSectionRating(rating?: string | number | null): boolean {
  const raw = String(rating ?? '').trim().toLowerCase();
  if (!raw || raw === 'anular' || raw === 'none') return true;
  const val = Number(raw);
  return !Number.isFinite(val) || val < 1 || val > 5;
}

/**
 * Motor justo y unificado del "Análisis por Puntos Final":
 * - Cada Punto Positivo (+) suma su peso (1..5) a lo positivo.
 * - Cada Punto Negativo (-) suma su gravedad (1..5) a lo negativo.
 * - Cada Apartado normal con nota r (1..5) equivale a r puntos positivos y (5 - r) negativos.
 * - En apartados negativos como "Lo Peor", cualquier nota r (1..5) NO suma positivo:
 *   suma r puntos directamente a lo negativo (y si se deja vacío o en "Anular", no se contea).
 * - Los fallos graves/críticos de la lista negativa (4/5 y 5/5) aplican penalización extra.
 */
export function calculateMetricsForTab(tab: ReviewItem): CalculatedMetrics {
  const positives = tab.positives || [];
  const negatives = tab.negatives || [];
  const sections = tab.sections || [];

  const pointsPosSum = positives.reduce(
    (acc, item) => acc + Math.min(5, Math.max(0, Number(item.weight) || 0)),
    0,
  );
  const pointsNegSum = negatives.reduce(
    (acc, item) => acc + Math.min(5, Math.max(0, Number(item.weight) || 0)),
    0,
  );

  const ratedSections = sections.filter(
    (s) => !isVoidOrUnratedSectionRating(s.rating),
  );

  let sectionsPosSum = 0;
  let sectionsNegSum = 0;

  ratedSections.forEach((s) => {
    const val = Math.min(5, Math.max(1, Number(s.rating)));
    if (isNegativeAnalysisSection(s.title)) {
      // "Lo Peor" con nota numérica nunca suma positivo: suma directamente como negativo
      sectionsNegSum += val;
    } else {
      sectionsPosSum += val;
      sectionsNegSum += 5 - val;
    }
  });

  const ratedSectionsCount = ratedSections.length;
  const sectionsTotalWeight = sectionsPosSum + sectionsNegSum;
  const sectionsAvg5 =
    sectionsTotalWeight > 0
      ? Number(((sectionsPosSum / sectionsTotalWeight) * 5).toFixed(1))
      : null;

  const posSum = pointsPosSum + sectionsPosSum;
  const negSum = pointsNegSum + sectionsNegSum;
  const totalWeight = posSum + negSum;

  const hasCritical5 = negatives.some((item) => Number(item.weight) === 5);
  const severe4PlusCount = negatives.filter(
    (item) => Number(item.weight) >= 4,
  ).length;

  if (totalWeight === 0) {
    return {
      posSum: 0,
      negSum: 0,
      pointsPosSum: 0,
      pointsNegSum: 0,
      sectionsPosSum: 0,
      sectionsNegSum: 0,
      ratedSectionsCount: 0,
      sectionsAvg5: null,
      totalWeight: 0,
      posPercent: 0,
      negPercent: 0,
      score10: null,
      steamLabel: 'Sin datos suficientes',
      labelColor: 'text-steam-muted',
      hasCritical5: false,
      severe4PlusCount: 0,
    };
  }

  const posPercent = Math.round((posSum / totalWeight) * 100);
  const negPercent = 100 - posPercent;

  let rawScore = (posSum / totalWeight) * 10;
  if (hasCritical5) {
    rawScore = Math.max(1.0, rawScore - 1.2);
  } else if (severe4PlusCount > 0) {
    rawScore = Math.max(1.0, rawScore - 0.3 * severe4PlusCount);
  }
  const score10 = Number(rawScore.toFixed(1));

  const {steamLabel, labelColor} = getVerdictLabelFromPercent(
    posPercent,
    hasCritical5,
  );

  return {
    posSum,
    negSum,
    pointsPosSum,
    pointsNegSum,
    sectionsPosSum,
    sectionsNegSum,
    ratedSectionsCount,
    sectionsAvg5,
    totalWeight,
    posPercent,
    negPercent,
    score10,
    steamLabel,
    labelColor,
    hasCritical5,
    severe4PlusCount,
  };
}

export function compileManualSections(tab: ReviewItem): string {
  const filled = (tab.sections || []).filter(
    (s) =>
      (s.content || '').trim().length > 0 ||
      !isVoidOrUnratedSectionRating(s.rating),
  );
  const blocks: string[] = [];

  filled.forEach((sec) => {
    const isVoid = isVoidOrUnratedSectionRating(sec.rating);
    const isNeg = isNegativeAnalysisSection(sec.title);
    const ratingStr = isVoid
      ? String(sec.rating || '').toLowerCase() === 'anular'
        ? ' [Anulado]'
        : ''
      : isNeg
        ? ` [Negativo -${sec.rating} pts]`
        : ` [${sec.rating}/5]`;
    const body = (sec.content || '').trim() || 'Sin comentarios adicionales.';
    blocks.push(`${sec.icon} ${sec.title.toUpperCase()}${ratingStr}:\n${body}`);
  });

  if (tab.includeSessionsInManual && (tab.sessions || []).length > 0) {
    blocks.push(
      '📓 BITÁCORA DE SESIONES:\n' +
        tab.sessions
          .map((s) => `• Sesión #${s.number} (${s.progress}): ${s.notes}`)
          .join('\n'),
    );
  }

  return blocks.join('\n\n');
}

export function buildOfflineSmartOpinion(
  tab: ReviewItem,
  metrics: CalculatedMetrics,
): string {
  const title = (tab.title || 'esta obra').trim();
  const typeWord =
    tab.category === 'Videojuego'
      ? 'videojuego'
      : tab.category === 'Película'
        ? 'película'
        : tab.category === 'Serie'
          ? 'serie'
          : tab.category === 'Libro'
            ? 'libro'
            : tab.category === 'Tienda'
              ? 'tienda'
              : 'página web';

  const sectionsNote =
    metrics.ratedSectionsCount > 0 && metrics.sectionsAvg5 !== null
      ? ` Sus ${metrics.ratedSectionsCount} apartados evaluados promedian ${metrics.sectionsAvg5}/5.`
      : '';

  const scopeHeader = tab.isCompleted
    ? `[RESEÑA FINAL COMPLETADA] Tras completar ${title}, el Análisis por Puntos Final en Cisteks Studio Analysis marca "${metrics.steamLabel}" (${metrics.posPercent}% positivo · ${metrics.score10 !== null ? metrics.score10 + '/10' : 'Sin nota'}).${sectionsNote}`
    : `[IMPRESIONES HASTA EL MOMENTO] Con ${tab.sessions.length || 1} sesiones registradas y el análisis en progreso, ${title} mantiene una tendencia "${metrics.steamLabel}" (${metrics.posPercent}% positivo · ${metrics.score10 !== null ? metrics.score10 + '/10' : 'Sin nota'}).${sectionsNote}`;

  const topPos = [...(tab.positives || [])]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 2);
  const topNeg = [...(tab.negatives || [])]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 2);

  const posStr =
    topPos.length > 0
      ? `Entre sus puntos más fuertes destacan ${topPos.map((p) => `"${p.text}" (${p.weight}/5)`).join(' y ')}.`
      : '';
  const negStr =
    topNeg.length > 0
      ? `En el apartado negativo se ve afectado por ${topNeg.map((n) => `"${n.text}" (${n.weight}/5)`).join(' y ')}.`
      : '';

  let verdict = '';
  if (metrics.hasCritical5) {
    verdict = `Debido a fallos críticos de gravedad 5/5, esta propuesta (${typeWord}) deja bastante que desear en su estado actual y conviene esperar mejoras antes de recomendarla.`;
  } else if (metrics.posPercent >= 75) {
    verdict = `En conclusión, es una propuesta muy sólida y recomendable dentro de su categoría.`;
  } else if (metrics.posPercent >= 50) {
    verdict = `En conclusión, es una opción aceptable pero irregular: tiene virtudes claras, aunque sus fallos frenan la experiencia.`;
  } else {
    verdict = `En conclusión, el peso de los problemas supera sus aciertos y deja que desear.`;
  }

  return `${scopeHeader} ${posStr}\n\n${negStr} ${verdict}`.trim();
}

export function buildFormattedTextForWork(
  workObj: ReviewItem,
  format: 'clean' | 'bbcode',
): string {
  const m = calculateMetricsForTab(workObj);
  const title = (workObj.title || 'Análisis sin título').trim();
  const scopeText = workObj.isCompleted
    ? 'RESEÑA FINAL COMPLETADA'
    : `IMPRESIONES HASTA EL MOMENTO (${(workObj.sessions || []).length} sesiones · En progreso)`;

  const scoreStr =
    m.score10 !== null
      ? `${m.score10.toFixed(1)}/10 — ${m.steamLabel} (${m.posPercent}% Positivo | ${m.negPercent}% Negativo)`
      : 'Sin puntuación calculada';

  const ratedSections = (workObj.sections || []).filter(
    (s) => !isVoidOrUnratedSectionRating(s.rating),
  );

  let out = '';

  if (format === 'bbcode') {
    out += `[h1]${title} (${workObj.category})[/h1]\n`;
    if (workObj.platform || workObj.genre) {
      out += `[i]${[workObj.platform, workObj.genre].filter(Boolean).join(' · ')}[/i]\n`;
    }
    out += `[b]Estado:[/b] ${scopeText}\n`;
    if (workObj.duration) {
      out += `[b]Progreso / Duración:[/b] ${workObj.duration}\n`;
    }
    out += `[b]Análisis por Puntos Final:[/b] [u]${scoreStr}[/u]\n\n`;

    if ((workObj.verdictText || '').trim()) {
      out += `[h2]Análisis y Veredicto[/h2]\n${workObj.verdictText.trim()}\n\n`;
    }

    if (ratedSections.length > 0) {
      out += `[h3]📊 Apartados Evaluados (${m.sectionsAvg5 ?? '--'}/5)[/h3]\n[list]\n`;
      ratedSections.forEach((sec) => {
        const badge = isNegativeAnalysisSection(sec.title)
          ? `${sec.rating}/5 (Negativo -${sec.rating} pts)`
          : `${sec.rating}/5`;
        out += `[*] [b]${sec.icon} ${sec.title}:[/b] ${badge}\n`;
      });
      out += `[/list]\n\n`;
    }

    if ((workObj.positives || []).length > 0) {
      out += `[h3]✔ Puntos Positivos (+${m.pointsPosSum} pts)[/h3]\n[list]\n`;
      workObj.positives.forEach((p) => {
        out += `[*] [b][${p.weight}/5][/b] ${p.text}\n`;
      });
      out += `[/list]\n\n`;
    }

    if ((workObj.negatives || []).length > 0) {
      out += `[h3]✘ Puntos Negativos (-${m.pointsNegSum} pts)[/h3]\n[list]\n`;
      workObj.negatives.forEach((n) => {
        out += `[*] [b][${n.weight}/5][/b] ${n.text}\n`;
      });
      out += `[/list]\n\n`;
    }

    out += `[i]Analizado con Cisteks Studio Analysis[/i]`;
  } else {
    out += `============================================\n`;
    out += `${title.toUpperCase()} (${workObj.category})\n`;
    if (workObj.platform || workObj.genre) {
      out += `${[workObj.platform, workObj.genre].filter(Boolean).join(' · ')}\n`;
    }
    out += `Estado: ${scopeText}\n`;
    if (workObj.duration) out += `Progreso: ${workObj.duration}\n`;
    out += `ANÁLISIS POR PUNTOS FINAL: ${scoreStr}\n`;
    out += `============================================\n\n`;

    if ((workObj.verdictText || '').trim()) {
      out += `${workObj.verdictText.trim()}\n\n`;
    }

    if (ratedSections.length > 0) {
      out += `APARTADOS EVALUADOS (Prom: ${m.sectionsAvg5 ?? '--'}/5):\n`;
      ratedSections.forEach((sec) => {
        const badge = isNegativeAnalysisSection(sec.title)
          ? `${sec.rating}/5 (Negativo -${sec.rating} pts)`
          : `${sec.rating}/5`;
        out += `  • ${sec.icon} ${sec.title}: ${badge}\n`;
      });
      out += `\n`;
    }

    if ((workObj.positives || []).length > 0) {
      out += `PUNTOS POSITIVOS (+${m.pointsPosSum} pts):\n`;
      workObj.positives.forEach((p) => {
        out += `  + [${p.weight}/5] ${p.text}\n`;
      });
      out += `\n`;
    }

    if ((workObj.negatives || []).length > 0) {
      out += `PUNTOS NEGATIVOS (-${m.pointsNegSum} pts):\n`;
      workObj.negatives.forEach((n) => {
        out += `  - [${n.weight}/5] ${n.text}\n`;
      });
      out += `\n`;
    }

    out += `— Cisteks Studio Analysis`;
  }

  return out.trim();
}

export function buildWorkKey(title: string, category: MediaCategory): string {
  const cleanTitle = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${category}::${cleanTitle || 'sin titulo'}`.slice(0, 280);
}

function shortHashHex(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').slice(0, 6);
}

export function buildWorkProfileId(
  title: string,
  category: MediaCategory,
): string {
  const catSlug =
    category === 'Película'
      ? 'pelicula'
      : category === 'Serie'
        ? 'serie'
        : category === 'Libro'
          ? 'libro'
          : category === 'Página Web'
            ? 'web'
            : category === 'Tienda'
              ? 'tienda'
              : 'juego';
  const workKey = buildWorkKey(title, category);
  const titleSlug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72);
  const hash = shortHashHex(workKey);
  return `wp_${catSlug}_${titleSlug || 'obra'}_${hash}`.slice(0, 128);
}

export function aggregateCommunityWorks(
  posts: CommunityPost[],
  workProfiles: WorkProfile[] = [],
): CommunityWorkAggregate[] {
  const profileByKey = new Map<string, WorkProfile>();
  workProfiles.forEach((profile) => {
    const key =
      profile.workKey || buildWorkKey(profile.title, profile.category);
    if (!profileByKey.has(key)) {
      profileByKey.set(key, profile);
    }
  });

  const postsByKey = new Map<string, CommunityPost[]>();
  posts.forEach((post) => {
    const key = post.workKey || buildWorkKey(post.title, post.category);
    const arr = postsByKey.get(key) || [];
    arr.push(post);
    postsByKey.set(key, arr);
  });

  const allKeys = new Set<string>([
    ...profileByKey.keys(),
    ...postsByKey.keys(),
  ]);

  const aggregates: CommunityWorkAggregate[] = [];

  allKeys.forEach((workKey) => {
    const profile = profileByKey.get(workKey);
    const workPosts = postsByKey.get(workKey) || [];
    const sorted = [...workPosts].sort((a, b) =>
      (b.clientUpdatedAt || '').localeCompare(a.clientUpdatedAt || ''),
    );

    const rated = sorted.filter(
      (p) => typeof p.score10 === 'number' && !Number.isNaN(p.score10),
    );
    const sumScores = Number(
      rated.reduce((acc, p) => acc + Number(p.score10 || 0), 0).toFixed(1),
    );
    const averageScore10 =
      rated.length > 0 ? Number((sumScores / rated.length).toFixed(1)) : null;

    const avgPosPercent =
      sorted.length > 0
        ? Math.round(
            sorted.reduce((acc, p) => acc + (Number(p.posPercent) || 0), 0) /
              sorted.length,
          )
        : 0;

    const {steamLabel, labelColor} =
      sorted.length === 0
        ? {
            steamLabel: 'Perfil creado · Esperando reseñas',
            labelColor: 'text-steam-blue',
          }
        : averageScore10 !== null
          ? getVerdictLabelFromPercent(avgPosPercent, false)
          : {steamLabel: 'Sin puntaje numérico', labelColor: 'text-steam-muted'};

    const title = profile?.title || sorted[0]?.title || 'Obra sin título';
    const category = normalizeMediaCategory(
      profile?.category || sorted[0]?.category,
    );

    aggregates.push({
      workKey,
      workProfileId: profile?.id || buildWorkProfileId(title, category),
      title,
      category,
      platform: profile?.platform || sorted[0]?.platform || '',
      genre: profile?.genre || sorted[0]?.genre || '',
      releaseYear: profile?.releaseYear || '',
      coverImage: profile?.coverImage || '',
      summary: profile?.summary || '',
      source: profile?.source || (sorted.length > 0 ? 'community' : ''),
      posts: sorted,
      ratedCount: rated.length,
      sumScores,
      averageScore10,
      averagePosPercent: avgPosPercent,
      steamLabel,
      labelColor,
      latestUpdatedAt:
        sorted[0]?.clientUpdatedAt || profile?.clientUpdatedAt || '',
    });
  });

  // Orden de popularidad: 1° Mayor cantidad de reseñas, 2° Suma total de puntos, 3° Promedio
  return aggregates.sort((a, b) => {
    if (b.posts.length !== a.posts.length) {
      return b.posts.length - a.posts.length;
    }
    if (b.sumScores !== a.sumScores) {
      return b.sumScores - a.sumScores;
    }
    if ((b.averageScore10 ?? -1) !== (a.averageScore10 ?? -1)) {
      return (b.averageScore10 ?? -1) - (a.averageScore10 ?? -1);
    }
    return (b.latestUpdatedAt || '').localeCompare(a.latestUpdatedAt || '');
  });
}
