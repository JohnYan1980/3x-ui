// @ts-check
// The service declaration for the 3x-ui panel. The app's launcher (server.mjs,
// copied next to this file by the build) imports it to read the Postgres
// dependency and the reserved port, and hands both to the compiled Go panel.
import nodeBuild from "@prisma/composer/node";
import { compute, rawPostgres } from "@prisma/composer-prisma-cloud";

export default compute({
  name: "panel",
  deps: {
    // The panel's database. The Go binary receives the connection URL from
    // load() and runs its own GORM migrations against it.
    db: rawPostgres(),
  },
  build: nodeBuild({
    module: import.meta.url,
    dir: "./dist",
    entry: "./server.mjs",
    dependencies: "external",
  }),
});
