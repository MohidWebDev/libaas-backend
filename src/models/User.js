const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  firstName: { type: String, required: true, trim: true, maxlength: 50 },
  lastName: { type: String, default: '', trim: true, maxlength: 50 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  atelier: { type: String, default: 'lahore', enum: ['lahore', 'karachi', 'islamabad', 'international'] },
  phone: { type: String, default: '' },
  favoritePalette: { type: String, default: '' },
  newsletter: { type: Boolean, default: false },
  role: { type: String, default: 'customer', enum: ['customer', 'staff', 'admin'] },
  active: { type: Boolean, default: true },
  passwordChangedAt: { type: Date },
}, { timestamps: true });

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
