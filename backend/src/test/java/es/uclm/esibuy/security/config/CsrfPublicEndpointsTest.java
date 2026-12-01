package es.uclm.esibuy.security.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import es.uclm.esibuy.security.controller.CsrfController;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/**
 * Los endpoints públicos que cambian estado (login, OTP, registro y restablecer
 * contraseña) también exigen el token CSRF (Sonar java:S4502). El frontend lo
 * obtiene antes con {@code GET /api/auth/csrf}.
 */
@WebMvcTest(CsrfController.class)
@Import(SecurityConfig.class)
class CsrfPublicEndpointsTest {

    private static final String CSRF_HEADER = "X-CSRF-TOKEN";

    @Autowired
    private MockMvc mockMvc;

    @Test
    void anAnonymousVisitorCanGetTheCsrfToken() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isNoContent())
                .andExpect(header().exists(CSRF_HEADER))
                .andReturn();

        assertThat(result.getResponse().getCookie("XSRF-TOKEN")).isNotNull();
    }

    @Test
    void theCsrfCookieIsNotReadableFromJavascript() throws Exception {
        // El frontend toma el token de la cabecera X-CSRF-TOKEN; la cookie no tiene por qué leerse (Sonar java:S3330)
        Cookie cookie = mockMvc.perform(get("/api/auth/csrf"))
                .andReturn().getResponse().getCookie("XSRF-TOKEN");

        assertThat(cookie).isNotNull();
        assertThat(cookie.isHttpOnly()).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "/api/users/login",
            "/api/users/login/verify-otp",
            "/api/users/register/client",
            "/api/users/register/seller",
            "/api/auth/password-reset/request",
            "/api/auth/password-reset/confirm" })
    void publicEndpointsRejectRequestsWithoutCsrfToken(String path) throws Exception {
        mockMvc.perform(post(path)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
                .andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "/api/users/login",
            "/api/users/register/client",
            "/api/auth/password-reset/request" })
    void publicEndpointsAcceptTheTokenGivenByTheCsrfEndpoint(String path) throws Exception {
        MvcResult tokenResult = mockMvc.perform(get("/api/auth/csrf")).andReturn();
        String token = tokenResult.getResponse().getHeader(CSRF_HEADER);
        Cookie cookie = tokenResult.getResponse().getCookie("XSRF-TOKEN");

        int status = mockMvc.perform(post(path)
                .cookie(cookie)
                .header("X-XSRF-TOKEN", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
                .andReturn().getResponse().getStatus();

        // Aquí no hay controlador de login ni de registro: basta con que CSRF no lo corte
        assertThat(status).isNotEqualTo(403);
    }
}
