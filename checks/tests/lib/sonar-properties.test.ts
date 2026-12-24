/**
 * Reading a value from `sonar-project.properties`.
 *
 * decisions/019-strict-sonar-gate.md
 */

import { describe, expect, it } from "vitest";
import { readProperty } from "../../lib/sonar-properties.ts";

describe("readProperty", () => {
  it.each([
    ["sonar.projectKey=a_b\n", ["a_b"]],
    ["sonar.projectKey = a_b\r\n", ["a_b"]],
    ["sonar.exclusions=x/**, y ,,z\n", []],
    ["# sonar.projectKey=old\nsonar.projectKey=new\n", ["new"]],
    ["! sonar.projectKey=old\n\nsonar.projectKey=new\n", ["new"]],
    ["sonar.projectKeys=other\nsonar.projectKey=right\n", ["right"]],
    ["no separator here\nsonar.projectKey=right\n", ["right"]],
    ["sonar.projectKey=\n", []],
    ["", []],
  ])("reads sonar.projectKey from %j as %j", (text, entries) => {
    expect(readProperty(text, "sonar.projectKey")).toEqual(entries);
  });

  it("splits a comma-separated value and drops empty entries", () => {
    expect(readProperty("sonar.exclusions=x/**, y ,,z\n", "sonar.exclusions")).toEqual([
      "x/**",
      "y",
      "z",
    ]);
  });
});
