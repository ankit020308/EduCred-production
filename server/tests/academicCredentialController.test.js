import { jest } from '@jest/globals';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import PDFDocument from 'pdfkit';

const mockRegistry = {
  find: jest.fn(),
  findOne: jest.fn(),
  insert: jest.fn(),
  update: jest.fn(),
};
const mockAcademicCredential = { update: jest.fn() };
const mockLogAudit = jest.fn();

jest.unstable_mockModule('../services/registryService.js', () => ({ default: mockRegistry }));
jest.unstable_mockModule('../utils/auditLogger.js', () => ({ logAudit: mockLogAudit }));
jest.unstable_mockModule('../models/index.js', () => ({ AcademicCredential: mockAcademicCredential }));

const {
  listInstitutionCredentialQueue,
  reviewInstitutionCredential,
  submitStudentCredential,
} = await import('../controllers/academicCredentialController.js');

function makeRes() {
  return {
    setHeader: jest.fn(),
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
}

describe('academic credential controller access and evidence statuses', () => {
  beforeEach(() => jest.clearAllMocks());

  it('stores student-owned submissions with separately unverified issuer and institution states', async () => {
    mockRegistry.findOne.mockResolvedValue(null);
    mockRegistry.find.mockResolvedValue([{ id: 'uni-1', name: 'Example University' }]);
    mockRegistry.insert.mockImplementation(async (_collection, data) => ({ id: 'cred-1', ...data }));
    const req = {
      user: { id: 'student-1' },
      body: {
        courseName: 'Applied ML',
        institutionName: 'Example University',
        issuerUrl: 'https://coursera.org/verify/course?token=private',
      },
    };
    const res = makeRes();

    await submitStudentCredential(req, res);

    const [, inserted] = mockRegistry.insert.mock.calls[0];
    expect(inserted.studentUserId).toBe('student-1');
    expect(inserted.universityId).toBe('uni-1');
    expect(inserted.issuerUrl).toBe('https://coursera.org/verify/course');
    expect(inserted.issuerEvidenceStatus).toBe('LINK_SUBMITTED_UNVERIFIED');
    expect(inserted.universityAcceptanceStatus).toBe('PENDING');
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('rejects unrecognized issuer links before database access', async () => {
    const req = {
      user: { id: 'student-1' },
      body: {
        courseName: 'Applied ML',
        institutionName: 'Example University',
        issuerUrl: 'https://coursera.org.attacker.example/verify',
      },
    };
    const res = makeRes();

    await submitStudentCredential(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(mockRegistry.findOne).not.toHaveBeenCalled();
  });

  it('rejects reused PDF evidence across accounts and removes the temporary upload', async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'academic-credential-'));
    const filePath = path.join(directory, 'credential.pdf');
    try {
      const document = new PDFDocument();
      const chunks = [];
      document.on('data', (chunk) => chunks.push(chunk));
      const bufferPromise = new Promise((resolve) => document.on('end', () => resolve(Buffer.concat(chunks))));
      document.text('Course Name: Applied ML\nInstitution: Example University');
      document.end();
      await fs.writeFile(filePath, await bufferPromise);
      mockRegistry.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'existing-record' });
      const req = {
        user: { id: 'student-2' },
        body: { courseName: 'Different course title', institutionName: 'Example University' },
        file: { path: filePath },
      };
      const res = makeRes();

      await submitStudentCredential(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(await fs.stat(filePath).catch(() => null)).toBeNull();
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });

  it('scopes the university review queue to the authenticated approved institution', async () => {
    mockRegistry.findOne.mockResolvedValue({ id: 'uni-owned' });
    mockRegistry.find.mockResolvedValue([]);
    const req = { user: { id: 'staff-1' } };
    const res = makeRes();

    await listInstitutionCredentialQueue(req, res);

    expect(mockRegistry.find).toHaveBeenCalledWith('academicCredentials', {
      universityId: 'uni-owned',
      universityAcceptanceStatus: 'PENDING',
    }, { order: [['createdAt', 'ASC']] });
  });

  it('does not review a credential assigned to another institution', async () => {
    mockRegistry.findOne
      .mockResolvedValueOnce({ id: 'uni-owned' })
      .mockResolvedValueOnce(null);
    const req = {
      user: { id: 'staff-1' },
      params: { id: 'other-credential' },
      body: { decision: 'ACCEPTED' },
    };
    const res = makeRes();

    await reviewInstitutionCredential(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(mockAcademicCredential.update).not.toHaveBeenCalled();
  });

  it('records an institutional decision using a pending, tenant-scoped update', async () => {
    mockRegistry.findOne
      .mockResolvedValueOnce({ id: 'uni-owned' })
      .mockResolvedValueOnce({ id: 'credential-1' });
    mockAcademicCredential.update.mockResolvedValue([1, [{ id: 'credential-1' }]]);
    const req = {
      user: { id: 'staff-1' },
      params: { id: 'credential-1' },
      body: { decision: 'ACCEPTED', reviewNotes: 'Reviewed by faculty.' },
    };
    const res = makeRes();

    await reviewInstitutionCredential(req, res);

    expect(mockAcademicCredential.update).toHaveBeenCalledWith(expect.objectContaining({
      universityAcceptanceStatus: 'ACCEPTED',
      reviewedBy: 'staff-1',
      reviewNotes: 'Reviewed by faculty.',
    }), {
      where: {
        id: 'credential-1',
        universityId: 'uni-owned',
        universityAcceptanceStatus: 'PENDING',
      },
      returning: true,
    });
    expect(res.json).toHaveBeenCalledWith({
      data: {
        id: 'credential-1',
        universityAcceptanceStatus: 'ACCEPTED',
        reviewNotes: 'Reviewed by faculty.',
      },
    });
  });
});
