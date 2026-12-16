export type MediaCategory =
  | 'Videojuego'
  | 'Película'
  | 'Serie'
  | 'Libro'
  | 'Página Web'
  | 'Tienda';

export type GenerationMode = 'manual' | 'ai' | 'hybrid';

export interface SessionLog {
  id: string;
  number: number;
  date: string;
  progress: string;
  notes: string;
}

export interface AnalysisSection {
  id: string;
  icon: string;
  title: string;
  rating: string;
  content: string;
}

export interface WeightedPoint {
  id: string;
  text: string;
  weight: number;
}

export interface ReviewItem {
  id: string;
  title: string;
  category: MediaCategory;
  platform: string;
  genre: string;
  duration: string;
  isCompleted: boolean;
  sessions: SessionLog[];
  includeSessionsInManual: boolean;
  sections: AnalysisSection[];
  positives: WeightedPoint[];
  negatives: WeightedPoint[];
  generationMode: GenerationMode;
  verdictText: string;
  updatedAt: string;
  score10?: number | null;
  steamLabel?: string;
  posPercent?: number;
  negPercent?: number;
  workProfileId?: string;
  workKey?: string;
  coverImage?: string;
  releaseYear?: string;
  summary?: string;
  externalSource?: string;
  externalId?: string;
}

export interface WorkspaceState {
  tabs: ReviewItem[];
  activeTabIndex: number;
}

export interface CalculatedMetrics {
  posSum: number;
  negSum: number;
  pointsPosSum: number;
  pointsNegSum: number;
  sectionsPosSum: number;
  sectionsNegSum: number;
  ratedSectionsCount: number;
  sectionsAvg5: number | null;
  totalWeight: number;
  posPercent: number;
  negPercent: number;
  score10: number | null;
  steamLabel: string;
  labelColor: string;
  hasCritical5: boolean;
  severe4PlusCount: number;
}

export type AuthChoiceMode = 'pending' | 'guest' | 'google';

export interface MediaSearchResult {
  externalId: string;
  source:
    | 'steam'
    | 'tvmaze'
    | 'imdb'
    | 'openlibrary'
    | 'wikipedia'
    | 'ai_search'
    | 'community';
  title: string;
  category: MediaCategory;
  platform: string;
  genre: string;
  releaseYear: string;
  coverImage: string;
  summary: string;
  workProfileId?: string;
  workKey?: string;
  existingAverageScore10?: number | null;
  existingReviewsCount?: number;
}

export interface WorkProfile {
  id: string;
  workKey: string;
  title: string;
  category: MediaCategory;
  platform: string;
  genre: string;
  releaseYear: string;
  coverImage: string;
  summary: string;
  source: string;
  externalId: string;
  isPublic: boolean;
  createdByUid: string;
  createdByName: string;
  clientUpdatedAt: string;
}

export interface CommunityPost {
  id: string;
  reviewId: string;
  authorUid: string;
  authorName: string;
  authorPhotoURL: string;
  workKey: string;
  title: string;
  category: MediaCategory;
  platform: string;
  genre: string;
  duration: string;
  isCompleted: boolean;
  isPublished: boolean;
  verdictText: string;
  positives: WeightedPoint[];
  negatives: WeightedPoint[];
  score10: number | null;
  steamLabel: string;
  posPercent: number;
  negPercent: number;
  clientUpdatedAt: string;
}

export interface CommunityWorkAggregate {
  workKey: string;
  workProfileId: string;
  title: string;
  category: MediaCategory;
  platform: string;
  genre: string;
  releaseYear: string;
  coverImage: string;
  summary: string;
  source: string;
  posts: CommunityPost[];
  ratedCount: number;
  sumScores: number;
  averageScore10: number | null;
  averagePosPercent: number;
  steamLabel: string;
  labelColor: string;
  latestUpdatedAt: string;
}
