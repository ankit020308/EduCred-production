import crypto from 'crypto';

const DEFAULT_ISSUER_HOSTS = ['coursera.org', 'udemy.com'];

export function getRecognizedIssuerHosts(envValue = process.env.ACADEMIC_CREDENTIAL_ISSUER_HOSTS) {
  const configured = envValue
    ? envValue.split(',').map((host) => host.trim().toLowerCase()).filter(Boolean)
    : DEFAULT_ISSUER_HOSTS;

  return [...new Set(configured.map((host) => host.replace(/^\.+|\.+$/g, '')))]
    .filter((host) => /^[a-z0-9.-]+$/.test(host) && !host.includes('..'));
}

export function validateIssuerUrl(value, envValue) {
  if (!value) return null;
  if (typeof value !== 'string' || value.length > 2048) {
    throw new Error('Issuer link must be a URL shorter than 2048 characters.');
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Issuer link must be a valid HTTPS URL.');
  }

  const hostname = url.hostname.toLowerCase();
  const allowed = getRecognizedIssuerHosts(envValue).some(
    (host) => hostname === host || hostname.endsWith(`.${host}`)
  );
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    !allowed
  ) {
    throw new Error('Issuer link must use HTTPS and a recognized provider domain.');
  }

  return `${url.origin}${url.pathname}`.slice(0, 2048);
}

export function normalizeCredentialValue(value) {
  return String(value || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function createDuplicateKey({ studentUserId, courseName, institutionName, completionDate }) {
  const identity = [
    studentUserId,
    normalizeCredentialValue(courseName),
    normalizeCredentialValue(institutionName),
    completionDate || '',
  ].join('|');

  return crypto.createHash('sha256').update(identity).digest('hex');
}

export function extractCredentialLabels(text) {
  const lines = String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const readLabel = (label) => {
    const line = lines.find((entry) => new RegExp(`^(?:${label})\\s*[:\\-]+`, 'i').test(entry));
    return line?.replace(new RegExp(`^(?:${label})\\s*(?:[:\\-]\\s*)+`, 'i'), '').slice(0, 200) || '';
  };

  return {
    courseName: readLabel('course(?:\\s+name)?'),
    institutionName: readLabel('institution|issuer|school'),
  };
}

export async function extractPdfCredentialLabels(filePath) {
  const fs = await import('node:fs/promises');
  const data = await fs.readFile(filePath);
  const { PDFParse } = await import('pdf-parse');
  const parser = new PDFParse({ data });
  try {
    const result = await parser.getText({ first: 5 });
    return extractCredentialLabels(result.text.slice(0, 100_000));
  } finally {
    await parser.destroy();
  }
}
