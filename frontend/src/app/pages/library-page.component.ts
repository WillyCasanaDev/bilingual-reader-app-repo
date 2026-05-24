import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LibraryStore } from '../stores/library.store';
import { ApiService } from '../services/api.service';

type FilterTab = 'All' | 'Reading' | 'Finished' | 'Processing';

const SPINE_CLASSES = ['s1', 's2', 's3', 's4'] as const;

@Component({
  standalone: true,
  selector: 'app-library-page',
  imports: [CommonModule, RouterLink],
  template: `
    <div class="lib-body">

      <!-- header row -->
      <div class="lib-head">
        <div>
          <div class="eyebrow">Your shelf</div>
          <h1>Library <span class="count">· {{ store.books().length }}</span></h1>
        </div>
        <div class="filters">
          <a [class.on]="activeFilter() === 'All'"        (click)="activeFilter.set('All')">All</a>
          <a [class.on]="activeFilter() === 'Reading'"    (click)="activeFilter.set('Reading')">Reading</a>
          <a [class.on]="activeFilter() === 'Finished'"   (click)="activeFilter.set('Finished')">Finished</a>
          <a [class.on]="activeFilter() === 'Processing'" (click)="activeFilter.set('Processing')">Processing</a>
          <a routerLink="/upload" class="btn-accent">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
                 stroke="currentColor" stroke-width="1.5"
                 stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 5v14M5 12h14"/>
            </svg>
            New book
          </a>
        </div>
      </div>

      <!-- loading -->
      <p class="state-msg" *ngIf="store.loading()">Loading library…</p>

      <!-- book grid -->
      <div class="grid" *ngIf="!store.loading() && filteredBooks().length > 0">
        <div class="card"
             *ngFor="let book of filteredBooks(); index as i"
             [class.card-deleting]="deletingId() === book.id">

          <!-- spine -->
          <div class="spine" [ngClass]="spineClass(i)">
            <div class="spine-title">{{ book.title }}</div>
          </div>

          <!-- body -->
          <div class="book-body">
            <div class="meta-top">
              <span class="pill"
                    [class.ready]="book.status === 'Ready'"
                    [class.dim-pill]="book.status !== 'Ready'">
                {{ book.status }}
              </span>
              <span class="meta-spacer"></span>

              <!-- delete trigger button -->
              <button class="btn-delete-trigger"
                      *ngIf="deletingId() !== book.id && deleteConfirmId() !== book.id"
                      (click)="requestDelete(book.id, $event)"
                      title="Remove book"
                      aria-label="Remove book">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
                     stroke="currentColor" stroke-width="1.6"
                     stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                  <path d="M10 11v6M14 11v6"/>
                  <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                </svg>
              </button>

              <!-- deleting spinner -->
              <span class="delete-spinner" *ngIf="deletingId() === book.id">
                <svg class="spin" width="13" height="13" viewBox="0 0 24 24" fill="none"
                     stroke="currentColor" stroke-width="1.6"
                     stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                </svg>
              </span>
            </div>

            <!-- inline delete confirmation -->
            <div class="delete-confirm" *ngIf="deleteConfirmId() === book.id"
                 (click)="$event.stopPropagation()">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="1.5"
                   stroke-linecap="round" stroke-linejoin="round"
                   class="delete-confirm-icon">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                <line x1="12" y1="9" x2="12" y2="13"/>
                <line x1="12" y1="17" x2="12.01" y2="17"/>
              </svg>
              <span class="delete-confirm-text">Remove <strong>{{ book.title }}</strong>?</span>
              <div class="delete-confirm-actions">
                <button class="btn-cancel-delete" (click)="cancelDelete($event)">Cancel</button>
                <button class="btn-confirm-delete" (click)="confirmDelete(book.id, $event)">Remove</button>
              </div>
            </div>

            <div class="book-title">{{ book.title }}</div>
            <div class="book-author" *ngIf="book.createdAtUtc">
              Added {{ formatYear(book.createdAtUtc) }}
            </div>

            <div class="spacer"></div>

            <div class="progress-row">
              <span>{{ book.percentComplete }}% read</span>
              <span>{{ timeAgo(book.updatedAtUtc) }}</span>
            </div>
            <div class="progress-bar">
              <span [style.width.%]="book.percentComplete"></span>
            </div>

            <div class="book-actions" *ngIf="book.status === 'Ready'">
              <a class="action-primary" [routerLink]="['/reader', book.id]">
                Continue reading
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
                     stroke="currentColor" stroke-width="1.5"
                     stroke-linecap="round" stroke-linejoin="round">
                  <path d="M5 12h14"/><path d="m13 5 7 7-7 7"/>
                </svg>
              </a>
              <a class="action-secondary" [routerLink]="['/books', book.id]">Details</a>

              <!-- Export PDF trigger + popover -->
              <div class="export-wrap" [class.open]="exportPopoverId() === book.id">

                <button class="action-export"
                        [class.exporting]="exportingId() === book.id"
                        [disabled]="exportingId() === book.id"
                        (click)="toggleExportPopover(book.id, $event)">
                  <svg *ngIf="exportingId() !== book.id" width="11" height="11" viewBox="0 0 24 24"
                       fill="none" stroke="currentColor" stroke-width="1.5"
                       stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 15V3"/><path d="m8 11 4 4 4-4"/>
                    <path d="M2 17v1a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-1"/>
                  </svg>
                  <svg *ngIf="exportingId() === book.id" class="spin" width="11" height="11"
                       viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                  </svg>
                  {{ exportingId() === book.id ? 'Generating…' : 'Export PDF' }}
                  <svg *ngIf="exportingId() !== book.id" width="9" height="9" viewBox="0 0 24 24"
                       fill="none" stroke="currentColor" stroke-width="2"
                       stroke-linecap="round" stroke-linejoin="round"
                       style="margin-left:1px; opacity:0.5;">
                    <path d="m6 9 6 6 6-6"/>
                  </svg>
                </button>

                <!-- popover panel -->
                <div class="export-popover" *ngIf="exportPopoverId() === book.id"
                     (click)="$event.stopPropagation()">
                  <div class="popover-title">Export options</div>

                  <label class="toggle-row">
                    <span class="toggle-track" [class.checked]="exportOpts().translation"
                          (click)="toggleOpt('translation')">
                      <span class="toggle-thumb"></span>
                    </span>
                    <span class="toggle-label">Spanish translation</span>
                  </label>

                  <label class="toggle-row">
                    <span class="toggle-track" [class.checked]="exportOpts().pronunciation"
                          (click)="toggleOpt('pronunciation')">
                      <span class="toggle-thumb"></span>
                    </span>
                    <span class="toggle-label">Pronunciation (IPA)</span>
                  </label>

                  <button class="popover-download"
                          [disabled]="exportingId() === book.id"
                          (click)="exportPdf(book.id, book.title, exportOpts().translation, exportOpts().pronunciation)">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none"
                         stroke="currentColor" stroke-width="1.5"
                         stroke-linecap="round" stroke-linejoin="round">
                      <path d="M12 15V3"/><path d="m8 11 4 4 4-4"/>
                      <path d="M2 17v1a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-1"/>
                    </svg>
                    Download PDF
                  </button>
                </div>

              </div>
            </div>

            <div class="book-actions" *ngIf="book.status !== 'Ready'">
              <a class="action-secondary" [routerLink]="['/processing', book.id]">
                Processing · {{ book.percentComplete }}%
              </a>
            </div>
          </div>

        </div>
      </div>

      <!-- empty states -->
      <p class="state-msg" *ngIf="!store.loading() && store.books().length === 0">
        No books uploaded yet.
        <a routerLink="/upload" class="accent-link">Upload your first book →</a>
      </p>
      <p class="state-msg" *ngIf="!store.loading() && store.books().length > 0 && filteredBooks().length === 0">
        No books in this category.
      </p>

    </div>
  `,
  styles: [`
    .lib-body {
      padding: 32px 36px;
      flex: 1;
    }

    /* header row */
    .lib-head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      margin-bottom: 28px;
    }

    .eyebrow {
      font-size: 11px;
      letter-spacing: 2px;
      text-transform: uppercase;
      color: var(--dim);
      margin-bottom: 8px;
    }

    h1 {
      font-family: var(--serif);
      font-size: 36px;
      font-weight: 600;
      margin: 0;
      letter-spacing: -0.6px;
      color: var(--text);
    }

    .count {
      color: var(--dim);
      font-weight: 400;
      font-style: italic;
    }

    /* filter tabs */
    .filters {
      display: flex;
      gap: 20px;
      font-size: 12px;
      color: var(--mute);
      align-items: center;
    }

    .filters a {
      color: var(--mute);
      text-decoration: none;
      padding-bottom: 3px;
      border-bottom: 1px solid transparent;
      cursor: pointer;
      transition: color 0.15s;
    }

    .filters a.on {
      color: var(--accent);
      border-bottom-color: var(--accent);
    }

    .btn-accent {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 14px;
      background: var(--accent);
      color: var(--bg);
      border-radius: var(--r-md);
      font-weight: 500;
      font-size: 12px;
      text-decoration: none;
      border-bottom: none !important;
    }

    .btn-accent svg { flex-shrink: 0; }

    /* grid */
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 18px;
    }

    /* card */
    .card {
      background: var(--panel);
      border: 1px solid var(--line-soft);
      border-radius: var(--r-lg);
      padding: 20px;
      display: flex;
      gap: 18px;
      min-height: 180px;
      transition: opacity 0.3s ease, transform 0.3s ease;
    }

    .card-deleting {
      opacity: 0.4;
      pointer-events: none;
    }

    /* spine */
    .spine {
      width: 52px;
      flex-shrink: 0;
      height: 136px;
      border-radius: 2px;
      position: relative;
      box-shadow: inset -1px 0 0 var(--bg), 0 1px 0 var(--line);
    }

    .s1 { background: linear-gradient(110deg, oklch(0.32 0.06 40) 0%, oklch(0.32 0.06 40) 92%, oklch(0.2 0.01 70) 100%); }
    .s2 { background: linear-gradient(110deg, oklch(0.32 0.05 120) 0%, oklch(0.32 0.05 120) 92%, oklch(0.2 0.01 70) 100%); }
    .s3 { background: linear-gradient(110deg, oklch(0.32 0.05 200) 0%, oklch(0.32 0.05 200) 92%, oklch(0.2 0.01 70) 100%); }
    .s4 { background: linear-gradient(110deg, oklch(0.32 0.05 350) 0%, oklch(0.32 0.05 350) 92%, oklch(0.2 0.01 70) 100%); }

    .spine-title {
      position: absolute;
      bottom: 14px;
      left: 14px;
      white-space: nowrap;
      transform: rotate(-90deg);
      transform-origin: left bottom;
      font-family: var(--serif);
      font-size: 9px;
      color: var(--text);
      font-weight: 600;
      letter-spacing: 0.3px;
    }

    /* book body */
    .book-body {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0;
      min-width: 0;
    }

    .meta-top {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .meta-spacer { flex: 1; }

    /* delete trigger button */
    .btn-delete-trigger {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      padding: 0;
      background: transparent;
      border: none;
      border-radius: var(--r-sm);
      color: transparent;
      cursor: pointer;
      transition: color 0.15s, background 0.15s;
      flex-shrink: 0;
    }

    .card:hover .btn-delete-trigger {
      color: var(--dim);
    }

    .btn-delete-trigger:hover {
      color: #e05252 !important;
      background: rgba(224, 82, 82, 0.1);
    }

    .delete-spinner {
      display: flex;
      align-items: center;
      color: var(--dim);
    }

    /* inline delete confirmation */
    .delete-confirm {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 12px;
      margin: 6px 0 4px;
      background: rgba(224, 82, 82, 0.07);
      border: 1px solid rgba(224, 82, 82, 0.25);
      border-radius: var(--r-md);
      animation: confirm-in 0.15s ease;
    }

    @keyframes confirm-in {
      from { opacity: 0; transform: translateY(-4px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    .delete-confirm-icon {
      color: #e05252;
      flex-shrink: 0;
    }

    .delete-confirm-text {
      font-size: 12px;
      color: var(--text);
      line-height: 1.4;
    }

    .delete-confirm-text strong {
      font-weight: 600;
    }

    .delete-confirm-actions {
      display: flex;
      gap: 8px;
    }

    .btn-cancel-delete {
      flex: 1;
      padding: 6px 0;
      background: transparent;
      border: 1px solid var(--line);
      border-radius: var(--r-sm);
      font-size: 12px;
      font-family: var(--sans);
      color: var(--mute);
      cursor: pointer;
      transition: border-color 0.15s, color 0.15s;
    }

    .btn-cancel-delete:hover {
      border-color: var(--dim);
      color: var(--text);
    }

    .btn-confirm-delete {
      flex: 1;
      padding: 6px 0;
      background: #e05252;
      border: none;
      border-radius: var(--r-sm);
      font-size: 12px;
      font-weight: 600;
      font-family: var(--sans);
      color: #fff;
      cursor: pointer;
      transition: opacity 0.15s;
    }

    .btn-confirm-delete:hover { opacity: 0.88; }

    .pill {
      font-size: 10px;
      letter-spacing: 1px;
      text-transform: uppercase;
      font-weight: 600;
    }

    .pill.ready    { color: var(--accent); }
    .pill.dim-pill { color: var(--dim); }

    .book-title {
      font-family: var(--serif);
      font-size: 18px;
      font-weight: 600;
      letter-spacing: -0.3px;
      line-height: 1.2;
      text-wrap: pretty;
      margin: 8px 0 2px;
      color: var(--text);
    }

    .book-author {
      font-family: var(--serif);
      font-style: italic;
      font-size: 13px;
      color: var(--mute);
    }

    .spacer { flex: 1; }

    .progress-row {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: var(--dim);
      margin-top: auto;
      margin-bottom: 4px;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.3px;
    }

    .progress-bar {
      height: 1px;
      background: var(--line-soft);
      position: relative;
    }

    .progress-bar > span {
      position: absolute;
      left: 0;
      top: -1px;
      height: 3px;
      background: var(--accent);
      display: block;
    }

    .book-actions {
      display: flex;
      gap: 14px;
      font-size: 12px;
      margin-top: 10px;
      align-items: center;
    }

    .action-primary {
      color: var(--accent);
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      text-decoration: none;
    }

    .action-secondary {
      color: var(--mute);
      text-decoration: none;
    }

    /* ── export wrap ── */
    .export-wrap {
      position: relative;
      margin-left: auto;
    }

    .action-export {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      color: var(--mute);
      background: transparent;
      border: 1px solid var(--line);
      border-radius: var(--r-sm);
      padding: 3px 9px;
      font-size: 11px;
      font-family: var(--sans);
      cursor: pointer;
      transition: color 0.15s, border-color 0.15s;
    }

    .export-wrap.open .action-export,
    .action-export:hover:not(:disabled) {
      color: var(--accent);
      border-color: var(--accent);
    }

    .action-export:disabled {
      opacity: 0.6;
      cursor: default;
    }

    .action-export.exporting {
      color: var(--dim);
      border-color: var(--line-soft);
    }

    /* ── popover ── */
    .export-popover {
      position: absolute;
      bottom: calc(100% + 8px);
      right: 0;
      width: 210px;
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: var(--r-md);
      padding: 14px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.5);
      z-index: 100;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .popover-title {
      font-size: 10px;
      letter-spacing: 1.2px;
      text-transform: uppercase;
      color: var(--dim);
      margin-bottom: 2px;
    }

    /* toggle row */
    .toggle-row {
      display: flex;
      align-items: center;
      gap: 10px;
      cursor: pointer;
    }

    .toggle-track {
      width: 30px;
      height: 16px;
      border-radius: 999px;
      background: var(--line);
      position: relative;
      flex-shrink: 0;
      cursor: pointer;
      transition: background 0.2s;
    }

    .toggle-track.checked {
      background: var(--accent);
    }

    .toggle-thumb {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #fff;
      transition: transform 0.2s;
    }

    .toggle-track.checked .toggle-thumb {
      transform: translateX(14px);
    }

    .toggle-label {
      font-size: 12px;
      color: var(--text);
    }

    /* download button inside popover */
    .popover-download {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      width: 100%;
      padding: 7px 0;
      background: var(--accent);
      color: var(--bg);
      border: none;
      border-radius: var(--r-sm);
      font-size: 12px;
      font-weight: 600;
      font-family: var(--sans);
      cursor: pointer;
      margin-top: 2px;
      transition: opacity 0.15s;
    }

    .popover-download:hover:not(:disabled) { opacity: 0.88; }
    .popover-download:disabled { opacity: 0.5; cursor: default; }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    .spin {
      animation: spin 0.9s linear infinite;
    }

    /* state messages */
    .state-msg {
      color: var(--dim);
      font-size: 14px;
      display: flex;
      gap: 8px;
      align-items: center;
    }

    .accent-link {
      color: var(--accent);
      text-decoration: none;
      font-weight: 500;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LibraryPageComponent {
  readonly store = inject(LibraryStore);
  private readonly api = inject(ApiService);
  readonly activeFilter = signal<FilterTab>('All');
  readonly exportingId = signal<string | null>(null);
  readonly exportPopoverId = signal<string | null>(null);
  readonly exportOpts = signal({ translation: true, pronunciation: false });
  readonly deleteConfirmId = signal<string | null>(null);
  readonly deletingId = signal<string | null>(null);

  readonly filteredBooks = computed(() => {
    const books = this.store.books();
    switch (this.activeFilter()) {
      case 'Reading':    return books.filter(b => b.status === 'Ready' && b.percentComplete > 0 && b.percentComplete < 100);
      case 'Finished':   return books.filter(b => b.percentComplete >= 100);
      case 'Processing': return books.filter(b => b.status === 'Uploaded' || b.status === 'Processing');
      default:           return books;
    }
  });

  constructor() {
    effect(() => { void this.store.load(); });
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    this.exportPopoverId.set(null);
    this.deleteConfirmId.set(null);
  }

  requestDelete(bookId: string, event: Event): void {
    event.stopPropagation();
    this.exportPopoverId.set(null);
    this.deleteConfirmId.set(bookId);
  }

  cancelDelete(event: Event): void {
    event.stopPropagation();
    this.deleteConfirmId.set(null);
  }

  async confirmDelete(bookId: string, event: Event): Promise<void> {
    event.stopPropagation();
    this.deleteConfirmId.set(null);
    this.deletingId.set(bookId);
    try {
      await this.store.deleteBook(bookId);
    } catch {
      await this.store.load();
    } finally {
      this.deletingId.set(null);
    }
  }

  toggleExportPopover(bookId: string, event: Event): void {
    event.stopPropagation();
    if (this.exportPopoverId() === bookId) {
      this.exportPopoverId.set(null);
    } else {
      // seed toggles from this book's defaults
      const book = this.store.books().find(b => b.id === bookId);
      this.exportOpts.set({
        translation: book?.defaultShowTranslation ?? true,
        pronunciation: book?.defaultShowPronunciation ?? false,
      });
      this.exportPopoverId.set(bookId);
    }
  }

  toggleOpt(key: 'translation' | 'pronunciation'): void {
    this.exportOpts.update(o => ({ ...o, [key]: !o[key] }));
  }

  closeExportPopover(): void {
    this.exportPopoverId.set(null);
  }

  spineClass(index: number): string {
    return SPINE_CLASSES[index % SPINE_CLASSES.length];
  }

  timeAgo(dateStr: string): string {
    if (!dateStr) return '—';
    const diffH = Math.floor((Date.now() - new Date(dateStr).getTime()) / 3_600_000);
    if (diffH < 1)  return 'just now';
    if (diffH < 24) return `${diffH}h ago`;
    const diffD = Math.floor(diffH / 24);
    if (diffD === 1) return 'Yesterday';
    return `${diffD} days ago`;
  }

  formatYear(dateStr: string): string {
    if (!dateStr) return '';
    return new Date(dateStr).getFullYear().toString();
  }

  async exportPdf(bookId: string, title: string, includeTranslation: boolean, includePronunciation: boolean): Promise<void> {
    if (this.exportingId()) return;
    this.exportPopoverId.set(null);
    this.exportingId.set(bookId);
    try {
      const url = this.api.getExportUrl(bookId, includeTranslation, includePronunciation);
      const response = await fetch(url);
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${title.replace(/[^\w\-]/g, '_')}_bilingual.pdf`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      // silently ignore — user sees button return to normal state
    } finally {
      this.exportingId.set(null);
    }
  }
}
