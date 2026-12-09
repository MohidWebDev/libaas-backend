const mongoose = require('mongoose');

const settingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'store' },
  lowStockThreshold: { type: Number, default: 5, min: 0, max: 1000 },
  codLimit: { type: Number, default: 100000, min: 0 },
}, { timestamps: true });

module.exports = mongoose.models.Setting || mongoose.model('Setting', settingSchema);
