const nodemailer = require("nodemailer");

const { SMTP_HOST, SMTP_FROM, SMTP_USER, SMTP_PASSWORD } = process.env;
const smtpDisponible = Boolean(SMTP_HOST && SMTP_FROM && SMTP_USER && SMTP_PASSWORD);
const port = Number(process.env.SMTP_PORT) || 587;
const transporte = smtpDisponible ? nodemailer.createTransport({
  host: SMTP_HOST,
  port,
  secure: port === 465,
  requireTLS: port !== 465,
  auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
  connectionTimeout: 5000,
  greetingTimeout: 5000,
  socketTimeout: 10000
}) : null;

async function enviarCodigoRecuperacion(correo, codigo) {
  await transporte.sendMail({
    from: SMTP_FROM,
    to: { address: correo, name: "" },
    subject: "Recupera tu contraseña de Big Cinema",
    text: "Tu código de recuperación es: " + codigo + "\nCaduca en 15 minutos y se puede usar una sola vez."
  });
}

module.exports = { smtpDisponible, enviarCodigoRecuperacion };
