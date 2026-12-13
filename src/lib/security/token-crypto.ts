import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
export const MIN_ENCRYPTION_KEY_LENGTH = 32;

export function isTokenEncryptionConfigured(): boolean {
  if (typeof window !== "undefined") return false;
  const raw = process.env.OAUTH_TOKEN_ENCRYPTION_KEY?.trim() ?? "";
  return raw.length >= MIN_ENCRYPTION_KEY_LENGTH;
}

function getKeyBuffer(): Buffer {
  if (typeof window !== "undefined") {
    throw new Error("OAuth token encryption is strictly server-only.");
  }
  const raw = process.env.OAUTH_TOKEN_ENCRYPTION_KEY?.trim() ?? "";
  if (raw.length < MIN_ENCRYPTION_KEY_LENGTH) {
    throw new Error(
      `OAUTH_TOKEN_ENCRYPTION_KEY must be at least ${MIN_ENCRYPTION_KEY_LENGTH} characters (recommend 64 hex chars via openssl rand -hex 32).`
    );
  }
  return crypto.createHash("sha256").update(raw, "utf8").digest();
}

/**
 * Encrypts sensitive OAuth access/refresh tokens using authenticated AES-256-GCM
 * before persisting to server-only `public.linked_account_secrets`.
 */
export function encryptOAuthToken(plaintext: string): string {
  const key = getKeyBuffer();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${authTag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

/**
 * Decrypts AES-256-GCM tokens stored by `encryptOAuthToken`.
 * Strictly enforces 12-byte IV and 16-byte GCM authentication tag lengths.
 */
export function decryptOAuthToken(ciphertext: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unsupported encrypted token format.");
  }
  const key = getKeyBuffer();
  const iv = Buffer.from(parts[1], "base64url");
  const authTag = Buffer.from(parts[2], "base64url");
  const encrypted = Buffer.from(parts[3], "base64url");

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error("Invalid encrypted token envelope.");
  }

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
