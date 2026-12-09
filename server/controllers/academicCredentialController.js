import fs from 'node:fs/promises';
import Registry from '../services/registryService.js';
import { AcademicCredential } from '../models/index.js';
import { logAudit } from '../utils/auditLogger.js';
import { logger } from '../utils/winstonLogger.js';
import {
  createDuplicateKey,
  extractPdfCredentialLabels,
  normalizeCredentialValue,
  validateIssuerUrl,
} from '../services/academicCredentialService.js';

const STUDENT_ATTRIBUTES = [
  'id', 'courseName', 'institutionName', 'completionDate', 'issuerUrl', 'evidenceType',
  'extractionStatus', 'identityMatchStatus', 'issuerEvidenceStatus',
  'universityAcceptanceStatus', 'reviewNotes', 'reviewedAt', 'createdAt',
];

const REVIEW_ATTRIBUTES = [
  'id', 'courseName', 'institutionName', 'completionDate', 'issuerUrl', 'evidenceType',
  'evidenceHash', 'extractionStatus', 'identityMatchStatus', 'issuerEvidenceStatus',
  'universityAcceptanceStatus', 'createdAt',
];

function credentialPayload(credential, attributes) {
  const record = credential?.get ? credential.get({ plain: true }) : credential;
  return Object.fromEntries(attributes.map((key) => [key, record[key]]));
}

function readFormValue(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isValidDate(value) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function findApprovedInstitution(institutionName) {
  const universities = await Registry.find(
    'universities',
    { status: 'APPROVED' },
    { attributes: ['id', 'name'] }
  );
  const target = normalizeCredentialValue(institutionName);
  return universities.find((university) => normalizeCredentialValue(university.name) === target) || null;
}

export async function listStudentCredentials(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const records = await Registry.find(
      'academicCredentials',
      { studentUserId: req.user.id },
      { order: [['createdAt', 'DESC']] }
    );
    res.json({ data: records.map((record) => credentialPayload(record, STUDENT_ATTRIBUTES)) });
  } catch (error) {
    logger.error('[ACADEMIC_PASSPORT] Failed to load student credentials.', { errorType: error.name });
    res.status(500).json({ error: 'Failed to load Academic Passport records.' });
  }
}

export async function submitStudentCredential(req, res) {
  try {
    let courseName = readFormValue(req.body.courseName);
    let institutionName = readFormValue(req.body.institutionName);
    const completionDate = readFormValue(req.body.completionDate);
    let issuerUrl;
    try {
      issuerUrl = validateIssuerUrl(readFormValue(req.body.issuerUrl));
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }

    if (courseName.length > 200 || institutionName.length > 200) {
      return res.status(400).json({ error: 'Course and institution names must be 200 characters or fewer.' });
    }
    const validDate = isValidDate(completionDate);
    if (validDate === false) {
      return res.status(400).json({ error: 'Completion date must be a valid YYYY-MM-DD date.' });
    }

    let extractionStatus = req.file ? 'MANUAL_FALLBACK' : 'NOT_APPLICABLE';
    if (req.file) {
      try {
        const extracted = await extractPdfCredentialLabels(req.file.path);
        courseName ||= extracted.courseName;
        institutionName ||= extracted.institutionName;
        if (extracted.courseName || extracted.institutionName) extractionStatus = 'EXTRACTED';
      } catch (error) {
        logger.warn('[ACADEMIC_PASSPORT] PDF text extraction failed; using manual metadata fallback.', {
          errorType: error.name,
        });
      }
    }

    if (!courseName || !institutionName) {
      return res.status(400).json({ error: 'Course and institution are required; enter them manually if the PDF has no labeled text.' });
    }

    const duplicateKey = createDuplicateKey({
      studentUserId: req.user.id,
      courseName,
      institutionName,
      completionDate: validDate,
    });
    const duplicate = await Registry.findOne('academicCredentials', { duplicateKey });
    if (duplicate) return res.status(409).json({ error: 'This credential is already in your Academic Passport.' });

    let fileHash = null;
    if (req.file) {
      const { createHash } = await import('node:crypto');
      const fileContents = await fs.readFile(req.file.path);
      fileHash = createHash('sha256').update(fileContents).digest('hex');
      const duplicateEvidence = await Registry.findOne('academicCredentials', { evidenceHash: fileHash });
      if (duplicateEvidence) return res.status(409).json({ error: 'This evidence file has already been submitted.' });
    }

    const institution = await findApprovedInstitution(institutionName);
    const evidenceType = req.file
      ? (issuerUrl ? 'PDF_AND_ISSUER_LINK' : 'PDF')
      : (issuerUrl ? 'ISSUER_LINK' : 'MANUAL');
    const record = await Registry.insert('academicCredentials', {
      studentUserId: req.user.id,
      universityId: institution?.id || null,
      courseName,
      institutionName,
      completionDate: validDate,
      issuerUrl,
      evidenceType,
      evidenceHash: fileHash,
      extractionStatus,
      identityMatchStatus: 'ACCOUNT_BOUND',
      issuerEvidenceStatus: req.file
        ? 'DOCUMENT_SUBMITTED_UNVERIFIED'
        : issuerUrl
          ? 'LINK_SUBMITTED_UNVERIFIED'
          : 'NOT_PROVIDED',
      universityAcceptanceStatus: institution ? 'PENDING' : 'NOT_REQUESTED',
      duplicateKey,
    });

    await logAudit(req, 'ACADEMIC_CREDENTIAL_SUBMITTED', 'SUCCESS', 'Academic credential submitted.', {
      credentialId: record.id,
      evidenceType,
      issuerEvidenceStatus: record.issuerEvidenceStatus,
      universityAcceptanceStatus: record.universityAcceptanceStatus,
    });
    res.status(201).json({ data: credentialPayload(record, STUDENT_ATTRIBUTES) });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'This credential is already in your Academic Passport.' });
    }
    logger.error('[ACADEMIC_PASSPORT] Credential submission failed.', { errorType: error.name });
    res.status(500).json({ error: 'Failed to submit academic credential.' });
  } finally {
    if (req.file?.path) {
      try {
        await fs.unlink(req.file.path);
      } catch (error) {
        if (error.code !== 'ENOENT') {
          logger.error('[ACADEMIC_PASSPORT] Temporary evidence cleanup failed.', { errorType: error.name });
        }
      }
    }
  }
}

export async function listInstitutionCredentialQueue(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const university = await Registry.findOne('universities', { userId: req.user.id, status: 'APPROVED' });
    if (!university) return res.status(403).json({ error: 'An approved institutional profile is required.' });

    const records = await Registry.find('academicCredentials', {
      universityId: university.id,
      universityAcceptanceStatus: 'PENDING',
    }, { order: [['createdAt', 'ASC']] });
    res.json({ data: records.map((record) => credentialPayload(record, REVIEW_ATTRIBUTES)) });
  } catch (error) {
    logger.error('[ACADEMIC_PASSPORT] Failed to load institutional review queue.', { errorType: error.name });
    res.status(500).json({ error: 'Failed to load the institutional review queue.' });
  }
}

export async function reviewInstitutionCredential(req, res) {
  const decision = readFormValue(req.body.decision).toUpperCase();
  const reviewNotes = readFormValue(req.body.reviewNotes);
  if (!['ACCEPTED', 'REJECTED'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be ACCEPTED or REJECTED.' });
  }
  if (reviewNotes.length > 500) {
    return res.status(400).json({ error: 'Review notes must be 500 characters or fewer.' });
  }

  try {
    const university = await Registry.findOne('universities', { userId: req.user.id, status: 'APPROVED' });
    if (!university) return res.status(403).json({ error: 'An approved institutional profile is required.' });

    const credential = await Registry.findOne('academicCredentials', {
      id: req.params.id,
      universityId: university.id,
      universityAcceptanceStatus: 'PENDING',
    });
    if (!credential) return res.status(404).json({ error: 'Credential not found in this institution’s review queue.' });

    const [updatedCount] = await AcademicCredential.update({
      universityAcceptanceStatus: decision,
      reviewNotes: reviewNotes || null,
      reviewedBy: req.user.id,
      reviewedAt: new Date(),
    }, {
      where: {
        id: credential.id,
        universityId: university.id,
        universityAcceptanceStatus: 'PENDING',
      },
      returning: true,
    });
    if (!updatedCount) {
      return res.status(409).json({ error: 'Credential was already reviewed.' });
    }
    await logAudit(req, 'ACADEMIC_CREDENTIAL_REVIEWED', 'SUCCESS', 'Institutional credential review completed.', {
      credentialId: credential.id,
      universityId: university.id,
      decision,
    });

    res.json({
      data: {
        id: credential.id,
        universityAcceptanceStatus: decision,
        reviewNotes: reviewNotes || null,
      },
    });
  } catch (error) {
    logger.error('[ACADEMIC_PASSPORT] Institutional credential review failed.', { errorType: error.name });
    res.status(500).json({ error: 'Failed to review academic credential.' });
  }
}
