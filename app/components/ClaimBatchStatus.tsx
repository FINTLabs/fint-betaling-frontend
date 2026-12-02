import { BodyShort, Box, Heading, ProgressBar, VStack } from "@navikt/ds-react";
import {
    createContext,
    useContext,
    useEffect,
    useEffectEvent,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { useHref, useMatch, useRevalidator } from "react-router";

type Progress = {
    status: "QUEUED" | "RUNNING" | "COMPLETED" | "COMPLETED_WITH_ERRORS" | "FAILED";
    total: number;
    sent: number;
    failed: number;
};

function isRunning(progress: Progress | null | undefined) {
    return progress?.status === "QUEUED" || progress?.status === "RUNNING";
}

function useBatchState() {
    const url = useHref("/_claim/send");
    const onSendPage = useMatch("/send") !== null;
    const onHistoryPage = useMatch("/historikk") !== null;
    const { revalidate } = useRevalidator();

    // undefined means the first status check is pending. null means no batch.
    const [progress, setProgress] = useState<Progress | null>();
    const [sending, setSending] = useState(false);
    const [statusError, setStatusError] = useState(false);
    const [sendError, setSendError] = useState(false);
    const requestInFlight = useRef(false);
    const wasRunning = useRef(false);

    const refreshOrders = useEffectEvent(() => {
        void revalidate();
    });

    useEffect(() => {
        if ((!onSendPage && !onHistoryPage) || sending) return;

        const controller = new AbortController();
        let timer: number | undefined;

        async function poll() {
            let delay = 10_000;

            try {
                const response = await fetch(url, {
                    cache: "no-store",
                    signal: AbortSignal.any([
                        controller.signal,
                        AbortSignal.timeout(15_000),
                    ]),
                });

                if (controller.signal.aborted) return;

                if (response.status === 404) {
                    const shouldRefresh = wasRunning.current;
                    wasRunning.current = false;
                    setProgress(null);
                    setStatusError(false);
                    if (shouldRefresh) refreshOrders();
                    return;
                }

                if (!response.ok) throw new Error("Batch status unavailable");

                const current: Progress = await response.json();
                if (controller.signal.aborted) return;

                const running = isRunning(current);
                const shouldRefresh = wasRunning.current && !running;
                wasRunning.current = running;
                setProgress(current);
                setStatusError(false);

                if (shouldRefresh) refreshOrders();
                if (!running) delay = 60_000;
            } catch {
                if (controller.signal.aborted) return;
                setStatusError(true);
            }

            timer = window.setTimeout(() => void poll(), delay);
        }

        void poll();

        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [onSendPage, onHistoryPage, sending, url]);

    const checking = progress === undefined;
    const locked = checking || sending || isRunning(progress) || statusError;

    async function send(orderNumbers: string[]) {
        if (locked || requestInFlight.current || orderNumbers.length === 0) return false;

        requestInFlight.current = true;
        setSending(true);
        setSendError(false);

        try {
            const response = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(orderNumbers),
            });

            if (response.status !== 202) throw new Error("Send not confirmed");

            const accepted = await response.json();
            if (typeof accepted?.batchId !== "string" || !accepted.batchId) {
                throw new Error("Missing batch ID");
            }

            setProgress(undefined);
            wasRunning.current = true;
            return true;
        } catch {
            setSendError(true);
            return false;
        } finally {
            requestInFlight.current = false;
            setSending(false);
        }
    }

    return { checking, sending, progress, statusError, sendError, locked, send };
}

const BatchContext = createContext<ReturnType<typeof useBatchState> | null>(null);

export function ClaimBatchProvider({ children }: { children: ReactNode }) {
    const batch = useBatchState();
    return <BatchContext.Provider value={batch}>{children}</BatchContext.Provider>;
}

export function useClaimBatch() {
    const batch = useContext(BatchContext);
    if (!batch) throw new Error("ClaimBatchProvider is missing");
    return batch;
}

export function ClaimBatchStatus({ showInitialCheck = false }: {
    showInitialCheck?: boolean;
}) {
    const { checking, sending, progress, statusError } = useClaimBatch();
    if (progress?.status === "COMPLETED") {
        return null;
    }

    if (!sending && !progress && !statusError && !(showInitialCheck && checking)) {
        return null;
    }

    return (
        <Box
            background="neutral-soft"
            borderColor="brand-blue"
            padding="space-16"
            marginBlock="space-8"
            marginInline="space-128"
            borderWidth="2"
            borderRadius="12"
        >

        <VStack gap="space-8">
            <Heading level="1" size="small">Status for sending</Heading>

            {(sending || progress) && (
                <ProgressBar
                    size="medium"
                    aria-label="Behandlede ordrer"
                    value={!sending && progress ? progress.sent + progress.failed : undefined}
                    valueMax={!sending && progress ? Math.max(1, progress.total) : undefined}
                />
            )}

            <BodyShort role="status">
                {sending
                    ? "Starter sending til fakturering …"
                    : progress
                        ? `${progress.sent} av ${progress.total} sendt · ${progress.failed} feilet`
                        : statusError
                            ? "Kunne ikke hente status fra fakturering. Prøver igjen."
                            : "Sjekker om ordrer sendes til fakturering …"}
            </BodyShort>

            {statusError && progress && (
                <BodyShort role="alert">Kunne ikke oppdatere status. Prøver igjen.</BodyShort>
            )}
            {!sending && progress?.status === "FAILED" && (
                <BodyShort role="alert">
                    Sendingen stoppet før alle ordrene ble behandlet.
                </BodyShort>
            )}
        </VStack>
        </Box>
    );
}