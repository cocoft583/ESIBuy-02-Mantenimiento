package es.uclm.esibuy.security.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.OptionalLong;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import es.uclm.esibuy.users.model.User;
import es.uclm.esibuy.users.service.UserService;

/** Contains the business rules for configuring and using two-factor authentication. */
@Service
public class TwoFactorAuthenticationService {

    private static final int BACKUP_CODE_COUNT = 8;

    private final UserService userService;
    private final TotpService totpService;
    private final EncryptionService encryptionService;
    private final PasswordEncoder passwordEncoder;

    public TwoFactorAuthenticationService(
            UserService userService,
            TotpService totpService,
            EncryptionService encryptionService,
            PasswordEncoder passwordEncoder) {
        this.userService = userService;
        this.totpService = totpService;
        this.encryptionService = encryptionService;
        this.passwordEncoder = passwordEncoder;
    }

    /**
     * Generates the secret of a new authenticator app. With 2FA already enabled it stays pending
     * until {@link #enable} confirms it, so the current app keeps working in the meantime.
     */
    public SetupResult setup(String userId, String code) {
        User user = userService.findById(userId);
        boolean changingApp = user.isTotpEnabled();
        if (changingApp && !consumeTotp(user, code)) {
            return new SetupResult(Status.INVALID_CODE, null);
        }
        String secret = totpService.generateSecret();
        String encryptedSecret = encryptionService.encrypt(secret);
        if (changingApp) {
            user.setPendingTotpSecret(encryptedSecret);
        } else {
            user.setTotpSecret(encryptedSecret);
        }
        userService.save(user);
        return new SetupResult(Status.SUCCESS, secret);
    }

    /**
     * Verifies a TOTP or consumes a valid one-time backup code during login.
     * A TOTP is accepted once: a code from a period that was already used is rejected.
     */
    public boolean verifyLoginCode(User user, String code) {
        if (code == null || code.isBlank()) {
            return false;
        }

        if (consumeTotp(user, code)) {
            userService.save(user);
            return true;
        }

        String backupCode = code.trim();
        List<String> backupCodeHashes = user.getBackupCodeHashes();
        if (backupCodeHashes == null) {
            return false;
        }

        Optional<String> usedHash = backupCodeHashes.stream()
                .filter(hash -> passwordEncoder.matches(backupCode, hash))
                .findFirst();
        if (usedHash.isEmpty()) {
            return false;
        }

        // Cada código sirve una sola vez
        backupCodeHashes.remove(usedHash.get());
        userService.save(user);
        return true;
    }

    public EnableResult enable(String userId, String code) {
        User user = userService.findById(userId);
        String pendingSecret = user.getPendingTotpSecret();
        boolean newSecret = pendingSecret != null || !user.isTotpEnabled();
        String secret = pendingSecret != null ? pendingSecret : user.getTotpSecret();

        OptionalLong timeStep = findTimeStep(secret, code);
        // El último periodo usado es de la clave anterior: no limita a una clave nueva
        if (timeStep.isEmpty() || (!newSecret && timeStep.getAsLong() <= user.getTotpLastUsedStep())) {
            return new EnableResult(false, List.of());
        }

        List<String> backupCodes = totpService.generateBackupCodes(BACKUP_CODE_COUNT);
        user.setTotpLastUsedStep(timeStep.getAsLong());
        user.setTotpSecret(secret);
        user.setPendingTotpSecret(null);
        user.setTotpEnabled(true);
        user.setBackupCodeHashes(hash(backupCodes));
        userService.save(user);
        return new EnableResult(true, backupCodes);
    }

    public BackupCodesResult regenerateBackupCodes(String userId, String code) {
        User user = userService.findById(userId);
        if (!user.isTotpEnabled()) {
            return new BackupCodesResult(Status.TWO_FACTOR_DISABLED, List.of());
        }
        if (!consumeTotp(user, code)) {
            return new BackupCodesResult(Status.INVALID_CODE, List.of());
        }

        List<String> backupCodes = totpService.generateBackupCodes(BACKUP_CODE_COUNT);
        user.setBackupCodeHashes(hash(backupCodes));
        userService.save(user);
        return new BackupCodesResult(Status.SUCCESS, backupCodes);
    }

    public Status disable(String userId, String code) {
        User user = userService.findById(userId);
        if (!user.isTotpEnabled()) {
            return Status.TWO_FACTOR_DISABLED;
        }
        if (!consumeTotp(user, code)) {
            return Status.INVALID_CODE;
        }

        user.setTotpEnabled(false);
        user.setTotpSecret(null);
        user.setPendingTotpSecret(null);
        user.setBackupCodeHashes(new ArrayList<>());
        userService.save(user);
        return Status.SUCCESS;
    }

    private List<String> hash(List<String> rawCodes) {
        List<String> hashes = new ArrayList<>();
        for (String rawCode : rawCodes) {
            hashes.add(passwordEncoder.encode(rawCode));
        }
        return hashes;
    }

    /**
     * Accepts a code of the current app only once, whatever it is used for (HU10).
     * The caller saves the user.
     */
    private boolean consumeTotp(User user, String code) {
        OptionalLong timeStep = findTimeStep(user.getTotpSecret(), code);
        if (timeStep.isEmpty() || timeStep.getAsLong() <= user.getTotpLastUsedStep()) {
            return false;
        }
        user.setTotpLastUsedStep(timeStep.getAsLong());
        return true;
    }

    private OptionalLong findTimeStep(String encryptedSecret, String code) {
        if (code == null || code.isBlank() || encryptedSecret == null) {
            return OptionalLong.empty();
        }
        return totpService.findMatchingTimeStep(encryptionService.decrypt(encryptedSecret), code);
    }

    public enum Status {
        SUCCESS,
        TWO_FACTOR_DISABLED,
        INVALID_CODE
    }

    public record EnableResult(boolean enabled, List<String> backupCodes) { }

    public record BackupCodesResult(Status status, List<String> backupCodes) { }

    public record SetupResult(Status status, String secret) { }
}
