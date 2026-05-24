import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ProcessingStore } from '../stores/processing.store';

@Component({
  standalone: true,
  selector: 'app-processing-page',
  imports: [CommonModule, RouterLink],
  template: `
    <section class="card">
      <h2>Processing Status</h2>
      <p *ngIf="store.loading()">Checking job status...</p>

      <ng-container *ngIf="store.job() as job">
        <p><strong>Status:</strong> {{ job.status }}</p>
        <p><strong>Stage:</strong> {{ job.stage }}</p>
        <p><strong>Progress:</strong> {{ job.percent }}%</p>
        <p *ngIf="job.error" class="error">{{ job.error }}</p>

        <div class="actions">
          <button (click)="reload()">Refresh</button>
          <a [routerLink]="['/books', job.bookId]">Book detail</a>
          <a [routerLink]="['/reader', job.bookId]" *ngIf="job.status === 'Succeeded'">Open reader</a>
        </div>
      </ng-container>
    </section>
  `,
  styles: [`.actions { display: flex; gap: 0.6rem; align-items: center; } .error { color: var(--danger); }`],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProcessingPageComponent {
  readonly store = inject(ProcessingStore);
  private readonly route = inject(ActivatedRoute);

  constructor() {
    void this.reload();
  }

  async reload(): Promise<void> {
    const bookId = this.route.snapshot.paramMap.get('bookId');
    if (!bookId) return;
    await this.store.load(bookId);
  }
}
