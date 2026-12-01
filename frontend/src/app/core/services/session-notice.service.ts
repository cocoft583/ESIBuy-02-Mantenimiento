import { Injectable, signal } from '@angular/core';

/** Texto del aviso según el motivo que manda el servidor con SESSION_REVOKED. */
const REASON_MESSAGES: ReadonlyMap<unknown, string> = new Map([
  ['BLOCKED', 'Tu cuenta ha sido bloqueada.'],
  ['DEACTIVATED', 'Tu cuenta ha sido desactivada.'],
  ['DELETED', 'Tu cuenta ha sido eliminada.'],
]);

const DEFAULT_MESSAGE = 'Los datos de acceso de tu cuenta han cambiado. Vuelve a iniciar sesión.';

/** Aviso de que el servidor ha cerrado la sesión y por qué (HU04). */
@Injectable({ providedIn: 'root' })
export class SessionNoticeService {
  private readonly noticeSignal = signal<string | null>(null);

  readonly notice = this.noticeSignal.asReadonly();

  show(reason: unknown): void {
    this.noticeSignal.set(REASON_MESSAGES.get(reason) ?? DEFAULT_MESSAGE);
  }

  clear(): void {
    this.noticeSignal.set(null);
  }
}
