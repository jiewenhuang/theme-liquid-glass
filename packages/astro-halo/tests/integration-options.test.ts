import assert from "node:assert/strict";
import test from "node:test";

import { mergeCorsOptions, mergeWebSocketOptions } from "../src/integration.ts";

test("adds Halo origins without discarding existing CORS options", () => {
  const cors = mergeCorsOptions(
    {
      credentials: true,
      origin: [/^https:\/\/preview\./, "http://localhost:8080"],
    },
    ["http://localhost:8090", "http://localhost:8091"],
  );

  assert.equal(typeof cors, "object");
  assert.deepEqual(cors, {
    credentials: true,
    origin: [
      /^https:\/\/preview\./,
      "http://localhost:8080",
      "http://localhost:8090",
      "http://localhost:8091",
    ],
  });
  assert.throws(
    () => mergeCorsOptions(false, ["http://localhost:8090"]),
    /cors is false/,
  );
});

test("uses publicOrigin only for WebSocket client defaults", () => {
  assert.deepEqual(
    mergeWebSocketOptions(
      { clientPort: 9443, path: "/vite-ws" },
      new URL("https://astro-dev.example.com"),
    ),
    {
      clientPort: 9443,
      host: "astro-dev.example.com",
      path: "/vite-ws",
      protocol: "wss",
    },
  );
  assert.equal(
    mergeWebSocketOptions(false, new URL("https://astro-dev.example.com")),
    false,
  );
});
