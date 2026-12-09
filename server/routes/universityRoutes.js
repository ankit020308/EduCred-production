import express from 'express';
import { 
  getPendingUniversities, 
  getAllUniversities, 
  approveUniversity, 
  rejectUniversity 
} from '../controllers/universityController.js';
import {
  listInstitutionCredentialQueue,
  reviewInstitutionCredential,
} from '../controllers/academicCredentialController.js';
import { protect, requireRole } from '../middleware/authMiddleware.js';
import { requireApprovedUniversity } from '../middleware/universityMiddleware.js';
import Registry from '../services/registryService.js';

const router = express.Router();

/**
 * Public Route: List all Approved Universities (for verification portal)
 */
router.get('/public', async (req, res) => {
  try {
    const unis = await Registry.find('universities', { status: 'APPROVED' });
    const universities = unis.map(u => ({
      name: u.name,
      id: u.id
    }));
    res.json(universities);
  } catch (_err) {
    res.status(500).json({ error: 'Failed to fetch universities.' });
  }
});

/**
 * Admin Routes: Manage applications
 */
router.get('/pending', protect, requireRole('admin', 'super_admin', 'SUPER_ADMIN'), getPendingUniversities);
router.get('/all', protect, requireRole('admin', 'super_admin', 'SUPER_ADMIN'), getAllUniversities);
router.post('/approve/:id', protect, requireRole('admin', 'super_admin', 'SUPER_ADMIN'), approveUniversity);
router.post('/reject/:id', protect, requireRole('admin', 'super_admin', 'SUPER_ADMIN'), rejectUniversity);

router.get(
  '/academic-passport/review-queue',
  protect,
  requireRole('university'),
  requireApprovedUniversity,
  listInstitutionCredentialQueue
);
router.post(
  '/academic-passport/:id/review',
  protect,
  requireRole('university'),
  requireApprovedUniversity,
  reviewInstitutionCredential
);

export default router;
