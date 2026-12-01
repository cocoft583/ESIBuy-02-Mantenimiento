import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../../core/services/auth.service';
import { ProductsService } from '../../../core/services/products.service';
import { Register } from './register';

describe('Register', () => {
    let component: Register;
    let fixture: ComponentFixture<Register>;
    let registerClient: ReturnType<typeof vi.fn>;
    let registerSeller: ReturnType<typeof vi.fn>;
    let getCategories: ReturnType<typeof vi.fn>;
    let navigate: ReturnType<typeof vi.fn>;

    beforeEach(async () => {
        registerClient = vi.fn().mockReturnValue(of({}));
        registerSeller = vi.fn().mockReturnValue(of({}));
        getCategories = vi.fn().mockReturnValue(of([
            { id: 'category-1', name: 'Tecnología' },
        ]));
        navigate = vi.fn().mockResolvedValue(true);
        await TestBed.configureTestingModule({
            imports: [Register],
            providers: [
                { provide: Router, useValue: { navigate } },
                { provide: AuthService, useValue: { registerClient, registerSeller } },
                { provide: ProductsService, useValue: { getCategories } },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(Register);
        component = fixture.componentInstance;
        fixture.detectChanges();
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('shows password requirements before the user enters a password', () => {
        const rendered = fixture.nativeElement as HTMLElement;
        const requirements = Array.from(
            rendered.querySelectorAll<HTMLLIElement>('.password-requirements li')
        ).map((item) => {
            // Extraer solo el texto ignorando los SVGs ocultos
            return item.textContent?.trim();
        });

        expect(requirements).toEqual([
            'Mínimo de 12 caracteres',
            'Al menos una letra mayúscula',
            'Al menos una letra minúscula',
            'Al menos un número',
            'Al menos un carácter especial',
        ]);
    });

    it('allows selecting Premium and then Standard again', () => {
        const premium = fixture.nativeElement.querySelector('#customerTypePremium') as HTMLInputElement;
        const standard = fixture.nativeElement.querySelector('#customerTypeStandard') as HTMLInputElement;

        premium.click();
        fixture.detectChanges();
        expect(component.form.get('customerType')?.value).toBe('PREMIUM');

        standard.click();
        fixture.detectChanges();
        expect(component.form.get('customerType')?.value).toBe('STANDARD');
    });

    it('sends the selected customer type in the client registration payload', () => {
        component.form.patchValue({
            firstName: 'Celia',
            lastName: 'López',
            birthDate: '1990-01-01',
            nationalId: '12839102H',
            email: 'celia@example.com',
            phone: '232313412',
            customerType: 'PREMIUM',
            password: 'Password123!',
            repeatedPassword: 'Password123!',
        });

        component.onSubmit();

        expect(registerClient).toHaveBeenCalledWith(expect.objectContaining({
            customerType: 'PREMIUM',
        }));
    });

    it.each(['asdasdas', '1234567Z', '123456789', '12345678ZZ', 'ABCDEFGHZ', '12345678-Z'])(
        'no registra al cliente si el DNI "%s" no tiene 8 números y una letra',
        (nationalId) => {
            component.form.setValue({
                firstName: 'Celia',
                lastName: 'López',
                birthDate: '1990-01-01',
                nationalId,
                email: 'celia@example.com',
                phone: '232313412',
                customerType: 'STANDARD',
                password: 'Password123!',
                repeatedPassword: 'Password123!',
            });

            component.onSubmit();
            fixture.detectChanges();

            expect(registerClient).not.toHaveBeenCalled();
            expect(fixture.nativeElement.querySelector('#nationalId-error')?.textContent)
                .toContain('El DNI debe tener 8 números y una letra');
        },
    );

    it('limita el DNI del cliente a 9 caracteres en el campo', () => {
        const input = fixture.nativeElement.querySelector('#nationalId') as HTMLInputElement;

        expect(input.getAttribute('maxlength')).toBe('9');
    });

    it.each(['asdasdas', '1234567Z', '123456789', '12345678ZZ', 'ABCDEFGHZ', '12345678-Z'])(
        'no registra al vendedor si el DNI "%s" no tiene 8 números y una letra',
        (nationalId) => {
            fixture.nativeElement.querySelectorAll('.role-selector button')[1].click();
            fixture.detectChanges();
            component.form.setValue({
                firstName: 'Celia',
                lastName: 'López',
                defaultCategory: 'Tecnología',
                businessName: 'Comercial AC',
                nationalId,
                email: 'celia@example.com',
                phone: '232313412',
                password: 'Password123!',
                repeatedPassword: 'Password123!',
            });

            component.onSubmit();
            fixture.detectChanges();

            expect(registerSeller).not.toHaveBeenCalled();
            expect(fixture.nativeElement.querySelector('#sellerNationalId-error')?.textContent)
                .toContain('El DNI debe tener 8 números y una letra');
        },
    );

    it('limita el DNI del vendedor a 9 caracteres en el campo', () => {
        fixture.nativeElement.querySelectorAll('.role-selector button')[1].click();
        fixture.detectChanges();
        const input = fixture.nativeElement.querySelector('#sellerNationalId') as HTMLInputElement;

        expect(input.getAttribute('maxlength')).toBe('9');
    });

    it('places the Other category last in the seller registration options', async () => {
        getCategories.mockReturnValue(of([
            { id: 'other', name: 'Otros' },
            { id: 'fashion', name: 'Moda' },
            { id: 'home', name: 'Hogar' },
        ]));
        const categoryFixture = TestBed.createComponent(Register);
        categoryFixture.detectChanges();
        categoryFixture.nativeElement.querySelectorAll('.role-selector button')[1].click();
        categoryFixture.detectChanges();
        await categoryFixture.whenStable();

        const rendered = categoryFixture.nativeElement as HTMLElement;
        const options = Array.from(
            rendered.querySelectorAll<HTMLOptionElement>('#defaultCategory option')
        );

        expect(options.map((option) => option.textContent?.trim())).toEqual(['Moda', 'Hogar', 'Otros']);
        expect(categoryFixture.componentInstance.form.controls['defaultCategory'].value).toBe('Moda');
        categoryFixture.destroy();
    });

    it('asks for confirmation before cancelling registration and returning home', async () => {
        component.cancelRegistration();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(component.showCancelConfirmation).toBe(true);
        const dialog = fixture.nativeElement.querySelector('.register-dialog');
        expect(dialog).not.toBeNull();
        expect(dialog.textContent).toContain('¿Cancelar el registro?');

        component.confirmCancelRegistration();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(component.showCancelConfirmation).toBe(false);
        expect(navigate).toHaveBeenCalledWith(['/login'], { state: { registrationCancelled: true } });
    });

    it('stays on the registration page when cancellation is declined', async () => {
        component.cancelRegistration();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(component.showCancelConfirmation).toBe(true);

        component.dismissCancelConfirmation();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(component.showCancelConfirmation).toBe(false);
        expect(navigate).not.toHaveBeenCalled();
    });

    it('shows the minimum-length errors that block a seller registration', () => {
        fixture.nativeElement.querySelectorAll('.role-selector button')[1].click();
        fixture.detectChanges();
        component.form.setValue({
            firstName: 'c',
            lastName: 'n',
            defaultCategory: 'Tecnología',
            businessName: 'c',
            nationalId: '12839102H',
            email: 'c@c.com',
            phone: '232313412',
            password: 'Password123!',
            repeatedPassword: 'Password123!',
        });

        component.onSubmit();
        fixture.detectChanges();

        expect(registerSeller).not.toHaveBeenCalled();
        expect(component.form.invalid).toBe(true);
        expect(fixture.nativeElement.textContent).toContain('El nombre debe tener al menos 2 caracteres');
        expect(fixture.nativeElement.textContent).toContain('Los apellidos deben tener al menos 2 caracteres');
        expect(fixture.nativeElement.textContent).toContain('El nombre comercial debe tener al menos 2 caracteres');
    });

    it('sends the selected database category name when the seller form is valid', () => {
        fixture.nativeElement.querySelectorAll('.role-selector button')[1].click();
        fixture.detectChanges();
        component.form.setValue({
            firstName: 'Celia',
            lastName: 'López',
            defaultCategory: 'Tecnología',
            businessName: 'Comercial AC',
            nationalId: '12839102H',
            email: 'celia@example.com',
            phone: '232313412',
            password: 'Password123!',
            repeatedPassword: 'Password123!',
        });
        vi.spyOn(window, 'alert').mockImplementation(() => undefined);

        component.onSubmit();

        expect(registerSeller).toHaveBeenCalledWith(expect.objectContaining({
            firstName: 'Celia',
            lastName: 'López',
            defaultCategory: 'Tecnología',
            businessName: 'Comercial AC',
        }));
    });

    it('informs the user when the email is already registered', () => {
        registerSeller.mockReturnValue(throwError(() => new HttpErrorResponse({
            status: 409,
            error: { message: 'Ya existe un usuario con ese email' },
        })));
        fixture.nativeElement.querySelectorAll('.role-selector button')[1].click();
        fixture.detectChanges();
        component.form.setValue({
            firstName: 'Celia',
            lastName: 'López',
            defaultCategory: 'Tecnología',
            businessName: 'Comercial AC',
            nationalId: '12839102H',
            email: 'celia@example.com',
            phone: '232313412',
            password: 'Password123!',
            repeatedPassword: 'Password123!',
        });

        component.onSubmit();
        fixture.detectChanges();

        expect(component.serverError).toBe('Ya existe un usuario con ese email');
        expect(fixture.nativeElement.querySelector('[role="alert"]').textContent)
            .toContain('Ya existe un usuario con ese email');
    });

    it('shows the compromised-password response and stops loading', () => {
        registerClient.mockReturnValue(throwError(() => new HttpErrorResponse({
            status: 400,
            error: { message: 'La contraseña elegida aparece en filtraciones conocidas. Elige otra contraseña.' },
        })));

        component.form.setValue({
            firstName: 'Celia',
            lastName: 'López',
            birthDate: '1990-01-01',
            nationalId: '12839102H',
            email: 'celia@example.com',
            phone: '232313412',
            customerType: 'STANDARD',
            password: 'Password123!',
            repeatedPassword: 'Password123!',
        });

        component.onSubmit();
        fixture.detectChanges();

        expect(component.serverError).toContain('filtraciones conocidas');
        expect(component.loading).toBe(false);
        const alert = fixture.nativeElement.querySelector('#password-server-error');
        expect(alert).not.toBeNull();
        expect(alert.textContent)
            .toContain('filtraciones conocidas');
    });

    it.each([
        {
            status: 400,
            message: 'La contraseña elegida aparece en filtraciones conocidas. Elige otra contraseña.',
        },
        {
            status: 503,
            message: 'No se ha podido comprobar la seguridad de la contraseña. Inténtalo de nuevo más tarde.',
        },
    ])('muestra el mensaje del servidor cuando el registro devuelve HTTP $status', ({ status, message }) => {
        registerSeller.mockReturnValue(
            throwError(() => new HttpErrorResponse({
                status,
                error: { message },
            })),
        );

        // Seleccionar el registro como vendedor.
        fixture.nativeElement.querySelectorAll('.role-selector button')[1].click();
        fixture.detectChanges();

        component.form.setValue({
            firstName: 'Celia',
            lastName: 'López',
            defaultCategory: 'Tecnología',
            businessName: 'Comercial AC',
            nationalId: '12839102H',
            email: 'celia@example.com',
            phone: '232313412',
            password: 'Password123!',
            repeatedPassword: 'Password123!',
        });

        component.onSubmit();
        fixture.detectChanges();

        const alert = fixture.nativeElement.querySelector('[role="alert"]');

        expect(component.serverError).toBe(message);
        expect(alert).not.toBeNull();
        expect(alert.textContent).toContain(message);
        expect(component.registrationSuccess).toBe(false);
        expect(component.loading).toBe(false);
    });

    it('scrolls to the server error banner after rendering it', () => {
        vi.useFakeTimers();
        registerSeller.mockReturnValue(
            throwError(() => new HttpErrorResponse({
                status: 409,
                error: { message: 'Ya existe un usuario con ese email' },
            })),
        );

        fixture.nativeElement.querySelectorAll('.role-selector button')[1].click();
        fixture.detectChanges();
        component.form.setValue({
            firstName: 'Celia',
            lastName: 'López',
            defaultCategory: 'Tecnología',
            businessName: 'Comercial AC',
            nationalId: '12839102H',
            email: 'celia@example.com',
            phone: '232313412',
            password: 'Password123!',
            repeatedPassword: 'Password123!',
        });

        component.onSubmit();
        fixture.detectChanges();

        const banner = fixture.nativeElement.querySelector('.server-error-banner') as HTMLElement;
        const scrollIntoView = vi.fn();
        banner.scrollIntoView = scrollIntoView;
        vi.runAllTimers();

        expect(scrollIntoView).toHaveBeenCalledWith({
            behavior: 'smooth',
            block: 'center',
        });
        vi.useRealTimers();
    });
});
