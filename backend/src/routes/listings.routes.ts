import { Router } from "express";
import { z } from "zod";
import {
  createListing,
  deleteListing,
  findListingById,
  type ListingFilters,
  listBidsForListing,
  listListings,
  placeBidTx,
  restockListing,
  toApiBid,
  toApiListing,
  updateListingTx,
} from "../db/listings";
import { createMessage, listMessagesForListing, toApiMessage } from "../db/messages";
import { createNotification } from "../db/notifications";
import { findStoreById } from "../db/stores";
import { findUserById } from "../db/users";
import { requireAdmin, requireAuth } from "../middleware/auth";
import { badRequest, forbidden, notFound, unauthorized } from "../lib/http-error";
import { findViewableListing } from "../lib/listing-access";
import { assertVerifiedResident } from "../lib/residency";

export const listingsRouter = Router();

const categoryEnum = z.enum(["furniture", "electronics", "appliances", "vehicles", "clothing", "books", "plants", "services", "real-estate", "other"]);
const conditionEnum = z.enum(["new", "used-excellent", "used-good"]);

listingsRouter.get("/", async (req, res, next) => {
  try {
    const { status, category, type, q, sellerId, storeId } = req.query;
    // Default to active-only for the general marketplace feed, but when
    // scoped to a specific seller (e.g. "My Listings"), show every status
    // unless the caller explicitly asks for one. "all" lifts the filter.
    const resolvedStatus =
      status === "all"
        ? undefined
        : typeof status === "string"
          ? status
          : typeof sellerId === "string"
            ? undefined
            : "active";

    // A store's products are public. Everything else is the viewer's
    // building community, so it needs a signed-in viewer.
    let scope: Pick<ListingFilters, "storeId" | "buildingName">;
    if (typeof storeId === "string") {
      const store = await findStoreById(storeId);
      if (!store) throw notFound("store_not_found");
      scope = { storeId: store.id };
    } else {
      if (!req.userId) throw unauthorized("sign_in_to_see_listings");
      const viewer = await findUserById(req.userId);
      if (!viewer) throw unauthorized();
      if (viewer.building_name === null) throw forbidden("tv_account_no_community");
      assertVerifiedResident(viewer);
      scope = { buildingName: viewer.building_name };
    }

    const rows = await listListings({
      ...scope,
      status: resolvedStatus,
      category: typeof category === "string" ? category : undefined,
      type: type === "direct" || type === "auction" ? type : undefined,
      q: typeof q === "string" ? q : undefined,
      sellerId: typeof sellerId === "string" ? sellerId : undefined,
    });
    res.json(rows.map(toApiListing));
  } catch (err) {
    next(err);
  }
});

const createListingSchema = z
  .object({
    title: z.string().trim().min(1),
    description: z.string().trim().min(1),
    category: categoryEnum,
    condition: conditionEnum,
    images: z.array(z.string()).max(5).default([]),
    type: z.enum(["direct", "auction"]),
    price: z.number().positive().optional(),
    startingPrice: z.number().positive().optional(),
    auctionDurationDays: z.union([z.literal(1), z.literal(3), z.literal(7)]).optional(),
    storeId: z.string().min(1).optional(),
    quantity: z.number().int().min(1).max(100000).optional(),
  })
  .refine((data) => data.type !== "direct" || data.price !== undefined, {
    message: "price is required for direct sale listings",
    path: ["price"],
  })
  .refine((data) => data.type !== "auction" || data.startingPrice !== undefined, {
    message: "startingPrice is required for auction listings",
    path: ["startingPrice"],
  })
  .refine((data) => data.storeId === undefined || data.type === "direct", {
    message: "store products must be direct sale listings",
    path: ["type"],
  })
  .refine((data) => data.storeId === undefined || data.condition === "new", {
    message: "store products must be new",
    path: ["condition"],
  })
  .refine((data) => data.storeId !== undefined || data.quantity === undefined || data.quantity === 1, {
    message: "only store products can have more than one unit",
    path: ["quantity"],
  });

listingsRouter.post("/", requireAuth, async (req, res, next) => {
  try {
    const input = createListingSchema.parse(req.body);
    const seller = await findUserById(req.userId!);
    if (!seller) throw unauthorized();
    if (input.storeId) {
      if (!seller.is_admin) throw forbidden("store_products_admin_only");
      if (!(await findStoreById(input.storeId))) throw notFound("store_not_found");
    } else if (seller.building_name === null) {
      throw forbidden("building_required_to_list");
    } else {
      assertVerifiedResident(seller);
    }
    const listing = await createListing({
      sellerId: req.userId!,
      storeId: input.storeId,
      title: input.title,
      description: input.description,
      category: input.category,
      condition: input.condition,
      images: input.images,
      type: input.type,
      quantity: input.quantity,
      price: input.price,
      startingPrice: input.startingPrice,
      auctionEndsAt:
        input.type === "auction"
          ? new Date(Date.now() + (input.auctionDurationDays ?? 3) * 24 * 60 * 60 * 1000)
          : undefined,
    });
    res.status(201).json(toApiListing(listing));
  } catch (err) {
    next(err);
  }
});

listingsRouter.get("/:id", async (req, res, next) => {
  try {
    const listing = await findViewableListing(req.params.id as string, req.userId);
    res.json(toApiListing(listing));
  } catch (err) {
    next(err);
  }
});

// Every field is optional: only the ones sent change. Type, auction duration
// and stock can't be edited (stock has its own restock endpoint).
const updateListingSchema = z
  .object({
    title: z.string().trim().min(1),
    description: z.string().trim().min(1),
    category: categoryEnum,
    condition: conditionEnum,
    images: z.array(z.string()).max(5),
    price: z.number().positive(),
    startingPrice: z.number().positive(),
  })
  .partial()
  .strict();

listingsRouter.patch("/:id", requireAuth, async (req, res, next) => {
  try {
    const listingId = req.params.id as string;
    const input = updateListingSchema.parse(req.body);
    const editor = await findUserById(req.userId!);
    if (!editor) throw unauthorized();
    const result = await updateListingTx(listingId, { id: editor.id, isAdmin: editor.is_admin }, input);
    if (!result.ok) throw result.status === 404 ? notFound(result.reason) : badRequest(result.reason);
    const listing = await findListingById(listingId);
    res.json(toApiListing(listing!));
  } catch (err) {
    next(err);
  }
});

listingsRouter.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const listingId = req.params.id as string;
    const deleted = await deleteListing(listingId, req.userId!);
    if (!deleted) throw notFound("listing_not_found_or_not_owner");
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

const restockSchema = z.object({ quantity: z.number().int().min(1).max(100000) });

// Admins add units to a store product, which also re-publishes it once sold out.
listingsRouter.post("/:id/restock", requireAdmin, async (req, res, next) => {
  try {
    const listingId = req.params.id as string;
    const { quantity } = restockSchema.parse(req.body);
    const restocked = await restockListing(listingId, quantity);
    if (!restocked) throw notFound("store_product_not_restockable");
    const listing = await findListingById(listingId);
    res.json(toApiListing(listing!));
  } catch (err) {
    next(err);
  }
});

listingsRouter.get("/:id/bids", async (req, res, next) => {
  try {
    const listing = await findViewableListing(req.params.id as string, req.userId);
    const rows = await listBidsForListing(listing.id);
    res.json(rows.map(toApiBid));
  } catch (err) {
    next(err);
  }
});

const placeBidSchema = z.object({ amount: z.number().positive() });

listingsRouter.post("/:id/bids", requireAuth, async (req, res, next) => {
  try {
    const listingId = req.params.id as string;
    const { amount } = placeBidSchema.parse(req.body);
    const listing = await findViewableListing(listingId, req.userId);
    if (listing.seller_id === req.userId) throw forbidden("cannot_bid_own_listing");

    const result = await placeBidTx(listingId, req.userId!, amount);
    if (!result.ok) throw badRequest(result.reason, result.params);

    await createNotification({
      userId: listing.seller_id,
      type: "new_bid",
      title: `New bid on ${listing.title}`,
      body: `Someone bid $${amount}.`,
      href: `/listing/${listing.id}`,
      params: { listingTitle: listing.title, amount },
    });

    const updated = await findListingById(listingId);
    res.status(201).json(toApiListing(updated!));
  } catch (err) {
    next(err);
  }
});

listingsRouter.get("/:id/messages", async (req, res, next) => {
  try {
    const listing = await findViewableListing(req.params.id as string, req.userId);
    // TV show store products have no seller Q&A.
    if (listing.store_id) {
      res.json([]);
      return;
    }
    const rows = await listMessagesForListing(listing.id);
    res.json(rows.map(toApiMessage));
  } catch (err) {
    next(err);
  }
});

const postMessageSchema = z.object({ body: z.string().trim().min(1) });

listingsRouter.post("/:id/messages", requireAuth, async (req, res, next) => {
  try {
    const listingId = req.params.id as string;
    const { body } = postMessageSchema.parse(req.body);
    const listing = await findViewableListing(listingId, req.userId);
    if (listing.store_id) throw badRequest("store_no_questions");

    const message = await createMessage(listingId, req.userId!, body);

    if (req.userId !== listing.seller_id) {
      await createNotification({
        userId: listing.seller_id,
        type: "message",
        title: `New message on ${listing.title}`,
        body,
        href: `/listing/${listing.id}`,
        params: { listingTitle: listing.title, variant: "listing" },
      });
    }

    res.status(201).json(toApiMessage(message));
  } catch (err) {
    next(err);
  }
});
