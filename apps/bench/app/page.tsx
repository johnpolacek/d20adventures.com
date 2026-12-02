import { Bench } from "./bench"
import "./looks/looks.css"

// The picks from the explorations under /looks: Quest Board on Lit Cards, the Sepia Die between D20 and Bench in place
// of the header strip, and the Small Die rule.
export default function Home() {
  return <Bench look={4} ground="g" mark={1} rule="g" />
}
