'use strict';

const domain = require('../domain/contract');
const { DEMO_USERS } = require('../domain/demo');

function minutesAgo(now, minutes) {
  return new Date(now.getTime() - minutes * 60 * 1000).toISOString();
}

function pad(value, length) {
  return String(value).padStart(length, '0');
}

function buildSeed(now) {
  const day = pad(now.getFullYear(), 4) + pad(now.getMonth() + 1, 2) + pad(now.getDate(), 2);

  const orders = [
    {
      id: 'o_seed_own_ongoing',
      orderNo: 'PT' + day + '-0001',
      type: 'PARCEL',
      pickup: '东区菜鸟驿站',
      destination: '3 号宿舍楼 502',
      rewardCents: 650,
      note: '中通快递两件，取件码 8-2-1024，轻拿轻放，谢谢！',
      contact: '陈夏新 13800000001',
      images: ['/media/parcel.png'],
      status: 'ONGOING',
      publisherId: 'u_chen',
      runnerId: 'u_zhou',
      createdAt: minutesAgo(now, 55),
      acceptedAt: minutesAgo(now, 38)
    },
    {
      id: 'o_seed_own_pending',
      orderNo: 'PT' + day + '-0002',
      type: 'BUY',
      pickup: '一食堂瑞幸咖啡',
      destination: '图书馆三楼自习区',
      rewardCents: 500,
      note: '冰美式大杯，少冰、不加糖。到图书馆门口给我发消息。',
      contact: '陈夏新 13800000001',
      images: ['/media/coffee.png'],
      status: 'PENDING',
      publisherId: 'u_chen',
      runnerId: null,
      createdAt: minutesAgo(now, 6)
    },
    {
      id: 'o_seed_own_done',
      orderNo: 'PT' + day + '-0003',
      type: 'DELIVER',
      pickup: '行政楼一楼值班室',
      destination: '教学楼 B203',
      rewardCents: 800,
      note: '一份需要盖章的课程材料，已和值班老师说好放在门口文件袋里。',
      contact: '陈夏新 13800000001',
      images: ['/media/docs.png'],
      status: 'COMPLETED',
      publisherId: 'u_chen',
      runnerId: 'u_wang',
      createdAt: minutesAgo(now, 60 * 26),
      acceptedAt: minutesAgo(now, 60 * 25 + 40),
      completedAt: minutesAgo(now, 60 * 24 + 50)
    },
    {
      id: 'o_seed_own_cancelled',
      orderNo: 'PT' + day + '-0004',
      type: 'OTHER',
      pickup: '打印店',
      destination: '3 号宿舍楼 502',
      rewardCents: 400,
      note: '帮忙打印两份实验报告，后来自己顺路取了，订单取消。',
      contact: '陈夏新 13800000001',
      images: [],
      status: 'CANCELLED',
      publisherId: 'u_chen',
      runnerId: null,
      createdAt: minutesAgo(now, 60 * 48),
      cancelledAt: minutesAgo(now, 60 * 47 + 50)
    },
    {
      id: 'o_seed_hall_parcel',
      orderNo: 'PT' + day + '-0005',
      type: 'PARCEL',
      pickup: '东区菜鸟驿站',
      destination: '6 号宿舍楼 204',
      rewardCents: 500,
      note: '中通快递，取件码 3-2-1108，小件，一个人可以拿。',
      contact: '林小雨 13800001122',
      images: ['/media/parcel.png'],
      status: 'PENDING',
      publisherId: 'u_lin',
      runnerId: null,
      createdAt: minutesAgo(now, 14)
    },
    {
      id: 'o_seed_hall_drinks',
      orderNo: 'PT' + day + '-0006',
      type: 'BUY',
      pickup: '校门口蜜雪冰城',
      destination: '图书馆二楼',
      rewardCents: 750,
      note: '两杯柠檬水，少冰。排队时间可能有点长，接单前可以掂量一下。',
      contact: '王浩 13800002233',
      images: ['/media/drinks.png'],
      status: 'PENDING',
      publisherId: 'u_wang',
      runnerId: null,
      createdAt: minutesAgo(now, 32)
    },
    {
      id: 'o_seed_hall_docs',
      orderNo: 'PT' + day + '-0007',
      type: 'OTHER',
      pickup: '行政楼一楼',
      destination: '教学楼 B203',
      rewardCents: 1000,
      note: '一份盖章材料送到 B203 办公室，送到后拍照确认。',
      contact: '赵敏 13800003344',
      images: ['/media/docs.png'],
      status: 'PENDING',
      publisherId: 'u_zhao',
      runnerId: null,
      createdAt: minutesAgo(now, 48)
    },
    {
      id: 'o_seed_hall_deliver',
      orderNo: 'PT' + day + '-0008',
      type: 'DELIVER',
      pickup: '东区操场看台',
      destination: '4 号宿舍楼 308',
      rewardCents: 600,
      note: '一副羽毛球拍和一本教材，装在黑色袋子里。',
      contact: '周子昂 13800004455',
      images: [],
      status: 'PENDING',
      publisherId: 'u_zhou',
      runnerId: null,
      createdAt: minutesAgo(now, 65)
    }
  ];

  const notifications = [
    {
      id: 'n_seed_accept',
      userId: 'u_chen',
      orderId: 'o_seed_own_ongoing',
      type: 'ORDER_ACCEPTED',
      text: '周子昂 接下了你的订单「代取快递｜东区菜鸟驿站 → 3 号宿舍楼 502」。',
      isRead: 0,
      createdAt: minutesAgo(now, 38)
    },
    {
      id: 'n_seed_done',
      userId: 'u_chen',
      orderId: 'o_seed_own_done',
      type: 'ORDER_COMPLETED',
      text: '王浩 已完成你的订单「代送物品｜行政楼一楼值班室 → 教学楼 B203」。',
      isRead: 1,
      createdAt: minutesAgo(now, 60 * 24 + 50)
    }
  ];

  return { orders, notifications };
}

function seedDatabase(db, nowInput) {
  const now = nowInput || new Date();
  const seededAt = now.toISOString();
  const seed = buildSeed(now);

  const insertUser = db.prepare(`
    INSERT INTO users (id, openid, nickname, student_no, college, avatar_emoji, role, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      id, order_no, type, title, pickup, destination, reward_cents, note, contact,
      status, publisher_id, runner_id, created_at, accepted_at, completed_at, cancelled_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertImage = db.prepare('INSERT INTO order_images (order_id, position, path) VALUES (?, ?, ?)');
  const insertTake = db.prepare(`
    INSERT INTO take_records (id, order_id, taker_id, taken_at, finished_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertNotification = db.prepare(`
    INSERT INTO notifications (id, user_id, order_id, type, text, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const run = db.transaction(() => {
    for (const user of DEMO_USERS) {
      insertUser.run(
        user.id,
        user.openid,
        user.nickname,
        user.studentNo,
        user.college,
        user.avatarEmoji,
        user.role,
        seededAt
      );
    }

    for (const order of seed.orders) {
      const title = domain.buildOrderTitle(order);
      insertOrder.run(
        order.id,
        order.orderNo,
        order.type,
        title,
        order.pickup,
        order.destination,
        order.rewardCents,
        order.note || '',
        order.contact,
        order.status,
        order.publisherId,
        order.runnerId || null,
        order.createdAt,
        order.acceptedAt || null,
        order.completedAt || null,
        order.cancelledAt || null
      );
      (order.images || []).forEach((imagePath, index) => insertImage.run(order.id, index, imagePath));
      if (order.runnerId) {
        insertTake.run(
          't_seed_' + order.id.replace(/^o_seed_/, ''),
          order.id,
          order.runnerId,
          order.acceptedAt,
          order.completedAt || null
        );
      }
    }

    for (const notification of seed.notifications) {
      insertNotification.run(
        notification.id,
        notification.userId,
        notification.orderId,
        notification.type,
        notification.text,
        notification.isRead,
        notification.createdAt
      );
    }
  });

  run();
}

function ensureSeed(db, options) {
  const count = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (count > 0) return false;
  seedDatabase(db, options && options.now);
  return true;
}

module.exports = { buildSeed, seedDatabase, ensureSeed };
