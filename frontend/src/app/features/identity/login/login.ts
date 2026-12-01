import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, Input, OnDestroy, computed, inject } from '@angular/core';
import { ToastService } from '../../../core/services/toast.service';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService, AuthenticatedUser, UserRole } from '../../../core/services/auth.service';

const ACCOUNT_PENDING_CODE = 'ACCOUNT_PENDING';
const OTP_EXPIRED_CODE = 'OTP_EXPIRED';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css'
})
export class Login implements OnDestroy {
  @Input() embedded = false;

  readonly toastService = inject(ToastService);

  readonly currentUser = computed<AuthenticatedUser | null>(() => {
    if (typeof this.authService?.currentUser === 'function') {
      return this.authService.currentUser();
    }
    return null;
  });

  readonly loginForm: FormGroup;
  successMessage: string | null = null;
  serverError: string | null = null;
  retryAfterSeconds = 0;
  loading = false;
  showPassword = false;
  requires2FA = false;
  requires3FA = false;

  private retryCountdownId: ReturnType<typeof setInterval> | null = null;
  private retryBaseMessage: string | null = null;

  constructor(
    private readonly fb: FormBuilder,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly authService: AuthService,
    private readonly changeDetectorRef: ChangeDetectorRef
  ) {
    this.loginForm = this.fb.group({
      email: ['', [
        Validators.required,
        Validators.email,
        Validators.maxLength(120)
      ]],
      password: ['', [
        Validators.required,
        Validators.maxLength(128),
      ]],
      totpCode: ['']
    });

    // Al volver de la página de cuenta pendiente, el correo ya viene escrito
    const returningEmail = typeof history !== 'undefined' ? history.state?.loginEmail : null;
    if (typeof returningEmail === 'string') {
      this.loginForm.patchValue({ email: returningEmail });
    }

    if (this.route.snapshot.queryParamMap.get('expired') === 'true') {
      this.serverError = 'Tu sesión ha expirado';
    }
    if (this.route.snapshot.queryParamMap.get('revoked') === 'true') {
      this.serverError = 'Tu sesión se ha cerrado porque ha cambiado el estado de tu cuenta. Vuelve a iniciar sesión.';
    }
    if (this.route.snapshot.queryParamMap.get('deleted') === 'true') {
      this.successMessage = 'Tu cuenta se ha eliminado correctamente.';
    }
  }

  onSubmit() {
    if (this.loginForm.invalid || this.loading || this.retryAfterSeconds > 0) {
      this.loginForm.markAllAsTouched();
      return;
    }

    if (this.requires2FA || this.requires3FA) {
      const codeVal = this.loginForm.get('totpCode')?.value;
      if (!codeVal || codeVal.trim().length === 0) {
        this.loginForm.get('totpCode')?.setErrors({ required: true });
        this.loginForm.markAllAsTouched();
        return;
      }

      if (this.requires3FA && !/^\d{6}$/.test(codeVal.trim())) {
        this.loginForm.get('totpCode')?.setErrors({ pattern: true });
        this.loginForm.markAllAsTouched();
        return;
      }
    }

    this.serverError = null;
    this.loading = true;

    const code = String(this.loginForm.get('totpCode')?.value ?? '').trim();
    const request = this.requires3FA
      ? this.authService.verifyLoginOtp(code)
      : this.authService.login(this.loginForm.value);

    request.pipe(
      finalize(() => {
        this.loading = false;
        this.changeDetectorRef.markForCheck();
      })
    ).subscribe({
      next: (response) => {
        if (response.requires2fa) {
          this.requires2FA = true;
          this.serverError = null;
          const totpCtrl = this.loginForm.get('totpCode');
          totpCtrl?.setValidators([Validators.required]);
          totpCtrl?.updateValueAndValidity();
          this.changeDetectorRef.markForCheck();
          return;
        }

        if (response.requires3fa) {
          this.requires2FA = false;
          this.requires3FA = true;
          this.successMessage = 'Hemos enviado un código de verificación a tu correo electrónico.';
          const otpControl = this.loginForm.get('totpCode');
          otpControl?.setValue('');
          otpControl?.setValidators([Validators.required, Validators.pattern(/^\d{6}$/)]);
          otpControl?.updateValueAndValidity();
          this.changeDetectorRef.markForCheck();
          return;
        }

        this.requires2FA = false;
        this.requires3FA = false;
        if (response.role === 'ADMIN') {
          void this.router.navigate(['/admin/usuarios']);
        } else if (response.role === 'SELLER') {
          void this.router.navigate(['/seller/catalog']);
        } else if (response.role === 'CLIENT') {
          void this.router.navigate(['/client/catalog']);
        } else {
          void this.router.navigate(['/']);
        }
      },
      error: (error: unknown) => {
        const message = error instanceof HttpErrorResponse
          && typeof error.error?.message === 'string'
          ? error.error.message
          : 'Error en el servidor al iniciar sesión. Revisa tus credenciales.';

        // Contraseña correcta pero la cuenta aún no está aprobada (HU17): no es un error del usuario
        if (error instanceof HttpErrorResponse && error.status === 403
          && error.error?.code === ACCOUNT_PENDING_CODE) {
          void this.router.navigate(['/cuenta-pendiente'], {
            state: {
              email: this.loginForm.get('email')?.value,
              message: typeof error.error?.message === 'string' ? error.error.message : undefined,
            },
          });
          return;
        }

        // El paso de verificación caduca con el código (HU06): hay que volver a empezar
        if (error instanceof HttpErrorResponse && error.error?.code === OTP_EXPIRED_CODE) {
          this.cancel2FA();
        }

        if (error instanceof HttpErrorResponse && error.status === 429) {
          const retryAfterSeconds = this.getRetryAfterSeconds(error);
          if (retryAfterSeconds !== null) {
            this.startRetryCountdown(message, retryAfterSeconds);
            return;
          }
        }

        this.serverError = message;
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  cancel2FA() {
    this.requires2FA = false;
    this.requires3FA = false;
    this.successMessage = null;
    this.serverError = null;
    this.loginForm.get('totpCode')?.setValue('');
    this.loginForm.get('totpCode')?.clearValidators();
    this.loginForm.get('totpCode')?.updateValueAndValidity();
  }

  ngOnDestroy(): void {
    this.clearRetryCountdown();
  }

  private getRetryAfterSeconds(error: HttpErrorResponse): number | null {
    const retryAfter = error.headers.get('Retry-After');
    if (!retryAfter) {
      return null;
    }

    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.ceil(seconds);
    }

    const retryAt = Date.parse(retryAfter);
    if (!Number.isNaN(retryAt)) {
      const remainingSeconds = Math.ceil((retryAt - Date.now()) / 1000);
      return remainingSeconds > 0 ? remainingSeconds : null;
    }

    return null;
  }

  private startRetryCountdown(message: string, seconds: number): void {
    this.clearRetryCountdown();
    this.retryBaseMessage = message;
    this.retryAfterSeconds = seconds;
    this.updateRetryMessage();
    this.changeDetectorRef.markForCheck();
    this.retryCountdownId = setInterval(() => {
      this.retryAfterSeconds -= 1;
      if (this.retryAfterSeconds <= 0) {
        this.retryAfterSeconds = 0;
        this.serverError = this.retryBaseMessage;
        this.clearRetryCountdown();
        this.changeDetectorRef.markForCheck();
        return;
      }
      this.updateRetryMessage();
      this.changeDetectorRef.markForCheck();
    }, 1000);
  }

  private updateRetryMessage(): void {
    this.serverError = `${this.retryBaseMessage} Puedes volver a intentarlo en ${this.retryAfterSeconds} segundos.`;
  }

  private clearRetryCountdown(): void {
    if (this.retryCountdownId !== null) {
      clearInterval(this.retryCountdownId);
      this.retryCountdownId = null;
    }
  }

  showForgotPasswordMessage(): void {
    void this.router.navigate(['/recuperar-password']);
  }

  getUserDisplayName(user: AuthenticatedUser | null): string {
    if (!user?.email) {
      return 'Usuario';
    }
    const namePart = user.email.split('@')[0];
    return namePart.charAt(0).toUpperCase() + namePart.slice(1);
  }

  getDashboardRoute(role?: UserRole): string {
    switch (role) {
      case 'ADMIN':
        return '/admin/usuarios';
      case 'SELLER':
        return '/seller/catalog';
      case 'CLIENT':
        return '/client/catalog';
      default:
        return '/';
    }
  }

  getDashboardButtonText(role?: UserRole): string {
    switch (role) {
      case 'ADMIN':
        return 'Ir al panel de administración';
      case 'SELLER':
        return 'Ir a mi catálogo de vendedor';
      case 'CLIENT':
        return 'Ir a mi catálogo';
      default:
        return 'Ir a mi panel';
    }
  }

  getRoleLabel(role?: UserRole): string {
    switch (role) {
      case 'ADMIN':
        return 'Administrador';
      case 'SELLER':
        return 'Vendedor';
      case 'CLIENT':
        return 'Cliente';
      default:
        return 'Usuario';
    }
  }

  logout(): void {
    if (typeof this.authService?.logout === 'function') {
      this.authService.logout().subscribe({
        next: () => {
          void this.router.navigate(['/']);
          this.changeDetectorRef.markForCheck();
        },
        error: () => {
          this.authService.clearCurrentUser?.();
          void this.router.navigate(['/']);
          this.changeDetectorRef.markForCheck();
        }
      });
    }
  }
}
