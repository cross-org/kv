import { assertEquals } from "@std/assert";
import { test } from "@cross/test";
import { isFile, tempfile, writeFile } from "@cross/fs";
import { KV } from "../src/lib/kv.ts";

async function openWithData(path: string): Promise<KV> {
  const kv = new KV({ autoSync: false });
  await kv.open(path);
  for (let i = 0; i < 300; i++) await kv.set(["old", i], i);
  return kv;
}

// Writes with `writer` for as long as `vacuuming` vacuums, and checks that everything can be read afterwards
async function writeDuringVacuum(path: string, vacuuming: KV, writer: KV) {
  let done = false;
  const vacuum = vacuuming.vacuum().finally(() => done = true);
  let written = 0;
  while (!done) {
    await writer.set(["new", written], written);
    written++;
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  await vacuum;
  // Writing still works
  await writer.set(["new", written], written);
  written++;

  const reader = new KV({ autoSync: false });
  await reader.open(path);
  assertEquals(reader.count(["old"]), 300);
  assertEquals(reader.count(["new"]), written);
  await reader.close();
}

test("KV: vacuum keeps writes made at the same time by the same instance", async () => {
  const path = await tempfile();
  const kv = await openWithData(path);
  await writeDuringVacuum(path, kv, kv);
  await kv.close();
});

test("KV: vacuum keeps writes made at the same time by another instance", async () => {
  const path = await tempfile();
  const kv = await openWithData(path);
  const other = new KV({ autoSync: false });
  await other.open(path);
  await writeDuringVacuum(path, kv, other);
  await kv.close();
  await other.close();
});

test("KV: vacuum replaces a temporary file left by an interrupted vacuum", async () => {
  const path = await tempfile();
  const kv = await openWithData(path);
  await writeFile(path + "-tmp", "left behind");
  await kv.vacuum();
  assertEquals(await isFile(path + "-tmp"), false);
  assertEquals(kv.count(["old"]), 300);
  await kv.close();
});

test("KV: close waits for a vacuum in progress", async () => {
  const path = await tempfile();
  const kv = await openWithData(path);
  const vacuum = kv.vacuum();
  await kv.close();
  await vacuum;

  const reader = new KV({ autoSync: false });
  await reader.open(path);
  assertEquals(reader.count(["old"]), 300);
  await reader.set(["new"], 1);
  await reader.close();
});
