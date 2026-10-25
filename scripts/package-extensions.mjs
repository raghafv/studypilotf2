
import {
  cp,
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { transform } from "esbuild";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = join(projectRoot, "extension");
const outputDir = join(projectRoot, "public");

// Compact JavaScript and CSS for the Chromium build.
// Keep Firefox's AMO build readable for Mozilla review.
async function compact(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);

    if (entry.isDirectory()) {
      await compact(path);
      continue;
    }

    const loader = entry.name.endsWith(".js")
      ? "js"
      : entry.name.endsWith(".css")
        ? "css"
        : null;

    if (!loader || entry.name.endsWith(".min.js")) continue;

    const { code } = await transform(await readFile(path, "utf8"), {
      loader,
      minifyWhitespace: true,
      minifySyntax: true,
      legalComments: "none",
    });

    await writeFile(
      path,
      `/* StudyPilot Focus (c) 2026 Raghav Goyal. All rights reserved. See LICENSE. */\n${code}`,
    );
  }
}

// Create an archive without relying on shell wildcard expansion.
async function createArchive(sourcePath, outputPath, cwd, entries) {
  await rm(outputPath, { force: true });

  try {
    execFileSync(
      "tar",
      ["-a", "-c", "-f", outputPath, ...entries],
      { cwd, stdio: "inherit" },
    );
  } catch (tarError) {
    // Windows fallback. PowerShell is only available on Windows.
    if (process.platform !== "win32") {
      throw tarError;
    }

    const escapedSource = sourcePath.replace(/'/g, "''");
    const escapedOutput = outputPath.replace(/'/g, "''");

    execFileSync(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        `Compress-Archive -Path '${escapedSource}' -DestinationPath '${escapedOutput}' -Force`,
      ],
      { stdio: "inherit" },
    );
  }
}

async function packageExtension(target) {
  const stagingDir = await mkdtemp(
    join(tmpdir(), `studypilot-${target}-`),
  );

  const folderName = "StudyPilot-Focus";
  const extensionDir = join(stagingDir, folderName);

  const outputName =
    target === "firefox"
      ? "studypilot-focus-firefox.zip"
      : "studypilot-focus-extension.zip";

  const outputPath = join(outputDir, outputName);

  try {
    await cp(sourceDir, extensionDir, { recursive: true });

    if (target === "chromium") {
      await compact(extensionDir);
    }

    if (target === "firefox") {
      const manifestPath = join(extensionDir, "manifest.json");
      const manifest = JSON.parse(
        await readFile(manifestPath, "utf8"),
      );

      manifest.permissions = manifest.permissions.filter(
        (permission) => permission !== "offscreen",
      );

      manifest.background = {
        scripts: ["config.js", "background.js"],
      };

      manifest.browser_specific_settings = {
        gecko: {
          id: "studypilot-focus@studypilotf2.lovable.app",
          strict_min_version: "140.0",
          data_collection_permissions: {
            required: ["none"],
          },
        },
      };

      await writeFile(
        manifestPath,
        `${JSON.stringify(manifest, null, 2)}\n`,
      );
    }

    await mkdir(outputDir, { recursive: true });

    await createArchive(
      extensionDir,
      outputPath,
      stagingDir,
      [folderName],
    );

    console.log(`Created ${outputPath}`);

    if (target === "firefox") {
      const amoPath = join(
        outputDir,
        "studypilot-focus-firefox-amo.zip",
      );

      // IMPORTANT: Pass actual filenames instead of "*".
      // execFileSync does not expand shell wildcards.
      const entries = await readdir(extensionDir);

      if (entries.length === 0) {
        throw new Error("Firefox extension directory is empty.");
      }

      await createArchive(
        extensionDir,
        amoPath,
        extensionDir,
        entries,
      );

      console.log(`Created ${amoPath}`);
    }
  } finally {
    await rm(stagingDir, {
      recursive: true,
      force: true,
    });
  }
}

await packageExtension("chromium");
await packageExtension("firefox");
