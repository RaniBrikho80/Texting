import crypto from 'crypto';

// Lazy evaluation - get the key only when needed, not at module load time
const getEncryptionKey = () => process.env.TWILIO_CREDENTIALS_ENCRYPTION_KEY;
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH_BYTES = 12; // GCM recommended IV length is 12 bytes (96 bits)
const AUTH_TAG_LENGTH_BYTES = 16; // GCM produces a 16-byte auth tag by default

export function encrypt(text) {
  if (!text) return null;
  const ENCRYPTION_KEY_HEX = getEncryptionKey();
  if (!ENCRYPTION_KEY_HEX || ENCRYPTION_KEY_HEX.length !== 64) {
    console.warn('Encryption skipped: TWILIO_CREDENTIALS_ENCRYPTION_KEY is not properly configured.');
    return text; // Fallback: store plaintext (NOT RECOMMENDED FOR PRODUCTION)
  }
  try {
    const iv = crypto.randomBytes(IV_LENGTH_BYTES);
    const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY_HEX, 'hex'), iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();
    // Store as iv:authtag:encrypteddata
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
  } catch (error) {
    console.error('Encryption failed:', error);
    return null; // Or throw error, depending on desired handling
  }
}

export function decrypt(encryptedText) {
  if (!encryptedText) return null;
  const ENCRYPTION_KEY_HEX = getEncryptionKey();
  if (!ENCRYPTION_KEY_HEX || ENCRYPTION_KEY_HEX.length !== 64) {
    console.warn('Decryption skipped: TWILIO_CREDENTIALS_ENCRYPTION_KEY is not properly configured.');
    return encryptedText; // Fallback: return as is (if it was stored plaintext)
  }
  try {
    const parts = encryptedText.split(':');
    if (parts.length !== 3) {
      console.error('Decryption failed: Invalid encrypted text format. Expected iv:authTag:data');
      return encryptedText; // Return original if format is wrong (likely unencrypted)
    }
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encryptedData = parts[2];
    const decipher = crypto.createDecipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY_HEX, 'hex'), iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    console.error('Decryption failed:', error);
    // If decryption fails, it might be because the data was not encrypted or used a different key/format.
    // Returning the original encryptedText might be a fallback if it could be plaintext.
    // However, for sensitive data, failing explicitly might be safer.
    return null; // Or throw error
  }
}