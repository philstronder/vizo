import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ListingGallery } from "@/components/listings/ListingGallery";
import { renderWithProviders } from "../render";

const photo = (name: string) => `data:image/jpeg;base64,${name}`;
const photos = [photo("a"), photo("b"), photo("c")];

const mainPhoto = () => screen.getByRole("img", { name: /^Photo \d$/ });
const thumb = (n: number) => screen.getByRole("button", { name: `Photo ${n}` });

function swipe(dx: number) {
  const area = mainPhoto().parentElement as HTMLElement;
  fireEvent.touchStart(area, { touches: [{ clientX: 200 }] });
  fireEvent.touchEnd(area, { changedTouches: [{ clientX: 200 + dx }] });
}

describe("ListingGallery", () => {
  it("shows every photo as a thumbnail, starting on the cover", () => {
    renderWithProviders(<ListingGallery images={photos} fallbackSeed="l1" category="furniture" />);

    expect(mainPhoto()).toHaveAttribute("src", photo("a"));
    expect(screen.getByText("1/3")).toBeInTheDocument();
    expect(thumb(1)).toHaveAttribute("aria-current", "true");
    expect(thumb(2)).toHaveAttribute("aria-current", "false");
    expect(thumb(3)).toBeInTheDocument();
  });

  it("steps through photos with the arrows, wrapping at both ends", async () => {
    renderWithProviders(<ListingGallery images={photos} fallbackSeed="l1" category="furniture" />);

    await userEvent.click(screen.getByRole("button", { name: "Next photo" }));
    expect(mainPhoto()).toHaveAttribute("src", photo("b"));
    expect(screen.getByText("2/3")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Next photo" }));
    await userEvent.click(screen.getByRole("button", { name: "Next photo" }));
    expect(mainPhoto()).toHaveAttribute("src", photo("a"));

    await userEvent.click(screen.getByRole("button", { name: "Previous photo" }));
    expect(mainPhoto()).toHaveAttribute("src", photo("c"));
    expect(screen.getByText("3/3")).toBeInTheDocument();
  });

  it("jumps to a photo when its thumbnail is chosen", async () => {
    renderWithProviders(<ListingGallery images={photos} fallbackSeed="l1" category="furniture" />);

    await userEvent.click(thumb(3));

    expect(mainPhoto()).toHaveAttribute("src", photo("c"));
    expect(thumb(3)).toHaveAttribute("aria-current", "true");
    expect(thumb(1)).toHaveAttribute("aria-current", "false");
  });

  it("follows swipes, ignoring small finger movements", () => {
    renderWithProviders(<ListingGallery images={photos} fallbackSeed="l1" category="furniture" />);

    swipe(-100);
    expect(mainPhoto()).toHaveAttribute("src", photo("b"));

    swipe(10);
    expect(mainPhoto()).toHaveAttribute("src", photo("b"));

    swipe(100);
    swipe(100);
    expect(mainPhoto()).toHaveAttribute("src", photo("c"));
  });

  it("skips images that aren't real photos", () => {
    renderWithProviders(
      <ListingGallery images={[photo("a"), "seed-file.jpg", photo("b")]} fallbackSeed="l1" category="furniture" />,
    );

    expect(screen.getByText("1/2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Photo 3" })).not.toBeInTheDocument();
  });

  it("shows a single photo without gallery controls", () => {
    const { container } = renderWithProviders(
      <ListingGallery images={[photo("a")]} fallbackSeed="l1" category="furniture" />,
    );

    expect(container.querySelectorAll("img")).toHaveLength(1);
    expect(container.querySelector("img")).toHaveAttribute("src", photo("a"));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText("1/1")).not.toBeInTheDocument();
  });

  it("falls back to the category placeholder when there are no photos", () => {
    const { container } = renderWithProviders(<ListingGallery images={[]} fallbackSeed="l1" category="furniture" />);

    expect(container.querySelector("img")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("labels its controls in Portuguese", () => {
    renderWithProviders(<ListingGallery images={photos} fallbackSeed="l1" category="furniture" />, { locale: "pt-BR" });

    expect(screen.getByRole("button", { name: "Foto anterior" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Próxima foto" })).toBeInTheDocument();
  });
});
