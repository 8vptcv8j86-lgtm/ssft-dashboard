export default function LegalPage({
  kind,
  onNavigate,
}: {
  kind: 'privacy' | 'terms'
  onNavigate: (path: string) => void
}) {
  const isPrivacy = kind === 'privacy'

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img className="logo-mark" src="/ssft-shield.png" alt="" />
          <div className="brand-text">
            <strong>South Shore</strong>
            <span><em>FIN</em><b>TECH</b></span>
            <small className="desktop-only">Innovation at the coast</small>
          </div>
        </div>
        <div className="top-actions">
          <button type="button" className="nav-btn active" onClick={() => onNavigate('/')}>
            Back to Dashboard
          </button>
        </div>
      </header>

      <main className="page legal-page">
        <div className="page-head">
          <h1>{isPrivacy ? 'Privacy Policy' : 'Terms of Service'}</h1>
          <span className="tag tag-sample">Draft</span>
        </div>

        <div className="card stack">
          <p className="muted" style={{ margin: 0 }}>
            Draft · Effective date: December 31, 2026 · South Shore FinTech (USVI LLC formation in progress), St. Croix, U.S. Virgin Islands · Contact: namelocr6@gmail.com. Legal counsel review is recommended before commercial launch.
          </p>

          {isPrivacy ? (
            <>
              <section>
                <h2>1. What this service does</h2>
                <p>
                  South Shore FinTech provides a maritime trade compliance screening dashboard and ClearManifest Agent. When you submit a manifest, party name, phone number, email address, street address, IMO number, or route, the app screens those fields against public U.S. government lists: the OFAC Specially Designated Nationals (SDN) list, the OFAC Consolidated (non-SDN) list, and the Trade.gov Consolidated Screening List (CSL).
                </p>
              </section>

              <section>
                <h2>2. Data handling and storage</h2>
                <p>
                  <strong>Manifests and Agent screens:</strong> The original Manifests screening form and ClearManifest Agent still process a request in memory and do not save that one-off query.
                </p>
                <p>
                  <strong>Review pipeline storage:</strong> When you run the Review queue, South Shore FinTech stores the extracted manifest, screening result, investigator notes, vessel checks, watch alerts, and audit file in Netlify Blobs for this site. That storage is required so the watch agent can re-screen past shipments when OFAC or Trade.gov lists change, and so a dated audit record can be exported. There is still no customer account database.
                </p>
                <p>
                  <strong>AI processing (Netlify AI Gateway):</strong> When you use ClearManifest Agent, your question and the sanitized manifest data are sent through Netlify AI Gateway to a hosted language model to generate plain-English explanations and report drafts. Do not upload sensitive personal data (such as passport numbers, Social Security numbers, or payment credentials) into this demo.
                </p>
                <p>
                  <strong>Hosting logs:</strong> This site is hosted on Netlify. Netlify automatically retains standard web request and serverless function logs (such as IP address, timestamps, and HTTP status codes) under Netlify&apos;s own infrastructure retention policies. Application error logs redact email addresses and phone numbers before writing.
                </p>
              </section>

              <section>
                <h2>3. Accounts, cookies, and tracking</h2>
                <p>
                  This app has no customer accounts or passwords. Owner access to stored review data is protected by a passkey (Face ID) and an access-code fallback. After a successful sign-in, the site stores an HttpOnly access cookie for 90 days. We do not use advertising trackers, third-party marketing pixels, or analytics cookies. Only strictly necessary hosting/browser mechanics required to serve the site and API responses are used.
                </p>
              </section>

              <section>
                <h2>4. Paid human review service</h2>
                <p>
                  If you separately engage South Shore FinTech for the paid $500 10-manifest human review service via email, any redacted manifests you send by email are used solely to perform that review and deliver your report.
                </p>
              </section>

              <section>
                <h2>5. Contact</h2>
                <p>
                  Questions or privacy requests may be sent to <strong>namelocr6@gmail.com</strong> (South Shore FinTech, St. Croix, U.S. Virgin Islands).
                </p>
              </section>
            </>
          ) : (
            <>
              <section>
                <h2>1. Scope of service &amp; no legal advice</h2>
                <p>
                  South Shore FinTech (USVI LLC formation in progress, St. Croix, U.S. Virgin Islands) offers this maritime compliance screening dashboard, ClearManifest Agent, and an optional $500 prepaid 10-manifest human review service.
                </p>
                <p>
                  <strong>No legal advice or customs brokerage determination:</strong> All screening outputs, AI explanations, Jones Act routing notes, IMO check-digit checks, and review reports are informational screening support only. South Shore FinTech is not a law firm or licensed customs broker, and nothing on this site constitutes legal advice, a customs entry determination, or an official OFAC or Trade.gov clearance.
                </p>
              </section>

              <section>
                <h2>2. Human review requirement</h2>
                <p>
                  Automated screening cannot replace human compliance judgment. You are solely responsible for verifying every Blocked or Needs review finding, confirming beneficial ownership and identifiers, and complying with OFAC regulations, Export Administration Regulations, and the Jones Act (46 U.S.C. 55101–55102).
                </p>
              </section>

              <section>
                <h2>3. Acceptable use</h2>
                <p>
                  You agree to use this site only for lawful maritime trade compliance screening. You may not attempt to bypass rate limits, upload oversized or malicious payloads, probe or inject instructions into the AI agent, scrape or disrupt the service, or upload sensitive personal data unrelated to manifest screening.
                </p>
              </section>

              <section>
                <h2>4. Third-party data &amp; availability</h2>
                <p>
                  Screening relies on public U.S. government files (OFAC and Trade.gov) and Netlify AI Gateway. We do not guarantee uninterrupted uptime, real-time list completeness, or error-free AI explanations. If the AI model is unavailable, the app falls back to deterministic screening output.
                </p>
              </section>

              <section>
                <h2>5. Limitation of liability</h2>
                <p>
                  This demo service is provided &ldquo;AS IS&rdquo; and &ldquo;AS AVAILABLE&rdquo; without warranties of any kind, express or implied. To the maximum extent permitted by applicable law, South Shore FinTech shall not be liable for any indirect, incidental, special, consequential, or punitive damages, fines, cargo delays, seizures, or lost profits arising from your use of or reliance on this site. For any paid human review engagement, total liability is limited to the fees actually paid for that engagement.
                </p>
              </section>

              <section>
                <h2>6. Contact</h2>
                <p>
                  South Shore FinTech (USVI LLC formation in progress), St. Croix, U.S. Virgin Islands · <strong>namelocr6@gmail.com</strong>.
                </p>
              </section>
            </>
          )}

          <div className="legal-links">
            <button type="button" className="btn btn-secondary" onClick={() => onNavigate('/')}>
              Return to Dashboard
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onNavigate(isPrivacy ? '/terms' : '/privacy')}
            >
              {isPrivacy ? 'Read Terms of Service' : 'Read Privacy Policy'}
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}
