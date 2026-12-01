import { Component, inject } from '@angular/core';
import { SessionNoticeService } from '../../core/services/session-notice.service';

/** Aviso en la parte superior cuando el servidor cierra la sesión, con el motivo (HU04). */
@Component({
  selector: 'app-session-notice',
  standalone: true,
  template: `
    @if (sessionNotice.notice(); as reason) {
      <div class="session-notice" role="alert">
        <div class="session-notice-text">
          <strong>Se ha cerrado tu sesión</strong>
          <p>{{ reason }}</p>
        </div>
        <button type="button" aria-label="Cerrar aviso" (click)="sessionNotice.clear()">×</button>
      </div>
    }
  `,
  styles: `
    .session-notice {
      position: fixed;
      top: calc(var(--app-header-height) + var(--spacing-4));
      left: 50%;
      z-index: 10000;
      display: flex;
      box-sizing: border-box;
      width: min(30rem, calc(100% - 2rem));
      align-items: flex-start;
      gap: var(--spacing-3);
      padding: var(--spacing-4);
      border: 1px solid var(--color-danger);
      border-left-width: 5px;
      border-radius: var(--radius-md);
      background: var(--color-danger-background);
      box-shadow: var(--shadow-elevated);
      color: var(--color-text-primary);
      line-height: 1.4;
      transform: translateX(-50%);
      animation: session-notice-in var(--transition-slow);
    }

    .session-notice-text {
      flex: 1;
    }

    .session-notice strong {
      color: var(--color-danger);
    }

    .session-notice p {
      margin: var(--spacing-1) 0 0;
      font-size: var(--font-size-sm);
    }

    .session-notice button {
      min-width: 2rem;
      min-height: 2rem;
      padding: 0;
      border: 0;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--color-text-primary);
      font-size: 1.4rem;
      line-height: 1;
      cursor: pointer;
    }

    @keyframes session-notice-in {
      from {
        opacity: 0;
        transform: translate(-50%, -1rem);
      }
    }
  `,
})
export class SessionNotice {
  readonly sessionNotice = inject(SessionNoticeService);
}
