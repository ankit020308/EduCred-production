import { DataTypes, Op } from 'sequelize';
import sequelize from '../config/database.js';

const AcademicCredential = sequelize.define('AcademicCredential', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  studentUserId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'User', key: 'id' },
  },
  universityId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'University', key: 'id' },
  },
  courseName: {
    type: DataTypes.STRING(200),
    allowNull: false,
  },
  institutionName: {
    type: DataTypes.STRING(200),
    allowNull: false,
  },
  completionDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
  },
  issuerUrl: {
    type: DataTypes.STRING(2048),
    allowNull: true,
  },
  evidenceType: {
    type: DataTypes.ENUM('MANUAL', 'PDF', 'ISSUER_LINK', 'PDF_AND_ISSUER_LINK'),
    allowNull: false,
    defaultValue: 'MANUAL',
  },
  evidenceHash: {
    type: DataTypes.STRING(64),
    allowNull: true,
  },
  extractionStatus: {
    type: DataTypes.ENUM('NOT_APPLICABLE', 'EXTRACTED', 'MANUAL_FALLBACK'),
    allowNull: false,
    defaultValue: 'NOT_APPLICABLE',
  },
  identityMatchStatus: {
    type: DataTypes.ENUM('ACCOUNT_BOUND', 'REVIEW_REQUIRED'),
    allowNull: false,
  },
  issuerEvidenceStatus: {
    type: DataTypes.ENUM(
      'NOT_PROVIDED',
      'LINK_SUBMITTED_UNVERIFIED',
      'DOCUMENT_SUBMITTED_UNVERIFIED'
    ),
    allowNull: false,
    defaultValue: 'NOT_PROVIDED',
  },
  universityAcceptanceStatus: {
    type: DataTypes.ENUM('NOT_REQUESTED', 'PENDING', 'ACCEPTED', 'REJECTED'),
    allowNull: false,
    defaultValue: 'NOT_REQUESTED',
  },
  reviewNotes: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
  reviewedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'User', key: 'id' },
  },
  reviewedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  duplicateKey: {
    type: DataTypes.STRING(64),
    allowNull: false,
    unique: true,
  },
}, {
  tableName: 'AcademicCredentials',
  indexes: [
    { fields: ['studentUserId', 'createdAt'] },
    { fields: ['universityId', 'universityAcceptanceStatus'] },
    { unique: true, fields: ['evidenceHash'], where: { evidenceHash: { [Op.ne]: null } } },
  ],
});

export default AcademicCredential;
