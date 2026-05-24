import { Injectable, computed, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../services/api.service';
import { BookSummary } from '../services/models';

@Injectable({ providedIn: 'root' })
export class LibraryStore {
  readonly books = signal<BookSummary[]>([]);
  readonly loading = signal(false);
  readonly readyCount = computed(() => this.books().filter((x) => x.status === 'Ready').length);

  constructor(private readonly api: ApiService) {}

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const books = await firstValueFrom(this.api.getBooks());
      this.books.set(books);
    } finally {
      this.loading.set(false);
    }
  }

  async deleteBook(bookId: string): Promise<void> {
    this.books.update(list => list.filter(b => b.id !== bookId));
    await firstValueFrom(this.api.deleteBook(bookId));
  }
}
