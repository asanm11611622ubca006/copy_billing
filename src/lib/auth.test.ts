import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createSessionToken,
  verifyCredentials,
  verifySessionToken,
} from "./auth.ts";

describe("auth helpers", () => {
  it("verifies matching credentials from env and rejects invalid ones", () => {
    process.env.AUTH_USERNAME = "swordnex";
    process.env.AUTH_PASSWORD = "test-secret-value";
    process.env.AUTH_SECRET = "test-hmac-secret";

    assert.equal(verifyCredentials("swordnex", "test-secret-value"), true);
    assert.equal(verifyCredentials("swordnex", "wrong"), false);
    assert.equal(verifyCredentials("other", "test-secret-value"), false);
  });

  it("creates and verifies signed session tokens and rejects tampered tokens", () => {
    process.env.AUTH_USERNAME = "swordnex";
    process.env.AUTH_SECRET = "test-hmac-secret";

    const token = createSessionToken("swordnex");
    assert.equal(verifySessionToken(token), true);
    assert.equal(verifySessionToken(`${token}tampered`), false);
    assert.equal(verifySessionToken(undefined), false);
  });
});
