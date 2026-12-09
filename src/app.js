const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { Readable } = require('stream');
const { v2: cloudinary } = require('cloudinary');
const mongoose = require('mongoose');
const User = require('./models/User');
const Product = require('./models/Product');
const Cart = require('./models/Cart');
const Order = require('./models/Order');
const Setting = require('./models/Setting');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');
const verifyToken = require('./middleware/requireAuth');
const createRequireAdmin = require('./middleware/requireAdmin');
const uploadProductImages = require('./middleware/uploadProductImages');
const connectDB = require('./config/db');
// Verifies the token, then makes sure the account still exists and is active,
// so deactivating or deleting a customer takes effect immediately.
function requireAuth(req, res, next) {
  verifyToken(req, res, async (error) => {
    if (error) return next(error);
    try {
      const account = mongoose.isValidObjectId(req.user?.sub)
        ? await User.findById(req.user.sub).select('active passwordChangedAt')
        : null;
      if (!account || account.active === false) {
        return res.status(401).json({ status: 'error', message: 'This account is no longer active' });
      }
      // A password reset by an admin signs out every session issued before it.
      if (account.passwordChangedAt && (req.user.iat || 0) * 1000 < account.passwordChangedAt.getTime()) {
        return res.status(401).json({ status: 'error', message: 'Your password was changed. Please sign in again.' });
      }
      return next();
    } catch (lookupError) {
      return next(lookupError);
    }
  });
}

function getUserById(userId) {
  return mongoose.isValidObjectId(userId) ? User.findById(userId) : null;
}

function toAdminOrder(order, customer) {
  const data = typeof order.toObject === 'function' ? order.toObject() : { ...order };
  const linkedCustomer = customer || (
    data.userId && typeof data.userId === 'object' && data.userId.firstName
      ? data.userId
      : null
  );
  const userId = linkedCustomer?._id?.toString() || data.userId?.toString();
  delete data._id;
  delete data.__v;
  delete data.userId;
  return {
    ...data,
    clientId: userId,
    clientName: linkedCustomer
      ? `${linkedCustomer.firstName} ${linkedCustomer.lastName}`.trim()
      : data.address?.fullName || 'Libaas Client',
    clientEmail: linkedCustomer?.email || '',
  };
}

// Online customers only: admin and staff accounts are never managed from the users page.
const customerFilter = { role: { $nin: ['admin', 'staff'] } };

function toAdminUser(user, orderStats = {}) {
  return {
    id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    name: `${user.firstName} ${user.lastName}`.trim(),
    email: user.email,
    phone: user.phone || '',
    atelier: user.atelier || 'lahore',
    favoritePalette: user.favoritePalette || '',
    newsletter: Boolean(user.newsletter),
    status: user.active === false ? 'inactive' : 'active',
    orderCount: orderStats.orderCount || 0,
    orderValue: orderStats.orderValue || 0,
  };
}

function toProfile(user) {
  return {
    id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    name: `${user.firstName} ${user.lastName}`.trim(),
    email: user.email,
    phone: user.phone || '',
    atelier: user.atelier || 'lahore',
    favoritePalette: user.favoritePalette || '',
    newsletter: Boolean(user.newsletter),
    role: user.role || 'customer',
  };
}

function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' },
  );
}

function getStoreSettings() {
  return Setting.findOneAndUpdate(
    { key: 'store' },
    { $setOnInsert: { key: 'store' } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean();
}

function toSettings(settings) {
  return {
    storeName: settings.storeName,
    supportEmail: settings.supportEmail || '',
    supportPhone: settings.supportPhone || '',
    lowStockThreshold: settings.lowStockThreshold,
    codLimit: settings.codLimit,
    updatedAt: settings.updatedAt,
  };
}

const requireAdmin = createRequireAdmin(User);
const defaultProductSizes = ['XS', 'S', 'M', 'L', 'Custom'];
const app = express();
const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
if (process.env.NODE_ENV !== 'production') {
  allowedOrigins.push('http://localhost:5173');
}
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

function getHoverStyle(colorway) {
  const normalizedColorway = colorway.toLowerCase();
  if (normalizedColorway.includes('blue')) return 'hover:bg-powder-blue';
  if (normalizedColorway.includes('blush') || normalizedColorway.includes('pink')) return 'hover:bg-blush-pink';
  if (normalizedColorway.includes('lavender') || normalizedColorway.includes('ivory')) return 'hover:bg-soft-lavender';
  if (normalizedColorway.includes('sand')) return 'hover:bg-sand-beige';
  return 'hover:bg-sage-green';
}

function getImageFileType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { extension: '.jpg', mimeType: 'image/jpeg' };
  }
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { extension: '.png', mimeType: 'image/png' };
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return { extension: '.webp', mimeType: 'image/webp' };
  }
  return null;
}

function uploadToCloudinary(buffer, mimeType) {
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    throw new Error('Cloudinary environment variables are not configured');
  }

  return new Promise((resolve, reject) => {
    const upload = cloudinary.uploader.upload_stream(
      { folder: 'libaas', resource_type: 'image', allowed_formats: ['jpg', 'jpeg', 'png', 'webp'] },
      (error, result) => {
        if (error) return reject(error);
        if (!result?.secure_url) return reject(new Error('Cloudinary did not return an image URL'));
        return resolve(result.secure_url);
      },
    );
    Readable.from(buffer).pipe(upload);
  });
}

function serializeProduct(product) {
  const serialized = typeof product.toObject === 'function' ? product.toObject() : { ...product };
  delete serialized._id;
  delete serialized.__v;
  return serialized;
}

function serializeOrder(order) {
  const serialized = typeof order.toObject === 'function' ? order.toObject() : { ...order };
  delete serialized._id;
  delete serialized.__v;
  delete serialized.userId;
  return serialized;
}

function isHttpUrl(value) {
  if (typeof value !== 'string' || !value) return false;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function normalizeProductInput(body, currentProduct, nextOrder = 1) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Product details are required' };
  }

  const name = typeof body.name === 'string' ? body.name.trim() : currentProduct?.name || '';
  const sku = typeof body.sku === 'string' ? body.sku.trim().toUpperCase() : currentProduct?.sku || '';
  const capsule = typeof body.capsule === 'string' ? body.capsule.trim() : currentProduct?.capsule || '';
  const category = body.category ?? currentProduct?.category;
  const fabricType = body.fabricType ?? currentProduct?.fabricType;
  const material = typeof body.material === 'string' ? body.material.trim() : currentProduct?.material || '';
  const colorway = typeof body.colorway === 'string' ? body.colorway.trim() : currentProduct?.colorway || '';
  const description = typeof body.description === 'string'
    ? body.description.trim()
    : currentProduct?.description || '';
  const image = typeof body.image === 'string' ? body.image.trim() : currentProduct?.image || '';
  const submittedGallery = body.gallery === undefined
    ? currentProduct?.gallery && image === currentProduct.image
      ? currentProduct.gallery
      : currentProduct && image === currentProduct.image
        ? undefined
        : [image]
    : body.gallery;
  const gallery = Array.isArray(submittedGallery)
    ? submittedGallery.map((item) => typeof item === 'string' ? item.trim() : '')
    : submittedGallery;
  const sizes = body.sizes === undefined
    ? currentProduct?.sizes || defaultProductSizes
    : body.sizes;
  const alt = typeof body.alt === 'string' ? body.alt.trim() : currentProduct?.alt || name;
  const price = body.price === undefined ? currentProduct?.price : body.price;
  const stock = body.stock === undefined
    ? currentProduct?.stock ?? null
    : body.stock;
  const active = body.active === undefined
    ? currentProduct?.active ?? true
    : body.active;

  if (!name || name.length > 100) return { error: 'Name is required and must be 100 characters or fewer' };
  if (!/^[A-Z0-9][A-Z0-9._-]{1,39}$/.test(sku)) return { error: 'Enter a valid SKU (2–40 letters, numbers, dots, underscores, or hyphens)' };
  if (!capsule || capsule.length > 80) return { error: 'Capsule is required and must be 80 characters or fewer' };
  if (!['pret', 'formals'].includes(category)) return { error: 'Select Pret or Formals as the category' };
  if (!['organza', 'silk', 'cotton', 'lawn', 'other'].includes(fabricType)) return { error: 'Select a valid fabric type' };
  if (!Number.isSafeInteger(price) || price < 1 || price > 100000000) return { error: 'Price must be a positive whole number' };
  if (!material || material.length > 140) return { error: 'Material is required and must be 140 characters or fewer' };
  if (!colorway || colorway.length > 80) return { error: 'Colorway is required and must be 80 characters or fewer' };
  if (!description || description.length > 1200) return { error: 'Description is required and must be 1,200 characters or fewer' };
  if (!image || image.length > 2048) return { error: 'A valid product image URL is required' };
  if (!isHttpUrl(image)) return { error: 'Enter a valid product image URL' };
  if (gallery !== undefined && (
    !Array.isArray(gallery)
    || gallery.length < 1
    || gallery.length > 5
    || gallery.some((imageUrl) => !imageUrl || imageUrl.length > 2048 || !isHttpUrl(imageUrl))
  )) {
    return { error: 'Add between one and five valid product images' };
  }
  if (gallery && gallery[0] !== image) return { error: 'The first gallery image must be the primary image' };
  if (
    !Array.isArray(sizes)
    || sizes.length < 1
    || sizes.length > 5
    || new Set(sizes).size !== sizes.length
    || sizes.some((size) => !['XS', 'S', 'M', 'L', 'Custom'].includes(size))
  ) {
    return { error: 'Select at least one valid size' };
  }
  if (alt.length > 180) return { error: 'Image description must be 180 characters or fewer' };
  if (stock !== null && (!Number.isSafeInteger(stock) || stock < 0)) return { error: 'Stock must be a non-negative whole number or left blank' };
  if (typeof active !== 'boolean') return { error: 'Availability must be active or archived' };

  const categories = [category];
  if (['organza', 'silk'].includes(fabricType)) categories.push(fabricType);

  const product = {
    ...currentProduct,
    name,
    sku,
    capsule,
    category,
    fabricType,
    categories,
    price,
    material,
    colorway,
    sizes,
    palette: colorway,
    description,
    image,
    alt: alt || name,
    stock,
    active,
    hover: getHoverStyle(colorway),
  };
  delete product._id;
  delete product.__v;
  if (gallery) product.gallery = gallery;

  if (!currentProduct) {
    product.detailImage = image;
    product.gallery = [image];
    product.fabric = material;
    product.care = 'Please follow the care instructions provided with the garment.';
    product.delivery = 'Contact the atelier for current delivery and tailoring details.';
    product.order = nextOrder;
  } else if (currentProduct.image !== image) {
    product.detailImage = image;
  }

  return { product };
}

async function hasDuplicateSku(sku, exceptId) {
  const query = { sku: sku.toUpperCase() };
  if (exceptId) query.id = { $ne: exceptId };
  return Boolean(await Product.exists(query));
}

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
}));
app.use(express.json());
app.use(morgan('dev'));
app.use(async (req, res, next) => {
  try {
    await connectDB();
    return next();
  } catch (error) {
    return next(error);
  }
});

app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'Libaas API', health: '/api/health' });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/home', async (req, res) => {
  const homeData = {
    heroImage: 'https://lh3.googleusercontent.com/aida/ALJJyrCYlCrBB3L9278BB38jgF0Xnv6ZfnyvBRn8zt54J5QcUIs4COxvUkk4b9dek8wvR9kkD32LaDMqqJJgEQ5ZXZn0nwIxcAeindhv4EMCZPBla3sOI1jV4KMXWwCvzeWWF4XSqxNk6URU_dN_2CjmbK8QzOzM9GsffUFUBUi5VPzzq2Xrzs48Dx8Juqf8E3qUPseUUGYN9JlOS60S9cT59iMlgskT-obb_SZXftmqcJoDGO9B4Thk2BPGSnQBaXcuBg',
    collections: [
      {
        theme: 'blush',
        background: 'bg-blush-pink',
        palette: 'Blush Pink & Sage Green',
        title: 'Gulzar Festive',
        description: 'Sheer organza layered with botanical resham and fine sage threadwork.',
        image: 'https://lh3.googleusercontent.com/aida/ALJJyrBqMkIdwd22OLzdOR7c457wf40bVl35c3MMXT-wcSnNSnjsuy3dhH2peOgpPYgcCjkbUo_JFp20Y7keaml1SlPpL9yFkZHQ56LgYaGLZg1zrWAQs3L7k4NnBqxAToGvalNOwS5rUF6J0BS_OccgpfE_-q0U_2dOpHD342Yc4RUwovGae5pz2oDJBdQISzTHL1Ok55FhMgA-GsZbKrNuvKFI14wLcoH7hup2rA_7_2PnfBClXsN1ONguR8Hn94_0jQ',
        alt: 'Gulzar Festive blush pink organza ensemble',
      },
      {
        theme: 'blue',
        background: 'bg-powder-blue',
        palette: 'Powder Blue & Sand Beige',
        title: 'Sahil Summer Pret',
        description: 'Airy cotton chikankari tailored with relaxed sand-toned separates.',
        image: 'https://lh3.googleusercontent.com/aida/ALJJyrDb88rD56fq2jHZ5qXNMNvuSXCs5dgsu-jyVOjLD1nEQUPy7nyyr-ltJfGe1Sxs4kCISfahzmIjyHhS6sO46bvfMrdrR8IV5fsB-X-kUUJSzl67Uxx0dSmGGTVDc25J5TKlkovfYJYsnMv86yi3hflTTc_IPqU9WDiyROu5Mnz96KjMT89SFJpaxnugc3GOLGbOwoXav-fV8WfNn8MDR6Dj3mFqHsOZMtd0y-UZ1Pnx0VwS0ILyihFPB0vPYlPi',
        alt: 'Sahil Summer Pret powder blue kurta',
      },
      {
        theme: 'lavender',
        background: 'bg-soft-lavender',
        palette: 'Soft Lavender & Ivory',
        title: 'Noor Evening Silks',
        description: 'Luminous raw silk finished with ivory borders and quiet gold tilla.',
        image: 'https://lh3.googleusercontent.com/aida/ALJJyrD3zMFlDJEYCxoVoBIBYUUhPipV6XHCG6BGNAsSfAdbIdPHTt6gSxrUvDheiB62yAnpzxxlorDoQHvbqqHLXAD0MGO1X4MQYVGk22W9K27ukp9mym427mCOTY-s7hgYaJkQhGMbDYBHgd1rB4Bj0nu_XqnrgSCoXXi4s-eUUsQsm23OUuCAlNceLrcfkqkpR9bXkg_DSGRGYGfzSdiGhFTRu6oDZx1E_BPdYGmauBPDP4f0BpF7hGPCBaTvungD0Ek25Q',
        alt: 'Noor Evening Silks lavender raw silk suit',
      },
    ],
    arrivals: [],
    atelierImage: 'https://lh3.googleusercontent.com/aida/ALJJyrAtCfcuLGqtUef-vGCCyXyR3NRAO9_JWrkFp9Osdxt4taD4U6KcTCnNl14ZT1dSWKA-QtZRNPyauyEkl5uPP9hJuOOA9IFDu20jDOsdUIOXnP6LcZ86mrrUwsMe5YniyDhUguKV-OHmHvDyTrIXYsmk71LBMdvogt3sB57447gJygGQzWGSD5iCmIwp8aqHZWVNEBt1DetRx0tea8CNhxPPrYZ21HeR_VqigGjaD8wPcTwzm2WLDKM0r_KrzsnVKAKj',
  };
  const products = await Product.find({ active: true }).sort({ order: 1 }).limit(4).lean();
  homeData.arrivals = products.map((product) => ({
      id: product.id,
      name: product.name,
      material: product.material,
      price: `PKR ${product.price.toLocaleString('en-PK')}`,
      hoverBackground: product.hover,
      image: product.image,
      alt: product.alt,
  }));

  return res.json(homeData);
});

  app.get('/api/products', async (req, res) => {
    const products = await Product.find({ active: true }).sort({ order: 1 }).lean();
    return res.json({ products });
  });

  app.get('/api/products/:productId', async (req, res) => {
    const product = await Product.findOne({ id: req.params.productId, active: true }).lean();
    if (!product || !product.active) {
      return res.status(404).json({ status: 'error', message: 'Product not found' });
    }

    const detailExtras = product.id === 'product-2' ? {
      image: 'https://lh3.googleusercontent.com/aida/ALJJyrDJ9XnhPiIMJ2ooF8UI96mbKam3rkXl-k3X5Zgwbv0bI_c0MMTIgAAlVHbVx5xzxv5ip4hiZsxdrRbde1BqSO50GjG6vahBZ44EhdHsEDiuuPp4lczkJ5SM_fyK2AoCt5fI3fnOYG-2SIQaXOXgag9Uz2tSVqXa87ySTExeF0cShADM4BJ-SQXsm3SnWtTrytJD8A0seZAOvPICA0GqSwxb2AmsyKJrlyj6YOOqrsTXeycNmb40On-O1RAOPV77',
      palette: 'Powder Blue & Sand Beige',
      gallery: [
        'https://lh3.googleusercontent.com/aida/ALJJyrDJ9XnhPiIMJ2ooF8UI96mbKam3rkXl-k3X5Zgwbv0bI_c0MMTIgAAlVHbVx5xzxv5ip4hiZsxdrRbde1BqSO50GjG6vahBZ44EhdHsEDiuuPp4lczkJ5SM_fyK2AoCt5fI3fnOYG-2SIQaXOXgag9Uz2tSVqXa87ySTExeF0cShADM4BJ-SQXsm3SnWtTrytJD8A0seZAOvPICA0GqSwxb2AmsyKJrlyj6YOOqrsTXeycNmb40On-O1RAOPV77',
        'https://lh3.googleusercontent.com/aida/ALJJyrBKJWeUuDxv-RZMcqF7rjVnv963ixeu2MY-EmSBzmbLEDaqTEbzprKP44S3TwYufB2XoAc7K_WWqQGg2MH1xR0cIIgFOHCQLqPE53RLWkDZ381W-BJtUSJ9fR6J6jyEfzV3WlYsettNNsD0QYHp9yC3qwdP4XYjuT-ZmLgICiKjAMSu94oJN0pFlcWIt0r47SyK4s2GFfcoQpDO_sGKBId4rU1CYYvG166DwN8QpIBhT6XLMOnxPwjR9nP0qqYfdOONA58zYA',
        'https://lh3.googleusercontent.com/aida/ALJJyrDfcnXDt0nrewjW74qXBK12BFExCeO68LfZdUXEH-8NMwjxv0zRYWRfHvAbnnxjhaNOAr_ba6lkuV4uDV86SwwGQKwaslJ3rDonIRo3yacv1Aob8Fo-0GNkyUSqa4bzYamvA-CM1CnzsBV4HJDIieoo5v1-QXC5buvNr5DnMfArdyd-PQSEI9LQ6XRomoGf3hnqhviNZgqu_6TDSNi7t3eZ5cVgd6ZuXE-SQt4TJI1W4YydurO_AQJUD4qVMUOHmBHGgpOc',
        'https://lh3.googleusercontent.com/aida/ALJJyrAtCfcuLGqtUef-vGCCyXyR3NRAO9_JWrkFp9Osdxt4taD4U6KcTCnNl14ZT1dSWKA-QtZRNPyauyEkl5uPP9hJuOOA9IFDu20jDOsdUIOXnP6LcZ86mrrUwsMe5YniyDhUguKV-OHmHvDyTrIXYsmk71LBMdvogt3sB57447gJygGQzWGSD5iCmIwp8aqHZWVNEBt1DetRx0tea8CNhxPPrYZ21HeR_VqigGjaD8wPcTwzm2WLDKM0r_KrzsnVKAKj',
      ],
      fabric: '100% pure silk organza peshwas with sand beige raw silk inner slip and tailored trouser. Finished with hand-applied muted gold zari and botanical resham along the hem and sleeves.',
      care: 'Specialist dry clean only. Store folded in the accompanying unbleached muslin garment bag away from direct sunlight.',
      delivery: 'Crafted to order in 7 to 10 working days. Complimentary bespoke length and sleeve adjustments are available at our Lahore, Karachi, and Islamabad ateliers.',
    } : {};
    const image = product.detailImage || detailExtras.image || product.image;

    return res.json({
      product: {
        ...detailExtras,
        ...product,
        sizes: product.sizes || defaultProductSizes,
        category: product.category === 'pret' ? 'Pret' : 'Formals',
        palette: product.palette || detailExtras.palette || product.colorway,
        image,
        gallery: product.gallery || detailExtras.gallery || [image],
        fabric: product.fabric || detailExtras.fabric || product.material,
        care: product.care || detailExtras.care || 'Please follow the care instructions provided with the garment.',
        delivery: product.delivery || detailExtras.delivery || 'Contact the atelier for current delivery and tailoring details.',
      },
    });
  });
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ status: 'error', message: 'Email and password are required' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (user?.active) {
    const passwordMatches = await bcrypt.compare(password, user.passwordHash);

    if (passwordMatches) {
      const token = jwt.sign(
        { sub: user._id.toString(), email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '7d' },
      );

      return res.json({
        status: 'ok',
        token,
        user: {
          id: user._id.toString(),
          name: `${user.firstName} ${user.lastName}`.trim(),
          email: user.email,
          role: user.role || 'customer',
        },
      });
    }
  }

  return res.status(401).json({ status: 'error', message: 'Invalid email or password' });
});

app.post('/api/auth/register', async (req, res) => {
  const { firstName, lastName, email, password, atelier, newsletter } = req.body;

  if (!firstName?.trim() || !email?.trim() || !password) {
    return res.status(400).json({ status: 'error', message: 'Name, email, and password are required' });
  }

  if (password.length < 8) {
    return res.status(400).json({ status: 'error', message: 'Password must be at least 8 characters' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (await User.exists({ email: normalizedEmail })) {
    return res.status(409).json({ status: 'error', message: 'An account with this email already exists' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    firstName: firstName.trim(),
    lastName: lastName?.trim() || '',
    email: normalizedEmail,
    passwordHash,
    atelier: atelier || 'lahore',
    phone: '',
    favoritePalette: '',
    newsletter: Boolean(newsletter),
    role: 'customer',
  });

  const token = jwt.sign(
    { sub: user._id.toString(), email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' },
  );

  return res.status(201).json({
    status: 'ok',
    token,
    user: {
      id: user._id.toString(),
      name: `${user.firstName} ${user.lastName}`.trim(),
      email: user.email,
      role: user.role,
    },
  });
});

app.get('/api/profile', requireAuth, async (req, res) => {
  const user = await getUserById(req.user.sub);
  if (!user) {
    return res.status(404).json({ status: 'error', message: 'Profile not found' });
  }

  return res.json({ profile: toProfile(user) });
});

app.patch('/api/profile', requireAuth, async (req, res) => {
  const user = await getUserById(req.user.sub);
  if (!user) {
    return res.status(404).json({ status: 'error', message: 'Profile not found' });
  }

  const {
    firstName,
    lastName,
    email,
    phone,
    atelier,
    favoritePalette,
    newsletter,
  } = req.body || {};

  if (typeof firstName !== 'string' || !firstName.trim() || firstName.trim().length > 50) {
    return res.status(400).json({ status: 'error', message: 'First name is required and must be 50 characters or fewer' });
  }
  if (typeof lastName !== 'string' || lastName.trim().length > 50) {
    return res.status(400).json({ status: 'error', message: 'Last name must be 50 characters or fewer' });
  }
  if (
    typeof email !== 'string'
    || email.trim().length > 254
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    return res.status(400).json({ status: 'error', message: 'Enter a valid email address' });
  }
  if (typeof phone !== 'string' || phone.length > 30 || (phone.trim() && !/^[+\d\s().-]{8,30}$/.test(phone.trim()))) {
    return res.status(400).json({ status: 'error', message: 'Enter a valid phone number' });
  }
  if (!['lahore', 'karachi', 'islamabad', 'international'].includes(atelier)) {
    return res.status(400).json({ status: 'error', message: 'Select a valid preferred atelier' });
  }
  if (!['', 'Powder Blue & Sand', 'Blush Pink & Sage', 'Sage Green & Ivory', 'Soft Lavender'].includes(favoritePalette)) {
    return res.status(400).json({ status: 'error', message: 'Select a valid favorite palette' });
  }
  if (typeof newsletter !== 'boolean') {
    return res.status(400).json({ status: 'error', message: 'Seasonal letters preference must be true or false' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await User.findOne({ email: normalizedEmail, _id: { $ne: user._id } });
  if (existingUser) {
    return res.status(409).json({ status: 'error', message: 'An account with this email already exists' });
  }

  Object.assign(user, {
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: normalizedEmail,
    phone: phone.trim(),
    atelier,
    favoritePalette,
    newsletter,
  });
  const updatedUser = await user.save();

  const token = jwt.sign(
    { sub: updatedUser._id.toString(), email: updatedUser.email, role: updatedUser.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' },
  );

  return res.json({ status: 'ok', profile: toProfile(updatedUser), token });
});

app.get('/api/admin/dashboard', requireAuth, requireAdmin, async (req, res) => {
  const allOrders = await Order.find()
    .populate('userId', 'firstName lastName email')
    .sort({ createdAt: -1 })
    .lean();
  const completedOrActiveOrders = allOrders.filter((order) => order.status !== 'cancelled');
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recentOrders = allOrders.filter((order) => new Date(order.createdAt).getTime() > thirtyDaysAgo);
  const billableRecentOrders = recentOrders.filter((order) => order.status !== 'cancelled');
  const orderCountsByCustomer = new Map();

  for (const order of completedOrActiveOrders) {
    const userId = (order.userId?._id || order.userId).toString();
    orderCountsByCustomer.set(userId, (orderCountsByCustomer.get(userId) || 0) + 1);
  }

  const orderingCustomerCount = orderCountsByCustomer.size;
  const returningCustomerCount = [...orderCountsByCustomer.values()].filter((count) => count > 1).length;
  const silhouettes = new Map();
  for (const order of completedOrActiveOrders) {
    for (const item of order.items) {
      const current = silhouettes.get(item.productId) || {
        id: item.productId,
        name: item.name,
        image: item.image,
        units: 0,
        orderValue: 0,
      };
      current.units += item.quantity;
      current.orderValue += item.price * item.quantity;
      silhouettes.set(item.productId, current);
    }
  }

  const topSilhouettes = [...silhouettes.values()]
    .sort((first, second) => second.units - first.units)
    .slice(0, 5);
  const activeOrders = allOrders.filter((order) => !['delivered', 'cancelled'].includes(order.status));
  const registeredClients = await User.countDocuments({ role: 'customer' });
  const { lowStockThreshold } = await getStoreSettings();
  const lowStockProducts = await Product.find({ active: true, stock: { $ne: null, $lte: lowStockThreshold } })
    .sort({ stock: 1, order: 1 })
    .select('id name sku image stock')
    .lean();
  const hasInventoryTracking = await Product.exists({ active: true, stock: { $ne: null } });

  return res.json({
    generatedAt: new Date().toISOString(),
    summary: {
      orderValueLast30Days: billableRecentOrders.reduce((sum, order) => sum + order.total, 0),
      activeOrders: activeOrders.length,
      registeredClients,
      returningClientPercent: orderingCustomerCount
        ? Math.round((returningCustomerCount / orderingCustomerCount) * 100)
        : 0,
    },
    recentOrders: allOrders.slice(0, 8).map((order) => ({
      reference: order.reference,
      clientName: order.userId?.firstName
        ? `${order.userId.firstName} ${order.userId.lastName}`.trim()
        : order.address?.fullName || 'Libaas Client',
      items: order.items.map((item) => item.name),
      status: order.status,
      total: order.total,
      createdAt: order.createdAt,
    })),
    topSilhouettes,
    lowStock: {
      threshold: lowStockThreshold,
      count: lowStockProducts.length,
      items: lowStockProducts.slice(0, 5).map(({ id, name, sku, image, stock }) => ({ id, name, sku, image, stock })),
    },
    tracking: { inventory: Boolean(hasInventoryTracking) },
  });
});

app.get('/api/admin/orders', requireAuth, requireAdmin, async (req, res) => {
  const allOrders = await Order.find().populate('userId', 'firstName lastName email').sort({ createdAt: -1 }).lean();

  const now = new Date();
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  const weekStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday);
  const weekEnd = weekStart + 7 * 24 * 60 * 60 * 1000;

  return res.json({
    orders: allOrders.map((order) => toAdminOrder(order)),
    summary: {
      total: allOrders.length,
      inAtelier: allOrders.filter((order) => ['placed', 'in_atelier'].includes(order.status)).length,
      qualityCheck: allOrders.filter((order) => order.status === 'quality_check').length,
      dispatchedThisWeek: allOrders.filter((order) => {
        if (!order.dispatchedAt) return false;
        const dispatchedAt = new Date(order.dispatchedAt).getTime();
        return dispatchedAt >= weekStart && dispatchedAt < weekEnd;
      }).length,
    },
  });
});

app.patch('/api/admin/orders/:reference', requireAuth, requireAdmin, async (req, res) => {
  const status = req.body?.status;
  if (!['placed', 'in_atelier', 'quality_check', 'dispatched', 'delivered'].includes(status)) {
    return res.status(400).json({ status: 'error', message: 'Select a valid order stage' });
  }

  const order = await Order.findOne({ reference: req.params.reference });
  if (!order) {
    return res.status(404).json({ status: 'error', message: 'Order not found' });
  }
  if (order.status === 'cancelled') {
    return res.status(409).json({ status: 'error', message: 'Cancelled orders cannot be updated' });
  }

  const updatedAt = new Date().toISOString();
  const previousStatus = order.status;
  order.status = status;
  order.statusUpdatedAt = updatedAt;
  if (status === 'dispatched' && previousStatus !== 'dispatched') {
    order.dispatchedAt = updatedAt;
  }
  if (status === 'delivered') {
    order.deliveredAt = updatedAt;
  }

  await order.save();
  await order.populate('userId', 'firstName lastName email');
  return res.json({ status: 'ok', order: toAdminOrder(order) });
});

app.get('/api/admin/users', requireAuth, requireAdmin, async (req, res) => {
  // This list is for online customers only; admin and staff accounts are never exposed here.
  const [customers, orderStats] = await Promise.all([
    User.find(customerFilter).sort({ firstName: 1, lastName: 1 }),
    Order.aggregate([
      { $match: { status: { $ne: 'cancelled' } } },
      { $group: { _id: '$userId', orderCount: { $sum: 1 }, orderValue: { $sum: '$total' } } },
    ]),
  ]);
  const statsByUser = new Map(orderStats.map((stats) => [stats._id.toString(), stats]));
  const users = customers
    .map((user) => toAdminUser(user, statsByUser.get(user._id.toString())))
    .sort((first, second) => first.name.localeCompare(second.name));

  return res.json({
    users,
    summary: {
      total: users.length,
      withOrders: users.filter((user) => user.orderCount > 0).length,
      active: users.filter((user) => user.status === 'active').length,
      inactive: users.filter((user) => user.status !== 'active').length,
    },
  });
});

async function findCustomer(userId) {
  if (!mongoose.isValidObjectId(userId)) return null;
  return User.findOne({ _id: userId, ...customerFilter });
}

async function getCustomerStats(userId) {
  const [stats] = await Order.aggregate([
    { $match: { userId: new mongoose.Types.ObjectId(userId), status: { $ne: 'cancelled' } } },
    { $group: { _id: '$userId', orderCount: { $sum: 1 }, orderValue: { $sum: '$total' } } },
  ]);
  return stats;
}

app.patch('/api/admin/users/:userId', requireAuth, requireAdmin, async (req, res) => {
  const user = await findCustomer(req.params.userId);
  if (!user) {
    return res.status(404).json({ status: 'error', message: 'Customer not found' });
  }

  const { firstName, lastName, email, phone, atelier } = req.body || {};
  if (typeof firstName !== 'string' || !firstName.trim() || firstName.trim().length > 50) {
    return res.status(400).json({ status: 'error', message: 'First name is required and must be 50 characters or fewer' });
  }
  if (typeof lastName !== 'string' || lastName.trim().length > 50) {
    return res.status(400).json({ status: 'error', message: 'Last name must be 50 characters or fewer' });
  }
  if (typeof email !== 'string' || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ status: 'error', message: 'Enter a valid email address' });
  }
  if (typeof phone !== 'string' || phone.length > 30 || (phone.trim() && !/^[+\d\s().-]{8,30}$/.test(phone.trim()))) {
    return res.status(400).json({ status: 'error', message: 'Enter a valid phone number' });
  }
  if (!['lahore', 'karachi', 'islamabad', 'international'].includes(atelier)) {
    return res.status(400).json({ status: 'error', message: 'Select a valid atelier' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (await User.exists({ email: normalizedEmail, _id: { $ne: user._id } })) {
    return res.status(409).json({ status: 'error', message: 'An account with this email already exists' });
  }

  Object.assign(user, {
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: normalizedEmail,
    phone: phone.trim(),
    atelier,
  });
  await user.save();
  return res.json({ status: 'ok', user: toAdminUser(user, await getCustomerStats(user._id)) });
});

app.patch('/api/admin/users/:userId/status', requireAuth, requireAdmin, async (req, res) => {
  const user = await findCustomer(req.params.userId);
  if (!user) {
    return res.status(404).json({ status: 'error', message: 'Customer not found' });
  }
  if (typeof req.body?.active !== 'boolean') {
    return res.status(400).json({ status: 'error', message: 'Status must be active or inactive' });
  }

  user.active = req.body.active;
  await user.save();
  return res.json({ status: 'ok', user: toAdminUser(user, await getCustomerStats(user._id)) });
});

app.post('/api/admin/users/:userId/password', requireAuth, requireAdmin, async (req, res) => {
  const user = await findCustomer(req.params.userId);
  if (!user) {
    return res.status(404).json({ status: 'error', message: 'Customer not found' });
  }

  const { password } = req.body || {};
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return res.status(400).json({ status: 'error', message: 'Password must be between 8 and 128 characters' });
  }

  user.passwordHash = await bcrypt.hash(password, 10);
  user.passwordChangedAt = new Date();
  await user.save();
  return res.json({ status: 'ok', message: 'Password updated' });
});

app.delete('/api/admin/users/:userId', requireAuth, requireAdmin, async (req, res) => {
  const user = await findCustomer(req.params.userId);
  if (!user) {
    return res.status(404).json({ status: 'error', message: 'Customer not found' });
  }
  if (await Order.exists({ userId: user._id })) {
    return res.status(409).json({ status: 'error', message: 'This customer has orders, so the account cannot be deleted. Deactivate it instead.' });
  }

  await Cart.deleteOne({ userId: user._id });
  await user.deleteOne();
  return res.json({ status: 'ok' });
});

app.get('/api/admin/products', requireAuth, requireAdmin, async (req, res) => {
  const products = await Product.find().sort({ order: 1 }).lean();
  const { lowStockThreshold } = await getStoreSettings();
  const activeProducts = products.filter((product) => product.active);

  return res.json({
    products,
    summary: {
      active: activeProducts.length,
      lowStock: activeProducts.filter((product) => product.stock !== null && product.stock <= lowStockThreshold).length,
      lowStockThreshold,
      untracked: activeProducts.filter((product) => product.stock === null).length,
      capsules: new Set(activeProducts.map((product) => product.capsule)).size,
    },
  });
});

app.post('/api/admin/products/images', requireAuth, requireAdmin, uploadProductImages, async (req, res) => {
  if (!req.files?.length) {
    return res.status(400).json({ status: 'error', message: 'Select at least one product image' });
  }

  const imageTypes = req.files.map((file) => getImageFileType(file.buffer));
  if (imageTypes.some((imageType, index) => !imageType || imageType.mimeType !== req.files[index].mimetype)) {
    return res.status(400).json({ status: 'error', message: 'Image contents must match a supported JPEG, PNG, or WebP format' });
  }

  const images = [];
  for (let index = 0; index < req.files.length; index += 1) {
    images.push(await uploadToCloudinary(req.files[index].buffer, imageTypes[index].mimeType));
  }

  return res.status(201).json({ images });
});

app.post('/api/admin/products', requireAuth, requireAdmin, async (req, res) => {
  const lastProduct = await Product.findOne().sort({ order: -1 }).select('order').lean();
  const { product, error } = normalizeProductInput(req.body, null, (lastProduct?.order || 0) + 1);
  if (error) {
    return res.status(400).json({ status: 'error', message: error });
  }
  if (await hasDuplicateSku(product.sku)) {
    return res.status(409).json({ status: 'error', message: 'A product with this SKU already exists' });
  }

  product.id = `product-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const savedProduct = await Product.create(product);
  return res.status(201).json({ status: 'ok', product: serializeProduct(savedProduct) });
});

app.patch('/api/admin/products/:productId', requireAuth, requireAdmin, async (req, res) => {
  const currentProduct = await Product.findOne({ id: req.params.productId }).lean();
  if (!currentProduct) {
    return res.status(404).json({ status: 'error', message: 'Product not found' });
  }

  const { product, error } = normalizeProductInput(req.body, currentProduct);
  if (error) {
    return res.status(400).json({ status: 'error', message: error });
  }
  if (await hasDuplicateSku(product.sku, currentProduct.id)) {
    return res.status(409).json({ status: 'error', message: 'A product with this SKU already exists' });
  }

  product.id = currentProduct.id;
  const savedProduct = await Product.findOneAndUpdate(
    { id: product.id },
    { $set: product },
    { new: true, runValidators: true },
  );
  return res.json({ status: 'ok', product: serializeProduct(savedProduct) });
});

app.delete('/api/admin/products/:productId', requireAuth, requireAdmin, async (req, res) => {
  const product = await Product.findOne({ id: req.params.productId });
  if (!product) {
    return res.status(404).json({ status: 'error', message: 'Product not found' });
  }

  product.active = false;
  await product.save();
  return res.json({ status: 'ok', product: serializeProduct(product) });
});

app.get('/api/admin/profile', requireAuth, requireAdmin, async (req, res) => {
  const user = await getUserById(req.user.sub);
  if (!user) {
    return res.status(404).json({ status: 'error', message: 'Profile not found' });
  }

  return res.json({ profile: { ...toProfile(user), createdAt: user.createdAt } });
});

app.patch('/api/admin/profile', requireAuth, requireAdmin, async (req, res) => {
  const user = await getUserById(req.user.sub);
  if (!user) {
    return res.status(404).json({ status: 'error', message: 'Profile not found' });
  }

  const { firstName, lastName, email, phone } = req.body || {};
  if (typeof firstName !== 'string' || !firstName.trim() || firstName.trim().length > 50) {
    return res.status(400).json({ status: 'error', message: 'First name is required and must be 50 characters or fewer' });
  }
  if (typeof lastName !== 'string' || lastName.trim().length > 50) {
    return res.status(400).json({ status: 'error', message: 'Last name must be 50 characters or fewer' });
  }
  if (typeof email !== 'string' || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ status: 'error', message: 'Enter a valid email address' });
  }
  if (typeof phone !== 'string' || phone.length > 30 || (phone.trim() && !/^[+\d\s().-]{8,30}$/.test(phone.trim()))) {
    return res.status(400).json({ status: 'error', message: 'Enter a valid phone number' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (await User.exists({ email: normalizedEmail, _id: { $ne: user._id } })) {
    return res.status(409).json({ status: 'error', message: 'An account with this email already exists' });
  }

  Object.assign(user, {
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: normalizedEmail,
    phone: phone.trim(),
  });
  const updatedUser = await user.save();

  return res.json({
    status: 'ok',
    profile: { ...toProfile(updatedUser), createdAt: updatedUser.createdAt },
    token: signToken(updatedUser),
  });
});

app.post('/api/admin/profile/password', requireAuth, requireAdmin, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || !currentPassword) {
    return res.status(400).json({ status: 'error', message: 'Enter your current password' });
  }
  if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ status: 'error', message: 'New password must be between 8 and 128 characters' });
  }
  if (newPassword === currentPassword) {
    return res.status(400).json({ status: 'error', message: 'New password must be different from the current password' });
  }

  const user = mongoose.isValidObjectId(req.user.sub)
    ? await User.findById(req.user.sub).select('+passwordHash')
    : null;
  if (!user) {
    return res.status(404).json({ status: 'error', message: 'Profile not found' });
  }
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    return res.status(400).json({ status: 'error', message: 'Current password is incorrect' });
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
  return res.json({ status: 'ok', message: 'Password updated' });
});

app.patch('/api/admin/products/:productId/stock', requireAuth, requireAdmin, async (req, res) => {
  const { stock } = req.body || {};
  if (stock !== null && (!Number.isSafeInteger(stock) || stock < 0)) {
    return res.status(400).json({ status: 'error', message: 'Stock must be a non-negative whole number or left blank to stop tracking' });
  }

  const product = await Product.findOneAndUpdate(
    { id: req.params.productId },
    { $set: { stock } },
    { new: true, runValidators: true },
  );
  if (!product) {
    return res.status(404).json({ status: 'error', message: 'Product not found' });
  }

  return res.json({ status: 'ok', product: serializeProduct(product) });
});

app.get('/api/admin/settings', requireAuth, requireAdmin, async (req, res) => {
  return res.json({ settings: toSettings(await getStoreSettings()) });
});

app.patch('/api/admin/settings', requireAuth, requireAdmin, async (req, res) => {
  const { storeName, supportEmail, supportPhone, lowStockThreshold, codLimit } = req.body || {};

  if (typeof storeName !== 'string' || !storeName.trim() || storeName.trim().length > 80) {
    return res.status(400).json({ status: 'error', message: 'Store name is required and must be 80 characters or fewer' });
  }
  if (typeof supportEmail !== 'string' || supportEmail.length > 254 || (supportEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail.trim()))) {
    return res.status(400).json({ status: 'error', message: 'Enter a valid support email address' });
  }
  if (typeof supportPhone !== 'string' || supportPhone.length > 30 || (supportPhone.trim() && !/^[+\d\s().-]{8,30}$/.test(supportPhone.trim()))) {
    return res.status(400).json({ status: 'error', message: 'Enter a valid support phone number' });
  }
  if (!Number.isSafeInteger(lowStockThreshold) || lowStockThreshold < 0 || lowStockThreshold > 1000) {
    return res.status(400).json({ status: 'error', message: 'Low-stock threshold must be a whole number between 0 and 1000' });
  }
  if (!Number.isSafeInteger(codLimit) || codLimit < 0) {
    return res.status(400).json({ status: 'error', message: 'Cash on delivery limit must be a non-negative whole number' });
  }

  const settings = await Setting.findOneAndUpdate(
    { key: 'store' },
    {
      $set: {
        storeName: storeName.trim(),
        supportEmail: supportEmail.trim().toLowerCase(),
        supportPhone: supportPhone.trim(),
        lowStockThreshold,
        codLimit,
      },
      $setOnInsert: { key: 'store' },
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  ).lean();

  return res.json({ status: 'ok', settings: toSettings(settings) });
});

app.get('/api/cart', requireAuth, async (req, res) => {
  const userId = req.user.sub;
  const [storedCart, user] = await Promise.all([
    Cart.findOne({ userId }).lean(),
    getUserById(userId),
  ]);
  const cart = storedCart || { items: [], giftNote: '' };
  const products = await Product.find({ id: { $in: cart.items.map((item) => item.productId) } }).lean();
  const productsById = new Map(products.map((product) => [product.id, product]));
  const items = cart.items.map((item) => {
    const product = productsById.get(item.productId);
    if (!product) return { ...item, id: `${item.productId}|${item.color}|${item.size}` };
    return {
      ...item,
      ...product,
      id: `${item.productId}|${item.color}|${item.size}`,
      productId: item.productId,
      color: item.color,
      size: item.size,
    };
  });
  const subtotal = items.reduce((sum, item) => sum + (item.price || 0) * item.quantity, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  res.json({
    cart: {
      ...cart,
      items,
      subtotal,
      itemCount,
    },
    customer: user
      ? {
          name: `${user.firstName} ${user.lastName}`.trim(),
          atelier: user.atelier,
          email: user.email,
        }
      : null,
  });
});

app.post('/api/cart/items', requireAuth, async (req, res) => {
  const { productId, color, size } = req.body;
  const product = await Product.findOne({ id: productId });

  if (!product) {
    return res.status(404).json({ status: 'error', message: 'Product not found' });
  }
  if (!product.active) {
    return res.status(409).json({ status: 'error', message: 'This silhouette is no longer available' });
  }
  if (typeof color !== 'string' || !color.trim() || typeof size !== 'string' || !size.trim()) {
    return res.status(400).json({ status: 'error', message: 'Color and size are required' });
  }

  const normalizedSize = size.trim();
  if (!(product.sizes || defaultProductSizes).includes(normalizedSize)) {
    return res.status(400).json({ status: 'error', message: 'Select an available size for this silhouette' });
  }

  const userId = req.user.sub;
  const cart = await Cart.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId, items: [], giftNote: '' } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  const normalizedColor = color.trim();
  const existing = cart.items.find(
    (item) => item.productId === productId && item.color === normalizedColor && item.size === normalizedSize,
  );

  const requestedQuantity = (existing?.quantity || 0) + 1;
  if (product.stock !== null && requestedQuantity > product.stock) {
    return res.status(409).json({ status: 'error', message: 'There is not enough stock available for this quantity' });
  }

  if (existing) {
    existing.quantity = Math.min(requestedQuantity, 99);
  } else {
    cart.items.push({
      productId,
      color: normalizedColor,
      size: normalizedSize,
      quantity: 1,
      note: '',
    });
  }

  await cart.save();
  return res.status(201).json({ status: 'ok', message: 'Item added to bag' });
});

app.patch('/api/cart/items/:itemId', requireAuth, async (req, res) => {
  const { quantity } = req.body;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    return res.status(400).json({ status: 'error', message: 'Quantity must be an integer between 1 and 99' });
  }

  const cart = await Cart.findOne({ userId: req.user.sub });
  const item = cart?.items.find((entry) => `${entry.productId}|${entry.color}|${entry.size}` === req.params.itemId);
  if (!item) {
    return res.status(404).json({ status: 'error', message: 'Cart item not found' });
  }
  const product = await Product.findOne({ id: item.productId });
  if (!product || !product.active) {
    return res.status(409).json({ status: 'error', message: 'This silhouette is no longer available' });
  }
  if (product.stock !== null && quantity > product.stock) {
    return res.status(409).json({ status: 'error', message: 'There is not enough stock available for this quantity' });
  }

  item.quantity = quantity;
  await cart.save();
  return res.json({ status: 'ok' });
});

app.delete('/api/cart/items/:itemId', requireAuth, async (req, res) => {
  const cart = await Cart.findOne({ userId: req.user.sub });
  const itemIndex = cart?.items.findIndex(
    (entry) => `${entry.productId}|${entry.color}|${entry.size}` === req.params.itemId,
  ) ?? -1;
  if (!cart || itemIndex === -1) {
    return res.status(404).json({ status: 'error', message: 'Cart item not found' });
  }

  cart.items.splice(itemIndex, 1);
  await cart.save();
  return res.json({ status: 'ok' });
});

app.patch('/api/cart', requireAuth, async (req, res) => {
  const { giftNote } = req.body;
  if (typeof giftNote !== 'string' || giftNote.length > 500) {
    return res.status(400).json({ status: 'error', message: 'Gift note must be 500 characters or fewer' });
  }

  const cart = await Cart.findOneAndUpdate(
    { userId: req.user.sub },
    { $setOnInsert: { userId: req.user.sub, items: [] }, $set: { giftNote } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  cart.giftNote = giftNote;
  await cart.save();
  return res.json({ status: 'ok' });
});

app.post('/api/orders', requireAuth, async (req, res) => {
  const { address, deliveryMethod, paymentMethod } = req.body;
  const requiredAddressFields = ['fullName', 'phone', 'street', 'city', 'postalCode'];
  if (
    !address
    || typeof address !== 'object'
    || Array.isArray(address)
    || requiredAddressFields.some(
      (field) => typeof address[field] !== 'string' || !address[field].trim(),
    )
  ) {
    return res.status(400).json({ status: 'error', message: 'Complete all delivery address fields' });
  }

  const normalizedAddress = Object.fromEntries(
    requiredAddressFields.map((field) => [field, address[field].trim()]),
  );
  if (
    normalizedAddress.fullName.length > 100
    || normalizedAddress.phone.length > 20
    || normalizedAddress.phone.replace(/\D/g, '').length < 8
    || normalizedAddress.street.length > 300
    || normalizedAddress.postalCode.length > 12
  ) {
    return res.status(400).json({ status: 'error', message: 'Enter valid delivery contact details' });
  }

  const city = ['Lahore', 'Karachi', 'Islamabad'].find(
    (availableCity) => availableCity.toLowerCase() === normalizedAddress.city.toLowerCase(),
  );
  if (!city) {
    return res.status(400).json({ status: 'error', message: 'Delivery is currently available in Lahore, Karachi, and Islamabad' });
  }
  normalizedAddress.city = city;

  if (!['courier', 'atelier'].includes(deliveryMethod)) {
    return res.status(400).json({ status: 'error', message: 'Select a valid delivery method' });
  }
  if (deliveryMethod === 'atelier' && city !== 'Lahore') {
    return res.status(400).json({ status: 'error', message: 'Atelier collection is available at our Lahore atelier only' });
  }
  if (!['cod', 'bank_transfer'].includes(paymentMethod)) {
    return res.status(400).json({ status: 'error', message: 'Select cash on delivery or bank transfer; card payments are not configured' });
  }

  const userId = req.user.sub;
  const session = await mongoose.startSession();
  let createdOrder;
  try {
    await session.withTransaction(async () => {
      const cart = await Cart.findOne({ userId }).session(session).lean();
      if (!cart?.items.length) {
        const error = new Error('Your shopping bag is empty');
        error.status = 409;
        throw error;
      }

      const productIds = [...new Set(cart.items.map((item) => item.productId))];
      const products = await Product.find({ id: { $in: productIds } }).session(session).lean();
      const productsById = new Map(products.map((product) => [product.id, product]));
      const stockRequested = new Map();
      const currentItems = cart.items.map((item) => {
        const product = productsById.get(item.productId);
        if (!product || !product.active) return null;
        stockRequested.set(product.id, (stockRequested.get(product.id) || 0) + item.quantity);
        return {
          id: `${item.productId}|${item.color}|${item.size}`,
          productId: item.productId,
          name: product.name,
          sku: product.sku,
          price: product.price,
          image: product.image,
          alt: product.alt,
          material: product.material,
          colorway: product.colorway,
          color: item.color,
          size: item.size,
          quantity: item.quantity,
          note: item.note,
        };
      });

      if (currentItems.some((item) => item === null)) {
        const error = new Error('Your bag includes a silhouette that is no longer available');
        error.status = 409;
        throw error;
      }
      const subtotal = currentItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const { codLimit } = await getStoreSettings();
      if (paymentMethod === 'cod' && subtotal > codLimit) {
        const error = new Error(`Cash on delivery is available for orders up to PKR ${codLimit.toLocaleString('en-PK')}`);
        error.status = 400;
        throw error;
      }

      for (const [productId, requested] of stockRequested) {
        const product = productsById.get(productId);
        if (product.stock === null) continue;
        const result = await Product.updateOne(
          { id: productId, stock: { $gte: requested } },
          { $inc: { stock: -requested } },
          { session },
        );
        if (result.modifiedCount !== 1) {
          const error = new Error(`Not enough stock remains for ${product.name}`);
          error.status = 409;
          throw error;
        }
      }

      const [order] = await Order.create([{
        userId,
        reference: `LB-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        items: currentItems,
        address: normalizedAddress,
        deliveryMethod,
        paymentMethod,
        paymentStatus: paymentMethod === 'cod' ? 'due_on_delivery' : 'awaiting_transfer',
        status: 'placed',
        giftNote: cart.giftNote,
        subtotal,
        total: subtotal,
      }], { session });
      await Cart.deleteOne({ userId }, { session });
      createdOrder = order;
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ status: 'error', message: error.message });
    }
    throw error;
  } finally {
    await session.endSession();
  }

  return res.status(201).json({ status: 'ok', order: serializeOrder(createdOrder) });
});

app.get('/api/orders/:reference', requireAuth, async (req, res) => {
  const order = await Order.findOne({ userId: req.user.sub, reference: req.params.reference });
  if (!order) {
    return res.status(404).json({ status: 'error', message: 'Order not found' });
  }

  const user = await getUserById(req.user.sub);
  return res.json({
    order: serializeOrder(order),
    customer: user
      ? {
          name: `${user.firstName} ${user.lastName}`.trim(),
          email: user.email,
        }
      : null,
  });
});

app.get('/api/orders', requireAuth, async (req, res) => {
  const [customerOrders, user] = await Promise.all([
    Order.find({ userId: req.user.sub }).sort({ createdAt: -1 }).lean(),
    getUserById(req.user.sub),
  ]);

  return res.json({
    orders: customerOrders.map(serializeOrder),
    customer: user
      ? {
          name: `${user.firstName} ${user.lastName}`.trim(),
          email: user.email,
          atelier: user.atelier,
        }
      : null,
  });
});

app.use(notFound);
app.use(errorHandler);

module.exports = app;
