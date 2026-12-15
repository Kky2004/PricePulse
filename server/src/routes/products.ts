import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { Prisma, type Product } from "../generated/prisma/client.js";
import { HttpError, notFound } from "../lib/httpError.js";
import { parseId } from "../lib/params.js";
import { bestPriceOut, isoDate, listingOut, productOut } from "../lib/serialize.js";
import { SLUG_PATTERN, firstFreeSlug, slugify } from "../lib/slug.js";
import { requireAdmin } from "../middleware/auth.js";
import { parseOr422 } from "../middleware/validate.js";

export const productsRouter = Router();

// Only http(s) links: a product link ends up in an <a href> or <img src>.
const httpUrl = z.url({ protocol: /^https?$/, error: "must be an http(s) URL" }).max(2048);
const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

const ProductCreateSchema = z.object({
  title: z.string().trim().min(1).max(255),
  brand: z.string().trim().min(1).max(255),
  category: z.string().trim().min(1).max(100),
  description: z.preprocess(emptyToUndefined, z.string().trim().max(5000).optional()),
  image_url: z.preprocess(emptyToUndefined, httpUrl.optional()),
  slug: z.preprocess(
    emptyToUndefined,
    z.string().max(80).regex(SLUG_PATTERN, "lowercase letters, digits and single hyphens only").optional(),
  ),
});

/** Products are addressed by numeric id or by slug. */
export async function findProduct(idOrSlug: string): Promise<Product | null> {
  if (/^\d+$/.test(idOrSlug)) {
    const id = parseId(idOrSlug);
    return id === null ? null : prisma.product.findUnique({ where: { id } });
  }
  return prisma.product.findUnique({ where: { slug: idOrSlug } });
}

async function findProductOr404(idOrSlug: string): Promise<Product> {
  const product = await findProduct(idOrSlug);
  if (!product) throw notFound("Product not found");
  return product;
}

productsRouter.get("/", async (_req, res) => {
  const products = await prisma.product.findMany({ orderBy: { id: "asc" } });
  res.json(products.map(productOut));
});

// Products that have at least one listing, each with its cheapest one.
// Products without listings are left out rather than shown with a made-up
// price of 0. One query for products + one for their cheapest listings.
productsRouter.get("/with-best-prices", async (_req, res) => {
  const products = await prisma.product.findMany({
    where: { listings: { some: {} } },
    orderBy: { id: "asc" },
    include: { listings: { orderBy: [{ price: "asc" }, { id: "asc" }], take: 1 } },
  });
  res.json(
    products.flatMap((p) => {
      const cheapest = p.listings[0];
      if (!cheapest) return [];
      return [
        {
          id: p.id,
          title: p.title,
          brand: p.brand,
          category: p.category,
          image_url: p.image_url,
          slug: p.slug, // the frontend finds a product's photo by slug
          created_at: isoDate(p.created_at), // for "Recently added" on the home page
          bestPrice: {
            price: cheapest.price,
            platform: cheapest.platform,
            seller_name: cheapest.seller_name,
            product_url: cheapest.product_url,
          },
        },
      ];
    }),
  );
});

productsRouter.post("/", requireAdmin, async (req, res) => {
  const body = parseOr422(ProductCreateSchema, req.body);
  const base = body.slug ?? slugify(body.title);

  // Pick a free slug, then insert. If another request takes the same slug in
  // between, the unique index rejects ours and we pick again.
  for (let attempt = 0; attempt < 3; attempt++) {
    const taken = await prisma.product.findMany({
      where: { slug: { startsWith: base } },
      select: { slug: true },
    });
    const slug = firstFreeSlug(base, new Set(taken.map((t) => t.slug).filter((s): s is string => !!s)));
    try {
      const product = await prisma.product.create({
        data: {
          title: body.title,
          brand: body.brand,
          category: body.category,
          description: body.description ?? null,
          image_url: body.image_url ?? null,
          slug,
          // DATE column with no database default: set today's date (UTC).
          created_at: new Date(new Date().toISOString().slice(0, 10)),
        },
      });
      res.json(productOut(product));
      return;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") continue;
      throw err;
    }
  }
  throw new HttpError(409, "Could not create a unique slug, please retry");
});

productsRouter.get("/:idOrSlug", async (req, res) => {
  res.json(productOut(await findProductOr404(req.params.idOrSlug)));
});

/** All platform listings for one product, cheapest first. */
productsRouter.get("/:idOrSlug/listings", async (req, res) => {
  const product = await findProductOr404(req.params.idOrSlug);
  const listings = await prisma.productListing.findMany({
    where: { product_id: product.id },
    orderBy: [{ price: "asc" }, { id: "asc" }],
  });
  res.json(listings.map(listingOut));
});

/** The cheapest listing for one product. */
productsRouter.get("/:idOrSlug/best-price", async (req, res) => {
  const product = await findProductOr404(req.params.idOrSlug);
  const cheapest = await prisma.productListing.findFirst({
    where: { product_id: product.id },
    orderBy: [{ price: "asc" }, { id: "asc" }],
  });
  if (!cheapest) throw notFound("No listings found");
  res.json(bestPriceOut(product, cheapest));
});
