import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { isoDateTime } from "../lib/serialize.js";
import { optionalUser } from "../middleware/auth.js";
import { parseOr422 } from "../middleware/validate.js";

export const searchRouter = Router();

const queryParam = z.string().trim().min(1, "must not be empty").max(200);

const SearchQuery = z.object({
  query: queryParam,
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

const SuggestQuery = z.object({
  query: queryParam,
  limit: z.coerce.number().int().min(1).max(20).default(5),
});

/**
 * Every word must appear in the title, brand or slug (case-insensitive), so
 * "apple 15" finds "iPhone 15" by Apple. Words are sent as bound parameters
 * (no SQL injection), but Prisma's `contains` does NOT escape LIKE wildcards,
 * so we do: otherwise "%" would match every product. Postgres uses "\" as the
 * default LIKE escape character.
 */
const escapeLike = (word: string) => word.replace(/[\\%_]/g, (ch) => `\\${ch}`);

function matchWords(query: string): Prisma.ProductWhereInput {
  const words = query.split(/\s+/).filter(Boolean).slice(0, 8).map(escapeLike);
  return {
    AND: words.map((word) => ({
      OR: [
        { title: { contains: word, mode: "insensitive" as const } },
        { brand: { contains: word, mode: "insensitive" as const } },
        { slug: { contains: word, mode: "insensitive" as const } },
        // So a category tile ("Audio") or a search like "mobile" finds products.
        { category: { contains: word, mode: "insensitive" as const } },
      ],
    })),
  };
}

/** Matching products, each with its latest price per platform. */
searchRouter.get("/", optionalUser, async (req, res) => {
  const { query, limit } = parseOr422(SearchQuery, req.query);

  // History is private and per user: only logged-in searches are stored.
  // Logged even when nothing matches; that's still something they searched for.
  if (req.user) {
    await prisma.searchHistory.create({ data: { product_name: query, user_id: req.user.id } });
  }

  const products = await prisma.product.findMany({
    where: matchWords(query),
    orderBy: [{ title: "asc" }, { id: "asc" }],
    take: limit,
    include: {
      listings: { orderBy: [{ recorded_at: { sort: "desc", nulls: "last" } }, { id: "desc" }] },
    },
  });

  res.json(
    products.map((p) => {
      const latestByPlatform = new Map<string, (typeof p.listings)[number]>();
      for (const l of p.listings) {
        if (!latestByPlatform.has(l.platform)) latestByPlatform.set(l.platform, l);
      }
      return {
        product_id: p.id,
        title: p.title,
        category: p.category,
        slug: p.slug,
        image_url: p.image_url,
        brand: p.brand,
        prices: [...latestByPlatform.values()].map((l) => ({
          platform: l.platform,
          price: l.price,
          stock_status: l.stock_status,
          seller_name: l.seller_name,
          product_url: l.product_url,
          recorded_at: isoDateTime(l.recorded_at),
        })),
      };
    }),
  );
});

/** Autocomplete: titles only, no history, no prices. */
searchRouter.get("/suggestions", async (req, res) => {
  const { query, limit } = parseOr422(SuggestQuery, req.query);
  const products = await prisma.product.findMany({
    where: matchWords(query),
    orderBy: [{ title: "asc" }, { id: "asc" }],
    take: limit,
    select: { id: true, title: true, slug: true },
  });
  res.json(products);
});
