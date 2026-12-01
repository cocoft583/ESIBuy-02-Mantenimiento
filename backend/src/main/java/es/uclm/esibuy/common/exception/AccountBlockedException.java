package es.uclm.esibuy.common.exception;

/**
 * La contraseña es correcta pero un administrador ha bloqueado la cuenta.
 * No hereda de {@link InvalidCredentialsException} para que no cuente como intento fallido.
 */
public class AccountBlockedException extends RuntimeException {

    public static final String CODE = "ACCOUNT_BLOCKED";

    public AccountBlockedException() {
        super("Tu cuenta está bloqueada. Contacta con un administrador");
    }
}
