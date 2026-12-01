import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, HostListener, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { AlertNotifications } from './core/services/alert-notifications';
import { BackButton } from './core/services/back-button';
import { AppPlatform } from './core/services/app-platform';
import { AuthService } from './core/services/auth.service';
import { CartService } from './core/services/cart.service';
import { NetworkStatus } from './core/services/network-status';
import { SessionNoticeService } from './core/services/session-notice.service';
import { OfflineBanner } from './shared/offline-banner/offline-banner';
import { SessionNotice } from './shared/session-notice/session-notice';
import { WishlistSelectModalComponent } from './shared/wishlist-select-modal/wishlist-select-modal';

@Component({
  imports: [OfflineBanner, RouterLink, RouterOutlet, SessionNotice, WishlistSelectModalComponent],
  standalone: true,
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  readonly authService = inject(AuthService);
  readonly cartService = inject(CartService);
  private readonly router = inject(Router);
  private readonly sessionNotice = inject(SessionNoticeService);
  readonly logoutError = signal<string | null>(null);
  readonly profileMenuOpen = signal(false);

  constructor() {
    void inject(NetworkStatus).start();

    // Los estilos propios de la app (barra inferior, notch, campos a 16 px) cuelgan de esta clase
    if (inject(AppPlatform).isNativeApp()) {
      document.documentElement.classList.add('native-app');
      // Sin zoom, como una app nativa: el doble toque de iOS no hace caso del touch-action en todas las pantallas
      const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
      if (viewport && !viewport.content.includes('user-scalable')) {
        viewport.content = `${viewport.content}, maximum-scale=1, user-scalable=no`;
      }
      // Aviso en el móvil cuando el cliente tiene alertas nuevas (HU30, T30.6)
      inject(AlertNotifications).start();
      // Botón atrás de Android: vuelve a la página anterior en lugar de cerrar la app
      inject(BackButton).start();
    }

    // Al volver a entrar, el aviso de la sesión anterior ya no tiene sentido
    effect(() => {
      if (this.authService.currentUser()) {
        this.sessionNotice.clear();
      }
    });

    effect(() => {
      if (this.authService.currentUser()?.role === 'CLIENT') {
        this.cartService.load();
      } else {
        this.cartService.clear();
      }
    });
  }

  brandDestination(): string {
    const role = this.authService.currentUser()?.role;
    if (role === 'CLIENT' || role === 'ADMIN') {
      return '/client/catalog';
    }
    if (role === 'SELLER') {
      return '/seller/catalog';
    }
    return '/';
  }

  toggleProfileMenu(): void {
    this.profileMenuOpen.update((isOpen) => !isOpen);
  }

  closeProfileMenu(): void {
    this.profileMenuOpen.set(false);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target;
    if (
      target instanceof Node &&
      event
        .composedPath()
        .some(
          (node) =>
            node instanceof HTMLElement &&
            (node.id === 'profile-menu' || node.classList.contains('profile-button')),
        )
    ) {
      return;
    }
    this.closeProfileMenu();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeProfileMenu();
  }

  goClientCatalog(): void {
    this.closeProfileMenu();
    void this.router.navigate(['/client/catalog']);
  }

  goCatalog(): void {
    this.closeProfileMenu();
    void this.router.navigate(['/seller/catalog']);
  }

  goUsersManagement(): void {
    this.closeProfileMenu();
    void this.router.navigate(['/admin/usuarios']);
  }

  goToProfile(): void {
    this.closeProfileMenu();

    const role = this.authService.currentUser()?.role;

    if (role === 'SELLER') {
      void this.router.navigate(['/seller/profile']);
    } else if (role === 'CLIENT') {
      void this.router.navigate(['/client/profile']);
    } else if (role === 'ADMIN') {
      void this.router.navigate(['/admin/profile']);
    }
  }

  logout(): void {
    this.closeProfileMenu();
    this.logoutError.set(null);
    this.authService.logout().subscribe({
      next: () => {
        void this.router.navigate(['/']);
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401) {
          this.authService.clearCurrentUser();
          void this.router.navigate(['/'], { queryParams: { expired: 'true' } });
          return;
        }
        this.logoutError.set('No se pudo cerrar la sesión. Inténtalo de nuevo.');
      },
    });
  }
}
