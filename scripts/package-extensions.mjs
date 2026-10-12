import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = join(projectRoot, "extension");
const outputDir = join(projectRoot, "public");

async function packageExtension(target) {
  const stagingDir = await mkdtemp(join(tmpdir(), `studypilot-${target}-`));
  const folderName = "StudyPilot-Focus";
  const extensionDir = join(stagingDir, folderName);
  const outputName = target === "firefox" ? "studypilot-focus-firefox.zip" : "studypilot-focus-extension.zip";
  const outputPath = join(outputDir, outputName);

  try {
    await cp(sourceDir, extensionDir, { recursive: true });
    if (target === "firefox") {
      const manifestPath = join(extensionDir, "manifest.json");
      const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
      manifest.permissions = manifest.permissions.filter((permission) => permission !== "offscreen");
      manifest.background = { scripts: ["background.js"] };
      manifest.browser_specific_settings = {
        gecko: {
          id: "studypilot-focus@studypilotf2.lovable.app",
          strict_min_version: "140.0",
          data_collection_permissions: { required: ["none"] },
        },
      };
      await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    }

    await mkdir(outputDir, { recursive: true });
    await rm(outputPath, { force: true });
    execFileSync("nix", ["run", "nixpkgs#zip", "--", "-qr", outputPath, folderName], {
      cwd: stagingDir,
      stdio: "inherit",
    });
    console.log(`Created ${outputPath}`);
    if (target === "firefox") {
      const amoPath = join(outputDir, "studypilot-focus-firefox-amo.zip");
      await rm(amoPath, { force: true });
      execFileSync("nix", ["run", "nixpkgs#zip", "--", "-qr", amoPath, "."], { cwd: extensionDir, stdio: "inherit" });
      console.log(`Created ${amoPath}`);
    }
  } finally {
    await rm(stagingDir, { recursive: true, force: true });
  }
}

await packageExtension("chromium");
await packageExtension("firefox");