import { EditListingView } from "@/components/sell/EditListingView";
import { RequireAuth } from "@/components/auth/RequireAuth";

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <RequireAuth>
      <EditListingView listingId={id} />
    </RequireAuth>
  );
}
