// Validates email settings and provides the configured mail client.
import z from 'zod';
import Mail from 'nodemailer/lib/mailer';
import nodemailer from 'nodemailer';
import { defineClientProvider } from '../client.types';

const emailEnvSchema = z.object({
  EMAIL_HOST: z.string().min(1),
  EMAIL_PORT: z.preprocess(Number, z.number()),
  EMAIL_USER: z.string().min(1),
  EMAIL_PASSWORD: z.string().min(1),
});

function validate() {
  return emailEnvSchema.parse(process.env);
}

let client: Mail | undefined;
function provide(): Mail {
  if (!client) {
    const env = validate();
    client = nodemailer.createTransport({
      host: env.EMAIL_HOST,
      port: env.EMAIL_PORT,
      auth: {
        user: env.EMAIL_USER,
        pass: env.EMAIL_PASSWORD,
      },
    });
  }
  return client;
}

async function ping() {
  await provide().verify();
}

export const EmailClientProvider = defineClientProvider({
  name: 'email',
  validate,
  provide,
  ping,
});
