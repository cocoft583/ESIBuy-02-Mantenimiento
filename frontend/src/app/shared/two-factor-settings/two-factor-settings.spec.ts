import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { EmailOtpSettingsService } from '../../core/services/email-otp-settings.service';
import { TwoFactorService } from '../../core/services/two-factor.service';
import { TwoFactorSettingsComponent } from './two-factor-settings';

describe('TwoFactorSettingsComponent', () => {
  let fixture: ComponentFixture<TwoFactorSettingsComponent>;
  let component: TwoFactorSettingsComponent;
  let twoFactorService: {
    setup: ReturnType<typeof vi.fn>;
    enable: ReturnType<typeof vi.fn>;
    regenerateBackupCodes: ReturnType<typeof vi.fn>;
    disable: ReturnType<typeof vi.fn>;
    getErrorMessage: ReturnType<typeof vi.fn>;
  };

  const newSetup = {
    secret: 'NEWSECRET',
    qrUri: 'otpauth://totp/ESIBuy:ana@example.com?secret=NEWSECRET&issuer=ESIBuy',
  };

  beforeEach(async () => {
    twoFactorService = {
      setup: vi.fn().mockReturnValue(of(newSetup)),
      enable: vi.fn(),
      regenerateBackupCodes: vi.fn(),
      disable: vi.fn(),
      getErrorMessage: vi.fn((error: { error?: { message?: string } }, fallback: string) =>
        error.error?.message ?? fallback),
    };

    await TestBed.configureTestingModule({
      imports: [TwoFactorSettingsComponent],
      providers: [
        { provide: TwoFactorService, useValue: twoFactorService },
        {
          provide: EmailOtpSettingsService,
          useValue: {
            getSettings: vi.fn().mockReturnValue(of({ enabled: false, email: 'ana@example.com', totpEnabled: true })),
            updateEnabled: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TwoFactorSettingsComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('should not write two-factor details to the browser console', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failure = { error: { message: 'El código no es válido' } };

    component.setupTwoFactor();
    await vi.waitFor(() => expect(component.qrGenerating).toBe(false));

    twoFactorService.enable.mockReturnValue(throwError(() => failure));
    component.twoFactorCode = '123456';
    component.enableTwoFactor();

    twoFactorService.setup.mockReturnValue(throwError(() => failure));
    component.setupTwoFactor();

    // Un dato demasiado largo no cabe en un QR y hace fallar su generación
    twoFactorService.setup.mockReturnValue(of({ secret: 'S', qrUri: 'x'.repeat(5000) }));
    component.setupTwoFactor();
    await vi.waitFor(() => expect(component.twoFactorError).toContain('código QR'));

    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();

    logSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('should start the first setup without asking for a code', () => {
    component.enabled = false;
    fixture.detectChanges();

    component.setupTwoFactor();

    expect(twoFactorService.setup).toHaveBeenCalledWith();
  });

  it('should show the reconfiguration field and its warning when two-factor is enabled', () => {
    component.enabled = true;
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('#reconfigure-two-factor-code')).not.toBeNull();
    expect(element.textContent).toContain('seguirá funcionando hasta que confirmes la nueva');
  });

  it('should not reconfigure without the six digits of the current code', () => {
    component.enabled = true;
    fixture.detectChanges();
    component.reconfigureCode = '12';

    component.reconfigureTwoFactor();

    expect(component.twoFactorError).toBe('Introduce los seis dígitos de tu aplicación de autenticación.');
    expect(twoFactorService.setup).not.toHaveBeenCalled();
  });

  it('should send the current code without spaces when reconfiguring', () => {
    component.enabled = true;
    fixture.detectChanges();
    component.reconfigureCode = '123 456';

    component.reconfigureTwoFactor();

    expect(twoFactorService.setup).toHaveBeenCalledWith('123456');
  });

  it('should show the backend error and keep the current setup when the code is wrong', () => {
    twoFactorService.setup.mockReturnValue(throwError(() => ({
      status: 400,
      error: { message: 'El código introducido es incorrecto' },
    })));
    component.enabled = true;
    fixture.detectChanges();
    component.reconfigureCode = '000000';

    component.reconfigureTwoFactor();
    fixture.detectChanges();

    expect(component.twoFactorError).toBe('El código introducido es incorrecto');
    expect(component.twoFactorSetup).toBeNull();
    expect(component.twoFactorEnabled).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent)
      .toContain('El código introducido es incorrecto');
  });

  it('should show the new key and the confirmation step after a valid code', async () => {
    component.enabled = true;
    fixture.detectChanges();
    component.reconfigureCode = '123456';

    component.reconfigureTwoFactor();
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(component.twoFactorSetup).toEqual(newSetup);
    expect(element.querySelector('#two-factor-secret')?.textContent).toContain('NEWSECRET');
    expect(element.querySelector('#enable-two-factor-code')).not.toBeNull();
    expect(element.querySelector('#reconfigure-two-factor-code')).toBeNull();
    expect(component.reconfigureCode).toBe('');
  });

  // Testeo del sprint 3 (HU08): la app no usa zone.js, así que cuando el servidor responde la
  // pantalla solo se refresca si el componente lo pide. Aquí la respuesta llega después, como en el
  // navegador, y se mira el DOM sin llamar a fixture.detectChanges().

  const wrongCode = { status: 400, error: { message: 'El código introducido es incorrecto' } };

  function alertText(): string | undefined {
    return (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent?.trim();
  }

  it('shows the error and frees the button when regenerating backup codes with a wrong code', async () => {
    const response = new Subject<never>();
    twoFactorService.regenerateBackupCodes.mockReturnValue(response);
    component.enabled = true;
    fixture.detectChanges();
    component.recoveryCode = '000000';

    component.regenerateBackupCodes();
    response.error(wrongCode);
    await fixture.whenStable();

    expect(alertText()).toBe('El código introducido es incorrecto');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Regenerar códigos');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Regenerando...');
  });

  it('shows the new backup codes as soon as the server sends them', async () => {
    const response = new Subject<{ backupCodes: string[] }>();
    twoFactorService.regenerateBackupCodes.mockReturnValue(response);
    component.enabled = true;
    fixture.detectChanges();
    component.recoveryCode = '123456';

    component.regenerateBackupCodes();
    response.next({ backupCodes: ['AAAA-1111', 'BBBB-2222'] });
    response.complete();
    await fixture.whenStable();

    const codes = (fixture.nativeElement as HTMLElement).querySelectorAll('.backup-code-list code');
    expect(Array.from(codes, (code) => code.textContent)).toEqual(['AAAA-1111', 'BBBB-2222']);
  });

  it('shows the error when disabling two-factor with a wrong code', async () => {
    const response = new Subject<never>();
    twoFactorService.disable.mockReturnValue(response);
    component.enabled = true;
    fixture.detectChanges();
    component.twoFactorCode = '000000';

    component.disableTwoFactor();
    response.error(wrongCode);
    await fixture.whenStable();

    expect(alertText()).toBe('El código introducido es incorrecto');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Desactivar verificación');
  });

  it('shows the error when enabling two-factor with a wrong code', async () => {
    const response = new Subject<never>();
    twoFactorService.enable.mockReturnValue(response);
    component.enabled = false;
    component.twoFactorSetup = newSetup;
    fixture.detectChanges();
    component.twoFactorCode = '000000';

    component.enableTwoFactor();
    response.error(wrongCode);
    await fixture.whenStable();

    expect(alertText()).toBe('El código introducido es incorrecto');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Activar verificación');
  });

  // Testeo del sprint 3 (HU08): el mensaje sale junto al botón que lo provoca, no arriba de la
  // tarjeta, para no tener que subir a buscarlo. Solo hay un mensaje a la vez.

  function messagesIn(sectionId: string): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(`#${sectionId}`);
  }

  function countMessages(): number {
    return (fixture.nativeElement as HTMLElement).querySelectorAll('[role="alert"], output.success-message').length;
  }

  it('shows the regenerate error inside the regenerate section', async () => {
    twoFactorService.regenerateBackupCodes.mockReturnValue(throwError(() => wrongCode));
    component.enabled = true;
    fixture.detectChanges();
    component.recoveryCode = '000000';

    component.regenerateBackupCodes();
    await fixture.whenStable();

    expect(messagesIn('regenerate-section')?.querySelector('[role="alert"]')?.textContent)
      .toContain('El código introducido es incorrecto');
    expect(countMessages()).toBe(1);
  });

  it('shows the regenerate success inside the regenerate section', async () => {
    twoFactorService.regenerateBackupCodes.mockReturnValue(of({ backupCodes: ['AAAA-1111'] }));
    component.enabled = true;
    fixture.detectChanges();
    component.recoveryCode = '123456';

    component.regenerateBackupCodes();
    await fixture.whenStable();

    expect(messagesIn('regenerate-section')?.querySelector('output.success-message')?.textContent)
      .toContain('Se han generado nuevos códigos de recuperación.');
    expect(countMessages()).toBe(1);
  });

  it('shows the reconfigure errors inside the change-app section', async () => {
    twoFactorService.setup.mockReturnValue(throwError(() => wrongCode));
    component.enabled = true;
    fixture.detectChanges();

    component.reconfigureCode = '12';
    (messagesIn('reconfigure-section')?.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(messagesIn('reconfigure-section')?.querySelector('[role="alert"]')?.textContent)
      .toContain('Introduce los seis dígitos');

    component.reconfigureCode = '000000';
    component.reconfigureTwoFactor();
    await fixture.whenStable();
    expect(messagesIn('reconfigure-section')?.querySelector('[role="alert"]')?.textContent)
      .toContain('El código introducido es incorrecto');
    expect(countMessages()).toBe(1);
  });

  it('shows the disable error inside the disable section', async () => {
    twoFactorService.disable.mockReturnValue(throwError(() => wrongCode));
    component.enabled = true;
    fixture.detectChanges();
    component.twoFactorCode = '000000';

    component.disableTwoFactor();
    await fixture.whenStable();

    expect(messagesIn('disable-section')?.querySelector('[role="alert"]')?.textContent)
      .toContain('El código introducido es incorrecto');
    expect(countMessages()).toBe(1);
  });

  it('shows the enable error inside the confirmation step', async () => {
    twoFactorService.enable.mockReturnValue(throwError(() => wrongCode));
    component.enabled = false;
    component.twoFactorSetup = newSetup;
    fixture.detectChanges();
    component.twoFactorCode = '000000';

    component.enableTwoFactor();
    await fixture.whenStable();

    expect(messagesIn('enable-section')?.querySelector('[role="alert"]')?.textContent)
      .toContain('El código introducido es incorrecto');
    expect(countMessages()).toBe(1);
  });
});
