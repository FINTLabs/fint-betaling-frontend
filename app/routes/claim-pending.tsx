import {
  BodyShort,
  Box,
  Button,
  HStack, Pagination,
  TextField,
  VStack,
} from "@navikt/ds-react";
import React, { useMemo, useState } from "react";
import type { IClaim } from "~/types/claim";
import { PageHeader } from "~/components/PageHeader";
import {
  type ActionFunction,
  type LoaderFunctionArgs,
  useFetcher,
  useLoaderData,
} from "react-router";
import { selectOrgCookie } from "~/utils/cookie";
import MeApi from "~/api/MeApi";
import ClaimApi from "~/api/ClaimApi";
import { ClaimHistoryTable } from "~/components/claim-history/ClaimHistoryTable";
import {
  NovariConfirmAction,
  NovariToaster,
  useAlerts,
} from "novari-frontend-components";
import { ClaimBatchStatus, useClaimBatch } from "~/components/ClaimBatchStatus";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const cookieHeader = request.headers.get("Cookie");
  const cookieOrgNumber = await selectOrgCookie.parse(cookieHeader);
  const user = await MeApi.fetchMe(request);

  const organisationNumber =
    cookieOrgNumber ?? user.organisationUnits[0]?.organisationNumber;
  if (!organisationNumber) {
    return { pendingClaims: [], user };
  }

  const [pendingResponse] = await Promise.all([
    ClaimApi.getClaims(request, organisationNumber, "STORED"),
  ]);

  if (pendingResponse.success && pendingResponse.data) {
    return {
      pendingClaims: pendingResponse.data,
    };
  }

  return {
    pendingClaims: [],
    user,
  };
};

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

  let errors: number = 0;
  let response;

  switch (actionType) {
    case "DELETE_CLAIMS":
      for (const claimId of selectedClaimIds) {
        response = await ClaimApi.cancelClaim(request, selectedOrg, claimId);
        if (!response.success) {
          errors++;
        }
      }
      if (errors > 0) {
        response = {
          success: false,
          message: `${errors} ordre ikke slettet`,
          variant: "error",
        };
      } else {
        response = {
          success: true,
          message: `${selectedClaimIds.length} ordre slettet`,
          variant: "success",
        };
      }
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

export default function ClaimPending() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedClaimIds, setSelectedClaimIds] = useState<string[]>([]);
  const fetcher = useFetcher();
  const actionData = fetcher.data;
  const { alertState } = useAlerts<IClaim>([], actionData, fetcher.state);
  const { locked, send, sendError, progress } = useClaimBatch();
  const disableStoredSelection = progress?.status === "RUNNING";
  const [page, setPage] = useState(1);
  const rowsPerPage = 50;

  const { pendingClaims } = useLoaderData<{
    pendingClaims: IClaim[];
  }>();

  const filteredClaims = useMemo(() => {
    const query = searchQuery.trim();

    return pendingClaims
        .filter((claim) => String(claim.orderNumber).includes(query))
        .sort((a, b) => b.createdDate.localeCompare(a.createdDate));
  }, [pendingClaims, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredClaims.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * rowsPerPage;
  const pageClaims = filteredClaims.slice(startIndex, startIndex + rowsPerPage);

  const filteredClaimIds = filteredClaims.map((claim) =>
      String(claim.orderNumber),
  );
  const selectedIds = new Set(selectedClaimIds);
  const selectedCount = filteredClaimIds.filter((id) => selectedIds.has(id)).length;

  const allSelected =
      filteredClaimIds.length > 0 && selectedCount === filteredClaimIds.length;
  const someSelected = selectedCount > 0 && !allSelected;

  const handleSelectAll = (checked: boolean) => {
    setSelectedClaimIds(checked ? filteredClaimIds : []);
  };

  // const allSelected =
  //   filteredClaims.length > 0 &&
  //   selectedClaimIds.length === filteredClaims.length;
  // const someSelected =
  //   selectedClaimIds.length > 0 &&
  //   selectedClaimIds.length < filteredClaims.length;

  // const handleSelectAll = (checked: boolean) => {
  //   if (checked) {
  //     setSelectedClaimIds(filteredClaims.map((c) => c.orderNumber.toString()));
  //   } else {
  //     setSelectedClaimIds([]);
  //   }
  // };

  const handleSelectClaim = (claimId: string, checked: boolean) => {
    if (checked) {
      setSelectedClaimIds((prev) => [...prev, claimId]);
    } else {
      setSelectedClaimIds((prev) => prev.filter((id) => id !== claimId));
    }
  };

  const handleDeleteSelected = async () => {
    const formData = new FormData();
    formData.append("actionType", "DELETE_CLAIMS");
    formData.append("selectedClaims", JSON.stringify(selectedClaimIds));
    fetcher.submit(formData, {
      method: "post",
    });
    setSelectedClaimIds([]);
  };

  async function handleSend() {
    if (await send(selectedClaimIds)) {
      setSelectedClaimIds([]);
    }
  }
  return (
    <VStack gap="space-20">
      <NovariToaster items={alertState} position={"top-right"} />
      <PageHeader
        title="Ordre som ikke er sendt til fakturering"
        description={
          "Søk på ordrenummer i feltet under. Oversikten viser kun ordrer du har opprettet."
        }
      />

      <ClaimBatchStatus showInitialCheck />

      {sendError && (
        <BodyShort role="alert">
          Kunne ikke bekrefte sendingen. Sjekk ordrestatus før du prøver igjen.
        </BodyShort>
      )}

      <VStack gap="space-20">
        <HStack gap="space-4" wrap align="end">
          <Box style={{ flex: 1, minWidth: "250px" }}>
            <TextField
              label="Søk etter ordrenummer"
              size="small"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setPage(1);
                setSelectedClaimIds([]);
              }}              placeholder="Søk etter ordrenummer"
            />
          </Box>
          <Button
            variant="secondary"
            size="small"
            disabled={locked || selectedClaimIds.length === 0}
            onClick={() => void handleSend()}
          >
            Send ordre til fakturering
          </Button>
        </HStack>
        <BodyShort size="small" role="status">
          {selectedClaimIds.length > 0
              ? `${selectedClaimIds.length} ${selectedClaimIds.length === 1 ? "ordre valgt" : "ordrer valgt"}`
              : null}
        </BodyShort>
        <ClaimHistoryTable
          claims={pageClaims}
          selectedClaimIds={selectedClaimIds}
          onSelectAll={handleSelectAll}
          onSelectClaim={handleSelectClaim}
          allSelected={allSelected}
          someSelected={someSelected}
          isBatchRunning={disableStoredSelection}
          emptyMessage={
            pageClaims.length === 0
              ? "Ingen Ordrer funnet"
              : "Ingen Ordrer tilgjengelig"
          }
        />

        {totalPages > 1 && (
            <Pagination
                page={currentPage}
                count={totalPages}
                onPageChange={setPage}
                size="small"
                srHeading={{ tag: "h2", text: "Sidenavigering for ordrer" }}
            />
        )}

        <Box style={{ display: "flex", justifyContent: "flex-end" }}>
          {selectedClaimIds.length > 0 && (
            <NovariConfirmAction
              buttonText="SLETT VALGTE"
              buttonVariant="danger"
              titleText="Slett ordre"
              subTitleText={`Er du sikker på at du vil slette ${selectedClaimIds.length} element?`}
              onConfirm={() => handleDeleteSelected()}
            />
          )}
        </Box>
      </VStack>
    </VStack>
  );
}
