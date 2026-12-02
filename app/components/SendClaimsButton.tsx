import { BodyShort, Button, Dialog, ProgressBar, VStack } from "@navikt/ds-react";
import { useEffect, useRef, useState } from "react";
import { useHref, useRevalidator } from "react-router";

type Progress = {
    status:
        | "QUEUED"
        | "RUNNING"
        | "COMPLETED"
        | "COMPLETED_WITH_ERRORS"
        | "FAILED";
    total: number;
    sent: number;
    failed: number;
};

const pollInterval = 10_000;
const trackingTimeout = 5 * 60_000;

export function SendClaimsButton({
                                     orderNumbers,
                                     onAccepted,
                                 }: {
    orderNumbers: string[];
    onAccepted: () => void;
}) {
    const sendUrl = useHref("/_claim/send");
    const { revalidate } = useRevalidator();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [batchId, setBatchId] = useState<string>();
    const [progress, setProgress] = useState<Progress>();
    const [error, setError] = useState<string>();
    const activeRequest = useRef<AbortController | null>(null);

    useEffect(() => () => activeRequest.current?.abort(), []);

    async function run(track: (signal: AbortSignal) => Promise<void>, message: string) {
        if (activeRequest.current) return;

        const controller = new AbortController();
        activeRequest.current = controller;
        setOpen(true);
        setBusy(true);
        setError(undefined);

        try {
            await track(controller.signal);
        } catch {
            if (!controller.signal.aborted) setError(message);
        } finally {
            activeRequest.current = null;
            if (!controller.signal.aborted) setBusy(false);
        }
    }

    async function trackBatch(id: string, signal: AbortSignal) {
        const deadline = Date.now() + trackingTimeout;

        while (!signal.aborted && Date.now() < deadline) {
            const response = await fetch(`${sendUrl}/${encodeURIComponent(id)}`, {
                cache: "no-store",
                signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
            });

            if (!response.ok) throw new Error("Progress unavailable");

            const current: Progress = await response.json();
            if (signal.aborted) return;
            setProgress(current);

            if (current.status !== "QUEUED" && current.status !== "RUNNING") {
                void revalidate();
                return;
            }

            await new Promise<void>((resolve) => setTimeout(resolve, pollInterval));
        }

        if (!signal.aborted) throw new Error("Tracking timed out");
    }

    function startSend() {
        setBatchId(undefined);
        setProgress(undefined);

        void run(async (signal) => {
            const response = await fetch(sendUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(orderNumbers),
                signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
            });

            if (response.status !== 202) throw new Error("Send not confirmed");

            const accepted: { batchId: string } = await response.json();
            if (!accepted.batchId) throw new Error("Missing batch ID");

            setBatchId(accepted.batchId);
            onAccepted();

            try {
                await trackBatch(accepted.batchId, signal);
            } catch {
                if (!signal.aborted) {
                    setError("Sendingen er startet. Kunne ikke hente status.");
                }
            }
        }, "Kunne ikke bekrefte sendingen. Sjekk ordrestatus før du prøver igjen.");
    }

    return (
        <>
            <Button
                variant="secondary"
                size="small"
                disabled={orderNumbers.length === 0 || busy}
                onClick={startSend}
            >
                Send ordre til fakturering
            </Button>

            <Dialog
                open={open}
                onOpenChange={(nextOpen) => {
                    if (!busy) setOpen(nextOpen);
                }}
            >
                <Dialog.Popup modal closeOnOutsideClick={false} width="small">
                    <Dialog.Header withClosebutton={!busy}>
                        <Dialog.Title>Sender ordrer til fakturering</Dialog.Title>
                    </Dialog.Header>

                    <Dialog.Body>
                        <VStack gap="space-12">
                            <ProgressBar
                                size="medium"
                                aria-label="Behandlede ordrer"
                                value={progress ? progress.sent + progress.failed : undefined}
                                valueMax={progress ? Math.max(1, progress.total) : undefined}
                            />
                            <BodyShort role="status">
                                {progress
                                    ? `${progress.sent} av ${progress.total} sendt · ${progress.failed} feilet`
                                    : "Venter på status fra fakturering."}
                            </BodyShort>

                            {progress?.status === "FAILED" && (
                                <BodyShort role="alert">Sendingen stoppet før alle ordrene ble behandlet.</BodyShort>
                            )}

                            {error && <BodyShort role="alert">{error}</BodyShort>}
                        </VStack>
                    </Dialog.Body>

                    {!busy && (
                        <Dialog.Footer>
                            {error && batchId && (
                                <Button onClick={() => void run(
                                    (signal) => trackBatch(batchId, signal),
                                    "Kunne ikke hente status. Prøv igjen.",
                                )}>
                                    Sjekk status igjen
                                </Button>
                            )}
                            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy} size={"small"}>
                                Lukk
                            </Button>
                        </Dialog.Footer>
                    )}
                </Dialog.Popup>
            </Dialog>
        </>
    );
}