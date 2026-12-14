// A listing is one product on one platform (Amazon, Flipkart, ...) with that
// platform's price, stock, seller and rating.
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { notFound } from "../lib/httpError.js";
import { requireId } from "../lib/params.js";
import { bestPriceOut, listingOut, listingWithProductOut, priceHistoryOut } from "../lib/serialize.js";
import { requireAdmin } from "../middleware/auth.js";
import { parseOr422 } from "../middleware/validate.js";

export const listingsRouter = Router();

const optionalText = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(max).nullish());

/** Same fields as FastAPI's ProductListingCreate, with sane bounds. */
export const ListingBodySchema = z.object({
  product_id: z.number().int().positive().max(2_147_483_647),
  platform: z.string().trim().min(1).max(100),
  price: z.number().positive().max(1e9),
  rating: z.number().min(0).max(5).nullish(),
  reviews_count: z.number().int().min(0).max(2_147_483_647).nullish(),
  stock_status: optionalText(50),
  // Only http(s): this ends up in an <a href> on the product page.
  product_url: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.url({ protocol: /^https?$/, error: "must be an http(s) URL" }).max(2048).nullish(),
  ),
  seller_name: optionalText(200),
});
type ListingBody = z.infer<typeof ListingBodySchema>;

const toData = (b: ListingBody) => ({
  product_id: b.product_id,
  platform: b.platform,
  price: b.price,
  rating: b.rating ?? null,
  reviews_count: b.reviews_count ?? null,
  stock_status: b.stock_status ?? null,
  product_url: b.product_url ?? null,
  seller_name: b.seller_name ?? null,
});

async function assertProductExists(productId: number) {
  const exists = await prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
  if (!exists) throw notFound(`Product ${productId} not found`);
}

const ListQuery = z.object({
  platform: z.string().trim().min(1).optional(),
  stock_status: z.string().trim().min(1).optional(),
  skip: z.coerce.number().int().min(0).default(0),
  // Default 100 as in FastAPI; callers that need everything pass a higher limit.
  limit: z.coerce.number().int().min(1).max(1000).default(100),
});

/** All listings, optionally filtered, each with its product. */
listingsRouter.get("/", async (req, res) => {
  const q = parseOr422(ListQuery, req.query);
  const listings = await prisma.productListing.findMany({
    where: {
      ...(q.platform ? { platform: q.platform } : {}),
      ...(q.stock_status ? { stock_status: q.stock_status } : {}),
    },
    orderBy: { id: "asc" },
    skip: q.skip,
    take: q.limit,
    include: { product: true },
  });
  res.json(listings.map(listingWithProductOut));
});

// Legacy paths from the FastAPI backend, kept so nothing that still calls them
// breaks. Same behaviour as before: [] for an unknown product.
listingsRouter.get("/product/:productId", async (req, res) => {
  const productId = requireId(req.params.productId, "product_id");
  const listings = await prisma.productListing.findMany({
    where: { product_id: productId },
    orderBy: [{ price: "asc" }, { id: "asc" }],
  });
  res.json(listings.map(listingOut));
});

listingsRouter.get("/product/:productId/best-price", async (req, res) => {
  const productId = requireId(req.params.productId, "product_id");
  const cheapest = await prisma.productListing.findFirst({
    where: { product_id: productId },
    orderBy: [{ price: "asc" }, { id: "asc" }],
    include: { product: { select: { id: true, title: true } } },
  });
  if (!cheapest) throw notFound("No listings found");
  res.json(bestPriceOut(cheapest.product, cheapest));
});

listingsRouter.get("/:listingId", async (req, res) => {
  const id = requireId(req.params.listingId, "listing_id");
  const listing = await prisma.productListing.findUnique({ where: { id }, include: { product: true } });
  if (!listing) throw notFound("Listing not found");
  res.json(listingWithProductOut(listing));
});

const HistoryQuery = z.object({ limit: z.coerce.number().int().min(1).max(1000).default(100) });

/** Raw price history for one listing, oldest first. */
listingsRouter.get("/:listingId/price-history", async (req, res) => {
  const id = requireId(req.params.listingId, "listing_id");
  const { limit } = parseOr422(HistoryQuery, req.query);
  const listing = await prisma.productListing.findUnique({ where: { id }, select: { id: true } });
  if (!listing) throw notFound("Listing not found");
  const points = await prisma.priceHistory.findMany({
    where: { product_listing_id: id },
    orderBy: [{ recorded_at: { sort: "asc", nulls: "last" } }, { id: "asc" }],
    take: limit,
  });
  res.json(points.map(priceHistoryOut));
});

listingsRouter.post("/", requireAdmin, async (req, res) => {
  const body = parseOr422(ListingBodySchema, req.body);
  await assertProductExists(body.product_id);
  const listing = await prisma.productListing.create({ data: toData(body) });
  res.status(201).json(listingOut(listing));
});

/** Full replacement of a listing's fields, as in FastAPI. */
listingsRouter.put("/:listingId", requireAdmin, async (req, res) => {
  const id = requireId(req.params.listingId, "listing_id");
  const body = parseOr422(ListingBodySchema, req.body);
  const existing = await prisma.productListing.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw notFound("Listing not found");
  await assertProductExists(body.product_id);
  const listing = await prisma.productListing.update({ where: { id }, data: toData(body) });
  res.json(listingOut(listing));
});

listingsRouter.delete("/:listingId", requireAdmin, async (req, res) => {
  const id = requireId(req.params.listingId, "listing_id");
  const { count } = await prisma.productListing.deleteMany({ where: { id } });
  if (count === 0) throw notFound("Listing not found");
  res.status(204).end();
});

