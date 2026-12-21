/**
 * @file app/lib/auth/otpEmailTemplate.js
 * Builds dark-mode-safe, high-contrast HTML + plain-text emails for 2FA & OTP verification.
 */

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveOtpPurposeMeta(rawPurpose) {
  const key = String(rawPurpose || '').trim().toLowerCase();

  switch (key) {
    case 'login-2fa':
      return {
        badge: 'Sign-In Verification',
        heading: 'Confirm your sign-in',
        description:
          'A sign-in attempt on your GaneshSpace Music account requires two-factor verification. Enter the 8-digit code below to continue.',
        subjectAction: 'GaneshSpace Music sign-in code',
        securityTip:
          'If you did not just try to sign in, someone may know your password. Ignore this code and update your password in Account Settings.',
      };
    case 'enable-2fa':
      return {
        badge: 'Two-Factor Setup',
        heading: 'Enable 2FA protection',
        description:
          'You requested to enable email two-factor authentication for your GaneshSpace Music account. Enter this code to confirm setup.',
        subjectAction: 'Enable 2FA on GaneshSpace Music',
        securityTip:
          'Once enabled, new sign-ins to your account will require a verification code sent to this email address.',
      };
    case 'disable-2fa':
      return {
        badge: 'Security Change',
        heading: 'Confirm disabling 2FA',
        description:
          'We received a request to turn off two-factor authentication on your GaneshSpace Music account. Enter this code only if you made this request.',
        subjectAction: 'Confirm disabling 2FA on GaneshSpace Music',
        securityTip:
          'Disabling 2FA reduces account protection. If you did not request this change, ignore this code immediately.',
      };
    case 'signup-2fa':
      return {
        badge: 'Account Verification',
        heading: 'Verify your email address',
        description:
          'Welcome to GaneshSpace Music! Enter the 8-digit verification code below to secure your new account and complete setup.',
        subjectAction: 'Verify your GaneshSpace Music email',
        securityTip:
          'If you did not create a GaneshSpace Music account, you can safely disregard this email.',
      };
    default: {
      const label = String(rawPurpose || '2FA Verification').trim() || '2FA Verification';
      return {
        badge: 'Security Code',
        heading: label,
        description:
          'Use the 8-digit one-time verification code below to verify your GaneshSpace Music request.',
        subjectAction: `GaneshSpace Music ${label}`,
        securityTip:
          'If you did not request this code, you can safely ignore this email — your account stays secure.',
      };
    }
  }
}

export function buildOtpEmailTemplate({ email, otp, purpose, expiresMinutes = 10 }) {
  const meta = resolveOtpPurposeMeta(purpose);
  const safeEmail = escapeHtml(email);
  const safeOtp = escapeHtml(otp);
  const safeBadge = escapeHtml(meta.badge);
  const safeHeading = escapeHtml(meta.heading);
  const safeDescription = escapeHtml(meta.description);
  const safeTip = escapeHtml(meta.securityTip);
  const issuedAt = new Date().toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });

  const subject = `${otp} is your ${meta.subjectAction}`;

  const text = [
    `GaneshSpace Music — ${meta.heading}`,
    '',
    meta.description,
    '',
    `Your 8-digit code: ${otp}`,
    `Expires in: ${expiresMinutes} minutes`,
    `Account: ${email}`,
    '',
    meta.securityTip,
    'Never share this code with anyone. GaneshSpace Music will never ask you for your OTP.',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${safeHeading} — GaneshSpace Music</title>
  <style>
    :root {
      color-scheme: light dark;
      supported-color-schemes: light dark;
    }
    @media (prefers-color-scheme: dark) {
      .gs-outer { background-color: #0b0e0c !important; }
      .gs-card { background-color: #141816 !important; border-color: #262e29 !important; }
      .gs-brand-text { color: #f8fafc !important; }
      .gs-badge { background-color: #123321 !important; color: #4ade80 !important; border-color: #1f5c39 !important; }
      .gs-heading { color: #ffffff !important; }
      .gs-body { color: #d1d5db !important; }
      .gs-muted { color: #9ca3af !important; }
      .gs-otp-box { background-color: #0d2417 !important; border-color: #1ed760 !important; }
      .gs-otp-label { color: #86efac !important; }
      .gs-otp-code { color: #1ed760 !important; }
      .gs-meta-row { border-color: #262e29 !important; }
      .gs-meta-key { color: #9ca3af !important; }
      .gs-meta-val { color: #f3f4f6 !important; }
      .gs-alert { background-color: #1a1f1c !important; border-color: #2d3831 !important; color: #d1d5db !important; }
    }
    [data-ogsc] .gs-outer { background-color: #0b0e0c !important; }
    [data-ogsc] .gs-card { background-color: #141816 !important; border-color: #262e29 !important; }
    [data-ogsc] .gs-brand-text { color: #f8fafc !important; }
    [data-ogsc] .gs-badge { background-color: #123321 !important; color: #4ade80 !important; border-color: #1f5c39 !important; }
    [data-ogsc] .gs-heading { color: #ffffff !important; }
    [data-ogsc] .gs-body { color: #d1d5db !important; }
    [data-ogsc] .gs-muted { color: #9ca3af !important; }
    [data-ogsc] .gs-otp-box { background-color: #0d2417 !important; border-color: #1ed760 !important; }
    [data-ogsc] .gs-otp-label { color: #86efac !important; }
    [data-ogsc] .gs-otp-code { color: #1ed760 !important; }
    [data-ogsc] .gs-meta-row { border-color: #262e29 !important; }
    [data-ogsc] .gs-meta-key { color: #9ca3af !important; }
    [data-ogsc] .gs-meta-val { color: #f3f4f6 !important; }
    [data-ogsc] .gs-alert { background-color: #1a1f1c !important; border-color: #2d3831 !important; color: #d1d5db !important; }
  </style>
</head>
<body class="gs-outer" style="margin:0; padding:0; background-color:#f3f5f4; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing:antialiased;">
  <!-- Hidden Inbox Preheader -->
  <div style="display:none; max-height:0; overflow:hidden; mso-hide:all; font-size:1px; line-height:1px; color:transparent;">
    Your 8-digit GaneshSpace Music verification code is ${safeOtp}. Expires in ${expiresMinutes} minutes.
  </div>

  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#f3f5f4" class="gs-outer" style="background-color:#f3f5f4;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:540px;">
          <!-- Main Card -->
          <tr>
            <td bgcolor="#ffffff" class="gs-card" style="background-color:#ffffff; border:1px solid #e5e7eb; border-radius:16px; overflow:hidden; box-shadow:0 12px 32px rgba(0,0,0,0.06);">
              <!-- Green Top Accent Strip -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td height="5" bgcolor="#1ed760" style="background-color:#1ed760; font-size:0; line-height:0;">&nbsp;</td>
                </tr>
              </table>

              <!-- Card Inner Content -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td style="padding:28px 28px 24px;">
                    <!-- Brand Header + Purpose Badge -->
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-bottom:22px;">
                      <tr>
                        <td valign="middle" style="font-size:17px; font-weight:800; letter-spacing:-0.3px;">
                          <span class="gs-brand-text" style="color:#111827;">GaneshSpace</span>
                          <span style="color:#16a34a;"> Music</span>
                        </td>
                        <td align="right" valign="middle">
                          <span class="gs-badge" style="display:inline-block; padding:5px 10px; border-radius:6px; background-color:#dcfce7; border:1px solid #bbf7d0; color:#15803d; font-size:11px; font-weight:700; letter-spacing:0.5px; text-transform:uppercase;">
                            ${safeBadge}
                          </span>
                        </td>
                      </tr>
                    </table>

                    <!-- Title & Copy -->
                    <h1 class="gs-heading" style="margin:0 0 10px; font-size:24px; line-height:1.25; font-weight:800; color:#0f172a; letter-spacing:-0.4px;">
                      ${safeHeading}
                    </h1>
                    <p class="gs-body" style="margin:0 0 24px; font-size:15px; line-height:1.6; color:#374151;">
                      ${safeDescription}
                    </p>

                    <!-- High-Contrast 8-Digit OTP Box -->
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-bottom:24px;">
                      <tr>
                        <td align="center" bgcolor="#f0fdf4" class="gs-otp-box" style="background-color:#f0fdf4; border:1.5px solid #22c55e; border-radius:12px; padding:22px 16px;">
                          <div class="gs-otp-label" style="font-size:11px; font-weight:700; letter-spacing:1.4px; text-transform:uppercase; color:#15803d; margin-bottom:10px;">
                            8-Digit Verification Code
                          </div>
                          <div class="gs-otp-code" style="font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace; font-size:32px; line-height:1.15; font-weight:800; letter-spacing:7px; color:#052e16; mso-line-height-rule:exactly;">
                            ${safeOtp}
                          </div>
                          <div class="gs-muted" style="font-size:12px; font-weight:600; color:#4b5563; margin-top:10px;">
                            Expires in ${expiresMinutes} minutes &bull; Single-use only
                          </div>
                        </td>
                      </tr>
                    </table>

                    <!-- Request Metadata Summary -->
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-bottom:20px;">
                      <tr>
                        <td class="gs-meta-row" style="padding:10px 0; border-top:1px solid #e5e7eb; font-size:13px;">
                          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                            <tr>
                              <td class="gs-meta-key" style="color:#6b7280; font-weight:600; width:96px;">Account</td>
                              <td class="gs-meta-val" align="right" style="color:#111827; font-weight:600; word-break:break-all;">${safeEmail}</td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      <tr>
                        <td class="gs-meta-row" style="padding:10px 0; border-top:1px solid #e5e7eb; border-bottom:1px solid #e5e7eb; font-size:13px;">
                          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                            <tr>
                              <td class="gs-meta-key" style="color:#6b7280; font-weight:600; width:96px;">Requested</td>
                              <td class="gs-meta-val" align="right" style="color:#111827; font-weight:600;">${escapeHtml(issuedAt)}</td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <!-- Security Notice -->
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                      <tr>
                        <td bgcolor="#f9fafb" class="gs-alert" style="background-color:#f9fafb; border:1px solid #e5e7eb; border-radius:10px; padding:14px 16px; font-size:12.5px; line-height:1.55; color:#374151;">
                          <strong style="display:block; margin-bottom:4px;">Security reminder</strong>
                          ${safeTip} Never share this code with anyone &mdash; GaneshSpace Music will never ask for it.
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="padding:20px 12px 8px;">
              <p class="gs-muted" style="margin:0 0 4px; font-size:12px; color:#6b7280;">
                Automated security message from <strong class="gs-brand-text" style="color:#111827;">GaneshSpace Music</strong>
              </p>
              <p class="gs-muted" style="margin:0; font-size:11px; color:#9ca3af;">
                &copy; ${new Date().getFullYear()} GaneshSpace Music. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}
