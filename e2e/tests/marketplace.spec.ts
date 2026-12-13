import { expect, test } from "@playwright/test";
import {
  createListing,
  field,
  registerResident,
  signIn,
  tomorrowLocal,
  unique,
} from "./helpers";

test.describe("marketplace", () => {
  test("a seller lists an item and only their neighbors see it", async ({
    page,
    playwright,
  }) => {
    const sellerApi = await playwright.request.newContext();
    const seller = await registerResident(sellerApi);
    const neighbor = await registerResident(sellerApi, {
      buildingName: seller.buildingName,
    });
    const outsider = await registerResident(sellerApi);
    await sellerApi.dispose();
    const title = unique("Oak Desk");

    await signIn(page, seller);
    await page.goto("/sell/new");
    await field(page, "Item Name").fill(title);
    await field(page, "Description").fill("Solid oak, a few scratches.");
    await field(page, "Category").selectOption("furniture");
    await page.getByRole("button", { name: "Next" }).click();

    const publish = page.getByRole("button", { name: "Publish Listing" });
    await expect(publish).toBeDisabled();
    await page.getByPlaceholder("75").fill("120");
    await publish.click();

    await expect(page).toHaveURL(/\/listing\/[\w-]+$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByText("$120").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Buy Now" })).toHaveCount(0);

    // The seller edits it after publishing.
    const listingUrl = page.url();
    await page.getByRole("link", { name: "Edit Listing" }).click();
    await expect(page).toHaveURL(`${listingUrl}/edit`);
    const editedTitle = `${title} (walnut)`;
    await expect(field(page, "Item Name")).toHaveValue(title);
    await field(page, "Item Name").fill(editedTitle);
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByPlaceholder("75").fill("95");
    await page.getByRole("button", { name: "Save Changes" }).click();

    await expect(page).toHaveURL(listingUrl);
    await expect(page.getByRole("heading", { name: editedTitle })).toBeVisible();
    await expect(page.getByText("$95").first()).toBeVisible();

    // A neighbor finds it in their feed.
    await signIn(page, neighbor);
    await page.goto("/");
    await expect(page.getByText(editedTitle)).toBeVisible();

    // Someone from another condominium doesn't.
    await signIn(page, outsider);
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Marketplace Feed" }),
    ).toBeVisible();
    await expect(
      page.getByText("No listings match your filters"),
    ).toBeVisible();
    await expect(page.getByText(title)).toHaveCount(0);
  });

  test("a neighbor buys a listing and both sides see the order", async ({
    page,
    playwright,
  }) => {
    const sellerApi = await playwright.request.newContext();
    const seller = await registerResident(sellerApi);
    const listing = await createListing(sellerApi, {
      title: unique("Bookshelf"),
      price: 80,
    });
    const buyer = await registerResident(sellerApi, {
      buildingName: seller.buildingName,
    });
    await sellerApi.dispose();

    await signIn(page, buyer);
    await page.goto(`/listing/${listing.id}`);
    await page.getByRole("button", { name: "Buy Now" }).click();

    await expect(page).toHaveURL(`/checkout/${listing.id}`);
    await expect(
      page.getByRole("heading", { name: "Transaction & Checkout" }),
    ).toBeVisible();
    await field(page, "Pickup Location").selectOption("Front Desk");
    await page.locator("#meetup-at").fill(tomorrowLocal());
    await field(page, "Card Number").fill("4242 4242 4242 4242");
    await page.getByRole("button", { name: "Confirm & Pay $80" }).click();

    await expect(page).toHaveURL("/orders");
    await expect(page.getByText(listing.title, { exact: true })).toBeVisible();
    await expect(page.getByText("Payment held by MyVizo").first()).toBeVisible();

    // The listing is off the market.
    await page.goto(`/listing/${listing.id}`);
    await expect(page.getByRole("button", { name: "Sold" })).toBeDisabled();

    // The seller sees the sale.
    await signIn(page, seller);
    await page.goto("/orders");
    await expect(page.getByText(listing.title, { exact: true })).toBeVisible();
  });

  test("a neighbor bids on an auction", async ({ page, playwright }) => {
    const sellerApi = await playwright.request.newContext();
    const seller = await registerResident(sellerApi);
    const listing = await createListing(sellerApi, {
      title: unique("Vintage Lamp"),
      type: "auction",
      startingPrice: 50,
    });
    const bidder = await registerResident(sellerApi, {
      buildingName: seller.buildingName,
    });
    await sellerApi.dispose();

    await signIn(page, bidder);
    await page.goto(`/listing/${listing.id}`);
    await expect(page.getByText("You: Not bidding")).toBeVisible();
    await page.getByRole("button", { name: "Place Bid" }).click();

    await expect(
      page.getByRole("heading", { name: "Place a Bid" }),
    ).toBeVisible();
    const amount = page.getByRole("spinbutton");
    await expect(amount).toHaveValue("51"); // the minimum next bid
    await amount.fill("65");
    await page.getByRole("button", { name: "Confirm Bid" }).click();

    await expect(
      page.getByRole("heading", { name: "Place a Bid" }),
    ).toHaveCount(0);
    await expect(page.getByText("You: Highest bidder")).toBeVisible();
    await expect(
      page.getByText("1 bid", { exact: false }).first(),
    ).toBeVisible();
    await expect(page.getByText("$65").first()).toBeVisible();
  });

  test("a neighbor narrows the feed with a min and max price", async ({
    page,
    playwright,
  }) => {
    // A fresh building, so the feed holds only these listings.
    const sellerApi = await playwright.request.newContext();
    const seller = await registerResident(sellerApi);
    const [paperback, lamp, sofa, apartment] = await Promise.all([
      createListing(sellerApi, { title: unique("Paperback"), price: 8 }),
      createListing(sellerApi, {
        title: unique("Lamp"),
        type: "auction",
        startingPrice: 120,
      }),
      createListing(sellerApi, { title: unique("Sofa"), price: 900 }),
      createListing(sellerApi, { title: unique("Apartment"), price: 450000 }),
    ]);
    const neighbor = await registerResident(sellerApi, {
      buildingName: seller.buildingName,
    });
    await sellerApi.dispose();

    const all = [paperback, lamp, sofa, apartment];
    const expectShown = async (shown: typeof all) => {
      for (const l of all) {
        await expect(page.getByText(l.title, { exact: true })).toHaveCount(
          shown.includes(l) ? 1 : 0,
        );
      }
    };
    const min = page.getByRole("spinbutton", { name: "Minimum price" });
    const max = page.getByRole("spinbutton", { name: "Maximum price" });

    await signIn(page, neighbor);
    await page.goto("/");
    await expect(page.getByRole("slider")).toHaveCount(0);
    await expectShown(all);

    // Minimum only: no upper bound.
    await min.fill("120");
    await expectShown([lamp, sofa, apartment]);

    // Both, inclusive at the edges.
    await max.fill("900");
    await expectShown([lamp, sofa]);

    // Maximum only.
    await min.clear();
    await max.fill("100");
    await expectShown([paperback]);

    // Nothing in range.
    await min.fill("1000");
    await max.fill("2000");
    await expect(page.getByText("No listings match your filters")).toBeVisible();
    await expectShown([]);

    // Clearing both brings everything back.
    await min.clear();
    await max.clear();
    await expectShown(all);
  });
});

test.describe("mobile header search", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("collapses to an icon and expands to the full header width", async ({
    page,
    request,
  }) => {
    const user = await registerResident(request);
    const desk = await createListing(request, { title: unique("Oak Desk") });
    await signIn(page, user);
    await page.goto("/");

    const header = page.locator("header");
    const input = header.getByPlaceholder("Search listings...");
    const openButton = header.getByRole("button", { name: "Search", exact: true });
    const menuButton = header.getByRole("button", { name: "Toggle menu" });
    const orders = header.getByRole("link", { name: "Orders" });

    // Collapsed: only the icon shows, next to the other header controls.
    await expect(input).toBeHidden();
    await expect(openButton).toBeVisible();
    await expect(menuButton).toBeVisible();

    // Expanded: the field takes over the header row and is focused.
    await openButton.click();
    await expect(input).toBeVisible();
    await expect(input).toBeFocused();
    await expect(menuButton).toBeHidden();
    await expect(orders).toBeHidden();
    const headerBox = (await header.boundingBox())!;
    const inputBox = (await input.boundingBox())!;
    expect(inputBox.width).toBeGreaterThan(headerBox.width * 0.7);

    // Closing with the back button restores the header.
    await header.getByRole("button", { name: "Close search" }).click();
    await expect(input).toBeHidden();
    await expect(menuButton).toBeVisible();
    await expect(orders).toBeVisible();

    // Losing focus closes it too.
    await openButton.click();
    await expect(input).toBeFocused();
    await page.locator("main").click({ position: { x: 5, y: 5 } });
    await expect(input).toBeHidden();
    await expect(menuButton).toBeVisible();

    // Searching runs the query and collapses the field again.
    await openButton.click();
    await input.fill("oak");
    await input.press("Enter");
    await expect(page).toHaveURL("/?q=oak");
    await expect(page.getByText(desk.title)).toBeVisible();
    await expect(input).toBeHidden();
    await expect(openButton).toBeVisible();
  });
});
