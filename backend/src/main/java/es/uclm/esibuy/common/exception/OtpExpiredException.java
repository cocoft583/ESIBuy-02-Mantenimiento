package es.uclm.esibuy.common.exception;

/** El código ha caducado o ha agotado sus intentos: hay que pedir otro desde el principio (HU06). */
public class OtpExpiredException extends InvalidOtpException {

    public static final String CODE = "OTP_EXPIRED";

    public OtpExpiredException() {
        super("El código de verificación ha caducado. Vuelve a iniciar sesión para recibir otro");
    }
}
