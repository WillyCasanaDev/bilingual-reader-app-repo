import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../services/api.service';
import { BookChapter } from '../services/models';
import { ReaderStore } from '../stores/reader.store';
import { LibraryStore } from '../stores/library.store';

@Component({
  standalone: true,
  selector: 'app-reader-page',
  imports: [CommonModule, RouterLink],
  template: `
    <div class="reader-page">

      <!-- ── sub-header ── -->
      <div class="reader-head">
        <div class="head-left">

          <!-- breadcrumb row: page · chapter (clickable for TOC) -->
          <div class="breadcrumb">
            <span class="bc-page">Page {{ store.page() }}{{ totalPages() ? ' of ' + totalPages() : '' }}</span>
            <ng-container *ngIf="currentChapter()">
              <span class="bc-sep">·</span>
              <button class="bc-chapter" (click)="toggleToc($event)"
                      [class.toc-open]="showToc()">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none"
                     stroke="currentColor" stroke-width="2"
                     stroke-linecap="round" stroke-linejoin="round">
                  <line x1="3" y1="6" x2="21" y2="6"/>
                  <line x1="3" y1="12" x2="21" y2="12"/>
                  <line x1="3" y1="18" x2="21" y2="18"/>
                </svg>
                {{ currentChapter()!.label }}
                <span class="bc-title">· {{ currentChapter()!.title }}</span>
              </button>
            </ng-container>
          </div>

          <div class="title">
            {{ currentBook()?.title ?? 'Loading…' }}
            <span class="by" *ngIf="!store.loading()">· Bilingual edition</span>
          </div>
        </div>
        <div class="head-right">
          <div class="layer-group">
            <span class="layer-label">Layers:</span>
            <button class="layer" [class.on]="store.showTranslation()" (click)="toggleTranslation()">
              <svg *ngIf="store.showTranslation()" width="10" height="10" viewBox="0 0 24 24"
                   fill="none" stroke="currentColor" stroke-width="1.5"
                   stroke-linecap="round" stroke-linejoin="round">
                <path d="m5 12 5 5L20 7"/>
              </svg>
              Spanish
            </button>
            <button class="layer" [class.on]="store.showPronunciation()" (click)="togglePronunciation()">
              <svg *ngIf="store.showPronunciation()" width="10" height="10" viewBox="0 0 24 24"
                   fill="none" stroke="currentColor" stroke-width="1.5"
                   stroke-linecap="round" stroke-linejoin="round">
                <path d="m5 12 5 5L20 7"/>
              </svg>
              Pronunciation
            </button>
          </div>
          <button class="tool">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
                 stroke="currentColor" stroke-width="1.5"
                 stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="3"/>
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>
            </svg>
            Aa
          </button>
        </div>
      </div>

      <!-- ── scrollable body ── -->
      <div class="reader-body">

        <!-- progress rail -->
        <div class="progress-rail">
          <span [style.width.%]="currentBook()?.percentComplete ?? 0"></span>
        </div>

        <!-- TOC panel (slides in from left) -->
        <div class="toc-backdrop" *ngIf="showToc()" (click)="showToc.set(false)"></div>
        <div class="toc-panel" [class.open]="showToc()" (click)="$event.stopPropagation()">
          <div class="toc-header">
            <span>Table of Contents</span>
            <button class="toc-close" (click)="showToc.set(false)">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="2"
                   stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 6 6 18M6 6l12 12"/>
              </svg>
            </button>
          </div>
          <div class="toc-list">
            <button *ngFor="let ch of chapters()"
                    class="toc-item"
                    [class.toc-current]="currentChapter()?.sentenceOrder === ch.sentenceOrder"
                    (click)="jumpToChapter(ch)">
              <span class="toc-label">{{ ch.label }}</span>
              <span class="toc-title">{{ ch.title }}</span>
            </button>
          </div>
        </div>

        <!-- loading / empty states -->
        <p class="state-msg" *ngIf="store.loading()">Loading sentences…</p>
        <p class="state-msg" *ngIf="!store.loading() && !store.hasSentences()">
          No reader content found for this book yet.
          <a routerLink="/library" class="accent-link">← Back to library</a>
        </p>

        <!-- paragraphs -->
        <div class="para"
             *ngFor="let row of store.sentences(); index as i"
             [class.restored]="restoredSentenceOrder() === row.order"
             [id]="'sentence-' + row.order">

          <!-- left gutter -->
          <div class="num">
            <span>§ {{ row.order + 1 }}</span>
            <!-- save bookmark -->
            <button class="save-icon"
                    [class.saved]="savedIndex() === i"
                    (click)="saveProgress(i, row.order)"
                    [title]="savedIndex() === i ? 'Progress saved' : 'Save position here'">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="1.5"
                   stroke-linecap="round" stroke-linejoin="round">
                <path d="M6 3h12v18l-6-4-6 4V3Z"/>
              </svg>
            </button>
          </div>

          <!-- right body -->
          <div class="body">
            <div class="en">{{ row.englishText }}</div>
            <div class="ipa" *ngIf="store.showPronunciation() && row.pronunciation">
              {{ row.pronunciation }}
            </div>
            <div class="es" *ngIf="store.showTranslation() && row.translation">
              {{ row.translation }}
            </div>
            <div class="resumed-badge" *ngIf="restoredSentenceOrder() === row.order">
              📍 Resumed here
            </div>
          </div>

        </div>

      </div>

      <!-- ── footer ── -->
      <div class="reader-foot">
        <div class="foot-range">{{ footerRange() }}</div>
        <div class="foot-right">
          <div class="foot-pager">
            <button (click)="prevPage()" [disabled]="store.page() <= 1">‹ Prev</button>
            <span>page {{ store.page() }}</span>
            <button (click)="nextPage()" [disabled]="store.loading()">Next ›</button>
          </div>
          <div class="saved-badge" *ngIf="savedIndex() !== null">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none"
                 stroke="currentColor" stroke-width="1.5"
                 stroke-linecap="round" stroke-linejoin="round">
              <path d="M6 3h12v18l-6-4-6 4V3Z"/>
            </svg>
            Progress saved
          </div>
          <div class="foot-pct" *ngIf="(currentBook()?.percentComplete ?? 0) > 0">
            {{ currentBook()?.percentComplete }}% read
          </div>
        </div>
      </div>

    </div>
  `,
  styles: [`
    /* ── page layout ── */
    .reader-page {
      display: flex;
      flex-direction: column;
      height: calc(100vh - 62px); /* subtract chrome header */
      background: var(--bg);
    }

    /* ── sub-header ── */
    .reader-head {
      padding: 18px 36px;
      border-bottom: 1px solid var(--line-soft);
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
    }

    /* ── breadcrumb ── */
    .breadcrumb {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 11px;
      color: var(--dim);
      letter-spacing: 0.6px;
      text-transform: uppercase;
      margin-bottom: 3px;
      flex-wrap: wrap;
    }

    .bc-page { color: var(--dim); }

    .bc-sep { color: var(--line); }

    .bc-chapter {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: transparent;
      border: none;
      padding: 0;
      font-size: 11px;
      font-family: var(--sans);
      letter-spacing: 0.6px;
      text-transform: uppercase;
      color: var(--accent);
      cursor: pointer;
      transition: opacity 0.15s;
    }

    .bc-chapter:hover { opacity: 0.75; }

    .bc-title {
      color: var(--mute);
      font-weight: 400;
      text-transform: none;
      letter-spacing: 0.2px;
    }

    .title {
      font-family: var(--serif);
      font-size: 17px;
      font-weight: 600;
      letter-spacing: -0.2px;
      color: var(--text);
    }

    .by {
      color: var(--dim);
      font-style: italic;
      font-weight: 400;
    }

    .head-right {
      display: flex;
      align-items: center;
      gap: 20px;
    }

    .layer-group {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 12px;
      color: var(--mute);
    }

    .layer-label {
      color: var(--mute);
      font-size: 12px;
    }

    .layer {
      padding: 5px 10px;
      border-radius: var(--r-sm);
      border: 1px solid var(--line);
      color: var(--mute);
      background: transparent;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 12px;
      cursor: pointer;
      transition: all 0.15s;
      font-family: var(--sans);
    }

    .layer.on {
      background: var(--accent-soft);
      color: var(--accent);
      border-color: var(--accent);
      font-weight: 500;
    }

    .tool {
      padding: 6px 10px;
      border: 1px solid var(--line);
      border-radius: var(--r-sm);
      color: var(--mute);
      background: transparent;
      font-size: 12px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      font-family: var(--sans);
    }

    /* ── body ── */
    .reader-body {
      flex: 1;
      overflow-y: auto;
      position: relative;
      padding: 0 36px;
    }

    /* progress rail — sits at very top of body */
    .progress-rail {
      position: sticky;
      top: 0;
      height: 1px;
      background: var(--line-soft);
      z-index: 2;
      margin: 0 -36px;
    }

    .progress-rail > span {
      display: block;
      height: 100%;
      background: var(--accent);
    }

    /* paragraph */
    .para {
      padding: 24px 0;
      border-bottom: 1px solid var(--line-soft);
      display: flex;
      gap: 32px;
    }

    .para.restored {
      /* subtle left highlight */
      border-left: 2px solid var(--accent);
      padding-left: 14px;
      margin-left: -16px;
    }

    /* gutter */
    .num {
      font-family: var(--sans);
      font-size: 10px;
      letter-spacing: 2px;
      color: var(--dim);
      min-width: 50px;
      padding-top: 6px;
      font-variant-numeric: tabular-nums;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }

    /* save bookmark button */
    .save-icon {
      background: transparent;
      border: none;
      padding: 0;
      color: var(--dim);
      cursor: pointer;
      opacity: 0.4;
      transition: opacity 0.15s, color 0.15s;
      display: flex;
    }

    .para:hover .save-icon { opacity: 1; }

    .save-icon.saved {
      color: var(--accent);
      opacity: 1;
    }

    /* text body */
    .body {
      flex: 1;
      max-width: 720px;
    }

    .en {
      font-family: var(--serif);
      font-size: 17px;
      line-height: 1.75;
      color: var(--text);
      text-wrap: pretty;
    }

    .ipa {
      font-family: var(--mono);
      font-size: 11px;
      color: var(--dim);
      margin-top: 8px;
      letter-spacing: 0.2px;
    }

    .es {
      font-family: var(--serif);
      font-style: italic;
      font-size: 15px;
      line-height: 1.7;
      color: var(--accent);
      margin-top: 12px;
      padding-left: 14px;
      border-left: 1px solid var(--accent-soft);
      text-wrap: pretty;
    }

    .resumed-badge {
      font-size: 11px;
      color: var(--accent);
      font-weight: 600;
      margin-top: 8px;
      letter-spacing: 0.2px;
    }

    /* state messages */
    .state-msg {
      color: var(--dim);
      font-size: 14px;
      padding: 32px 0;
      display: flex;
      gap: 10px;
      align-items: center;
    }

    .accent-link {
      color: var(--accent);
      text-decoration: none;
    }

    /* ── footer ── */
    .reader-foot {
      padding: 10px 36px;
      border-top: 1px solid var(--line);
      background: var(--panel);
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11px;
      color: var(--mute);
      letter-spacing: 0.3px;
      flex-shrink: 0;
    }

    .foot-range { color: var(--mute); }

    .foot-right {
      display: flex;
      align-items: center;
      gap: 18px;
    }

    .foot-pager {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .foot-pager button {
      background: transparent;
      border: 1px solid var(--line);
      color: var(--mute);
      padding: 3px 10px;
      border-radius: var(--r-sm);
      font-size: 11px;
      cursor: pointer;
      font-family: var(--sans);
      transition: color 0.15s, border-color 0.15s;
    }

    .foot-pager button:hover:not(:disabled) {
      color: var(--accent);
      border-color: var(--accent);
    }

    .foot-pager button:disabled {
      opacity: 0.35;
      cursor: default;
    }

    .foot-pager span {
      color: var(--dim);
      font-variant-numeric: tabular-nums;
    }

    .saved-badge {
      display: flex;
      align-items: center;
      gap: 5px;
      color: var(--mute);
    }

    .foot-pct { color: var(--accent); }

    /* ── TOC panel ── */
    .toc-backdrop {
      position: fixed;
      inset: 0;
      z-index: 40;
      background: transparent;
    }

    .toc-panel {
      position: fixed;
      top: 0;
      left: 0;
      bottom: 0;
      width: 300px;
      background: var(--panel);
      border-right: 1px solid var(--line);
      z-index: 50;
      display: flex;
      flex-direction: column;
      transform: translateX(-100%);
      transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      box-shadow: 4px 0 24px rgba(0,0,0,0.4);
    }

    .toc-panel.open { transform: translateX(0); }

    .toc-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 20px 20px 16px;
      border-bottom: 1px solid var(--line-soft);
      font-size: 11px;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      color: var(--dim);
      flex-shrink: 0;
    }

    .toc-close {
      background: transparent;
      border: none;
      color: var(--dim);
      cursor: pointer;
      padding: 2px;
      display: flex;
      transition: color 0.15s;
    }

    .toc-close:hover { color: var(--text); }

    .toc-list {
      flex: 1;
      overflow-y: auto;
      padding: 8px 0;
    }

    .toc-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: 100%;
      text-align: left;
      background: transparent;
      border: none;
      padding: 12px 20px;
      cursor: pointer;
      transition: background 0.12s;
      border-left: 2px solid transparent;
    }

    .toc-item:hover {
      background: rgba(255,255,255,0.04);
    }

    .toc-item.toc-current {
      border-left-color: var(--accent);
      background: rgba(200, 168, 130, 0.07);
    }

    .toc-label {
      font-size: 10px;
      letter-spacing: 1px;
      text-transform: uppercase;
      color: var(--accent);
      font-family: var(--sans);
    }

    .toc-item.toc-current .toc-label { font-weight: 700; }

    .toc-title {
      font-family: var(--serif);
      font-size: 13px;
      color: var(--text);
      line-height: 1.3;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ReaderPageComponent {
  readonly store = inject(ReaderStore);
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly libraryStore = inject(LibraryStore);

  readonly bookId = signal('');
  readonly savedIndex = signal<number | null>(null);
  readonly restoredSentenceOrder = signal<number | null>(null);
  readonly chapters = signal<BookChapter[]>([]);
  readonly showToc = signal(false);

  readonly currentBook = computed(() =>
    this.libraryStore.books().find(b => b.id === this.bookId()) ?? null
  );

  /** Exact total pages derived from the backend sentence count. */
  readonly totalPages = computed(() => {
    const book = this.currentBook();
    if (!book?.totalSentences) return null;
    return Math.ceil(book.totalSentences / this.store.pageSize());
  });

  readonly footerRange = computed(() => {
    const rows = this.store.sentences();
    if (!rows.length) return '';
    const first = rows[0].order + 1;
    const last  = rows[rows.length - 1].order + 1;
    return first === last ? `§ ${first}` : `§ ${first} — ${last}`;
  });

  /** The chapter that contains the last visible sentence on the current page.
   *  Using the last sentence (rather than the first) ensures that even when the
   *  page opens before a chapter heading, the chapter is shown as soon as any
   *  sentence on the page has entered that chapter. */
  readonly currentChapter = computed<BookChapter | null>(() => {
    const chs = this.chapters();
    const rows = this.store.sentences();
    if (!chs.length || !rows.length) return null;
    const lastOrder = rows[rows.length - 1].order;
    let current: BookChapter | null = null;
    for (const ch of chs) {
      if (ch.sentenceOrder <= lastOrder) current = ch;
      else break;
    }
    return current;
  });

  constructor() {
    const id = this.route.snapshot.paramMap.get('bookId') ?? '';
    this.bookId.set(id);
    void this.libraryStore.load();
    void this.loadWithProgress();
    void this.loadChapters(id);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.showToc.set(false); }

  toggleToc(event: Event): void {
    event.stopPropagation();
    this.showToc.update(v => !v);
  }

  async jumpToChapter(chapter: BookChapter): Promise<void> {
    this.showToc.set(false);
    const pageSize = this.store.pageSize();
    const targetPage = Math.floor(chapter.sentenceOrder / pageSize) + 1;
    this.store.page.set(targetPage);
    await this.store.load(this.bookId());
    setTimeout(() => {
      document.getElementById(`sentence-${chapter.sentenceOrder}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  }

  private async loadChapters(bookId: string): Promise<void> {
    if (!bookId) return;
    try {
      const chs = await firstValueFrom(this.api.getChapters(bookId));
      this.chapters.set(chs);
    } catch {
      // chapters are enhancement only — silently ignore
    }
  }

  toggleTranslation(): void {
    this.store.showTranslation.update(v => !v);
    void this.load();
  }

  togglePronunciation(): void {
    this.store.showPronunciation.update(v => !v);
    void this.load();
  }

  async prevPage(): Promise<void> {
    this.store.page.update((p) => Math.max(1, p - 1));
    await this.load();
  }

  async nextPage(): Promise<void> {
    this.store.page.update((p) => p + 1);
    await this.load();
  }

  async saveProgress(localIndex: number, sentenceOrder: number): Promise<void> {
    const bookId = this.bookId();
    if (!bookId) return;

    const page = this.store.page();
    const pageSize = this.store.pageSize();
    const totalSentences = this.currentBook()?.totalSentences ?? 0;
    const absoluteIndex = (page - 1) * pageSize + localIndex + 1;
    const percent = totalSentences > 0
      ? Math.min(100, Math.round((absoluteIndex / totalSentences) * 100))
      : 0;

    try {
      await firstValueFrom(this.api.saveProgress(bookId, page, sentenceOrder, percent));
      this.savedIndex.set(localIndex);
      setTimeout(() => this.savedIndex.set(null), 2500);
    } catch {
      // silently ignore
    }
  }

  private async loadWithProgress(): Promise<void> {
    const id = this.bookId();
    if (!id) return;
    try {
      const progress = await firstValueFrom(this.api.getProgress(id));
      if (progress?.currentPage && progress.currentPage > 1) {
        this.store.page.set(progress.currentPage);
      }
      await this.store.load(id);
      if (progress?.sentenceIndex != null) {
        this.restoredSentenceOrder.set(progress.sentenceIndex);
        setTimeout(() => {
          document.getElementById(`sentence-${progress.sentenceIndex}`)
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 100);
      }
    } catch {
      await this.store.load(id);
    }
  }

  private async load(): Promise<void> {
    const id = this.bookId();
    if (!id) return;
    await this.store.load(id);
  }
}
