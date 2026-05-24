import { Routes } from '@angular/router';
import { LibraryPageComponent } from './pages/library-page.component';
import { UploadPageComponent } from './pages/upload-page.component';
import { ProcessingPageComponent } from './pages/processing-page.component';
import { BookDetailPageComponent } from './pages/book-detail-page.component';
import { ReaderPageComponent } from './pages/reader-page.component';

export const appRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'library' },
  { path: 'library', component: LibraryPageComponent },
  { path: 'upload', component: UploadPageComponent },
  { path: 'processing/:bookId', component: ProcessingPageComponent },
  { path: 'books/:bookId', component: BookDetailPageComponent },
  { path: 'reader/:bookId', component: ReaderPageComponent }
];
