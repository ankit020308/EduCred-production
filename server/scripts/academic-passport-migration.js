import '../utils/envLoader.js';
import { DataTypes, Op } from 'sequelize';
import sequelize from '../config/database.js';

async function run() {
  const queryInterface = sequelize.getQueryInterface();
  await sequelize.authenticate();

  const tables = await queryInterface.showAllTables();
  if (!tables.includes('AcademicCredentials')) {
    await queryInterface.createTable('AcademicCredentials', {
      id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      studentUserId: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: 'User', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      universityId: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'University', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      courseName: { type: DataTypes.STRING(200), allowNull: false },
      institutionName: { type: DataTypes.STRING(200), allowNull: false },
      completionDate: { type: DataTypes.DATEONLY, allowNull: true },
      issuerUrl: { type: DataTypes.STRING(2048), allowNull: true },
      evidenceType: {
        type: DataTypes.ENUM('MANUAL', 'PDF', 'ISSUER_LINK', 'PDF_AND_ISSUER_LINK'),
        allowNull: false,
        defaultValue: 'MANUAL',
      },
      evidenceHash: { type: DataTypes.STRING(64), allowNull: true },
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
      reviewNotes: { type: DataTypes.STRING(500), allowNull: true },
      reviewedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: 'User', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      reviewedAt: { type: DataTypes.DATE, allowNull: true },
      duplicateKey: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal('CURRENT_TIMESTAMP') },
      updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal('CURRENT_TIMESTAMP') },
    });
  }

  const ensureIndex = async (name, fields) => {
    const indexes = await queryInterface.showIndex('AcademicCredentials');
    const exists = indexes.some((index) =>
      index.fields.map((field) => field.attribute || field.name).join(',') === fields.join(',')
    );
    if (!exists) {
      await queryInterface.addIndex('AcademicCredentials', fields, { name });
    }
  };
  await ensureIndex('academic_credentials_student_created_idx', ['studentUserId', 'createdAt']);
  await ensureIndex('academic_credentials_university_review_idx', ['universityId', 'universityAcceptanceStatus']);
  const indexes = await queryInterface.showIndex('AcademicCredentials');
  if (!indexes.some((index) =>
    index.unique &&
    index.fields.map((field) => field.attribute || field.name).join(',') === 'evidenceHash'
  )) {
    await queryInterface.addIndex('AcademicCredentials', ['evidenceHash'], {
      name: 'academic_credentials_evidence_hash_unique_idx',
      unique: true,
      where: { evidenceHash: { [Op.ne]: null } },
    });
  }
  console.log('[migration] Academic Passport schema is ready.');
}

run()
  .catch((error) => {
    console.error('[migration] Academic Passport migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sequelize.close();
  });
