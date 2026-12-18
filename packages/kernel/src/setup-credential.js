import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 16;
const GROUP_LENGTH = 4;

function format(raw) {
  const groups = [];
  for (let i = 0; i < raw.length; i += GROUP_LENGTH) {
    groups.push(raw.slice(i, i + GROUP_LENGTH));
  }
  return groups.join('-');
}

function normalize(input) {
  if (typeof input !== 'string') return '';
  return input.toUpperCase().replace(/[\s-]/g, '');
}

function digest(raw) {
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

/**
 * The first-run credential lives in the selected Cadence data directory, not
 * in the DSH profile. Only its SHA-256 is retained in memory for comparison;
 * the local user can read the plaintext from the restricted file or reveal it
 * through the explicitly-origin-checked local endpoint.
 */
export class SetupCredentialStore {
  constructor(dataDir, options = {}) {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, 'setup-code.txt');
    this.now = options.now ?? (() => Date.now());
    this.randomBytes = options.randomBytes ?? ((size) => crypto.randomBytes(size));
    this.credential = null;
    this.credentialDigest = null;
    this.createdAt = null;
  }

  generate() {
    const bytes = this.randomBytes(CODE_LENGTH);
    let raw = '';
    for (let i = 0; i < CODE_LENGTH; i += 1) {
      raw += ALPHABET[bytes[i] & 31];
    }
    return format(raw);
  }

  isValidFormat(value) {
    const raw = normalize(value);
    return raw.length === CODE_LENGTH && [...raw].every((char) => ALPHABET.includes(char));
  }

  writeNewCredential() {
    const credential = this.generate();
    fs.writeFileSync(this.filePath, `${credential}\n`, {
      encoding: 'utf8',
      mode: 0o600,
      flag: 'wx',
    });
    try { fs.chmodSync(this.filePath, 0o600); } catch { /* best effort on platforms without POSIX modes */ }
    this.accept(credential, fs.statSync(this.filePath).mtimeMs);
  }

  accept(credential, createdAt = this.now()) {
    const raw = normalize(credential);
    this.credential = format(raw);
    this.credentialDigest = digest(raw);
    this.createdAt = new Date(createdAt).toISOString();
  }

  /** Reads an existing unconsumed credential, or creates one atomically. */
  ensureExists() {
    if (this.credential) return this.credential;
    try {
      const existing = fs.readFileSync(this.filePath, 'utf8').trim();
      if (this.isValidFormat(existing)) {
        this.accept(existing, fs.statSync(this.filePath).mtimeMs);
        return this.credential;
      }
      // A malformed leftover carries no usable secret. Replace it.
      fs.unlinkSync(this.filePath);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    try {
      this.writeNewCredential();
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const winner = fs.readFileSync(this.filePath, 'utf8').trim();
      if (!this.isValidFormat(winner)) throw new Error('Existing setup-code.txt is malformed; remove it and restart Cadence.');
      this.accept(winner, fs.statSync(this.filePath).mtimeMs);
    }
    return this.credential;
  }

  exists() {
    return Boolean(this.credential);
  }

  verify(input) {
    if (!this.credentialDigest) return false;
    const raw = normalize(input);
    if (raw.length !== CODE_LENGTH) return false;
    const candidate = digest(raw);
    return crypto.timingSafeEqual(candidate, this.credentialDigest);
  }

  consume() {
    this.credential = null;
    this.credentialDigest = null;
    this.createdAt = null;
    try {
      fs.unlinkSync(this.filePath);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
}
