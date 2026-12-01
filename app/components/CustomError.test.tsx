import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it } from "vitest";
import CustomError from "./CustomError";

it.each([
  ["/", "/historikk"],
  ["/afk/", "/afk/historikk"],
])("links from the error page to the dashboard at %s", (basename, pathname) => {
  render(
    <MemoryRouter basename={basename} initialEntries={[pathname]}>
      <CustomError />
    </MemoryRouter>,
  );

  expect(
    screen.getByRole("link", { name: "Gå til Dashboard" }).getAttribute("href"),
  ).toBe(basename);
});
