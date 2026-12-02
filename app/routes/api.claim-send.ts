import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { getDashboardOrganizationNumber } from "~/utils/dashboardOrganization.server";
import { getRequestCookieHeaders } from "~/utils/requestCookie.server";
import {claimBatchCookie, readClaimBatch} from "~/utils/claimBatchCookie.server";

function backendUrl(path: string) {
    const base = import.meta.env.VITE_API_URL.replace(/\/+$/, "");
    return `${base}/api/claim/send${path}`;
}

export async function action({ request, params }: ActionFunctionArgs) {
    if (request.method !== "POST" || params.batchId) {
        return new Response(null, { status: 405 });
    }

    const orders: unknown = await request.json().catch(() => null);
    if (
        !Array.isArray(orders) ||
        orders.length === 0 ||
        !orders.every((id) => typeof id === "string" && id.trim())
    ) {
        return new Response(null, { status: 400 });
    }

    const schoolOrgId = await getDashboardOrganizationNumber(request);

    const response = await fetch(backendUrl(""), {
        method: "POST",
        headers: {
            ...getRequestCookieHeaders(request),
            "Content-Type": "application/json",
            "x-school-org-id": schoolOrgId,
            "x-org-id": "fintlabs.no",
        },
        body: JSON.stringify(orders),
        signal: request.signal,
    });

    const batchId =
        response.status === 201
            ? response.headers.get("batchid")
            : response.status === 202
                ? (await response.clone().json().catch(() => null))?.batchId
                : null;

    if (typeof batchId === "string" && batchId) {
        return Response.json({ batchId }, {
            status: 202,
            headers: {
                "Cache-Control": "no-store",
                "Set-Cookie": await claimBatchCookie.serialize({
                    id: batchId,
                    organisationNumber: schoolOrgId,
                }),
            },
        });
    }

    return response;
}

export async function loader({ request, params }: LoaderFunctionArgs) {
    const batch = await readClaimBatch(request);
    const batchId = params.batchId ?? batch?.id;
    const headers = new Headers({ "Cache-Control": "no-store" });

    if (!batchId) {
        return new Response(null, { status: 404, headers });
    }

    const trackedBatch = batch?.id === batchId ? batch : null;
    const schoolOrgId =
        trackedBatch?.organisationNumber ??
        await getDashboardOrganizationNumber(request);

    console.log("CHECKING STATUS WITH BATCH ID: ", batchId);

    const response = await fetch(
        backendUrl(`/${encodeURIComponent(batchId)}/status`),
        {
            headers: {
                ...getRequestCookieHeaders(request),
                "x-school-org-id": schoolOrgId,
            },
            signal: request.signal,
        },
    );

    if (response.status === 404 && trackedBatch) {
        headers.set("Set-Cookie", await claimBatchCookie.serialize("", { maxAge: 0 }));
    }

    if (response.ok && response.body) {
        const { status, total, completed, sent, failed } = await response.json();

        return Response.json(
            { status, total, sent: completed ?? sent, failed },
            { status: response.status, headers },
        );
    }

    const contentType = response.headers.get("Content-Type");
    if (contentType) headers.set("Content-Type", contentType);

    return new Response(response.body, { status: response.status, headers });
}
