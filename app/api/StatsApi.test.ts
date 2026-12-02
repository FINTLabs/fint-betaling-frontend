import { expect, it, vi } from "vitest";
import StatsApi from "./StatsApi";

const call = vi.hoisted(() => vi.fn());

vi.mock("novari-frontend-components", () => ({
  NovariApiManager: class {
    call = call;
  },
}));

it("requests a grouped claim count and forwards the session and school", async () => {
  const request = new Request("https://example.test/", {
    headers: { Cookie: "session=test-session" },
  });
  const response = { success: true, data: 7 };
  call.mockResolvedValueOnce(response);

  await expect(
    StatsApi.getCountByStatus(request, "school.org", ["SEND_ERROR", "ERROR"]),
  ).resolves.toEqual(response);

  expect(call).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    method: "GET",
    endpoint: "/api/claim/count/by-status/SEND_ERROR,ERROR",
    additionalHeaders: {
      Cookie: "session=test-session",
      "x-school-org-id": "school.org",
    },
  }));
});
