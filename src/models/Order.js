const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  id: String,
  productId: { type: String, required: true },
  name: { type: String, required: true },
  sku: String,
  price: { type: Number, required: true },
  image: String,
  alt: String,
  material: String,
  colorway: String,
  color: { type: String, required: true },
  size: { type: String, required: true },
  quantity: { type: Number, required: true },
  note: String,
}, { _id: false });

const addressSchema = new mongoose.Schema({
  fullName: { type: String, required: true },
  phone: { type: String, required: true },
  street: { type: String, required: true },
  city: { type: String, required: true },
  postalCode: { type: String, required: true },
}, { _id: false });

const orderSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  reference: { type: String, required: true, unique: true },
  items: { type: [orderItemSchema], required: true },
  address: { type: addressSchema, required: true },
  deliveryMethod: { type: String, required: true },
  paymentMethod: { type: String, required: true },
  paymentStatus: { type: String, required: true },
  status: { type: String, required: true, index: true },
  giftNote: { type: String, default: '' },
  subtotal: { type: Number, required: true },
  total: { type: Number, required: true },
  dispatchedAt: String,
  deliveredAt: String,
  statusUpdatedAt: String,
}, { timestamps: true });

module.exports = mongoose.models.Order || mongoose.model('Order', orderSchema);
