package es.uclm.esibuy.common.exception;

/**
 * La solicitud incumple una regla de negocio. Su mensaje se devuelve tal cual al cliente,
 * así que no debe contener detalles internos.
 */
public class BusinessRuleException extends RuntimeException {

    public BusinessRuleException(String message) {
        super(message);
    }

    public BusinessRuleException(String message, Throwable cause) {
        super(message, cause);
    }
}
