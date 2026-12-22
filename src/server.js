'use strict';

const { createApp } = require('./app');

const app = createApp();
const config = app.locals.config;

const server = app.listen(config.port, config.host, () => {
  console.log('橙风跑腿后端已启动');
  console.log('健康检查：http://' + config.host + ':' + config.port + '/api/health');
  console.log('H5 联调页：http://' + config.host + ':' + config.port + '/web/');
  console.log('数据库：' + config.dbPath);
  console.log('上传目录：' + config.uploadDir);
  console.log('登录模式：' + (config.demoLogin ? '课程演示登录（DEMO_LOGIN=true）' : '微信 code2session'));
});

server.on('error', (error) => {
  console.error('服务启动失败：' + error.message);
  try { app.locals.close(); } catch (closeError) { /* 忽略关闭异常 */ }
  process.exit(1);
});

let closing = false;
function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log('收到 ' + signal + '，正在关闭服务…');
  server.close(() => {
    app.locals.close();
    process.exit(0);
  });
  setTimeout(() => {
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  }, 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
