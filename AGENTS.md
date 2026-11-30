# Architecture rules
- Share notification acceptance and feedback in a browser-safe outcome module so every sending screen distinguishes failed, partial and accepted sends consistently.
- Load the generated privileged database client inside authorized notification handlers; this avoids hand-built client configuration diverging from the managed runtime.- Route stored text through the shared safe-output helpers (color validation, spreadsheet formula neutralizing, private document links) so printed and exported data never executes.
- Scheduled public hooks authenticate with the server service credential, never the publishable key, because the publishable key is visible to every browser.
- Resolve SaaS founder contacts from each school's earliest registration profile under existing superadmin RLS; this avoids mixing school contacts with later joined members.
