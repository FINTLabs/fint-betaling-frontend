import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import CustomError from "./CustomError";
import { CustomErrorLayout } from "./CustomErrorLayout";

afterEach(() => {
  vi.unstubAllEnvs();
});

it.each([
  ["/", "/historikk"],
  ["/afk/", "/afk/historikk"],
])("uses the deployment base %s for the error page links and logo", (basename, pathname) => {
  vi.stubEnv("BASE_URL", basename);

  render(
    <MemoryRouter basename={basename} initialEntries={[pathname]}>
      <CustomErrorLayout>
        <CustomError />
      </CustomErrorLayout>
    </MemoryRouter>,
  );

  expect(
    screen.getByRole("link", { name: "Gå til Dashboard" }).getAttribute("href"),
  ).toBe(basename);
  expect(screen.getByRole("img", { name: "Novari Logo" }).getAttribute("src"))
    .toBe(`${basename}logo_new.png`);
});
