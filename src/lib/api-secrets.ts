import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

function key(): Buffer {
  const directory = dirname(resolve(process.env.SQLITE_PATH ?? "./data/app.sqlite"));
  mkdirSync(directory, { recursive: true });
  const path = join(directory, ".api-secrets.key");
  try { writeFileSync(path, randomBytes(32), { flag: "wx", mode: 0o600 }); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw new Error("Impossible de créer la clé de protection des identifiants."); }
  const value = readFileSync(path);
  if (value.length !== 32) throw new Error("Clé de protection des identifiants invalide.");
  return value;
}
export function encryptSecret(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64")).join(".");
}
export function decryptSecret(value: string): string {
  try {
    const [iv, tag, data] = value.split(".").map((part) => Buffer.from(part, "base64"));
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch { throw new Error("Le cookie enregistré ne peut pas être lu. Enregistrez-le à nouveau dans les paramètres API."); }
}
