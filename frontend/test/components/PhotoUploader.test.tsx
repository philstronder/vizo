import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoUploader } from "@/components/sell/PhotoUploader";
import { fileToCompressedDataUrl } from "@/lib/image";
import { renderWithProviders } from "../render";

vi.mock("@/lib/image", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/image")>()),
  fileToCompressedDataUrl: vi.fn(),
}));

const photo = (name: string) => `data:image/jpeg;base64,${name}`;
const image = (name: string) => new File(["x"], name, { type: "image/jpeg" });

// PhotoUploader is controlled; this keeps its state like CreateListingFlow does
// and exposes every change for assertions.
function Harness({ initial, max, onChange }: { initial: string[]; max?: number; onChange?: (p: string[]) => void }) {
  const [photos, setPhotos] = useState(initial);
  return (
    <PhotoUploader
      photos={photos}
      max={max}
      onChange={(next) => {
        onChange?.(next);
        setPhotos(next);
      }}
    />
  );
}

const shownOrder = () => screen.getAllByRole("img").map((img) => img.getAttribute("src"));
const tile = (n: number) => screen.getByAltText(`Photo ${n}`).parentElement as HTMLElement;

beforeEach(() => {
  vi.mocked(fileToCompressedDataUrl).mockImplementation(async (f: File) => photo(f.name));
});

describe("PhotoUploader", () => {
  it("adds picked files after the existing photos", async () => {
    const { container } = renderWithProviders(<Harness initial={[photo("a")]} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    await userEvent.upload(input, [image("b"), image("c")]);

    expect(await screen.findByText(/3\/5 photos added/)).toBeInTheDocument();
    expect(shownOrder()).toEqual([photo("a"), photo("b"), photo("c")]);
  });

  it("stops accepting photos at the limit and hides the add button", async () => {
    const { container } = renderWithProviders(<Harness initial={[photo("a")]} max={2} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    await userEvent.upload(input, [image("b"), image("c")]);

    expect(await screen.findByText(/2\/2 photos added/)).toBeInTheDocument();
    expect(shownOrder()).toEqual([photo("a"), photo("b")]);
    expect(screen.queryByRole("button", { name: "Add photo" })).not.toBeInTheDocument();
  });

  it("removes a single photo", async () => {
    renderWithProviders(<Harness initial={[photo("a"), photo("b"), photo("c")]} />);

    await userEvent.click(within(tile(2)).getByRole("button", { name: "Remove photo" }));

    expect(shownOrder()).toEqual([photo("a"), photo("c")]);
  });

  it("removes several photos one after another, down to none", async () => {
    renderWithProviders(<Harness initial={[photo("a"), photo("b")]} />);

    await userEvent.click(screen.getAllByRole("button", { name: "Remove photo" })[0]);
    await userEvent.click(screen.getByRole("button", { name: "Remove photo" }));

    expect(screen.queryAllByRole("img")).toHaveLength(0);
    expect(screen.getByText("0/5 photos added")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add photo" })).toBeInTheDocument();
  });

  it("moves photos left and right with the arrow buttons", async () => {
    renderWithProviders(<Harness initial={[photo("a"), photo("b"), photo("c")]} />);

    await userEvent.click(within(tile(1)).getByRole("button", { name: "Move photo right" }));
    expect(shownOrder()).toEqual([photo("b"), photo("a"), photo("c")]);

    await userEvent.click(within(tile(3)).getByRole("button", { name: "Move photo left" }));
    expect(shownOrder()).toEqual([photo("b"), photo("c"), photo("a")]);
  });

  it("offers no arrow past either end", () => {
    renderWithProviders(<Harness initial={[photo("a"), photo("b"), photo("c")]} />);

    expect(within(tile(1)).queryByRole("button", { name: "Move photo left" })).not.toBeInTheDocument();
    expect(within(tile(1)).getByRole("button", { name: "Move photo right" })).toBeInTheDocument();
    expect(within(tile(3)).getByRole("button", { name: "Move photo left" })).toBeInTheDocument();
    expect(within(tile(3)).queryByRole("button", { name: "Move photo right" })).not.toBeInTheDocument();
  });

  it("reorders by dragging one photo onto another", () => {
    const onChange = vi.fn();
    renderWithProviders(<Harness initial={[photo("a"), photo("b"), photo("c")]} onChange={onChange} />);
    const dataTransfer = { effectAllowed: "" };

    fireEvent.dragStart(tile(3), { dataTransfer });
    fireEvent.dragOver(tile(1), { dataTransfer });
    fireEvent.drop(tile(1), { dataTransfer });

    expect(onChange).toHaveBeenCalledWith([photo("c"), photo("a"), photo("b")]);
    expect(shownOrder()).toEqual([photo("c"), photo("a"), photo("b")]);
  });

  it("leaves the order alone when a photo is dropped on itself", () => {
    const onChange = vi.fn();
    renderWithProviders(<Harness initial={[photo("a"), photo("b")]} onChange={onChange} />);
    const dataTransfer = { effectAllowed: "" };

    fireEvent.dragStart(tile(1), { dataTransfer });
    fireEvent.drop(tile(1), { dataTransfer });

    expect(onChange).not.toHaveBeenCalled();
  });

  it("marks the first photo as the cover only when there is a choice", async () => {
    renderWithProviders(<Harness initial={[photo("a"), photo("b")]} />);

    expect(within(tile(1)).getByText("Cover")).toBeInTheDocument();
    expect(within(tile(2)).queryByText("Cover")).not.toBeInTheDocument();
    expect(screen.getByText(/Use the arrows or drag to reorder/)).toBeInTheDocument();

    // The cover follows whichever photo is moved to the front.
    await userEvent.click(within(tile(2)).getByRole("button", { name: "Move photo left" }));
    expect(within(tile(1)).getByText("Cover")).toBeInTheDocument();
    expect(screen.getByAltText("Photo 1")).toHaveAttribute("src", photo("b"));

    await userEvent.click(within(tile(2)).getByRole("button", { name: "Remove photo" }));
    expect(screen.queryByText("Cover")).not.toBeInTheDocument();
    expect(screen.queryByText(/Use the arrows or drag to reorder/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Move photo/ })).not.toBeInTheDocument();
  });

  it("speaks Portuguese", () => {
    renderWithProviders(<Harness initial={[photo("a"), photo("b")]} />, { locale: "pt-BR" });

    expect(screen.getByText("Capa")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mover foto para a direita" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mover foto para a esquerda" })).toBeInTheDocument();
  });
});
