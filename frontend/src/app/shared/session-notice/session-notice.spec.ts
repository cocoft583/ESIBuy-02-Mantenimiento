import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SessionNoticeService } from '../../core/services/session-notice.service';
import { SessionNotice } from './session-notice';

describe('SessionNotice', () => {
  let fixture: ComponentFixture<SessionNotice>;
  let service: SessionNoticeService;

  const alert = (): HTMLElement | null => fixture.nativeElement.querySelector('[role="alert"]');

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [SessionNotice] });
    service = TestBed.inject(SessionNoticeService);
    fixture = TestBed.createComponent(SessionNotice);
    fixture.detectChanges();
  });

  it('sin aviso no muestra nada', () => {
    expect(alert()).toBeNull();
  });

  it('dice que la sesión se ha cerrado y el motivo', () => {
    service.show('DEACTIVATED');
    fixture.detectChanges();

    expect(alert()?.textContent).toContain('Se ha cerrado tu sesión');
    expect(alert()?.textContent).toContain('Tu cuenta ha sido desactivada.');
  });

  it('se cierra con el botón', () => {
    service.show('BLOCKED');
    fixture.detectChanges();

    alert()?.querySelector('button')?.click();
    fixture.detectChanges();

    expect(alert()).toBeNull();
  });
});
