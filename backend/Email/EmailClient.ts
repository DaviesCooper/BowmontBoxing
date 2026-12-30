import { randomUUID } from 'node:crypto';
import { EmailClient as AzureEmailClient } from '@azure/communication-email';
import { ApiConfig } from '../Configuration/ApiConfig.js';
import { log } from '../Utils/loggingHelpers.js';

export interface Email {
  to: string;
  subject: string;
  text: string;
}

/** Sends email through Azure Communication Services, or writes it to the log in development. */
export class EmailClient {
  private readonly azure: AzureEmailClient | undefined;

  constructor(private readonly delivery = ApiConfig.EmailConfig.DELIVERY) {
    if (delivery) this.azure = new AzureEmailClient(delivery.connectionString);
  }

  /** Resolves once Azure accepts the email, not once it arrives. */
  async send(email: Email): Promise<void> {
    if (!this.azure || !this.delivery) {
      console.log(`--- Email to ${email.to}: ${email.subject}\n${email.text}\n---`);
      return;
    }
    // Our own id, to find the email in Azure, which knows whether it was delivered.
    const operationId = randomUUID();
    const message = {
      senderAddress: this.delivery.sender,
      recipients: { to: [{ address: email.to }] },
      content: { subject: email.subject, plainText: email.text },
    };
    await this.azure.beginSend(message, { operationId });
    log.info('Email accepted by Azure', { subject: email.subject, operationId });
  }
}
