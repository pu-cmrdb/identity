import nodemailer from 'nodemailer';

import { env } from '@/env';

type PlainTextEmail = {
  to: string;
  subject: string;
  text: string;
};

export async function sendPlainTextEmail({
  subject,
  text,
  to,
}: PlainTextEmail) {
  if (!(env.SMTP_HOST && env.SMTP_FROM)) {
    throw new Error(
      'SMTP_HOST and SMTP_FROM must be configured to send email.',
    );
  }

  const port = Number(env.SMTP_PORT ?? 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP_PORT must be a valid TCP port.');
  }

  const transport = nodemailer.createTransport({
    auth:
      env.SMTP_USER && env.SMTP_PASSWORD
        ? { pass: env.SMTP_PASSWORD, user: env.SMTP_USER }
        : undefined,
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
  });

  await transport.sendMail({ from: env.SMTP_FROM, subject, text, to });
}
