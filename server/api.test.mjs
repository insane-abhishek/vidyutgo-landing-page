import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createApp } from "./api.mjs";
import { openDatabase, asMember } from "./database.mjs";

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
});
