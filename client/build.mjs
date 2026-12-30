// Standalone client bundle: Bun.build with the Tailwind CSS plugin.
// (On the Muse platform the host SDK owns bundling; the output shape —
// client/dist/index.html plus hashed assets — is the same.)

import tailwind from "bun-plugin-tailwind";

const result = await Bun.build({
  entrypoints: ["./client/index.html"],
  outdir: "./client/dist",
  target: "browser",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [tailwind],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
console.log(`built ${result.outputs.length} files into client/dist`);
