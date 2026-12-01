package es.uclm.esibuy.security.filter;

/** Motivo por el que se cierra una sesión abierta; la web lo enseña al usuario. */
enum SessionRevocationReason {
    DELETED,
    BLOCKED,
    DEACTIVATED,
    /** Cambio de rol o sesiones cerradas por otro motivo, como restablecer la contraseña. */
    OTHER
}
