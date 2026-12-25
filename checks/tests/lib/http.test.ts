/**
 * Reading one JSON answer: a success read, a failure status named, and an
 * answer that never arrives, or stops halfway, failing within the limit. The
 * stalled answers come from a local server, as a real stalled API would.
 *
 * decisions/039-api-timeout.md
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ANSWER_LIMIT_MS, fetchJson } from "../../lib/http.ts";

/**
 * A local server: `/ok` answers with the `Accept` header it was sent, `/missing` is a 404, `/silent` never answers,
 * and `/halfway` sends its headers and part of its body, then stops.
 *
 * decisions/039-api-timeout.md
 */
let server: Server;

/**
 * The local server's address.
 *
 * decisions/039-api-timeout.md
 */
let base = "";

beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url === "/ok") response.end(JSON.stringify({ accept: request.headers.accept }));
    else if (request.url === "/missing") response.writeHead(404).end();
    else if (request.url === "/halfway") response.writeHead(200).write('{"ok":');
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

describe("fetchJson", () => {
  it("reads the answer, sending the headers it is given", async () => {
    expect(await fetchJson("Local", `${base}/ok`, "/ok", { Accept: "application/json" })).toEqual({
      accept: "application/json",
    });
  });

  it("names the service, the status and the path when the answer is not a success", async () => {
    await expect(fetchJson("Local", `${base}/missing`, "/missing", {})).rejects.toThrow(
      "Local answered 404 for /missing"
    );
  });

  it.each(["/silent", "/halfway"])(
    "fails on %s within the limit, naming the request",
    async (path) => {
      const started = Date.now();
      await expect(fetchJson("Local", `${base}${path}`, path, {}, 200)).rejects.toThrow(
        `Local did not answer ${path} within 0.2 seconds`
      );
      expect(Date.now() - started).toBeLessThan(2000);
    }
  );

  it("passes on any other failure as it is", async () => {
    await expect(fetchJson("Local", "http://127.0.0.1:1/x", "/x", {})).rejects.toThrow(
      "fetch failed"
    );
  });

  it("waits 30 seconds unless told otherwise", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    await fetchJson("Local", `${base}/ok`, "/ok", {});
    expect(timeout).toHaveBeenCalledWith(30_000);
    expect(ANSWER_LIMIT_MS).toBe(30_000);
    timeout.mockRestore();
  });
});
