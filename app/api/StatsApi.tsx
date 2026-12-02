import { NovariApiManager } from "novari-frontend-components";
import { getRequestCookieHeaders } from "~/utils/requestCookie.server";

const apiManager = new NovariApiManager({
    baseUrl: import.meta.env.VITE_API_URL ?? "",
});

export default class StatsApi {
    static getCountByStatus(
        request: Request,
        organisationNumber: string,
        statuses: readonly string[],
    ) {
        const status = statuses.map(encodeURIComponent).join(",");

        return apiManager.call<number>({
            method: "GET",
            endpoint: `/api/claim/count/by-status/${status}`,
            functionName: "getCountByStatus",
            customErrorMessage: "Kunne ikke hente antall ordrer.",
            customSuccessMessage: "Antall ordrer hentet.",
            additionalHeaders: {
                ...getRequestCookieHeaders(request),
                "x-school-org-id": organisationNumber,
            },
        });
    }
}