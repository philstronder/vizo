"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/lib/auth-context";
import { fetchListing } from "@/lib/api";
import type { Listing } from "@/types";
import { useI18n } from "@/i18n/I18nProvider";
import { storeHref } from "@/lib/store-mode";
import { CreateListingFlow } from "./CreateListingFlow";

// Whether `user` may edit `listing`, matching the API: sellers edit their own
// community listings while they're on sale; admins edit store products, which
// stay editable while sold out.
function canEditListing(listing: Listing, user: { id: string; isAdmin?: boolean } | null | undefined) {
  if (!user) return false;
  if (listing.storeId) return !!user.isAdmin && listing.status !== "ended";
  return listing.sellerId === user.id && listing.status === "active";
}

export function EditListingView({ listingId }: { listingId: string }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [listing, setListing] = useState<Listing | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetchListing(listingId)
      .then(setListing)
      .catch(() => setFailed(true));
  }, [listingId]);

  if (!failed && !listing) return null;

  const owns = !!listing && (listing.storeId ? !!user?.isAdmin : listing.sellerId === user?.id);
  if (failed || !listing || !owns) {
    return (
      <Message title={t.detail.notFoundTitle} hint={t.detail.notFoundHint} href="/profile" label={t.common.back} />
    );
  }
  if (!canEditListing(listing, user)) {
    return (
      <Message
        title={t.sell.notEditableTitle}
        hint={t.sell.notEditableHint}
        href={listing.storeId ? storeHref(listing.storeId) : `/listing/${listing.id}`}
        label={t.common.back}
      />
    );
  }
  return <CreateListingFlow listing={listing} />;
}

function Message({ title, hint, href, label }: { title: string; hint: string; href: string; label: string }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center">
      <h1 className="mb-2 text-xl font-bold text-ink">{title}</h1>
      <p className="mb-6 text-sm text-ink-400">{hint}</p>
      <Button href={href}>{label}</Button>
    </div>
  );
}
