import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { queryVarChar } from './mssql';
import { ApiError } from './apiResponse';

export const SESSION_COOKIE_NAME = 'idsys_session';

export interface SessionPayload {
  userId: string;
  username: string;
  fullName: string;
  isAdmin: boolean;
  isSpv: boolean;
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET environment variable must be configured (>=16 chars)');
  }
  return secret;
}

export function signSessionToken(payload: SessionPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '12h' });
}

export function verifySessionToken(token: string): SessionPayload {
  return jwt.verify(token, getJwtSecret()) as SessionPayload;
}

export async function getServerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    return verifySessionToken(token);
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<SessionPayload> {
  const session = await getServerSession();
  if (!session) {
    throw new ApiError('UNAUTHORIZED', 'Authentication required', 401);
  }
  return session;
}

export function mapAdErrorCode(errorCode: string): string {
  const normalized = errorCode.toLowerCase();
  if (normalized.includes('525') || normalized.includes('52e')) {
    return 'Invalid Active Directory username or password.';
  }
  if (normalized.includes('532') || normalized.includes('773')) {
    return 'Active Directory password expired. Please reset via corporate password portal.';
  }
  if (normalized.includes('533')) {
    return 'Active Directory account is disabled.';
  }
  if (normalized.includes('775')) {
    return 'Active Directory account is locked out.';
  }
  return 'Active Directory authentication failed.';
}

/**
 * Exact compatibility port of legacy WSYS `Utility/UEncryption.cs`:
 * `strEncrypted.Replace(key, "&")` -> Base64 -> TripleDES-ECB with 16-byte MD5(ASCII(key)) expanded K1-K2-K1.
 * Supports bcrypt (`$2*`) automatically as well without touching DB schema.
 */
export async function verifyDualLocalPassword(params: {
  plainPassword: string;
  passwordHash?: string | null;
  legacyEncryptedPassword?: string | null;
}): Promise<{ valid: boolean; needsUpgrade: boolean }> {
  if (params.passwordHash) {
    const valid = await bcrypt.compare(params.plainPassword, params.passwordHash);
    return { valid, needsUpgrade: false };
  }

  const legacyKey = process.env.LEGACY_TRIPLE_DES_KEY;
  if (!legacyKey || !params.legacyEncryptedPassword) {
    return { valid: false, needsUpgrade: false };
  }

  try {
    const normalizedCipher = params.legacyEncryptedPassword.replaceAll(legacyKey, '&');
    const keyHash = crypto.createHash('md5').update(legacyKey, 'ascii').digest();
    const key24 = Buffer.concat([keyHash, keyHash.subarray(0, 8)]);
    const decipher = crypto.createDecipheriv('des-ede3', key24, null);
    let decrypted = decipher.update(normalizedCipher, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    const a = Buffer.from(decrypted, 'utf8');
    const b = Buffer.from(params.plainPassword, 'utf8');
    const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    return { valid, needsUpgrade: valid };
  } catch {
    return { valid: false, needsUpgrade: false };
  }
}

interface LegacyUserRow {
  Uniq: string | number;
  UserName: string;
  Password: string | null;
  FirstName: string | null;
  IsAdmin: boolean | null;
  IsSPV: boolean | null;
  Locked: boolean | null;
  Use_AD: boolean | null;
  Email: string | null;
}

export async function authenticateUser(username: string, password: string) {
  const rows = await queryVarChar<LegacyUserRow>(
    `SELECT TOP 1 Uniq, UserName, Password, FirstName, IsAdmin, IsSPV,
            ISNULL(Locked, 0) AS Locked, ISNULL(Use_AD, 0) AS Use_AD, Email
     FROM dbo.Users
     WHERE ISNULL(Locked, 0) = 0 AND UserName = @userName`,
    [{ name: 'userName', type: 'VarChar', length: 100, value: username }]
  );

  const user = rows[0];
  if (!user) {
    throw new ApiError('INVALID_CREDENTIALS', 'Invalid username or password', 401);
  }

  const stored = (user.Password ?? '').trim();
  const isBcrypt = stored.startsWith('$2a$') || stored.startsWith('$2b$') || stored.startsWith('$2y$');

  if (user.Use_AD) {
    const adSetting = await queryVarChar<{ Value?: string }>(
      `SELECT TOP 1 Value FROM dbo.Setting WHERE Code = @code`,
      [{ name: 'code', type: 'VarChar', length: 50, value: 'isEnableAD' }]
    ).catch(() => []);
    if (adSetting[0]?.Value === '1') {
      throw new ApiError('AD_BIND_REQUIRED', mapAdErrorCode('52e'), 401);
    }
  }

  const check = await verifyDualLocalPassword({
    plainPassword: password,
    passwordHash: isBcrypt ? stored : null,
    legacyEncryptedPassword: !isBcrypt ? stored : null,
  });

  if (!check.valid) {
    throw new ApiError('INVALID_CREDENTIALS', 'Invalid username or password', 401);
  }

  const payload: SessionPayload = {
    userId: String(user.Uniq),
    username: user.UserName.trim(),
    fullName: (user.FirstName || user.UserName).trim(),
    isAdmin: Boolean(user.IsAdmin),
    isSpv: Boolean(user.IsSPV),
  };

  const token = signSessionToken(payload);
  return { user, payload, token };
}
