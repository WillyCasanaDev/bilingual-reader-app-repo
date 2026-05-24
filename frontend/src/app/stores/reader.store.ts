import { Injectable, computed, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../services/api.service';
import { ReaderSentence } from '../services/models';

@Injectable({ providedIn: 'root' })
export class ReaderStore {
  readonly sentences = signal<ReaderSentence[]>([]);
  readonly loading = signal(false);
  readonly page = signal(1);
  readonly pageSize = signal(20);
  readonly showTranslation = signal(true);
  readonly showPronunciation = signal(false);
  /** Maps sentence id → false when collapsed; undefined/true means expanded (default). */
  readonly expanded = signal<Record<string, boolean>>({});

  readonly hasSentences = computed(() => this.sentences().length > 0);

  constructor(private readonly api: ApiService) {}

  toggleExpanded(sentenceId: string): void {
    this.expanded.update((state) => {
      const currentlyExpanded = state[sentenceId] !== false;
      return { ...state, [sentenceId]: !currentlyExpanded };
    });
  }

  async load(bookId: string): Promise<void> {
    this.loading.set(true);
    try {
      const rows = await firstValueFrom(
        this.api.getSentences(
          bookId,
          this.page(),
          this.pageSize(),
          this.showTranslation(),
          this.showPronunciation()
        )
      );
      this.sentences.set(rows);
    } finally {
      this.loading.set(false);
    }
  }
}
