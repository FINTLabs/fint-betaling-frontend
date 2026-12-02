import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RouterContextProvider } from "react-router";
import { claimBatchCookie } from "~/utils/claimBatchCookie.server";
import { action, loader } from "./api.claim-send";

vi.mock("~/utils/dashboardOrganization.server", () => ({
  getDashboardOrganizationNumber: vi.fn().mockResolvedValue("school.org"),
}));

const fetchMock = vi.fn<typeof fetch>();
const proxyUrl = "http://localhost/_claim/send";
const cookie = "session=test";

function routeArgs(request: Request, params: { batchId?: string } = {}) {
  return {
    request,
    params,
    url: new URL(request.url),
    pattern: "/_claim/send/:batchId?",
    context: new RouterContextProvider(),
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("VITE_API_URL", "https://backend.example/novari/");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("claim send action", () => {
  it("forwards the order numbers and returns the accepted batch ID", async () => {
    const body = JSON.stringify(["123", "456"]);
    const request = new Request(proxyUrl, {
      method: "POST",
      headers: { Cookie: cookie },
      body,
    });
    fetchMock.mockResolvedValueOnce(new Response(null, {
      status: 201,
      headers: { batchid: "batch-123" },
    }));

    const response = await action(routeArgs(request));

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      "https://backend.example/novari/api/claim/send",
      {
        method: "POST",
        headers: {
          Cookie: cookie,
          "Content-Type": "application/json",
          "x-school-org-id": "school.org",
          "x-org-id": "fintlabs.no",
        },
        body,
        signal: request.signal,
      },
    );
    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toEqual({ batchId: "batch-123" });
    const setCookie = response.headers.get("Set-Cookie");
    expect(setCookie).toContain("HttpOnly");
    await expect(claimBatchCookie.parse(setCookie)).resolves.toEqual({
      id: "batch-123",
      organisationNumber: "school.org",
    });
  });

  it.each(["not JSON", "{}", "[]", "[123]", '["  "]'])(
    "rejects an invalid order payload (%s) before contacting the backend",
    async (body) => {
      const request = new Request(proxyUrl, { method: "POST", body });

      await expect(action(routeArgs(request))).resolves.toMatchObject({ status: 400 });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    { method: "PUT", params: {} },
    { method: "POST", params: { batchId: "batch-123" } },
  ])("rejects $method with route parameters $params", async ({ method, params }) => {
    const request = new Request(proxyUrl, { method, body: '["123"]' });

    await expect(action(routeArgs(request, params))).resolves.toMatchObject({ status: 405 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("batch status loader", () => {
  it("fetches the status URL with the batch ID encoded and disables caching", async () => {
    const request = new Request(`${proxyUrl}/batch%2F123`, { headers: { Cookie: cookie } });
    const progress = { status: "RUNNING", total: 2, sent: 1, failed: 0 };
    fetchMock.mockResolvedValueOnce(Response.json({
      status: "RUNNING",
      total: 2,
      "in progress": 1,
      completed: 1,
      failed: 0,
    }));

    const response = await loader(routeArgs(request, { batchId: "batch/123" }));

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      "https://backend.example/novari/api/claim/send/batch%2F123/status",
      {
        headers: { Cookie: cookie, "x-school-org-id": "school.org" },
        signal: request.signal,
      },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(progress);
  });

  it("returns 404 without contacting the backend when the batch ID is missing", async () => {
    const request = new Request(proxyUrl);

    await expect(loader(routeArgs(request))).resolves.toMatchObject({ status: 404 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("preserves the backend error status and body", async () => {
    const request = new Request(`${proxyUrl}/missing`);
    const error = { message: "Batch not found" };
    fetchMock.mockResolvedValueOnce(Response.json(error, { status: 404 }));

    const response = await loader(routeArgs(request, { batchId: "missing" }));

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual(error);
  });

  it("uses the batch cookie to check status and expires it on a backend 404", async () => {
    const batchCookie = await claimBatchCookie.serialize({
      id: "expired-batch",
      organisationNumber: "batch-school.org",
    });
    const request = new Request(proxyUrl, {
      headers: { Cookie: `${cookie}; ${batchCookie.split(";")[0]}` },
    });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));

    const response = await loader(routeArgs(request));

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      "https://backend.example/novari/api/claim/send/expired-batch/status",
      {
        headers: {
          Cookie: request.headers.get("Cookie"),
          "x-school-org-id": "batch-school.org",
        },
        signal: request.signal,
      },
    );
    expect(response.status).toBe(404);
    expect(response.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });
});
