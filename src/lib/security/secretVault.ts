import "server-only";
import crypto from "node:crypto";

const PREFIX = "enc:v1:";

function deriveKey(): Buffer {
  const material =
    process.env.GATEWAY_ENCRYPTION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "misti-orders-fallback-dev-vault-key";
  return crypto.createHash("sha256").update(material).digest();
}

export function encryptGatewaySecret(plaintext: string): string {
  const clean = plaintext.trim();
  if (!clean) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", deriveKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(clean, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptGatewaySecret(stored?: string | null): string | null {
  if (!stored) return null;
  if (!stored.startsWith(PREFIX)) {
    return stored;
  }
  try {
    const rest = stored.slice(PREFIX.length);
    const [ivHex, tagHex, dataHex] = rest.split(":");
    if (!ivHex || !tagHex || !dataHex) return null;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      deriveKey(),
      Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch (err) {
    console.error("Failed to decrypt gateway secret:", err);
    return null;
  }
}

export function maskSecretTail(plainOrNull: string | null): string | null {
  if (!plainOrNull || plainOrNull.length < 4) return null;
  return `••••••••${plainOrNull.slice(-4)}`;
}
