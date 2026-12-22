'use strict';

const { AppError, badRequest, forbidden, unauthorized } = require('../utils/errors');
const { signAccessToken, verifyAccessToken } = require('../utils/jwt');
const { assertObject, requiredString } = require('../utils/validation');
const { DEMO_LOGIN_CODES, SELF_SELECTABLE_ROLES } = require('../domain/demo');
const { makeId } = require('../utils/id');

function createAuthService(options) {
  const { config, models } = options;

  function publicUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      nickname: user.nickname,
      studentNo: user.studentNo || '',
      college: user.college || '',
      avatarEmoji: user.avatarEmoji || '🙂',
      role: user.role
    };
  }

  function summaryFor(userId) {
    return models.summary.forUser(userId);
  }

  function issueSession(user) {
    return {
      token: signAccessToken(user, config),
      user: publicUser(user),
      summary: summaryFor(user.id)
    };
  }

  async function wechatLogin(code) {
    if (!config.wxAppId || !config.wxSecret) {
      throw new AppError(503, 'WX_NOT_CONFIGURED', '微信登录服务尚未配置');
    }
    const url = new URL('https://api.weixin.qq.com/sns/jscode2session');
    url.searchParams.set('appid', config.wxAppId);
    url.searchParams.set('secret', config.wxSecret);
    url.searchParams.set('js_code', code);
    url.searchParams.set('grant_type', 'authorization_code');

    let response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    } catch (error) {
      throw new AppError(502, 'WX_LOGIN_FAILED', '微信登录服务暂时不可用，请稍后再试');
    }
    if (!response.ok) {
      throw new AppError(502, 'WX_LOGIN_FAILED', '微信登录服务暂时不可用，请稍后再试');
    }
    let payload;
    try {
      payload = await response.json();
    } catch (error) {
      throw new AppError(502, 'WX_LOGIN_FAILED', '微信登录服务返回格式异常');
    }
    if (!payload || !payload.openid) {
      throw new AppError(401, 'WX_LOGIN_FAILED', '微信登录失败，请重新进入小程序');
    }

    let user = models.users.findByOpenid(payload.openid);
    if (!user) {
      user = models.users.create({
        id: makeId('u', 8),
        openid: payload.openid,
        nickname: '微信用户',
        studentNo: '',
        college: '',
        avatarEmoji: '🙂',
        role: 'USER',
        createdAt: new Date().toISOString()
      });
    }
    return user;
  }

  async function login(body) {
    const input = assertObject(body, '登录请求体必须是 JSON 对象');
    const code = requiredString(input.code, '缺少微信登录 code', 512);

    let user = null;
    if (config.demoLogin && DEMO_LOGIN_CODES[code]) {
      user = models.users.findById(DEMO_LOGIN_CODES[code]);
    } else if (config.demoLogin && !config.wxAppId && !config.wxSecret) {
      // 课程演示：实验四的 wx.login code 没有对应的真实小程序密钥时，回落到默认演示账号。
      user = models.users.findById(config.defaultDemoUserId);
    } else if (config.wxAppId && config.wxSecret) {
      user = await wechatLogin(code);
    } else if (config.demoLogin) {
      user = models.users.findById(config.defaultDemoUserId);
    } else {
      throw new AppError(503, 'WX_NOT_CONFIGURED', '微信登录服务尚未配置');
    }

    if (!user) throw new AppError(500, 'SEED_MISSING', '演示账号未初始化');
    return issueSession(user);
  }

  function authenticate(token) {
    if (!token) throw unauthorized();
    let payload;
    try {
      payload = verifyAccessToken(token, config);
    } catch (error) {
      throw unauthorized('登录已过期，请重新登录');
    }
    if (!payload || payload.typ !== 'access' || typeof payload.sub !== 'string') {
      throw unauthorized('登录已过期，请重新登录');
    }
    // 角色不入 token：每次请求都从数据库读取当前角色，身份切换立即生效、也便于后续禁用账号。
    const user = models.users.findById(payload.sub);
    if (!user) throw unauthorized('登录已过期，请重新登录');
    return user;
  }

  function me(user) {
    return { user: publicUser(user), summary: summaryFor(user.id) };
  }

  function switchRole(user, body) {
    if (!config.allowSelfRoleSwitch) {
      throw forbidden('ROLE_SWITCH_DISABLED', '当前环境不允许自行切换身份');
    }
    const input = assertObject(body);
    const role = String(input.role || '').trim().toUpperCase();
    if (!SELF_SELECTABLE_ROLES.includes(role)) {
      throw badRequest('角色只能是 USER 或 RUNNER');
    }
    if (user.role === 'ADMIN') {
      throw forbidden('FORBIDDEN_ROLE', '管理员账号不能切换为普通用户或跑腿员');
    }
    const updated = models.users.updateRole(user.id, role);
    return { user: publicUser(updated), summary: summaryFor(updated.id) };
  }

  return { login, authenticate, me, switchRole, publicUser, summaryFor };
}

module.exports = { createAuthService };
