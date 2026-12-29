/**
 * How the plugin's commands read GitHub: GraphQL variables by type, an issue's
 * cards from its side, and failures said in GitHub's own words.
 *
 * decisions/053-plugin.md
 */

import { describe, expect, it } from "vitest";
import { cardsOf, ghText, graphql, lacksProjectScope } from "../github.ts";
import { failed, fakeGh, issueCards, ok } from "./gh.ts";

describe("reading GitHub", () => {
  it("sends a number as an integer and anything else as a string", () => {
    const { gh, calls } = fakeGh([[["graphql"], ok({ data: { x: 1 } })]]);
    expect(graphql(gh, "q", { name: "a", number: 3 })).toEqual({ x: 1 });
    expect(calls[0]).toEqual(["api", "graphql", "-f", "query=q", "-f", "name=a", "-F", "number=3"]);
  });

  it("says what the CLI said when it fails", () => {
    const { gh } = fakeGh([[["repo"], failed("not logged in")]]);
    expect(() => ghText(gh, ["repo", "view"])).toThrow("gh repo view failed: not logged in");
  });

  it("reads an issue's cards, leaving out a board with no Status field", () => {
    const answer = JSON.parse(issueCards("Ready").stdout);
    answer.data.repository.issue.projectItems.nodes.push({
      id: "CX",
      fieldValueByName: null,
      project: { id: "PX", title: "Notes", field: null },
    });
    const { gh } = fakeGh([[["graphql"], ok(answer)]]);
    const { id, cards } = cardsOf(gh, "example/project", 7);
    expect([id, cards.map((card) => [card.board, card.status])]).toEqual([
      "I1",
      [["Board 0", "Ready"]],
    ]);
  });

  it("writes out what a terminal would act on or hide in a board's and a status's names", () => {
    const answer = JSON.parse(issueCards("Ready").stdout);
    const node = answer.data.repository.issue.projectItems.nodes[0];
    node.project.title = "Work\u0007\u009b\u202e\u200b\u2028\\x";
    node.fieldValueByName.name = "Ready\u001b";
    node.project.field.options[0].name = "Backlog\u001b";
    const { gh } = fakeGh([[["graphql"], ok(answer)]]);
    const card = cardsOf(gh, "example/project", 7).cards[0];
    expect(card?.board).toBe("Work\\u{7}\\u{9b}\\u{202e}\\u{200b}\\u{2028}\\\\x");
    expect([card?.status, card?.options[0]?.name]).toEqual(["Ready\\u{1b}", "Backlog\\u{1b}"]);
  });

  it("refuses to choose among cards it could not read whole", () => {
    const answer = JSON.parse(issueCards("Ready").stdout);
    answer.data.repository.issue.projectItems.pageInfo.hasNextPage = true;
    const { gh } = fakeGh([[["graphql"], ok(answer)]]);
    expect(() => cardsOf(gh, "example/project", 7)).toThrow(
      "#7 is on more boards than one read holds"
    );
  });

  it.each([
    ["INSUFFICIENT_SCOPES", true],
    ["requires the read:project scope", true],
    ["Your token has not been granted the required scopes", true],
    ["Resource not accessible by personal access token", true],
    ["Resource not accessible by integration", true],
    ["Resource not accessible", false],
    ["HTTP 502", false],
  ])("reads %j as a token without project access: %s", (message, denied) => {
    expect(lacksProjectScope(new Error(message))).toBe(denied);
  });

  it("refuses an issue the repository does not have", () => {
    // GitHub answers a missing issue, or a pull request's number, with an error and a failed exit.
    const notFound = failed("gh: Could not resolve to an Issue with the number of 99.");
    const { gh } = fakeGh([[["graphql"], notFound]]);
    expect(() => cardsOf(gh, "example/project", 99)).toThrow("example/project has no issue #99");
    const quiet = fakeGh([[["graphql"], ok({ data: { repository: { issue: null } } })]]).gh;
    expect(() => cardsOf(quiet, "example/project", 99)).toThrow("example/project has no issue #99");
    const unseen = fakeGh([[["graphql"], ok({ data: { repository: null } })]]).gh;
    expect(() => cardsOf(unseen, "example/project", 99)).toThrow(
      "example/project has no issue #99"
    );
    const other = fakeGh([[["graphql"], failed("gh: Something went wrong")]]).gh;
    expect(() => cardsOf(other, "example/project", 99)).toThrow("Something went wrong");
  });
});
