import { run } from "./run.ts";

try {
  const { code, output } = run(process.argv.slice(2));
  console.log(output);
  process.exitCode = code;
} catch (error) {
  console.error(`capy-doctor: ${(error as Error).message}`);
  process.exitCode = 2;
}
