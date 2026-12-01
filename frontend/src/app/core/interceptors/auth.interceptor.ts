import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, tap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { SessionNoticeService } from '../services/session-notice.service';
import { apiBaseUrl } from '../utils/api-url';

const SESSION_ENDPOINTS = new Set([
  '/api/users/login',
  '/api/users/login/verify-otp',
  '/api/users/me',
  '/api/users/logout',
]);

let currentCsrfToken: string | null = null;

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const sessionNotice = inject(SessionNoticeService);
  const requestPath = request.url.split('?')[0];

  const baseApi = apiBaseUrl();
  let modifiedRequest = request;

  if (baseApi && request.url.startsWith('/api')) {
    modifiedRequest = modifiedRequest.clone({
      url: `${baseApi}${request.url}`,
      withCredentials: true,
    });
  }

  if (currentCsrfToken && !modifiedRequest.headers.has('X-XSRF-TOKEN') && !modifiedRequest.headers.has('X-CSRF-TOKEN')) {
    modifiedRequest = modifiedRequest.clone({
      headers: modifiedRequest.headers.set('X-XSRF-TOKEN', currentCsrfToken),
    });
  }

  return next(modifiedRequest).pipe(
    tap((event: HttpEvent<unknown>) => {
      if (event instanceof HttpResponse) {
        const csrf = event.headers.get('X-CSRF-TOKEN') || event.headers.get('X-XSRF-TOKEN');
        if (csrf) {
          currentCsrfToken = csrf;
        }
      }
    }),
    catchError((error: unknown) => {
      // También al recargar (/me) o al cerrar sesión: solo esta respuesta trae el motivo
      if (error instanceof HttpErrorResponse
        && error.status === 401
        && error.error?.code === 'SESSION_REVOKED') {
        sessionNotice.show(error.error.reason);
      }

      if (error instanceof HttpErrorResponse
        && error.status === 401
        && requestPath.startsWith('/api/')
        && !SESSION_ENDPOINTS.has(requestPath)) {
        authService.clearCurrentUser();
        // Las demás peticiones en curso llegan ya sin sesión, pero no porque haya caducado
        const reason = sessionNotice.notice() ? 'revoked' : 'expired';
        void router.navigate(['/'], { queryParams: { [reason]: 'true' } });
      }

      return throwError(() => error);
    })
  );
};
