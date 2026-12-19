// Only export the public release evidence. Raw logs and candidate files stay local.
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"

const root = join(process.env.D20_BENCH_DATA_DIR ?? "data", "archive")
if (existsSync(root)) {
  for (const suite of readdirSync(root).filter(id => /^bench-v\d+$/.test(id))) {
    const dir = join(root, suite)
    const details = join(dir, "details")
    const files = existsSync(details) ? readdirSync(details).filter(f => /^[\w.-]+\.json$/.test(f)).map(f => join("details", f)) : []
    for (const file of ["cases.json", "sent.json", "results.json", ...files]) {
      const dest = join("out", "evidence", suite, file)
      if (!existsSync(join(dir, file))) continue
      mkdirSync(dirname(dest), { recursive: true })
      copyFileSync(join(dir, file), dest)
    }
  }
}
