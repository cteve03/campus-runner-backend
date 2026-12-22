'use strict';

const ORDER_SELECT = `
  o.id, o.order_no AS orderNo, o.type, o.title, o.pickup, o.destination,
  o.reward_cents AS rewardCents, o.note, o.contact, o.status,
  o.publisher_id AS publisherId, o.runner_id AS runnerId,
  o.created_at AS createdAt, o.accepted_at AS acceptedAt,
  o.completed_at AS completedAt, o.cancelled_at AS cancelledAt,
  p.nickname AS publisherName, p.avatar_emoji AS publisherAvatar, p.college AS publisherCollege,
  r.nickname AS runnerName, r.avatar_emoji AS runnerAvatar
`;

const ORDER_FROM = `
  FROM orders o
  JOIN users p ON p.id = o.publisher_id
  LEFT JOIN users r ON r.id = o.runner_id
`;

function createOrderModel(db) {
  const findByIdStmt = db.prepare('SELECT ' + ORDER_SELECT + ORDER_FROM + ' WHERE o.id = ?');
  const insertStmt = db.prepare(`
    INSERT INTO orders (
      id, order_no, type, title, pickup, destination, reward_cents, note, contact,
      status, publisher_id, runner_id, created_at, accepted_at, completed_at, cancelled_at
    ) VALUES (
      @id, @orderNo, @type, @title, @pickup, @destination, @rewardCents, @note, @contact,
      'PENDING', @publisherId, NULL, @createdAt, NULL, NULL, NULL
    )
  `);
  const insertImageStmt = db.prepare('INSERT INTO order_images (order_id, position, path) VALUES (?, ?, ?)');
  const imagesByOrderStmt = db.prepare(`
    SELECT path FROM order_images WHERE order_id = ? ORDER BY position
  `);
  const findLastNoStmt = db.prepare(`
    SELECT order_no AS orderNo FROM orders
    WHERE order_no LIKE ?
    ORDER BY order_no DESC
    LIMIT 1
  `);
  const updateOngoingStmt = db.prepare(`
    UPDATE orders
    SET status = 'ONGOING', runner_id = ?, accepted_at = ?
    WHERE id = ? AND status = 'PENDING'
  `);
  const updateCompletedStmt = db.prepare(`
    UPDATE orders
    SET status = 'COMPLETED', completed_at = ?
    WHERE id = ? AND status = 'ONGOING' AND runner_id = ?
  `);
  const updateCancelledStmt = db.prepare(`
    UPDATE orders
    SET status = 'CANCELLED', cancelled_at = ?
    WHERE id = ? AND status = 'PENDING'
  `);
  const completedFinanceStmt = db.prepare(`
    SELECT COUNT(*) AS count, COALESCE(SUM(reward_cents), 0) AS rewardCents
    FROM orders WHERE status = 'COMPLETED'
  `);

  function padDate(value) {
    return String(value).padStart(2, '0');
  }

  function nextOrderNo(now) {
    const head = 'PT' + now.getFullYear() + padDate(now.getMonth() + 1) + padDate(now.getDate()) + '-';
    const row = findLastNoStmt.get(head + '%');
    let max = 0;
    if (row && row.orderNo) {
      const suffix = Number(row.orderNo.slice(head.length));
      if (Number.isFinite(suffix)) max = suffix;
    }
    return head + String(max + 1).padStart(4, '0');
  }

  function findById(id) {
    return findByIdStmt.get(id) || null;
  }

  function list(params) {
    const where = [];
    const values = [];

    if (params.scope === 'hall') {
      where.push("o.status = 'PENDING'");
      where.push('o.publisher_id <> ?');
      values.push(params.userId);
    } else if (params.scope === 'published') {
      where.push('o.publisher_id = ?');
      values.push(params.userId);
    } else if (params.scope === 'accepted') {
      where.push('o.runner_id = ?');
      values.push(params.userId);
    }

    if (params.status) {
      where.push('o.status = ?');
      values.push(params.status);
    }

    if (params.keyword) {
      const keyword = params.keyword;
      const conditions = [
        'instr(lower(o.title), lower(?)) > 0',
        'instr(lower(o.pickup), lower(?)) > 0',
        'instr(lower(o.destination), lower(?)) > 0',
        'instr(lower(o.note), lower(?)) > 0',
        'instr(lower(p.nickname), lower(?)) > 0'
      ];
      for (let i = 0; i < 5; i += 1) values.push(keyword);
      if (params.typeMatches && params.typeMatches.length) {
        conditions.push('o.type IN (' + params.typeMatches.map(() => '?').join(', ') + ')');
        values.push(...params.typeMatches);
      }
      where.push('(' + conditions.join(' OR ') + ')');
    }

    const whereSql = where.length ? ' WHERE ' + where.join(' AND ') : '';
    const total = db.prepare('SELECT COUNT(*) AS count ' + ORDER_FROM + whereSql).get(...values).count;
    const rows = db
      .prepare(
        'SELECT ' + ORDER_SELECT + ORDER_FROM + whereSql +
        ' ORDER BY o.created_at DESC, o.id DESC LIMIT ? OFFSET ?'
      )
      .all(...values, params.limit, params.offset);
    return { total, rows };
  }

  function listImages(orderId) {
    return imagesByOrderStmt.all(orderId).map((row) => row.path);
  }

  function imagesForOrders(orderIds) {
    const map = new Map();
    if (!orderIds.length) return map;
    const placeholders = orderIds.map(() => '?').join(', ');
    const rows = db
      .prepare('SELECT order_id AS orderId, path FROM order_images WHERE order_id IN (' + placeholders + ') ORDER BY order_id, position')
      .all(...orderIds);
    for (const row of rows) {
      if (!map.has(row.orderId)) map.set(row.orderId, []);
      map.get(row.orderId).push(row.path);
    }
    return map;
  }

  function insert(order) {
    insertStmt.run(order);
  }

  function insertImages(orderId, paths) {
    paths.forEach((imagePath, index) => insertImageStmt.run(orderId, index, imagePath));
  }

  function markOngoing(id, runnerId, now) {
    return updateOngoingStmt.run(runnerId, now, id).changes;
  }

  function markCompleted(id, runnerId, now) {
    return updateCompletedStmt.run(now, id, runnerId).changes;
  }

  function markCancelled(id, now) {
    return updateCancelledStmt.run(now, id).changes;
  }

  function completedFinance() {
    return completedFinanceStmt.get();
  }

  return {
    findById,
    list,
    listImages,
    imagesForOrders,
    insert,
    insertImages,
    markOngoing,
    markCompleted,
    markCancelled,
    nextOrderNo,
    completedFinance
  };
}

module.exports = { createOrderModel };
