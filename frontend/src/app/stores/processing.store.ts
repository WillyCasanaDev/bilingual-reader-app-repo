import { Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../services/api.service';
import { ProcessingJob } from '../services/models';

@Injectable({ providedIn: 'root' })
export class ProcessingStore {
  readonly job = signal<ProcessingJob | null>(null);
  readonly loading = signal(false);

  constructor(private readonly api: ApiService) {}

  async load(bookId: string): Promise<void> {
    this.loading.set(true);
    try {
      const job = await firstValueFrom(this.api.getJob(bookId));
      this.job.set(job);
    } finally {
      this.loading.set(false);
    }
  }
}
