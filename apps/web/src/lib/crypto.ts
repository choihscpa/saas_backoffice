// SMTP 비밀번호 암호화/복호화
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

const ALGORITHM = 'aes-256-cbc'
const SECRET_KEY = process.env.ENCRYPTION_KEY ?? 'default-32-char-secret-key-change-me!!' // 32자

function getSecretKeyBuffer(): Buffer {
  const rawKey = Buffer.from(SECRET_KEY)
  if (rawKey.length === 32) return rawKey

  const normalized = Buffer.alloc(32)
  rawKey.copy(normalized, 0, 0, Math.min(rawKey.length, 32))
  return normalized
}

// 암호화
export function encrypt(text: string): string {
  const iv = randomBytes(16)
  const cipher = createCipheriv(ALGORITHM, getSecretKeyBuffer(), iv)
  let encrypted = cipher.update(text, 'utf8', 'hex')
  encrypted += cipher.final('hex')
  return iv.toString('hex') + ':' + encrypted
}

// 복호화
export function decrypt(text: string): string {
  const parts = text.split(':')
  const iv = Buffer.from(parts[0], 'hex')
  const encrypted = parts[1]
  const decipher = createDecipheriv(ALGORITHM, getSecretKeyBuffer(), iv)
  let decrypted = decipher.update(encrypted, 'hex', 'utf8')
  decrypted += decipher.final('utf8')
  return decrypted
}
