const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const initialProducts = require('../data/products');
const Cart = require('../models/Cart');
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');

let connectionPromise;
let modelInitPromise;
let seedPromise;

async function seedInitialData() {
  try {
    await Product.bulkWrite(initialProducts.map((product) => ({
      updateOne: {
        filter: { id: product.id },
        update: { $setOnInsert: product },
        upsert: true,
      },
    })));
  } catch (error) {
    if (error.code !== 11000) throw error;
    const seededProductCount = await Product.countDocuments({
      id: { $in: initialProducts.map((product) => product.id) },
    });
    if (seededProductCount !== initialProducts.length) throw error;
  }

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail && !adminPassword) return;
  if (!adminEmail || !adminPassword) {
    throw new Error('Both ADMIN_EMAIL and ADMIN_PASSWORD must be configured');
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'changeme' || process.env.JWT_SECRET.length < 32) {
    throw new Error('Configure a unique JWT_SECRET of at least 32 characters before enabling admin access');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error('ADMIN_EMAIL must be a valid email address');
  }
  if (adminPassword.length < 12) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters');
  }

  const existingAdmin = await User.findOne({ email: adminEmail }).select('role');
  if (existingAdmin) {
    if (existingAdmin.role !== 'admin') {
      throw new Error('ADMIN_EMAIL already belongs to a non-admin account');
    }
    return;
  }

  const passwordHash = await bcrypt.hash(adminPassword, 12);
  try {
    await User.create({
      firstName: 'Atelier',
      lastName: 'Admin',
      email: adminEmail,
      passwordHash,
      role: 'admin',
      atelier: 'lahore',
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const user = await User.findOne({ email: adminEmail }).select('role');
    if (user?.role !== 'admin') throw error;
  }
}

async function connectDB() {
  const { MONGO_URI } = process.env;

  if (!MONGO_URI) {
    throw new Error('MONGO_URI is not defined');
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'changeme' || process.env.JWT_SECRET.length < 32) {
    throw new Error('Configure a unique JWT_SECRET of at least 32 characters');
  }

  if (mongoose.connection.readyState !== 1) {
    if (!connectionPromise) {
      connectionPromise = mongoose.connect(MONGO_URI)
        .then(() => {
          console.log('MongoDB connected');
        })
        .catch((error) => {
          connectionPromise = null;
          throw error;
        });
    }
    await connectionPromise;
  }

  if (!modelInitPromise) {
    modelInitPromise = Promise.all([User.init(), Product.init(), Cart.init(), Order.init()])
      .catch((error) => {
        modelInitPromise = null;
        throw error;
      });
  }
  await modelInitPromise;

  if (!seedPromise) {
    seedPromise = seedInitialData().catch((error) => {
      seedPromise = null;
      throw error;
    });
  }
  await seedPromise;
}

module.exports = connectDB;
