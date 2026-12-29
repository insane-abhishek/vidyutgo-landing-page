import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createApp } from "./api.mjs";
import { openDatabase, asMember, setReviewer } from "./database.mjs";

test("private inventory with a disk database", async t => {
  const path = await mkdtemp(join(tmpdir(), "vidyutgo-"));
  let db, server;
  async function start() {
    db = await openDatabase(path);
    server = createApp(db).listen(0, "127.0.0.1");
    await once(server, "listening");
  }
  async function stop() {
    await new Promise(resolve => server.close(resolve));
    await db.close();
  }
  await start();
  t.after(async () => {
    await stop();
    await rm(path, { recursive: true, force: true });
  });
  async function call(route, status, cookie = "", data, method = data ? "POST" : "GET") {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/market/${route}`, {
      method, body: JSON.stringify(data),
      headers: { cookie, origin: "http://127.0.0.1:8080", "content-type": "application/json" },
    });
    const body = await response.json();
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(body)}`);
    const header = response.headers.get("set-cookie");
    if (header && route !== "logout") {
      assert.match(header, /HttpOnly.*SameSite=Strict/);
      return header.split(";")[0];
    }
    return body;
  }
  const password = randomUUID();
  const credentials = { email: "host@example.test", password };
  const account = { ...credentials, name: "Host", host: true };
  const host = await call("signup", 200, "", account);
  const driver = await call("signup", 200, "", { ...account, email: "driver@example.test", host: false });
  const other = await call("signup", 200, "", { ...account, email: "another@example.test" });
  const profile = await call("me", 200, host);
  const second = await call("me", 200, other);
  const driverProfile = await call("me", 200, driver);
  await t.test("driver profile and garage are private, validated and persistent", async () => {
    const ev = { model: "Sample EV", battery: 30.25, connector: "Type 2" };
    await call("vehicles", 401);
    await call("me", 400, driver, { name: "Driver", can_review: true }, "PUT");
    await call("me", 400, driver, { name: " " }, "PUT");
    await call("me", 200, driver, { name: "Test driver" }, "PUT");
    await call("vehicles", 400, driver, { ...ev, owner_id: profile.id });
    await call("vehicles", 400, driver, { ...ev, battery: -1 });
    await call("vehicles", 400, driver, { ...ev, connector: "other" });
    const [first] = await call("vehicles", 200, driver, ev);
    const [, secondCar] = await call("vehicles", 200, driver, { ...ev, model: "Second EV" });
    const car = `vehicles/${secondCar.id}`;
    assert.deepEqual(await call("vehicles", 200, host), []);
    await call(car, 404, host, ev, "PUT");
    await call(car, 404, host, {}, "DELETE");
    await call(`${car}/default`, 404, host, {});
    await asMember(db, profile.id, async tx => {
      assert.deepEqual((await tx.query("SELECT * FROM vehicles")).rows, []);
      assert.deepEqual((await tx.query("DELETE FROM vehicles RETURNING id")).rows, []);
    });
    await call(`${car}/default`, 200, driver, {});
    const edited = { ...ev, model: "Updated EV", connector: "CCS2" };
    await call(car, 200, driver, edited, "PUT");
    await stop();
    await start();
    assert.equal((await call("me", 200, driver)).name, "Test driver");
    assert.equal((await call("me", 200, host)).name, profile.name);
    assert.deepEqual(await call("vehicles", 200, driver), [{ ...edited, id: secondCar.id }, first]);
    assert.deepEqual(await call(car, 200, driver, {}, "DELETE"), [first]);
    assert.deepEqual(await call(`vehicles/${first.id}`, 200, driver, {}, "DELETE"), []);
  });
  const draft = { title: "Sample charger", city: "Mysuru", site: "Home", connector: "Type 2", price: 12.25, power: 7.4 };
  await t.test("capabilities, anonymous access and authentication", async () => {
    assert.ok(profile.can_host && profile.can_drive);
    assert.ok(!driverProfile.can_host && driverProfile.can_drive);
    await call("me", 401);
    await call("listings", 401);
    await call("listings", 401, "", draft);
    await call("signup", 409, "", account);
    await call("login", 401, "", { ...credentials, password: randomUUID() });
    await call("signup", 400, "", { ...account, password: "bad" });
  });
  await t.test("driver restrictions and strict input validation", async () => {
    await call("listings", 403, driver);
    await call("listings", 403, driver, draft);
    await call("listings", 400, host, { ...draft, owner_id: second.id });
    await call("listings", 400, host, { ...draft, price: -1 });
    await call("listings", 400, host, { ...draft, address: "dummy" });
  });
  const item = await call("listings", 201, host, draft);
  const route = `listings/${item.id}`;
  await t.test("other host cannot read, edit or delete", async () => {
    assert.deepEqual(await call("listings", 200, other), []);
    await call(route, 404, other, draft, "PUT");
    await call(route, 404, other, {}, "DELETE");
    assert.deepEqual(await call("listings", 200, host), [item]);
  });
  await t.test("RLS independently restricts unfiltered SQL and rejects forged ownership", async () => {
    await asMember(db, second.id, async tx => {
      assert.deepEqual((await tx.query("SELECT id FROM profiles")).rows, [{ id: second.id }]);
      assert.deepEqual((await tx.query("SELECT * FROM listings")).rows, []);
      assert.deepEqual((await tx.query("UPDATE listings SET price=0 RETURNING id")).rows, []);
      assert.deepEqual((await tx.query("DELETE FROM listings RETURNING id")).rows, []);
    });
    for (const uid of [second.id, driverProfile.id]) {
      await assert.rejects(asMember(db, uid, tx => tx.query(
        `INSERT INTO listings(owner_id,title,city,site,connector,power,price)
         VALUES($1,'Fake','Pune','Home','Type 2',7,10)`,
        [uid === second.id ? profile.id : uid])), { code: "42501" });
    }
    await assert.rejects(asMember(db, profile.id, tx => tx.query("SELECT * FROM sessions")), { code: "42501" });
  });
  await t.test("edit and reopen database, logout, login and delete", async () => {
    const updated = await call(route, 200, host, { ...draft, price: 15 }, "PUT");
    assert.equal(updated.price, 15);
    await stop();
    await start();
    assert.deepEqual(await call("me", 200, host), profile);
    assert.deepEqual(await call("listings", 200, host), [updated]);
    await call("logout", 200, host, {});
    await call("me", 401, host);
    const fresh = await call("login", 200, "", credentials);
    assert.notEqual(fresh, host);
    await call(route, 200, fresh, {}, "DELETE");
    assert.deepEqual(await call("listings", 200, fresh), []);
  });
  const adminLogin = { email: "reviewer@example.test", password: randomUUID() };
  const initial = await call("signup", 200, "", { ...adminLogin, name: "Reviewer", host: false });
  const adminProfile = await call("me", 200, initial);
  await setReviewer(db, adminProfile.id, true);
  await call("me", 401, initial);
  const admin = await call("login", 200, "", adminLogin);
  const owner = await call("login", 200, "", credentials);
  const charger = await call("listings", 201, owner, draft);
  const pathFor = `listings/${charger.id}`;
  const submit = `${pathFor}/submit`;
  const visibility = `${pathFor}/visibility`;
  const publish = { discoverable: true };
  const approve = { decision: "approved", reason: "Sample details complete" };
  await t.test("no role or status escalation; only the owner can submit", async () => {
    assert.equal(charger.status, "draft");
    await call("discovery", 401);
    await call(visibility, 404, owner, publish, "PUT");
    assert.deepEqual(await call("discovery", 200, driver), []);
    assert.deepEqual(await call("reviews", 200, admin), []);
    await call("reviews", 401);
    await call("signup", 400, "", { ...account, can_review: true });
    await call("listings", 400, owner, { ...draft, status: "approved" });
    await call(pathFor, 400, owner, { ...draft, status: "approved" }, "PUT");
    await call(submit, 409, other, {});
    await call(submit, 403, driver, {});
    await call(submit, 403, admin, {});
    await assert.rejects(setReviewer(db, profile.id, true), /non-host/);
    await assert.rejects(asMember(db, profile.id, tx => tx.query("UPDATE profiles SET can_review=true")), { code: "42501" });
    await assert.rejects(asMember(db, profile.id, tx => tx.query("UPDATE listings SET status='approved'")), { code: "42501" });
  });
  assert.equal((await call(submit, 200, owner, {})).status, "pending");
  const [pending] = await call("reviews", 200, admin);
  const decisionPath = `reviews/${pending.submission_id}`;
  await t.test("locked pending details and restricted queue and decisions", async () => {
    assert.equal(pending.host_name, "Host");
    await call(visibility, 404, owner, publish, "PUT");
    assert.deepEqual(await call("discovery", 200, driver), []);
    await call("me", 409, owner, { name: "Changed while pending" }, "PUT");
    assert.equal(pending.email, undefined);
    await call(submit, 409, owner, {});
    await call(pathFor, 404, owner, { ...draft, price: 16 }, "PUT");
    for (const user of [owner, other, driver]) {
      await call("reviews", 403, user);
      await call(decisionPath, 403, user, approve);
    }
    await asMember(db, profile.id, async tx => {
      assert.deepEqual((await tx.query("SELECT * FROM review_queue()")).rows, []);
      const { rows } = await tx.query("SELECT decide_review($1,'approved','self') AS result", [pending.submission_id]);
      assert.equal(rows[0].result, null);
    });
    await call(decisionPath, 400, admin, { ...approve, reason: " " });
    await call(decisionPath, 400, admin, { decision: "rejected" });
    await call(decisionPath, 200, admin, { decision: "rejected", reason: "Correct the price" });
    await call(decisionPath, 409, admin, approve);
  });
  await t.test("persist rejection, correct, resubmit and prevent stale decisions", async () => {
    await stop();
    await start();
    const [rejected] = await call("listings", 200, owner);
    assert.equal(rejected.status, "rejected");
    await call(visibility, 404, owner, publish, "PUT");
    assert.deepEqual(await call("discovery", 200, driver), []);
    assert.equal(rejected.reason, "Correct the price");
    const corrected = await call(pathFor, 200, owner, { ...draft, price: 16 }, "PUT");
    assert.equal(corrected.status, "draft");
    assert.equal(corrected.reason, null);
    await call(submit, 200, owner, {});
    const [current] = await call("reviews", 200, admin);
    assert.notEqual(current.submission_id, pending.submission_id);
    await call(decisionPath, 409, admin, approve);
    await call(`reviews/${current.submission_id}`, 200, admin, approve);
    assert.deepEqual(await call("reviews", 200, admin), []);
  });
  await t.test("persist approval; no-op preserves it and material edits require new review", async () => {
    await stop();
    await start();
    const [approved] = await call("listings", 200, owner);
    assert.equal(approved.status, "approved");
    assert.equal(approved.reason, approve.reason);
    assert.deepEqual(await call("discovery", 200, driver), []);
    await call(visibility, 404, other, publish, "PUT");
    await call(visibility, 403, driver, publish, "PUT");
    await call(visibility, 200, owner, publish, "PUT");
    await stop();
    await start();
    assert.deepEqual(await call("discovery", 200, driver), [{
      id: charger.id, city: "Mysuru", lat: 12.2958, lng: 76.6394,
      site: draft.site, connector: draft.connector, power: draft.power, price: 16,
    }]);
    await call(visibility, 200, owner, { discoverable: false }, "PUT");
    assert.deepEqual(await call("discovery", 200, driver), []);
    await call(visibility, 200, owner, publish, "PUT");
    await call(submit, 409, owner, {});
    assert.equal((await call(pathFor, 200, owner, { ...draft, price: 16 }, "PUT")).status, "approved");
    const changed = await call(pathFor, 200, owner, draft, "PUT");
    assert.equal(changed.status, "draft");
    assert.equal(changed.discoverable, false);
    assert.deepEqual(await call("discovery", 200, driver), []);
    assert.equal(changed.reason, null);
    await setReviewer(db, adminProfile.id, false);
    await call("reviews", 401, admin);
  });
});
