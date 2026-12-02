import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SendClaimsButton } from "./SendClaimsButton";

const { revalidate } = vi.hoisted(() => ({ revalidate: vi.fn() }));

vi.mock("react-router", () => ({
  useHref: (path: string) => path,
  useRevalidator: () => ({ revalidate }),
}));

const fetchMock = vi.fn<typeof fetch>();
const sendPath = "/_claim/send";
const statusPath = `${sendPath}/batch-123`;

beforeEach(() => {
  fetchMock.mockReset();
  revalidate.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function renderSendButton(onAccepted = vi.fn()) {
  render(<SendClaimsButton orderNumbers={["123"]} onAccepted={onAccepted} />);
  return screen.getByRole<HTMLButtonElement>("button", { name: "Send ordre til fakturering" });
}

describe("SendClaimsButton", () => {
  it("sends once, polls a running batch, and stops polling when the batch completes", async () => {
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(Response.json({ batchId: "batch-123" }, { status: 202 }))
      .mockResolvedValueOnce(Response.json({ status: "RUNNING", total: 1, sent: 0, failed: 0 }))
      .mockResolvedValueOnce(Response.json({ status: "COMPLETED", total: 1, sent: 1, failed: 0 }));
    const onAccepted = vi.fn();
    const button = renderSendButton(onAccepted);

    await act(async () => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    expect(button.disabled).toBe(true);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      sendPath,
      expect.objectContaining({ method: "POST", body: '["123"]' }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      statusPath,
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(screen.getByRole("status").textContent).toBe("0 av 1 sendt · 0 feilet");
    expect(onAccepted).toHaveBeenCalledTimes(1);
    expect(revalidate).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(screen.getByRole("status").textContent).toBe("1 av 1 sendt · 0 feilet");
    expect(revalidate).toHaveBeenCalledTimes(1);

    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([sendPath, statusPath, statusPath]);
  });

  it("retries an unavailable status for the same batch without resending orders", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ batchId: "batch-123" }, { status: 202 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ status: "COMPLETED", total: 1, sent: 1, failed: 0 }));
    const button = renderSendButton();

    fireEvent.click(button);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Sendingen er startet. Kunne ikke hente status.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Sjekk status igjen" }));

    expect(await screen.findByText("1 av 1 sendt · 0 feilet")).toBeTruthy();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([sendPath, statusPath, statusPath]);
  });

  it("shows an error without polling when the send is not accepted", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    const onAccepted = vi.fn();
    const button = renderSendButton(onAccepted);

    fireEvent.click(button);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Kunne ikke bekrefte sendingen. Sjekk ordrestatus før du prøver igjen.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onAccepted).not.toHaveBeenCalled();
  });
});
