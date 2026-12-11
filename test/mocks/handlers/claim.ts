import { http, HttpResponse } from "msw";
import { API_URL } from "../handlers";
import claims from "../../fixtures/claims.json";
import claimsStored from "../../fixtures/claims-stored.json";
import countAcceptError from "../../fixtures/count-accept-error.json";
import countError from "../../fixtures/count-error.json";
import countSendError from "../../fixtures/count-send-error.json";
import countStored from "../../fixtures/count-stored.json";
import countUpdateError from "../../fixtures/count-update-error.json";

const countByStatus: Record<string, number> = {
  STORED: countStored,
  SEND_ERROR: countSendError,
  ACCEPT_ERROR: countAcceptError,
  UPDATE_ERROR: countUpdateError,
  ERROR: countError,
};

const sendBatches = new Map<string, { total: number; checked: boolean }>();

export const claimHandlers = [
  http.get(`${API_URL}/api/claim`, ({ request }) => {
    const status = new URL(request.url).searchParams.get("status");
    const requestedStatuses = (status ?? "")
        .split(",")
        .map((value) => value.trim().toUpperCase())
        .filter(Boolean);

    if (requestedStatuses.length === 0) {
      return HttpResponse.json(claims);
    }

    if (requestedStatuses.length === 1 && requestedStatuses[0] === "STORED") {
      return HttpResponse.json(claimsStored);
    }

    return HttpResponse.json(
        claims.filter((claim) => requestedStatuses.includes(claim.claimStatus)),
    );
  }),

  http.post(`${API_URL}/api/claim`, async ({ request }) => {
    const payload = await request.json();
    console.log("SAVE CLAIM PAYLOAD:", JSON.stringify(payload, null, 2));

    return HttpResponse.json([{ orderNumber: 3001, claimStatus: "STORED" }]);
  }),

  http.post(`${API_URL}/api/claim/send`, async ({ request }) => {
    const orders: unknown = await request.json().catch(() => null);
    if (
      !Array.isArray(orders) ||
      orders.length === 0 ||
      !orders.every((id) => typeof id === "string" && id.trim())
    ) {
      return HttpResponse.json({ message: "Select at least one order" }, { status: 400 });
    }

    const batchId = crypto.randomUUID();
    sendBatches.set(batchId, { total: orders.length, checked: false });
    return new HttpResponse(null, { status: 201, headers: { batchid: batchId } });
  }),

  http.get(`${API_URL}/api/claim/send/:batchId/status`, ({ params }) => {
    const batch = sendBatches.get(String(params.batchId));
    if (!batch) {
      return HttpResponse.json({ message: "Batch not found" }, { status: 404 });
    }

    const { total, checked } = batch;
    batch.checked = true;
    const failed = checked && total > 1 ? 1 : 0;

    const completed = checked ? total - failed : Math.floor(total / 2);
    return HttpResponse.json({
      status: checked ? "COMPLETED" : "RUNNING",
      total,
      "in progress": total - completed - failed,
      completed,
      failed,
    });
  }),

  http.delete(`${API_URL}/api/claim/order-number/:orderNumber`, ({ params }) => {
    return HttpResponse.json({
      orderNumber: params.orderNumber,
      claimStatus: "CANCELLED",
    });
  }),

  http.get(`${API_URL}/api/claim/count/by-status/:status`, ({ params }) => {
    const statuses = String(params.status ?? "").split(",");
    const total = statuses.reduce((sum, status) => sum + (countByStatus[status] ?? 0), 0);

    return HttpResponse.json(total);
  }),
];
