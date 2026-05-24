import { UploadPageComponent } from './upload-page.component';
import { ApiService } from '../services/api.service';
import { Router } from '@angular/router';
import { of } from 'rxjs';

describe('UploadPageComponent', () => {
  it('navigates to processing page after successful upload', async () => {
    const api = {
      uploadBook: jasmine.createSpy('uploadBook').and.returnValue(of({ bookId: 'book-123', jobId: 'job-123' }))
    } as unknown as ApiService;
    const router = {
      navigate: jasmine.createSpy('navigate').and.resolveTo(true)
    } as unknown as Router;

    const component = new UploadPageComponent(api, router);
    const file = new File(['content'], 'book.pdf', { type: 'application/pdf' });
    component.selectedFile.set(file);

    await component.upload();

    expect(api.uploadBook).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/processing', 'book-123']);
  });
});
