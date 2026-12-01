package es.uclm.esibuy.auth.passwordreset.service;

import org.springframework.stereotype.Service;

import es.uclm.esibuy.common.mail.EmailTemplate;
import es.uclm.esibuy.common.mail.HtmlMailSender;

@Service
public class PasswordResetEmailService {

    private static final String SUBJECT = "Recuperación de contraseña | ESIBuy";
    private static final String RESET_URL_PLACEHOLDER = "__RESET_URL__";

    private static final EmailTemplate.Texts TEXTS = new EmailTemplate.Texts(
            SUBJECT,
            "Recupera el acceso a tu cuenta de ESIBuy de forma segura.",
            "Recuperación de cuenta",
            "¿Has olvidado tu contraseña?",
            """
            Si no has solicitado este cambio, puedes ignorar este correo.
            Tu contraseña seguirá siendo la misma mientras no completes el
            proceso de recuperación.""");

    private static final String RESET_BUTTON = """
            <a href="__RESET_URL__"
               style="display:inline-block;
                      background-color:#42d6b2;
                      color:#102c40;
                      padding:15px 28px;
                      border-radius:8px;
                      font-size:15px;
                      line-height:1.3;
                      font-weight:bold;
                      text-decoration:none;">
                Restablecer contraseña
            </a>
            """;

    private static final String FALLBACK_LINK = """
            <p style="margin:26px 0 10px;
                      color:#42586a;
                      font-size:13px;
                      line-height:1.7;">
                ¿No funciona el botón? Copia y pega
                esta dirección en tu navegador:
            </p>

            <p style="margin:0;
                      font-size:12px;
                      line-height:1.8;
                      overflow-wrap:anywhere;
                      word-break:break-word;">
                <a href="__RESET_URL__"
                   style="color:#168a75;
                          text-decoration:underline;
                          overflow-wrap:anywhere;
                          word-break:break-word;">
                    __RESET_URL__
                </a>
            </p>
            """;

    private final HtmlMailSender htmlMailSender;

    public PasswordResetEmailService(HtmlMailSender htmlMailSender) {
        this.htmlMailSender = htmlMailSender;
    }

    public void sendPasswordResetEmail(
            String recipient,
            String resetUrl) {

        htmlMailSender.send(
                recipient,
                SUBJECT,
                buildPlainText(resetUrl),
                buildHtml(resetUrl));
    }

    private String buildHtml(String resetUrl) {
        String content = EmailTemplate.paragraph("Hola,", 16)
                + EmailTemplate.paragraph("""
                        Hemos recibido una solicitud para restablecer la contraseña de tu
                        cuenta de <strong style="color:#102c40;">ESIBuy</strong>.""", 16)
                + EmailTemplate.paragraph("""
                        Pulsa el siguiente botón para elegir una nueva contraseña y
                        recuperar el acceso a tu cuenta.""", 26)
                + EmailTemplate.centeredBlock(RESET_BUTTON)
                + EmailTemplate.securityNotice("""
                        Este enlace caduca en <strong>15 minutos</strong>
                        y solo puede utilizarse una vez.""")
                + FALLBACK_LINK;

        return EmailTemplate.render(TEXTS, content)
                .replace(RESET_URL_PLACEHOLDER, EmailTemplate.escapeHtml(resetUrl));
    }

    private String buildPlainText(String resetUrl) {
        return """
                ESIBuy | Recuperación de contraseña

                Hola,

                Hemos recibido una solicitud para restablecer la contraseña
                de tu cuenta de ESIBuy.

                Para elegir una nueva contraseña, abre este enlace:

                __RESET_URL__

                Por tu seguridad, el enlace caduca en 15 minutos y solo
                puede utilizarse una vez.

                Si no has solicitado este cambio, puedes ignorar este correo.
                Tu contraseña seguirá siendo la misma mientras no completes
                el proceso de recuperación.

                ESIBuy
                Este es un mensaje automático. No respondas a este correo.
                """.replace(RESET_URL_PLACEHOLDER, resetUrl);
    }
}
