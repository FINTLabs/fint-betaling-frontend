import { describe, expect, it, vi, beforeEach } from "vitest";
import { loader } from "./api.dashboard-stats";

const mocks = vi.hoisted(() => ({
  parseCookie: vi.fn(),
  fetchMe: vi.fn(),
  getCountByStatus: vi.fn(),
}));

vi.mock("~/utils/cookie", () => ({
  selectOrgCookie: { parse: mocks.parseCookie },
}));

vi.mock("~/api/MeApi", () => ({
  default: { fetchMe: mocks.fetchMe },
}));

vi.mock("~/api/StatsApi", () => ({
  default: {
    getCountByStatus: mocks.getCountByStatus,
  },
}));

describe("dashboard stats loader", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("returns the paid, pending and grouped error counts for the selected organisation", async () => {
    mocks.parseCookie.mockResolvedValue("school.org");
    mocks.fetchMe.mockResolvedValue({
      organisationUnits: [
        { organisationNumber: "other.org" },
        { organisationNumber: "school.org" },
      ],
    });
    mocks.getCountByStatus
      .mockResolvedValueOnce({ success: true, data: 12 })
      .mockResolvedValueOnce({ success: true, data: 3 })
      .mockResolvedValueOnce({ success: true, data: 7 });
    const request = new Request("http://localhost/home");
    const result = await loader({
      request,
      params: {},
      context: {},
    } as never);

    expect(result.stats).toEqual({
      sent: 12,
      pendingOrders: 3,
      errorOrders: 7,
    });
    expect(mocks.getCountByStatus.mock.calls).toEqual([
      [request, "school.org", ["PAID"]],
      [request, "school.org", ["STORED"]],
      [request, "school.org", ["SEND_ERROR", "ACCEPT_ERROR", "UPDATE_ERROR", "ERROR"]],
    ]);
  });

  it("returns unavailable stats when a count request fails", async () => {
    mocks.parseCookie.mockResolvedValue("school.org");
    mocks.fetchMe.mockResolvedValue({ organisationUnits: [{ organisationNumber: "school.org" }] });
    mocks.getCountByStatus
      .mockResolvedValueOnce({ success: true, data: 12 })
      .mockResolvedValueOnce({ success: true, data: 0 })
      .mockResolvedValueOnce({ success: false });

    const result = await loader({
      request: new Request("http://localhost/home"),
      params: {},
      context: {},
    } as never);

    expect(result).toEqual({ stats: null });
  });

  it("throws 400 when no organisation can be resolved", async () => {
    mocks.parseCookie.mockResolvedValue(null);
    mocks.fetchMe.mockResolvedValue({ organisationUnits: [] });

    await expect(
      loader({
        request: new Request("http://localhost/home"),
        params: {},
        context: {},
      } as never),
    ).rejects.toMatchObject({ status: 400 });
  });
});
