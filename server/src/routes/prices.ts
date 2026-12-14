// Price history: one row per recorded price for a listing. Powers the trend charts.
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { notFound } from "../lib/httpError.js";
import { requireId } from "../lib/params.js";
import { priceHistoryOut, pricePointOut } from "../lib/serialize.js";
import { requireAdmin } from "../middleware/auth.js";
import { parseOr422 } from "../middleware/validate.js";

export const pricesRouter = Router();

const PricePointBody = z.object({
  product_listing_id: z.number().int().positive().max(2_147_483_647),
  price: z.number().positive().max(1e9),
});

// Oldest first; a point without a date goes last.
const pointsOrder = [{ recorded_at: { sort: "asc" as const, nulls: "last" as const } }, { id: "asc" as const }];

/** Record a price for a listing and make it the listing's current price, in one transaction. */
pricesRouter.post("/price-history", requireAdmin, async (req, res) => {
  const body = parseOr422(PricePointBody, req.body);
  const point = await prisma.$transaction(async (tx) => {
    const listing = await tx.productListing.findUnique({ where: { id: body.product_listing_id }, select: { id: true } });
    if (!listing) throw notFound(`Listing ${body.product_listing_id} not found`);
    const created = await tx.priceHistory.create({ data: { product_listing_id: listing.id, price: body.price } });
    await tx.productListing.update({ where: { id: listing.id }, data: { price: body.price } });
    return created;
  });
  res.status(201).json(priceHistoryOut(point));
});

/**
 * One trend line per listing of a product, as in FastAPI (a product listed
 * twice on the same platform gets two lines).
 */
pricesRouter.get("/price-trend/:productId", async (req, res) => {
  const productId = requireId(req.params.productId, "product_id");
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: { listings: { orderBy: { id: "asc" }, include: { price_history: { orderBy: pointsOrder } } } },
  });
  if (!product) throw notFound("Product not found");
  if (product.listings.length === 0) throw notFound("No listings found for this product");
  res.json(
    product.listings.map((l) => ({
      product_id: product.id,
      title: product.title,
      platform: l.platform,
      points: l.price_history.map(pricePointOut),
    })),
  );
});

/** Every listing's trend line, in three queries (listings, their products, their points). */
pricesRouter.get("/price-trends", async (_req, res) => {
  const listings = await prisma.productListing.findMany({
    orderBy: { id: "asc" },
    include: {
      product: { select: { title: true } },
      price_history: { orderBy: pointsOrder },
    },
  });
  res.json(
    listings.map((l) => ({
      product_id: l.product_id,
      title: l.product.title,
      platform: l.platform,
      points: l.price_history.map(pricePointOut),
    })),
  );
});
