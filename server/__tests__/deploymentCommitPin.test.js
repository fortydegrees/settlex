import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const script = fs.readFileSync(new URL("../../infra/scripts/deploy-prod-from-git.sh", import.meta.url), "utf8");
const workflow = fs.readFileSync(new URL("../../.github/workflows/deploy-prod.yml", import.meta.url), "utf8");
const fastCommand = JSON.parse(fs.readFileSync(new URL("../../package.json", import.meta.url))).scripts["deploy:prod:fast"];
const envKeys = ["DATABASE_URL", "POSTGRES_DB", "POSTGRES_USER", "POSTGRES_PASSWORD", "PUBLIC_APP_URL", "NEXT_PUBLIC_GAME_SERVER_ORIGIN", "GAME_SERVER_INTERNAL_URL", "SITE_HOST", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "VAPID_SUBJECT", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"];
const writeTestEnv = (root) => fs.writeFileSync(path.join(root, ".env.prod"), envKeys.map(key => `${key}=test`).join("\n"));

describe("verified deployment commit pin", () => {
  it.each([["actions", 0], ["actions", 19], ["fast", 0], ["fast", 19]])(
    "%s runs the entire SSH deployment after backup reads stdin (deploy exit %s)", (lane, deployExit) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "settlehex-deploy-stdin-"));
    const bin = path.join(root, "bin");
    const scripts = path.join(root, "infra/scripts");
    fs.mkdirSync(bin);
    fs.mkdirSync(scripts, { recursive: true });
    fs.mkdirSync(path.join(root, ".git"));
    fs.writeFileSync(path.join(root, "infra/docker-compose.prod.yml"), "services: {}\n");
    fs.mkdirSync(path.join(root, "app/_features/home"), { recursive: true });
    fs.writeFileSync(path.join(root, "app/_features/home/release-notes.json"), "{}");
    writeTestEnv(root);
    fs.writeFileSync(path.join(scripts, "deploy-prod-from-git.sh"), script);
    const commandLog = path.join(root, "commands.log");
    const executable = (file, contents) => fs.writeFileSync(file, contents, { mode: 0o755 });
    executable(path.join(bin, "ssh"), '#!/bin/sh\nshift\nexec bash -c "$1"\n');
    executable(path.join(bin, "git"), `#!/bin/sh
printf 'git %s\\n' "$*" >> "$COMMAND_LOG"
case "$*" in
  'rev-parse --verify HEAD'|'rev-parse HEAD') echo old-head ;;
  'rev-parse origin/main') echo verified-head ;;
  'diff --name-only old-head verified-head --') echo package.json ;;
esac
`);
    executable(path.join(bin, "docker"), `#!/bin/sh
case "$*" in
  *pg_dump*) cat >/dev/null; echo test-database-backup ;;
esac
`);
    executable(path.join(bin, "curl"), '#!/bin/sh\nexit 0\n');
    executable(path.join(scripts, "deploy-prod.sh"), `#!/bin/sh
echo APP_DEPLOYED >> "$COMMAND_LOG"
exit ${deployExit}
`);
    try {
      const sshCommand = lane === "fast"
        ? fastCommand.replace("/srv/settlex", root)
        : workflow.split("\n").find(line => line.trimStart().startsWith('ssh "$OCI_USER@$OCI_HOST"'))?.trim();
      expect(sshCommand).toBeTruthy();
      const result = spawnSync("bash", ["-c", sshCommand], {
        cwd: root, encoding: "utf8",
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, OCI_USER: "test", OCI_HOST: "test", OCI_APP_DIR: root, SETTLEHEX_BUILD_SHA: "verified-head", COMMAND_LOG: commandLog },
      });
      const commands = fs.readFileSync(commandLog, "utf8");
      expect(commands).toContain("git reset --hard verified-head");
      expect(commands).toContain("APP_DEPLOYED");
      expect(result.status).toBe(deployExit);
      if (deployExit === 0) expect(result.stdout).toContain("Live health check passed");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it.each(["old-head", ""])("refuses a changed remote head before touching local files or Docker (%s)", (oldHead) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "settlehex-deploy-pin-"));
    const bin = path.join(root, "bin");
    fs.mkdirSync(bin);
    fs.mkdirSync(path.join(root, ".git"));
    writeTestEnv(root);
    const commandLog = path.join(root, "commands.log");
    fs.writeFileSync(path.join(bin, "git"), `#!/bin/sh
printf 'git %s\\n' "$*" >> "$COMMAND_LOG"
case "$*" in
  'rev-parse --verify HEAD'|'rev-parse HEAD') [ -n "$OLD_HEAD" ] || exit 1; echo "$OLD_HEAD" ;;
  'rev-parse origin/main') echo unverified-new-head ;;
esac
`, { mode: 0o755 });
    fs.writeFileSync(path.join(bin, "docker"), `#!/bin/sh
printf 'docker %s\\n' "$*" >> "$COMMAND_LOG"
`, { mode: 0o755 });
    try {
      const result = spawnSync("bash", ["-s"], {
        input: script, cwd: root, encoding: "utf8",
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, SETTLEHEX_ROOT_DIR: root, SETTLEHEX_DEPLOY_EXPECTED_SHA: "verified-head", COMMAND_LOG: commandLog, OLD_HEAD: oldHead },
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("no longer matches the verified commit");
      const commands = fs.readFileSync(commandLog, "utf8");
      expect(commands).not.toContain("git reset");
      expect(commands).not.toContain("git clean");
      expect(commands).not.toContain("docker ");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("bootstraps the verified commit in a new host directory with its env file", () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), "settlehex-first-deploy-"));
    const remote = path.join(temp, "remote");
    const host = path.join(temp, "host");
    const bin = path.join(temp, "bin");
    try {
      for (const dir of [remote, host, bin]) fs.mkdirSync(dir);
      fs.mkdirSync(path.join(remote, "infra/scripts"), { recursive: true });
      fs.writeFileSync(path.join(remote, "infra/docker-compose.prod.yml"), "services: {}\n");
      fs.writeFileSync(path.join(remote, "infra/scripts/deploy-prod.sh"), "#!/bin/sh\necho started-first-deployment\n", { mode: 0o755 });
      const git = (...args) => execFileSync("git", args, { cwd: remote, encoding: "utf8" });
      git("init", "-q", "-b", "main");
      git("add", "infra");
      git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "core.hooksPath=/dev/null", "commit", "-qm", "fixture", "--no-gpg-sign");
      const sha = git("rev-parse", "HEAD").trim();
      for (const name of ["curl", "docker"]) {
        fs.writeFileSync(path.join(bin, name), "#!/bin/sh\ntest -f infra/docker-compose.prod.yml\n", { mode: 0o755 });
      }
      writeTestEnv(host);
      fs.writeFileSync(path.join(host, "operator-note"), "keep");
      const result = spawnSync("bash", ["-c", script], {
        cwd: host, encoding: "utf8",
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, SETTLEHEX_DEPLOY_REPO_URL: remote, SETTLEHEX_DEPLOY_EXPECTED_SHA: sha }
      });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toContain("started-first-deployment");
      expect(fs.readFileSync(path.join(host, "operator-note"), "utf8")).toBe("keep");
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });
});
