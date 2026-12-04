// @ts-check
import { appRoot } from "@prisma/composer";
import panel from "./service.mjs";

export default appRoot("3x-ui", ({ provision }) => {
  provision(panel);
});
