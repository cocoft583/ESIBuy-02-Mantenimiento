package es.uclm.esibuy.security.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.stereotype.Service;

import es.uclm.esibuy.common.exception.OtpDeliveryException;
import es.uclm.esibuy.common.mail.EmailTemplate;
import es.uclm.esibuy.common.mail.HtmlMailSender;

@Service
public class EmailOtpSender {

    private static final Logger LOGGER = LoggerFactory.getLogger(EmailOtpSender.class);
    private static final String SUBJECT = "Tu código de verificación | ESIBuy";

    private static final EmailTemplate.Texts TEXTS = new EmailTemplate.Texts(
            SUBJECT,
            "Usa este código para entrar en tu cuenta de ESIBuy.",
            "Verificación de acceso",
            "Tu código de verificación",
            "Si no has intentado iniciar sesión, cambia tu contraseña.");

    private static final String CODE_BOX = """
            <div style="display:inline-block;
                        background-color:#42d6b2;
                        color:#102c40;
                        padding:15px 28px;
                        border-radius:8px;
                        font-size:30px;
                        line-height:1.3;
                        font-weight:bold;
                        letter-spacing:6px;">__CODE__</div>
            """;

    private final HtmlMailSender htmlMailSender;
    private final long validityMinutes;
    private final boolean logOtpCode;

    public EmailOtpSender(
            HtmlMailSender htmlMailSender,
            @Value("${app.security.email-otp.validity-seconds}") long validitySeconds,
            @Value("${app.security.email-otp.log-code:false}") boolean logOtpCode) {
        this.htmlMailSender = htmlMailSender;
        this.validityMinutes = validitySeconds / 60;
        this.logOtpCode = logOtpCode;
    }

    public void sendOtp(String email, String code) {
        if (logOtpCode) {
            LOGGER.info("[DEV ONLY] Código OTP generado: {} para el usuario: {}", code, email);
        }

        try {
            htmlMailSender.send(email, SUBJECT, buildPlainText(code), buildHtml(code));
        } catch (MailException exception) {
            if (logOtpCode) {
                LOGGER.warn("[DEV ONLY] No se pudo enviar el correo; usa el código del log");
                return;
            }
            throw new OtpDeliveryException(exception);
        }
    }

    private String buildHtml(String code) {
        String content = EmailTemplate.paragraph("Hola,", 16)
                + EmailTemplate.paragraph("""
                        Tu código para entrar en
                        <strong style="color:#102c40;">ESIBuy</strong> es:""", 26)
                + EmailTemplate.centeredBlock(
                        CODE_BOX.replace("__CODE__", EmailTemplate.escapeHtml(code)))
                + EmailTemplate.securityNotice("""
                        Este código caduca en <strong>%d minutos</strong>
                        y solo se puede usar una vez.""".formatted(validityMinutes));

        return EmailTemplate.render(TEXTS, content);
    }

    private String buildPlainText(String code) {
        return """
                Hola,

                Tu código para entrar en ESIBuy es:

                %s

                Caduca en %d minutos y solo se puede usar una vez.

                Si no has intentado iniciar sesión, cambia tu contraseña.

                ESIBuy
                Este es un mensaje automático. No respondas a este correo.
                """.formatted(code, validityMinutes);
    }
}
