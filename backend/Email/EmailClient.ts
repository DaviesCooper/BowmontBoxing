import { createTransport, type Transporter } from 'nodemailer';
import { ApiConfig } from '../Configuration/ApiConfig.js';
import { log } from '../Utils/loggingHelpers.js';

export interface Email {
  to: string;
  subject: string;
  text: string;
  /** The secret link in the text, if there is one. */
  link?: string;
}

const TIMEOUT_MS = 15_000;

/** Sends email through an SMTP server. */
export class EmailClient {
  private readonly smtp: Transporter;

  constructor(private readonly config = ApiConfig.EmailConfig) {
    // Port 465 is encrypted from the start. Any other must switch to encryption
    // before the password is sent, or the email fails.
    const isEncryptedFromStart = config.PORT === 465;
    this.smtp = createTransport({
      host: config.HOST,
      port: config.PORT,
      secure: isEncryptedFromStart,
      requireTLS: !isEncryptedFromStart,
      auth: { user: config.USER, pass: config.PASSWORD },
      connectionTimeout: TIMEOUT_MS,
      greetingTimeout: TIMEOUT_MS,
      socketTimeout: TIMEOUT_MS,
    });
  }

  /** Sends the email in production. In development, the link in the log is all there is. */
  async send(email: Email): Promise<void> {
    if (email.link) log.debug(`Email link: ${email.link}`);
    if (ApiConfig.IS_PRODUCTION) await this.deliver(email);
  }

  /** Always sends. Resolves once the server accepts the email, not once it arrives. */
  async deliver(email: Email): Promise<void> {
    const start = Date.now();
    await this.smtp.sendMail({
      from: { name: 'Bowmont Boxing Club', address: this.config.SENDER },
      // As an object, so that the address is never read as a list of several.
      to: { name: '', address: email.to },
      subject: email.subject,
      text: email.text,
    });
    log.info('Email accepted', { ms: Date.now() - start });
  }
}
