import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTrackAnalyticsPageViews } from "./useTrackAnalyticsPageViews";

const mocks = vi.hoisted(() => ({
  trackEvent: vi.fn(),
  trackSearch: vi.fn(),
}));

let mockLocation = {
  pathname: "/home",
  search: "",
};

vi.mock("react-router", () => ({
  useLocation: () => mockLocation,
}));

vi.mock("~/api/AnalyticsApi", () => ({
  default: {
    trackEvent: mocks.trackEvent,
    trackSearch: mocks.trackSearch,
  },
}));

describe("useTrackAnalyticsPageViews", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("BASE_URL", "/novari/");
    mockLocation = { pathname: "/home", search: "" };
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("tracks the initial page view with the base URL as its tenant", () => {
    renderHook(useTrackAnalyticsPageViews);

    expect(mocks.trackEvent).toHaveBeenCalledWith({
      type: "page_view",
      path: "/home",
      tenant: "/novari/",
    });
    expect(mocks.trackSearch).not.toHaveBeenCalled();
  });

  it("tracks search metadata when query params exist", () => {
    mockLocation = { pathname: "/history", search: "?status=STORED&period=WEEK" };

    renderHook(useTrackAnalyticsPageViews);

    expect(mocks.trackEvent).toHaveBeenCalledWith({
      type: "page_view",
      path: "/history",
      tenant: "/novari/",
    });
    expect(mocks.trackSearch).toHaveBeenCalledWith(
      "/history",
      { status: "STORED", period: "WEEK" },
      "/novari/",
    );
  });

  it("does not re-send analytics for the same path and query", () => {
    const { rerender } = renderHook(useTrackAnalyticsPageViews);

    rerender();

    expect(mocks.trackEvent).toHaveBeenCalledTimes(1);
    expect(mocks.trackSearch).toHaveBeenCalledTimes(0);
  });

  it("sends new events when route changes", () => {
    const { rerender } = renderHook(useTrackAnalyticsPageViews);

    mockLocation = { pathname: "/pending", search: "?q=123" };
    rerender();

    expect(mocks.trackEvent).toHaveBeenNthCalledWith(2, {
      type: "page_view",
      path: "/pending",
      tenant: "/novari/",
    });
    expect(mocks.trackSearch).toHaveBeenCalledWith(
      "/pending",
      { q: "123" },
      "/novari/",
    );
  });
});
