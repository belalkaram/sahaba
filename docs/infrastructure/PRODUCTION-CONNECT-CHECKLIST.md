# Production Connection Checklist — Google Drive/Meet (SEG-11) & SMTP/Ops (SEG-12)

Everything in the application and server templates is wired and ready for drop-in credentials on `sahabaplatform.com`.
Once you create/rotate the external credentials below, paste them into the server `.env` and run the single verification command at the bottom.

---

## 1. Google Drive & Google Meet (SEG-11 / ADR-008 / ADR-009)

In **Google Cloud Console → APIs & Services → Credentials**:

1. **Authorized redirect URI (exact match):**
   ```text
   https://api.sahabaplatform.com/api/v1/integrations/google/callback
   ```
2. **Authorized JavaScript origins:**
   ```text
   https://sahabaplatform.com
   https://api.sahabaplatform.com
   ```
3. **OAuth Consent Screen (Production):**
   - Home page URL: `https://sahabaplatform.com`
   - Privacy policy URL: `https://sahabaplatform.com/privacy`
   - Terms of service URL: `https://sahabaplatform.com/terms`
   - Authorized domain: `sahabaplatform.com` (verified in Google Search Console)
   - Required scopes (already configured in `apps/api/config/services.php`):
     - `openid`
     - `email`
     - `https://www.googleapis.com/auth/drive.file`
     - `https://www.googleapis.com/auth/calendar.events`
4. **Paste into production `.env` (`apps/api/.env`):**
   ```env
   APP_URL=https://api.sahabaplatform.com
   WEB_APP_URL=https://sahabaplatform.com
   MEETING_PROVIDER=google
   GOOGLE_CLIENT_ID=<YOUR_CLIENT_ID>
   GOOGLE_CLIENT_SECRET=<YOUR_CLIENT_SECRET>
   GOOGLE_REDIRECT_URI=https://api.sahabaplatform.com/api/v1/integrations/google/callback
   ```
5. **Connect in the app:**
   - Platform Drive pool (ADR-009): `/platform/storage` → **ربط حساب Google Drive**.
   - Per-academy Google Meet / Drive: `/admin/integrations` → **ربط Google**.

---

## 2. SMTP Mail, Queue, Storage & Backups (SEG-12 / REV-14)

1. **Paste SMTP credentials into production `.env` (`apps/api/.env`):**
   ```env
   MAIL_MAILER=smtp
   # smtp = STARTTLS on port 587; smtps = implicit TLS on port 465 ("tls" is not a valid scheme)
   MAIL_SCHEME=smtp
   MAIL_HOST=<SMTP_HOST>
   MAIL_PORT=587
   MAIL_USERNAME=<SMTP_USER>
   MAIL_PASSWORD=<SMTP_PASSWORD>
   MAIL_FROM_ADDRESS=no-reply@sahabaplatform.com
   MAIL_FROM_NAME="سحابة التعليمية"
   # Links inside emails point here
   WEB_APP_URL=https://sahabaplatform.com
   # Sign-up forms require a mailed code (default true). false only while outgoing mail is down.
   EMAIL_VERIFICATION_REQUIRED=true
   ```
2. **S3-compatible object storage (optional — when switching off local disk):**
   ```env
   FILESYSTEM_DISK=s3
   AWS_ACCESS_KEY_ID=<KEY>
   AWS_SECRET_ACCESS_KEY=<SECRET>
   AWS_DEFAULT_REGION=me-central-1
   AWS_BUCKET=<BUCKET>
   AWS_ENDPOINT=<OPTIONAL_CUSTOM_ENDPOINT>
   ```
3. **Scheduler & Queue Worker (server supervisor / cron):**
   ```bash
   # Cron (every minute — runs lms:platform-billing 01:15, lms:instalments:enforce 01:30, notifications, etc.)
   * * * * * cd /www/wwwroot/api.sahabaplatform.com && php artisan schedule:run >> /dev/null 2>&1

   # Queue worker (Supervisor / systemd)
   php artisan queue:work --queue=media,default --sleep=3 --tries=3 --max-time=3600

   # Daily encrypted PostgreSQL backup (02:00)
   0 2 * * * /opt/lms/infrastructure/scripts/backup.sh >> /var/log/lms-backup.log 2>&1
   ```

4. **Academy subdomains (`<slug>.sahabaplatform.com` -> `/a/<slug>`):** the redirect is in the web app, but the request must reach it:
   - DNS: a wildcard record `*` (A or CNAME, proxied in Cloudflare) pointing where `sahabaplatform.com` points. Wildcard certificate or Cloudflare's universal SSL covers one level (`slug.sahabaplatform.com`).
   - Web server: the site for `sahabaplatform.com` must also answer `server_name *.sahabaplatform.com` and pass the `Host` header to Next.js (and `X-Forwarded-Host` if a proxy rewrites it).
   - `api.` and `www.` keep their own records; they are never treated as academies.
   - Optional env on the web app: `PLATFORM_ROOT_DOMAIN` (default `sahabaplatform.com`).
   - Check: `curl -sI https://almustaqbal.sahabaplatform.com/` returns `307` with `location: https://sahabaplatform.com/a/almustaqbal`.

---

## 3. Single-Command Verification After Pasting Credentials

```bash
php artisan config:clear
php artisan lms:ops:readiness
php artisan lms:ops:readiness --send-test-mail=your-email@example.com
```
