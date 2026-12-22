'use strict';

function createUploadModel(db) {
  const insertStmt = db.prepare(`
    INSERT INTO uploads (id, owner_id, path, original_name, content_type, size_bytes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const byPathStmt = db.prepare(`
    SELECT id, owner_id AS ownerId, path, original_name AS originalName,
           content_type AS contentType, size_bytes AS sizeBytes, created_at AS createdAt
    FROM uploads WHERE path = ?
  `);

  return {
    create(upload) {
      insertStmt.run(
        upload.id,
        upload.ownerId,
        upload.path,
        upload.originalName,
        upload.contentType,
        upload.sizeBytes,
        upload.createdAt
      );
      return byPathStmt.get(upload.path);
    },
    findByPath(path) {
      return byPathStmt.get(path) || null;
    }
  };
}

module.exports = { createUploadModel };
