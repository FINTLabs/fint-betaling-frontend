import { createCookie } from "react-router";

export const claimBatchCookie = createCookie("claim-send-batch", {
    httpOnly: true,
    secure: import.meta.env.PROD,
    sameSite: "lax",
    path: import.meta.env.BASE_URL,
    maxAge: 24 * 60 * 60,
});

export async function readClaimBatch(request: Request) {
    const batch = await claimBatchCookie.parse(request.headers.get("Cookie"));

    if (typeof batch?.id !== "string" || typeof batch?.organisationNumber !== "string") {
        return null;
    }

    return { id: batch.id, organisationNumber: batch.organisationNumber };
}