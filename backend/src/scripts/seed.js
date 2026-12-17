/**
 * Seeds the boutique database with realistic demo data.
 * WARNING: wipes all business tables (roles are kept).
 *
 *   cd backend && npm run db:seed
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, query } from '../config/db.js';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(__dirname, '../../uploads');
const productImgDir = path.join(uploadsDir, 'products');
const categoryImgDir = path.join(uploadsDir, 'categories');

fs.mkdirSync(productImgDir, { recursive: true });
fs.mkdirSync(categoryImgDir, { recursive: true });

/* ------------------------------------------------------------------ */
/* SVG placeholder generator (minimal / modern editorial style)        */
/* ------------------------------------------------------------------ */

const PALETTES = [
  { bg: '#EFEAE3', arch: '#E1D9CE', ink: '#191817', sub: '#6E675E', line: '#C9BFB2' },
  { bg: '#1B1A19', arch: '#282624', ink: '#F2EEE8', sub: '#A79F95', line: '#4A4540' },
  { bg: '#DCD4C8', arch: '#CEC4B5', ink: '#191817', sub: '#5F584F', line: '#B5A996' },
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function wrapLines(text, maxChars = 20, maxLines = 2) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length <= maxChars) {
      current = (current + ' ' + word).trim();
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, maxChars - 1).trimEnd() + '…';
  }
  return lines;
}

function productSvg({ name, label, index = 0 }) {
  const p = PALETTES[index % PALETTES.length];
  const lines = wrapLines(name, 20, 2);
  const nameSvg = lines
    .map((line, i) => `<text x="56" y="${858 + i * 56}" font-size="46" font-weight="500" fill="${p.ink}" letter-spacing="0.5">${esc(line)}</text>`)
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
  <rect width="800" height="1000" fill="${p.bg}"/>
  <path d="M190 790 V420 A210 210 0 0 1 610 420 V790 Z" fill="${p.arch}"/>
  <circle cx="400" cy="470" r="86" fill="none" stroke="${p.ink}" stroke-opacity="0.28" stroke-width="1.5"/>
  <line x1="340" y1="560" x2="460" y2="560" stroke="${p.ink}" stroke-opacity="0.28" stroke-width="1.5"/>
  <line x1="370" y1="580" x2="430" y2="580" stroke="${p.ink}" stroke-opacity="0.18" stroke-width="1.5"/>
  <line x1="56" y1="118" x2="744" y2="118" stroke="${p.line}" stroke-width="1"/>
  <text x="56" y="92" font-family="Helvetica, Arial, sans-serif" font-size="22" letter-spacing="6" fill="${p.sub}">${esc(label.toUpperCase())}</text>
  <text x="744" y="92" text-anchor="end" font-family="Helvetica, Arial, sans-serif" font-size="22" letter-spacing="4" fill="${p.sub}">0${index + 1}</text>
  <g font-family="Helvetica, Arial, sans-serif">${nameSvg}</g>
  <text x="744" y="900" text-anchor="end" font-family="Helvetica, Arial, sans-serif" font-size="18" letter-spacing="5" fill="${p.sub}">BOUTIQUE</text>
</svg>`;
}

// Category art is text-free: the UI overlays the title/subtitle in HTML, so
// baked-in SVG text would duplicate it and get cropped at odd aspect ratios.
function categorySvg({ index = 0, width = 1600, height = 900 }) {
  const p = PALETTES[index % PALETTES.length];
  const h = height;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}" viewBox="0 0 ${width} ${h}">
  <rect width="${width}" height="${h}" fill="${p.bg}"/>
  <path d="M${width - 560} ${h} V${h * 0.42} A280 280 0 0 1 ${width + 0} ${h * 0.42} V${h} Z" fill="${p.arch}"/>
  <circle cx="${width - 280}" cy="${h * 0.5}" r="120" fill="none" stroke="${p.ink}" stroke-opacity="0.25" stroke-width="2"/>
  <line x1="400" y1="560" x2="560" y2="560" stroke="${p.ink}" stroke-opacity="0.2" stroke-width="2"/>
  <line x1="440" y1="590" x2="520" y2="590" stroke="${p.ink}" stroke-opacity="0.12" stroke-width="2"/>
</svg>`;
}

// Simple illustrated dress placeholders shared by the dress products.
const DRESS_SVGS = {
  women: [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <linearGradient id="d1" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#fdf5e6;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#fff4e0;stop-opacity:1" />
    </linearGradient>
  </defs>
  <rect width="100" height="100" fill="url(#d1)" />
  <path d="M 50 22 C 38 22 32 30 32 42 C 32 54 44 68 50 72 C 56 68 68 54 68 42 C 68 30 62 22 50 22 Z" fill="#e8dfd1" stroke="#c9bfb3" stroke-width="1" />
  <path d="M 50 72 C 44 72 40 78 40 84 L 40 98 L 60 98 L 60 84 C 60 78 56 72 50 72 Z" fill="#f0e6db" stroke="#c9bfb3" stroke-width="1" />
  <path d="M 44 28 L 46 34 L 54 34 L 56 28 Z" fill="#fdf5e6" stroke="#c9bfb3" stroke-width="1" />
  <circle cx="50" cy="30" r="5" fill="#e8dfd1" stroke="#c9bfb3" stroke-width="1" />
</svg>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <linearGradient id="d2" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#fdf5e6;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#fff4e0;stop-opacity:1" />
    </linearGradient>
  </defs>
  <rect width="100" height="100" fill="url(#d2)" />
  <path d="M 50 20 C 36 20 30 28 30 40 C 30 52 42 64 50 68 C 58 64 70 52 70 40 C 70 28 64 20 50 20 Z" fill="#e8dfd1" stroke="#c9bfb3" stroke-width="1" />
  <path d="M 50 68 C 42 68 36 76 36 84 L 36 98 L 64 98 L 64 84 C 64 76 58 68 50 68 Z" fill="#f0e6db" stroke="#c9bfb3" stroke-width="1" />
  <path d="M 42 26 L 44 32 L 56 32 L 58 26 Z" fill="#fdf5e6" stroke="#c9bfb3" stroke-width="1" />
  <circle cx="50" cy="28" r="5" fill="#e8dfd1" stroke="#c9bfb3" stroke-width="1" />
  <path d="M 44 44 Q 50 48 56 44" fill="none" stroke="#c9bfb3" stroke-width="1" stroke-linecap="round" />
  <path d="M 46 48 Q 50 52 54 48" fill="none" stroke="#c9bfb3" stroke-width="1" stroke-linecap="round" />
</svg>`,
  ],
  kids: [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <linearGradient id="k1" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#fdf5e6;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#fff4e0;stop-opacity:1" />
    </linearGradient>
  </defs>
  <rect width="100" height="100" fill="url(#k1)" />
  <path d="M 50 24 C 40 24 35 30 35 40 C 35 50 44 60 50 64 C 56 60 65 50 65 40 C 65 30 60 24 50 24 Z" fill="#e8dfd1" stroke="#c9bfb3" stroke-width="1" />
  <path d="M 50 64 C 42 64 38 72 38 80 L 38 96 L 62 96 L 62 80 C 62 72 58 64 50 64 Z" fill="#f0e6db" stroke="#c9bfb3" stroke-width="1" />
  <path d="M 42 30 L 44 36 L 56 36 L 58 30 Z" fill="#fdf5e6" stroke="#c9bfb3" stroke-width="1" />
  <circle cx="50" cy="32" r="4" fill="#e8dfd1" stroke="#c9bfb3" stroke-width="1" />
  <path d="M 45 48 Q 50 54 55 48" fill="none" stroke="#c9bfb3" stroke-width="1" stroke-linecap="round" />
  <path d="M 47 52 Q 50 58 53 52" fill="none" stroke="#c9bfb3" stroke-width="1" stroke-linecap="round" />
</svg>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <linearGradient id="k2" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#fdf5e6;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#fff4e0;stop-opacity:1" />
    </linearGradient>
  </defs>
  <rect width="100" height="100" fill="url(#k2)" />
  <path d="M 50 26 C 38 26 32 32 32 42 C 32 54 44 68 50 72 C 56 68 68 54 68 42 C 68 32 62 26 50 26 Z" fill="#e8dfd1" stroke="#c9bfb3" stroke-width="1" />
  <path d="M 50 72 C 42 72 38 80 38 88 L 38 98 L 62 98 L 62 88 C 62 80 58 72 50 72 Z" fill="#f0e6db" stroke="#c9bfb3" stroke-width="1" />
  <path d="M 44 32 L 46 38 L 54 38 L 56 32 Z" fill="#fdf5e6" stroke="#c9bfb3" stroke-width="1" />
  <circle cx="50" cy="34" r="4" fill="#e8dfd1" stroke="#c9bfb3" stroke-width="1" />
  <path d="M 46 50 Q 50 56 54 50" fill="none" stroke="#c9bfb3" stroke-width="1" stroke-linecap="round" />
  <path d="M 48 54 Q 50 60 52 54" fill="none" stroke="#c9bfb3" stroke-width="1" stroke-linecap="round" />
</svg>`,
  ],
};

/* ------------------------------------------------------------------ */
/* Seed data                                                           */
/* ------------------------------------------------------------------ */

const CATEGORY_TREE = [
  {
    name: 'Women',
    slug: 'women',
    description: 'Considered silhouettes for every day — ethnic, western and dresses.',
    // v2 = text-free art; the query string busts browsers' earlier 7-day cache.
    image_url: '/uploads/categories/women.svg?v=2',
    sort_order: 1,
    children: [
      { name: 'Ethnic', slug: 'ethnic', sort_order: 1, description: 'Kurtas, kurta sets and easy ethnic wear.' },
      { name: 'Western', slug: 'western', sort_order: 2, description: 'Shirts, trousers and everyday essentials.' },
      { name: 'Dresses', slug: 'dresses', sort_order: 3, description: 'Midi, wrap and slip dresses.' },
    ],
  },
  {
    name: 'Kids',
    slug: 'kids',
    description: 'Soft, playful and comfortable clothing for little ones.',
    image_url: '/uploads/categories/kids.svg?v=2',
    sort_order: 2,
    children: [
      { name: 'Boys', slug: 'boys', sort_order: 1, description: 'Kurta sets, shirts and more for boys.' },
      { name: 'Girls', slug: 'girls', sort_order: 2, description: 'Frocks, lehenga sets and everyday wear.' },
      { name: 'Baby', slug: 'baby', sort_order: 3, description: 'Gentle organic cotton for babies.' },
    ],
  },
];

// stock array maps 1:1 to the generated size × colour variants (size-major order).
const PRODUCTS = [
  {
    slug: 'ivory-handloom-kurta-set',
    name: 'Ivory Handloom Kurta Set',
    category: 'ethnic',
    price: 2490,
    compare_at_price: 3200,
    is_featured: true,
    short_description: 'Handwoven cotton-silk kurta with straight pants and a mulmul dupatta.',
    description:
      'A quiet, elegant set crafted from handloom cotton-silk. The straight-cut kurta features a mandarin collar and side slits, paired with comfortable straight pants and a featherlight mulmul dupatta. Finished with delicate tonal thread work at the placket.',
    fabric: 'Kurta: Handloom cotton-silk · Pants: Cotton · Dupatta: Mulmul',
    care: 'Dry clean recommended. Gentle hand wash in cold water with mild detergent.',
    colors: [{ name: 'Ivory', hex: '#F0EADF' }],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: [6, 10, 12, 8, 4],
  },
  {
    slug: 'indigo-block-print-kurta',
    name: 'Indigo Block-Print Kurta',
    category: 'ethnic',
    price: 1890,
    compare_at_price: null,
    is_featured: false,
    short_description: 'Classic indigo kurta with hand block prints and a relaxed fit.',
    description:
      'Hand block-printed by artisans in Rajasthan, this indigo kurta is cut for an easy, relaxed fit. Side pockets, a notched neckline and a curved hem make it a everyday favourite — pair it with white pants or denim.',
    fabric: '100% Cotton',
    care: 'Machine wash cold, inside out, with like colours. Do not bleach.',
    colors: [{ name: 'Indigo', hex: '#2F3B57' }],
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    stock: [9, 14, 11, 7, 2],
  },
  {
    slug: 'linen-wrap-dress',
    name: 'Linen Wrap Dress',
    category: 'dresses',
    imageSet: 'women',
    price: 3290,
    compare_at_price: null,
    is_featured: true,
    short_description: 'Breezy pure-linen midi dress with a flattering wrap silhouette.',
    description:
      'Cut from breathable European linen, this wrap dress skims the body without clinging. A true wrap front with a self-tie waist, three-quarter sleeves and deep side pockets. Easy to dress up with sandals or down with sneakers.',
    fabric: '100% European Linen',
    care: 'Machine wash gentle, cold. Line dry in shade. Warm iron if needed.',
    colors: [
      { name: 'Sage', hex: '#8D9B82' },
      { name: 'Sand', hex: '#D3C2AA' },
    ],
    sizes: ['XS', 'S', 'M', 'L'],
    stock: [5, 9, 8, 3, 4, 7, 6, 2],
  },
  {
    slug: 'noir-slip-midi-dress',
    name: 'Noir Slip Midi Dress',
    category: 'dresses',
    imageSet: 'women',
    price: 2890,
    compare_at_price: 3590,
    is_featured: false,
    short_description: 'Fluid satin-finish slip dress with adjustable straps.',
    description:
      'The little black dress, reimagined. A bias-cut slip dress in fluid satin-finish fabric with a cowl neckline, adjustable spaghetti straps and a midi hem. Fully lined for a smooth drape.',
    fabric: 'Satin-finish viscose blend · Fully lined',
    care: 'Dry clean only.',
    colors: [{ name: 'Black', hex: '#161616' }],
    sizes: ['XS', 'S', 'M', 'L'],
    stock: [3, 8, 6, 0],
  },
  {
    slug: 'high-rise-wide-leg-trousers',
    name: 'High-Rise Wide Leg Trousers',
    category: 'western',
    price: 2190,
    compare_at_price: 2690,
    is_featured: false,
    short_description: 'Tailored wide-leg trousers with a high waist and crisp pleats.',
    description:
      'A modern wardrobe staple. High-rise wide-leg trousers in a structured cotton-linen blend, featuring front pleats, belt loops, side pockets and a concealed hook-and-bar closure.',
    fabric: 'Cotton-Linen blend',
    care: 'Machine wash cold. Tumble dry low. Warm iron.',
    colors: [{ name: 'Charcoal', hex: '#3A3A3A' }],
    sizes: ['26', '28', '30', '32', '34'],
    stock: [4, 7, 9, 6, 1],
  },
  {
    slug: 'boxy-cotton-poplin-shirt',
    name: 'Boxy Cotton Poplin Shirt',
    category: 'western',
    price: 1490,
    compare_at_price: null,
    is_featured: false,
    short_description: 'Crisp poplin shirt with a relaxed boxy fit and dropped shoulders.',
    description:
      'An everyday white shirt with a difference — a boxy, slightly cropped silhouette, dropped shoulders and a curved hem. Made from breathable cotton poplin that gets softer with every wash.',
    fabric: '100% Cotton Poplin',
    care: 'Machine wash cold. Tumble dry low.',
    colors: [{ name: 'White', hex: '#F6F4EF' }],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    stock: [8, 12, 15, 9, 5],
  },
  {
    slug: 'boys-cotton-kurta-pyjama-set',
    name: "Boys' Cotton Kurta & Pyjama Set",
    category: 'boys',
    price: 1290,
    compare_at_price: 1690,
    is_featured: true,
    short_description: 'Soft cotton kurta with matching pyjama — festive and comfortable.',
    description:
      'A festive-ready kurta set in soft breathable cotton. Features a mandarin collar, wooden buttons and comfortable elastic-waist pyjamas. Gentle on sensitive skin, made for all-day play.',
    fabric: '100% Cotton',
    care: 'Machine wash cold with like colours.',
    colors: [{ name: 'Sandstone', hex: '#D8C6A6' }],
    sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-11Y'],
    stock: [6, 10, 12, 7, 4],
  },
  {
    slug: 'boys-denim-shirt',
    name: "Boys' Soft Denim Shirt",
    category: 'boys',
    price: 1190,
    compare_at_price: null,
    is_featured: false,
    short_description: 'Lightweight denim shirt with snap buttons and a chest pocket.',
    description:
      'A rugged-but-soft denim shirt for everyday adventures. Made from lightweight washed denim with snap buttons, a chest pocket and a relaxed fit that layers easily.',
    fabric: '100% Cotton Denim',
    care: 'Machine wash cold, inside out. Tumble dry low.',
    colors: [{ name: 'Denim', hex: '#4B6484' }],
    sizes: ['4-5Y', '6-7Y', '8-9Y', '10-11Y'],
    stock: [7, 9, 5, 0],
  },
  {
    slug: 'girls-floral-cotton-frock',
    name: "Girls' Floral Cotton Frock",
    category: 'girls',
    imageSet: 'kids',
    price: 1390,
    compare_at_price: 1790,
    is_featured: true,
    short_description: 'Twirl-worthy cotton frock with a floral print and gathered skirt.',
    description:
      'Made for twirling. A breezy cotton frock with a hand-drawn floral print, smocked bodice, puff sleeves and a gathered skirt with a full lining. Finished with a back button placket.',
    fabric: '100% Cotton · Lined',
    care: 'Machine wash cold, gentle cycle.',
    colors: [{ name: 'Rose', hex: '#D8A69F' }],
    sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y'],
    stock: [5, 9, 8, 3],
  },
  {
    slug: 'girls-embroidered-lehenga-set',
    name: "Girls' Embroidered Lehenga Set",
    category: 'girls',
    price: 2490,
    compare_at_price: 3190,
    is_featured: false,
    short_description: 'Festive lehenga with embroidered choli and soft net dupatta.',
    description:
      'A celebration-ready lehenga set featuring a flared skirt with delicate thread embroidery, a comfortable lined choli with back ties and a soft net dupatta. Designed to keep little ones comfortable through every function.',
    fabric: 'Skirt: Cotton silk blend · Lining: Cotton · Dupatta: Soft net',
    care: 'Dry clean only.',
    colors: [{ name: 'Berry', hex: '#8C3B5A' }],
    sizes: ['4-5Y', '6-7Y', '8-9Y', '10-11Y'],
    stock: [3, 6, 5, 2],
  },
  {
    slug: 'baby-organic-cotton-romper-set',
    name: 'Baby Organic Cotton Romper (Set of 3)',
    category: 'baby',
    price: 990,
    compare_at_price: 1290,
    is_featured: false,
    short_description: 'Pack of three gentle organic cotton rompers with snap closures.',
    description:
      'A handy pack of three rompers made from GOTS-certified organic cotton. Nickle-free snap closures at the bottom for quick changes, envelope necklines and flat seams that are gentle on newborn skin.',
    fabric: '100% Organic Cotton (GOTS certified)',
    care: 'Machine wash cold, gentle. Do not bleach.',
    colors: [{ name: 'Mist', hex: '#CBD6D1' }],
    sizes: ['0-3M', '3-6M', '6-9M', '9-12M'],
    stock: [10, 12, 9, 6],
  },
  {
    slug: 'baby-muslin-swaddle-wraps',
    name: 'Baby Muslin Swaddle Wraps (Pack of 2)',
    category: 'baby',
    price: 790,
    compare_at_price: null,
    is_featured: false,
    short_description: 'Breathable double-gauze muslin swaddles in calming neutral tones.',
    description:
      'Two generously sized swaddle wraps in ultra-soft, breathable double-gauze muslin. Pre-washed for softness and designed to get even cozier with every wash. Ideal for swaddling, nursing covers or burp cloths.',
    fabric: '100% Double-gauze Cotton Muslin',
    care: 'Machine wash warm. Tumble dry low.',
    colors: [{ name: 'Oat', hex: '#E3D8C4' }],
    sizes: ['0-3M', '3-6M'],
    stock: [14, 11],
  },
];

// Three test logins per role (all use mobile + OTP; see README for the table).
const USERS = [
  // Owners
  { role: 1, full_name: 'Aarohi Sharma', phone: '9876543210', email: 'owner@boutique.local' },
  { role: 1, full_name: 'Naina Kapoor', phone: '9876543211', email: 'naina@boutique.local' },
  { role: 1, full_name: 'Vikram Sethi', phone: '9876543212', email: 'vikram@boutique.local' },
  // Women's staff
  { role: 2, full_name: 'Meera Nair', phone: '9876500001', email: 'meera@boutique.local', staffOf: 'women' },
  { role: 2, full_name: 'Priya Deshmukh', phone: '9876500003', email: 'priya@boutique.local', staffOf: 'women' },
  { role: 2, full_name: 'Sana Khan', phone: '9876500004', email: 'sana@boutique.local', staffOf: 'women' },
  // Kids' staff
  { role: 2, full_name: 'Kavya Reddy', phone: '9876500002', email: 'kavya@boutique.local', staffOf: 'kids' },
  { role: 2, full_name: 'Neha Joshi', phone: '9876500005', email: 'neha@boutique.local', staffOf: 'kids' },
  { role: 2, full_name: 'Arjun Menon', phone: '9876500006', email: 'arjun@boutique.local', staffOf: 'kids' },
  // Customers
  { role: 3, full_name: 'Ananya Iyer', phone: '9812345678', email: 'ananya@example.com' },
  { role: 3, full_name: 'Riya Verma', phone: '9812345679', email: 'riya@example.com' },
  { role: 3, full_name: 'Diya Patel', phone: '9812345680', email: 'diya@example.com' },
];

const COUPONS = [
  {
    code: 'WELCOME10', description: '10% off your first order (up to ₹500)',
    discount_type: 'percentage', discount_value: 10, min_order_amount: 1500,
    max_discount_amount: 500, usage_limit: 100, per_user_limit: 1,
    starts_at: 'NOW() - INTERVAL 45 DAY', expires_at: 'NOW() + INTERVAL 90 DAY', is_active: 1,
  },
  {
    code: 'FLAT250', description: 'Flat ₹250 off on orders above ₹2,500',
    discount_type: 'fixed', discount_value: 250, min_order_amount: 2500,
    max_discount_amount: null, usage_limit: 50, per_user_limit: 1,
    starts_at: 'NOW() - INTERVAL 40 DAY', expires_at: 'NOW() + INTERVAL 60 DAY', is_active: 1,
  },
  {
    code: 'FESTIVE15', description: '15% off up to ₹800 on orders above ₹3,000',
    discount_type: 'percentage', discount_value: 15, min_order_amount: 3000,
    max_discount_amount: 800, usage_limit: 200, per_user_limit: 2,
    starts_at: 'NOW() - INTERVAL 30 DAY', expires_at: 'NOW() + INTERVAL 30 DAY', is_active: 1,
  },
  {
    code: 'SUMMER20', description: 'Expired summer coupon (kept for testing)',
    discount_type: 'percentage', discount_value: 20, min_order_amount: 1000,
    max_discount_amount: 400, usage_limit: 100, per_user_limit: 1,
    starts_at: 'NOW() - INTERVAL 120 DAY', expires_at: 'NOW() - INTERVAL 30 DAY', is_active: 1,
  },
];

const DEMO_ADDRESSES = [
  {
    phone: '9812345678', label: 'Home', full_name: 'Ananya Iyer', address_phone: '9812345678',
    line1: 'Flat 302, Lotus Residency', line2: '14th Main, Indiranagar',
    city: 'Bengaluru', state: 'Karnataka', postal_code: '560038',
  },
  {
    phone: '9812345679', label: 'Home', full_name: 'Riya Verma', address_phone: '9812345679',
    line1: '27 Rosewood Apartments', line2: 'Sector 56',
    city: 'Gurugram', state: 'Haryana', postal_code: '122011',
  },
];

// Demo orders: [daysAgo, hoursAgo, customerPhone, status, couponCode|null, items[[slug,size,color,qty]], notes|null]
const DEMO_ORDERS = [
  [1, 2, '9812345678', 'delivered', 'FESTIVE15', [['linen-wrap-dress', 'M', 'Sage', 1], ['baby-muslin-swaddle-wraps', '0-3M', 'Oat', 1]], 'Gift wrap if possible — it’s for my sister.'],
  [1, 6, '9812345679', 'pending', null, [['girls-floral-cotton-frock', '4-5Y', 'Rose', 1], ['boys-denim-shirt', '6-7Y', 'Denim', 1]], null],
  [2, 4, '9812345678', 'confirmed', 'WELCOME10', [['ivory-handloom-kurta-set', 'M', 'Ivory', 1], ['boxy-cotton-poplin-shirt', 'S', 'White', 1]], null],
  [3, 9, '9812345679', 'processing', null, [['girls-embroidered-lehenga-set', '6-7Y', 'Berry', 1]], 'Please pack carefully, it’s a gift for a wedding.'],
  [5, 3, '9812345678', 'shipped', 'FESTIVE15', [['linen-wrap-dress', 'L', 'Sand', 1], ['indigo-block-print-kurta', 'M', 'Indigo', 1]], null],
  [8, 5, '9812345679', 'delivered', 'FLAT250', [['boys-cotton-kurta-pyjama-set', '4-5Y', 'Sandstone', 1], ['baby-organic-cotton-romper-set', '3-6M', 'Mist', 1], ['baby-muslin-swaddle-wraps', '3-6M', 'Oat', 1]], null],
  [10, 8, '9812345678', 'cancelled', null, [['noir-slip-midi-dress', 'S', 'Black', 1]], 'Changed my mind — ordered the linen dress instead.'],
  [13, 2, '9812345678', 'delivered', 'FLAT250', [['girls-floral-cotton-frock', '4-5Y', 'Rose', 2], ['boxy-cotton-poplin-shirt', 'M', 'White', 1]], null],
  [17, 6, '9812345679', 'delivered', 'FESTIVE15', [['high-rise-wide-leg-trousers', '28', 'Charcoal', 1], ['indigo-block-print-kurta', 'L', 'Indigo', 1]], null],
  [21, 3, '9812345678', 'delivered', null, [['linen-wrap-dress', 'S', 'Sage', 1], ['baby-organic-cotton-romper-set', '0-3M', 'Mist', 1]], null],
  [27, 7, '9812345679', 'delivered', null, [['boys-denim-shirt', '8-9Y', 'Denim', 1], ['girls-floral-cotton-frock', '6-7Y', 'Rose', 1]], null],
  [38, 4, '9812345678', 'delivered', null, [['ivory-handloom-kurta-set', 'L', 'Ivory', 1], ['high-rise-wide-leg-trousers', '30', 'Charcoal', 1]], null],
  [47, 5, '9812345679', 'delivered', null, [['boys-cotton-kurta-pyjama-set', '6-7Y', 'Sandstone', 1], ['girls-embroidered-lehenga-set', '4-5Y', 'Berry', 1]], null],
];

// [productSlug, reviewerPhone, rating, title, comment, daysAgo]
const REVIEWS = [
  ['ivory-handloom-kurta-set', '9812345678', 5, 'Beautiful fabric', 'The handloom fabric is gorgeous and so breathable. Fits true to size.', 6],
  ['ivory-handloom-kurta-set', '9812345679', 4, 'Elegant set', 'Lovely set for family functions. The dupatta is very light.', 12],
  ['indigo-block-print-kurta', '9812345678', 5, 'My new favourite', 'Perfect for daily wear. The block print is even prettier in person.', 4],
  ['linen-wrap-dress', '9812345679', 5, 'So flattering', 'The wrap fit is very flattering and the linen is great quality.', 8],
  ['noir-slip-midi-dress', '9812345678', 4, 'Great LBD', 'Sizing runs slightly large, but the fabric and fall are lovely.', 15],
  ['girls-floral-cotton-frock', '9812345679', 5, 'My daughter loves it', 'Soft cotton and a really pretty print. She wants to wear it every day!', 3],
  ['boys-cotton-kurta-pyjama-set', '9812345678', 5, 'Great festive wear', 'Comfortable cotton and well stitched. Ordered one size up.', 9],
  ['baby-organic-cotton-romper-set', '9812345679', 5, 'So soft', 'Very gentle on my baby’s skin. The snaps are sturdy and easy to use.', 5],
];

const SKU_SAFE = (s) => s.replace(/[^a-zA-Z0-9]/g, '');
const colorCode = (name) => name.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');

/* ------------------------------------------------------------------ */
/* Seed runner                                                         */
/* ------------------------------------------------------------------ */

async function main() {
  console.log('🌱 Seeding boutique_db …');

  await query('SET FOREIGN_KEY_CHECKS = 0');
  const tables = [
    'contact_messages', 'otp_codes', 'reviews', 'payments', 'order_items', 'orders',
    'coupons', 'addresses', 'wishlists', 'cart_items', 'carts', 'inventory',
    'product_variants', 'product_images', 'products', 'staff_permissions', 'users', 'categories',
  ];
  for (const t of tables) await query(`TRUNCATE TABLE ${t}`);
  await query('SET FOREIGN_KEY_CHECKS = 1');

  /* ---------- categories ---------- */
  const catIds = {};
  for (const top of CATEGORY_TREE) {
    const res = await query(
      `INSERT INTO categories (parent_id, name, slug, description, image_url, sort_order, is_active)
       VALUES (NULL, ?, ?, ?, ?, ?, 1)`,
      [top.name, top.slug, top.description, top.image_url, top.sort_order],
    );
    catIds[top.slug] = res.insertId;
    fs.writeFileSync(
      path.join(categoryImgDir, `${top.slug}.svg`),
      categorySvg({ index: top.slug === 'women' ? 0 : 1 }),
    );
    for (const child of top.children) {
      const cRes = await query(
        `INSERT INTO categories (parent_id, name, slug, description, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [res.insertId, child.name, child.slug, child.description, child.sort_order],
      );
      catIds[child.slug] = cRes.insertId;
    }
  }
  console.log(`  ✓ categories (${Object.keys(catIds).length})`);

  /* ---------- users ---------- */
  const userIds = {};
  for (const u of USERS) {
    const res = await query(
      `INSERT INTO users (role_id, full_name, phone, email) VALUES (?, ?, ?, ?)`,
      [u.role, u.full_name, u.phone, u.email],
    );
    userIds[u.phone] = res.insertId;
    if (u.staffOf) {
      await query(
        `INSERT INTO staff_permissions (user_id, category_id) VALUES (?, ?)`,
        [res.insertId, catIds[u.staffOf]],
      );
    }
    if (u.role === 3) await query(`INSERT INTO carts (user_id) VALUES (?)`, [res.insertId]);
  }
  console.log(`  ✓ users (${USERS.length}) — 3 owners, 6 staff, 3 customers`);

  /* ---------- products ---------- */
  const productIds = {};
  const variantIds = [];
  let variantTotal = 0;

  for (let i = 0; i < PRODUCTS.length; i += 1) {
    const p = PRODUCTS[i];
    const createdAt = `NOW() - INTERVAL ${(PRODUCTS.length - i) * 2} DAY`;

    const pRes = await query(
      `INSERT INTO products
         (category_id, name, slug, short_description, description, fabric, care_instructions,
          price, compare_at_price, is_active, is_featured, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ${createdAt}, ${createdAt})`,
      [
        catIds[p.category], p.name, p.slug, p.short_description, p.description, p.fabric, p.care,
        p.price, p.compare_at_price, p.is_featured ? 1 : 0, userIds['9876543210'],
      ],
    );
    const productId = pRes.insertId;
    productIds[p.slug] = productId;

    // two placeholder images per product (shared dress art or generated palettes)
    const label = p.category.charAt(0).toUpperCase() + p.category.slice(1);
    for (let img = 0; img < 2; img += 1) {
      const file = p.imageSet ? `${p.imageSet}-dress-${img + 1}.svg` : `${p.slug}-${img + 1}.svg`;
      const svg = p.imageSet ? DRESS_SVGS[p.imageSet][img] : productSvg({ name: p.name, label, index: img });
      fs.writeFileSync(productImgDir + path.sep + file, svg);
      await query(
        `INSERT INTO product_images (product_id, url, alt_text, sort_order) VALUES (?, ?, ?, ?)`,
        [productId, `/uploads/products/${file}`, `${p.name} — view ${img + 1}`, img],
      );
    }

    // variants: size-major order across colours, matching the stock array
    let stockIdx = 0;
    for (const size of p.sizes) {
      for (const color of p.colors) {
        const sku = `BTQ-${String(i + 1).padStart(3, '0')}-${colorCode(color.name)}-${SKU_SAFE(size)}`;
        const vRes = await query(
          `INSERT INTO product_variants (product_id, size, color, color_hex, sku) VALUES (?, ?, ?, ?, ?)`,
          [productId, size, color.name, color.hex, sku],
        );
        const qty = p.stock[stockIdx] ?? 0;
        stockIdx += 1;
        await query(`INSERT INTO inventory (variant_id, quantity, low_stock_threshold) VALUES (?, ?, 3)`, [vRes.insertId, qty]);
        variantIds.push({ id: vRes.insertId, productId, slug: p.slug, categoryId: catIds[p.category], size, color: color.name, sku, price: p.price });
        variantTotal += 1;
      }
    }
  }
  console.log(`  ✓ products (${PRODUCTS.length}) · variants (${variantTotal}) · images (${PRODUCTS.length * 2})`);

  /* ---------- reviews ---------- */
  for (const [slug, phone, rating, title, comment, daysAgo] of REVIEWS) {
    await query(
      `INSERT INTO reviews (product_id, user_id, rating, title, comment, is_approved, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, NOW() - INTERVAL ? DAY, NOW() - INTERVAL ? DAY)`,
      [productIds[slug], userIds[phone], rating, title, comment, daysAgo, daysAgo],
    );
  }
  console.log(`  ✓ reviews (${REVIEWS.length})`);

  /* ---------- coupons ---------- */
  for (const c of COUPONS) {
    await query(
      `INSERT INTO coupons
         (code, description, discount_type, discount_value, min_order_amount, max_discount_amount,
          usage_limit, per_user_limit, starts_at, expires_at, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ${c.starts_at}, ${c.expires_at}, ?)`,
      [
        c.code, c.description, c.discount_type, c.discount_value, c.min_order_amount,
        c.max_discount_amount, c.usage_limit, c.per_user_limit, c.is_active,
      ],
    );
  }
  console.log(`  ✓ coupons (${COUPONS.length})`);

  /* ---------- demo addresses + orders ---------- */
  const addressByPhone = {};
  for (const a of DEMO_ADDRESSES) {
    await query(
      `INSERT INTO addresses (user_id, label, full_name, phone, line1, line2, city, state, postal_code, country, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'India', 1)`,
      [userIds[a.phone], a.label, a.full_name, a.address_phone, a.line1, a.line2, a.city, a.state, a.postal_code],
    );
    addressByPhone[a.phone] = a;
  }

  const variantByKey = new Map(variantIds.map((v) => [`${v.slug}|${v.size}|${v.color}`, v]));
  const couponRules = new Map();
  for (const c of COUPONS) {
    couponRules.set(c.code, {
      id: null,
      code: c.code,
      type: c.discount_type,
      value: c.discount_value,
      minOrder: c.min_order_amount,
      maxDiscount: c.max_discount_amount,
    });
  }
  const couponRows = await query(`SELECT id, code FROM coupons`);
  couponRows.forEach((r) => couponRules.get(r.code) && (couponRules.get(r.code).id = r.id));

  const round2 = (n) => Math.round(n * 100) / 100;
  const pad2 = (n) => String(n).padStart(2, '0');
  const toMysql = (d) =>
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;

  const now = new Date();
  const stockUsed = new Map();
  const couponUse = new Map();
  let orderTotal = 0;

  for (let i = 0; i < DEMO_ORDERS.length; i += 1) {
    const [daysAgo, hoursAgo, phone, status, couponCode, items, notes] = DEMO_ORDERS[i];
    const placed = new Date(now.getTime() - daysAgo * 86400000 - hoursAgo * 3600000);
    const addr = addressByPhone[phone];

    const lines = items.map(([slug, size, color, qty]) => {
      const v = variantByKey.get(`${slug}|${size}|${color}`);
      if (!v) throw new Error(`Seed order references unknown variant ${slug} ${size} ${color}`);
      return { ...v, qty, lineTotal: round2(v.price * qty) };
    });
    const subtotal = round2(lines.reduce((sum, l) => sum + l.lineTotal, 0));

    let coupon = null;
    let discount = 0;
    if (couponCode) {
      coupon = couponRules.get(couponCode);
      if (!coupon || subtotal < coupon.minOrder) throw new Error(`Seed order coupon ${couponCode} doesn’t apply`);
      if (coupon.type === 'percentage') {
        discount = round2((subtotal * coupon.value) / 100);
        if (coupon.maxDiscount != null) discount = Math.min(discount, coupon.maxDiscount);
      } else {
        discount = coupon.value;
      }
      discount = round2(Math.min(discount, subtotal));
    }

    const shippingFee = subtotal >= env.shipping.freeThreshold ? 0 : env.shipping.fee;
    const total = round2(subtotal - discount + shippingFee);
    const ymd = `${String(placed.getFullYear()).slice(-2)}${pad2(placed.getMonth() + 1)}${pad2(placed.getDate())}`;
    const orderNumber = `ATL-${ymd}-${4201 + i * 13}`;

    const cancelledAt = status === 'cancelled' ? new Date(placed.getTime() + 5 * 3600000) : null;
    const updatedAt =
      status === 'cancelled'
        ? cancelledAt
        : status === 'delivered'
          ? new Date(placed.getTime() + Math.min(2 * 86400000, (now.getTime() - placed.getTime()) / 2))
          : new Date(placed.getTime() + Math.min(4 * 3600000, (now.getTime() - placed.getTime()) / 4));

    const orderRes = await query(
      `INSERT INTO orders
         (order_number, user_id, status, payment_status, payment_method,
          subtotal, discount_amount, shipping_fee, total_amount, coupon_id, coupon_code,
          shipping_name, shipping_phone, shipping_line1, shipping_line2,
          shipping_city, shipping_state, shipping_postal_code, shipping_country, notes,
          placed_at, updated_at, cancelled_at)
       VALUES (?, ?, ?, ?, 'cod', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'India', ?, ?, ?, ?)`,
      [
        orderNumber, userIds[phone], status, status === 'delivered' ? 'paid' : 'pending',
        subtotal, discount, shippingFee, total, coupon ? coupon.id : null, coupon ? coupon.code : null,
        addr.full_name, addr.address_phone, addr.line1, addr.line2, addr.city, addr.state, addr.postal_code,
        notes, toMysql(placed), toMysql(updatedAt), cancelledAt ? toMysql(cancelledAt) : null,
      ],
    );
    const orderId = orderRes.insertId;

    for (const l of lines) {
      await query(
        `INSERT INTO order_items
           (order_id, product_id, variant_id, category_id, product_name, size, color, sku, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [orderId, l.productId, l.id, l.categoryId, PRODUCTS.find((p) => p.slug === l.slug).name, l.size, l.color, l.sku, l.price, l.qty, l.lineTotal],
      );
      if (status !== 'cancelled') stockUsed.set(l.id, (stockUsed.get(l.id) || 0) + l.qty);
    }

    const paid = status === 'delivered';
    await query(
      `INSERT INTO payments (order_id, amount, method, status, paid_at, created_at) VALUES (?, ?, 'cod', ?, ?, ?)`,
      [orderId, total, paid ? 'success' : 'pending', paid ? toMysql(updatedAt) : null, toMysql(placed)],
    );

    if (coupon) couponUse.set(coupon.code, (couponUse.get(coupon.code) || 0) + 1);
    orderTotal += 1;
  }

  for (const [code, used] of couponUse) {
    await query(`UPDATE coupons SET used_count = ? WHERE code = ?`, [used, code]);
  }
  for (const [variantId, qty] of stockUsed) {
    await query(`UPDATE inventory SET quantity = GREATEST(quantity - ?, 0) WHERE variant_id = ?`, [qty, variantId]);
  }
  console.log(`  ✓ demo orders (${orderTotal}) · addresses (${DEMO_ADDRESSES.length}) · stock adjusted`);

  console.log('\n✅ Seed complete.\n');
  console.log('Demo logins (mobile OTP — the code is printed in the backend terminal and shown in the UI in dev mode):');
  console.log('  Owner          +91 98765 43210');
  console.log("  Women's staff  +91 98765 00001  (Meera — Women's manager)");
  console.log("  Kids' staff    +91 98765 00002  (Kavya — Kids' manager)");
  console.log('  Customer       +91 98123 45678  (Ananya)');
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
