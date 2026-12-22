'use strict';

const domain = require('../domain/contract');
const { AppError, badRequest, conflict, forbidden, notFound } = require('../utils/errors');
const { assertObject, normalizeEnum, parsePage, parsePageSize, cleanQueryText } = require('../utils/validation');
const { makeId } = require('../utils/id');
const { assetUrl } = require('../utils/response');
const { parseImagePath, resolveExistingImage } = require('../utils/image');

function createOrderService(options) {
  const { db, config, models } = options;

  function findOrder(id) {
    return models.orders.findById(id);
  }

  function requireOrder(id) {
    const order = findOrder(id);
    if (!order) throw notFound('ORDER_NOT_FOUND', '订单不存在');
    return order;
  }

  function present(row, images, reviews, viewer, origin, withContact) {
    const participant = viewer && (viewer.id === row.publisherId || viewer.id === row.runnerId);
    const showContact = !!withContact && !!participant;
    const type = domain.typeMeta(row.type);
    const status = domain.statusMeta(row.status);
    return {
      id: row.id,
      orderNo: row.orderNo,
      type: row.type,
      typeLabel: type.label,
      typeShort: type.short,
      typeEmoji: type.emoji,
      typeTone: type.tone,
      title: row.title,
      pickup: row.pickup,
      destination: row.destination,
      reward: Math.round(row.rewardCents) / 100,
      note: row.note || '',
      images: (images || []).map((item) => assetUrl(origin, item)),
      status: row.status,
      statusLabel: status.label,
      statusTone: status.tone,
      publisherId: row.publisherId,
      publisherName: row.publisherName || '同学',
      publisherAvatar: row.publisherAvatar || '🙂',
      publisherCollege: row.publisherCollege || '',
      runnerId: row.runnerId || null,
      runnerName: row.runnerName || '',
      runnerAvatar: row.runnerAvatar || '',
      createdAt: row.createdAt,
      acceptedAt: row.acceptedAt || null,
      completedAt: row.completedAt || null,
      cancelledAt: row.cancelledAt || null,
      reviews: reviews || [],
      contact: showContact ? (row.contact || '') : '',
      contactHidden: !showContact
    };
  }

  function serializeOne(row, viewer, origin, withContact) {
    return present(
      row,
      models.orders.listImages(row.id),
      models.reviews.listByOrder(row.id),
      viewer,
      origin,
      withContact
    );
  }

  function serializeMany(rows, viewer, origin, withContact) {
    const imageMap = models.orders.imagesForOrders(rows.map((row) => row.id));
    return rows.map((row) =>
      present(
        row,
        imageMap.get(row.id) || [],
        models.reviews.listByOrder(row.id),
        viewer,
        origin,
        withContact
      )
    );
  }

  function normalizeListQuery(query) {
    const scopeRaw = query.scope === undefined || query.scope === '' ? 'published' : String(query.scope).toLowerCase();
    if (!['published', 'accepted', 'hall'].includes(scopeRaw)) {
      throw badRequest('scope 只能是 published、accepted 或 hall');
    }
    const scope = scopeRaw;
    const status = query.status
      ? normalizeEnum(query.status, domain.ALLOWED_STATUSES, '订单状态参数不合法')
      : '';
    const keyword = cleanQueryText(query.q, 'q', 60).trim();
    const page = parsePage(query.page);
    const pageSize = parsePageSize(query.pageSize, 10, config.pageSizeMax);
    return { scope, status, keyword, page, pageSize };
  }

  function list(user, query, origin) {
    const normalized = normalizeListQuery(query || {});
    const keyword = normalized.keyword;
    const lowered = keyword.toLowerCase();
    const typeMatches = keyword
      ? domain.ALLOWED_TYPES.filter((type) => {
        const meta = domain.TYPE_META[type];
        return [type, meta.label, meta.short, meta.desc].some((text) => String(text).toLowerCase().includes(lowered));
      })
      : [];

    const page = models.orders.list({
      userId: user.id,
      scope: normalized.scope,
      status: normalized.status,
      keyword,
      typeMatches,
      limit: normalized.pageSize,
      offset: (normalized.page - 1) * normalized.pageSize
    });

    const items = serializeMany(page.rows, user, origin, false);
    return {
      items,
      total: page.total,
      page: normalized.page,
      pageSize: normalized.pageSize,
      hasMore: (normalized.page - 1) * normalized.pageSize + items.length < page.total
    };
  }

  function normalizeImageRef(value, user, origin) {
    if (typeof value !== 'string') throw badRequest('图片地址不合法，只支持本站上传的图片');
    if (/^https?:\/\//i.test(value) || value.startsWith('//')) {
      let absolute;
      try {
        absolute = new URL(value, 'http://localhost');
      } catch (error) {
        throw badRequest('图片地址不合法，只支持本站上传的图片');
      }
      if (absolute.origin !== origin) {
        throw badRequest('图片地址不合法，只允许使用当前服务下的图片');
      }
    }
    const parsed = parseImagePath(value);
    if (!parsed) throw badRequest('图片地址不合法，只支持本站上传的图片');
    if (parsed.bucket === 'media') {
      if (!resolveExistingImage(config.mediaDir, parsed.name)) {
        throw badRequest('图片不存在或已失效');
      }
      return parsed.path;
    }
    const filePath = resolveExistingImage(config.uploadDir, parsed.name);
    if (!filePath) throw badRequest('图片不存在或已失效');
    const record = models.uploads.findByPath(parsed.path);
    if (!record || record.ownerId !== user.id) {
      throw badRequest('只能使用自己上传的图片');
    }
    return parsed.path;
  }

  function create(user, body, origin) {
    if (!['USER', 'RUNNER'].includes(user.role)) {
      throw forbidden('FORBIDDEN_ROLE', '只有普通用户或跑腿员可以发布需求');
    }
    const input = assertObject(body, '请求体必须是 JSON 对象');
    const checked = domain.validateDraft(input);
    if (!checked.valid) {
      const message = Object.values(checked.errors)[0] || '表单校验失败';
      throw badRequest(message);
    }
    const imagePaths = checked.value.images.map((value) => normalizeImageRef(value, user, origin));
    const now = new Date();
    const nowIso = now.toISOString();
    const title = domain.buildOrderTitle(checked.value);
    const id = makeId('o', 6);

    const createTransaction = db.transaction(() => {
      const orderNo = models.orders.nextOrderNo(now);
      models.orders.insert({
        id,
        orderNo,
        type: checked.value.type,
        title,
        pickup: checked.value.pickup,
        destination: checked.value.destination,
        rewardCents: Math.round(checked.value.reward * 100),
        note: checked.value.note,
        contact: checked.value.contact,
        publisherId: user.id,
        createdAt: nowIso
      });
      models.orders.insertImages(id, imagePaths);
    });
    createTransaction.immediate();

    return serializeOne(requireOrder(id), user, origin, true);
  }

  function detail(user, id, origin) {
    const order = requireOrder(id);
    const participant = order.publisherId === user.id || order.runnerId === user.id;
    // 待接单订单允许登录用户查看以支持接单大厅；进入进行中/终态后仅参与方可见。
    if (!participant && order.status !== 'PENDING') {
      throw forbidden('FORBIDDEN_VIEW', '只有订单参与方可以查看该订单');
    }
    return serializeOne(order, user, origin, true);
  }

  function notify(userId, order, type, text, now) {
    models.notifications.create({
      id: makeId('n', 6),
      userId,
      orderId: order.id,
      type,
      text,
      createdAt: now
    });
  }

  function accept(user, orderId, origin) {
    const transaction = db.transaction(() => {
      const order = requireOrder(orderId);
      if (user.role !== 'RUNNER') {
        throw forbidden('FORBIDDEN_ROLE', '只有跑腿员可以接单，请先切换身份');
      }
      if (order.publisherId === user.id) {
        throw forbidden('OWN_ORDER', '不能接自己发布的订单');
      }
      if (order.status !== 'PENDING') {
        throw conflict('ORDER_STATE_CONFLICT', '订单已被接单或已取消，请刷新');
      }

      const now = new Date().toISOString();
      const changed = models.orders.markOngoing(order.id, user.id, now);
      if (changed !== 1) throw conflict('ORDER_STATE_CONFLICT', '订单已被其他人接走，请刷新');

      models.takeRecords.create({
        id: makeId('t', 6),
        orderId: order.id,
        takerId: user.id,
        takenAt: now,
        finishedAt: null
      });
      notify(
        order.publisherId,
        order,
        'ORDER_ACCEPTED',
        user.nickname + ' 接下了你的订单「' + order.title + '」。',
        now
      );
    });
    transaction.immediate();
    return serializeOne(requireOrder(orderId), user, origin, true);
  }

  function complete(user, orderId, origin) {
    const transaction = db.transaction(() => {
      const order = requireOrder(orderId);
      if (user.role !== 'RUNNER') {
        throw forbidden('FORBIDDEN_ROLE', '只有跑腿员可以标记完成');
      }
      if (order.runnerId !== user.id) {
        throw forbidden('FORBIDDEN_RUNNER', '只有接单的跑腿员可以标记完成');
      }
      if (order.status !== 'ONGOING') {
        throw conflict('ORDER_STATE_CONFLICT', '只有进行中的订单可以标记完成');
      }

      const now = new Date().toISOString();
      const changed = models.orders.markCompleted(order.id, user.id, now);
      if (changed !== 1) throw conflict('ORDER_STATE_CONFLICT', '订单状态已变化，请刷新');
      const finished = models.takeRecords.finish(order.id, now);
      if (finished !== 1) throw new AppError(500, 'TAKE_RECORD_MISSING', '接单记录缺失，无法完成订单');

      notify(
        order.publisherId,
        order,
        'ORDER_COMPLETED',
        user.nickname + ' 已完成你的订单「' + order.title + '」。',
        now
      );
    });
    transaction.immediate();
    return serializeOne(requireOrder(orderId), user, origin, true);
  }

  function cancel(user, orderId, origin) {
    const transaction = db.transaction(() => {
      const order = requireOrder(orderId);
      if (order.publisherId !== user.id) {
        throw forbidden('FORBIDDEN_PUBLISHER', '只有发布者可以取消订单');
      }
      if (order.status !== 'PENDING') {
        throw conflict('ORDER_STATE_CONFLICT', '只有待接单的订单可以取消');
      }
      const now = new Date().toISOString();
      const changed = models.orders.markCancelled(order.id, now);
      if (changed !== 1) throw conflict('ORDER_STATE_CONFLICT', '订单状态已变化，请刷新');
    });
    transaction.immediate();
    return serializeOne(requireOrder(orderId), user, origin, true);
  }

  function parseReviewBody(body) {
    const input = assertObject(body, '请求体必须是 JSON 对象');
    const rawScore = input.score;
    let score = NaN;
    if (typeof rawScore === 'number') score = rawScore;
    if (typeof rawScore === 'string' && /^[1-5]$/.test(rawScore.trim())) score = Number(rawScore);
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      throw badRequest('评分必须是 1~5 的整数');
    }
    const rawComment = input.comment === undefined || input.comment === null ? '' : input.comment;
    if (typeof rawComment !== 'string') throw badRequest('评价内容格式不合法');
    if (rawComment.length > 200) throw badRequest('评价内容不能超过 200 个字');
    return { score, comment: domain.cleanText(rawComment).slice(0, 200) };
  }

  function review(user, orderId, body, origin) {
    const transaction = db.transaction(() => {
      const order = requireOrder(orderId);
      if (order.publisherId !== user.id) {
        throw forbidden('FORBIDDEN_PUBLISHER', '只有订单发布者可以评价跑腿员');
      }
      if (order.status !== 'COMPLETED') {
        throw conflict('ORDER_STATE_CONFLICT', '只有已完成的订单可以评价');
      }
      if (models.reviews.exists(order.id, user.id)) {
        throw conflict('ALREADY_REVIEWED', '你已经评价过这个订单了');
      }

      const checked = parseReviewBody(body);
      const now = new Date().toISOString();
      models.reviews.create({
        id: makeId('r', 6),
        orderId: order.id,
        userId: user.id,
        score: checked.score,
        comment: checked.comment,
        createdAt: now
      });
      notify(
        order.runnerId,
        order,
        'ORDER_REVIEWED',
        user.nickname + ' 评价了你的跑腿服务「' + order.title + '」。',
        now
      );
    });
    transaction.immediate();
    return serializeOne(requireOrder(orderId), user, origin, true);
  }

  return { list, create, detail, accept, complete, cancel, review };
}

module.exports = { createOrderService };
