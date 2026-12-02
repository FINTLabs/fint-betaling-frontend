import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { ClaimBatchProvider, ClaimBatchStatus, useClaimBatch } from "./ClaimBatchStatus";

function SendPage() {
  const { locked } = useClaimBatch();

  return (
    <>
      <ClaimBatchStatus showInitialCheck />
      <button disabled={locked}>Send ordre til fakturering</button>
    </>
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(["RUNNING", "COMPLETED"])("clears the %s status after a 404", async (status) => {
  vi.useFakeTimers();
  const fetchMock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ status, total: 2, sent: 1, failed: 0 }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetchMock);

  const router = createMemoryRouter(
    [{
      path: "/send",
      element: (
        <ClaimBatchProvider>
          <SendPage />
        </ClaimBatchProvider>
      ),
    }],
    { initialEntries: ["/novari/send"], basename: "/novari" },
  );

  await act(async () => {
    render(<RouterProvider router={router} />);
  });

  expect(screen.getByText("1 av 2 sendt · 0 feilet")).toBeTruthy();
  const sendButton = screen.getByRole<HTMLButtonElement>("button", {
    name: "Send ordre til fakturering",
  });
  expect(sendButton.disabled).toBe(status === "RUNNING");

  await act(() => vi.advanceTimersByTimeAsync(status === "RUNNING" ? 10_000 : 60_000));

  expect(screen.queryByRole("heading", { name: "Status for fakturering" })).toBeNull();
  expect(sendButton.disabled).toBe(false);
  await act(() => vi.advanceTimersByTimeAsync(60_000));
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    "/novari/_claim/send",
    "/novari/_claim/send",
  ]);
});
