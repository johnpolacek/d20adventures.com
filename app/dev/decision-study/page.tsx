import { notFound } from "next/navigation"
import { isDev } from "@/lib/auth-utils"
import { DecisionStudy } from "./decision-study"

export default function DecisionPage() {
  if (!isDev()) notFound()
  return <DecisionStudy />
}
