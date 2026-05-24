import { ReaderStore } from './reader.store';
import { ApiService } from '../services/api.service';
import { of } from 'rxjs';

describe('ReaderStore', () => {
  it('loads sentences honoring toggle flags', async () => {
    const api = {
      getSentences: jasmine.createSpy('getSentences').and.returnValue(
        of([{ id: '1', order: 0, englishText: 'Hello world.', translation: 'Hola mundo.' }])
      )
    } as unknown as ApiService;

    const store = new ReaderStore(api);
    store.showTranslation.set(true);
    store.showPronunciation.set(false);

    await store.load('book-1');

    expect(api.getSentences).toHaveBeenCalledWith('book-1', 1, 20, true, false);
    expect(store.sentences().length).toBe(1);
  });
});
