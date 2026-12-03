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
      url: browserEventsUrl,
      body: {
        type: "page_view",
        path: "/home",
        element: null,
        tenant: null,
        meta: null,
      },
    },
    {
      name: "sends a button click with its tenant and metadata",
      track: () => AnalyticsApi.trackButtonClick("save", "/ny", "novari", { step: 3 }),
      url: browserEventsUrl,
      body: {
        type: "button_click",
        path: "/ny",
        element: "save",
        tenant: "novari",
        meta: { step: 3 },
      },
    },
    {
      name: "sends a search with its filters",
      track: () => AnalyticsApi.trackSearch("/historikk", { status: "STORED" }, "novari"),
      url: browserEventsUrl,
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
      url: browserEventsUrl,
      body: {
        type: "error",
        path: "/ny",
        element: null,
        tenant: "novari",
        meta: { message: "Save failed", status: 500, action: "save" },
      },
    },
    {
      name: "sends an action event to the internal analytics service",
      track: () => AnalyticsApi.trackActionEvent({ type: "action", path: "/send", tenant: "novari" }),
      url: "http://fint-analytics-frontend:3000/api/events",
      body: {
        type: "action",
        path: "/send",
        element: null,
        tenant: "novari",
        meta: null,
      },
    },
    {
      name: "sends an action error to the internal analytics service",
      track: () => AnalyticsApi.trackActionError("/send", "Send failed", 502, "novari"),
      url: "http://fint-analytics-frontend:3000/api/events",
      body: {
        type: "error",
        path: "/send",
        element: null,
        tenant: "novari",
        meta: { message: "Send failed", status: 502 },
      },
    },
  ])("$name", async ({ track, url, body }) => {
    await track();

    expect(fetch).toHaveBeenCalledExactlyOnceWith(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-analytics-token": "change-me",
      },
      body: expect.any(String),
    });
    const [, request] = vi.mocked(fetch).mock.calls[0];
    expect(JSON.parse(String(request?.body))).toEqual({
      app: "fint-Elevfakturering",
      ...body,
    });
  });
});
