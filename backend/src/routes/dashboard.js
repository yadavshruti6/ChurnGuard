const express = require('express');
const Customer = require('../models/Customer');
const Prediction = require('../models/Prediction');

const router = express.Router();

// GET /api/dashboard — all figures computed from real stored data.
router.get('/', async (req, res, next) => {
  try {
    const owner = req.user._id;
    const [totalCustomers, customers, riskAgg, contractAgg] = await Promise.all([
      Customer.countDocuments({ owner }),
      Customer.find({ owner }).select('MonthlyCharges riskLevel churnProbability name email company Contract createdAt').sort({ churnProbability: -1 }),
      Customer.aggregate([
        { $match: { owner } },
        { $group: { _id: '$riskLevel', count: { $sum: 1 } } },
      ]),
      Customer.aggregate([
        { $match: { owner } },
        { $group: { _id: '$Contract', total: { $sum: 1 }, highRisk: { $sum: { $cond: [{ $eq: ['$riskLevel', 'high'] }, 1, 0] } }, avgRisk: { $avg: '$churnProbability' } } },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const riskDistribution = { low: 0, medium: 0, high: 0, unscored: 0 };
    for (const r of riskAgg) if (r._id in riskDistribution) riskDistribution[r._id] = r.count;

    const scored = customers.filter((c) => c.churnProbability != null);
    const avgChurnRisk = scored.length
      ? Math.round((scored.reduce((s, c) => s + c.churnProbability, 0) / scored.length) * 10000) / 10000
      : 0;
    const revenueAtRisk = Math.round(
      customers.filter((c) => c.riskLevel === 'high').reduce((s, c) => s + (c.MonthlyCharges || 0), 0) * 100
    ) / 100;

    const topRiskCustomers = customers
      .filter((c) => c.riskLevel === 'high')
      .slice(0, 10)
      .map((c) => ({ id: c._id, name: c.name, email: c.email, company: c.company, MonthlyCharges: c.MonthlyCharges, churnProbability: c.churnProbability, riskLevel: c.riskLevel }));

    // Monthly trend from prediction history (last 6 months, by month).
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    const trend = await Prediction.aggregate([
      { $match: { owner, createdAt: { $gte: sixMonthsAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 }, avgRisk: { $avg: '$churnProbability' }, highRisk: { $sum: { $cond: [{ $eq: ['$riskLevel', 'high'] }, 1, 0] } } } },
      { $sort: { _id: 1 } },
    ]);

    res.json({
      success: true,
      data: {
        totalCustomers,
        avgChurnRisk,
        revenueAtRisk,
        highRiskCount: riskDistribution.high,
        riskDistribution,
        churnByContract: contractAgg.map((c) => ({
          contract: c._id, total: c.total, highRisk: c.highRisk,
          avgRisk: c.avgRisk == null ? null : Math.round(c.avgRisk * 10000) / 10000,
        })),
        topRiskCustomers,
        monthlyTrend: trend.map((t) => ({ month: t._id, predictions: t.count, avgRisk: Math.round(t.avgRisk * 10000) / 10000, highRisk: t.highRisk })),
      },
    });
  } catch (e) { next(e); }
});

module.exports = router;
