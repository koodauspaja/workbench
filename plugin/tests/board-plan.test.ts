/**
 * The moves that take a card to `In Progress`, and the card a start moves.
 *
 * decisions/053-plugin.md
 */

import { describe, expect, it } from "vitest";
import { type Card, cardToStart, isBranchName, movesToStart, optionOf } from "../board-plan.ts";
import { STATUS_FIELD } from "./gh.ts";

/**
 * A card on `board`, with every status unless `options` says otherwise.
 *
 * decisions/053-plugin.md
 */
const card = (board: string, options = STATUS_FIELD.options): Card => ({
  item: "C",
  project: "P",
  board,
  status: null,
  field: "F",
  options,
});

describe("movesToStart", () => {
  it.each([
    [null, ["Ready", "In Progress"]],
    ["Backlog", ["Ready", "In Progress"]],
    ["Ready", ["In Progress"]],
    ["In Progress", []],
  ])("moves a card in %s through %j", (status, moves) => {
    expect(movesToStart(status)).toEqual(moves);
  });

  it("refuses a card past In Progress, or in a status it does not know", () => {
    expect(() => movesToStart("In Review")).toThrow("already in In Review, past In Progress");
    expect(() => movesToStart("Blocked")).toThrow("in Blocked, which no start moves from");
  });
});

describe("cardToStart", () => {
  it("takes the one card on a board with Ready and In Progress", () => {
    const other = card("Roadmap", [{ id: "x", name: "Planned" }]);
    expect(cardToStart([other, card("Work")], 7)?.board).toBe("Work");
  });

  it("matches status names whatever their case", () => {
    const lower = card("Kanban", [
      { id: "B", name: "backlog" },
      { id: "R", name: "ready" },
      { id: "P", name: "In progress" },
    ]);
    expect(cardToStart([lower], 7)?.board).toBe("Kanban");
    expect(optionOf(lower, "In Progress")).toBe("P");
    expect([movesToStart("in progress"), movesToStart("READY")]).toEqual([[], ["In Progress"]]);
  });

  it("answers none as null, and refuses more than one to choose from", () => {
    expect(cardToStart([card("Roadmap", [{ id: "x", name: "Planned" }])], 7)).toBeNull();
    expect(() => cardToStart([card("A"), card("B")], 7)).toThrow(
      "#7 is on more than one board: A, B"
    );
  });
});

describe("optionOf and isBranchName", () => {
  it("finds a status's option, and refuses one the board lacks", () => {
    expect(optionOf(card("Work"), "Ready")).toBe("R");
    expect(() => optionOf(card("Work", []), "Ready")).toThrow("the board Work has no status Ready");
  });

  it.each([
    ["chore/53-plugin", true],
    ["-x", false],
    ["a..b", false],
    ["a/", false],
  ])("reads %j as a branch: %s", (name, branch) => {
    expect(isBranchName(name)).toBe(branch);
  });
});
