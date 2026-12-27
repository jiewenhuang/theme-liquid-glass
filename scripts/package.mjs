import { promises as fs } from "node:fs";
import path from "node:path";
import { zipSync } from "fflate";
import { parse } from "yaml";
import { validateFragments } from "../packages/astro-halo/src/build/fragments.ts";
import { validateProductionFile } from "../packages/astro-halo/src/build/validator.ts";
import { pathExists, walkFiles } from "../packages/astro-halo/src/files.ts";

const files = Object.create(null);
files["theme.yaml"] = await fs.readFile("theme.yaml");
files["LICENSE"] = await fs.readFile("LICENSE");
files["screenshot.png"] = await fs.readFile("screenshot.png");
const theme = parse(files["theme.yaml"].toString("utf8"));
const name = theme?.metadata?.name;
const version = theme?.spec?.version;
for (const value of [name, version]) {
  if (
    typeof value !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._+-]*$/.test(value)
  ) {
    throw new Error("Expected metadata.name and spec.version in theme.yaml.");
  }
}

const releaseTag = process.env.HALO_RELEASE_TAG;
if (releaseTag && releaseTag !== version && releaseTag !== `v${version}`) {
  throw new Error(
    `Release tag "${releaseTag}" does not match theme.yaml spec.version "${version}".`,
  );
}

// Keep the README usable without shipping the source tree or preview gallery.
const repo = theme.spec.repo.replace(/\.git$/, "");
const ref = releaseTag || "main";
const readme = await fs.readFile("README.md", "utf8");
files["README.md"] = Buffer.from(
  readme
    .replaceAll("docs/images/", `${repo}/raw/${ref}/docs/images/`)
    .replaceAll("](docs/", `](${repo}/blob/${ref}/docs/`)
    .replaceAll("](CHANGELOG.md)", `](${repo}/blob/${ref}/CHANGELOG.md)`)
    .replaceAll(
      "](src/components/liquid-glass/LICENSE)",
      "](templates/assets/liquid-glass-LICENSE.txt)",
    ),
);

for (const optional of ["settings.yaml", "settings.yml"]) {
  if (await pathExists(optional)) files[optional] = await fs.readFile(optional);
}

// Only ship root-level Halo message bundles, never editor files or symlinks.
for (const entry of await fs.readdir("i18n", { withFileTypes: true })) {
  if (!entry.isFile() || !/^[\w-]+\.properties$/.test(entry.name)) continue;
  const file = `i18n/${entry.name}`;
  files[file] = await fs.readFile(file);
}
if (!files["i18n/default.properties"]?.length) {
  throw new Error("Missing or empty i18n/default.properties");
}

// Validate the very bytes going into the archive. Never scan the project
// root or the live Docker mount for generated templates.
const index = new Map();
const templates = "dist/templates";
for (const file of await walkFiles(templates)) {
  const relative = path.relative(templates, file).replaceAll(path.sep, "/");
  const content = await fs.readFile(file);
  validateProductionFile(
    relative,
    content,
    index,
    process.env.ASTRO_PUBLIC_ORIGIN,
  );
  files[`templates/${relative}`] = content;
}
for (const file of ["index.html", "layout.html"]) {
  if (!index.has(file)) throw new Error(`Missing templates/${file}`);
}
validateFragments(index);

const output = `dist/${name}-${version}.zip`;
const temporary = `${output}.${process.pid}.tmp`;
try {
  await fs.writeFile(temporary, zipSync(files));
  await fs.rename(temporary, output);
} finally {
  await fs.rm(temporary, { force: true });
}
console.log(`Packaged ${Object.keys(files).length} files into ${output}`);
