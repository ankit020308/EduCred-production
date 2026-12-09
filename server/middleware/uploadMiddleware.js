import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { fileTypeFromFile } from 'file-type';
import { UPLOAD_MAX_BYTES, CSV_MAX_BYTES } from '../constants/limits.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure temporary uploads directory exists
const UPLOAD_TEMP_DIR = path.join(__dirname, '../../uploads/temp');
if (!fs.existsSync(UPLOAD_TEMP_DIR)) {
    fs.mkdirSync(UPLOAD_TEMP_DIR, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, UPLOAD_TEMP_DIR);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const ALLOWED_MIME_TYPES = new Set([
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
]);

export const IMAGE_MIME_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/jpg',
]);

export const upload = multer({
    storage,
    limits: {
        fileSize: UPLOAD_MAX_BYTES,
    },
    fileFilter: (req, file, cb) => {
        if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
            cb(new Error('Only PDF, PNG, and JPEG certificate files are allowed.'));
            return;
        }
        cb(null, true);
    }
});

export const validateUploadedFileMagicBytes = (allowedMimeTypes = ALLOWED_MIME_TYPES) => async (req, res, next) => {
    if (!req.file?.path) return next();

    try {
        const detected = await fileTypeFromFile(req.file.path);
        if (!detected || !allowedMimeTypes.has(detected.mime)) {
            try { fs.unlinkSync(req.file.path); } catch { /* ignore cleanup failure */ }
            return res.status(400).json({ error: 'Invalid file type.' });
        }
        req.file.detectedMimeType = detected.mime;
        return next();
    } catch {
        try { fs.unlinkSync(req.file.path); } catch { /* ignore cleanup failure */ }
        return res.status(400).json({ error: 'Invalid file type.' });
    }
};

const CSV_MIME_TYPES = new Set([
    'text/csv',
    'application/csv',
    'text/plain',
    'application/vnd.ms-excel',
]);

export const csvUpload = multer({
    storage,
    limits: { fileSize: CSV_MAX_BYTES },
    fileFilter: (req, file, cb) => {
        if (CSV_MIME_TYPES.has(file.mimetype) || file.originalname.toLowerCase().endsWith('.csv')) {
            cb(null, true);
        } else {
            cb(new Error('Only CSV files are allowed for batch issuance.'));
        }
    },
});

export const academicEvidenceUpload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype !== 'application/pdf' || !file.originalname.toLowerCase().endsWith('.pdf')) {
            cb(new Error('Academic evidence must be a PDF file.'));
            return;
        }
        cb(null, true);
    },
});

export const receiveAcademicEvidence = (req, res, next) => {
    academicEvidenceUpload.single('evidence')(req, res, (error) => {
        if (!error) return next();
        const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        return res.status(status).json({
            error: status === 413 ? 'PDF evidence exceeds the 10 MB limit.' : 'Academic evidence must be one PDF file.',
        });
    });
};
