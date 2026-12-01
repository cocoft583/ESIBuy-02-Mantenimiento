package es.uclm.esibuy.security.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Properties;

import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.Session;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

import es.uclm.esibuy.common.exception.OtpDeliveryException;
import es.uclm.esibuy.common.mail.HtmlMailSender;

@ExtendWith(OutputCaptureExtension.class)
class EmailOtpSenderTest {

    private static final String FROM = "no-reply@esibuy.com";
    private static final long VALIDITY_SECONDS = 600;

    private final JavaMailSender mailSender = mock(JavaMailSender.class);

    @BeforeEach
    void setUp() {
        when(mailSender.createMimeMessage())
                .thenAnswer(invocation -> new MimeMessage(Session.getInstance(new Properties())));
    }

    @Test
    void sendsTheCodeToTheUserEmail() throws Exception {
        sender(false).sendOtp("user@example.com", "123456");

        MimeMessage message = sentMessage();
        assertThat(message.getAllRecipients()).containsExactly(new InternetAddress("user@example.com"));
        assertThat(message.getFrom()[0]).hasToString("ESIBuy <" + FROM + ">");
        assertThat(body(message, "text/plain")).contains("123456");
    }

    @Test
    void subjectDoesNotShowTheCodeAndTextSaysHowLongItLasts() throws Exception {
        sender(false).sendOtp("user@example.com", "123456");

        MimeMessage message = sentMessage();
        assertThat(message.getSubject()).isNotBlank().doesNotContain("123456");
        assertThat(body(message, "text/plain")).contains("10 minutos");
    }

    @Test
    void htmlShowsTheCodeAndHowLongItLastsWithTheBrandDesign() throws Exception {
        sender(false).sendOtp("user@example.com", "123456");

        assertThat(body(sentMessage(), "text/html"))
                .contains("123456")
                .contains("10 minutos")
                .contains("Tu espacio de confianza")
                .contains("Por tu seguridad")
                .doesNotContain("__");
    }

    @Test
    void failsWithAGenericErrorWhenTheEmailCannotBePrepared() {
        EmailOtpSender sender = sender(false);

        assertThatThrownBy(() -> sender.sendOtp("no es un correo", "123456"))
                .isInstanceOf(OtpDeliveryException.class);
        verify(mailSender, never()).send(any(MimeMessage.class));
    }

    @Test
    void failsWithAGenericErrorWhenTheEmailCannotBeSent() {
        doThrow(new MailSendException("smtp.example.com refused the connection"))
                .when(mailSender).send(any(MimeMessage.class));

        assertThatThrownBy(() -> sender(false).sendOtp("user@example.com", "123456"))
                .isInstanceOf(OtpDeliveryException.class)
                .hasMessageNotContaining("smtp");
    }

    @Test
    void devProfileKeepsTheLoggedCodeUsableWhenTheEmailCannotBeSent(CapturedOutput output) {
        doThrow(new MailSendException("smtp.example.com refused the connection"))
                .when(mailSender).send(any(MimeMessage.class));

        sender(true).sendOtp("user@example.com", "123456");

        assertThat(output).contains("123456");
    }

    @Test
    void doesNotLogOtpCodeWhenLoggingIsDisabled(CapturedOutput output) {
        sender(false).sendOtp("user@example.com", "123456");

        assertThat(output).doesNotContain("123456");
    }

    @Test
    void logsOtpCodeOnlyWhenLoggingIsEnabled(CapturedOutput output) {
        sender(true).sendOtp("user@example.com", "123456");

        assertThat(output).contains("123456");
    }

    private EmailOtpSender sender(boolean logOtpCode) {
        return new EmailOtpSender(
                new HtmlMailSender(mailSender, FROM), VALIDITY_SECONDS, logOtpCode);
    }

    private MimeMessage sentMessage() throws Exception {
        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(captor.capture());
        MimeMessage message = captor.getValue();
        message.saveChanges();
        return message;
    }

    private String body(Part part, String mimeType) throws Exception {
        if (part.isMimeType(mimeType)) {
            return (String) part.getContent();
        }
        if (part.getContent() instanceof Multipart multipart) {
            for (int index = 0; index < multipart.getCount(); index++) {
                String body = body(multipart.getBodyPart(index), mimeType);
                if (!body.isEmpty()) {
                    return body;
                }
            }
        }
        return "";
    }
}
