import React from "react";

import { actionShortcuts } from "../actions/actionMenu";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { render, screen, within } from "./test-utils";

describe("Help dialog version", () => {
  it.each([
    ["a build version", "2026.11.03-test", "2026.11.03-test"],
    ["empty version metadata", "", "Version not available"],
  ])("shows the expected text for %s", async (_scenario, version, expected) => {
    const { container } = await render(<Excalidraw />);
    const { ownerDocument } = container;
    const metadata = ownerDocument.createElement("meta");
    metadata.name = "version";
    metadata.content = version;
    ownerDocument.head.prepend(metadata);

    try {
      API.executeAction(actionShortcuts);

      const dialog = within(await screen.findByRole("dialog"));
      expect(dialog.getByRole("heading", { name: "Help" })).toBeVisible();
      expect(dialog.getByText("Version", { exact: true })).toBeVisible();
      expect(dialog.getByText(expected, { exact: true })).toBeVisible();
    } finally {
      metadata.remove();
    }
  });
});
