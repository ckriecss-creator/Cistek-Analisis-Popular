export interface OtaVersionInfo {
  version: string;
  buildId: string;
  builtAt: string;
  builtAtMs: number;
  repo: string;
}

export interface GitHubReleaseCheckResult {
  status: 'up-to-date' | 'update-available' | 'no-release' | 'error';
  remoteVersion: string;
  remoteBuildId: string;
  publishedAt: string;
  releasePageUrl: string;
  apkDownloadUrl: string;
  exeDownloadUrl: string;
  otaBundleDownloadUrl: string;
  message: string;
}

const STORAGE_REPO_KEY = 'cisteks_github_repo_slug';

export function normalizeGitHubRepoSlug(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const cleaned = trimmed
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`;
  }
  return '';
}

export function getStoredGitHubRepo(): string {
  const envRepo = normalizeGitHubRepoSlug(
    String(import.meta.env.VITE_GITHUB_REPO || ''),
  );
  if (envRepo) return envRepo;
  if (typeof window === 'undefined') return '';
  try {
    return normalizeGitHubRepoSlug(
      localStorage.getItem(STORAGE_REPO_KEY) || '',
    );
  } catch {
    return '';
  }
}

export function saveStoredGitHubRepo(raw: string): string {
  const slug = normalizeGitHubRepoSlug(raw);
  if (typeof window !== 'undefined') {
    try {
      if (slug) {
        localStorage.setItem(STORAGE_REPO_KEY, slug);
      } else {
        localStorage.removeItem(STORAGE_REPO_KEY);
      }
    } catch {
      // ignore storage failure
    }
  }
  return slug;
}

export function getEmbeddedBuildInfo(): OtaVersionInfo {
  const version = String(import.meta.env.VITE_APP_VERSION || '').trim() || 'Web';
  const buildId = String(import.meta.env.VITE_APP_BUILD_ID || '').trim();
  const builtAt = String(import.meta.env.VITE_APP_BUILT_AT || '').trim();
  const parsedMs = builtAt ? Date.parse(builtAt) : 0;
  return {
    version,
    buildId,
    builtAt,
    builtAtMs: Number.isFinite(parsedMs) ? parsedMs : 0,
    repo: getStoredGitHubRepo(),
  };
}

export async function readRuntimeOtaVersion(): Promise<OtaVersionInfo> {
  const fallback = getEmbeddedBuildInfo();
  try {
    const res = await fetch(`/ota-version.json?t=${Date.now()}`, {
      cache: 'no-store',
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      return fallback;
    }
    const data = await res.json();
    const repo =
      normalizeGitHubRepoSlug(String(data?.repo || '')) || fallback.repo;
    return {
      version: String(data?.version || fallback.version),
      buildId: String(data?.buildId || fallback.buildId),
      builtAt: String(data?.builtAt || fallback.builtAt),
      builtAtMs: Number(data?.builtAtMs) || fallback.builtAtMs,
      repo,
    };
  } catch {
    return fallback;
  }
}

export function buildReleaseUrls(repoSlug: string) {
  const clean = normalizeGitHubRepoSlug(repoSlug);
  if (!clean) {
    return {
      releasePageUrl: '',
      actionsPageUrl: '',
      apkDownloadUrl: '',
      exeDownloadUrl: '',
      otaBundleDownloadUrl: '',
    };
  }
  const base = `https://github.com/${clean}`;
  return {
    releasePageUrl: `${base}/releases/tag/latest`,
    actionsPageUrl: `${base}/actions`,
    apkDownloadUrl: `${base}/releases/download/latest/Cisteks-Studio-Analysis.apk`,
    exeDownloadUrl: `${base}/releases/download/latest/Cisteks-Studio-Analysis.exe`,
    otaBundleDownloadUrl: `${base}/releases/download/latest/Cisteks-Studio-Analysis-Update-Bundle.zip`,
  };
}

export async function checkLatestGitHubRelease(
  repoInput: string,
  currentInfo: OtaVersionInfo,
): Promise<GitHubReleaseCheckResult> {
  const repo = normalizeGitHubRepoSlug(repoInput);
  const urls = buildReleaseUrls(repo);
  if (!repo) {
    return {
      status: 'error',
      remoteVersion: '',
      remoteBuildId: '',
      publishedAt: '',
      releasePageUrl: '',
      apkDownloadUrl: '',
      exeDownloadUrl: '',
      otaBundleDownloadUrl: '',
      message: 'Escribe tu repositorio en formato usuario/repositorio.',
    };
  }

  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/releases/tags/latest`,
      {
        headers: {Accept: 'application/vnd.github+json'},
        cache: 'no-store',
      },
    );

    if (res.status === 404) {
      return {
        status: 'no-release',
        remoteVersion: '',
        remoteBuildId: '',
        publishedAt: '',
        ...urls,
        message:
          'Aún no se ha publicado el Release "latest". Ejecuta el workflow en la pestaña Actions de GitHub.',
      };
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const release = await res.json();
    const assets: Array<{name?: string; browser_download_url?: string}> =
      Array.isArray(release?.assets) ? release.assets : [];

    const apkAsset = assets.find((a) =>
      String(a?.name || '').endsWith('.apk'),
    );
    const exeAsset = assets.find((a) =>
      String(a?.name || '').endsWith('.exe'),
    );
    const zipAsset = assets.find((a) =>
      String(a?.name || '').includes('Update-Bundle'),
    );

    const releaseName = String(release?.name || '');
    const releaseBody = String(release?.body || '');
    const versionMatch = releaseName.match(/v([\d.]+)/i);
    const buildMatch = releaseBody.match(/\(([a-f0-9]{7,12})\)/i);

    const remoteVersion = versionMatch ? versionMatch[1] : '';
    const remoteBuildId = buildMatch ? buildMatch[1] : '';
    const publishedAt = String(release?.published_at || '');
    const publishedMs = publishedAt ? Date.parse(publishedAt) : 0;

    const sameBuild =
      Boolean(currentInfo.buildId && remoteBuildId) &&
      currentInfo.buildId.startsWith(remoteBuildId);

    const isUpdateAvailable =
      !sameBuild &&
      Boolean(remoteBuildId || publishedMs > 0) &&
      (!currentInfo.buildId ||
        (publishedMs > currentInfo.builtAtMs + 15000 &&
          remoteVersion !== currentInfo.version));

    return {
      status: isUpdateAvailable ? 'update-available' : 'up-to-date',
      remoteVersion,
      remoteBuildId,
      publishedAt,
      releasePageUrl: String(release?.html_url || urls.releasePageUrl),
      apkDownloadUrl: apkAsset?.browser_download_url || urls.apkDownloadUrl,
      exeDownloadUrl: exeAsset?.browser_download_url || urls.exeDownloadUrl,
      otaBundleDownloadUrl:
        zipAsset?.browser_download_url || urls.otaBundleDownloadUrl,
      message: isUpdateAvailable
        ? `Hay una nueva compilación disponible (${remoteVersion ? `v${remoteVersion}` : remoteBuildId}).`
        : currentInfo.buildId
          ? `Tu app está al día (${currentInfo.version ? `v${currentInfo.version}` : currentInfo.buildId}).`
          : `Release disponible en GitHub (${remoteVersion ? `v${remoteVersion}` : 'latest'}).`,
    };
  } catch {
    return {
      status: 'error',
      remoteVersion: '',
      remoteBuildId: '',
      publishedAt: '',
      ...urls,
      message:
        'No se pudo consultar GitHub ahora (revisa tu conexión o si el repositorio es público).',
    };
  }
}
