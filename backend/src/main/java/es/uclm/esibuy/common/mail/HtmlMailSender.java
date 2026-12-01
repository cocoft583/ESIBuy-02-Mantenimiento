package es.uclm.esibuy.common.mail;

import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

@Component
public class HtmlMailSender {

    private static final String BRAND_NAME = "ESIBuy";

    private final JavaMailSender mailSender;
    private final String fromAddress;

    public HtmlMailSender(
            JavaMailSender mailSender,
            @Value("${spring.mail.username:no-reply@esibuy.com}") String fromAddress) {
        this.mailSender = mailSender;
        this.fromAddress = fromAddress;
    }

    public void send(String recipient, String subject, String plainText, String html) {
        MimeMessage message = mailSender.createMimeMessage();

        try {
            MimeMessageHelper helper = new MimeMessageHelper(
                    message,
                    true,
                    StandardCharsets.UTF_8.name());

            helper.setFrom(fromAddress, BRAND_NAME);
            helper.setTo(recipient);
            helper.setSubject(subject);
            helper.setText(plainText, html);

        } catch (MessagingException | UnsupportedEncodingException exception) {
            throw new MailSendException("No se pudo preparar el correo.", exception);
        }

        mailSender.send(message);
    }
}
