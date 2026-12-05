// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TH } from "../../lib/i18n/th.ts";
import { describeAccountSummary } from "./account-summary.ts";

describe("describeAccountSummary", () => {
  it("reports local-only storage without action when sync is not configured", () => {
    const r = describeAccountSummary({ syncConfigured: false, status: "local", email: null, sync: "idle", pending: 0 });
    assert.equal(r.titleKey, "Saved on this device");
    assert.equal(r.hintKey, "Sync isn’t set up for this copy of StudyFlow.");
    assert.equal(r.actionKey, null);
    assert.equal(r.tone, "muted");
  });

  it("reports loading state while checking sign-in", () => {
    const r = describeAccountSummary({ syncConfigured: true, status: "loading", email: null, sync: "idle", pending: 0 });
    assert.equal(r.titleKey, "Account");
    assert.equal(r.hintKey, "Checking your sign-in…");
    assert.equal(r.actionKey, null);
  });

  it("prompts sign-in when signed out with sync configured", () => {
    const r = describeAccountSummary({ syncConfigured: true, status: "local", email: null, sync: "idle", pending: 0 });
    assert.equal(r.titleKey, "Not signed in");
    assert.equal(r.hintKey, "Sign in to sync your tasks and notes across devices.");
    assert.equal(r.actionKey, "Sign in");
  });

  it("shows signed-in email and synced status when idle, falling back to Account when email is null", () => {
    const r = describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "idle", pending: 0 });
    assert.equal(r.titleText, "a@b.com");
    assert.equal(r.hintKey, "Everything is saved to your account.");
    assert.equal(r.actionKey, "Account");
    assert.equal(r.tone, "success");

    const noEmail = describeAccountSummary({ syncConfigured: true, status: "signed-in", email: null, sync: "idle", pending: 0 });
    assert.equal(noEmail.titleText, null);
    assert.equal(noEmail.titleKey, "Account");
  });

  it("handles syncing, offline with/without pending, and error states", () => {
    const syncing = describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "syncing", pending: 1 });
    assert.equal(syncing.hintKey, "Saving your latest changes…");
    assert.equal(syncing.tone, "muted");

    const offline0 = describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "offline", pending: 0 });
    assert.equal(offline0.hintKey, "You’re offline.");
    assert.equal(offline0.pendingCount, 0);

    const offline3 = describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "offline", pending: 3 });
    assert.equal(offline3.hintKey, "offline-pending");
    assert.equal(offline3.pendingCount, 3);

    const err = describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "error", pending: 2 });
    assert.equal(err.hintKey, "Some changes couldn’t sync. StudyFlow keeps retrying.");
    assert.equal(err.tone, "danger");
  });

  it("maps every returned translation key to a non-empty Thai string", () => {
    const cases = [
      describeAccountSummary({ syncConfigured: false, status: "local", email: null, sync: "idle", pending: 0 }),
      describeAccountSummary({ syncConfigured: true, status: "loading", email: null, sync: "idle", pending: 0 }),
      describeAccountSummary({ syncConfigured: true, status: "local", email: null, sync: "idle", pending: 0 }),
      describeAccountSummary({ syncConfigured: true, status: "signed-in", email: null, sync: "idle", pending: 0 }),
      describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "syncing", pending: 1 }),
      describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "offline", pending: 0 }),
      describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "error", pending: 0 }),
    ];
    for (const c of cases) {
      assert.ok(TH[c.titleKey]?.trim(), `Missing Thai key: ${c.titleKey}`);
      if (c.hintKey !== "offline-pending") {
        assert.ok(TH[c.hintKey]?.trim(), `Missing Thai key: ${c.hintKey}`);
      }
      if (c.actionKey) {
        assert.ok(TH[c.actionKey]?.trim(), `Missing Thai key: ${c.actionKey}`);
      }
    }
  });
});
