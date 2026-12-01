/** Where the reader's choice of Ledger's light or dark look is kept. The key predates the name Ledger. */
export const LEDGER_THEME_KEY = "update-theme"

/**
 * Sets `data-update-theme` on <html> before the first paint: the reader's saved choice, or their system's. Each site
 * that wears Ledger runs it in its <head>. Only pages in Ledger have a light and a dark look (ledger.css beside this).
 */
export const ledgerThemeScript = `(function(){var t;try{t=localStorage.getItem("${LEDGER_THEME_KEY}")}catch(e){}if(t!=="light"&&t!=="dark")t=window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.setAttribute("data-update-theme",t)})()`
