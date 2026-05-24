import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../services/api.service';
import { BookSummary } from '../services/models';

@Component({
  standalone: true,
  selector: 'app-book-detail-page',
  imports: [CommonModule, RouterLink],
  template: `
    <section class="card" *ngIf="book() as b; else loading">
      <h2>{{ b.title }}</h2>
      <p>Status: <strong>{{ b.status }}</strong></p>
      <p>Progress: {{ b.percentComplete }}%</p>
      <p>Defaults: translation={{ b.defaultShowTranslation }}, pronunciation={{ b.defaultShowPronunciation }}</p>

      <div class="actions">
        <a [routerLink]="['/reader', b.id]" *ngIf="b.status === 'Ready'">Start/Continue reading</a>
        <a [routerLink]="['/processing', b.id]" *ngIf="b.status !== 'Ready'">View processing</a>
      </div>
    </section>

    <ng-template #loading>
      <section class="card">Loading book detail...</section>
    </ng-template>
  `,
  styles: [`.actions { display: flex; gap: 0.6rem; }`],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BookDetailPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);

  readonly book = signal<BookSummary | null>(null);

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    const bookId = this.route.snapshot.paramMap.get('bookId');
    if (!bookId) return;
    const book = await firstValueFrom(this.api.getBook(bookId));
    this.book.set(book);
  }
}
