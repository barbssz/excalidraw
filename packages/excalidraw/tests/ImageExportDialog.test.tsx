import React from "react";

import * as filesystem from "../data/filesystem";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { act, fireEvent, render, screen, waitFor, within } from "./test-utils";

const openImageExport = async () => {
  act(() => window.h.app.setState({ openDialog: { name: "imageExport" } }));
  const exportButton = await screen.findByRole("button", {
    name: "Export to SVG",
  });
  return within(exportButton.closest('[role="dialog"]')!);
};

describe("Only selected image export", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows a disabled and unchecked option with guidance when nothing is selected", async () => {
    await render(<Excalidraw />);
    API.setElements([API.createElement({ type: "rectangle" })]);

    const dialog = await openImageExport();
    const selectionSwitch = dialog.getByRole("checkbox", {
      name: "Only selected",
    });
    expect(selectionSwitch).toBeVisible();
    expect(selectionSwitch).toBeDisabled();
    expect(selectionSwitch).not.toBeChecked();

    const label = dialog.getByText("Only selected");
    const help = label.querySelector(".excalidraw-tooltip-wrapper")!;
    fireEvent.pointerEnter(help);
    expect(
      screen.getByText(
        /Select elements on the canvas before opening this dialog/,
      ),
    ).toBeVisible();
    fireEvent.pointerLeave(help);
  });

  it("exports the selected rectangle by default and the whole scene after toggling off", async () => {
    const { container } = await render(<Excalidraw />);
    const selected = API.createElement({ type: "rectangle", x: 0, y: 0 });
    const other = API.createElement({ type: "rectangle", x: 300, y: 0 });
    API.setElements([selected, other]);
    API.setSelectedElements([selected]);

    const save = vi.spyOn(filesystem, "fileSave").mockResolvedValue(null);
    const dialog = await openImageExport();
    const selectionSwitch = dialog.getByRole("checkbox", {
      name: "Only selected",
    });
    const exportSvg = dialog.getByRole("button", { name: "Export to SVG" });
    const ownerWindow = container.ownerDocument.defaultView!;

    const exportWidth = async () => {
      save.mockClear();
      fireEvent.click(exportSvg);
      await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
      const blob = await save.mock.calls[0][0];
      const svgText = await new Promise<string>((resolve, reject) => {
        const reader = new ownerWindow.FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
      });
      const svg = new ownerWindow.DOMParser().parseFromString(
        svgText,
        "image/svg+xml",
      );
      expect(svg.documentElement.localName).toBe("svg");
      return Number(svg.documentElement.getAttribute("width"));
    };

    expect(selectionSwitch).toBeEnabled();
    expect(selectionSwitch).toBeChecked();
    const selectedWidth = await exportWidth();
    expect(selectedWidth).toBeGreaterThanOrEqual(100);

    fireEvent.click(selectionSwitch);
    expect(selectionSwitch).not.toBeChecked();
    expect(await exportWidth()).toBe(selectedWidth + 300);
  });
});
