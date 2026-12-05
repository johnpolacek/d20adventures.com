import { LedgerShell } from "@/components/layout/ledger-page"
import { TitlePage } from "@/components/updates/title-page"
import UnsubscribeForm from "./unsubscribe-form"

/** A page that is used, not played, so it wears Ledger: a plain title page, then the form in the reading column. */
export default function UnsubscribePage() {
  return (
    <LedgerShell>
      <TitlePage>
        <p className="up-label">Mailing List</p>
        <h1>Unsubscribe</h1>
        <p className="vn-head-as">Enter your email and we’ll stop sending updates.</p>
      </TitlePage>
      <div className="up-layout">
        <div className="up-main ul-contact">
          <UnsubscribeForm />
        </div>
      </div>
    </LedgerShell>
  )
}
