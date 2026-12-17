import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { test } from "@cross/test";
import { KV, type KVOptions } from "../src/lib/kv.ts";
import { tempfile } from "@cross/fs";
import { SYNC_INTERVAL_MS } from "../src/lib/constants.ts";
import {
  KVOperation,
  type KVTransactionResult,
} from "../src/lib/transaction.ts";
import type { KVQuery } from "../mod.ts";

test("KV: set, get and delete (numbers and strings)", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["name"], "Alice");
  await kvStore.set(["age"], 30);

  assertEquals((await kvStore.get(["name"]))?.data, "Alice");
  assertEquals((await kvStore.get(["age"]))?.data, 30);

  await kvStore.delete(["name"]);

  assertEquals(await kvStore.get(["name"]), null);
  assertEquals((await kvStore.get(["age"]))?.data, 30);

  await kvStore.close();
});

test("KV: set, get and delete (numbers and strings, without sync)", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  const kvStore2 = new KV();
  await kvStore2.open(tempFilePrefix);
  await kvStore.set(["name"], "Alice");
  await kvStore.set(["age"], 30);
  assertEquals((await kvStore2.get(["name"]))?.data, undefined);
  assertEquals((await kvStore2.get(["age"]))?.data, undefined);
  await kvStore.close();
  await kvStore2.close();
});

test("KV: set, get and delete (numbers and strings, with sync)", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  const kvStore2 = new KV();
  await kvStore2.open(tempFilePrefix);
  await kvStore.set(["name"], "Alice");
  await kvStore.set(["age"], 30);
  await kvStore2.sync();
  assertEquals((await kvStore2.get(["name"]))?.data, "Alice");
  assertEquals((await kvStore2.get(["age"]))?.data, 30);
  await kvStore.close();
  await kvStore2.close();
});

test("KV: set, get and delete (big numbers)", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);
  await kvStore.set(
    ["num", 1],
    54645645646546345634523452345234545464,
  );

  assertEquals(
    (await kvStore.get(["num", 1]))?.data,
    54645645646546345634523452345234545464,
  );

  await kvStore.close();

  const kvStore2 = new KV({ autoSync: false });
  await kvStore2.open(tempFilePrefix);
  await kvStore2.sync();
  assertEquals(
    (await kvStore2.get(["num", 1]))?.data,
    54645645646546345634523452345234545464,
  );

  await kvStore2.close();
});

test("KV: set, get and delete (objects)", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["name"], { data: "Alice" });
  await kvStore.set(["age"], { data: 30 });

  assertEquals((await kvStore.get(["name"]))?.data, { data: "Alice" });
  assertEquals((await kvStore.get(["age"]))?.data, { data: 30 });

  await kvStore.delete(["name"]);

  assertEquals(await kvStore.get(["name"]), null);
  assertEquals((await kvStore.get(["age"]))?.data, { data: 30 });

  await kvStore.close();
});

test("KV: set, get and delete (dates)", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  const date = new Date();
  await kvStore.set(["pointintime"], date);
  assertEquals(
    ((await kvStore.get(["pointintime"]))!.data! as Date).getTime(),
    date.getTime(),
  );
  assertEquals(
    (await kvStore.get(["pointintime"]))?.data?.toLocaleString(),
    date.toLocaleString(),
  );
  await kvStore.delete(["pointintime"]);
  assertEquals(await kvStore.get(["pointintime"]), null);

  await kvStore.close();
});

test("KV: supports multi-level nested keys", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  await kvStore.set(["data", "user", "name"], "Alice");
  await kvStore.set(["data", "system", "version"], 1.2);

  assertEquals((await kvStore.get(["data", "user", "name"]))?.data, "Alice");
  assertEquals((await kvStore.get(["data", "system", "version"]))?.data, 1.2);

  await kvStore.close();
});

test("KV: supports multi-level nested keys with numbers", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  await kvStore.set(["data", "user", 4], "Alice");
  await kvStore.set(["data", "system", 4], 1.2);

  assertEquals((await kvStore.get(["data", "user", 4]))?.data, "Alice");
  assertEquals((await kvStore.get(["data", "system", 4]))?.data, 1.2);
  assertEquals(await kvStore.get(["data", "system", 5]), null);

  await kvStore.close();
});

test("KV: supports numeric key ranges", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  // Set some values within a range
  for (let i = 5; i <= 10; i++) {
    await kvStore.set(["data", i], `Value ${i}`);
  }

  // Test if the 'get' function returns the expected values
  const rangeGenerator = kvStore.iterate(["data", { from: 7, to: 9 }]);
  const entry1 = await rangeGenerator.next();
  const entry2 = await rangeGenerator.next();
  const entry3 = await rangeGenerator.next();
  const entry4 = await rangeGenerator.next();
  assertEquals(entry4.done, true);
  assertEquals(entry1.value.data, "Value 7");
  assertEquals(entry2.value.data, "Value 8");
  assertEquals(entry3.value.data, "Value 9");
  await kvStore.close();
});

test("KV: supports additional levels after numeric key ranges", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  // Set some values within a range
  for (let i = 5; i <= 10; i++) {
    await kvStore.set(["data", i, "doc1"], `Value ${i} in doc1`);
    await kvStore.set(["data", i, "doc2"], `Value ${i} in doc2`);
  }

  // Test if the 'get' function returns the expected values
  const rangeGenerator = kvStore.iterate([
    "data",
    { from: 7, to: 9 },
    "doc1",
  ]);
  const entry1 = await rangeGenerator.next();
  const entry2 = await rangeGenerator.next();
  const entry3 = await rangeGenerator.next();
  const entry4 = await rangeGenerator.next();
  assertEquals(entry4.done, true);
  assertEquals(entry1.value.data, "Value 7 in doc1");
  assertEquals(entry2.value.data, "Value 8 in doc1");
  assertEquals(entry3.value.data, "Value 9 in doc1");
  await kvStore.close();
});

test("KV: supports empty numeric key ranges to get all", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  // Set some values within a range
  for (let i = 5; i <= 10; i++) {
    await kvStore.set(["data", i, "doc1"], `Value ${i} in doc1`);
    await kvStore.set(["data", i, "doc2"], `Value ${i} in doc2`);
  }

  // Test if the 'get' function returns the expected values
  assertEquals(kvStore.count(["data", {}, "doc1"]), 6);
  assertEquals(kvStore.count(["data", {}, "doc2"]), 6);
  assertEquals(kvStore.count(["data", {}]), 12);
  assertEquals(kvStore.count(["data"]), 12);

  await kvStore.close();
});

test("KV: supports string key ranges", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  // Set some values with string keys
  await kvStore.set(["files", "doc_a"], "Document A");
  await kvStore.set(["files", "doc_b"], "Document B");
  await kvStore.set(["files", "image_1"], "Image 1");

  // Get all values within the "doc_" range
  const query = ["files", {
    from: "doc_",
    to: "doc_z",
  }];
  const rangeGenerator = kvStore.iterate(query);
  assertEquals((await (rangeGenerator.next())).value.data, "Document A");
  assertEquals(kvStore.count(query), 2);

  await kvStore.close();
});

test("KV: transaction with multiple operations", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  await kvStore.set(["user", "address"], "Space");
  kvStore.beginTransaction();
  await kvStore.set(["user", "name"], "Alice");
  await kvStore.set(["user", "age"], 30);
  await kvStore.delete(["user", "address"]); // Assume address was set previously
  await kvStore.endTransaction();

  assertEquals((await kvStore.get(["user", "name"]))?.data, "Alice");
  assertEquals((await kvStore.get(["user", "age"]))?.data, 30);
  assertEquals(await kvStore.get(["user", "address"]), null);

  await kvStore.close();
});

test("KV: iteration with limit", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  // Set multiple values under the same key
  for (let i = 1; i <= 5; i++) {
    await kvStore.set(["data", i], `Value ${i}`);
  }

  // Iterate with a limit of 3
  const limit = 3;
  const results: KVTransactionResult<unknown>[] = [];
  for await (const entry of kvStore.iterate(["data"], limit)) {
    results.push(entry);
  }

  // Assertions
  assertEquals(results.length, limit, "Should yield only up to the limit");
  assertEquals(results[0].data, "Value 1");
  assertEquals(results[1].data, "Value 2");
  assertEquals(results[2].data, "Value 3");

  await kvStore.close();
});

test("KV: vacuum", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  // Add some data
  await kvStore.set(["data", 1], "Value 1");
  await kvStore.set(["data", 2], "Value 2");
  await kvStore.set(["data", 3], "Value 3");
  await kvStore.delete(["data", 2]); // Delete one entry

  const dataBeforeVacuum = await kvStore.get(["data", 1]);

  // Perform vacuum
  await kvStore.vacuum();

  const dataAfterVacuum = await kvStore.get(["data", 1]);
  assertEquals(
    dataAfterVacuum?.data,
    dataBeforeVacuum?.data,
    "Remaining data should be the same",
  );

  await kvStore.close();
});

test("KV: vacuum keeps distinct keys that stringify identically", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  // Both keys stringify to "sensor.#1.5", but are distinct keys
  await kvStore.set(["sensor", 1, "5"], "reading A");
  await kvStore.set(["sensor", 1.5], "reading B");
  await kvStore.vacuum();
  assertEquals((await kvStore.get(["sensor", 1, "5"]))?.data, "reading A");
  assertEquals((await kvStore.get(["sensor", 1.5]))?.data, "reading B");

  // Deleting one of them must not remove the other on vacuum
  await kvStore.delete(["sensor", 1.5]);
  await kvStore.vacuum();
  assertEquals((await kvStore.get(["sensor", 1, "5"]))?.data, "reading A");
  assertEquals(await kvStore.get(["sensor", 1.5]), null);

  await kvStore.close();
});

test("KV Options: defaults work correctly", async () => {
  const kv = new KV(); // No options provided
  assertEquals(kv.autoSync, true);
  assertEquals(kv.syncIntervalMs, SYNC_INTERVAL_MS);
  await kv.close();
});

test("KV Options: custom options are applied", async () => {
  const options: KVOptions = {
    autoSync: false,
    syncIntervalMs: 5000,
  };
  const kv = new KV(options);
  assertEquals(kv.autoSync, false);
  assertEquals(kv.syncIntervalMs, 5000);
  await kv.close();
});

test("KV Options: throws on invalid autoSync type", () => {
  const options: KVOptions = {
    // @ts-expect-error Test
    autoSync: "not a boolean", // Incorrect type
  };
  assertThrows(
    () => new KV(options),
    TypeError,
    "Invalid option: autoSync must be a boolean",
  );
});

test("KV Options: throws on invalid syncIntervalMs type", () => {
  const options: KVOptions = {
    // @ts-expect-error Test
    syncIntervalMs: "not a number", // Incorrect type
  };
  assertThrows(
    () => new KV(options),
    TypeError,
    "Invalid option: syncIntervalMs must be a positive integer",
  );
});

test("KV Options: throws on negative syncIntervalMs", () => {
  const options: KVOptions = {
    syncIntervalMs: -1000, // Negative value
  };
  assertThrows(
    () => new KV(options),
    TypeError,
    "Invalid option: syncIntervalMs must be a positive integer",
  );
});

test("KV Options: throws on zero syncIntervalMs", () => {
  const options: KVOptions = {
    syncIntervalMs: 0, // Zero value
  };
  assertThrows(
    () => new KV(options),
    TypeError,
    "Invalid option: syncIntervalMs must be a positive integer",
  );
});

test("KV: sync event triggers and reflects data changes", async () => {
  const tempFilePrefix = await tempfile();

  // Two KV instances sharing the same file
  const kvStore1 = new KV();
  const kvStore2 = new KV(); // Manual sync for testing
  await kvStore1.open(tempFilePrefix);
  await kvStore2.open(tempFilePrefix);

  let syncedData: KVTransactionResult<unknown>[] = [];

  // Listen for the "sync" event on the second instance
  // @ts-ignore ksStore2 is an EventEmitter
  kvStore2.on("sync", async (result) => {
    if (result.result === "success") {
      syncedData = await kvStore2.listAll(["user"]); // Fetch all data after successful sync
    }
  });

  // Add data using the first instance
  await kvStore1.set(["user", "name"], "Bob");
  await kvStore1.set(["user", "age"], 42);

  // Wait for the watchdog interval to ensure a sync occurs
  await new Promise((resolve) => setTimeout(resolve, SYNC_INTERVAL_MS * 1.8)); // Autosync should have happened within 1.8 times the sync interval

  // Assert that the second instance has the updated data
  assertEquals(syncedData.length, 2);
  assertEquals(syncedData[0].data, "Bob");
  assertEquals(syncedData[1].data, 42);

  await kvStore1.close();
  await kvStore2.close();
});

test("KV: watch functionality - basic matching", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);

  const watchedKey = ["user", "profile"];
  let receivedTransaction: KVTransactionResult<unknown> | null = null;

  // Watch for a specific key
  kvStore.watch(watchedKey, (transaction) => {
    receivedTransaction = transaction;
  });

  await kvStore.set(watchedKey, { name: "Alice", age: 30 });
  await kvStore.sync();

  assertEquals(receivedTransaction!.key, watchedKey);
  assertEquals(receivedTransaction!.data, { name: "Alice", age: 30 });

  await kvStore.close();
});

test("KV: watch functionality - recursive matching", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);

  const receivedTransactions: KVTransactionResult<unknown>[] = [];

  const query: KVQuery = ["users"];

  kvStore.watch(query, (transaction) => {
    receivedTransactions.push(transaction);
  }, true);

  await kvStore.set(["users", "user1"], "Alice");
  await kvStore.set(["users", "user2"], "Bob");
  await kvStore.set(["data", "other"], "Not watched");
  await kvStore.sync();

  assertEquals(receivedTransactions.length, 2);
  assertEquals(receivedTransactions[0].data, "Alice");
  assertEquals(receivedTransactions[1].data, "Bob");

  await kvStore.close();
});

test("KV: watch functionality - range matching", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);

  const receivedTransactions: KVTransactionResult<unknown>[] = [];

  kvStore.watch(["scores", { from: 10, to: 20 }], (transaction) => {
    receivedTransactions.push(transaction);
  });

  await kvStore.set(["scores", 5], 5);
  await kvStore.set(["scores", 15], 15);
  await kvStore.set(["scores", 25], 25);

  assertEquals(receivedTransactions.length, 1);
  assertEquals(receivedTransactions[0].data, 15);

  await kvStore.close();
});

test("KV: watch functionality - unwatch", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);

  let callbackCallCount = 0;
  const callback = () => {
    callbackCallCount++;
  };
  const query = ["test"];
  kvStore.watch(query, callback);
  await kvStore.set(["test"], "Hello");
  assertEquals(callbackCallCount, 1); // Callback should have been called once

  const unwatchResult0 = kvStore.unwatch(["test"], callback); // Same key but different ref
  assertEquals(unwatchResult0, false);
  const unwatchResult = kvStore.unwatch(query, callback); // Correct
  assertEquals(unwatchResult, true);
  const unwatchResult2 = kvStore.unwatch(["nonexistant"], callback); // Other
  assertEquals(unwatchResult2, false);
  await kvStore.set(["test"], "World");
  assertEquals(callbackCallCount, 1);

  await kvStore.close();
});

test("KV: list keys", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);

  await kvStore.set(["user", "profile", "name"], "Alice");
  await kvStore.set(["user", "profile", "age"], 30);
  await kvStore.set(["user", "settings", "theme"], "dark");
  await kvStore.set(["system", "version"], 1.0);

  assertEquals(kvStore.listKeys(null), ["user", "system"]);
  assertEquals(kvStore.listKeys(["user"]), ["profile", "settings"]);
  assertEquals(kvStore.listKeys(["user", "profile"]), ["name", "age"]);
  assertEquals(kvStore.listKeys(["nonexistent"]), []);

  await kvStore.close();
});

test("KV: watch functionality - no match", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);

  let callbackCalled = false;
  kvStore.watch(["users"], () => {
    callbackCalled = true;
  });

  // Add data under a different key
  await kvStore.set(["data", "something"], "else");
  await kvStore.sync();

  assertEquals(callbackCalled, false, "Callback should not have been called");

  await kvStore.close();
});

test("KV: scan for non-existent key", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);

  const query = ["nonExistentKey"];

  const scanGenerator = kvStore.scan(query);
  const result = await scanGenerator.next();

  assertEquals(
    result.done,
    true,
    "Generator should have no values for non-existent key",
  );
  assertEquals(result.value, undefined, "Value should be undefined");

  await kvStore.close();
});

test("KV: scan for existing key with multiple transactions", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);

  const key = ["existingKey"];

  // Create multiple transactions for the same key
  const expectedTransactions: KVTransactionResult<number>[] = [];
  for (let i = 0; i < 3; i++) {
    const value = i;
    await kvStore.set(key, value);
    expectedTransactions.push(
      await kvStore.get(key) as KVTransactionResult<number>,
    );
  }

  // Perform the scan
  const actualTransactions: KVTransactionResult<number>[] = [];
  for await (const transaction of kvStore.scan(key)) {
    actualTransactions.push(transaction as KVTransactionResult<number>);
  }

  // Assertions
  assertEquals(actualTransactions.length, expectedTransactions.length);
  for (let i = 0; i < actualTransactions.length; i++) {
    assertEquals(actualTransactions[i].operation, KVOperation.SET);
    assertEquals(actualTransactions[i].key, expectedTransactions[i].key);
  }

  await kvStore.close();
});

test("KV: list keys after deletion", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false }); // Manual sync for better control
  await kvStore.open(tempFilePrefix);

  await kvStore.set(["user", "profile", "name"], "Alice");
  await kvStore.set(["user", "info"], "Yes");
  await kvStore.set(["system", "version"], 1.0);

  // Before Deletion
  assertEquals(kvStore.listKeys(null), ["user", "system"]);

  await kvStore.delete(["user", "profile", "name"]); // Delete a key

  assertEquals(kvStore.listKeys(null), ["user", "system"]); // Now 'profile' should be gone
  assertEquals(kvStore.listKeys(["user"]), ["info"]); // Info should be left

  await kvStore.delete(["user", "info"]); // Delete a key

  assertEquals(kvStore.listKeys(null), ["system"]); // Now 'user' should be gone

  await kvStore.close();
});

test("KV: iterate in forward order with limit", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  for (let i = 1; i <= 5; i++) {
    await kvStore.set(["data", i], `Value ${i}`);
  }

  const limit = 3;
  const expectedValues = ["Value 1", "Value 2", "Value 3"]; // Expected in reverse order
  const results = [];

  for await (const entry of kvStore.iterate(["data"], limit, false)) { // true for reverse
    results.push(entry.data);
  }

  assertEquals(results, expectedValues); // Check if values match and are in the correct order
  await kvStore.close();
});

test("KV: listAll in forward order with limit", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  for (let i = 1; i <= 5; i++) {
    await kvStore.set(["data", i], `Value ${i}`);
  }

  const limit = 3;
  const expectedValues = ["Value 1", "Value 2", "Value 3"];

  const results = (await kvStore.listAll(["data"], limit, false)).map((entry) =>
    entry.data
  );

  assertEquals(results, expectedValues);
  await kvStore.close();
});

test("KV: iterate in reverse order with limit", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  for (let i = 1; i <= 5; i++) {
    await kvStore.set(["data", i], `Value ${i}`);
  }

  const limit = 3;
  const expectedValues = ["Value 5", "Value 4", "Value 3"]; // Expected in reverse order
  const results = [];

  for await (const entry of kvStore.iterate(["data"], limit, true)) { // true for reverse
    results.push(entry.data);
  }

  assertEquals(results, expectedValues); // Check if values match and are in the correct order
  await kvStore.close();
});

test("KV: listAll in reverse order with limit", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  for (let i = 1; i <= 5; i++) {
    await kvStore.set(["data", i], `Value ${i}`);
  }

  const limit = 3;
  const expectedValues = ["Value 5", "Value 4", "Value 3"];

  const results = (await kvStore.listAll(["data"], limit, true)).map((entry) =>
    entry.data
  );

  assertEquals(results, expectedValues);
  await kvStore.close();
});

test("KV: iterate and listAll respect reverse insertion order with multiple key matches", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  // Inserting items with a common prefix and different suffixes
  await kvStore.set(["data", "d", "b"], "Value A");
  await kvStore.set(["data", "c", "a"], "Value B");
  await kvStore.set(["data", "c", "b"], "Value C");
  await kvStore.set(["data", "a"], "Value D");

  // Iterate in reverse order
  const iterateResults = [];
  for await (const entry of kvStore.iterate(["data"], undefined, true)) {
    iterateResults.push(entry.data);
  }
  assertEquals(iterateResults, ["Value D", "Value C", "Value B", "Value A"]);

  // ListAll in reverse order
  const listAllResults = (await kvStore.listAll(["data"], undefined, true)).map(
    (entry) => entry.data,
  );
  assertEquals(listAllResults, ["Value D", "Value C", "Value B", "Value A"]);

  // ListAll in insertion order
  const listAllResults2 = (await kvStore.listAll(["data"], undefined, false))
    .map(
      (entry) => entry.data,
    );
  assertEquals(listAllResults2, ["Value A", "Value B", "Value C", "Value D"]);

  await kvStore.close();
});

test("KV: abortTransaction reverts changes", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  await kvStore.set(["user", "name"], "Alice");

  kvStore.beginTransaction();
  await kvStore.set(["user", "name"], "Bob");
  await kvStore.set(["user", "age"], 35);
  kvStore.abortTransaction();

  // Verify changes are reverted after abort
  const userName = (await kvStore.get(["user", "name"]))?.data;
  assertEquals(userName, "Alice", "Name should revert to original after abort");

  const userAge = await kvStore.get(["user", "age"]);
  assertEquals(userAge, null, "Age should not exist after abort");

  await kvStore.close();
});

test("KV: beginTransaction throws if called before ending previous transaction", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  kvStore.beginTransaction();
  assertThrows(
    () => kvStore.beginTransaction(), // Call beginTransaction again
    Error,
    "Already in a transaction",
  );

  // Ensure the store is cleaned up even after the error
  kvStore.abortTransaction();
  await kvStore.close();
});

test("KV: getLedgerPath returns correct path", async () => {
  const expectedLedgerPath = await tempfile();
  const kvStore = new KV();
  await kvStore.open(expectedLedgerPath);

  const actualLedgerPath = kvStore.getLedgerPath();

  assertEquals(
    actualLedgerPath,
    expectedLedgerPath,
    "Ledger path should match the expected path",
  );

  await kvStore.close();
});

test("KV: get and listAll throw when disableIndex is set", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ disableIndex: true });
  await kvStore.open(tempFilePrefix);

  await kvStore.set(["key"], "value");

  assertRejects(
    async () => await kvStore.get(["key"]),
    Error,
    "Operation not available due to `disableIndex` option being set.",
  );

  assertRejects(
    async () => await kvStore.listAll(["key"]),
    Error,
    "Operation not available due to `disableIndex` option being set.",
  );

  await kvStore.close();
});

test("KV: getLedgerPath returns correct path and undefined after closing", async () => {
  const expectedLedgerPath = await tempfile();
  const kvStore = new KV();
  await kvStore.open(expectedLedgerPath);

  // Before closing: Path should match
  const actualLedgerPath = kvStore.getLedgerPath();
  assertEquals(
    actualLedgerPath,
    expectedLedgerPath,
    "Ledger path should match the expected path",
  );

  // After closing: Path should be undefined
  await kvStore.close();
  const pathAfterClose = kvStore.getLedgerPath();
  assertEquals(
    pathAfterClose,
    undefined,
    "Ledger path should be undefined after closing",
  );
});

test("KV Options: throws on invalid ledgerCacheSize type", () => {
  const options: KVOptions = {
    // @ts-expect-error Test
    ledgerCacheSize: "not a number", // Incorrect type
  };
  assertThrows(
    () => new KV(options),
    TypeError,
    "Invalid option: ledgerCacheSize must be a positive integer or zero",
  );
});

test("KV Options: throws on negative ledgerCacheSize", () => {
  const options: KVOptions = {
    ledgerCacheSize: -1000, // Negative value
  };
  assertThrows(
    () => new KV(options),
    TypeError,
    "Invalid option: ledgerCacheSize must be a positive integer or zero",
  );
});

test("KV Options: throws on invalid disableIndex type", () => {
  const options: KVOptions = {
    // @ts-expect-error Test
    disableIndex: "not a boolean", // Incorrect type
  };
  assertThrows(
    () => new KV(options),
    TypeError,
    "Invalid option: disableIndex must be a boolean",
  );
});

test("KV: defer function - promise rejection is handled", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();

  const deferredPromise = new Promise<void>((_, reject) => {
    setTimeout(() => {
      reject(new Error("Test error"));
    }, 500);
  });

  const then = Date.now();

  await kvStore.open(tempFilePrefix);

  kvStore.defer(deferredPromise);

  await kvStore.close();

  assertEquals(Date.now() - then >= 500, true);
});

test("KV: iterate with limit 0 returns empty", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["data", 1], "Value 1");
  await kvStore.set(["data", 2], "Value 2");

  // Act: Iterate with limit 0
  const results: KVTransactionResult<unknown>[] = [];
  for await (const entry of kvStore.iterate(["data"], 0)) {
    results.push(entry);
  }

  // Assert: Should return nothing
  assertEquals(results.length, 0);

  await kvStore.close();
});

test("KV: iterate with limit 1 returns one item", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["data", 1], "Value 1");
  await kvStore.set(["data", 2], "Value 2");

  // Act: Iterate with limit 1
  const results: KVTransactionResult<unknown>[] = [];
  for await (const entry of kvStore.iterate(["data"], 1)) {
    results.push(entry);
  }

  // Assert: Should return only one item
  assertEquals(results.length, 1);
  assertEquals(results[0].data, "Value 1");

  await kvStore.close();
});

test("KV: iterate reverse order", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["data", 1], "Value 1");
  await kvStore.set(["data", 2], "Value 2");
  await kvStore.set(["data", 3], "Value 3");

  // Act: Iterate in reverse
  const results: KVTransactionResult<unknown>[] = [];
  for await (
    const entry of kvStore.iterate(["data"], undefined, true)
  ) {
    results.push(entry);
  }

  // Assert: Should return in reverse order
  assertEquals(results.length, 3);
  assertEquals(results[0].data, "Value 3");
  assertEquals(results[1].data, "Value 2");
  assertEquals(results[2].data, "Value 1");

  await kvStore.close();
});

test("KV: iterate reverse with limit", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["data", 1], "Value 1");
  await kvStore.set(["data", 2], "Value 2");
  await kvStore.set(["data", 3], "Value 3");

  // Act: Iterate in reverse with limit
  const results: KVTransactionResult<unknown>[] = [];
  for await (
    const entry of kvStore.iterate(["data"], 2, true)
  ) {
    results.push(entry);
  }

  // Assert: Should return 2 items in reverse order
  assertEquals(results.length, 2);
  assertEquals(results[0].data, "Value 3");
  assertEquals(results[1].data, "Value 2");

  await kvStore.close();
});

test("KV: listAll returns all items", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["data", 1], "Value 1");
  await kvStore.set(["data", 2], "Value 2");
  await kvStore.set(["data", 3], "Value 3");

  // Act: List all
  const results = await kvStore.listAll(["data"]);

  // Assert: Should return all items
  assertEquals(results.length, 3);
  assertEquals(results[0].data, "Value 1");
  assertEquals(results[1].data, "Value 2");
  assertEquals(results[2].data, "Value 3");

  await kvStore.close();
});

test("KV: listAll with limit", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["data", 1], "Value 1");
  await kvStore.set(["data", 2], "Value 2");
  await kvStore.set(["data", 3], "Value 3");

  // Act: List with limit
  const results = await kvStore.listAll(["data"], 2);

  // Assert: Should return limited items
  assertEquals(results.length, 2);
  assertEquals(results[0].data, "Value 1");
  assertEquals(results[1].data, "Value 2");

  await kvStore.close();
});

test("KV: listAll reverse", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["data", 1], "Value 1");
  await kvStore.set(["data", 2], "Value 2");
  await kvStore.set(["data", 3], "Value 3");

  // Act: List in reverse
  const results = await kvStore.listAll(["data"], undefined, true);

  // Assert: Should return in reverse order
  assertEquals(results.length, 3);
  assertEquals(results[0].data, "Value 3");
  assertEquals(results[1].data, "Value 2");
  assertEquals(results[2].data, "Value 1");

  await kvStore.close();
});

test("KV: watch callback triggers on matching set", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  let callbackTriggered = false;
  let receivedData: unknown = null;

  // Act: Set up watch with recursive=true to match child keys
  kvStore.watch<string>(["user"], (transaction) => {
    callbackTriggered = true;
    receivedData = transaction.data;
  }, true);

  await kvStore.set(["user", "name"], "Alice");

  // Assert: Callback should be triggered
  assertEquals(callbackTriggered, true);
  assertEquals(receivedData, "Alice");

  await kvStore.close();
});

test("KV: watch callback triggers on matching delete", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["user", "name"], "Alice");

  let callbackTriggered = false;
  let receivedOperation: KVOperation | undefined;

  // Act: Set up watch with recursive=true to match child keys, and delete
  kvStore.watch(["user"], (transaction) => {
    callbackTriggered = true;
    receivedOperation = transaction.operation;
  }, true);

  await kvStore.delete(["user", "name"]);

  // Assert: Callback should be triggered with DELETE operation
  assertEquals(callbackTriggered, true);
  assertEquals(receivedOperation, KVOperation.DELETE);

  await kvStore.close();
});

test("KV: watch with recursive false doesn't trigger on child keys", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  let callbackTriggered = false;

  // Act: Set up non-recursive watch
  kvStore.watch(["user"], () => {
    callbackTriggered = true;
  }, false);

  await kvStore.set(["user", "name"], "Alice"); // Child key

  // Assert: Callback should not be triggered for non-recursive watch
  assertEquals(callbackTriggered, false);

  await kvStore.close();
});

test("KV: watch with recursive true triggers on child keys", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  let callbackTriggered = false;

  // Act: Set up recursive watch
  kvStore.watch(["user"], () => {
    callbackTriggered = true;
  }, true);

  await kvStore.set(["user", "name"], "Alice"); // Child key

  // Assert: Callback should be triggered for recursive watch
  assertEquals(callbackTriggered, true);

  await kvStore.close();
});

test("KV: unwatch removes callback", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);

  let callbackCount = 0;
  const query = ["user"];
  const callback = () => {
    callbackCount++;
  };

  // Act: Watch with recursive=true to match child keys, then unwatch
  kvStore.watch(query, callback, true);
  await kvStore.set(["user", "name"], "Alice");

  kvStore.unwatch(query, callback);
  await kvStore.set(["user", "name"], "Bob");

  // Assert: Callback should only be triggered once (before unwatch)
  assertEquals(callbackCount, 1);

  await kvStore.close();
});

test("KV: get uses latest index offset without full scan", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["test"], "value1");
  await kvStore.set(["test"], "value2");
  await kvStore.set(["test"], "value3");

  // Act: Get should return latest
  const result = await kvStore.get(["test"]);

  // Assert: Should get the latest value without full scan
  assertEquals(result?.data, "value3");

  await kvStore.close();
});

test("KV: count returns correct number of entries", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["data", 1], "Value 1");
  await kvStore.set(["data", 2], "Value 2");
  await kvStore.set(["data", 3], "Value 3");

  // Act
  const count = kvStore.count(["data"]);

  // Assert
  assertEquals(count, 3);

  await kvStore.close();
});

test("KV: count after delete", async () => {
  // Arrange
  const tempFilePrefix = await tempfile();
  const kvStore = new KV();
  await kvStore.open(tempFilePrefix);
  await kvStore.set(["data", 1], "Value 1");
  await kvStore.set(["data", 2], "Value 2");
  await kvStore.set(["data", 3], "Value 3");
  await kvStore.delete(["data", 2]);

  // Act
  const count = kvStore.count(["data"]);

  // Assert: Count should reflect deletion
  assertEquals(count, 2);

  await kvStore.close();
});

test("KV: overlapping set() and delete() calls are all written", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);

  // Start writes without awaiting them, spread over a few event loop turns,
  // so that new writes start while earlier ones are still in progress
  const writes: Promise<void>[] = [];
  for (let i = 0; i < 200; i++) {
    writes.push(kvStore.set(["overlap", i], i));
    if (i % 2) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  for (let i = 0; i < 50; i++) {
    writes.push(kvStore.delete(["overlap", i]));
    if (i % 2) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  await Promise.all(writes);

  assertEquals((await kvStore.listAll(["overlap"])).length, 150);

  // A fresh instance reading the ledger sees the same
  const kvStore2 = new KV({ autoSync: false });
  await kvStore2.open(tempFilePrefix);
  assertEquals((await kvStore2.listAll(["overlap"])).length, 150);

  await kvStore.close();
  await kvStore2.close();
});

test("KV: set() during endTransaction() is not lost", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);

  kvStore.beginTransaction();
  await kvStore.set(["tx", "a"], 1);
  const ending = kvStore.endTransaction();
  // Started while the transaction is being written
  const outside = kvStore.set(["tx", "b"], 2);
  assertEquals((await ending).length, 0);
  await outside;

  assertEquals((await kvStore.get(["tx", "a"]))?.data, 1);
  assertEquals((await kvStore.get(["tx", "b"]))?.data, 2);

  await kvStore.close();
});

test("KV: close() lets writes in progress finish (#24)", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);

  // A deferred write and a write that nobody awaits, both in flight when close() is called
  const deferred = kvStore.set(["close", "deferred"], 1);
  kvStore.defer(deferred);
  const notAwaited = kvStore.set(["close", "notAwaited"], 2);
  await kvStore.close();
  await deferred;
  await notAwaited;

  // New operations are rejected once close() has started
  await assertRejects(
    () => kvStore.set(["close", "late"], 3),
    Error,
    "Database not open",
  );

  // Both writes made it to the ledger
  const reopened = new KV({ autoSync: false });
  await reopened.open(tempFilePrefix);
  assertEquals((await reopened.get(["close", "deferred"]))?.data, 1);
  assertEquals((await reopened.get(["close", "notAwaited"]))?.data, 2);
  await reopened.close();
});

test("KV: set() after close() has started is rejected", async () => {
  const tempFilePrefix = await tempfile();
  const kvStore = new KV({ autoSync: false });
  await kvStore.open(tempFilePrefix);
  const closing = kvStore.close();
  assertEquals(kvStore.isOpen(), false);
  await assertRejects(
    () => kvStore.set(["late"], 1),
    Error,
    "Database not open",
  );
  await closing;
});
