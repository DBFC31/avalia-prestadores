import nodemailer from "nodemailer";
import { config } from "../config.js";

const usarSmtp = Boolean(config.smtp.host);

const transporte = usarSmtp
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    })
  : nodemailer.createTransport({ jsonTransport: true });

export interface Email {
  para: string;
  assunto: string;
  texto: string;
}

/** Envia o e-mail (RF10). Sem SMTP configurado, mostra o e-mail no terminal da API. */
export async function enviarEmail({ para, assunto, texto }: Email): Promise<void> {
  await transporte.sendMail({ from: config.remetente, to: para, subject: assunto, text: texto });
  if (!usarSmtp) {
    console.log(`\n✉️  E-mail (modo desenvolvimento, não enviado)\n   Para: ${para}\n   Assunto: ${assunto}\n   ${texto.replace(/\n/g, "\n   ")}\n`);
  }
}
