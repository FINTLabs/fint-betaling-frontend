import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { getDashboardOrganizationNumber } from "~/utils/dashboardOrganization.server";
import { getRequestCookieHeaders } from "~/utils/requestCookie.server";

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

    const batchId = response.headers.get("batchid");
    if (response.status === 201 && batchId) {
        return Response.json({ batchId }, { status: 202 });
    }

    return response;
}

export async function loader({ request, params }: LoaderFunctionArgs) {
    if (!params.batchId) {
        return new Response(null, { status: 404 });
    }

    console.log("CHECKING STATUS WITH BATCH ID: ", params.batchId);

    const schoolOrgId = await getDashboardOrganizationNumber(request);
    const response = await fetch(
        backendUrl(`/${encodeURIComponent(params.batchId)}/status`),
        {
            headers: {
                ...getRequestCookieHeaders(request),
                "x-school-org-id": schoolOrgId,
            },
            signal: request.signal,
        },
    );

    const headers = {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
    };
    if (response.ok && response.body) {
        const { status, total, completed, sent, failed } = await response.json();
        return Response.json(
            { status, total, sent: completed ?? sent, failed },
            { status: response.status, headers },
        );
    }

    return new Response(response.body, {
        status: response.status,
        headers,
    });
}
