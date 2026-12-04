// @ts-check
import { appRoot } from "@prisma/composer";
import docsService from "./docs/service.mjs";

export default appRoot("3x-ui", ({ provision }) => {
  provision(docsService, { id: "docs" });
});
