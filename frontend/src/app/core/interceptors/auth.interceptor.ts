import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpHeaders,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, filter, switchMap, take, tap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { SessionNoticeService } from '../services/session-notice.service';
import { apiBaseUrl } from '../utils/api-url';

const SESSION_ENDPOINTS = new Set([
  '/api/users/login',
  '/api/users/login/verify-otp',
  '/api/users/me',
  '/api/users/logout',
]);

// Métodos que cambian estado: el backend les exige el token CSRF, también al login y al registro
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const CSRF_ENDPOINT = '/api/auth/csrf';

let currentCsrfToken: string | null = null;

/** Olvida el token CSRF guardado; lo usan los tests para empezar cada caso sin él. */
export function resetCsrfToken(): void {
  currentCsrfToken = null;
}

function rememberCsrfToken(headers: HttpHeaders): void {
  const csrf = headers.get('X-CSRF-TOKEN') || headers.get('X-XSRF-TOKEN');
  if (csrf) {
    currentCsrfToken = csrf;
  }
}

function hasCsrfHeader(request: HttpRequest<unknown>): boolean {
  return request.headers.has('X-XSRF-TOKEN') || request.headers.has('X-CSRF-TOKEN');
}

function withCsrfHeader(request: HttpRequest<unknown>): HttpRequest<unknown> {
  if (!currentCsrfToken || hasCsrfHeader(request)) {
    return request;
  }
  return request.clone({ headers: request.headers.set('X-XSRF-TOKEN', currentCsrfToken) });
}

/** Pide el token al backend (p. ej. al abrir el login, cuando aún no ha llegado ninguna respuesta). */
function fetchCsrfToken(next: HttpHandlerFn, baseApi: string): Observable<unknown> {
  const csrfRequest = new HttpRequest('GET', `${baseApi}${CSRF_ENDPOINT}`, {
    withCredentials: Boolean(baseApi),
  });

  return next(csrfRequest).pipe(
    filter((event): event is HttpResponse<unknown> => event instanceof HttpResponse),
    take(1),
    tap((response) => rememberCsrfToken(response.headers)),
  );
}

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

  const needsCsrfToken = !currentCsrfToken
    && UNSAFE_METHODS.has(request.method)
    && request.url.startsWith('/api')
    && !hasCsrfHeader(request);

  const send = (): Observable<HttpEvent<unknown>> => next(withCsrfHeader(modifiedRequest));
  const response$ = needsCsrfToken
    ? fetchCsrfToken(next, baseApi).pipe(switchMap(send))
    : send();

  return response$.pipe(
    tap((event: HttpEvent<unknown>) => {
      if (event instanceof HttpResponse) {
        rememberCsrfToken(event.headers);
      }
    }),
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        rememberCsrfToken(error.headers);
      }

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
