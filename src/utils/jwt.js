'use strict';

const jwt = require('jsonwebtoken');

function signAccessToken(user, config) {
  return jwt.sign({ sub: user.id, typ: 'access' }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
    issuer: config.jwtIssuer,
    audience: config.jwtAudience
  });
}

function verifyAccessToken(token, config) {
  return jwt.verify(token, config.jwtSecret, {
    algorithms: ['HS256'],
    issuer: config.jwtIssuer,
    audience: config.jwtAudience
  });
}

module.exports = { signAccessToken, verifyAccessToken };
