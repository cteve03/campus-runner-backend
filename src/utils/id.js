'use strict';

const crypto = require('node:crypto');

function makeId(prefix, bytes) {
  return prefix + '_' + crypto.randomBytes(bytes || 6).toString('hex');
}

function makeTokenId() {
  return crypto.randomBytes(12).toString('hex');
}

module.exports = { makeId, makeTokenId };
