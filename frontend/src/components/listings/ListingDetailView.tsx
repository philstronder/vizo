"use client";

import { useCallback, useEffect, useState } from "react";
import type { Bid, Listing, Message } from "@/types";
import { ListingGallery } from "./ListingGallery";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { StarRating } from "@/components/ui/StarRating";
import { Countdown } from "./Countdown";
import { BidHistory } from "./BidHistory";
import { PlaceBidModal } from "./PlaceBidModal";
import { MessageThread } from "./MessageThread";
import { formatCurrency, formatDate } from "@/lib/format";
import { BadgeCheck, Gavel, MapPin, Pencil, Tag, Tv } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import {
  ApiError,
  fetchBids,
  fetchListing,
  fetchMessages,
  placeBid as apiPlaceBid,
  postMessage,
} from "@/lib/api";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useI18n } from "@/i18n/I18nProvider";
import { storeHref, useConfineToStore, useStoreMode } from "@/lib/store-mode";

export function ListingDetailView({ listingId }: { listingId: string }) {
  const { user } = useAuth();
  const { locale, t } = useI18n();
  const [listing, setListing] = useState<Listing | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFoundState, setNotFoundState] = useState(false);
  const [bidModalOpen, setBidModalOpen] = useState(false);
  const router = useRouter();
  const storeMode = useStoreMode();
  const loginHref = `/login?next=${encodeURIComponent(`/listing/${listingId}`)}`;

  const load = useCallback(() => {
    return fetchListing(listingId)
      .then((listingData) => {
        setListing(listingData);
        // Store products have no Q&A with the seller.
        return Promise.all([
          listingData.storeId ? null : fetchMessages(listingId).then(setMessages),
          listingData.type === "auction" ? fetchBids(listingId).then(setBids) : null,
        ]);
      })
      .catch((err) => {
        // Community listings need a signed-in neighbor; send them to sign in.
        if (err instanceof ApiError && err.status === 401) router.replace(loginHref);
        else setNotFoundState(true);
      })
      .finally(() => setLoading(false));
  }, [listingId, loginHref, router]);

  useEffect(() => {
    load();
  }, [load]);

  // A signed-out visitor on a store product came from that store's QR code or
  // link. Signed-in residents also reach past store purchases from Orders,
  // and shouldn't be locked in for that.
  useConfineToStore(user ? undefined : listing?.storeId);

  // Store-mode viewers can't open listings from outside their store.
  const outsideStore = !!storeMode && !!listing && listing.storeId !== storeMode;
  useEffect(() => {
    if (outsideStore) router.replace(storeHref(storeMode!));
  }, [outsideStore, storeMode, router]);

  if (loading || outsideStore) return null;

  if (notFoundState || !listing) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="mb-2 text-xl font-bold text-ink">{t.detail.notFoundTitle}</h1>
        <p className="mb-6 text-sm text-ink-400">{t.detail.notFoundHint}</p>
        <Button href={storeMode ? storeHref(storeMode) : "/"}>
          {storeMode ? t.common.back : t.common.backToMarketplace}
        </Button>
      </div>
    );
  }

  const isAuction = listing.type === "auction";
  const isOwner = user?.id === listing.sellerId;
  const ended = listing.status !== "active";
  const isStoreProduct = !!listing.storeId;

  async function handleBid(amount: number) {
    await apiPlaceBid(listingId, amount);
    await load();
  }

  async function handleSendMessage(body: string) {
    await postMessage(listingId, body);
    setMessages(await fetchMessages(listingId));
  }

  function handleBuyOrBid() {
    if (!user) {
      router.push(loginHref);
      return;
    }
    if (isAuction) {
      setBidModalOpen(true);
    } else {
      router.push(`/checkout/${listing!.id}`);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <ListingGallery images={listing.images} fallbackSeed={listing.id} category={listing.category} />
          <div className="mt-6">
            <h2 className="mb-2 font-bold text-ink">{t.detail.itemDetails}</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-600">{listing.description}</p>
          </div>

          {!isStoreProduct && (
            <div className="mt-6">
              <MessageThread messages={messages} onSend={handleSendMessage} />
            </div>
          )}
        </div>

        <div>
          {/* TV show store products are always new, direct-sale items, so only their sold/ended state is shown. */}
          {(!isStoreProduct || ended) && (
            <div className="mb-2 flex items-center gap-2">
              {!isStoreProduct &&
                (isAuction ? (
                  <Badge tone="brand">
                    <Gavel size={12} /> {t.listing.auction}
                  </Badge>
                ) : (
                  <Badge tone="info">
                    <Tag size={12} /> {t.listing.directSale}
                  </Badge>
                ))}
              {!isStoreProduct && <Badge tone="neutral">{t.listing.condition[listing.condition]}</Badge>}
              {ended && (
                <Badge tone="danger">
                  {listing.status === "sold"
                    ? isStoreProduct
                      ? t.store.soldOut
                      : t.listing.status.sold
                    : t.listing.status.ended}
                </Badge>
              )}
            </div>
          )}

          <h1 className="mb-1 text-2xl font-black text-ink">{listing.title}</h1>
          <p className="mb-5 flex items-center gap-1 text-sm text-ink-400">
            {isStoreProduct ? (
              <Link href={storeHref(listing.storeId!)} className="flex items-center gap-1 hover:text-ink">
                <Tv size={14} /> {t.store.officialProduct}
              </Link>
            ) : (
              <>
                <MapPin size={14} /> {listing.sellerBuildingName ?? t.common.community}
              </>
            )}
          </p>

          <Card>
            <CardBody>
              {isAuction ? (
                <>
                  <div className="mb-4 flex items-end justify-between">
                    <div>
                      <p className="text-xs text-ink-400">
                        {t.listing.currentBid} &middot; {t.listing.bidCount(listing.bidCount ?? 0)}
                      </p>
                      <p className="text-3xl font-black text-ink">
                        {formatCurrency(listing.currentBid ?? listing.startingPrice ?? 0, locale)}
                      </p>
                    </div>
                    {listing.auctionEndsAt && (
                      <div className="text-right">
                        <p className="text-xs text-ink-400">{t.detail.timeLeft}</p>
                        <Countdown endsAt={listing.auctionEndsAt} className="font-semibold" />
                      </div>
                    )}
                  </div>

                  {ended ? (
                    <Button fullWidth disabled>
                      {t.detail.auctionEnded}
                    </Button>
                  ) : isOwner ? (
                    <Button fullWidth variant="secondary" href={`/listing/${listing.id}/edit`}>
                      <Pencil size={14} /> {t.detail.editListing}
                    </Button>
                  ) : (
                    <Button fullWidth onClick={handleBuyOrBid}>
                      {t.detail.placeBid}
                    </Button>
                  )}
                  <p className="mt-2 text-center text-xs text-ink-400">
                    {t.detail.youStatus(user && listing.maxBidderId === user.id ? t.detail.highestBidder : t.detail.notBidding)}
                  </p>

                  <div className="mt-5 border-t border-line pt-4">
                    <h3 className="mb-3 font-bold text-ink text-sm">{t.detail.bidHistory}</h3>
                    <BidHistory bids={bids} />
                  </div>
                </>
              ) : (
                <>
                  {!isStoreProduct && <p className="text-xs text-ink-400">{t.listing.fixedPrice}</p>}
                  <p className="mb-4 text-3xl font-black text-ink">{formatCurrency(listing.price ?? 0, locale)}</p>
                  {ended ? (
                    <Button fullWidth disabled>
                      {listing.status === "sold" ? t.listing.status.sold : t.detail.noLongerAvailable}
                    </Button>
                  ) : isOwner ? (
                    <Button fullWidth variant="secondary" href={`/listing/${listing.id}/edit`}>
                      <Pencil size={14} /> {t.detail.editListing}
                    </Button>
                  ) : (
                    <Button fullWidth onClick={handleBuyOrBid}>
                      {t.detail.buyNow}
                    </Button>
                  )}
                </>
              )}
            </CardBody>
          </Card>

          {!isStoreProduct && (
            <Link href={isOwner ? "/profile" : "#"}>
              <Card className="mt-4">
                <CardBody className="flex items-center gap-3">
                  <Avatar name={listing.sellerName} size={44} />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 font-semibold text-ink">
                      {listing.sellerName}
                      {listing.sellerVerified && <BadgeCheck size={15} className="text-info" />}
                    </p>
                    <p className="text-xs text-ink-400">
                      {listing.sellerUnitNumber && <>{t.common.unit(listing.sellerUnitNumber)} &middot; </>}
                      {listing.sellerMemberSince && <>{t.common.memberSince(formatDate(listing.sellerMemberSince, locale))}</>}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-400">
                      <StarRating value={listing.sellerRating ?? 0} />
                      {listing.sellerReviewCount ? (
                        <>
                          <span className="font-semibold text-ink">{listing.sellerRating!.toFixed(1)}</span>
                          <span>{t.detail.ratingCount(listing.sellerReviewCount)}</span>
                        </>
                      ) : (
                        <span>{t.detail.noRatings}</span>
                    )}
                  </p>
                </div>
              </CardBody>
            </Card>
          </Link>
          )}
        </div>
      </div>

      {isAuction && (
        <PlaceBidModal
          listing={listing}
          open={bidModalOpen}
          onClose={() => setBidModalOpen(false)}
          onSubmit={handleBid}
        />
      )}
    </div>
  );
}
