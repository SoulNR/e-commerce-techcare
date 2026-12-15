const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts = null;
let cachedCertsExpiresAt = 0;

async function getFirebaseCerts() {
  if (cachedCerts && Date.now() < cachedCertsExpiresAt) {
    return cachedCerts;
  }
  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error('Gagal mengambil sertifikat verifikasi Firebase.');
  }
  const certs = await res.json();
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  cachedCerts = certs;
  cachedCertsExpiresAt = Date.now() + ttlMs;
  return certs;
}

async function verifyFirebaseIdToken(idToken) {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) {
    throw new Error('FIREBASE_PROJECT_ID belum dikonfigurasi di server.');
  }
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Token Firebase tidak valid.');
  }

  const decoded = jwt.decode(idToken, { complete: true });
  const kid = decoded?.header?.kid;
  if (!kid || decoded?.header?.alg !== 'RS256') {
    throw new Error('Header token Firebase tidak valid.');
  }

  let certs = await getFirebaseCerts();
  if (!certs[kid]) {
    cachedCertsExpiresAt = 0;
    certs = await getFirebaseCerts();
  }
  const cert = certs[kid];
  if (!cert) {
    throw new Error('Sertifikat kunci token Firebase tidak ditemukan.');
  }

  const payload = jwt.verify(idToken, cert, {
    algorithms: ['RS256'],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`
  });

  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Subject token Firebase kosong.');
  }

  return {
    uid: payload.sub,
    email: payload.email ? String(payload.email).toLowerCase() : null,
    emailVerified: Boolean(payload.email_verified),
    name: payload.name ? String(payload.name) : null,
    picture: payload.picture ? String(payload.picture) : null,
    phoneNumber: payload.phone_number ? String(payload.phone_number) : null,
    signInProvider: payload.firebase?.sign_in_provider || 'firebase'
  };
}

function buildOtpEmailHtml({ otpCode, deviceSummary = 'Perangkat Web', logoUrl = '', magicLinkUrl = '' }) {
  const safeDevice = String(deviceSummary || 'Perangkat Web').replace(/[<>&"]/g, '');
  const nowStr = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta'
  });
  const logoCell = logoUrl
    ? `<td style="width:28px;height:28px;vertical-align:middle;"><img src="${logoUrl}" width="28" height="28" alt="TechCare" style="display:block;width:28px;height:28px;border-radius:7px;object-fit:contain;" /></td>`
    : `<td style="width:28px;height:28px;border-radius:8px;background:#1D1D1F;color:#FFFFFF;font-size:14px;font-weight:700;text-align:center;vertical-align:middle;line-height:28px;">T</td>`;

  return `<!doctype html>
<html lang="id">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:32px 16px;background:#F5F5F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1D1D1F;">
  <div style="max-width:460px;margin:0 auto;background:#FFFFFF;border-radius:24px;padding:36px 28px;box-shadow:0 2px 16px rgba(0,0,0,0.05);border:1px solid rgba(0,0,0,0.04);">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:22px;">
      <tr>
        <td>
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              ${logoCell}
              <td style="padding-left:10px;font-size:17px;font-weight:700;letter-spacing:-0.02em;color:#1D1D1F;vertical-align:middle;">TechCare ID</td>
            </tr>
          </table>
        </td>
        <td align="right" style="font-size:11px;font-weight:600;color:#0071E3;background:#EDF5FF;padding:4px 10px;border-radius:999px;display:inline-block;">Verifikasi Masuk</td>
      </tr>
    </table>
    <h1 style="margin:0 0 8px;font-size:22px;font-weight:600;letter-spacing:-0.025em;color:#1D1D1F;">Kode Verifikasi Anda</h1>
    <p style="margin:0 0 22px;font-size:14px;line-height:1.55;color:#6E6E73;">
      Masukkan 6 digit kode berikut untuk masuk ke akun TechCare Anda. Kode ini hanya berlaku selama <strong>5 menit</strong>.
    </p>
    <div style="background:#F5F5F7;border-radius:18px;padding:22px 16px;text-align:center;margin-bottom:20px;border:1px solid #E5E5EA;">
      <div style="font-size:36px;font-weight:700;letter-spacing:10px;color:#1D1D1F;font-variant-numeric:tabular-nums;padding-left:10px;user-select:all;-webkit-user-select:all;">${otpCode}</div>
    </div>
    ${/^https?:\/\//i.test(magicLinkUrl) ? `<div style="text-align:center;margin-bottom:20px;">
      <a href="${magicLinkUrl}" style="display:inline-block;background:#0071E3;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 26px;border-radius:980px;">Masuk Langsung (1 Klik)</a>
    </div>` : ''}
    <div style="background:#FAFAFC;border-radius:14px;padding:12px 14px;margin-bottom:20px;border:1px solid #EFEFF4;font-size:12px;color:#424245;line-height:1.5;">
      <div><strong>Perangkat:</strong> ${safeDevice}</div>
      <div><strong>Waktu:</strong> ${nowStr} WIB</div>
    </div>
    <p style="margin:0;font-size:12px;line-height:1.55;color:#86868B;">
      Demi keamanan akun Anda, jangan bagikan kode ini kepada siapa pun termasuk pihak yang mengaku dari TechCare. Jika Anda tidak merasa meminta kode ini, abaikan email ini.
    </p>
  </div>
  <div style="text-align:center;margin-top:16px;font-size:11px;color:#86868B;">
    TechCare Indonesia · Workshop Depok · techcare.store.id@gmail.com
  </div>
</body>
</html>`;
}

async function sendViaGmailSmtp({ toEmail, otpCode, deviceSummary, logoUrl, magicLinkUrl, senderName }) {
  const gmailUser = String(process.env.GMAIL_SMTP_USER || '').trim();
  const gmailPass = String(process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  if (!gmailUser || !gmailPass) return false;

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: gmailUser, pass: gmailPass }
  });

  await transporter.sendMail({
    from: `"${senderName}" <${gmailUser}>`,
    to: toEmail,
    subject: `${otpCode} adalah kode verifikasi TechCare Anda`,
    html: buildOtpEmailHtml({ otpCode, deviceSummary, logoUrl, magicLinkUrl })
  });
  return true;
}

async function sendOtpEmail({ toEmail, otpCode, deviceSummary, logoUrl = '', magicLinkUrl = '' }) {
  const senderEmail = process.env.EMAIL_FROM || 'techcare.store.id@gmail.com';
  const senderName = process.env.EMAIL_FROM_NAME || 'TechCare Indonesia';

  // 1. Prefer direct Gmail SMTP (clean @gmail.com sender without third-party domain tag)
  try {
    const sentViaGmail = await sendViaGmailSmtp({ toEmail, otpCode, deviceSummary, logoUrl, magicLinkUrl, senderName });
    if (sentViaGmail) return { provider: 'gmail_smtp' };
  } catch (gmailErr) {
    console.warn('Gmail SMTP gagal, fallback ke Brevo:', gmailErr.message);
  }

  // 2. Fallback to Brevo HTTPS API
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    throw new Error('Konfigurasi email (GMAIL_APP_PASSWORD / BREVO_API_KEY) belum diatur di server.');
  }

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: toEmail }],
      subject: `${otpCode} adalah kode verifikasi TechCare Anda`,
      htmlContent: buildOtpEmailHtml({ otpCode, deviceSummary, logoUrl, magicLinkUrl })
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gagal mengirim email OTP (${res.status}): ${errText.slice(0, 140)}`);
  }
  return { provider: 'brevo' };
}

module.exports = {
  verifyFirebaseIdToken,
  sendOtpEmail,
  sendBrevoOtpEmail: sendOtpEmail
};
