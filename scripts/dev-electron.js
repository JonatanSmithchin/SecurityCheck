const { spawn } = require("child_process");

const hasDisplay = Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);

if (!hasDisplay) {
  console.log(
    [
      "Electron development skipped: no graphical display detected.",
      "The Vite renderer will keep running for browser-based UI work.",
      "To launch the desktop shell, run this in a session with DISPLAY/WAYLAND available.",
    ].join("\n"),
  );

  process.stdin.resume();
  process.on("SIGINT", () => process.exit(0));
  process.on("SIGTERM", () => process.exit(0));
  return;
}

const child = spawn(
  "electron",
  ["--no-sandbox", "."],
  {
    stdio: "inherit",
    shell: true,
    env: process.env,
  },
);

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
