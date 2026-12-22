'use strict';

function createUserModel(db) {
  const selectFields = `
    id, openid, nickname, student_no AS studentNo, college,
    avatar_emoji AS avatarEmoji, role, created_at AS createdAt
  `;
  const findByIdStmt = db.prepare('SELECT ' + selectFields + ' FROM users WHERE id = ?');
  const findByOpenidStmt = db.prepare('SELECT ' + selectFields + ' FROM users WHERE openid = ?');
  const insertStmt = db.prepare(`
    INSERT INTO users (id, openid, nickname, student_no, college, avatar_emoji, role, created_at)
    VALUES (@id, @openid, @nickname, @studentNo, @college, @avatarEmoji, @role, @createdAt)
  `);
  const updateRoleStmt = db.prepare('UPDATE users SET role = ? WHERE id = ?');

  return {
    findById(id) {
      return findByIdStmt.get(id) || null;
    },
    findByOpenid(openid) {
      return findByOpenidStmt.get(openid) || null;
    },
    create(user) {
      insertStmt.run(user);
      return findByIdStmt.get(user.id);
    },
    updateRole(id, role) {
      updateRoleStmt.run(role, id);
      return findByIdStmt.get(id);
    }
  };
}

module.exports = { createUserModel };
