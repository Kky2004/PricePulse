import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { optionalUser } from "../middleware/auth.js";
import { parseOr422 } from "../middleware/validate.js";

export const dashboardRouter = Router();

/** A gap smaller than this between platforms isn't worth calling a deal. */
const MIN_SAVINGS_PERCENT_FOR_DEAL = 5;

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface Deal {
  product_id: number;
  title: string;
  slug: string | null;
  image_url: string | null;
  lowest_price: number;
  lowest_platform: string;
  highest_price: number;
  highest_platform: string;
  savings_amount: number;
  savings_percent: number;
}

/**
 * Products whose price differs across platforms by at least 5%, biggest gap
 * first. Each platform counts once, at its cheapest listing, so two listings
 * on the same platform can't make a "cross-platform" deal. Two queries.
 */
export async function computeDeals(): Promise<Deal[]> {
  const products = await prisma.product.findMany({
    where: { listings: { some: {} } },
    orderBy: { id: "asc" },
    include: { listings: { orderBy: [{ price: "asc" }, { id: "asc" }] } },
  });

  const deals: Deal[] = [];
  for (const p of products) {
    const cheapestPerPlatform = new Map<string, number>();
    for (const l of p.listings) {
      if (!cheapestPerPlatform.has(l.platform)) cheapestPerPlatform.set(l.platform, l.price);
    }
    if (cheapestPerPlatform.size < 2) continue;

    const offers = [...cheapestPerPlatform.entries()];
    const [lowPlatform, low] = offers.reduce((a, b) => (b[1] < a[1] ? b : a));
    const [highPlatform, high] = offers.reduce((a, b) => (b[1] > a[1] ? b : a));
    if (low <= 0) continue; // bad data guard

    const savings = high - low;
    const percent = (savings / high) * 100;
    if (percent < MIN_SAVINGS_PERCENT_FOR_DEAL) continue;

    deals.push({
      product_id: p.id,
      title: p.title,
      slug: p.slug,
      image_url: p.image_url,
      lowest_price: low,
      lowest_platform: lowPlatform,
      highest_price: high,
      highest_platform: highPlatform,
      savings_amount: round2(savings),
      savings_percent: round2(percent),
    });
  }
  // Stable sort: equal gaps keep product id order.
  return deals.sort((a, b) => b.savings_percent - a.savings_percent);
}

/** Search counts and recent searches are the caller's own: zero/empty when logged out. */
dashboardRouter.get("/stats", optionalUser, async (req, res) => {
  const userId = req.user?.id;
  const [deals, productsTracked, totalSearches, recent] = await Promise.all([
    computeDeals(),
    prisma.product.count(),
    userId ? prisma.searchHistory.count({ where: { user_id: userId } }) : Promise.resolve(0),
    userId
      ? prisma.searchHistory.findMany({
          where: { user_id: userId },
          orderBy: [{ searched_at: { sort: "desc", nulls: "last" } }, { id: "desc" }],
          take: 5,
          select: { product_name: true },
        })
      : Promise.resolve([]),
  ]);

  res.json({
    totalSearches,
    bestDealsCount: deals.length,
    avgSavingsPercent: deals.length ? round2(deals.reduce((s, d) => s + d.savings_percent, 0) / deals.length) : 0,
    productsTracked,
    topDeal: deals[0] ?? null,
    recentSearches: recent.map((r) => r.product_name),
  });
});

const DealsQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(10) });

dashboardRouter.get("/best-deals", async (req, res) => {
  const { limit } = parseOr422(DealsQuery, req.query);
  res.json((await computeDeals()).slice(0, limit));
});

/** Product count per category (including products with no category). */
dashboardRouter.get("/category-summary", async (_req, res) => {
  const rows = await prisma.product.groupBy({
    by: ["category"],
    _count: { _all: true },
    orderBy: { category: { sort: "asc", nulls: "last" } },
  });
  res.json(rows.map((r) => ({ category: r.category, product_count: r._count._all })));
});
