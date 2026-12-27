import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

// Keep this demo's database, encryption key and dependencies outside the app.
function run(...args) {
  const child = spawnSync(process.execPath, [resolve(".local/node_modules/n8n/bin/n8n"), ...args], {
    stdio: "inherit",
    env: {
      ...process.env,
      N8N_USER_FOLDER: resolve(".local"),
      DB_TYPE: "sqlite",
      DB_SQLITE_DATABASE: "database.sqlite",
      N8N_LISTEN_ADDRESS: "127.0.0.1",
      N8N_PORT: "5678",
      N8N_DIAGNOSTICS_ENABLED: "false",
      N8N_VERSION_NOTIFICATIONS_ENABLED: "false",
      N8N_TEMPLATES_ENABLED: "false",
    },
  });
  if (child.status !== 0) process.exit(child.status ?? 1);
}

if (process.argv.includes("--import")) {
  run("import:workflow", "--input=n8n/vidyutgo.json");
  run("publish:workflow", "--id=VidyutGoEnquiry1");
} else {
  run("start");
}
