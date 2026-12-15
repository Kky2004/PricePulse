/**
 * Fills a LOCAL development database with sample data: real product names,
 * made-up prices, ratings, sellers and history. The site's footer and FAQ say
 * the prices are sample data. "Go to store" links open each store's search for the
 * product, not a specific listing, so the visitor sees the store's real price.
 *
 *   npm run seed:dev
 *
 * It wipes every table first, so it refuses to run unless DATABASE_URL points
 * at localhost and the database name ends in "_dev". It can never touch Supabase.
 *
 * Demo logins (local only, fake, safe to keep in git):
 *   admin@pricepulse.test / demo-admin-pass   (put DEV_ADMIN_ID in ADMIN_USER_IDS)
 *   shopper@pricepulse.test / demo-shopper-pass
 */
import "dotenv/config";
import { pathToFileURL } from "node:url";
import { hashPassword } from "../src/lib/password.js";
import { slugify } from "../src/lib/slug.js";

export const DEV_ADMIN_ID = "00000000-0000-4000-8000-00000000a001";
const DEV_SHOPPER_ID = "00000000-0000-4000-8000-00000000a002";

type SampleProduct = {
  title: string;
  brand: string | null; // null: brand unknown (the UI must cope)
  category: string | null; // null: category unknown
  base: number; // typical price in rupees; each store's price varies around it
  description?: string;
};

// prettier-ignore
const CATALOGUE: SampleProduct[] = [
  { title: "Apple iPhone 15 (128 GB) - Black", brand: "Apple", category: "Phones", base: 69900, description: "6.1-inch Super Retina XDR display, A16 Bionic chip and a 48 MP main camera." },
  { title: "Samsung Galaxy S24 5G (8 GB RAM, 256 GB) - Onyx Black", brand: "Samsung", category: "Phones", base: 74999, description: "6.2-inch Dynamic AMOLED 2X display and a 50 MP main camera." },
  { title: "Redmi Note 13 Pro 5G (8 GB RAM, 256 GB) - Midnight Black", brand: "Redmi", category: "Phones", base: 26999, description: "6.67-inch AMOLED display and a 200 MP main camera." },
  { title: "Realme 12 Pro 5G (8 GB RAM, 256 GB) - Navigator Beige", brand: "Realme", category: "Phones", base: 25999 },
  { title: "Apple iPhone 16 (128 GB) - Ultramarine", brand: "Apple", category: "Phones", base: 79900 },
  { title: "Samsung Galaxy A35 5G (8 GB RAM, 128 GB) - Awesome Navy", brand: "Samsung", category: "Phones", base: 30999 },
  { title: "Samsung Galaxy M35 5G (6 GB RAM, 128 GB) - Moonlight Blue", brand: "Samsung", category: "Phones", base: 17999 },
  { title: "Samsung Galaxy S23 FE 5G (8 GB RAM, 128 GB) - Mint", brand: "Samsung", category: "Phones", base: 34999 },
  { title: "Redmi 13C 5G (4 GB RAM, 128 GB) - Starlight Black", brand: "Redmi", category: "Phones", base: 10499 },
  { title: "Realme Narzo 70 Pro 5G (8 GB RAM, 128 GB) - Glass Green", brand: "Realme", category: "Phones", base: 19999 },
  { title: "OnePlus Nord CE4 5G (8 GB RAM, 128 GB) - Dark Chrome", brand: "OnePlus", category: "Phones", base: 24999 },
  { title: "Vivo T3 5G (8 GB RAM, 128 GB) - Cosmic Blue", brand: "Vivo", category: "Phones", base: 19999 },
  { title: "Google Pixel 8a (8 GB RAM, 128 GB) - Obsidian", brand: "Google", category: "Phones", base: 52999 },
  { title: "Motorola Edge 50 Fusion (8 GB RAM, 128 GB) - Forest Blue", brand: "Motorola", category: "Phones", base: 22999 },
  { title: "iQOO Z9 5G (8 GB RAM, 128 GB) - Brushed Green", brand: "iQOO", category: "Phones", base: 19999 },

  { title: "Apple AirPods Pro (2nd generation) with USB-C", brand: "Apple", category: "Audio", base: 24900 },
  { title: "Samsung Galaxy Buds2 Pro - Graphite", brand: "Samsung", category: "Audio", base: 17999 },
  { title: "boAt Airdopes 141 TWS Earbuds - Bold Black", brand: "boAt", category: "Audio", base: 1299 },
  { title: "OnePlus Nord Buds 2r TWS Earbuds - Deep Grey", brand: "OnePlus", category: "Audio", base: 2199 },
  { title: "Realme Buds T300 TWS Earbuds - Stylish Black", brand: "Realme", category: "Audio", base: 2299 },
  { title: "Redmi Buds 5 TWS Earbuds - Fusion Black", brand: "Redmi", category: "Audio", base: 2999 },
  { title: "Sony WH-1000XM5 Wireless Noise Cancelling Headphones - Black", brand: "Sony", category: "Audio", base: 29990, description: "Wireless over-ear headphones with active noise cancelling." },
  { title: "JBL Flip 6 Portable Bluetooth Speaker - Blue", brand: "JBL", category: "Audio", base: 9999 },
  { title: "boAt Stone 352 Bluetooth Speaker - Raging Red", brand: "boAt", category: "Audio", base: 1799 },

  { title: "Apple MacBook Air 13-inch M2 (8 GB RAM, 256 GB SSD) - Midnight", brand: "Apple", category: "Laptops", base: 89990, description: "13.6-inch Liquid Retina display and the Apple M2 chip." },
  { title: "HP 15s Ryzen 5 5500U Laptop (16 GB RAM, 512 GB SSD)", brand: "HP", category: "Laptops", base: 45999 },
  { title: "Lenovo IdeaPad Slim 3 Intel Core i5 12th Gen (16 GB RAM, 512 GB SSD)", brand: "Lenovo", category: "Laptops", base: 52999 },
  { title: "ASUS Vivobook 15 Intel Core i3 12th Gen (8 GB RAM, 512 GB SSD)", brand: "ASUS", category: "Laptops", base: 35990 },
  { title: "Dell Inspiron 3520 Intel Core i5 12th Gen (16 GB RAM, 512 GB SSD)", brand: "Dell", category: "Laptops", base: 54990 },

  { title: "Apple Watch SE (2nd generation, GPS, 40 mm) - Midnight", brand: "Apple", category: "Wearables", base: 29900 },
  { title: "Samsung Galaxy Watch6 Bluetooth (40 mm) - Graphite", brand: "Samsung", category: "Wearables", base: 29999 },
  { title: "Noise ColorFit Pro 5 Smartwatch - Jet Black", brand: "Noise", category: "Wearables", base: 3999 },
  { title: "Fire-Boltt Phoenix Pro Smartwatch - Black", brand: "Fire-Boltt", category: "Wearables", base: 1499 },
  { title: "Amazfit Bip 5 Smartwatch - Soft Black", brand: "Amazfit", category: "Wearables", base: 7499 },

  { title: "Apple iPad (10th generation, Wi-Fi, 64 GB) - Blue", brand: "Apple", category: "Tablets", base: 34900 },
  { title: "Samsung Galaxy Tab S9 FE (Wi-Fi, 6 GB RAM, 128 GB) - Gray", brand: "Samsung", category: "Tablets", base: 36999 },
  { title: "Redmi Pad SE (6 GB RAM, 128 GB) - Graphite Gray", brand: "Redmi", category: "Tablets", base: 13999 },
  { title: "Realme Pad 2 (6 GB RAM, 128 GB) - Imagination Grey", brand: "Realme", category: "Tablets", base: 17999 },
  { title: "Lenovo Tab M10 3rd Gen (4 GB RAM, 64 GB) - Storm Grey", brand: "Lenovo", category: "Tablets", base: 12999 },

  { title: "Samsung 24-inch Full HD IPS Monitor", brand: "Samsung", category: "Displays", base: 9999 },
  { title: "LG 27-inch 4K UHD IPS Monitor", brand: "LG", category: "Displays", base: 24999 },
  { title: "Acer 24-inch Full HD IPS Monitor", brand: "Acer", category: "Displays", base: 7999 },

  { title: "Logitech MK215 Wireless Keyboard and Mouse Combo", brand: "Logitech", category: "Accessories", base: 1495 },
  { title: "Logitech M331 Silent Plus Wireless Mouse - Black", brand: "Logitech", category: "Accessories", base: 1295 },
  { title: "Samsung 25W USB-C Fast Charger - White", brand: "Samsung", category: "Accessories", base: 1299 },
  { title: "Xiaomi Mi 20000 mAh Power Bank 3i - Black", brand: "Xiaomi", category: "Accessories", base: 2199 },
  // Unknown brand and/or category, as some imported products are.
  { title: "65W GaN USB-C Fast Charger", brand: null, category: "Accessories", base: 1899 },
  { title: "TP-Link Archer AX23 Wi-Fi 6 Router", brand: "TP-Link", category: null, base: 4299 },
  { title: "Ambrane 10000 mAh Power Bank - Black", brand: "Ambrane", category: null, base: 999 },
  { title: "USB-C to Lightning Cable (1 m)", brand: null, category: null, base: 699 },
];
/** The store's own search for a product, e.g. amazon.in/s?k=Apple+iPhone+15+128+GB. */
const STORE_SEARCH: Record<string, string> = {
  Amazon: "https://www.amazon.in/s?k=",
  Flipkart: "https://www.flipkart.com/search?q=",
  Meesho: "https://www.meesho.com/search?q=",
};
function storeSearchUrl(platform: string, title: string): string {
  // "Apple iPhone 15 (128 GB) - Black" -> "Apple iPhone 15 128 GB": the colour and
  // brackets make store searches too narrow.
  const query = title.replace(/\s+-\s+[^-]+$/, "").replace(/[()]/g, " ").replace(/\s+/g, " ").trim();
  return STORE_SEARCH[platform]! + encodeURIComponent(query).replace(/%20/g, "+");
}

const SELLERS = ["Sunrise Electronics", "TechHub Retail", "Metro Mobiles", "City Gadgets"];
const PLATFORMS = ["Amazon", "Flipkart", "Meesho"];

/** Deterministic pseudo-random numbers, so every seed produces the same data. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function assertLocalDevDatabase(url: string | undefined): void {
  if (!url) throw new Error("DATABASE_URL is not set.");
  const u = new URL(url);
  const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(u.hostname);
  const name = u.pathname.replace(/^\//, "");
  if (!local || !name.endsWith("_dev")) {
    // Print only the parts that explain the refusal, never the whole URL.
    throw new Error(`Refusing to seed: needs a localhost database whose name ends in _dev (got host "${u.hostname}", database "${name}").`);
  }
}

export async function seedDev(): Promise<void> {
  assertLocalDevDatabase(process.env.DATABASE_URL);
  const { prisma } = await import("../src/db.js");
  const rand = rng(42);
  const today = new Date();
  const minuteMs = 60_000;
  const dayMs = 86_400_000;
  // Whole minutes, like the imported live data.
  const at = (daysAgo: number, minute: number) =>
    new Date(Math.floor((today.getTime() - daysAgo * dayMs) / minuteMs) * minuteMs - minute * minuteMs);

  try {
    await prisma.$executeRawUnsafe(
      "TRUNCATE price_history, product_listings, search_history, products, users RESTART IDENTITY CASCADE",
    );

    await prisma.user.createMany({
      data: [
        { id: DEV_ADMIN_ID, full_name: "Store Admin", email: "admin@pricepulse.test", password_hash: await hashPassword("demo-admin-pass") },
        { id: DEV_SHOPPER_ID, full_name: "Aarav Mehta", email: "shopper@pricepulse.test", password_hash: await hashPassword("demo-shopper-pass") },
      ],
    });

    // 50 products x 3 stores = 148 listings (one product has a single store),
    // more than one 100-row page of GET /listings.
    for (const [i, { title, brand, category, base, description }] of CATALOGUE.entries()) {
      const product = await prisma.product.create({
        data: {
          title,
          brand,
          category,
          description: description ?? null,
          image_url: null, // no images: the UI must cope without one
          // DATE column. Listed first = added most recently, so phones lead "Newest first".
          created_at: new Date(Date.UTC(2026, 0, 1 + CATALOGUE.length - i)),
          slug: slugify(title),
        },
      });

      // Product 0 has a single platform; the rest have all three.
      const platforms = i === 0 ? PLATFORMS.slice(0, 1) : PLATFORMS;
      for (const platform of platforms) {
        const price = Math.round(base * (0.85 + rand() * 0.3));
        const listing = await prisma.productListing.create({
          data: {
            product_id: product.id,
            platform,
            price,
            rating: i % 4 === 0 ? null : Math.round((3.5 + rand() * 1.5) * 10) / 10,
            reviews_count: i % 4 === 0 ? null : Math.floor(rand() * 5000),
            stock_status: i % 7 === 0 ? "Out of Stock" : "In Stock",
            product_url: storeSearchUrl(platform, title),
            seller_name: i % 5 === 0 ? null : SELLERS[(i + platform.length) % SELLERS.length]!,
            recorded_at: at(0, i),
          },
        });
        // 6 weekly price points, oldest first, ending at the current price.
        await prisma.priceHistory.createMany({
          data: Array.from({ length: 6 }, (_, w) => ({
            product_listing_id: listing.id,
            price: w === 5 ? price : Math.round(price * (0.9 + rand() * 0.25)),
            recorded_at: at((5 - w) * 7, i),
          })),
        });
      }
    }

    await prisma.searchHistory.createMany({
      data: ["iphone 15", "earbuds", "laptop"].map((product_name, k) => ({
        product_name,
        user_id: DEV_SHOPPER_ID,
        searched_at: at(k + 1, 0),
      })),
    });

    const counts = {
      users: await prisma.user.count(),
      products: await prisma.product.count(),
      listings: await prisma.productListing.count(),
      price_history: await prisma.priceHistory.count(),
      search_history: await prisma.searchHistory.count(),
    };
    console.log("Seeded local sample data:", counts);
  } finally {
    await prisma.$disconnect();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  seedDev().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
