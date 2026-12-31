import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";

export const newToken = () => randomBytes(24).toString("base64url");

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
export const newSlug = () =>
  Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** Tokens are long and random, so a plain hash is enough. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** IPs are guessable, so they need a secret key. */
export function hashIp(ip: string, secret: string) {
  return createHmac("sha256", secret).update(networkOf(ip)).digest("hex");
}

/** One IPv6 household gets a whole /64, so treat that as one address. */
export function networkOf(ip: string): string {
  const v4 = ip.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) return v4[1]!;
  if (!ip.includes(":")) return ip;
  const [head = "", tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const fill = tail === undefined ? 0 : 8 - left.length - right.length;
  return [...left, ...Array<string>(Math.max(0, fill)).fill("0"), ...right]
    .slice(0, 4).map((p) => p.replace(/^0+(?=.)/, "")).join(":");
}
