// Search history is private: every route needs a login and only ever touches
// the caller's own rows. The 53 old ownerless rows are never returned.
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { notFound } from "../lib/httpError.js";
import { requireId } from "../lib/params.js";
import { searchHistoryOut } from "../lib/serialize.js";
import { currentUser, requireUser } from "../middleware/auth.js";
import { parseOr422 } from "../middleware/validate.js";

export const historyRouter = Router();
historyRouter.use(requireUser);

const Term = z.string().trim().min(1, "must not be empty").max(200);
const ListQuery = z.object({ limit: z.coerce.number().int().min(1).max(500).default(100) });

historyRouter.post("/:productName", async (req, res) => {
  const productName = parseOr422(Term, req.params.productName);
  await prisma.searchHistory.create({ data: { product_name: productName, user_id: currentUser(req).id } });
  res.json({ message: "Search saved" });
});

/** The caller's searches, newest first (most recent 100 by default). */
historyRouter.get("/", async (req, res) => {
  const { limit } = parseOr422(ListQuery, req.query);
  const rows = await prisma.searchHistory.findMany({
    where: { user_id: currentUser(req).id },
    orderBy: [{ searched_at: { sort: "desc", nulls: "last" } }, { id: "desc" }],
    take: limit,
  });
  res.json(rows.map(searchHistoryOut));
});

historyRouter.delete("/:id", async (req, res) => {
  const id = requireId(req.params.id, "id");
  // Filtering by owner means someone else's id gives the same 404 as a
  // missing one, so ids can't be probed.
  const { count } = await prisma.searchHistory.deleteMany({ where: { id, user_id: currentUser(req).id } });
  if (count === 0) throw notFound("History item not found");
  res.json({ message: "History item deleted successfully" });
});
