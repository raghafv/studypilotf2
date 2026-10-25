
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
import { deflateRawSync } from "node:zlib";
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

// Write a standard ZIP archive using Node.js built-ins, with no external binaries or dependencies.
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

async function collectFiles(directory, prefix = "") {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name);
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...await collectFiles(fullPath, relativePath));
    } else if (entry.isFile()) {
      files.push({ path: fullPath, name: relativePath });
    }
  }
  return files;
}

async function createArchive(sourceDir, outputPath, rootFolder = null) {
  await mkdir(dirname(outputPath), { recursive: true });
  const files = await collectFiles(sourceDir);
  if (files.length === 0) throw new Error(`Cannot create empty archive: ${sourceDir}`);

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(rootFolder ? `${rootFolder}/${file.name}` : file.name, "utf8");
    const original = await readFile(file.path);
    const compressed = deflateRawSync(original);
    const checksum = crc32(original);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(original.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(original.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);

    offset += local.length + name.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const localData = Buffer.concat(localParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(localData.length, 16);
  end.writeUInt16LE(0, 20);

  await writeFile(outputPath, Buffer.concat([localData, centralDirectory, end]));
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

    await createArchive(extensionDir, outputPath, folderName);

    console.log(`Created ${outputPath}`);

    if (target === "firefox") {
      const amoPath = join(
        outputDir,
        "studypilot-focus-firefox-amo.zip",
      );

      // AMO requires manifest.json at the ZIP root, not inside a parent folder.
      await createArchive(extensionDir, amoPath);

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
