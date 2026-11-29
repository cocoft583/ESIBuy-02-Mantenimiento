package es.uclm.esibuy.common.exception;

import es.uclm.esibuy.common.filter.CorrelationIdFilter;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

class ApiExceptionHandlerTest {

    private static final String INTERNAL_DETAIL = "No se pudo liberar el stock reservado";

    private final ApiExceptionHandler handler = new ApiExceptionHandler();

    @Test
    void addressNotFoundReturnsNotFound() {
        MockHttpServletRequest request = requestWithCorrelationId("test-address-404");

        ResponseEntity<Map<String, String>> response = handler.handleAddressNotFound(new AddressNotFoundException(),
                request);

        assertEquals(HttpStatus.NOT_FOUND, response.getStatusCode());
        assertEquals("Dirección no encontrada", response.getBody().get("message"));
        assertEquals("test-address-404", response.getBody().get("correlationId"));
    }

    @Test
    void responseStatusExceptionPreservesClientErrorStatusAndReason() {
        MockHttpServletRequest request = requestWithCorrelationId("test-payment-409");

        ResponseEntity<Map<String, String>> response = handler.handleResponseStatusException(
                new ResponseStatusException(HttpStatus.CONFLICT, "Payment method conflict"), request);

        assertEquals(HttpStatus.CONFLICT, response.getStatusCode());
        assertEquals("Payment method conflict", response.getBody().get("message"));
        assertEquals("test-payment-409", response.getBody().get("correlationId"));
    }

    @Test
    void responseStatusExceptionPreservesBadRequestStatus() {
        ResponseEntity<Map<String, String>> response = handler.handleResponseStatusException(
                new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid payment method request"),
                new MockHttpServletRequest());

        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        assertEquals("Invalid payment method request", response.getBody().get("message"));
    }

    @Test
    void responseStatusExceptionWithoutReasonStillHasUsefulMessage() {
        ResponseEntity<Map<String, String>> response = handler.handleResponseStatusException(
                new ResponseStatusException(HttpStatus.NOT_FOUND), new MockHttpServletRequest());

        assertEquals(HttpStatus.NOT_FOUND, response.getStatusCode());
        assertTrue(response.getBody().get("message").length() > 0);
    }

    @Test
    @org.junit.jupiter.api.DisplayName("HU19-CP11: detalle desactivado responde 410 con código propio")
    void productUnavailableReturnsGoneWithCode() {
        MockHttpServletRequest request = requestWithCorrelationId("test-product-410");

        ResponseEntity<Map<String, String>> response =
                handler.handleProductoDesactivado(new ProductoDesactivadoException(), request);

        assertEquals(HttpStatus.GONE, response.getStatusCode());
        assertEquals("Este producto ya no está disponible", response.getBody().get("message"));
        assertEquals("PRODUCT_UNAVAILABLE", response.getBody().get("code"));
        assertEquals("test-product-410", response.getBody().get("correlationId"));
    }

    @Test
    void businessRuleExceptionReturnsBadRequestWithItsMessage() {
        MockHttpServletRequest request = requestWithCorrelationId("test-business-400");

        ResponseEntity<Map<String, String>> response =
                handler.handleBusinessRule(new BusinessRuleException("El carrito está vacío"), request);

        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        assertEquals("El carrito está vacío", response.getBody().get("message"));
        assertEquals("test-business-400", response.getBody().get("correlationId"));
    }

    @Test
    void illegalArgumentDoesNotExposeItsMessage() throws Exception {
        assertGenericInternalError(new IllegalArgumentException(INTERNAL_DETAIL));
    }

    @Test
    void illegalStateDoesNotExposeItsMessage() throws Exception {
        assertGenericInternalError(new IllegalStateException(INTERNAL_DETAIL));
    }

    @Test
    void illegalArgumentSubclassDoesNotExposeItsMessage() throws Exception {
        assertGenericInternalError(new NumberFormatException(INTERNAL_DETAIL));
    }

    private void assertGenericInternalError(RuntimeException exception) throws Exception {
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new FailingController(exception))
                .setControllerAdvice(handler)
                .build();

        mockMvc.perform(get("/fallo").requestAttr(CorrelationIdFilter.ATTRIBUTE, "test-internal-500"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.message")
                        .value("Se produjo un error interno. Consulte el identificador de correlación."))
                .andExpect(jsonPath("$.correlationId").value("test-internal-500"))
                .andExpect(content().string(not(containsString(INTERNAL_DETAIL))));
    }

    private MockHttpServletRequest requestWithCorrelationId(String id) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setAttribute(CorrelationIdFilter.ATTRIBUTE, id);
        return request;
    }

    @RestController
    private static final class FailingController {

        private final RuntimeException exception;

        private FailingController(RuntimeException exception) {
            this.exception = exception;
        }

        @GetMapping("/fallo")
        public void fail() {
            throw exception;
        }
    }
}
