import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { lazyView } from "../lazyView";

function Placeholder({ name }: { name: string }) {
  return <p>loading {name}</p>;
}
function Page({ name }: { name: string }) {
  return <p>page {name}</p>;
}

describe("lazyView", () => {
  it("shows the dynamic view, with its placeholder, while the code is not here", () => {
    const View = lazyView(Placeholder, async () => Page);
    render(<View name="mix" />);
    expect(screen.getByText("loading mix")).toBeInTheDocument();
  });

  it("draws the page in its very first render once the code is here", async () => {
    const View = lazyView(Placeholder, async () => Page);
    await View.preload();
    render(<View name="mix" />);
    expect(screen.getByText("page mix")).toBeInTheDocument();
    expect(screen.queryByText("loading mix")).not.toBeInTheDocument();
  });

  it("does not swap a page that is already open, so its state stays", async () => {
    const View = lazyView(Placeholder, async () => Page);
    const { rerender } = render(<View name="mix" />);
    await View.preload();
    rerender(<View name="vibes" />);
    expect(screen.getByText("loading vibes")).toBeInTheDocument();
  });

  it("keeps the dynamic view when the code did not come", async () => {
    const View = lazyView(Placeholder, async () => {
      throw new Error("offline");
    });
    await expect(View.preload()).rejects.toThrow("offline");
    render(<View name="mix" />);
    expect(screen.getByText("loading mix")).toBeInTheDocument();
  });
});
