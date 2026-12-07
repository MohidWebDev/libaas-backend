const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');
const requireAuth = require('./middleware/requireAuth');
const createRequireAdmin = require('./middleware/requireAdmin');
const uploadProductImages = require('./middleware/uploadProductImages');
const initialProducts = require('./data/products');
const demoPasswordHash = bcrypt.hashSync('password123', 10);
const registeredUsers = new Map([
  ['ayesha@example.com', {
    id: 'demo-client',
    firstName: 'Ayesha',
    lastName: 'Khan',
    email: 'ayesha@example.com',
    passwordHash: demoPasswordHash,
    atelier: 'lahore',
    phone: '',
    favoritePalette: '',
    newsletter: false,
    role: 'customer',
  }],
]);
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD;

if (adminEmail || adminPassword) {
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
  if (registeredUsers.has(adminEmail)) {
    throw new Error('ADMIN_EMAIL must not match an existing customer account');
  }

  registeredUsers.set(adminEmail, {
    id: `admin-${crypto.randomBytes(8).toString('hex')}`,
    firstName: 'Atelier',
    lastName: 'Admin',
    email: adminEmail,
    passwordHash: bcrypt.hashSync(adminPassword, 12),
    atelier: 'lahore',
    phone: '',
    favoritePalette: '',
    newsletter: false,
    role: 'admin',
  });
}
const cartProductCatalog = {
  'product-1': {
    name: 'Meher Chikankari Set',
    sku: 'LB-SS26-008',
    price: 16500,
    image: 'https://lh3.googleusercontent.com/aida/ALJJyrCfPRGeHAG2lhEZA_hket8vno8qS9NqQHobvyx6Yo6LlvRQLkBoMPQsZV-rBw8x7nVdctQ458339sMBzjSVY0ZzoYLVLNbcwZv7VucIEZ15WGBB2Hwzqxii-8dCJmOlwTyk6DoYTRLiEtPCSC5n1y4tlcDlEGfXZQ4r0iwuL1KZLuPdezJ0dI-GVJbrR1t1klRG0T-J7n6oBXdxa36eHsBN2_iKdKDCtgdWRDJYOCn8vitCTW_RRBVfDL1zOfE',
    alt: 'Meher Chikankari Set in ivory and sage green',
  },
  'product-2': {
    name: 'Neelum Peshwas',
    sku: 'LB-SS26-014',
    price: 24800,
    image: 'https://lh3.googleusercontent.com/aida/ALJJyrDJ9XnhPiIMJ2ooF8UI96mbKam3rkXl-k3X5Zgwbv0bI_c0MMTIgAAlVHbVx5xzxv5ip4hiZsxdrRbde1BqSO50GjG6vahBZ44EhdHsEDiuuPp4lczkJ5SM_fyK2AoCt5fI3fnOYG-2SIQaXOXgag9Uz2tSVqXa87ySTExeF0cShADM4BJ-SQXsm3SnWtTrytJD8A0seZAOvPICA0GqSwxb2AmsyKJrlyj6YOOqrsTXeycNmb40On-O1RAOPV77',
    alt: 'Neelum Peshwas in powder blue organza',
  },
  'product-3': {
    name: 'Zoya Raw Silk Suit',
    sku: 'LB-SS26-019',
    price: 21200,
    image: 'https://lh3.googleusercontent.com/aida/ALJJyrCHlKKD2UXKJSaRM2yCiBOqON73ojmu8ctNGrttW6IJ8F1G7NERaO1hczUtEQ8RLFqrnyIiU59Yr6oNFSi4gN5RXRnJglO-IWcI3_lXk4mUxNnw8OZFLPabQ3ICz07ZEymCuTFuLGYesBJRtxV8riXdnHS_wnXVgoMXauRaoMmAn2Pq4iEuipnb1hGSbHFKjnhFwU1Ry-wnhMFsKBWMbKriZknPRkdFok1i9PidjxNZ3G5oRJl4yQX4gkraJFg95A',
    alt: 'Zoya Raw Silk Suit in blush pink',
  },
  'product-4': {
    name: 'Ayla Silk Kaftan',
    sku: 'LB-SS26-022',
    price: 19400,
    image: 'https://lh3.googleusercontent.com/aida/ALJJyrAEy6Kf45JR7-z8I6ILx13sbBYj8pBOUXCC3HY4bpg6StfgF0ZHQmNAwOe2ip86vKtBrEttqHEEeqzE7sxuvJ_oRBVGAWKIJVIxpwwVIwCMjGvX6lbL8q5-wpU4ogcAQuoAWemli3CGaWO5lewYs0hlC9uoQ52KRKBaeQk0XkDg33WujfWpWOm2xA1v3DKevAyDNoNhj5C-jA32l2IynL7cW95PSU43Odw4HT1Aoz8_2YMP-ybykpLCu0uGUnKveHU0',
    alt: 'Ayla Silk Kaftan in soft lavender',
  },
  'product-5': {
    name: 'Gulnar Anarkali',
    sku: 'LB-SS26-025',
    price: 27500,
    image: 'https://lh3.googleusercontent.com/aida/ALJJyrAKMWkWKNVbqoTKLkSCRaVxxsq8jAfBNwaQfDwvoXKiS9U2F8fBWOyJyYb8WkGforogmEhsRkoccnPvCR7t-siPZXsKfo1ElPKIAUGY1f_pI2jEVRy5uyo__ItamtZdg8OAaJYV38FJGzJ9gGOdRtR9TG3Ec7J-e7uQ_2PYyW3dHsMkVIzHWeTfzoXshIfcxd4GmUV8js12H_nReYwkVMcxrZPHaajgI6fIdTH0rNbsciglN6VMaB2NQI4dgUSx3w',
    alt: 'Gulnar Anarkali in sage green organza',
  },
  'product-6': {
    name: 'Sahil Silk Kurta',
    sku: 'LB-SS26-028',
    price: 18200,
    image: 'https://lh3.googleusercontent.com/aida/ALJJyrAE9NqD66Jl7oXHXNK285gnrHMwFPwbadsL8XHXHw_6mnrSHDFGoD89H8TWHdI-vFdiHeFqXGcZCKQycfBic5UxL9OnAi-cgX1zq4WtFOABWl5iDiMM1JcBrv0NUAJ7DIo9B2rSq1xGgpBYls1kwy5QkXVu58l0_WJXTbRBoJlMuDv8UoiWsM-AVpPe4LCENE6ouWaccWUMJebzXZHam1PpQDt3m9FfoKUlPZw2WeZV3DaoUKP3_ewcUdCkhQY',
    alt: 'Sahil Silk Kurta in sand beige',
  },
  'product-7': {
    name: 'Ruhani Angarkha',
    sku: 'LB-SS26-031',
    price: 23900,
    image: 'https://lh3.googleusercontent.com/aida/ALJJyrB3SXzMH8_kVyBot7TfLKBVFx7HegLOdaUZEtpI-wHCz1_4YtFMvw-nQrPQn8kd_-cDdsY3LoSZKXCzSgNezMBq8ZksVP3TEymAGydQFBtrw1IdkfjfXBMFbVRGWDr4325wU_TZMm6jfXcYUwNNQemrD_HF5cy6fWWFG9--YpkQL4SLw4UK7umHxKI4nZ7yJL0VFnAm9omGSFKUyJowNfMuIpJjMtateDpbEEUiCAQloS_5jjaGTYPqPAOQ2cvt0aw',
    alt: 'Ruhani Angarkha in blush pink',
  },
  'product-8': {
    name: 'Noor Choga Kurta',
    sku: 'LB-SS26-034',
    price: 14800,
    image: 'https://lh3.googleusercontent.com/aida/ALJJyrCcwy3E9XUXS4qxvAuqFglbqf6WVcxO8vBrktKuc0izBV3gQY_-YXYjdl-x3UIBxeIleXeOjdlFnd83mooc9ZfVoOUzdn6VCIft7UkFHjcWUvr0EU4Cu5A61lSl-nje8tsKuIG_AsG2uhdMxbXRa9R9ICqNCMMXOmJO0kd3KlOospFnbL-_KItviXxglZUH90kJ5aYDjmBqC7E5b4ImBinnn8nHNxIq46ETWEo2U_M__Buzrfl3Jo6hJw5rUeM',
    alt: 'Noor Choga Kurta in ivory lawn',
  },
};
const carts = new Map([
  ['demo-client', {
    items: [
      { id: 'product-2|Powder Blue|S', productId: 'product-2', ...cartProductCatalog['product-2'], color: 'Powder Blue', size: 'S', quantity: 1, note: 'Saved measurement profile applied' },
      { id: 'product-1|Ivory & Sage|M', productId: 'product-1', ...cartProductCatalog['product-1'], color: 'Ivory & Sage', size: 'M', quantity: 1, note: 'Standard ready-to-wear fit' },
      { id: 'product-3|Blush Pink|S', productId: 'product-3', ...cartProductCatalog['product-3'], color: 'Blush Pink', size: 'S', quantity: 1, note: 'Includes scalloped organza dupatta' },
    ],
    giftNote: '',
  }],
]);
const orders = new Map();

function getUserById(userId) {
  for (const user of registeredUsers.values()) {
    if (user.id === userId) return user;
  }

  return null;
}

function findOrderEntry(reference) {
  for (const [userId, customerOrders] of orders.entries()) {
    const order = customerOrders.find((entry) => entry.reference === reference);
    if (order) return { order, userId };
  }

  return null;
}

function toAdminOrder(order, userId) {
  const customer = getUserById(userId);
  return {
    ...order,
    clientId: userId,
    clientName: customer
      ? `${customer.firstName} ${customer.lastName}`.trim()
      : order.address?.fullName || 'Libaas Client',
    clientEmail: customer?.email || '',
  };
}

function toAdminUser(user) {
  const userOrders = (orders.get(user.id) || [])
    .filter((order) => order.status !== 'cancelled');
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    name: `${user.firstName} ${user.lastName}`.trim(),
    email: user.email,
    phone: user.phone || '',
    atelier: user.atelier || 'lahore',
    favoritePalette: user.favoritePalette || '',
    newsletter: Boolean(user.newsletter),
    role: user.role || 'customer',
    status: user.active === false ? 'inactive' : 'active',
    orderCount: userOrders.length,
    orderValue: userOrders.reduce((sum, order) => sum + order.total, 0),
  };
}

function toProfile(user) {
  return {
    id: user.id,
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

const requireAdmin = createRequireAdmin(getUserById);
const productCatalog = new Map(initialProducts.map((product) => [product.id, { ...product }]));
const defaultProductSizes = ['XS', 'S', 'M', 'L', 'Custom'];
const app = express();
const productImageDirectory = path.resolve(__dirname, '../uploads/products');
fs.mkdirSync(productImageDirectory, { recursive: true });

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

function isHttpUrl(value) {
  if (typeof value !== 'string' || !value) return false;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function normalizeProductInput(body, currentProduct) {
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
  if (gallery) product.gallery = gallery;

  if (!currentProduct) {
    product.detailImage = image;
    product.gallery = [image];
    product.fabric = material;
    product.care = 'Please follow the care instructions provided with the garment.';
    product.delivery = 'Contact the atelier for current delivery and tailoring details.';
    product.order = Math.max(0, ...[...productCatalog.values()].map((item) => item.order)) + 1;
  } else if (currentProduct.image !== image) {
    product.detailImage = image;
  }

  return { product };
}

function hasDuplicateSku(sku, exceptId) {
  const normalizedSku = sku.toLowerCase();
  return [...productCatalog.values()].some(
    (product) => product.id !== exceptId && product.sku.toLowerCase() === normalizedSku,
  );
}

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));
app.use('/uploads/products', express.static(productImageDirectory, { index: false, dotfiles: 'deny' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/home', (req, res) => {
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
  homeData.arrivals = [...productCatalog.values()]
    .filter((product) => product.active)
    .sort((first, second) => first.order - second.order)
    .slice(0, 4)
    .map((product) => ({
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

  app.get('/api/products', (req, res) => {
    const products = [...productCatalog.values()]
      .filter((product) => product.active)
      .sort((first, second) => first.order - second.order);
    return res.json({ products });
  });

  app.get('/api/products/:productId', (req, res) => {
    const product = productCatalog.get(req.params.productId);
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
  const user = registeredUsers.get(normalizedEmail);

  if (user) {
    const passwordMatches = await bcrypt.compare(password, user.passwordHash);

    if (passwordMatches) {
      const secret = process.env.JWT_SECRET || 'changeme';
      const token = jwt.sign(
        { sub: user.id, email: user.email, role: user.role || 'customer' },
        secret,
        { expiresIn: '7d' },
      );

      return res.json({
        status: 'ok',
        token,
        user: {
          id: user.id,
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
  if (registeredUsers.has(normalizedEmail)) {
    return res.status(409).json({ status: 'error', message: 'An account with this email already exists' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const id = `client-${Date.now()}`;
  const user = {
    id,
    firstName: firstName.trim(),
    lastName: lastName?.trim() || '',
    email: normalizedEmail,
    passwordHash,
    atelier: atelier || 'lahore',
    phone: '',
    favoritePalette: '',
    newsletter: Boolean(newsletter),
    role: 'customer',
  };
  registeredUsers.set(normalizedEmail, user);

  const secret = process.env.JWT_SECRET || 'changeme';
  const token = jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    secret,
    { expiresIn: '7d' },
  );

  return res.status(201).json({
    status: 'ok',
    token,
    user: {
      id: user.id,
      name: `${user.firstName} ${user.lastName}`.trim(),
      email: user.email,
      role: user.role,
    },
  });
});

app.get('/api/profile', requireAuth, (req, res) => {
  const user = getUserById(req.user.sub);
  if (!user) {
    return res.status(404).json({ status: 'error', message: 'Profile not found' });
  }

  return res.json({ profile: toProfile(user) });
});

app.patch('/api/profile', requireAuth, (req, res) => {
  const user = getUserById(req.user.sub);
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
  const existingUser = registeredUsers.get(normalizedEmail);
  if (existingUser && existingUser.id !== user.id) {
    return res.status(409).json({ status: 'error', message: 'An account with this email already exists' });
  }

  const updatedUser = {
    ...user,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: normalizedEmail,
    phone: phone.trim(),
    atelier,
    favoritePalette,
    newsletter,
  };
  registeredUsers.delete(user.email);
  registeredUsers.set(normalizedEmail, updatedUser);

  const token = jwt.sign(
    { sub: updatedUser.id, email: updatedUser.email, role: updatedUser.role || 'customer' },
    process.env.JWT_SECRET || 'changeme',
    { expiresIn: '7d' },
  );

  return res.json({ status: 'ok', profile: toProfile(updatedUser), token });
});

app.get('/api/admin/dashboard', requireAuth, requireAdmin, (req, res) => {
  const allOrders = [];
  const orderCountsByCustomer = new Map();

  for (const [userId, customerOrders] of orders.entries()) {
    const customer = getUserById(userId);
    for (const order of customerOrders) {
      allOrders.push({
        ...order,
        clientName: customer
          ? `${customer.firstName} ${customer.lastName}`.trim()
          : order.address?.fullName || 'Libaas Client',
      });
      if (order.status !== 'cancelled') {
        orderCountsByCustomer.set(userId, (orderCountsByCustomer.get(userId) || 0) + 1);
      }
    }
  }

  allOrders.sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt));
  const completedOrActiveOrders = allOrders.filter((order) => order.status !== 'cancelled');
  const now = Date.now();
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  const recentOrders = allOrders.filter((order) => {
    const createdAt = new Date(order.createdAt).getTime();
    return createdAt <= now && createdAt > now - thirtyDays;
  });
  const billableRecentOrders = recentOrders.filter((order) => order.status !== 'cancelled');
  const activeOrders = allOrders.filter(
    (order) => !['delivered', 'cancelled'].includes(order.status),
  );
  const orderingCustomerCount = orderCountsByCustomer.size;
  const returningCustomerCount = [...orderCountsByCustomer.values()]
    .filter((orderCount) => orderCount > 1).length;
  const orderValueLast30Days = billableRecentOrders.reduce((sum, order) => sum + order.total, 0);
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
  const registeredClients = [...registeredUsers.values()]
    .filter((user) => (user.role || 'customer') === 'customer').length;

  return res.json({
    generatedAt: new Date().toISOString(),
    summary: {
      orderValueLast30Days,
      activeOrders: activeOrders.length,
      registeredClients,
      returningClientPercent: orderingCustomerCount
        ? Math.round((returningCustomerCount / orderingCustomerCount) * 100)
        : 0,
    },
    recentOrders: allOrders.slice(0, 8).map((order) => ({
      reference: order.reference,
      clientName: order.clientName,
      items: order.items.map((item) => item.name),
      status: order.status,
      total: order.total,
      createdAt: order.createdAt,
    })),
    topSilhouettes,
    tracking: {
      inventory: [...productCatalog.values()].some((product) => product.stock !== null),
      fittings: false,
    },
  });
});

app.get('/api/admin/orders', requireAuth, requireAdmin, (req, res) => {
  const allOrders = [];
  for (const [userId, customerOrders] of orders.entries()) {
    for (const order of customerOrders) allOrders.push(toAdminOrder(order, userId));
  }
  allOrders.sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt));

  const now = new Date();
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  const weekStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday);
  const weekEnd = weekStart + 7 * 24 * 60 * 60 * 1000;

  return res.json({
    orders: allOrders,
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

app.patch('/api/admin/orders/:reference', requireAuth, requireAdmin, (req, res) => {
  const status = req.body?.status;
  if (!['placed', 'in_atelier', 'quality_check', 'dispatched', 'delivered'].includes(status)) {
    return res.status(400).json({ status: 'error', message: 'Select a valid order stage' });
  }

  const entry = findOrderEntry(req.params.reference);
  if (!entry) {
    return res.status(404).json({ status: 'error', message: 'Order not found' });
  }
  if (entry.order.status === 'cancelled') {
    return res.status(409).json({ status: 'error', message: 'Cancelled orders cannot be updated' });
  }

  const updatedAt = new Date().toISOString();
  const previousStatus = entry.order.status;
  entry.order.status = status;
  entry.order.statusUpdatedAt = updatedAt;
  if (status === 'dispatched' && previousStatus !== 'dispatched') {
    entry.order.dispatchedAt = updatedAt;
  }
  if (status === 'delivered') {
    entry.order.deliveredAt = updatedAt;
  }

  return res.json({ status: 'ok', order: toAdminOrder(entry.order, entry.userId) });
});

app.get('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
  const users = [...registeredUsers.values()]
    .map(toAdminUser)
    .sort((first, second) => first.name.localeCompare(second.name));
  const clients = users.filter((user) => user.role === 'customer');

  return res.json({
    users,
    summary: {
      total: users.length,
      clients: clients.length,
      savedPreferences: clients.filter((user) => user.favoritePalette || user.newsletter).length,
      atelierTeam: users.filter((user) => user.role === 'staff').length,
    },
  });
});

app.patch('/api/admin/users/:userId/role', requireAuth, requireAdmin, (req, res) => {
  const role = req.body?.role;
  if (!['customer', 'staff', 'admin'].includes(role)) {
    return res.status(400).json({ status: 'error', message: 'Select Client, Atelier Staff, or Admin as the role' });
  }

  const user = getUserById(req.params.userId);
  if (!user) {
    return res.status(404).json({ status: 'error', message: 'User not found' });
  }
  if ((user.role || 'customer') === role) {
    return res.json({ status: 'ok', user: toAdminUser(user) });
  }
  if (user.id === req.user.sub) {
    return res.status(409).json({ status: 'error', message: 'You cannot change your own role' });
  }
  if (user.role === 'admin' && role !== 'admin') {
    const adminCount = [...registeredUsers.values()]
      .filter((registeredUser) => registeredUser.role === 'admin').length;
    if (adminCount <= 1) {
      return res.status(409).json({ status: 'error', message: 'At least one administrator must remain' });
    }
  }

  user.role = role;
  return res.json({ status: 'ok', user: toAdminUser(user) });
});

app.get('/api/admin/products', requireAuth, requireAdmin, (req, res) => {
  const products = [...productCatalog.values()]
    .sort((first, second) => first.order - second.order);
  const activeProducts = products.filter((product) => product.active);

  return res.json({
    products,
    summary: {
      active: activeProducts.length,
      lowStock: activeProducts.filter((product) => product.stock !== null && product.stock <= 5).length,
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
    const fileName = `${crypto.randomBytes(16).toString('hex')}${imageTypes[index].extension}`;
    await fs.promises.writeFile(path.join(productImageDirectory, fileName), req.files[index].buffer, { flag: 'wx' });
    images.push(`/uploads/products/${fileName}`);
  }

  return res.status(201).json({ images });
});

app.post('/api/admin/products', requireAuth, requireAdmin, (req, res) => {
  const { product, error } = normalizeProductInput(req.body);
  if (error) {
    return res.status(400).json({ status: 'error', message: error });
  }
  if (hasDuplicateSku(product.sku)) {
    return res.status(409).json({ status: 'error', message: 'A product with this SKU already exists' });
  }

  product.id = `product-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  productCatalog.set(product.id, product);
  return res.status(201).json({ status: 'ok', product });
});

app.patch('/api/admin/products/:productId', requireAuth, requireAdmin, (req, res) => {
  const currentProduct = productCatalog.get(req.params.productId);
  if (!currentProduct) {
    return res.status(404).json({ status: 'error', message: 'Product not found' });
  }

  const { product, error } = normalizeProductInput(req.body, currentProduct);
  if (error) {
    return res.status(400).json({ status: 'error', message: error });
  }
  if (hasDuplicateSku(product.sku, currentProduct.id)) {
    return res.status(409).json({ status: 'error', message: 'A product with this SKU already exists' });
  }

  product.id = currentProduct.id;
  productCatalog.set(product.id, product);
  return res.json({ status: 'ok', product });
});

app.delete('/api/admin/products/:productId', requireAuth, requireAdmin, (req, res) => {
  const product = productCatalog.get(req.params.productId);
  if (!product) {
    return res.status(404).json({ status: 'error', message: 'Product not found' });
  }

  const archivedProduct = { ...product, active: false };
  productCatalog.set(product.id, archivedProduct);
  return res.json({ status: 'ok', product: archivedProduct });
});

app.get('/api/cart', requireAuth, (req, res) => {
  const userId = req.user.sub;
  const cart = carts.get(userId) || { items: [], giftNote: '' };
  cart.items = cart.items.map((item) => {
    const product = productCatalog.get(item.productId);
    if (!product) return item;
    return {
      ...item,
      ...product,
      id: item.id,
      productId: item.productId,
      color: item.color,
      size: item.size,
      quantity: item.quantity,
      note: item.note,
    };
  });
  const subtotal = cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const itemCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const user = getUserById(userId);

  res.json({
    cart: {
      ...cart,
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

app.post('/api/cart/items', requireAuth, (req, res) => {
  const { productId, color, size } = req.body;
  const product = productCatalog.get(productId);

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
  const cart = carts.get(userId) || { items: [], giftNote: '' };
  const normalizedColor = color.trim();
  const existing = cart.items.find(
    (item) => item.productId === productId && item.color === normalizedColor && item.size === normalizedSize,
  );

  const requestedQuantity = (existing?.quantity || 0) + 1;
  if (product.stock !== null && requestedQuantity > product.stock) {
    return res.status(409).json({ status: 'error', message: 'There is not enough stock available for this quantity' });
  }

  if (existing) {
    Object.assign(existing, product);
    existing.id = `${productId}|${normalizedColor}|${normalizedSize}`;
    existing.color = normalizedColor;
    existing.size = normalizedSize;
    existing.quantity = Math.min(requestedQuantity, 99);
  } else {
    cart.items.push({
      id: `${productId}|${normalizedColor}|${normalizedSize}`,
      productId,
      ...product,
      color: normalizedColor,
      size: normalizedSize,
      quantity: 1,
      note: '',
    });
  }

  carts.set(userId, cart);
  return res.status(201).json({ status: 'ok', message: 'Item added to bag' });
});

app.patch('/api/cart/items/:itemId', requireAuth, (req, res) => {
  const { quantity } = req.body;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    return res.status(400).json({ status: 'error', message: 'Quantity must be an integer between 1 and 99' });
  }

  const cart = carts.get(req.user.sub) || { items: [], giftNote: '' };
  const item = cart.items.find((entry) => entry.id === req.params.itemId);
  if (!item) {
    return res.status(404).json({ status: 'error', message: 'Cart item not found' });
  }
  const product = productCatalog.get(item.productId);
  if (!product || !product.active) {
    return res.status(409).json({ status: 'error', message: 'This silhouette is no longer available' });
  }
  if (product.stock !== null && quantity > product.stock) {
    return res.status(409).json({ status: 'error', message: 'There is not enough stock available for this quantity' });
  }

  item.quantity = quantity;
  carts.set(req.user.sub, cart);
  return res.json({ status: 'ok' });
});

app.delete('/api/cart/items/:itemId', requireAuth, (req, res) => {
  const cart = carts.get(req.user.sub) || { items: [], giftNote: '' };
  const itemIndex = cart.items.findIndex((entry) => entry.id === req.params.itemId);
  if (itemIndex === -1) {
    return res.status(404).json({ status: 'error', message: 'Cart item not found' });
  }

  cart.items.splice(itemIndex, 1);
  carts.set(req.user.sub, cart);
  return res.json({ status: 'ok' });
});

app.patch('/api/cart', requireAuth, (req, res) => {
  const { giftNote } = req.body;
  if (typeof giftNote !== 'string' || giftNote.length > 500) {
    return res.status(400).json({ status: 'error', message: 'Gift note must be 500 characters or fewer' });
  }

  const cart = carts.get(req.user.sub) || { items: [], giftNote: '' };
  cart.giftNote = giftNote;
  carts.set(req.user.sub, cart);
  return res.json({ status: 'ok' });
});

app.post('/api/orders', requireAuth, (req, res) => {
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
  const cart = carts.get(userId) || { items: [], giftNote: '' };
  if (!cart.items.length) {
    return res.status(409).json({ status: 'error', message: 'Your shopping bag is empty' });
  }

  const stockRequested = new Map();
  const currentItems = cart.items.map((item) => {
    const product = productCatalog.get(item.productId);
    if (!product || !product.active) {
      return null;
    }
    stockRequested.set(product.id, (stockRequested.get(product.id) || 0) + item.quantity);
    return {
      ...item,
      ...product,
      id: item.id,
      productId: item.productId,
      color: item.color,
      size: item.size,
      quantity: item.quantity,
      note: item.note,
    };
  });
  if (currentItems.some((item) => item === null)) {
    return res.status(409).json({ status: 'error', message: 'Your bag includes a silhouette that is no longer available' });
  }
  cart.items = currentItems;
  for (const [productId, requested] of stockRequested) {
    const product = productCatalog.get(productId);
    if (product.stock !== null && requested > product.stock) {
      return res.status(409).json({ status: 'error', message: `Not enough stock remains for ${product.name}` });
    }
  }

  const subtotal = cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  if (paymentMethod === 'cod' && subtotal > 100000) {
    return res.status(400).json({ status: 'error', message: 'Cash on delivery is available for orders up to PKR 100,000' });
  }

  const order = {
    reference: `LB-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    items: cart.items.map((item) => ({ ...item })),
    address: normalizedAddress,
    deliveryMethod,
    paymentMethod,
    paymentStatus: paymentMethod === 'cod' ? 'due_on_delivery' : 'awaiting_transfer',
    status: 'placed',
    giftNote: cart.giftNote,
    subtotal,
    total: subtotal,
    createdAt: new Date().toISOString(),
  };
  const customerOrders = orders.get(userId) || [];
  customerOrders.push(order);
  orders.set(userId, customerOrders);
  for (const [productId, requested] of stockRequested) {
    const product = productCatalog.get(productId);
    if (product.stock !== null) {
      productCatalog.set(productId, { ...product, stock: product.stock - requested });
    }
  }
  carts.delete(userId);

  return res.status(201).json({ status: 'ok', order });
});

app.get('/api/orders/:reference', requireAuth, (req, res) => {
  const customerOrders = orders.get(req.user.sub) || [];
  const order = customerOrders.find((entry) => entry.reference === req.params.reference);
  if (!order) {
    return res.status(404).json({ status: 'error', message: 'Order not found' });
  }

  const user = getUserById(req.user.sub);
  return res.json({
    order,
    customer: user
      ? {
          name: `${user.firstName} ${user.lastName}`.trim(),
          email: user.email,
        }
      : null,
  });
});

app.get('/api/orders', requireAuth, (req, res) => {
  const customerOrders = orders.get(req.user.sub) || [];
  const sortedOrders = [...customerOrders].sort(
    (first, second) => new Date(second.createdAt) - new Date(first.createdAt),
  );
  const user = getUserById(req.user.sub);

  return res.json({
    orders: sortedOrders,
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
