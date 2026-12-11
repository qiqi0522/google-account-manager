import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** Scan source candidates and fail without printing any matched credential contents. */
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const patterns = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\bgh[pousr]_[0-9A-Za-z]{30,}\b/,
  /[A-Za-z0-9._%+-]+@(?:gmail|googlemail)\.com----[^\r\n]+----[^\r\n]*----[A-Z2-7 ]{16,}/i,
];
const failures = [];
for (const file of files) {
  if (/\.(?:png|ico|lock)$/.test(file) || file.startsWith("docs/audits/")) continue;
  const source = readFileSync(file, "utf8");
  if (patterns.some((pattern) => pattern.test(source))) failures.push(file);
}
if (failures.length) {
  process.stderr.write(`Potential credentials detected in ${failures.join(", ")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Secret pattern scan passed (${files.length} source candidates).\n`);
}
