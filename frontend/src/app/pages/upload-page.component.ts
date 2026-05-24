import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../services/api.service';

@Component({
  standalone: true,
  selector: 'app-upload-page',
  imports: [CommonModule],
  template: `
    <div class="up-body">

      <!-- ── left rail ── -->
      <div class="up-left">
        <div class="eyebrow">Add to shelf</div>
        <h1>A new book,<br>in two tongues.</h1>
        <p class="lede">Drop a PDF below. We'll extract its text and quietly prepare the Spanish layer while you wait.</p>
        <div class="support">
          <strong>What we support</strong>
          PDF only · up to 50 MB<br/>
          English source text<br/>
          Scanned books supported (OCR)
        </div>
      </div>

      <!-- ── right column ── -->
      <div class="up-right">

        <!-- drop zone -->
        <div class="drop"
             [class.drag-over]="dragOver()"
             [class.has-file]="selectedFile() !== null"
             (click)="fileInput.click()"
             (dragover)="onDragOver($event)"
             (dragleave)="onDragLeave()"
             (drop)="onDrop($event)">
          <div class="dot">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
                 stroke="currentColor" stroke-width="1.5"
                 stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 15V4"/>
              <path d="m7 9 5-5 5 5"/>
              <path d="M4 17v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1"/>
            </svg>
          </div>
          <div class="drop-title">
            {{ selectedFile() ? selectedFile()!.name : 'Drop your PDF here' }}
          </div>
          <div class="drop-hint" *ngIf="!selectedFile()">
            or <span class="drop-link">choose from your computer</span>
          </div>
          <div class="drop-hint" *ngIf="selectedFile()">
            <span class="drop-link" (click)="clearFile($event)">Remove file</span>
          </div>
          <input #fileInput type="file" accept=".pdf,application/pdf"
                 style="display:none" (change)="onFileSelected($event)" />
        </div>

        <!-- defaults -->
        <div class="setting-head">Defaults for this book</div>

        <div class="setting">
          <div>
            <div class="setting-label">Spanish translation</div>
            <div class="setting-sub">Shown under each paragraph</div>
          </div>
          <button class="toggle" [class.on]="defaultTranslation()" (click)="defaultTranslation.update(v => !v)">
            <span class="toggle-dot"></span>
            {{ defaultTranslation() ? 'On' : 'Off' }}
          </button>
        </div>

        <div class="setting">
          <div>
            <div class="setting-label">Pronunciation (IPA)</div>
            <div class="setting-sub">Phonetic line below English</div>
          </div>
          <button class="toggle" [class.on]="defaultPronunciation()" (click)="defaultPronunciation.update(v => !v)">
            <span class="toggle-dot"></span>
            {{ defaultPronunciation() ? 'On' : 'Off' }}
          </button>
        </div>

        <div class="setting">
          <div>
            <div class="setting-label">Section index</div>
            <div class="setting-sub">Number paragraphs for bookmarking</div>
          </div>
          <button class="toggle on" disabled>
            <span class="toggle-dot"></span>
            On
          </button>
        </div>

        <!-- footer row -->
        <div class="up-foot">
          <div class="note">Processing takes ~2–4 min per 100 pages.</div>
          <button class="btn-begin"
                  [disabled]="!selectedFile() || submitting()"
                  (click)="upload()">
            <span *ngIf="!submitting()">
              Begin upload
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="1.5"
                   stroke-linecap="round" stroke-linejoin="round">
                <path d="M5 12h14"/><path d="m13 5 7 7-7 7"/>
              </svg>
            </span>
            <span *ngIf="submitting()">Uploading…</span>
          </button>
        </div>

        <p class="error-msg" *ngIf="error()">{{ error() }}</p>

      </div>
    </div>
  `,
  styles: [`
    /* ── two-column layout ── */
    .up-body {
      padding: 44px 36px;
      flex: 1;
      display: flex;
      gap: 40px;
    }

    /* ── left rail ── */
    .up-left {
      width: 260px;
      flex-shrink: 0;
    }

    .eyebrow {
      font-size: 11px;
      letter-spacing: 2px;
      text-transform: uppercase;
      color: var(--dim);
      margin-bottom: 12px;
    }

    h1 {
      font-family: var(--serif);
      font-size: 30px;
      font-weight: 600;
      margin: 0;
      letter-spacing: -0.5px;
      line-height: 1.15;
      color: var(--text);
    }

    .lede {
      font-family: var(--serif);
      font-style: italic;
      font-size: 14px;
      color: var(--mute);
      line-height: 1.55;
      margin: 14px 0 0;
    }

    .support {
      margin-top: 28px;
      padding-top: 16px;
      border-top: 1px solid var(--line-soft);
      font-size: 12px;
      color: var(--dim);
      line-height: 1.7;
    }

    .support strong {
      color: var(--mute);
      font-weight: 500;
      display: block;
      margin-bottom: 6px;
    }

    /* ── right column ── */
    .up-right {
      flex: 1;
      max-width: 560px;
    }

    /* drop zone */
    .drop {
      border: 1px dashed var(--accent);
      border-radius: var(--r-md);
      background: var(--panel);
      padding: 40px 28px;
      text-align: center;
      margin-bottom: 22px;
      cursor: pointer;
      transition: background 0.15s;
    }

    .drop:hover,
    .drop.drag-over {
      background: var(--panel-hi);
    }

    .drop.has-file {
      border-style: solid;
    }

    .dot {
      width: 52px;
      height: 52px;
      border-radius: 50%;
      background: var(--accent-soft);
      margin: 0 auto 14px;
      display: grid;
      place-items: center;
      color: var(--accent);
    }

    .drop-title {
      font-family: var(--serif);
      font-size: 17px;
      font-weight: 600;
      letter-spacing: -0.2px;
      color: var(--text);
      word-break: break-all;
    }

    .drop-hint {
      font-size: 13px;
      color: var(--mute);
      margin-top: 6px;
    }

    .drop-link {
      color: var(--accent);
      border-bottom: 1px solid var(--accent);
      cursor: pointer;
    }

    /* settings */
    .setting-head {
      margin-bottom: 8px;
      font-size: 12px;
      color: var(--dim);
      letter-spacing: 1px;
      text-transform: uppercase;
    }

    .setting {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 14px 0;
      border-bottom: 1px solid var(--line-soft);
    }

    .setting-label {
      font-family: var(--serif);
      font-size: 14px;
      font-weight: 600;
      color: var(--text);
    }

    .setting-sub {
      font-size: 12px;
      color: var(--mute);
      margin-top: 2px;
    }

    /* toggle button */
    .toggle {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--dim);
      background: transparent;
      border: none;
      cursor: pointer;
      font-family: var(--sans);
      padding: 0;
    }

    .toggle.on { color: var(--accent); }

    .toggle-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      border: 1px solid var(--line);
      display: inline-block;
      flex-shrink: 0;
    }

    .toggle.on .toggle-dot {
      background: var(--accent);
      border-color: var(--accent);
    }

    /* footer row */
    .up-foot {
      margin-top: 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .note {
      font-size: 12px;
      color: var(--dim);
      font-style: italic;
      font-family: var(--serif);
    }

    .btn-begin {
      padding: 10px 22px;
      background: var(--accent);
      color: var(--bg);
      border: none;
      border-radius: var(--r-sm);
      font-weight: 500;
      font-size: 13px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-family: var(--sans);
      transition: opacity 0.15s;
    }

    .btn-begin:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    .btn-begin span {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .error-msg {
      margin-top: 12px;
      font-size: 12px;
      color: oklch(0.65 0.18 25);
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UploadPageComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  readonly selectedFile = signal<File | null>(null);
  readonly submitting = signal(false);
  readonly error = signal('');
  readonly dragOver = signal(false);

  readonly defaultTranslation = signal(true);
  readonly defaultPronunciation = signal(false);

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFile.set(input.files?.[0] ?? null);
    this.error.set('');
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
  }

  onDragLeave(): void {
    this.dragOver.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file?.type === 'application/pdf' || file?.name.endsWith('.pdf')) {
      this.selectedFile.set(file);
      this.error.set('');
    } else if (file) {
      this.error.set('Please drop a PDF file.');
    }
  }

  clearFile(event: Event): void {
    event.stopPropagation();
    this.selectedFile.set(null);
    this.error.set('');
  }

  async upload(): Promise<void> {
    const file = this.selectedFile();
    if (!file) return;

    this.submitting.set(true);
    this.error.set('');
    try {
      const result = await firstValueFrom(
        this.api.uploadBook(file, this.defaultTranslation(), this.defaultPronunciation())
      );
      await this.router.navigate(['/processing', result.bookId]);
    } catch {
      this.error.set('Upload failed. Check API server and file format.');
    } finally {
      this.submitting.set(false);
    }
  }
}
