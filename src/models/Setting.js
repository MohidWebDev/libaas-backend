const mongoose = require('mongoose');

const settingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'store' },
  storeName: { type: String, default: 'Libaas', trim: true, maxlength: 80 },
  supportEmail: { type: String, default: '', trim: true, lowercase: true, maxlength: 254 },
  supportPhone: { type: String, default: '', trim: true, maxlength: 30 },
  lowStockThreshold: { type: Number, default: 5, min: 0, max: 1000 },
  codLimit: { type: Number, default: 100000, min: 0 },
}, { timestamps: true });

module.exports = mongoose.models.Setting || mongoose.model('Setting', settingSchema);
