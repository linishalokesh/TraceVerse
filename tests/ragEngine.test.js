import { it, expect, vi } from "vitest";
import { sampleGraph as graphData } from "../src/data/sampleGraph";
import {
  askCodeAssistant,
  retrieveRelevantContext,
} from "../src/utils/ragEngine";
const query = "checkout";
it("retrieves checkout and its call site", () =>
  expect(
    retrieveRelevantContext(query, graphData).chunks.map((n) => n.label),
  ).toContain("charge_card"));
it("uses source citations offline", async () =>
  expect((await askCodeAssistant({ query, graphData })).citations[0].file).toBe(
    "orders.py",
  ));
it("bounds retries", async () => {
  const fetchFn = vi.fn(async () => ({ status: 429 }));
  expect(
    (await askCodeAssistant({ query, graphData, apiKey: "test", fetchFn }))
      .mode,
  ).toBe("local-ast");
  expect(fetchFn).toHaveBeenCalledTimes(3);
});
it("accepts a verified evidence selection", async () =>
  expect(
    await askCodeAssistant({
      query,
      graphData,
      apiKey: "test",
      fetchFn: async () => ({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: '{"summary":"Checkout delegates payment.","citations":["[orders.py:3]"]}',
                  },
                ],
              },
            },
          ],
        }),
      }),
    }),
  ).toMatchObject({ mode: "gemini", answer: "Checkout delegates payment." }));
it("finds a file by name", () =>
  expect(
    retrieveRelevantContext("orders.py", graphData).chunks.some(
      (n) => n.file === "orders.py",
    ),
  ).toBe(true));

it("rejects an unknown citation mixed with valid evidence", async () => {
  const response = {
    summary: "Bad source",
    citations: ["[orders.py:3]", "[ghost.py:9]"],
  };
  const fetchFn = async () => ({
    ok: true,
    json: async () => ({
      candidates: [
        { content: { parts: [{ text: JSON.stringify(response) }] } },
      ],
    }),
  });
  expect(
    await askCodeAssistant({ query, graphData, apiKey: "test", fetchFn }),
  ).toMatchObject({ mode: "local-ast" });
});
