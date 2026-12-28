/**
 * How the plugin's commands read GitHub: GraphQL variables by type, an issue's
 * cards from its side, and failures said in GitHub's own words.
 *
 * decisions/053-plugin.md
 */

import { describe, expect, it } from "vitest";
import { cardsOf, ghText, graphql } from "../github.ts";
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

  it("writes out control characters in a board's name", () => {
    const answer = JSON.parse(issueCards("Ready").stdout);
    answer.data.repository.issue.projectItems.nodes[0].project.title = "Work\u0007\u009b";
    const { gh } = fakeGh([[["graphql"], ok(answer)]]);
    expect(cardsOf(gh, "example/project", 7).cards[0]?.board).toBe("Work\\u{7}\\u{9b}");
  });

  it("refuses to choose among cards it could not read whole", () => {
    const answer = JSON.parse(issueCards("Ready").stdout);
    answer.data.repository.issue.projectItems.pageInfo.hasNextPage = true;
    const { gh } = fakeGh([[["graphql"], ok(answer)]]);
    expect(() => cardsOf(gh, "example/project", 7)).toThrow(
      "#7 is on more boards than one read holds"
    );
  });

  it("refuses an issue the repository does not have", () => {
    const { gh } = fakeGh([[["graphql"], ok({ data: { repository: { issue: null } } })]]);
    expect(() => cardsOf(gh, "example/project", 99)).toThrow("example/project has no issue #99");
  });
});
