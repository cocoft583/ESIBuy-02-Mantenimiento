import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { signal, WritableSignal } from '@angular/core';
import { of } from 'rxjs';
import { AuthService, AuthenticatedUser } from './core/services/auth.service';
import { App } from './app';
import { CartService } from './core/services/cart.service';
import { AppPlatform } from './core/services/app-platform';
import { AlertNotifications } from './core/services/alert-notifications';
import { BackButton } from './core/services/back-button';
import { SessionNoticeService } from './core/services/session-notice.service';

describe('App', () => {
  let currentUser: WritableSignal<AuthenticatedUser | null>;
  let logout: ReturnType<typeof vi.fn>;
  let cartService: { load: ReturnType<typeof vi.fn>; clear: ReturnType<typeof vi.fn>; itemCount: WritableSignal<number> };
  let startAlertNotifications: ReturnType<typeof vi.fn>;
  let startBackButton: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    currentUser = signal<AuthenticatedUser | null>(null);
    logout = vi.fn().mockReturnValue(of(undefined));
    cartService = { load: vi.fn(), clear: vi.fn(), itemCount: signal(0) };
    startAlertNotifications = vi.fn();
    startBackButton = vi.fn();

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser, logout } },
        { provide: CartService, useValue: cartService },
        { provide: AlertNotifications, useValue: { start: startAlertNotifications } },
        { provide: BackButton, useValue: { start: startBackButton } },
      ],
    })
      .compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should load the authenticated client cart and show its count in the header', () => {
    currentUser.set({
      id: 'client-1',
      email: 'client@example.com',
      role: 'CLIENT',
      active: true,
    });
    cartService.itemCount.set(3);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const cartLink = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('.header-cart');
    const headerBrand = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      '.app-header .app-brand',
    );
    expect(cartService.load).toHaveBeenCalled();
    expect(headerBrand?.getAttribute('href')).toBe('/client/catalog');
    expect(headerBrand?.getAttribute('aria-label')).toBe('ESIBuy, inicio');
    expect(headerBrand?.textContent).toContain('ESI');
    expect(headerBrand?.textContent).toContain('Buy');
    expect(cartLink?.getAttribute('href')).toBe('/client/cart');
    expect(cartLink?.textContent).toContain('3');
  });

  it('should keep the closed-session notice until the user logs in again', () => {
    const fixture = TestBed.createComponent(App);
    TestBed.inject(SessionNoticeService).show('BLOCKED');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.session-notice')?.textContent).toContain('bloqueada');

    currentUser.set({ id: 'user-1', email: 'user@example.com', role: 'CLIENT', active: true });
    fixture.detectChanges();
    fixture.detectChanges();
    expect(element.querySelector('.session-notice')).toBeNull();
  });

  it('should render the router outlet', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
  });

  it('should show all legal information links in the global footer', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const links = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('.site-footer-links a'),
    );

    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/legal/aviso-legal',
      '/legal/privacidad',
      '/legal/cookies',
      '/legal/terminos',
    ]);
  });

  it('should show a non-navigating profile option and a working logout option', async () => {
    currentUser.set({
      id: 'user-1',
      email: 'user@example.com',
      role: 'CLIENT',
      active: true,
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const profileButton = (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.profile-button');
    expect(profileButton?.querySelector('.visually-hidden')?.textContent?.trim()).toBe('Abrir menú de perfil');
    expect(profileButton?.querySelector('.profile-chevron')?.getAttribute('aria-hidden')).toBe('true');
    profileButton?.click();
    fixture.detectChanges();

    const menu = (fixture.nativeElement as HTMLElement).querySelector('#profile-menu');
    const menuButtons = Array.from(menu?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const profileOption = menuButtons.find((button) => button.textContent?.trim() === 'Mi perfil');
    const logoutOption = menuButtons.find((button) => button.textContent?.trim() === 'Cerrar sesión');

    expect(profileOption).toBeDefined();
    profileOption?.click();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/client/profile']);

    profileButton?.click();
    fixture.detectChanges();

    const reopenedMenu = (fixture.nativeElement as HTMLElement).querySelector('#profile-menu');
    const freshLogoutOption = Array.from(reopenedMenu?.querySelectorAll<HTMLButtonElement>('button') ?? [])
      .find((button) => button.textContent?.trim() === 'Cerrar sesión');

    expect(freshLogoutOption).toBeDefined();
    freshLogoutOption?.click();
    fixture.detectChanges();
    expect(logout).toHaveBeenCalledOnce();
    expect((fixture.nativeElement as HTMLElement).querySelector('#profile-menu')).toBeNull();
  });

  it('should render only Perfil and Cerrar sesión in the profile menu without Catálogo or Gestión Usuarios', () => {
    currentUser.set({
      id: 'seller-1',
      email: 'seller@example.com',
      role: 'SELLER',
      active: true,
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const profileButton = (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.profile-button');
    profileButton?.click();
    fixture.detectChanges();

    const menu = (fixture.nativeElement as HTMLElement).querySelector('#profile-menu');
    const buttonTexts = Array.from(menu?.querySelectorAll<HTMLButtonElement>('button') ?? [])
      .map(b => b.textContent?.trim());

    expect(buttonTexts).toEqual(['Mi perfil', 'Cerrar sesión']);
    expect(buttonTexts).not.toContain('Catálogo');
    expect(buttonTexts).not.toContain('Gestión Usuarios');
  });

  it('should close the account menu before navigating to the seller catalog', () => {
    currentUser.set({
      id: 'seller-1',
      email: 'seller@example.com',
      role: 'SELLER',
      active: true,
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const profileButton = (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.profile-button');
    profileButton?.click();
    fixture.detectChanges();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.goCatalog();
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledWith(['/seller/catalog']);
    expect((fixture.nativeElement as HTMLElement).querySelector('#profile-menu')).toBeNull();
  });

  it('should render Iniciar sesión and Registrarse buttons when unauthenticated', () => {
    currentUser.set(null);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const loginLink = compiled.querySelector<HTMLAnchorElement>('.auth-nav-link');
    const registerLink = compiled.querySelector<HTMLAnchorElement>('.auth-nav-button');

    expect(loginLink?.textContent?.trim()).toBe('Iniciar sesión');
    expect(loginLink?.getAttribute('href')).toBe('/login');
    expect(registerLink?.textContent?.trim()).toBe('Registrarse');
    expect(registerLink?.getAttribute('href')).toBe('/register');
  });

  it('should not render session-nav-button for CLIENT and brand should link to client catalog', () => {
    currentUser.set({
      id: 'client-1',
      email: 'client@example.com',
      role: 'CLIENT',
      active: true,
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const roleButton = compiled.querySelector<HTMLAnchorElement>('.session-nav-button');
    const brandLink = compiled.querySelector<HTMLAnchorElement>('.app-brand');

    expect(roleButton).toBeNull();
    expect(brandLink?.getAttribute('href')).toBe('/client/catalog');
  });

  it('should not render session-nav-button for SELLER and brand should link to seller catalog', () => {
    currentUser.set({
      id: 'seller-1',
      email: 'seller@example.com',
      role: 'SELLER',
      active: true,
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const roleButton = compiled.querySelector<HTMLAnchorElement>('.session-nav-button');
    const brandLink = compiled.querySelector<HTMLAnchorElement>('.app-brand');

    expect(roleButton).toBeNull();
    expect(brandLink?.getAttribute('href')).toBe('/seller/catalog');
  });

  it('should render "Gestión Usuarios" button linking to /admin/usuarios for ADMIN', () => {
    currentUser.set({
      id: 'admin-1',
      email: 'admin@example.com',
      role: 'ADMIN',
      active: true,
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const roleButton = compiled.querySelector<HTMLAnchorElement>('.session-nav-button');

    expect(roleButton).not.toBeNull();
    expect(roleButton?.textContent?.trim()).toBe('Gestión de usuarios');
    expect(roleButton?.getAttribute('href')).toBe('/admin/usuarios');
  });

  describe('estilos exclusivos de la app móvil', () => {
    const WEB_VIEWPORT = 'width=device-width, initial-scale=1, viewport-fit=cover';
    let viewport: HTMLMetaElement;

    beforeEach(() => {
      viewport = document.createElement('meta');
      viewport.name = 'viewport';
      viewport.content = WEB_VIEWPORT;
      document.head.appendChild(viewport);
    });

    afterEach(() => {
      document.documentElement.classList.remove('native-app');
      viewport.remove();
    });

    it('marca el documento con native-app cuando corre dentro de la app', () => {
      TestBed.overrideProvider(AppPlatform, { useValue: { isNativeApp: () => true } });

      TestBed.createComponent(App);

      expect(document.documentElement.classList).toContain('native-app');
      expect(startAlertNotifications).toHaveBeenCalledOnce();
      expect(startBackButton).toHaveBeenCalledOnce();
    });

    it('no marca el documento en el navegador, también en la web móvil', () => {
      TestBed.overrideProvider(AppPlatform, { useValue: { isNativeApp: () => false } });

      TestBed.createComponent(App);

      expect(document.documentElement.classList).not.toContain('native-app');
      expect(startAlertNotifications).not.toHaveBeenCalled();
      expect(startBackButton).not.toHaveBeenCalled();
    });

    it('en la app la página no se amplía con un doble toque', () => {
      TestBed.overrideProvider(AppPlatform, { useValue: { isNativeApp: () => true } });

      TestBed.createComponent(App);

      expect(viewport.content).toBe(`${WEB_VIEWPORT}, maximum-scale=1, user-scalable=no`);
    });

    it('en el navegador la página se sigue pudiendo ampliar', () => {
      TestBed.overrideProvider(AppPlatform, { useValue: { isNativeApp: () => false } });

      TestBed.createComponent(App);

      expect(viewport.content).toBe(WEB_VIEWPORT);
    });
  });
});
