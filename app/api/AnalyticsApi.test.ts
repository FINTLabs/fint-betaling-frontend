import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AnalyticsApi from "./AnalyticsApi";

const browserEventsUrl = `${import.meta.env.BASE_URL}_analytics/events`;

describe("AnalyticsApi", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    {
      name: "sends a page view and fills in omitted fields",
      track: () => AnalyticsApi.trackEvent({ type: "page_view", path: "/home" }),
      body: {
        type: "page_view",
        path: "/home",
        element: null,
        tenant: null,
        meta: null,
      },
    },
    {
      name: "sends a button click with the base URL as its tenant and preserves metadata",
      track: () => AnalyticsApi.trackButtonClick("save", "/ny", undefined, { step: 3 }),
      body: {
        type: "button_click",
        path: "/ny",
        element: "save",
        tenant: import.meta.env.BASE_URL,
        meta: { step: 3 },
      },
    },
    {
      name: "sends a search with its filters",
      track: () => AnalyticsApi.trackSearch("/historikk", { status: "STORED" }, "novari"),
      body: {
        type: "search",
        path: "/historikk",
        element: null,
        tenant: "novari",
        meta: { status: "STORED" },
      },
    },
    {
      name: "sends a browser error with the status and action",
      track: () => AnalyticsApi.trackError("/ny", "Save failed", 500, "novari", "save"),
      body: {
        type: "error",
        path: "/ny",
        element: null,
        tenant: "novari",
        meta: { message: "Save failed", status: 500, action: "save" },
      },
    },
  ])("$name", async ({ track, body }) => {
    await track();

    expect(fetch).toHaveBeenCalledExactlyOnceWith(browserEventsUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-analytics-token": "change-me",
      },
      body: expect.any(String),
    });
    const [, request] = vi.mocked(fetch).mock.calls[0];
    expect(JSON.parse(String(request?.body))).toEqual({
      app: "fint-elevfakturering",
      ...body,
    });
  });
});
