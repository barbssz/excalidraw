import React from "react";

import * as filesystem from "../data/filesystem";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { fireEvent, render, screen, waitFor, within } from "./test-utils";

const openImageExport = async () => {
  API.setAppState({ openDialog: { name: "imageExport" } });
  const button = await screen.findByRole("button", { name: "Export to SVG" });
  return within(button.closest('[role="dialog"]')!);
};

const getSelectionSwitch = (dialog: ReturnType<typeof within>) =>
  dialog.getByRole("checkbox", { name: "Only selected" });

const getSelectionHelp = (dialog: ReturnType<typeof within>) => {
  const label = dialog.getByText("Only selected");
  const help = label.querySelector(".excalidraw-tooltip-wrapper");
  expect(help).not.toBeNull();
  return help!;
};

const selectedColor = "#d6336c";
const otherColor = "#1971c2";
const extraColor = "#2b8a3e";

const hasStroke = (svg: Element, color: string) =>
  svg.querySelector(`[stroke="${color}"]`) !== null;

const width = (svg: Element) => Number(svg.getAttribute("width"));
const height = (svg: Element) => Number(svg.getAttribute("height"));

describe("Only selected image export", () => {
  let ownerWindow: Window & typeof globalThis;

  beforeEach(async () => {
    const { container } = await render(<Excalidraw />);
    ownerWindow = container.ownerDocument.defaultView!;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const makeScene = ({ x = 300, y = 0 } = {}) => {
    const first = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      strokeColor: selectedColor,
    });
    const second = API.createElement({
      type: "rectangle",
      x,
      y,
      strokeColor: otherColor,
    });
    API.setElements([first, second]);
    return { first, second };
  };

  const captureSvg = (dialog: ReturnType<typeof within>) => {
    const save = vi.spyOn(filesystem, "fileSave").mockResolvedValue(null);
    const button = dialog.getByRole("button", { name: "Export to SVG" });

    return async () => {
      save.mockClear();
      fireEvent.click(button);
      await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
      const blob = await save.mock.calls[0][0];
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new ownerWindow.FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
      });
      const svg = new ownerWindow.DOMParser().parseFromString(
        text,
        "image/svg+xml",
      ).documentElement;

      expect(svg.localName).toBe("svg");
      return svg;
    };
  };

  it("shows a disabled and unchecked option when nothing is selected", async () => {
    makeScene();

    const selectionSwitch = getSelectionSwitch(await openImageExport());

    expect(selectionSwitch).toBeVisible();
    expect(selectionSwitch).toBeDisabled();
    expect(selectionSwitch).not.toBeChecked();
  });

  it("explains how to select elements before opening the dialog", async () => {
    makeScene();
    const help = getSelectionHelp(await openImageExport());

    fireEvent.pointerEnter(help);
    expect(
      screen.getByText(
        /Select elements on the canvas before opening this dialog/,
      ),
    ).toBeVisible();
    fireEvent.pointerLeave(help);
  });

  it("explains frame cropping even when the scene has a selection", async () => {
    const { first } = makeScene();
    API.setSelectedElements([first]);
    const help = getSelectionHelp(await openImageExport());

    fireEvent.pointerEnter(help);
    expect(
      screen.getByText(/Select a frame to crop the export to its dimensions/),
    ).toBeVisible();
    fireEvent.pointerLeave(help);
  });

  it("starts enabled and checked with a single selected element", async () => {
    const { first } = makeScene();
    API.setSelectedElements([first]);

    const selectionSwitch = getSelectionSwitch(await openImageExport());

    expect(selectionSwitch).toBeEnabled();
    expect(selectionSwitch).toBeChecked();
  });

  it("starts checked when multiple elements are selected", async () => {
    const { first, second } = makeScene();
    API.setSelectedElements([first, second]);

    expect(getSelectionSwitch(await openImageExport())).toBeChecked();
  });

  it("lets the user switch to the whole scene and back to the selection", async () => {
    const { first } = makeScene();
    API.setSelectedElements([first]);
    const selectionSwitch = getSelectionSwitch(await openImageExport());

    fireEvent.click(selectionSwitch);
    expect(selectionSwitch).not.toBeChecked();
    fireEvent.click(selectionSwitch);
    expect(selectionSwitch).toBeChecked();
  });

  it("recomputes the option from the selection when the dialog is reopened", async () => {
    const { first } = makeScene();
    const firstDialog = await openImageExport();
    expect(getSelectionSwitch(firstDialog)).toBeDisabled();

    API.setAppState({ openDialog: null });
    expect(screen.queryByRole("button", { name: "Export to SVG" })).toBeNull();
    API.setSelectedElements([first]);

    const reopened = getSelectionSwitch(await openImageExport());
    expect(reopened).toBeEnabled();
    expect(reopened).toBeChecked();
  });

  it("uses the scene and selection captured when the dialog opened", async () => {
    const { first, second } = makeScene();
    API.setSelectedElements([first]);
    const exportSvg = captureSvg(await openImageExport());
    API.setSelectedElements([second]);
    API.setElements([second]);

    const svg = await exportSvg();

    expect(hasStroke(svg, selectedColor)).toBe(true);
    expect(hasStroke(svg, otherColor)).toBe(false);
  });

  it("makes the SVG 300 pixels wider when exporting both horizontal rectangles", async () => {
    const { first } = makeScene();
    API.setSelectedElements([first]);
    const dialog = await openImageExport();
    const exportSvg = captureSvg(dialog);

    const selected = await exportSvg();
    expect(hasStroke(selected, selectedColor)).toBe(true);
    expect(hasStroke(selected, otherColor)).toBe(false);

    fireEvent.click(getSelectionSwitch(dialog));
    const wholeScene = await exportSvg();

    expect(hasStroke(wholeScene, otherColor)).toBe(true);
    expect(width(wholeScene)).toBe(width(selected) + 300);
  });

  it("makes the SVG taller instead of wider for vertically separated rectangles", async () => {
    const { first } = makeScene({ x: 0, y: 240 });
    API.setSelectedElements([first]);
    const dialog = await openImageExport();
    const exportSvg = captureSvg(dialog);
    const selected = await exportSvg();

    fireEvent.click(getSelectionSwitch(dialog));
    const wholeScene = await exportSvg();

    expect(width(wholeScene)).toBe(width(selected));
    expect(height(wholeScene)).toBe(height(selected) + 240);
  });

  it("exports the selected second element instead of taking the first element in the scene", async () => {
    const { second } = makeScene();
    API.setSelectedElements([second]);

    const svg = await captureSvg(await openImageExport())();

    expect(hasStroke(svg, selectedColor)).toBe(false);
    expect(hasStroke(svg, otherColor)).toBe(true);
  });

  it("exports multiple selected elements and omits an unselected element", async () => {
    const { first, second } = makeScene();
    const extra = API.createElement({
      type: "rectangle",
      x: 800,
      strokeColor: extraColor,
    });
    API.setElements([first, second, extra]);
    API.setSelectedElements([first, extra]);

    const svg = await captureSvg(await openImageExport())();

    expect(hasStroke(svg, selectedColor)).toBe(true);
    expect(hasStroke(svg, otherColor)).toBe(false);
    expect(hasStroke(svg, extraColor)).toBe(true);
  });

  it("exports the whole drawing by default with no selected elements", async () => {
    makeScene();

    const svg = await captureSvg(await openImageExport())();

    expect(hasStroke(svg, selectedColor)).toBe(true);
    expect(hasStroke(svg, otherColor)).toBe(true);
  });

  it("crops a selected frame and excludes elements outside it", async () => {
    const { second } = makeScene({ x: 450 });
    const frame = API.createElement({
      type: "frame",
      x: 0,
      y: 0,
      width: 200,
      height: 150,
    });
    const child = API.createElement({
      type: "rectangle",
      x: 15,
      y: 20,
      width: 65,
      height: 55,
      frameId: frame.id,
      strokeColor: selectedColor,
    });
    API.setElements([child, frame, second]);
    API.setSelectedElements([frame]);

    const svg = await captureSvg(await openImageExport())();

    expect(width(svg)).toBe(200);
    expect(height(svg)).toBe(150);
    expect(hasStroke(svg, selectedColor)).toBe(true);
    expect(hasStroke(svg, otherColor)).toBe(false);
  });

  it("includes bound text when its container is selected", async () => {
    const { second } = makeScene();
    const [container, label] = API.createTextContainer({
      label: { text: "Selected label" },
    });
    API.setElements([container, label, second]);
    API.setSelectedElements([container]);

    const svg = await captureSvg(await openImageExport())();

    expect(svg.textContent).toContain("Selected label");
    expect(hasStroke(svg, otherColor)).toBe(false);
  });
});
