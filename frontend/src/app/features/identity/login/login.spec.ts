import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../../core/services/auth.service';
import { Login } from './login';

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;
  let login: ReturnType<typeof vi.fn>;
  let verifyLoginOtp: ReturnType<typeof vi.fn>;
  let navigate: ReturnType<typeof vi.fn>;
  let routeSnapshot: { queryParamMap: ParamMap };

  beforeEach(async () => {
    login = vi.fn();
    verifyLoginOtp = vi.fn();
    navigate = vi.fn().mockResolvedValue(true);
    routeSnapshot = { queryParamMap: convertToParamMap({}) };
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        { provide: AuthService, useValue: { login, verifyLoginOtp } },
        { provide: Router, useValue: { navigate } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: routeSnapshot },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('allows clipboard actions on the login password field', () => {
    fixture.detectChanges();
    const password = fixture.nativeElement.querySelector('#password') as HTMLInputElement;
    const event = new Event('paste', { cancelable: true });

    password.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });

  it('accepts an existing short password and routes sellers to their catalog', () => {
    login.mockReturnValue(of({
      id: 'seller-1',
      email: 'seller@example.com',
      role: 'SELLER',
      active: true,
    }));
    component.loginForm.patchValue({
      email: 'seller@example.com',
      password: 'short',
    });

    component.onSubmit();

    expect(login).toHaveBeenCalledWith(expect.objectContaining({
      email: 'seller@example.com',
      password: 'short',
      totpCode: '',
    }));
    expect(navigate).toHaveBeenCalledWith(['/seller/catalog']);
  });

  it('routes administrators to the administration page', () => {
    login.mockReturnValue(of({
      id: 'admin-1',
      email: 'admin@example.com',
      role: 'ADMIN',
      active: true,
    }));
    component.loginForm.patchValue({
      email: 'admin@example.com',
      password: 'Password123!',
    });

    component.onSubmit();

    expect(navigate).toHaveBeenCalledWith(['/admin/usuarios']);
  });

  it('routes clients to their catalog', () => {
    login.mockReturnValue(of({
      id: 'client-1',
      email: 'client@example.com',
      role: 'CLIENT',
      active: true,
    }));
    component.loginForm.patchValue({
      email: 'client@example.com',
      password: 'Password123!',
    });

    component.onSubmit();

    expect(navigate).toHaveBeenCalledWith(['/client/catalog']);
  });

  it('shows the email code entry step after the backend requires 3FA', () => {
    login.mockReturnValue(of({ requires3fa: true, expiresInSeconds: 600 }));
    component.loginForm.patchValue({
      email: 'seller@example.com',
      password: 'Password123!',
    });

    component.onSubmit();
    fixture.detectChanges();

    expect(component.requires3FA).toBe(true);
    expect(component.requires2FA).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('código de seis dígitos enviado al correo');
    expect(fixture.nativeElement.querySelector('#totpCode')).not.toBeNull();
  });

  it('submits the 3FA email code to the OTP endpoint and routes the authenticated seller', () => {
    login.mockReturnValue(of({ requires3fa: true, expiresInSeconds: 600 }));
    verifyLoginOtp.mockReturnValue(of({
      id: 'seller-1',
      email: 'seller@example.com',
      role: 'SELLER',
      active: true,
    }));
    component.loginForm.patchValue({
      email: 'seller@example.com',
      password: 'Password123!',
    });
    component.onSubmit();
    component.loginForm.controls['totpCode'].setValue('123456');

    component.onSubmit();

    expect(verifyLoginOtp).toHaveBeenCalledWith('123456');
    expect(login).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/seller/catalog']);
    expect(component.requires3FA).toBe(false);
  });

  describe('código del correo rechazado (HU06)', () => {
    function rejectOtpWith(error: object): void {
      login.mockReturnValue(of({ requires3fa: true, expiresInSeconds: 600 }));
      verifyLoginOtp.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401, error })));
      component.loginForm.patchValue({ email: 'seller@example.com', password: 'Password123!' });
      component.onSubmit();
      component.loginForm.controls['totpCode'].setValue('123456');
      component.onSubmit();
      fixture.detectChanges();
    }

    it('goes back to the credentials when the code has expired', () => {
      rejectOtpWith({ code: 'OTP_EXPIRED', message: 'El código de verificación ha caducado' });

      expect(component.requires3FA).toBe(false);
      expect(component.successMessage).toBeNull();
      expect(component.serverError).toBe('El código de verificación ha caducado');
      expect(component.loginForm.controls['totpCode'].value).toBe('');
      expect(fixture.nativeElement.querySelector('#password')).not.toBeNull();
    });

    it('stays on the code step when the code is just wrong', () => {
      rejectOtpWith({ message: 'El código de verificación no es válido o ha caducado' });

      expect(component.requires3FA).toBe(true);
      expect(component.serverError).toContain('no es válido');
    });

    it('clears the previous error when going back to the credentials', () => {
      rejectOtpWith({ message: 'El código de verificación no es válido o ha caducado' });

      component.cancel2FA();

      expect(component.serverError).toBeNull();
    });
  });

  it('moves from TOTP verification to email OTP verification', () => {
    login.mockReturnValueOnce(of({ requires2fa: true }))
      .mockReturnValueOnce(of({ requires3fa: true, expiresInSeconds: 600 }));
    component.loginForm.patchValue({
      email: 'seller@example.com',
      password: 'Password123!',
    });

    component.onSubmit();
    component.loginForm.controls['totpCode'].setValue('123456');
    component.onSubmit();
    fixture.detectChanges();

    expect(login).toHaveBeenCalledTimes(2);
    expect(component.requires2FA).toBe(false);
    expect(component.requires3FA).toBe(true);
    expect(component.loginForm.controls['totpCode'].value).toBe('');
  });

  it('shows the session-expired message from the redirect query parameter', () => {
    routeSnapshot.queryParamMap = convertToParamMap({ expired: 'true' });
    fixture = TestBed.createComponent(Login);

    expect(fixture.componentInstance.serverError).toBe('Tu sesión ha expirado');
  });

  it('shows the revoked-session message from the redirect query parameter', () => {
    routeSnapshot.queryParamMap = convertToParamMap({ revoked: 'true' });
    fixture = TestBed.createComponent(Login);

    expect(fixture.componentInstance.serverError)
      .toBe('Tu sesión se ha cerrado porque ha cambiado el estado de tu cuenta. Vuelve a iniciar sesión.');
  });

  it('navigates to password recovery when requested', () => {
    component.showForgotPasswordMessage();

    expect(navigate).toHaveBeenCalledWith(['/recuperar-password']);
  });

  it('blocks login and counts down after a rate-limit response', () => {
    vi.useFakeTimers();
    try {
      login.mockReturnValue(throwError(() => new HttpErrorResponse({
        status: 429,
        statusText: 'Too Many Requests',
        headers: new HttpHeaders({ 'Retry-After': '3' }),
        error: { message: 'Demasiados intentos de inicio de sesión.' },
      })));
      component.loginForm.patchValue({
        email: 'seller@example.com',
        password: 'short',
      });

      component.onSubmit();
      fixture.detectChanges();

      expect(component.retryAfterSeconds).toBe(3);
      expect(component.serverError).toContain('3 segundos');
      expect(fixture.nativeElement.querySelector('.btn-submit').disabled).toBe(true);

      vi.advanceTimersByTime(3000);

      expect(component.retryAfterSeconds).toBe(0);
      expect(component.serverError).toBe('Demasiados intentos de inicio de sesión.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the account-deleted message from the redirect query parameter', () => {
    routeSnapshot.queryParamMap = convertToParamMap({ deleted: 'true' });
    fixture = TestBed.createComponent(Login);

    expect(fixture.componentInstance.successMessage).toBe('Tu cuenta se ha eliminado correctamente.');
  });

  describe('cuenta pendiente de aprobación (HU17)', () => {
    afterEach(() => history.replaceState(null, ''));

    it('takes a pending account to the waiting page instead of showing an error', () => {
      login.mockReturnValue(throwError(() => new HttpErrorResponse({
        status: 403,
        error: { message: 'Tu cuenta está pendiente de aprobación por un administrador', code: 'ACCOUNT_PENDING' },
      })));
      component.loginForm.patchValue({ email: 'ana@example.com', password: 'Password123!' });

      component.onSubmit();

      expect(navigate).toHaveBeenCalledWith(['/cuenta-pendiente'], {
        state: {
          email: 'ana@example.com',
          message: 'Tu cuenta está pendiente de aprobación por un administrador',
        },
      });
      expect(component.serverError).toBeNull();
    });

    it('keeps the usual message for wrong credentials, without telling if the account exists', () => {
      login.mockReturnValue(throwError(() => new HttpErrorResponse({
        status: 401,
        error: { message: 'Credenciales incorrectas' },
      })));
      component.loginForm.patchValue({ email: 'ana@example.com', password: 'mala' });

      component.onSubmit();

      expect(navigate).not.toHaveBeenCalled();
      expect(component.serverError).toBe('Credenciales incorrectas');
    });

    it('keeps showing other 403 errors on the login', () => {
      login.mockReturnValue(throwError(() => new HttpErrorResponse({
        status: 403,
        error: { message: 'Cuenta bloqueada' },
      })));
      component.loginForm.patchValue({ email: 'ana@example.com', password: 'Password123!' });

      component.onSubmit();

      expect(navigate).not.toHaveBeenCalled();
      expect(component.serverError).toBe('Cuenta bloqueada');
    });

    it('fills in the email when the user comes back from the waiting page', () => {
      history.replaceState({ loginEmail: 'ana@example.com' }, '');

      fixture = TestBed.createComponent(Login);

      expect(fixture.componentInstance.loginForm.get('email')?.value).toBe('ana@example.com');
    });
  });
});
