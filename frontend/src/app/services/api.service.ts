import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BookChapter, BookSummary, ProcessingJob, ReaderSentence, ReadingProgress } from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly baseUrl = 'http://localhost:5098/api';

  constructor(private readonly http: HttpClient) {}

  uploadBook(file: File, defaultShowTranslation: boolean, defaultShowPronunciation: boolean): Observable<{ bookId: string; jobId: string }> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('defaultShowTranslation', String(defaultShowTranslation));
    formData.append('defaultShowPronunciation', String(defaultShowPronunciation));
    return this.http.post<{ bookId: string; jobId: string }>(`${this.baseUrl}/books/upload`, formData);
  }

  getBooks(): Observable<BookSummary[]> {
    return this.http.get<BookSummary[]>(`${this.baseUrl}/books`);
  }

  getBook(bookId: string): Observable<BookSummary> {
    return this.http.get<BookSummary>(`${this.baseUrl}/books/${bookId}`);
  }

  getJob(bookId: string): Observable<ProcessingJob> {
    return this.http.get<ProcessingJob>(`${this.baseUrl}/jobs/${bookId}`);
  }

  getSentences(bookId: string, page: number, pageSize: number, includeTranslation: boolean, includePronunciation: boolean): Observable<ReaderSentence[]> {
    const params = new HttpParams()
      .set('page', page)
      .set('pageSize', pageSize)
      .set('includeTranslation', includeTranslation)
      .set('includePronunciation', includePronunciation);

    return this.http.get<ReaderSentence[]>(`${this.baseUrl}/reader/${bookId}/sentences`, { params });
  }

  getProgress(bookId: string): Observable<ReadingProgress> {
    return this.http.get<ReadingProgress>(`${this.baseUrl}/reader/${bookId}/progress`);
  }

  saveProgress(bookId: string, currentPage: number, sentenceIndex: number, percent: number): Observable<ReadingProgress> {
    return this.http.put<ReadingProgress>(`${this.baseUrl}/reader/${bookId}/progress`, {
      currentPage,
      sentenceIndex,
      percent
    });
  }

  getChapters(bookId: string): Observable<BookChapter[]> {
    return this.http.get<BookChapter[]>(`${this.baseUrl}/books/${bookId}/chapters`);
  }

  getExportUrl(bookId: string, includeTranslation: boolean, includePronunciation: boolean): string {
    return `${this.baseUrl}/books/${bookId}/export?includeTranslation=${includeTranslation}&includePronunciation=${includePronunciation}`;
  }

  deleteBook(bookId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/books/${bookId}`);
  }
}
