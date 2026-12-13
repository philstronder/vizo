import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CreateListingFlow } from "@/components/sell/CreateListingFlow";
import { ApiError, createListing, updateListing } from "@/lib/api";
import type { Listing } from "@/types";
import { renderWithProviders } from "../render";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/sell/new",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: { id: "u1", name: "Ana", buildingName: "Aurora" } }),
}));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  createListing: vi.fn(),
  updateListing: vi.fn(),
}));

const control = (label: string) =>
  screen.getByText(label, { selector: "label" }).nextElementSibling as HTMLInputElement;

async function fillDetails() {
  await userEvent.type(screen.getByPlaceholderText("e.g. Vintage Oak Desk"), "Oak desk");
  await userEvent.type(screen.getByPlaceholderText(/Describe the item/), "Solid oak");
}

beforeEach(() => {
  vi.mocked(createListing).mockResolvedValue({ id: "new-listing" } as Listing);
});

describe("CreateListingFlow", () => {
  it("needs a title and description before moving on", async () => {
    renderWithProviders(<CreateListingFlow />);
    expect(screen.getByText("Sell to your neighbors at Aurora. Choose a fixed price or start an auction.")).toBeInTheDocument();
    const next = screen.getByRole("button", { name: "Next" });
    expect(next).toBeDisabled();
    await userEvent.type(screen.getByPlaceholderText("e.g. Vintage Oak Desk"), "Oak desk");
    expect(next).toBeDisabled();
    await userEvent.type(screen.getByPlaceholderText(/Describe the item/), "   ");
    expect(next).toBeDisabled();
    await userEvent.type(screen.getByPlaceholderText(/Describe the item/), "Solid oak");
    expect(next).toBeEnabled();
  });

  it("publishes a direct sale and opens it", async () => {
    renderWithProviders(<CreateListingFlow />);
    await fillDetails();
    await userEvent.selectOptions(control("Category"), "electronics");
    await userEvent.selectOptions(control("Condition"), "used-excellent");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    const publish = screen.getByRole("button", { name: "Publish Listing" });
    expect(publish).toBeDisabled();
    await userEvent.type(screen.getByPlaceholderText("75"), "120");
    await userEvent.click(publish);

    expect(createListing).toHaveBeenCalledWith({
      title: "Oak desk",
      description: "Solid oak",
      category: "electronics",
      condition: "used-excellent",
      images: [],
      type: "direct",
      price: 120,
      startingPrice: undefined,
      auctionDurationDays: undefined,
      storeId: undefined,
      quantity: undefined,
    });
    expect(push).toHaveBeenCalledWith("/listing/new-listing");
  });

  it("publishes an auction with the chosen duration", async () => {
    renderWithProviders(<CreateListingFlow />);
    await fillDetails();
    await userEvent.click(screen.getAllByRole("radio")[1]);
    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByText("Auction Details")).toBeInTheDocument();
    await userEvent.type(screen.getByPlaceholderText("10"), "40");
    await userEvent.click(screen.getByRole("button", { name: "1 week" }));
    await userEvent.click(screen.getByRole("button", { name: "Publish Auction" }));

    expect(createListing).toHaveBeenCalledWith(
      expect.objectContaining({ type: "auction", startingPrice: 40, auctionDurationDays: 7, price: undefined })
    );
  });

  it("keeps the details when going back a step", async () => {
    renderWithProviders(<CreateListingFlow />);
    await fillDetails();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByPlaceholderText("e.g. Vintage Oak Desk")).toHaveValue("Oak desk");
  });

  it("adds a stocked, new product to a TV store and returns to the store", async () => {
    renderWithProviders(<CreateListingFlow storeId="store-1" />);
    expect(screen.getByRole("heading", { name: "Add a Store Product" })).toBeInTheDocument();
    // Store products are always new, direct sales.
    expect(screen.queryByText("Condition")).not.toBeInTheDocument();
    expect(screen.queryByText("Select Listing Type")).not.toBeInTheDocument();
    await fillDetails();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.queryByText("Contact Info")).not.toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText("75"), "199");
    const units = control("Units in stock");
    await userEvent.clear(units);
    const publish = screen.getByRole("button", { name: "Publish Listing" });
    expect(publish).toBeDisabled();
    await userEvent.type(units, "25");
    await userEvent.click(publish);

    expect(createListing).toHaveBeenCalledWith(
      expect.objectContaining({ condition: "new", type: "direct", price: 199, storeId: "store-1", quantity: 25 })
    );
    expect(push).toHaveBeenCalledWith("/stores/store-1");
  });

  it("shows the server's error and lets the seller try again", async () => {
    vi.mocked(createListing).mockRejectedValueOnce(new ApiError("Add a building to your profile", 403));
    renderWithProviders(<CreateListingFlow />);
    await fillDetails();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await userEvent.type(screen.getByPlaceholderText("75"), "120");
    await userEvent.click(screen.getByRole("button", { name: "Publish Listing" }));

    expect(await screen.findByText("Add a building to your profile")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Publish Listing" }));
    expect(push).toHaveBeenCalledWith("/listing/new-listing");
  });
});

describe("CreateListingFlow editing a published listing", () => {
  const published = {
    id: "l1",
    title: "Oak desk",
    description: "Solid oak",
    category: "furniture",
    condition: "used-good",
    type: "direct",
    status: "active",
    images: ["desk.jpg"],
    price: 120,
    sellerId: "u1",
  } as Listing;

  beforeEach(() => {
    vi.mocked(updateListing).mockResolvedValue(published);
  });

  it("starts from the listing, keeps its type and saves only editable fields", async () => {
    renderWithProviders(<CreateListingFlow listing={published} />);
    expect(screen.getByRole("heading", { name: "Edit Listing" })).toBeInTheDocument();
    expect(screen.queryByText("Select Listing Type")).not.toBeInTheDocument();
    const name = screen.getByPlaceholderText("e.g. Vintage Oak Desk");
    expect(name).toHaveValue("Oak desk");
    await userEvent.clear(name);
    await userEvent.type(name, "Walnut desk");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    const price = screen.getByPlaceholderText("75");
    expect(price).toHaveValue(120);
    await userEvent.clear(price);
    await userEvent.type(price, "95");
    expect(screen.queryByText("Contact Info")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(createListing).not.toHaveBeenCalled();
    expect(updateListing).toHaveBeenCalledWith("l1", {
      title: "Walnut desk",
      description: "Solid oak",
      category: "furniture",
      condition: "used-good",
      images: ["desk.jpg"],
      price: 95,
      startingPrice: undefined,
    });
    expect(push).toHaveBeenCalledWith("/listing/l1");
  });

  it("locks an auction's starting price once someone has bid, and hides its duration", async () => {
    const auction = { ...published, type: "auction", price: undefined, startingPrice: 40, bidCount: 2 } as Listing;
    renderWithProviders(<CreateListingFlow listing={auction} />);
    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByPlaceholderText("10")).toBeDisabled();
    expect(screen.getByText("Someone already bid, so the starting price can't change.")).toBeInTheDocument();
    expect(screen.queryByText("Auction Duration")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(updateListing).toHaveBeenCalledWith("l1", expect.objectContaining({ startingPrice: undefined, price: undefined }));
  });

  it("edits a store product without asking for stock and returns to the store", async () => {
    const product = { ...published, condition: "new", storeId: "store-1", quantity: 4 } as Listing;
    renderWithProviders(<CreateListingFlow listing={product} />);
    expect(screen.getByRole("heading", { name: "Edit Store Product" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.queryByText("Units in stock")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(updateListing).toHaveBeenCalledWith("l1", expect.objectContaining({ condition: "new" }));
    expect(push).toHaveBeenCalledWith("/stores/store-1");
  });

  it("shows why a save failed", async () => {
    vi.mocked(updateListing).mockRejectedValueOnce(new ApiError("x", 400, "listing_not_editable"));
    renderWithProviders(<CreateListingFlow listing={published} />);
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(await screen.findByText("Sold or ended listings can't be edited.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});
