import nodemailer from 'nodemailer';

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
};

export function mailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.MAIL_FROM);
}

export async function sendMail(message: MailMessage): Promise<void> {
  if (!mailConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[comentaai] e-mail não enviado: SMTP não configurado');
      return;
    }
    console.info(
      `[comentaai] mail skipped (SMTP unset)\nto=${message.to}\nsubject=${message.subject}\n${message.text}`
    );
    return;
  }

  const port = Number(process.env.SMTP_PORT || '587');
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          }
        : undefined,
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to: message.to,
    subject: message.subject,
    text: message.text,
  });
}
