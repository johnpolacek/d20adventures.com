import { packKtx2 } from "./gltf"

async function main() {
  for (const file of process.argv.slice(2)) await packKtx2(file)
}
main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
