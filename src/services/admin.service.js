'use strict';

function createAdminService(options) {
  const { models } = options;

  function stats() {
    const overview = models.stats.overview();
    const finance = models.orders.completedFinance();
    return Object.assign({}, overview, {
      completedOrders: finance.count,
      completedReward: Math.round(finance.rewardCents) / 100,
      generatedAt: new Date().toISOString()
    });
  }

  return { stats };
}

module.exports = { createAdminService };
