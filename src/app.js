const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');
const requireAuth = require('./middleware/requireAuth');
const createRequireAdmin = require('./middleware/requireAdmin');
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
const app = express();

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/home', (req, res) => {
  res.json({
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
    arrivals: [
      {
        id: 'product-1',
        name: 'Meher Chikankari Set',
        material: 'Ivory cotton net · Sage threadwork',
        price: 'PKR 16,500',
        hoverBackground: 'hover:bg-sage-green',
        image: 'https://lh3.googleusercontent.com/aida/ALJJyrDgw-VvY_K_cU8sNqGwiuxaj5KSJYy5gsTSL7SC9JzDtHIKTs2UTQddt7UQlgLhK38AKMh33-MbCaoiycadYBUuakUUg9UG-64gOdwEDrKAuqHOoo6HmSxGd-oQ8s7e1mTLp1Wy1Zw7-SEhrZFr6I02U0lZMWCllhVnNfWGuhjel_OfXZSDhIaXxpEtXJL0QQrSAAYgBqTotDjRSLiR-d1BOJ2xGW8jlzu62EKd1-svleI1_F7rny3lvNkOgLs',
        alt: 'Meher Chikankari Kurta Set',
      },
      {
        id: 'product-2',
        name: 'Neelum Peshwas',
        material: 'Powder blue sheer · Gold zari hem',
        price: 'PKR 24,800',
        hoverBackground: 'hover:bg-powder-blue',
        image: 'https://lh3.googleusercontent.com/aida/ALJJyrDA4ZfJOgQK6yKRjX_qF0aSMXNme0kfJkZcvKucyfK1TfGn4dngi7gL9TbY4cXDUvhAdXggb0cxmQgWyMIJ6did13gn8Fue841OMH9h4y5pvHjSRfJd5KO1G-JnEe3yvDHCPUCwYEEBjalFgDZndyBAAbZAfT0p-oXuUjiZVMCedzt3qpBxXtGaWQoE7033ZQQE-j_w11Arq25GdduU6eT8WfsHCV55_yQWxUW1A0JFWR7t2uGGTgpmOk3zJtPV',
        alt: 'Neelum Organza Peshwas',
      },
      {
        id: 'product-3',
        name: 'Zoya Raw Silk Ensemble',
        material: 'Blush silk · Scalloped dupatta',
        price: 'PKR 21,200',
        hoverBackground: 'hover:bg-blush-pink',
        image: 'https://lh3.googleusercontent.com/aida/ALJJyrAtQILTboCnQLV04HnEprlvqx-9-xUGtEy8VEHyQCC9lRJiU2RNtoT-EzpfAjkXyoUWVkG78Ee0YxpoqXDtQmQ7NU_GAcWvcTQ7uJ2HDPWA3oUHU93H0XXDWicJJhaXglUTKf9BzUEfF7OhBFdtyMWwGTwnvaQEJxyncyblnBDpuxJ89P8ePTUS-2syeG5cKkHE6lAU_9icqN49ieiGnx7sXm1vyFOYgFb6w9TImtWNAJTpi0IH-ACBY3aK3G8HBw',
        alt: 'Zoya Raw Silk Ensemble',
      },
      {
        id: 'product-4',
        name: 'Ayla Silk Kaftan',
        material: 'Soft lavender · Ivory resham motif',
        price: 'PKR 19,400',
        hoverBackground: 'hover:bg-soft-lavender',
        image: 'https://lh3.googleusercontent.com/aida/ALJJyrAEy6Kf45JR7-z8I6ILx13sbBYj8pBOUXCC3HY4bpg6StfgF0ZHQmNAwOe2ip86vKtBrEttqHEEeqzE7sxuvJ_oRBVGAWKIJVIxpwwVIwCMjGvX6lbL8q5-wpU4ogcAQuoAWemli3CGaWO5lewYs0hlC9uoQ52KRKBaeQk0XkDg33WujfWpWOm2xA1v3DKevAyDNoNhj5C-jA32l2IynL7cW95PSU43Odw4HT1Aoz8_2YMP-ybykpLCu0uGUnKveHU0',
        alt: 'Ayla Silk Kaftan',
      },
    ],
    atelierImage: 'https://lh3.googleusercontent.com/aida/ALJJyrAtCfcuLGqtUef-vGCCyXyR3NRAO9_JWrkFp9Osdxt4taD4U6KcTCnNl14ZT1dSWKA-QtZRNPyauyEkl5uPP9hJuOOA9IFDu20jDOsdUIOXnP6LcZ86mrrUwsMe5YniyDhUguKV-OHmHvDyTrIXYsmk71LBMdvogt3sB57447gJygGQzWGSD5iCmIwp8aqHZWVNEBt1DetRx0tea8CNhxPPrYZ21HeR_VqigGjaD8wPcTwzm2WLDKM0r_KrzsnVKAKj',
  });
});

  app.get('/api/products', (req, res) => {
    const products = [
      { id: 'product-1', categories: ['pret'], price: 16500, order: 1, name: 'Meher Chikankari Set', material: 'Ivory cotton net · Sage threadwork', hover: 'hover:bg-sage-green', image: 'https://lh3.googleusercontent.com/aida/ALJJyrDgw-VvY_K_cU8sNqGwiuxaj5KSJYy5gsTSL7SC9JzDtHIKTs2UTQddt7UQlgLhK38AKMh33-MbCaoiycadYBUuakUUg9UG-64gOdwEDrKAuqHOoo6HmSxGd-oQ8s7e1mTLp1Wy1Zw7-SEhrZFr6I02U0lZMWCllhVnNfWGuhjel_OfXZSDhIaXxpEtXJL0QQrSAAYgBqTotDjRSLiR-d1BOJ2xGW8jlzu62EKd1-svleI1_F7rny3lvNkOgLs', alt: 'Meher Chikankari Set in ivory cotton net with sage green threadwork' },
      { id: 'product-2', categories: ['formals', 'organza'], price: 24800, order: 2, name: 'Neelum Peshwas', material: 'Powder blue organza · Gold zari', hover: 'hover:bg-powder-blue', image: 'https://lh3.googleusercontent.com/aida/ALJJyrDA4ZfJOgQK6yKRjX_qF0aSMXNme0kfJkZcvKucyfK1TfGn4dngi7gL9TbY4cXDUvhAdXggb0cxmQgWyMIJ6did13gn8Fue841OMH9h4y5pvHjSRfJd5KO1G-JnEe3yvDHCPUCwYEEBjalFgDZndyBAAbZAfT0p-oXuUjiZVMCedzt3qpBxXtGaWQoE7033ZQQE-j_w11Arq25GdduU6eT8WfsHCV55_yQWxUW1A0JFWR7t2uGGTgpmOk3zJtPV', alt: 'Neelum Peshwas in powder blue sheer organza with muted gold zari hem' },
      { id: 'product-3', categories: ['formals', 'silk'], price: 21200, order: 3, name: 'Zoya Raw Silk Suit', material: 'Blush silk · Scalloped dupatta', hover: 'hover:bg-blush-pink', image: 'https://lh3.googleusercontent.com/aida/ALJJyrCHlKKD2UXKJSaRM2yCiBOqON73ojmu8ctNGrttW6IJ8F1G7NERaO1hczUtEQ8RLFqrnyIiU59Yr6oNFSi4gN5RXRnJglO-IWcI3_lXk4mUxNnw8OZFLPabQ3ICz07ZEymCuTFuLGYesBJRtxV8riXdnHS_wnXVgoMXauRaoMmAn2Pq4iEuipnb1hGSbHFKjnhFwU1Ry-wnhMFsKBWMbKriZknPRkdFok1i9PidjxNZ3G5oRJl4yQX4gkraJFg95A', alt: 'Zoya Raw Silk Suit in blush pink with scalloped organza dupatta' },
      { id: 'product-4', categories: ['pret', 'silk'], price: 19400, order: 4, name: 'Ayla Silk Kaftan', material: 'Soft lavender · Ivory resham', hover: 'hover:bg-soft-lavender', image: 'https://lh3.googleusercontent.com/aida/ALJJyrAEy6Kf45JR7-z8I6ILx13sbBYj8pBOUXCC3HY4bpg6StfgF0ZHQmNAwOe2ip86vKtBrEttqHEEeqzE7sxuvJ_oRBVGAWKIJVIxpwwVIwCMjGvX6lbL8q5-wpU4ogcAQuoAWemli3CGaWO5lewYs0hlC9uoQ52KRKBaeQk0XkDg33WujfWpWOm2xA1v3DKevAyDNoNhj5C-jA32l2IynL7cW95PSU43Odw4HT1Aoz8_2YMP-ybykpLCu0uGUnKveHU0', alt: 'Ayla Silk Kaftan in soft lavender with ivory resham motif' },
      { id: 'product-5', categories: ['formals', 'organza'], price: 27500, order: 5, name: 'Gulnar Anarkali', material: 'Sage organza · Blush resham', hover: 'hover:bg-sage-green', image: 'https://lh3.googleusercontent.com/aida/ALJJyrAKMWkWKNVbqoTKLkSCRaVxxsq8jAfBNwaQfDwvoXKiS9U2F8fBWOyJyYb8WkGforogmEhsRkoccnPvCR7t-siPZXsKfo1ElPKIAUGY1f_pI2jEVRy5uyo__ItamtZdg8OAaJYV38FJGzJ9gGOdRtR9TG3Ec7J-e7uQ_2PYyW3dHsMkVIzHWeTfzoXshIfcxd4GmUV8js12H_nReYwkVMcxrZPHaajgI6fIdTH0rNbsciglN6VMaB2NQI4dgUSx3w', alt: 'Gulnar Anarkali in sage green sheer organza with blush floral resham' },
      { id: 'product-6', categories: ['pret', 'silk'], price: 18200, order: 6, name: 'Sahil Silk Kurta', material: 'Sand raw silk · Powder blue trim', hover: 'hover:bg-sand-beige', image: 'https://lh3.googleusercontent.com/aida/ALJJyrAE9NqD66Jl7oXHXNK285gnrHMwFPwbadsL8XHXHw_6mnrSHDFGoD89H8TWHdI-vFdiHeFqXGcZCKQycfBic5UxL9OnAi-cgX1zq4WtFOABWl5iDiMM1JcBrv0NUAJ7DIo9B2rSq1xGgpBYls1kwy5QkXVu58l0_WJXTbRBoJlMuDv8UoiWsM-AVpPe4LCENE6ouWaccWUMJebzXZHam1PpQDt3m9FfoKUlPZw2WeZV3DaoUKP3_ewcUdCkhQY', alt: 'Sahil Silk Kurta in sand beige raw silk with powder blue piping' },
      { id: 'product-7', categories: ['formals', 'organza'], price: 23900, order: 7, name: 'Ruhani Angarkha', material: 'Blush cotton silk · Gold tilla', hover: 'hover:bg-blush-pink', image: 'https://lh3.googleusercontent.com/aida/ALJJyrB3SXzMH8_kVyBot7TfLKBVFx7HegLOdaUZEtpI-wHCz1_4YtFMvw-nQrPQn8kd_-cDdsY3LoSZKXCzSgNezMBq8ZksVP3TEymAGydQFBtrw1IdkfjfXBMFbVRGWDr4325wU_TZMm6jfXcYUwNNQemrD_HF5cy6fWWFG9--YpkQL4SLw4UK7umHxKI4nZ7yJL0VFnAm9omGSFKUyJowNfMuIpJjMtateDpbEEUiCAQloS_5jjaGTYPqPAOQ2cvt0aw', alt: 'Ruhani Angarkha in blush pink cotton silk with muted gold tilla neckline' },
      { id: 'product-8', categories: ['pret'], price: 14800, order: 8, name: 'Noor Choga Kurta', material: 'Ivory lawn · Lavender threadwork', hover: 'hover:bg-soft-lavender', image: 'https://lh3.googleusercontent.com/aida/ALJJyrCcwy3E9XUXS4qxvAuqFglbqf6WVcxO8vBrktKuc0izBV3gQY_-YXYjdl-x3UIBxeIleXeOjdlFnd83mooc9ZfVoOUzdn6VCIft7UkFHjcWUvr0EU4Cu5A61lSl-nje8tsKuIG_AsG2uhdMxbXRa9R9ICqNCMMXOmJO0kd3KlOospFnbL-_KItviXxglZUH90kJ5aYDjmBqC7E5b4ImBinnn8nHNxIq46ETWEo2U_M__Buzrfl3Jo6hJw5rUeM', alt: 'Noor Choga Kurta in ivory textured lawn with soft lavender geometric threadwork' },
    ];

    res.json({ products });
  });

app.get('/api/products/:productId', (req, res) => {
  const details = {
    'product-1': { name: 'Meher Chikankari Set', price: 16500, sku: 'LB-SS26-008', category: 'Pret', colorway: 'Ivory & Sage', description: 'A refined cotton-net set finished with delicate sage-green chikankari threadwork.', image: 'https://lh3.googleusercontent.com/aida/ALJJyrDgw-VvY_K_cU8sNqGwiuxaj5KSJYy5gsTSL7SC9JzDtHIKTs2UTQddt7UQlgLhK38AKMh33-MbCaoiycadYBUuakUUg9UG-64gOdwEDrKAuqHOoo6HmSxGd-oQ8s7e1mTLp1Wy1Zw7-SEhrZFr6I02U0lZMWCllhVnNfWGuhjel_OfXZSDhIaXxpEtXJL0QQrSAAYgBqTotDjRSLiR-d1BOJ2xGW8jlzu62EKd1-svleI1_F7rny3lvNkOgLs' },
    'product-2': {
      name: 'Neelum Peshwas',
      price: 24800,
      sku: 'LB-SS26-014',
      category: 'Formals',
      palette: 'Powder Blue & Sand Beige',
      description: 'Cut in twelve airy panels of pure powder blue silk organza, finished with a hand-worked muted gold zari border and paired with a sand beige raw silk trouser.',
      image: 'https://lh3.googleusercontent.com/aida/ALJJyrDJ9XnhPiIMJ2ooF8UI96mbKam3rkXl-k3X5Zgwbv0bI_c0MMTIgAAlVHbVx5xzxv5ip4hiZsxdrRbde1BqSO50GjG6vahBZ44EhdHsEDiuuPp4lczkJ5SM_fyK2AoCt5fI3fnOYG-2SIQaXOXgag9Uz2tSVqXa87ySTExeF0cShADM4BJ-SQXsm3SnWtTrytJD8A0seZAOvPICA0GqSwxb2AmsyKJrlyj6YOOqrsTXeycNmb40On-O1RAOPV77',
      gallery: [
        'https://lh3.googleusercontent.com/aida/ALJJyrDJ9XnhPiIMJ2ooF8UI96mbKam3rkXl-k3X5Zgwbv0bI_c0MMTIgAAlVHbVx5xzxv5ip4hiZsxdrRbde1BqSO50GjG6vahBZ44EhdHsEDiuuPp4lczkJ5SM_fyK2AoCt5fI3fnOYG-2SIQaXOXgag9Uz2tSVqXa87ySTExeF0cShADM4BJ-SQXsm3SnWtTrytJD8A0seZAOvPICA0GqSwxb2AmsyKJrlyj6YOOqrsTXeycNmb40On-O1RAOPV77',
        'https://lh3.googleusercontent.com/aida/ALJJyrBKJWeUuDxv-RZMcqF7rjVnv963ixeu2MY-EmSBzmbLEDaqTEbzprKP44S3TwYufB2XoAc7K_WWqQGg2MH1xR0cIIgFOHCQLqPE53RLWkDZ381W-BJtUSJ9fR6J6jyEfzV3WlYsettNNsD0QYHp9yC3qwdP4XYjuT-ZmLgICiKjAMSu94oJN0pFlcWIt0r47SyK4s2GFfcoQpDO_sGKBId4rU1CYYvG166DwN8QpIBhT6XLMOnxPwjR9nP0qqYfdOONA58zYA',
        'https://lh3.googleusercontent.com/aida/ALJJyrDfcnXDt0nrewjW74qXBK12BFExCeO68LfZdUXEH-8NMwjxv0zRYWRfHvAbnnxjhaNOAr_ba6lkuV4uDV86SwwGQKwaslJ3rDonIRo3yacv1Aob8Fo-0GNkyUSqa4bzYamvA-CM1CnzsBV4HJDIieoo5v1-QXC5buvNr5DnMfArdyd-PQSEI9LQ6XRomoGf3hnqhviNZgqu_6TDSNi7t3eZ5cVgd6ZuXE-SQt4TJI1W4YydurO_AQJUD4qVMUOHmBHGgpOc',
        'https://lh3.googleusercontent.com/aida/ALJJyrAtCfcuLGqtUef-vGCCyXyR3NRAO9_JWrkFp9Osdxt4taD4U6KcTCnNl14ZT1dSWKA-QtZRNPyauyEkl5uPP9hJuOOA9IFDu20jDOsdUIOXnP6LcZ86mrrUwsMe5YniyDhUguKV-OHmHvDyTrIXYsmk71LBMdvogt3sB57447gJygGQzWGSD5iCmIwp8aqHZWVNEBt1DetRx0tea8CNhxPPrYZ21HeR_VqigGjaD8wPcTwzm2WLDKM0r_KrzsnVKAKj',
      ],
      fabric: '100% pure silk organza peshwas with sand beige raw silk inner slip and tailored trouser. Finished with hand-applied muted gold zari and botanical resham along the hem and sleeves.',
      care: 'Specialist dry clean only. Store folded in the accompanying unbleached muslin garment bag away from direct sunlight.',
      delivery: 'Crafted to order in 7 to 10 working days. Complimentary bespoke length and sleeve adjustments are available at our Lahore, Karachi, and Islamabad ateliers.',
    },
    'product-3': { name: 'Zoya Raw Silk Suit', price: 21200, sku: 'LB-SS26-019', category: 'Formals', colorway: 'Blush Pink', description: 'Blush raw silk with a scalloped organza dupatta and understated formal detailing.', image: 'https://lh3.googleusercontent.com/aida/ALJJyrCHlKKD2UXKJSaRM2yCiBOqON73ojmu8ctNGrttW6IJ8F1G7NERaO1hczUtEQ8RLFqrnyIiU59Yr6oNFSi4gN5RXRnJglO-IWcI3_lXk4mUxNnw8OZFLPabQ3ICz07ZEymCuTFuLGYesBJRtxV8riXdnHS_wnXVgoMXauRaoMmAn2Pq4iEuipnb1hGSbHFKjnhFwU1Ry-wnhMFsKBWMbKriZknPRkdFok1i9PidjxNZ3G5oRJl4yQX4gkraJFg95A' },
    'product-4': { name: 'Ayla Silk Kaftan', price: 19400, sku: 'LB-SS26-022', category: 'Pret', colorway: 'Soft Lavender', description: 'A soft lavender silk kaftan with delicate ivory resham motifs.', image: 'https://lh3.googleusercontent.com/aida/ALJJyrAEy6Kf45JR7-z8I6ILx13sbBYj8pBOUXCC3HY4bpg6StfgF0ZHQmNAwOe2ip86vKtBrEttqHEEeqzE7sxuvJ_oRBVGAWKIJVIxpwwVIwCMjGvX6lbL8q5-wpU4ogcAQuoAWemli3CGaWO5lewYs0hlC9uoQ52KRKBaeQk0XkDg33WujfWpWOm2xA1v3DKevAyDNoNhj5C-jA32l2IynL7cW95PSU43Odw4HT1Aoz8_2YMP-ybykpLCu0uGUnKveHU0' },
    'product-5': { name: 'Gulnar Anarkali', price: 27500, sku: 'LB-SS26-025', category: 'Formals', colorway: 'Sage Green', description: 'A flowing sage-green organza Anarkali with blush botanical resham.', image: 'https://lh3.googleusercontent.com/aida/ALJJyrAKMWkWKNVbqoTKLkSCRaVxxsq8jAfBNwaQfDwvoXKiS9U2F8fBWOyJyYb8WkGforogmEhsRkoccnPvCR7t-siPZXsKfo1ElPKIAUGY1f_pI2jEVRy5uyo__ItamtZdg8OAaJYV38FJGzJ9gGOdRtR9TG3Ec7J-e7uQ_2PYyW3dHsMkVIzHWeTfzoXshIfcxd4GmUV8js12H_nReYwkVMcxrZPHaajgI6fIdTH0rNbsciglN6VMaB2NQI4dgUSx3w' },
    'product-6': { name: 'Sahil Silk Kurta', price: 18200, sku: 'LB-SS26-028', category: 'Pret', colorway: 'Sand Beige', description: 'A sand raw-silk kurta accented with precise powder-blue trim.', image: 'https://lh3.googleusercontent.com/aida/ALJJyrAE9NqD66Jl7oXHXNK285gnrHMwFPwbadsL8XHXHw_6mnrSHDFGoD89H8TWHdI-vFdiHeFqXGcZCKQycfBic5UxL9OnAi-cgX1zq4WtFOABWl5iDiMM1JcBrv0NUAJ7DIo9B2rSq1xGgpBYls1kwy5QkXVu58l0_WJXTbRBoJlMuDv8UoiWsM-AVpPe4LCENE6ouWaccWUMJebzXZHam1PpQDt3m9FfoKUlPZw2WeZV3DaoUKP3_ewcUdCkhQY' },
    'product-7': { name: 'Ruhani Angarkha', price: 23900, sku: 'LB-SS26-031', category: 'Formals', colorway: 'Blush Pink', description: 'Blush cotton silk with a muted gold tilla neckline and graceful Angarkha panels.', image: 'https://lh3.googleusercontent.com/aida/ALJJyrB3SXzMH8_kVyBot7TfLKBVFx7HegLOdaUZEtpI-wHCz1_4YtFMvw-nQrPQn8kd_-cDdsY3LoSZKXCzSgNezMBq8ZksVP3TEymAGydQFBtrw1IdkfjfXBMFbVRGWDr4325wU_TZMm6jfXcYUwNNQemrD_HF5cy6fWWFG9--YpkQL4SLw4UK7umHxKI4nZ7yJL0VFnAm9omGSFKUyJowNfMuIpJjMtateDpbEEUiCAQloS_5jjaGTYPqPAOQ2cvt0aw' },
    'product-8': { name: 'Noor Choga Kurta', price: 14800, sku: 'LB-SS26-034', category: 'Pret', colorway: 'Ivory & Lavender', description: 'Ivory textured lawn decorated with soft lavender geometric threadwork.', image: 'https://lh3.googleusercontent.com/aida/ALJJyrCcwy3E9XUXS4qxvAuqFglbqf6WVcxO8vBrktKuc0izBV3gQY_-YXYjdl-x3UIBxeIleXeOjdlFnd83mooc9ZfVoOUzdn6VCIft7UkFHjcWUvr0EU4Cu5A61lSl-nje8tsKuIG_AsG2uhdMxbXRa9R9ICqNCMMXOmJO0kd3KlOospFnbL-_KItviXxglZUH90kJ5aYDjmBqC7E5b4ImBinnn8nHNxIq46ETWEo2U_M__Buzrfl3Jo6hJw5rUeM' },
  };

  const product = details[req.params.productId];
  if (!product) return res.status(404).json({ status: 'error', message: 'Product not found' });
  return res.json({ product });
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
      inventory: false,
      fittings: false,
    },
  });
});

app.get('/api/cart', requireAuth, (req, res) => {
  const userId = req.user.sub;
  const cart = carts.get(userId) || { items: [], giftNote: '' };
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
  const product = Object.prototype.hasOwnProperty.call(cartProductCatalog, productId)
    ? cartProductCatalog[productId]
    : null;

  if (!product) {
    return res.status(404).json({ status: 'error', message: 'Product not found' });
  }
  if (typeof color !== 'string' || !color.trim() || typeof size !== 'string' || !size.trim()) {
    return res.status(400).json({ status: 'error', message: 'Color and size are required' });
  }

  const userId = req.user.sub;
  const cart = carts.get(userId) || { items: [], giftNote: '' };
  const normalizedColor = color.trim();
  const normalizedSize = size.trim();
  const existing = cart.items.find(
    (item) => item.productId === productId && item.color === normalizedColor && item.size === normalizedSize,
  );

  if (existing) {
    existing.quantity = Math.min(existing.quantity + 1, 99);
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
