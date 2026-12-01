package es.uclm.esibuy.security.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Entrega el token CSRF a quien aún no lo tiene (por ejemplo, al abrir el login).
 * El token viaja en la cookie XSRF-TOKEN y en la cabecera X-CSRF-TOKEN, que pone
 * el CsrfCookieFilter de SecurityConfig en cada respuesta.
 */
@RestController
public class CsrfController {

    @GetMapping("/api/auth/csrf")
    public ResponseEntity<Void> csrf(CsrfToken csrfToken) {
        csrfToken.getToken();
        return ResponseEntity.noContent().build();
    }
}
