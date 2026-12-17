import assert from "node:assert/strict"
import test from "node:test"
import {
  hasAnyLocks,
  isDomainLocked,
  isTableLocked,
  makeTableLockKey,
  normalizeLockConfig,
  verifyCredentials,
} from "./moduleLock.js"

test("verifies standard email and password", async () => {
  assert.equal(await verifyCredentials("madhankumar212003@gmail.com", "madhan21@mk"), true)
  assert.equal(await verifyCredentials("  MADHANKUMAR212003@GMAIL.COM ", "madhan21@mk"), true)
  assert.equal(await verifyCredentials("madhankumar212003@gmail.com", "wrong-pass"), false)
  assert.equal(await verifyCredentials("other@gmail.com", "madhan21@mk"), false)
})

test("evaluates domain and table lock inheritance", () => {
  const config = normalizeLockConfig({
    domains: ["Web Development", "Web Development"],
    tables: [makeTableLockKey("Digital Marketing", "Finance"), "invalid-key"],
  })

  assert.equal(hasAnyLocks(config), true)
  assert.equal(isDomainLocked(config, "Web Development"), true)
  assert.equal(isDomainLocked(config, "Digital Marketing"), false)

  // Inherited from locked domain
  assert.equal(isTableLocked(config, "Web Development", "Payments"), true)
  // Explicitly locked table
  assert.equal(isTableLocked(config, "Digital Marketing", "Finance"), true)
  // Unlocked table in unlocked domain
  assert.equal(isTableLocked(config, "Digital Marketing", "Campaigns"), false)
})
