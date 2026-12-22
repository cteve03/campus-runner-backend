'use strict';

/**
 * 课程演示账号。生产环境应关闭 DEMO_LOGIN，改为微信 code2session 创建/识别用户。
 * 演示账号与实验四前端、种子订单的 publisherId / runnerId 保持一致。
 */
const DEMO_LOGIN_CODES = Object.freeze({
  'demo:chen': 'u_chen',
  'demo:lin': 'u_lin',
  'demo:wang': 'u_wang',
  'demo:zhao': 'u_zhao',
  'demo:zhou': 'u_zhou',
  'demo:admin': 'u_admin'
});

const DEMO_USERS = Object.freeze([
  {
    id: 'u_chen',
    openid: 'demo_chen',
    nickname: '陈夏新',
    studentNo: '116902024005',
    college: '计算机科学与技术',
    avatarEmoji: '🧑‍💻',
    role: 'USER'
  },
  {
    id: 'u_lin',
    openid: 'demo_lin',
    nickname: '林小雨',
    studentNo: '116902024018',
    college: '软件工程',
    avatarEmoji: '👩‍🎓',
    role: 'USER'
  },
  {
    id: 'u_wang',
    openid: 'demo_wang',
    nickname: '王浩',
    studentNo: '116902024032',
    college: '网络工程',
    avatarEmoji: '🧑‍🎓',
    role: 'RUNNER'
  },
  {
    id: 'u_zhao',
    openid: 'demo_zhao',
    nickname: '赵敏',
    studentNo: '116902024047',
    college: '数字媒体技术',
    avatarEmoji: '👩‍💻',
    role: 'RUNNER'
  },
  {
    id: 'u_zhou',
    openid: 'demo_zhou',
    nickname: '周子昂',
    studentNo: '116902024053',
    college: '网络工程',
    avatarEmoji: '🏃',
    role: 'RUNNER'
  },
  {
    id: 'u_admin',
    openid: 'demo_admin',
    nickname: '运营管理员',
    studentNo: '',
    college: '学生工作处',
    avatarEmoji: '🛡️',
    role: 'ADMIN'
  }
]);

const SELF_SELECTABLE_ROLES = Object.freeze(['USER', 'RUNNER']);

module.exports = { DEMO_LOGIN_CODES, DEMO_USERS, SELF_SELECTABLE_ROLES };
