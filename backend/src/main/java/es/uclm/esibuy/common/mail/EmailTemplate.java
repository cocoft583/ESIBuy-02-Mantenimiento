package es.uclm.esibuy.common.mail;

/** Diseño común de los correos de ESIBuy: cabecera, tarjeta, aviso de seguridad y pie. */
public final class EmailTemplate {

    private static final String CONTENT = "__CONTENT__";

    private static final String LAYOUT = """
            <!DOCTYPE html>
            <html lang="es">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <meta name="color-scheme" content="light">
                <title>__TITLE__</title>
            </head>
            <body style="margin:0;padding:0;background-color:#edf3fa;
                         font-family:Arial,Helvetica,sans-serif;color:#102c40;">

                <div style="display:none;max-height:0;overflow:hidden;
                            opacity:0;color:transparent;">
                    __PREHEADER__
                </div>

                <table role="presentation" width="100%" cellspacing="0"
                       cellpadding="0" border="0"
                       style="background-color:#edf3fa;width:100%;">
                    <tr>
                        <td align="center" style="padding:32px 14px;">

                            <table role="presentation" width="560"
                                   cellspacing="0" cellpadding="0" border="0"
                                   style="width:100%;max-width:560px;
                                          border-collapse:separate;
                                          border-spacing:0;">

                                <tr>
                                    <td align="center"
                                        style="background-color:#102c40;
                                               padding:28px 20px;
                                               border-radius:14px 14px 0 0;">

                                        <div style="font-size:32px;
                                                    font-weight:800;
                                                    letter-spacing:-1px;
                                                    line-height:1.2;">
                                            <span style="color:#ffffff;">ESI</span><span
                                                style="color:#42d6b2;">Buy</span>
                                        </div>

                                        <p style="margin:9px 0 0;
                                                  color:#dce8f2;
                                                  font-size:13px;
                                                  line-height:1.5;">
                                            Tu espacio de confianza
                                        </p>
                                    </td>
                                </tr>

                                <tr>
                                    <td style="background-color:#ffffff;
                                               padding:36px 32px 28px;">

                                        <p style="margin:0 0 12px;
                                                  color:#168a75;
                                                  font-size:11px;
                                                  font-weight:bold;
                                                  letter-spacing:1.5px;
                                                  text-transform:uppercase;">
                                            __SECTION__
                                        </p>

                                        <h1 style="margin:0 0 22px;
                                                   color:#102c40;
                                                   font-size:27px;
                                                   line-height:1.3;
                                                   font-weight:700;">
                                            __HEADING__
                                        </h1>

                                        __CONTENT__

                                        <hr style="border:0;
                                                   border-top:1px solid #e9eff8;
                                                   margin:28px 0 22px;">

                                        <p style="margin:0;
                                                  color:#617587;
                                                  font-size:13px;
                                                  line-height:1.8;">
                                            __CLOSING__
                                        </p>

                                    </td>
                                </tr>

                                <tr>
                                    <td align="center"
                                        style="background-color:#f7f9fc;
                                               padding:22px 24px;
                                               border-radius:0 0 14px 14px;
                                               border-top:1px solid #e1eaf0;">

                                        <p style="margin:0 0 7px;
                                                  color:#102c40;
                                                  font-size:13px;
                                                  font-weight:bold;">
                                            ESIBuy
                                        </p>

                                        <p style="margin:0;
                                                  color:#718295;
                                                  font-size:11px;
                                                  line-height:1.8;">
                                            Plataforma de compraventa<br>
                                            Este es un mensaje automático.
                                            No respondas a este correo.
                                        </p>
                                    </td>
                                </tr>

                            </table>
                        </td>
                    </tr>
                </table>
            </body>
            </html>
            """;

    private static final String PARAGRAPH = """
            <p style="margin:0 0 __BOTTOM_MARGIN__px;
                      color:#42586a;
                      font-size:15px;
                      line-height:1.8;">
                __CONTENT__
            </p>
            """;

    private static final String CENTERED_BLOCK = """
            <table role="presentation" width="100%"
                   cellspacing="0" cellpadding="0"
                   border="0">
                <tr>
                    <td align="center"
                        style="padding:0 0 28px;">
                        __CONTENT__
                    </td>
                </tr>
            </table>
            """;

    private static final String SECURITY_NOTICE = """
            <table role="presentation" width="100%"
                   cellspacing="0" cellpadding="0"
                   border="0">
                <tr>
                    <td style="background-color:#edf3fa;
                               border-left:4px solid #42d6b2;
                               padding:15px 17px;
                               border-radius:4px;">
                        <p style="margin:0;
                                  color:#102c40;
                                  font-size:13px;
                                  line-height:1.7;">
                            <strong>Por tu seguridad</strong><br>
                            __CONTENT__
                        </p>
                    </td>
                </tr>
            </table>
            """;

    private EmailTemplate() {
    }

    /** Todo se inserta como HTML: los datos variables tienen que llegar ya escapados. */
    public static String render(Texts texts, String contentHtml) {
        return LAYOUT
                .replace("__TITLE__", texts.title())
                .replace("__PREHEADER__", texts.preheader())
                .replace("__SECTION__", texts.section())
                .replace("__HEADING__", texts.heading())
                .replace("__CLOSING__", texts.closing())
                .replace(CONTENT, contentHtml);
    }

    public static String paragraph(String html, int bottomMargin) {
        return PARAGRAPH
                .replace("__BOTTOM_MARGIN__", String.valueOf(bottomMargin))
                .replace(CONTENT, html);
    }

    public static String centeredBlock(String html) {
        return CENTERED_BLOCK.replace(CONTENT, html);
    }

    public static String securityNotice(String html) {
        return SECURITY_NOTICE.replace(CONTENT, html);
    }

    public static String escapeHtml(String value) {
        return value
                .replace("&", "&amp;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;")
                .replace("<", "&lt;")
                .replace(">", "&gt;");
    }

    public record Texts(
            String title,
            String preheader,
            String section,
            String heading,
            String closing) {
    }
}
