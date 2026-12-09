const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  categories: { type: [String], default: [] },
  category: { type: String, required: true },
  fabricType: { type: String, required: true },
  price: { type: Number, required: true },
  order: { type: Number, required: true },
  name: { type: String, required: true },
  sku: { type: String, required: true, unique: true, uppercase: true },
  capsule: { type: String, required: true },
  material: { type: String, required: true },
  colorway: { type: String, required: true },
  description: { type: String, required: true },
  hover: { type: String, default: 'hover:bg-sage-green' },
  image: { type: String, required: true },
  alt: { type: String, default: '' },
  stock: { type: Number, default: null },
  active: { type: Boolean, default: true },
  sizes: { type: [String], default: ['XS', 'S', 'M', 'L', 'Custom'] },
  palette: { type: String, default: '' },
  gallery: { type: [String], default: [] },
  detailImage: { type: String, default: '' },
  fabric: { type: String, default: '' },
  care: { type: String, default: '' },
  delivery: { type: String, default: '' },
}, { timestamps: true, versionKey: false });

module.exports = mongoose.models.Product || mongoose.model('Product', productSchema);
