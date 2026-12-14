/**
 * Fills a LOCAL development database with clearly fake demo data.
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

const BRANDS = ["Acme", "Nimbus", "Orbitron", "Zephyr", "Kestrel", null]; // null: brand unknown
const KINDS: [string, string | null, number][] = [
  // [product kind, category (null = unknown), base price in rupees]
  ["Phone", "Phones", 18999],
  ["Earbuds", "Audio", 2499],
  ["Laptop", "Laptops", 54999],
  ["Smartwatch", "Wearables", 6999],
  ["Speaker", "Audio", 3499],
  ["Tablet", "Tablets", 21999],
  ["Power Bank", null, 1299],
  ["Monitor", "Displays", 11999],
  ["Keyboard", "Accessories", 1799],
  ["Router", null, 2999],
];
const PLATFORMS = ["Amazon", "Flipkart", "Meesho"];
const PRODUCT_COUNT = 50; // x3 platforms = 150 listings, more than one 100-row page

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
        { id: DEV_ADMIN_ID, full_name: "Demo Admin", email: "admin@pricepulse.test", password_hash: await hashPassword("demo-admin-pass") },
        { id: DEV_SHOPPER_ID, full_name: "Demo Shopper", email: "shopper@pricepulse.test", password_hash: await hashPassword("demo-shopper-pass") },
      ],
    });

    for (let i = 0; i < PRODUCT_COUNT; i++) {
      const [kind, category, base] = KINDS[i % KINDS.length]!;
      const brand = BRANDS[i % BRANDS.length] ?? null;
      const title = `${brand ?? "Generic"} ${kind} ${String.fromCharCode(65 + (i % 26))}${Math.floor(i / 10) + 1} (demo)`;
      const product = await prisma.product.create({
        data: {
          title,
          brand,
          category,
          description: i % 3 === 0 ? `Fake demo product for local testing. Not a real ${kind.toLowerCase()}.` : null,
          image_url: null, // no images: the UI must cope without one
          created_at: new Date(Date.UTC(2026, 0, 1 + i)), // DATE column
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
            product_url: `https://example.com/${platform.toLowerCase()}/${product.slug}`,
            seller_name: i % 5 === 0 ? null : `${platform} Demo Seller`,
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
      data: ["acme phone", "earbuds", "laptop"].map((product_name, k) => ({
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
    console.log("Seeded fake demo data:", counts);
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
