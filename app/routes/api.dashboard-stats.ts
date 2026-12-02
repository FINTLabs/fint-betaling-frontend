import type { LoaderFunctionArgs } from "react-router";
import { getDashboardOrganizationNumber } from "~/utils/dashboardOrganization.server";
import StatsApi from "~/api/StatsApi";

const errorStatuses = ["SEND_ERROR", "ACCEPT_ERROR", "UPDATE_ERROR", "ERROR"];

export async function loader({ request }: LoaderFunctionArgs) {
  const organisationNumber = await getDashboardOrganizationNumber(request);

  const [paid, pending, errors] = await Promise.all([
      StatsApi.getCountByStatus(request, organisationNumber, ["PAID"]),
    StatsApi.getCountByStatus(request, organisationNumber, ["STORED"]),
    StatsApi.getCountByStatus(
        request,
        organisationNumber,
        errorStatuses,
    ),
  ]);

  if (!paid.success || !pending.success || !errors.success) {
    return { stats: null };
  }

  return {
    stats: {
      sent: paid.data ?? 0,
      pendingOrders: pending.data ?? 0,
      errorOrders: errors.data ?? 0,
    },
  };
}