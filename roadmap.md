# Email reliability
## SaaS contacts and registrations
- [x] Display owner name, phone and email in SaaS administration with contact links; school phone is labeled as fallback when owner phone is missing.
- [ ] Apply prepared new-school notification trigger (blocked: Lovable Cloud paused, resumption question skipped).
- [ ] Verify authenticated contact lookup and notification creation (blocked: Lovable Cloud paused).

- [x] Check authentication, parent alerts, reminders, communications, payslips and scheduled exports in source; inspect legacy database email functions and scheduled jobs.
- [x] Stop failed sends being reported or recorded as successful for future notifications.
- [x] Run targeted tests and verify public availability without changing existing records (public service returns 404; authenticated UI check blocked by unavailable account session).
- [ ] Publish and confirm real email receipt (requires user publication and a test recipient).