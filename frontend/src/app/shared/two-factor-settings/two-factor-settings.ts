import { ChangeDetectorRef, Component, EventEmitter, inject, Input, Output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EmailOtpSettingsComponent } from '../email-otp-settings/email-otp-settings';
import QRCode from 'qrcode';
import { TwoFactorService, TwoFactorSetupResponse, } from '../../core/services/two-factor.service';

/**
 * Apartado de la tarjeta donde se enseña el último mensaje: junto al botón que lo ha provocado,
 * para no tener que subir a buscarlo al principio de la tarjeta.
 */
export type TwoFactorMessageSection = 'setup' | 'qr' | 'enable' | 'status' | 'regenerate' | 'reconfigure' | 'disable';

type TwoFactorHttpError = {
    status?: number;
    error?: {
        message?: string;
        detail?: string;
        error?: string;
    };
};

@Component({
    selector: 'app-two-factor-settings',
    standalone: true,
    imports: [FormsModule, NgTemplateOutlet, EmailOtpSettingsComponent],
    templateUrl: './two-factor-settings.html',
    styleUrl: './two-factor-settings.css',
})
export class TwoFactorSettingsComponent {
    private readonly cdr = inject(ChangeDetectorRef);
    private readonly twoFactorService = inject(TwoFactorService);

    @Input()
    set enabled(value: boolean) {
        this.twoFactorEnabled = value;
    }

    @Output() enabledChange = new EventEmitter<boolean>();

    twoFactorEnabled = false;
    twoFactorSetup: TwoFactorSetupResponse | null = null;

    twoFactorCode = '';
    recoveryCode = '';
    reconfigureCode = '';
    backupCodes: string[] = [];

    twoFactorBusy = false;
    twoFactorError = '';
    twoFactorSuccess = '';
    messageSection: TwoFactorMessageSection = 'setup';

    qrImage = '';
    qrGenerating = false;
    copiedSecret = false;

    /**
     * Formatea el código para mostrarlo en grupos de tres dígitos.
     * Ejemplo: 123456 -> 123 456.
     */
    formatVerificationCode(value: string): string {
        const digits = (value ?? '')
            .replace(/\D/g, '')
            .slice(0, 6);

        return digits.length > 3
            ? `${digits.slice(0, 3)} ${digits.slice(3)}`
            : digits;
    }

    /**
     * Elimina los espacios para enviar los seis dígitos al servicio.
     */
    private getVerificationCode(value: string): string {
        return value.replace(/\s/g, '');
    }

    private isValidVerificationCode(code: string): boolean {
        return /^\d{6}$/.test(code);
    }

    /**
     * Inicia la configuración de la verificación en dos pasos.
     */
    setupTwoFactor(): void {
        this.startMessages('setup');
        this.requestTwoFactorSetup();
    }

    /**
     * Cambia la app de autenticación con el 2FA ya activo. El backend exige
     * antes un código válido de la app actual (HU08).
     */
    reconfigureTwoFactor(): void {
        this.startMessages('reconfigure');
        const code = this.getVerificationCode(this.reconfigureCode);

        if (!this.isValidVerificationCode(code)) {
            this.twoFactorError =
                'Introduce los seis dígitos de tu aplicación de autenticación.';
            return;
        }

        this.requestTwoFactorSetup(code);
    }

    private requestTwoFactorSetup(code?: string): void {
        this.clearMessages();
        this.twoFactorBusy = true;
        this.qrGenerating = true;
        this.twoFactorSetup = null;
        this.qrImage = '';

        this.cdr.detectChanges();

        const request = code
            ? this.twoFactorService.setup(code)
            : this.twoFactorService.setup();

        request.subscribe({
            next: (result) => {
                this.reconfigureCode = '';
                void this.processTwoFactorSetup(result);
            },
            error: (error: TwoFactorHttpError) => {
                console.error('[2FA] Error en la petición:', error);

                this.twoFactorError = this.twoFactorService.getErrorMessage(
                    error,
                    'No se ha podido iniciar la configuración de la verificación en dos pasos.',
                );

                this.twoFactorBusy = false;
                this.qrGenerating = false;
                this.cdr.detectChanges();
            },
        });
    }

    /**
     * Valida la respuesta del servidor y genera el código QR.
     */
    private async processTwoFactorSetup(
        result: TwoFactorSetupResponse,
    ): Promise<void> {
        if (!result?.qrUri || !result?.secret) {
            this.twoFactorError =
                'El servidor no ha devuelto los datos necesarios para configurar la verificación.';

            this.twoFactorBusy = false;
            this.qrGenerating = false;
            this.cdr.detectChanges();
            return;
        }

        this.twoFactorSetup = result;
        this.cdr.detectChanges();

        try {
            this.qrImage = await QRCode.toDataURL(result.qrUri, {
                errorCorrectionLevel: 'M',
                margin: 2,
                width: 240,
            });
        } catch (error: unknown) {
            console.error('[2FA] Error generando el QR:', error);

            this.messageSection = 'qr';
            this.twoFactorError =
                'No se ha podido generar el código QR. Puedes utilizar la clave manual.';
        } finally {
            this.qrGenerating = false;
            this.twoFactorBusy = false;
            this.cdr.detectChanges();

            console.log('[2FA] Estado final:', {
                setupDisponible: !!this.twoFactorSetup,
                qrDisponible: !!this.qrImage,
                generandoQR: this.qrGenerating,
                ocupado: this.twoFactorBusy,
            });
        }
    }

    /**
     * Activa la verificación en dos pasos tras validar el código.
     */
    enableTwoFactor(): void {
        this.startMessages('enable');
        const code = this.getVerificationCode(this.twoFactorCode);

        if (!this.isValidVerificationCode(code)) {
            this.twoFactorError =
                'Introduce los seis dígitos de tu aplicación de autenticación.';
            return;
        }

        this.clearMessages();
        this.twoFactorBusy = true;

        this.twoFactorService.enable(code).subscribe({
            next: (result) => {
                this.twoFactorEnabled = true;
                this.enabledChange.emit(true);
                this.backupCodes = result.backupCodes ?? [];
                this.twoFactorSetup = null;
                this.qrImage = '';
                this.qrGenerating = false;
                this.twoFactorCode = '';

                // El paso de confirmar desaparece: el mensaje va junto al estado «activada»
                this.messageSection = 'status';
                this.twoFactorSuccess =
                    result.message ??
                    'La verificación en dos pasos se ha activado correctamente.';

                this.twoFactorBusy = false;
                // La app no usa zone.js: sin esto la pantalla no se entera de la respuesta
                this.cdr.detectChanges();
            },
            error: (error: TwoFactorHttpError) => {
                console.error('[2FA] Error en la petición:', error);

                this.twoFactorError = this.twoFactorService.getErrorMessage(
                    error,
                    'No se ha podido activar la verificación en dos pasos.',
                );

                this.twoFactorBusy = false;
                this.cdr.detectChanges();
            },
        });
    }

    /**
     * Regenera los códigos de recuperación.
     */
    regenerateBackupCodes(): void {
        this.startMessages('regenerate');
        const code = this.getVerificationCode(this.recoveryCode);

        if (!this.isValidVerificationCode(code)) {
            this.twoFactorError =
                'Introduce los seis dígitos de tu aplicación de autenticación.';
            return;
        }

        this.clearMessages();
        this.twoFactorBusy = true;

        this.twoFactorService.regenerateBackupCodes(code).subscribe({
            next: (result) => {
                this.backupCodes = result.backupCodes ?? [];
                this.recoveryCode = '';

                this.twoFactorSuccess =
                    result.message ??
                    'Se han generado nuevos códigos de recuperación.';

                this.twoFactorBusy = false;
                this.cdr.detectChanges();
            },
            error: (error: TwoFactorHttpError) => {
                this.twoFactorError = this.twoFactorService.getErrorMessage(
                    error,
                    'No se han podido regenerar los códigos de recuperación.',
                );

                this.twoFactorBusy = false;
                this.cdr.detectChanges();
            },
        });
    }

    /**
     * Desactiva la verificación en dos pasos.
     */
    disableTwoFactor(): void {
        this.startMessages('disable');
        const code = this.getVerificationCode(this.twoFactorCode);

        if (!this.isValidVerificationCode(code)) {
            this.twoFactorError =
                'Introduce los seis dígitos de tu aplicación de autenticación.';
            return;
        }

        this.clearMessages();
        this.twoFactorBusy = true;

        this.twoFactorService.disable(code).subscribe({
            next: (result) => {
                this.twoFactorEnabled = false;
                this.enabledChange.emit(false);
                this.twoFactorSetup = null;
                this.qrImage = '';
                this.qrGenerating = false;
                this.backupCodes = [];
                this.twoFactorCode = '';
                this.recoveryCode = '';

                // El apartado de desactivar desaparece: el mensaje va junto a «Configurar verificación»
                this.messageSection = 'setup';
                this.twoFactorSuccess =
                    result.message ??
                    'La verificación en dos pasos se ha desactivado.';

                this.twoFactorBusy = false;
                this.cdr.detectChanges();
            },
            error: (error: TwoFactorHttpError) => {
                this.twoFactorError = this.twoFactorService.getErrorMessage(
                    error,
                    'No se ha podido desactivar la verificación en dos pasos.',
                );

                this.twoFactorBusy = false;
                this.cdr.detectChanges();
            },
        });
    }

    /**
     * Copia la clave secreta al portapapeles.
     */
    async copyTwoFactorSecret(): Promise<void> {
        if (!this.twoFactorSetup?.secret) {
            return;
        }

        this.startMessages('qr');

        try {
            await navigator.clipboard.writeText(
                this.twoFactorSetup.secret,
            );

            this.copiedSecret = true;
            this.twoFactorSuccess = 'Clave copiada al portapapeles.';
        } catch {
            this.twoFactorError =
                'No se ha podido copiar la clave. Puedes copiarla manualmente.';
        } finally {
            // Tras el await la pantalla no se refresca sola (la app no usa zone.js)
            this.cdr.detectChanges();
        }
    }

    /**
     * Descarga los códigos de recuperación en un archivo de texto.
     */
    downloadBackupCodes(): void {
        if (this.backupCodes.length === 0) {
            return;
        }

        const content = [
            'ESIBUY - Códigos de recuperación',
            '',
            'Guarda estos códigos en un lugar seguro.',
            'Cada código debe tratarse como una credencial secreta.',
            '',
            ...this.backupCodes,
            '',
        ].join('\n');

        const blob = new Blob([content], {
            type: 'text/plain;charset=utf-8',
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');

        link.href = url;
        link.download = 'esibuy-codigos-recuperacion.txt';
        link.click();

        URL.revokeObjectURL(url);
    }

    /**
     * Empieza una acción: los mensajes anteriores se borran y los nuevos salen en su apartado.
     */
    private startMessages(section: TwoFactorMessageSection): void {
        this.messageSection = section;
        this.clearMessages();
    }

    /**
     * Limpia los mensajes anteriores.
     */
    private clearMessages(): void {
        this.twoFactorError = '';
        this.twoFactorSuccess = '';
        this.copiedSecret = false;
    }
}
