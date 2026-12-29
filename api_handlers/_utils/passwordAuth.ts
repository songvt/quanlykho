import crypto from 'node:crypto';

const SCRYPT_PREFIX = 'scrypt$';
const KEY_LENGTH = 64;

export const isHashedPassword = (stored: unknown): stored is string =>
    typeof stored === 'string' && stored.startsWith(SCRYPT_PREFIX);

export const hashPassword = (plain: string): string => {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(plain, salt, KEY_LENGTH).toString('hex');
    return `${SCRYPT_PREFIX}${salt}$${derived}`;
};

const safeEqualString = (a: string, b: string): boolean => {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
};

/**
 * Verifies a password against either a scrypt hash (`scrypt$<salt>$<hash>`)
 * or a legacy plaintext password so existing users can log in seamlessly.
 */
export const verifyPassword = (plain: unknown, stored: unknown): boolean => {
    if (typeof plain !== 'string' || typeof stored !== 'string' || !plain || !stored) {
        return false;
    }

    if (isHashedPassword(stored)) {
        const parts = stored.split('$');
        if (parts.length !== 3) return false;
        const [, salt, expectedHex] = parts;
        if (!salt || !expectedHex) return false;
        try {
            const derivedHex = crypto.scryptSync(plain, salt, KEY_LENGTH).toString('hex');
            return safeEqualString(derivedHex, expectedHex);
        } catch {
            return false;
        }
    }

    // Legacy plaintext comparison (constant-time)
    return safeEqualString(plain, stored);
};
