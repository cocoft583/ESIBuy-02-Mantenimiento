import { TestBed } from '@angular/core/testing';
import { SessionNoticeService } from './session-notice.service';

describe('SessionNoticeService', () => {
  let service: SessionNoticeService;

  beforeEach(() => {
    service = TestBed.inject(SessionNoticeService);
  });

  it('empieza sin aviso', () => {
    expect(service.notice()).toBeNull();
  });

  it.each([
    ['BLOCKED', 'bloqueada'],
    ['DEACTIVATED', 'desactivada'],
    ['DELETED', 'eliminada'],
    ['OTHER', 'Vuelve a iniciar sesión'],
    [undefined, 'Vuelve a iniciar sesión'],
  ])('con el motivo %s explica por qué se ha cerrado la sesión', (reason, text) => {
    service.show(reason);

    expect(service.notice()).toContain(text);
  });

  it('se puede quitar', () => {
    service.show('BLOCKED');
    service.clear();

    expect(service.notice()).toBeNull();
  });
});
