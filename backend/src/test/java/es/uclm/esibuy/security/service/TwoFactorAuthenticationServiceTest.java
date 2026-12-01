package es.uclm.esibuy.security.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.List;
import java.util.OptionalLong;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import es.uclm.esibuy.users.model.User;
import es.uclm.esibuy.users.model.UserRole;
import es.uclm.esibuy.users.service.UserService;

class TwoFactorAuthenticationServiceTest {

    private final UserService userService = mock(UserService.class);
    private final TotpService totpService = mock(TotpService.class);
    private final EncryptionService encryptionService = mock(EncryptionService.class);
    // BCrypt real con coste bajo: los tests comprueban de verdad que se guarda el hash
    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);

    private final TwoFactorAuthenticationService service = new TwoFactorAuthenticationService(
            userService, totpService, encryptionService, passwordEncoder);

    private User user;

    @BeforeEach
    void setUp() {
        user = mock(User.class);
        when(userService.findById("user-1")).thenReturn(user);
    }

    @Test
    void setupGeneratesEncryptsAndPersistsSecret() {
        when(user.isTotpEnabled()).thenReturn(false);
        when(totpService.generateSecret()).thenReturn("raw-secret");
        when(encryptionService.encrypt("raw-secret")).thenReturn("encrypted-secret");

        TwoFactorAuthenticationService.SetupResult result = service.setup("user-1", null);

        assertEquals(TwoFactorAuthenticationService.Status.SUCCESS, result.status());
        assertEquals("raw-secret", result.secret());
        verify(user).setTotpSecret("encrypted-secret");
        verify(userService).save(user);
    }

    // HU08: con el 2FA activo, cambiar la app de autenticación pide un código válido
    @Test
    void rejectsReconfigurationWithoutCodeWhenTwoFactorIsEnabled() {
        when(user.isTotpEnabled()).thenReturn(true);

        TwoFactorAuthenticationService.SetupResult nullCodeResult = service.setup("user-1", null);
        TwoFactorAuthenticationService.SetupResult blankCodeResult = service.setup("user-1", "  ");

        assertEquals(TwoFactorAuthenticationService.Status.INVALID_CODE, nullCodeResult.status());
        assertEquals(TwoFactorAuthenticationService.Status.INVALID_CODE, blankCodeResult.status());
        assertNull(nullCodeResult.secret());
        assertNull(blankCodeResult.secret());

        verify(totpService, never()).generateSecret();
        verify(user, never()).setTotpSecret(anyString());
        verify(userService, never()).save(user);
    }

    @Test
    void rejectsReconfigurationWithInvalidCodeWhenTwoFactorIsEnabled() {
        when(user.isTotpEnabled()).thenReturn(true);
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "000000")).thenReturn(OptionalLong.empty());

        TwoFactorAuthenticationService.SetupResult result = service.setup("user-1", "000000");

        assertEquals(TwoFactorAuthenticationService.Status.INVALID_CODE, result.status());
        assertNull(result.secret());

        verify(totpService, never()).generateSecret();
        verify(user, never()).setTotpSecret(anyString());
        verify(userService, never()).save(user);
    }

    @Test
    void reconfiguresWithValidCodeWhenTwoFactorIsEnabled() {
        when(user.isTotpEnabled()).thenReturn(true);
        prepareSecret("old-secret");
        when(totpService.findMatchingTimeStep("old-secret", "123456")).thenReturn(OptionalLong.of(100));
        when(totpService.generateSecret()).thenReturn("new-secret");
        when(encryptionService.encrypt("new-secret")).thenReturn("encrypted-new-secret");

        TwoFactorAuthenticationService.SetupResult result = service.setup("user-1", "123456");

        assertEquals(TwoFactorAuthenticationService.Status.SUCCESS, result.status());
        assertEquals("new-secret", result.secret());
        verify(user).setPendingTotpSecret("encrypted-new-secret");
        verify(user, never()).setTotpSecret(anyString());
        verify(userService).save(user);
    }

    @Test
    void consumesAndPersistsBackupCodeAfterValidFallback() {
        List<String> backupCodes = hashed("12345678");
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "12345678")).thenReturn(OptionalLong.empty());
        when(user.getBackupCodeHashes()).thenReturn(backupCodes);

        assertTrue(service.verifyLoginCode(user, " 12345678 "));

        assertTrue(backupCodes.isEmpty());
        verify(userService).save(user);
    }

    @Test
    void doesNotConsumeBackupCodeWhenTotpIsValid() {
        List<String> backupCodes = hashed("12345678");
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "654321")).thenReturn(OptionalLong.of(100));
        when(user.getBackupCodeHashes()).thenReturn(backupCodes);

        assertTrue(service.verifyLoginCode(user, "654321"));

        assertFalse(backupCodes.isEmpty());
        verify(user).setTotpLastUsedStep(100);
        verify(userService).save(user);
    }

    @Test
    @DisplayName("HU10-CP06: un código TOTP ya usado no deja entrar otra vez")
    void rejectsTotpFromAlreadyUsedTimeStep() {
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "654321")).thenReturn(OptionalLong.of(100));
        when(user.getTotpLastUsedStep()).thenReturn(100L);
        when(user.getBackupCodeHashes()).thenReturn(hashed("12345678"));

        assertFalse(service.verifyLoginCode(user, "654321"));

        verify(user, never()).setTotpLastUsedStep(org.mockito.ArgumentMatchers.anyLong());
        verify(userService, never()).save(user);
    }

    @Test
    @DisplayName("HU10-CP07: un código TOTP de un periodo anterior al último usado se rechaza")
    void rejectsTotpFromOlderTimeStepThanTheLastUsed() {
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "654321")).thenReturn(OptionalLong.of(99));
        when(user.getTotpLastUsedStep()).thenReturn(100L);

        assertFalse(service.verifyLoginCode(user, "654321"));

        verify(userService, never()).save(user);
    }

    @Test
    @DisplayName("HU10-CP08: un código TOTP de un periodo posterior al último usado se acepta y se guarda")
    void acceptsTotpFromNewerTimeStepAndPersistsIt() {
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "654321")).thenReturn(OptionalLong.of(101));
        when(user.getTotpLastUsedStep()).thenReturn(100L);

        assertTrue(service.verifyLoginCode(user, "654321"));

        verify(user).setTotpLastUsedStep(101L);
        verify(userService).save(user);
    }

    @Test
    @DisplayName("HU10-CP09: un código TOTP repetido no consume los códigos de respaldo")
    void reusedTotpDoesNotConsumeBackupCodes() {
        List<String> backupCodes = hashed("12345678");
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "654321")).thenReturn(OptionalLong.of(100));
        when(user.getTotpLastUsedStep()).thenReturn(100L);
        when(user.getBackupCodeHashes()).thenReturn(backupCodes);

        assertFalse(service.verifyLoginCode(user, "654321"));

        assertFalse(backupCodes.isEmpty());
    }

    @Test
    void rejectsNullOrBlankLoginCode() {
        assertFalse(service.verifyLoginCode(user, null));
        assertFalse(service.verifyLoginCode(user, "   "));

        verify(encryptionService, never()).decrypt(org.mockito.ArgumentMatchers.any());
        verify(userService, never()).save(user);
    }

    @Test
    void rejectsUnknownBackupCodeWithoutPersisting() {
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "000000")).thenReturn(OptionalLong.empty());
        when(user.getBackupCodeHashes()).thenReturn(hashed("12345678"));

        assertFalse(service.verifyLoginCode(user, "000000"));

        verify(userService, never()).save(user);
    }

    @Test
    void rejectsBackupCodeWhenBackupCodeListIsNull() {
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "000000")).thenReturn(OptionalLong.empty());
        when(user.getBackupCodeHashes()).thenReturn(null);

        assertFalse(service.verifyLoginCode(user, "000000"));

        verify(userService, never()).save(user);
    }

    @Test
    void enablesTwoFactorAndGeneratesEightBackupCodes() {
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "123456")).thenReturn(OptionalLong.of(100));

        List<String> generatedCodes = List.of(
                "11111111", "22222222", "33333333", "44444444",
                "55555555", "66666666", "77777777", "88888888");

        when(totpService.generateBackupCodes(8)).thenReturn(generatedCodes);

        TwoFactorAuthenticationService.EnableResult result = service.enable("user-1", "123456");

        assertTrue(result.enabled());
        assertEquals(generatedCodes, result.backupCodes());

        verify(user).setTotpEnabled(true);
        assertStoresOnlyHashes(generatedCodes);
        verify(userService).save(user);
    }

    @Test
    void doesNotEnableTwoFactorWhenCodeIsInvalid() {
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "000000")).thenReturn(OptionalLong.empty());

        TwoFactorAuthenticationService.EnableResult result = service.enable("user-1", "000000");

        assertFalse(result.enabled());
        assertTrue(result.backupCodes().isEmpty());

        verify(totpService, never()).generateBackupCodes(8);
        verify(userService, never()).save(user);
    }

    @Test
    void doesNotEnableTwoFactorWhenCodeIsBlank() {
        TwoFactorAuthenticationService.EnableResult result = service.enable("user-1", " ");

        assertFalse(result.enabled());
        assertTrue(result.backupCodes().isEmpty());

        verify(encryptionService, never()).decrypt(org.mockito.ArgumentMatchers.any());
        verify(userService, never()).save(user);
    }

    @Test
    void doesNotEnableTwoFactorWhenSecretIsNull() {
        when(user.getTotpSecret()).thenReturn(null);

        TwoFactorAuthenticationService.EnableResult result = service.enable("user-1", "123456");

        assertFalse(result.enabled());
        verify(encryptionService, never()).decrypt(org.mockito.ArgumentMatchers.any());
        verify(userService, never()).save(user);
    }

    @Test
    void returnsDisabledWhenRegeneratingCodesWithoutTwoFactor() {
        when(user.isTotpEnabled()).thenReturn(false);

        TwoFactorAuthenticationService.BackupCodesResult result = service.regenerateBackupCodes("user-1", "123456");

        assertEquals(
                TwoFactorAuthenticationService.Status.TWO_FACTOR_DISABLED,
                result.status());
        assertTrue(result.backupCodes().isEmpty());

        verify(totpService, never()).generateBackupCodes(8);
        verify(userService, never()).save(user);
    }

    @Test
    void regeneratesBackupCodesWhenCodeIsValid() {
        when(user.isTotpEnabled()).thenReturn(true);
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "123456")).thenReturn(OptionalLong.of(100));

        List<String> generatedCodes = List.of(
                "11111111", "22222222", "33333333", "44444444",
                "55555555", "66666666", "77777777", "88888888");
        when(totpService.generateBackupCodes(8)).thenReturn(generatedCodes);

        TwoFactorAuthenticationService.BackupCodesResult result = service.regenerateBackupCodes("user-1", "123456");

        assertEquals(TwoFactorAuthenticationService.Status.SUCCESS, result.status());
        assertEquals(generatedCodes, result.backupCodes());

        assertStoresOnlyHashes(generatedCodes);
        verify(userService).save(user);
    }

    // HU08: antes se regeneraban sin código si no llegaba ninguno; ahora el código es obligatorio
    @Test
    void rejectsRegenerationWhenCodeIsNullOrBlank() {
        when(user.isTotpEnabled()).thenReturn(true);

        TwoFactorAuthenticationService.BackupCodesResult nullCodeResult = service.regenerateBackupCodes("user-1", null);
        TwoFactorAuthenticationService.BackupCodesResult blankCodeResult = service.regenerateBackupCodes("user-1",
                "  ");

        assertEquals(TwoFactorAuthenticationService.Status.INVALID_CODE, nullCodeResult.status());
        assertEquals(TwoFactorAuthenticationService.Status.INVALID_CODE, blankCodeResult.status());
        assertTrue(nullCodeResult.backupCodes().isEmpty());
        assertTrue(blankCodeResult.backupCodes().isEmpty());

        verify(totpService, never()).generateBackupCodes(8);
        verify(userService, never()).save(user);
    }

    @Test
    void rejectsRegenerationWhenProvidedCodeIsInvalid() {
        when(user.isTotpEnabled()).thenReturn(true);
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "000000")).thenReturn(OptionalLong.empty());

        TwoFactorAuthenticationService.BackupCodesResult result = service.regenerateBackupCodes("user-1", "000000");

        assertEquals(
                TwoFactorAuthenticationService.Status.INVALID_CODE,
                result.status());
        assertTrue(result.backupCodes().isEmpty());

        verify(totpService, never()).generateBackupCodes(8);
        verify(userService, never()).save(user);
    }

    @Test
    void returnsDisabledWhenDisablingAlreadyDisabledTwoFactor() {
        when(user.isTotpEnabled()).thenReturn(false);

        TwoFactorAuthenticationService.Status result = service.disable("user-1", "123456");

        assertEquals(
                TwoFactorAuthenticationService.Status.TWO_FACTOR_DISABLED,
                result);

        verify(userService, never()).save(user);
    }

    @Test
    void rejectsDisablingWhenCodeIsInvalid() {
        when(user.isTotpEnabled()).thenReturn(true);
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "000000")).thenReturn(OptionalLong.empty());

        TwoFactorAuthenticationService.Status result = service.disable("user-1", "000000");

        assertEquals(
                TwoFactorAuthenticationService.Status.INVALID_CODE,
                result);

        verify(user, never()).setTotpEnabled(false);
        verify(userService, never()).save(user);
    }

    @Test
    void disablesTwoFactorAndClearsSecretAndBackupCodes() {
        when(user.isTotpEnabled()).thenReturn(true);
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "123456")).thenReturn(OptionalLong.of(100));

        TwoFactorAuthenticationService.Status result = service.disable("user-1", "123456");

        assertEquals(TwoFactorAuthenticationService.Status.SUCCESS, result);

        verify(user).setTotpEnabled(false);
        verify(user).setTotpSecret(null);
        verify(user).setBackupCodeHashes(anyList());
        verify(userService).save(user);
    }

    @Test
    void rejectsDisablingWithBlankCode() {
        when(user.isTotpEnabled()).thenReturn(true);

        TwoFactorAuthenticationService.Status result = service.disable("user-1", " ");

        assertEquals(
                TwoFactorAuthenticationService.Status.INVALID_CODE,
                result);

        verify(encryptionService, never()).decrypt(org.mockito.ArgumentMatchers.any());
        verify(userService, never()).save(user);
    }

    // HU09: un código de respaldo sirve una sola vez
    @Test
    void rejectsBackupCodeThatWasAlreadyUsed() {
        List<String> backupCodes = hashed("12345678", "87654321");
        prepareSecret("raw-secret");
        when(totpService.findMatchingTimeStep("raw-secret", "12345678")).thenReturn(OptionalLong.empty());
        when(user.getBackupCodeHashes()).thenReturn(backupCodes);

        assertTrue(service.verifyLoginCode(user, "12345678"));
        assertFalse(service.verifyLoginCode(user, "12345678"));

        assertEquals(1, backupCodes.size());
        assertTrue(passwordEncoder.matches("87654321", backupCodes.get(0)));
    }

    @Test
    @DisplayName("HU08: la app antigua sigue sirviendo hasta que se confirma la nueva")
    void oldAppKeepsWorkingUntilTheNewOneIsConfirmed() {
        User real = userChangingApp();

        assertEquals("encrypted-old", real.getTotpSecret());
        assertTrue(service.verifyLoginCode(real, "222222"));
        assertEquals("encrypted-new", real.getPendingTotpSecret());
    }

    @Test
    @DisplayName("HU08: al confirmar la app nueva deja de valer la antigua")
    void confirmingTheNewAppReplacesTheOldSecret() {
        User real = userChangingApp();

        assertTrue(service.enable("user-1", "999999").enabled());

        assertEquals("encrypted-new", real.getTotpSecret());
        assertNull(real.getPendingTotpSecret());
        assertFalse(service.verifyLoginCode(real, "222222"));
    }

    @Test
    @DisplayName("HU08: un código de la app antigua no confirma la nueva ni cambia nada")
    void oldAppCodeDoesNotConfirmTheNewApp() {
        User real = userChangingApp();

        assertFalse(service.enable("user-1", "222222").enabled());

        assertEquals("encrypted-old", real.getTotpSecret());
        assertEquals("encrypted-new", real.getPendingTotpSecret());
    }

    @Test
    @DisplayName("HU08: al desactivar el 2FA se descarta también la app nueva sin confirmar")
    void disablingDiscardsThePendingSecret() {
        User real = userChangingApp();

        assertEquals(TwoFactorAuthenticationService.Status.SUCCESS, service.disable("user-1", "222222"));

        assertNull(real.getTotpSecret());
        assertNull(real.getPendingTotpSecret());
    }

    @Test
    @DisplayName("HU10: el código de login no vale para cambiar la app, regenerar códigos, desactivar ni reactivar")
    void codeUsedInLoginIsRejectedEverywhereElse() {
        User real = userWithOldApp();
        assertTrue(service.verifyLoginCode(real, "111111"));

        assertEquals(TwoFactorAuthenticationService.Status.INVALID_CODE, service.setup("user-1", "111111").status());
        assertEquals(TwoFactorAuthenticationService.Status.INVALID_CODE,
                service.regenerateBackupCodes("user-1", "111111").status());
        assertEquals(TwoFactorAuthenticationService.Status.INVALID_CODE, service.disable("user-1", "111111"));
        assertFalse(service.enable("user-1", "111111").enabled());
        assertTrue(real.isTotpEnabled());
    }

    @Test
    @DisplayName("HU10: el código usado para cambiar la app o regenerar códigos no deja entrar")
    void codeUsedInSettingsDoesNotLogIn() {
        User real = userWithOldApp();
        assertEquals(TwoFactorAuthenticationService.Status.SUCCESS,
                service.regenerateBackupCodes("user-1", "111111").status());
        assertFalse(service.verifyLoginCode(real, "111111"));

        assertEquals(TwoFactorAuthenticationService.Status.SUCCESS, service.setup("user-1", "222222").status());
        assertFalse(service.verifyLoginCode(real, "222222"));
    }

    @Test
    @DisplayName("HU10: el código que confirma la app nueva no deja entrar")
    void codeUsedToConfirmTheNewAppDoesNotLogIn() {
        User real = userChangingApp();

        assertTrue(service.enable("user-1", "999999").enabled());

        assertFalse(service.verifyLoginCode(real, "999999"));
    }

    /** 2FA activo con la app antigua: 111111 es de un periodo y 222222 del siguiente. */
    private User userWithOldApp() {
        User real = new User("client@example.com", "Test", "User", UserRole.CLIENT);
        real.setTotpEnabled(true);
        real.setTotpSecret("encrypted-old");
        when(userService.findById("user-1")).thenReturn(real);
        when(encryptionService.decrypt("encrypted-old")).thenReturn("old");
        when(encryptionService.decrypt("encrypted-new")).thenReturn("new");
        when(encryptionService.encrypt("new")).thenReturn("encrypted-new");
        when(totpService.generateSecret()).thenReturn("new");
        when(totpService.generateBackupCodes(8)).thenReturn(List.of("12345678"));
        when(totpService.findMatchingTimeStep("old", "111111")).thenReturn(OptionalLong.of(100));
        when(totpService.findMatchingTimeStep("old", "222222")).thenReturn(OptionalLong.of(101));
        when(totpService.findMatchingTimeStep("new", "999999")).thenReturn(OptionalLong.of(100));
        return real;
    }

    private User userChangingApp() {
        User real = userWithOldApp();
        assertEquals(TwoFactorAuthenticationService.Status.SUCCESS, service.setup("user-1", "111111").status());
        return real;
    }

    private List<String> hashed(String... rawCodes) {
        List<String> hashes = new ArrayList<>();
        for (String rawCode : rawCodes) {
            hashes.add(passwordEncoder.encode(rawCode));
        }
        return hashes;
    }

    @SuppressWarnings("unchecked")
    private void assertStoresOnlyHashes(List<String> rawCodes) {
        ArgumentCaptor<List<String>> stored = ArgumentCaptor.forClass(List.class);
        verify(user).setBackupCodeHashes(stored.capture());
        assertEquals(rawCodes.size(), stored.getValue().size());
        for (int i = 0; i < rawCodes.size(); i++) {
            assertNotEquals(rawCodes.get(i), stored.getValue().get(i));
            assertTrue(passwordEncoder.matches(rawCodes.get(i), stored.getValue().get(i)));
        }
    }

    private void prepareSecret(String rawSecret) {
        when(user.getTotpSecret()).thenReturn("encrypted-secret");
        when(encryptionService.decrypt("encrypted-secret")).thenReturn(rawSecret);
    }
}