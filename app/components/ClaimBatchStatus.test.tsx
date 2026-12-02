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

async function renderBatchPage(path: "/send" | "/historikk") {
  const router = createMemoryRouter(
    [{
      path,
      element: (
        <ClaimBatchProvider>
          {path === "/send" ? <SendPage /> : <ClaimBatchStatus />}
        </ClaimBatchProvider>
      ),
    }],
    { initialEntries: [`/novari${path}`], basename: "/novari" },
  );

  return act(async () => render(<RouterProvider router={router} />));
}

it.each(["/send", "/historikk"] as const)("hides the status box on %s when the batch completes", async (path) => {
  vi.useFakeTimers();
  const fetchMock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ status: "RUNNING", total: 2, sent: 1, failed: 0 }))
    .mockResolvedValueOnce(Response.json({ status: "COMPLETED", total: 2, sent: 2, failed: 0 }));
  vi.stubGlobal("fetch", fetchMock);

  const { container } = await renderBatchPage(path);

  expect(screen.getByText("1 av 2 sendt · 0 feilet")).toBeTruthy();
  const sendButton = screen.queryByRole<HTMLButtonElement>("button", {
    name: "Send ordre til fakturering",
  });

  await act(() => vi.advanceTimersByTimeAsync(10_000));

  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect([...container.children]).toEqual(sendButton ? [sendButton] : []);
  if (sendButton) expect(sendButton.disabled).toBe(false);
});

it.each(["RUNNING", "COMPLETED_WITH_ERRORS"])("clears the %s status after a 404", async (status) => {
  vi.useFakeTimers();
  const fetchMock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({
      status, total: 2, sent: 1, failed: status === "RUNNING" ? 0 : 1,
    }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetchMock);

  await renderBatchPage("/send");

  expect(screen.getByRole("heading", { name: "Status for sending" })).toBeTruthy();
  const sendButton = screen.getByRole<HTMLButtonElement>("button", {
    name: "Send ordre til fakturering",
  });
  expect(sendButton.disabled).toBe(status === "RUNNING");

  await act(() => vi.advanceTimersByTimeAsync(status === "RUNNING" ? 10_000 : 60_000));

  expect(screen.queryByRole("heading", { name: "Status for sending" })).toBeNull();
  expect(sendButton.disabled).toBe(false);
  await act(() => vi.advanceTimersByTimeAsync(60_000));
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    "/novari/_claim/send",
    "/novari/_claim/send",
  ]);
});
