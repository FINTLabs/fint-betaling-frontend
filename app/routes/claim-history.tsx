import {Box, HGrid, HStack, Loader, Search, Spacer, VStack} from "@navikt/ds-react";
import React, {useEffect, useMemo, useState} from "react";
import type {IClaim} from "~/types/claim";
import {PageHeader} from "~/components/PageHeader";
import {ClaimHistoryFilters} from "~/components/claim-history/ClaimHistoryFilters";
import {ClaimHistoryActions} from "~/components/claim-history/ClaimHistoryActions";
import {ClaimHistoryTable} from "~/components/claim-history/ClaimHistoryTable";
import {
  type ActionFunction,
  useFetcher,
  useHref,
  useNavigation,
  useRouteLoaderData,
  useSearchParams,
} from "react-router";
import {selectOrgCookie} from "~/utils/cookie";
import ClaimApi from "~/api/ClaimApi";
import MeApi from "~/api/MeApi";
import {SelectAndPaging} from "~/components/SelectAndPaging";

import type { loader as rootLoader } from "~/root";
import type { loader as ordersLoader } from "./api.claim-history";
import {ClaimBatchStatus, useClaimBatch} from "~/components/ClaimBatchStatus";

const emptyClaims: IClaim[] = [];

export const action: ActionFunction = async ({ request }) => {
  const formData = await request.formData();
  const actionType = formData.get("actionType") as string;
  const inputSelectedClaimIds = formData.get("selectedClaims") as string;
  const selectedClaimIds = JSON.parse(inputSelectedClaimIds) as string[];
  const cookieHeader = request.headers.get("Cookie");
  const cookieOrgNumber = await selectOrgCookie.parse(cookieHeader);
  const user = await MeApi.fetchMe(request);
  const selectedOrg =
      cookieOrgNumber ?? user.organisationUnits[0]?.organisationNumber;

  if (!selectedOrg) {
    return {
      success: false,
      message: "Ingen organisasjon valgt",
      variant: "error",
    };
  }

  let response;

  switch (actionType) {
    case "DOWNLOAD_SELECTED":

      response = {
        success: true,
        message: `${selectedClaimIds.length} ordre slettet`,
        variant: "success",
      };

      break;
    case "SEND_TO_FACTORING":
      response = ClaimApi.sendClaimsToSystem(
          request,
          selectedOrg,
          inputSelectedClaimIds,
      );
      break;
    default:
      response = {
        success: false,
        message: `Ukjent handlingstype: '${actionType}'`,
        variant: "error",
      };
  }

  return response;
};

export default function ClaimHistory() {
  const rootData = useRouteLoaderData<typeof rootLoader>("root");
  const organisationNumber = rootData?.selectedOrganization?.organisationNumber ?? "";
  const organisationUnits = rootData?.user.organisationUnits ?? [];
  const [searchParams, setSearchParams] = useSearchParams();
  const periodSelection = searchParams.get("periodSelection") || "WEEK";
  const schoolSelection = searchParams.get("schoolSelection") || organisationNumber;
  const statusSelection = searchParams.get("status") || "";
  const search = new URLSearchParams({
    periodSelection,
    schoolSelection,
    status: statusSelection,
  }).toString();

  const navigation = useNavigation();
  const historyPath = useHref(".");
  const fetcher = useFetcher();
  const { data, load, state } = useFetcher<typeof ordersLoader>();
  const { progress } = useClaimBatch();
  const isBatchRunning = progress?.status === "RUNNING";

  useEffect(() => {
    if (organisationNumber) {
      void load(`/_history/orders?${search}`);
    }
  }, [load, organisationNumber, search]);

  const currentData =
    data?.organisationNumber === organisationNumber && data?.search === search
      ? data
      : undefined;
  const loading =
    navigation.location?.pathname === historyPath ||
    Boolean(organisationNumber &&
      (state !== "idle" || !currentData || fetcher.state === "loading"));
  const failed = currentData?.claimHistory === null;
  const claimHistory = currentData?.claimHistory ?? emptyClaims;

  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(100);
  const [orderIdSearch, setOrderIdSearch] = useState("");
  const [customerClassSearch, setCustomerClassSearch] = useState("");

  const filteredClaimHistory = useMemo(() => {
    const orderQuery = orderIdSearch.trim();
    const classQuery = customerClassSearch.trim().toLocaleLowerCase("nb-NO");

    return claimHistory.filter(
        (order) =>
            String(order.orderNumber).includes(orderQuery) &&
            (order.customerClass ?? "")
                .toLocaleLowerCase("nb-NO")
                .includes(classQuery),
    );
  }, [claimHistory, orderIdSearch, customerClassSearch]);

  useEffect(() => {
    setPage(1);
    setSelectedOrderIds([]);
  }, [claimHistory, orderIdSearch, customerClassSearch]);

  // SelectAndPaging
  const totalPages = Math.ceil(filteredClaimHistory.length / rowsPerPage);
  const paginatedOrders = useMemo(() => {
    const startIndex = (page - 1) * rowsPerPage;
    return filteredClaimHistory.slice(startIndex, startIndex + rowsPerPage);
  }, [filteredClaimHistory, page, rowsPerPage]);

  // Get selectable orders (only SEND_ERROR, STORED, ACCEPT_ERROR)
  const selectableOrders = useMemo(() => {
    return paginatedOrders.filter(
      (order) =>
        order.claimStatus === "SEND_ERROR" ||
        order.claimStatus === "STORED" ||
        order.claimStatus === "ACCEPT_ERROR",
    );
  }, [paginatedOrders]);

  const allSelected =
    selectableOrders.length > 0 &&
    selectedOrderIds.length === selectableOrders.length;
  const someSelected =
    selectedOrderIds.length > 0 &&
    selectedOrderIds.length < selectableOrders.length;

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedOrderIds(
        selectableOrders.map((order) => order.orderNumber.toString()),
      );
    } else {
      setSelectedOrderIds([]);
    }
  };

  const handleSelectOrder = (orderId: string, checked: boolean) => {
    if (checked) {
      setSelectedOrderIds((prev) => [...prev, orderId]);
    } else {
      setSelectedOrderIds((prev) => prev.filter((id) => id !== orderId));
    }
  };

  const handleResend = () => {
    const formData = new FormData();
    formData.append("actionType", "SEND_TO_FACTORING");
    formData.append("selectedClaims", JSON.stringify(selectedOrderIds));
    fetcher.submit(formData, {
      method: "post",
    });
    setSelectedOrderIds([]);
  };

  const handleDateFilterChange = (value: string) => {
    setSearchParams((prev) => {
      prev.set("periodSelection", value);
      return prev;
    });
  };

  const handleStatusFilterChange = (value: string) => {
    if (value === "all") {
      setSearchParams((prev) => {
        prev.delete("status");
        return prev;
      });
      return;
    }
    setSearchParams((prev) => {
      prev.set("status", value);
      return prev;
    });
  };

  const handleSchoolSelectionChange = (value: string) => {
    setSearchParams((prev) => {
      prev.set("schoolSelection", value);
      return prev;
    });
  };

  console.log("ALL CLAIMS", claimHistory[0])
  return (
    <VStack gap="space-6">
      <PageHeader
        title="Ordre historikk"
        description="Filtrer på dato, status eller skole i feltene under. "
      />

      <ClaimBatchStatus />

      <HStack gap="space-4" wrap align="end">
        <ClaimHistoryFilters
          dateFilter={periodSelection}
          statusFilter={statusSelection}
          schoolSelection={schoolSelection}
          organisationUnits={organisationUnits}
          onDateFilterChange={handleDateFilterChange}
          onStatusFilterChange={handleStatusFilterChange}
          onSchoolSelectionChange={handleSchoolSelectionChange}
        />
        <Spacer />
        {!loading && !failed && (
          <ClaimHistoryActions
            selectedCount={selectedOrderIds.length}
            onResend={handleResend}
            claims={filteredClaimHistory}
            isBatchRunning={isBatchRunning}
          />
        )}
      </HStack>

      <Box paddingBlock={"space-16"}>
        <form role="search" onSubmit={(e) => e.preventDefault()}>
          <HGrid columns="repeat(auto-fit, minmax(min(100%, 14rem), 1fr))"
                 gap="space-16"
                 align="end"
                 style={{ maxWidth: "44rem" }}>
          <Search
              label="Søk på gruppenavn"
              variant="secondary"
              size="small"
              value={customerClassSearch}
              onChange={setCustomerClassSearch}
              placeholder="Søk på gruppenavn"
          />
          <Search
            label="Søk på ordrenummer"
            variant="secondary"
            size="small"
            value={orderIdSearch}
            onChange={setOrderIdSearch}
            placeholder="Søk på ordrenummer"
            // htmlSize={20}
          /></HGrid>
        </form>
      </Box>

      {loading ? (
        <HStack gap="space-8" align="center" role="status">
          <Loader size="small" aria-hidden="true" />
          <span>Henter ordrehistorikk …</span>
        </HStack>
      ) : failed ? (
        <p role="alert">Kunne ikke hente ordrehistorikk.</p>
      ) : (
        <>
          <ClaimHistoryTable
            claims={paginatedOrders}
            selectedClaimIds={selectedOrderIds}
            onSelectAll={handleSelectAll}
            onSelectClaim={handleSelectOrder}
            allSelected={allSelected}
            someSelected={someSelected}
            isBatchRunning={isBatchRunning}
            emptyMessage={
              claimHistory.length === 0
                  ? "Ingen ordrer funnet"
                  : "Ingen ordrer matcher søket"
            }
          />

          {filteredClaimHistory.length > 0 && (
            <SelectAndPaging
              page={page}
              totalPages={totalPages}
              rowsPerPage={rowsPerPage}
              totalOrders={filteredClaimHistory.length}
              onPageChange={setPage}
              onRowsPerPageChange={setRowsPerPage}
            />
          )}
        </>
      )}
    </VStack>
  );
}

