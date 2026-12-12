// The database port of "npm run auth:local" and the message shown when its
// database cannot start. Kept apart from auth-local.ts so tests can read it
// without starting a database.

export const DEFAULT_AUTH_LOCAL_DB_PORT = 54331;

// AUTH_LOCAL_DB_PORT chooses another port; unset or empty keeps 54331.
export function authLocalDbPort(env: Record<string, string | undefined>) {
  const raw = env.AUTH_LOCAL_DB_PORT?.trim();
  if (!raw) return DEFAULT_AUTH_LOCAL_DB_PORT;
  const port = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error(
      `AUTH_LOCAL_DB_PORT must be a whole number from 1024 to 65535 (got "${raw.slice(0, 20)}").`,
    );
  return port;
}

// The database's own last lines, then one hint on choosing another port.
export function databaseStartFailure(port: number, log: string[]) {
  const lines = log
    .join("\n")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-8);
  return [
    `The launcher's database could not start on 127.0.0.1:${port}.`,
    ...(lines.length
      ? ["The database said:", ...lines.map((line) => `  ${line}`)]
      : []),
    `Hint: port ${port} may be taken by another program or reserved by the system ` +
      "(on Windows: netsh int ipv4 show excludedportrange protocol=tcp). " +
      "Choose another port and start again, for example in PowerShell: " +
      '$env:AUTH_LOCAL_DB_PORT = "55432"; npm run auth:local ' +
      "(macOS or Linux: AUTH_LOCAL_DB_PORT=55432 npm run auth:local).",
  ].join("\n");
}
