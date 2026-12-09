import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import {
  createDuplicateKey,
  extractCredentialLabels,
  extractPdfCredentialLabels,
  normalizeCredentialValue,
  validateIssuerUrl,
} from '../services/academicCredentialService.js';

describe('Academic Passport credential helpers', () => {
  it('accepts a recognized HTTPS issuer and removes query parameters and fragments', () => {
    expect(validateIssuerUrl('https://www.coursera.org/verify/abc?token=private#details'))
      .toBe('https://www.coursera.org/verify/abc');
  });

  it.each([
    'http://coursera.org/verify/abc',
    'https://coursera.org.attacker.example/verify/abc',
    'https://attacker.example/coursera.org',
    'https://user:pass@coursera.org/verify/abc',
    'https://127.0.0.1/verify/abc',
  ])('rejects issuer URL outside HTTPS recognized hosts: %s', (url) => {
    expect(() => validateIssuerUrl(url)).toThrow('recognized provider domain');
  });

  it('supports an environment-configured provider without fetching its URL', () => {
    expect(validateIssuerUrl('https://verify.example.edu/cred/42', 'example.edu'))
      .toBe('https://verify.example.edu/cred/42');
  });

  it('normalizes duplicate identity fields and binds duplicate keys to one student', () => {
    const base = {
      studentUserId: 'student-a',
      courseName: '  Data   Science ',
      institutionName: 'Example University',
      completionDate: '2026-03-01',
    };
    expect(normalizeCredentialValue(base.courseName)).toBe('data science');
    expect(createDuplicateKey(base)).toBe(createDuplicateKey({ ...base, courseName: 'data science' }));
    expect(createDuplicateKey(base)).not.toBe(createDuplicateKey({ ...base, studentUserId: 'student-b' }));
  });

  it('extracts only explicitly labeled metadata from PDF text', () => {
    expect(extractCredentialLabels('Course Name: Applied ML\nSchool: Example University'))
      .toEqual({ courseName: 'Applied ML', institutionName: 'Example University' });
    expect(extractCredentialLabels('Institution: : Example University').institutionName)
      .toBe('Example University');
    expect(extractCredentialLabels('Unstructured certificate text'))
      .toEqual({ courseName: '', institutionName: '' });
  });

  it('extracts labeled metadata from a PDF and can be used without retaining its bytes', async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'academic-passport-'));
    const filePath = path.join(directory, 'credential.pdf');
    try {
      const document = new PDFDocument();
      const chunks = [];
      document.on('data', (chunk) => chunks.push(chunk));
      const bufferPromise = new Promise((resolve) => document.on('end', () => resolve(Buffer.concat(chunks))));
      document.text('Course Name: Applied Machine Learning\nInstitution: Example University');
      document.end();
      await fs.writeFile(filePath, await bufferPromise);

      await expect(extractPdfCredentialLabels(filePath)).resolves.toEqual({
        courseName: 'Applied Machine Learning',
        institutionName: 'Example University',
      });
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
});
