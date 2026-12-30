/**
 * What a new project is set to, and what of it an existing one lacks.
 *
 * decisions/073-new-project-github.md
 */

import { describe, expect, it } from "vitest";
import {
  hasDefaultStatuses,
  hasDefaultViews,
  labelsToCreate,
  missingStatuses,
  REPOSITORY_SETTINGS,
  STATUS_OPTIONS,
  settingsToChange,
  statusOptions,
} from "../new-project-plan.ts";

describe("settingsToChange", () => {
  it("answers only the settings that differ", () => {
    expect(settingsToChange({ ...REPOSITORY_SETTINGS })).toEqual({});
    expect(
      settingsToChange({ ...REPOSITORY_SETTINGS, allow_merge_commit: true, has_wiki: true })
    ).toEqual({
      allow_merge_commit: false,
      has_wiki: false,
    });
  });

  it("answers the squash title and message together when either differs", () => {
    expect(
      settingsToChange({ ...REPOSITORY_SETTINGS, squash_merge_commit_message: "PR_BODY" })
    ).toEqual({
      squash_merge_commit_title: "PR_TITLE",
      squash_merge_commit_message: "COMMIT_MESSAGES",
    });
  });
});

describe("labelsToCreate", () => {
  it("answers the kinds' labels missing, matched without case", () => {
    expect(labelsToCreate(["Bug", "enhancement"]).map((label) => label.name)).toEqual(["chore"]);
    expect(labelsToCreate(["bug", "Chore", "ENHANCEMENT"])).toEqual([]);
  });
});

describe("hasDefaultStatuses", () => {
  it("answers true only for GitHub's three statuses, in its order", () => {
    const defaults = [{ name: "Todo" }, { name: "In Progress" }, { name: "Done" }];
    expect(hasDefaultStatuses(defaults)).toBe(true);
    expect(hasDefaultStatuses(defaults.slice(1))).toBe(false);
    expect(hasDefaultStatuses([...defaults].reverse())).toBe(false);
  });
});

describe("hasDefaultViews", () => {
  it("answers true only for GitHub's one view", () => {
    expect(hasDefaultViews([{ name: "View 1" }])).toBe(true);
    expect(hasDefaultViews([{ name: "Board" }])).toBe(false);
    expect(hasDefaultViews([{ name: "View 1" }, { name: "View 2" }])).toBe(false);
  });
});

describe("missingStatuses", () => {
  it("names the statuses a board lacks, matched without case", () => {
    expect(missingStatuses([{ name: "backlog" }, { name: "Done" }])).toEqual([
      "Ready",
      "In Progress",
      "In Review",
    ]);
    expect(missingStatuses(STATUS_OPTIONS)).toEqual([]);
  });
});

describe("statusOptions", () => {
  it("keeps every id of a board that has the five statuses, whatever their case", () => {
    const current = STATUS_OPTIONS.map((option, index) => ({
      id: `o${index}`,
      name: option.name.toLowerCase(),
    }));
    expect(statusOptions(current).map((option) => [option.name, option.id])).toEqual(
      STATUS_OPTIONS.map((option, index) => [option.name, `o${index}`])
    );
  });

  it("keeps the ids of the statuses a new board has, its Todo becoming Backlog", () => {
    const options = statusOptions([
      { id: "t", name: "Todo" },
      { id: "p", name: "In Progress" },
      { id: "d", name: "Done" },
    ]);
    expect(options.map((option) => [option.name, option.id])).toEqual([
      ["Backlog", "t"],
      ["Ready", undefined],
      ["In Progress", "p"],
      ["In Review", undefined],
      ["Done", "d"],
    ]);
  });

  it("puts statuses in order when they are all there but out of it", () => {
    const shuffled = [...STATUS_OPTIONS]
      .reverse()
      .map((option, index) => ({ id: `o${index}`, name: option.name }));
    expect(statusOptions(shuffled).map((option) => option.name)).toEqual(
      STATUS_OPTIONS.map((option) => option.name)
    );
  });
});
