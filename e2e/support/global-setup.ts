// Every run starts from the seeded snapshot. reset() refuses unless the target is the
// disposable ems-e2e stack (guard database + compose label), see e2e/stack/lib.mjs.
export default async function globalSetup() {
  process.env.EMS_E2E = "true";
  if (process.env.E2E_SKIP_RESET === "true") return;
  const { reset } = await import("../stack/stack.mjs");
  await reset();
}
