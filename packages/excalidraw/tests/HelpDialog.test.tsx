import React from "react";

import { DEFAULT_VERSION } from "@excalidraw/common";

import { actionShortcuts } from "../actions/actionMenu";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { fireEvent, render, screen, within } from "./test-utils";

const FALLBACK = "Version not available";

const openHelp = async () => {
  API.executeAction(actionShortcuts);
  return within(await screen.findByRole("dialog"));
};

describe("Help dialog version", () => {
  let ownerDocument: Document;
  let versionMeta: HTMLMetaElement;

  beforeEach(async () => {
    const { container } = await render(<Excalidraw />);
    ownerDocument = container.ownerDocument;
    versionMeta = ownerDocument.createElement("meta");
    versionMeta.name = "version";
    ownerDocument.head.prepend(versionMeta);
  });

  afterEach(() => {
    versionMeta.remove();
  });

  it.each([
    ["the build version", "2026.11.03-test"],
    ["a stable release", "1.2.3"],
    ["a release candidate", "2.0.0-rc.1"],
    ["a version with build metadata", "1.2.3+build.024"],
    ["a prefixed release tag", "v1.2.3"],
    ["a commit-based development identifier", "dev-08f1d9a"],
  ])("preserves %s verbatim", async (_scenario, version) => {
    versionMeta.content = version;
    const dialog = await openHelp();

    expect(dialog.getByText(version, { exact: true })).toBeVisible();
  });

  it.each([
    ["explicitly empty content", ""],
    ["a missing content attribute", null],
    ["the unreplaced build placeholder", DEFAULT_VERSION],
  ])("shows the fallback for %s", async (_scenario, version) => {
    if (version !== null) {
      versionMeta.content = version;
    }

    const dialog = await openHelp();

    expect(dialog.getByText(FALLBACK)).toBeVisible();
    expect(dialog.queryByText(DEFAULT_VERSION, { exact: true })).toBeNull();
  });

  it("shows the fallback when the version tag is absent", async () => {
    versionMeta.remove();

    expect(ownerDocument.querySelector('meta[name="version"]')).toBeNull();
    expect((await openHelp()).getByText(FALLBACK)).toBeVisible();
  });

  it("ignores a build identifier in an unrelated meta tag", async () => {
    versionMeta.name = "build-id";
    versionMeta.content = "build-9248";

    const dialog = await openHelp();

    expect(dialog.getByText(FALLBACK)).toBeVisible();
    expect(dialog.queryByText("build-9248")).toBeNull();
  });

  it("uses the version meta tag even when another meta tag precedes it", async () => {
    versionMeta.content = "3.1.0";
    const unrelated = ownerDocument.createElement("meta");
    unrelated.name = "application-name";
    unrelated.content = "Excalidraw development";
    ownerDocument.head.prepend(unrelated);

    try {
      const dialog = await openHelp();
      expect(dialog.getByText("3.1.0", { exact: true })).toBeVisible();
      expect(dialog.queryByText(unrelated.content, { exact: true })).toBeNull();
    } finally {
      unrelated.remove();
    }
  });

  it("renders a single labeled version inside the Help dialog", async () => {
    versionMeta.content = "3.1.0";
    const dialog = await openHelp();

    expect(dialog.getByRole("heading", { name: "Help" })).toBeVisible();
    expect(dialog.getByText("Version", { exact: true })).toBeVisible();
    expect(dialog.getByText("3.1.0", { exact: true })).toBeVisible();
    expect(dialog.queryByText(FALLBACK)).toBeNull();
  });

  it("keeps the keyboard shortcuts visible alongside the version", async () => {
    versionMeta.content = "3.1.0";
    const dialog = await openHelp();

    expect(dialog.getByText("3.1.0", { exact: true })).toBeVisible();
    expect(
      dialog.getByRole("heading", { name: "Keyboard shortcuts" }),
    ).toBeVisible();
  });

  it("reads the current version when Help is closed and reopened", async () => {
    versionMeta.content = "3.1.0";
    const firstDialog = await openHelp();
    expect(firstDialog.getByText("3.1.0", { exact: true })).toBeVisible();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    versionMeta.content = "3.2.0";

    const reopened = await openHelp();
    expect(reopened.getByText("3.2.0", { exact: true })).toBeVisible();
    expect(reopened.queryByText("3.1.0", { exact: true })).toBeNull();
  });
});
