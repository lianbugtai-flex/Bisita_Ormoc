import { createHash, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";

const TOKEN_EXPIRY_HOURS = 24;
const RESEND_COOLDOWN_MS = 60 * 1000;

export function createEmailVerificationToken() {
  const token = randomBytes(32).toString("hex");
  return {
    token,
    tokenHash: hashEmailVerificationToken(token),
    expiresAt: new Date(Date.now() + TOKEN_EXPIRY_HOURS * 60 * 60 * 1000),
  };
}

export function hashEmailVerificationToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function canResendVerificationEmail(sentAt, now = Date.now()) {
  return !sentAt || now - sentAt.getTime() >= RESEND_COOLDOWN_MS;
}

function verificationUrl(token) {
  const clientUrl = process.env.CLIENT_URL?.trim();
  if (!clientUrl) throw new Error("CLIENT_URL is not configured.");
  const url = new URL("/verify-email", clientUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

export async function sendEmailVerification(to, token) {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM?.trim() || user;
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE.toLowerCase() === "true"
    : port === 465;

  if (!host || !user || !password || !from || !Number.isInteger(port) || port < 1 || port > 65535) {
    const error = new Error("Gmail SMTP settings are incomplete or invalid.");
    error.code = "EMAIL_SMTP_CONFIGURATION_MISSING";
    throw error;
  }

  const link = verificationUrl(token);
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass: password },
  });

  await transporter.sendMail({
    from,
    to,
    subject: "Verify your Bisita Ormoc Gmail",
    text: `Click this button to verify your email and activate your Bisita Ormoc account:\n\n${link}\n\nThis link expires in 24 hours. If you did not create this account, you can ignore this message.`,
    html: `<p>Confirm your Gmail address to activate your Bisita Ormoc account.</p><p><a href="${link}" style="display:inline-block;padding:12px 20px;background:#0756a3;color:#fff;text-decoration:none;border-radius:8px;font-weight:600">Verify Gmail</a></p><p>This link expires in 24 hours. If you did not create this account, you can ignore this message.</p>`,
  });
}
