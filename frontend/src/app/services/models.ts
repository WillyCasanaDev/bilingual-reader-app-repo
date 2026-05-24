export type BookStatus = 'Uploaded' | 'Processing' | 'Ready' | 'Failed';

export interface BookSummary {
  id: string;
  title: string;
  status: BookStatus;
  currentSentenceIndex: number;
  percentComplete: number;
  totalSentences: number;
  defaultShowTranslation: boolean;
  defaultShowPronunciation: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface ProcessingJob {
  id: string;
  bookId: string;
  stage: string;
  status: string;
  percent: number;
  error?: string;
  diagnosticsJson?: string;
  updatedAtUtc: string;
}

export interface ReaderSentence {
  id: string;
  order: number;
  englishText: string;
  translation?: string;
  pronunciation?: string;
}

export interface BookChapter {
  sentenceOrder: number;
  label: string;
  title: string;
}

export interface ReadingProgress {
  id?: string;
  bookId: string;
  currentPage: number;
  sentenceIndex: number;
  percent: number;
  updatedAtUtc?: string;
}
