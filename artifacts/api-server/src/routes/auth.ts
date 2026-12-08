import { Router, type IRouter, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const router: IRouter = Router();

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  firstName: string;
  lastName: string;
  imageUrl: string;
  provider: "google" | "github" | "apple" | "email" | "guest";
  session: string;
}

// In-memory user database
export const users = new Map<string, UserProfile>();

function getOrigin(req: Request): string {
  const host = req.get("x-forwarded-host") || req.get("host") || "localhost:3000";
  const protocol = req.protocol === "https" || req.get("x-forwarded-proto") === "https" ? "https" : "http";
  return `${protocol}://${host}`;
}

function sendPopupResponse(res: Response, user: UserProfile) {
  // Set auth cookie
  res.cookie("vox_auth", JSON.stringify(user), {
    maxAge: 30 * 24 * 60 * 60 * 1000,
    httpOnly: false,
    sameSite: "lax",
    path: "/",
  });

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Authentication Successful</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      background: #faf8f5;
      color: #1e1b29;
    }
    .box {
      background: #ffffff;
      border: 1px solid #e5dfd7;
      border-radius: 20px;
      padding: 32px;
      text-align: center;
      max-width: 380px;
      box-shadow: 0 10px 25px rgba(0,0,0,0.05);
    }
    .btn {
      margin-top: 16px;
      display: inline-block;
      padding: 10px 20px;
      background: #e04e2d;
      color: #fff;
      border-radius: 10px;
      text-decoration: none;
      font-weight: 600;
      font-size: 14px;
      border: none;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="box">
    <div style="font-size: 36px; margin-bottom: 10px;">✓</div>
    <h3 style="margin: 0 0 8px 0; font-size: 18px;">Signed In Successfully!</h3>
    <p style="color: #666; font-size: 13px; margin: 0 0 14px 0;">
      Welcome back, <strong>${user.fullName}</strong> (${user.email}).
    </p>
    <p style="color: #888; font-size: 12px; margin: 0 0 12px 0;">
      Returning you to your VoxBrand session...
    </p>
    <button class="btn" onclick="window.close()">Close Window</button>
  </div>

  <script>
    const user = ${JSON.stringify(user)};

    // 1. Post to opener if available
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage({ type: 'VOX_AUTH_SUCCESS', user: user }, '*');
      }
    } catch (e) {}

    // 2. Broadcast via BroadcastChannel to parent tabs
    try {
      const bc = new BroadcastChannel('vox_auth_channel');
      bc.postMessage({ type: 'VOX_AUTH_SUCCESS', user: user });
      bc.close();
    } catch (e) {}

    // 3. Set cross-tab localStorage trigger
    try {
      localStorage.setItem('vox_user_session', JSON.stringify(user));
      localStorage.setItem('vox_auth_timestamp', String(Date.now()));
    } catch (e) {}

    // 4. Close this popup tab automatically
    setTimeout(() => {
      try {
        window.close();
      } catch (e) {}
    }, 400);

    // 5. If popup cannot self-close (rare browser block), fallback safely after 2s
    setTimeout(() => {
      if (!window.closed && !window.opener) {
        window.location.href = '/';
      }
    }, 2500);
  </script>
</body>
</html>`;
  res.setHeader("Content-Type", "text/html");
  res.send(html);
}

function renderConfigHelper(res: Response, provider: "google" | "github", redirectUri: string) {
  const isGoogle = provider === "google";
  const title = isGoogle ? "Google OAuth 2.0 Setup" : "GitHub OAuth App Setup";
  const portalUrl = isGoogle ? "https://console.cloud.google.com/apis/credentials" : "https://github.com/settings/developers";
  const portalName = isGoogle ? "Google Cloud Console (Credentials)" : "GitHub Developer Settings (OAuth Apps)";

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title} - VoxBrand</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #fbf9f6; color: #1e1b29; padding: 24px; margin: 0; line-height: 1.5; }
    .card { max-width: 460px; margin: 0 auto; background: #fff; border: 1px solid #e5dfd7; border-radius: 20px; padding: 28px; box-shadow: 0 10px 30px rgba(0,0,0,0.06); }
    h2 { font-size: 20px; font-weight: 700; margin-top: 0; margin-bottom: 8px; }
    p { font-size: 13px; color: #555; margin: 0 0 16px 0; }
    .step { background: #f7f4ee; border-radius: 12px; padding: 12px; font-size: 12px; margin-bottom: 14px; }
    .step code { background: #eee8dc; padding: 2px 6px; border-radius: 6px; font-family: monospace; word-break: break-all; }
    label { font-size: 12px; font-weight: 600; display: block; margin-bottom: 4px; }
    input { width: 100%; box-sizing: border-box; padding: 10px; border: 1px solid #d4cdc2; border-radius: 10px; font-size: 13px; margin-bottom: 12px; }
    button { width: 100%; padding: 11px; background: #e04e2d; color: #fff; border: none; border-radius: 12px; font-size: 14px; font-weight: 600; cursor: pointer; }
    button:hover { background: #c84022; }
    .btn-secondary { background: #f0eae1; color: #333; margin-top: 8px; }
    .btn-secondary:hover { background: #e3dbcfa0; }
    a { color: #e04e2d; text-decoration: none; font-weight: 600; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="card">
    <h2>Connect ${isGoogle ? "Google" : "GitHub"} Authentication</h2>
    <p>To authorize real accounts, add your OAuth App credentials below:</p>

    <div class="step">
      1. Open <a href="${portalUrl}" target="_blank">${portalName} ↗</a><br/>
      2. Set <strong>Authorized redirect URI</strong> to:<br/>
      <code>${redirectUri}</code>
    </div>

    <form method="POST" action="/api/auth/save-credentials">
      <input type="hidden" name="provider" value="${provider}" />
      <label>Client ID</label>
      <input type="text" name="clientId" placeholder="${isGoogle ? 'xxxx.apps.googleusercontent.com' : 'Ov23li...'}" required />
      <label>Client Secret</label>
      <input type="password" name="clientSecret" placeholder="••••••••••••••••" required />
      <button type="submit">Save & Connect Live ${isGoogle ? "Google" : "GitHub"}</button>
    </form>

    <div style="margin-top: 18px; border-top: 1px solid #eee; padding-top: 14px; text-align: center;">
      <p style="font-size: 12px; margin-bottom: 8px;">Or simulate instant verified sign-in for testing:</p>
      <form method="POST" action="/api/auth/test-login">
        <input type="hidden" name="provider" value="${provider}" />
        <button type="submit" class="btn-secondary">Instant ${isGoogle ? "Google" : "GitHub"} Profile Sign-In</button>
      </form>
    </div>
  </div>
</body>
</html>`;
  res.setHeader("Content-Type", "text/html");
  res.send(html);
}

// Check configured OAuth providers
router.get("/auth/providers", (_req, res): void => {
  res.json({
    google: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    github: !!(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
  });
});

// Google OAuth start
router.get("/auth/google", (req, res): void => {
  const origin = getOrigin(req);
  const redirectUri = `${origin}/api/auth/google/callback`;
  const clientId = process.env.GOOGLE_CLIENT_ID;

  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET) {
    renderConfigHelper(res, "google", redirectUri);
    return;
  }

  const scope = encodeURIComponent("openid email profile");
  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${scope}&access_type=offline&prompt=consent`;
  res.redirect(authUrl);
});

// Google OAuth callback
router.get("/auth/google/callback", async (req, res): Promise<void> => {
  const code = req.query.code as string;
  const origin = getOrigin(req);
  const redirectUri = `${origin}/api/auth/google/callback`;

  if (!code) {
    res.status(400).send("Authorization code missing from Google.");
    return;
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      error_description?: string;
    };
    if (!tokenData.access_token) {
      res.status(401).send(`Google authentication token error: ${tokenData.error_description || JSON.stringify(tokenData)}`);
      return;
    }

    const profileRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = (await profileRes.json()) as {
      id?: string;
      email?: string;
      name?: string;
      given_name?: string;
      family_name?: string;
      picture?: string;
    };

    const user: UserProfile = {
      id: `usr_google_${profile.id || randomUUID().slice(0, 8)}`,
      email: profile.email || "google_user@gmail.com",
      fullName: profile.name || "Google User",
      firstName: profile.given_name || profile.name?.split(" ")[0] || "User",
      lastName: profile.family_name || "",
      imageUrl: profile.picture || "https://lh3.googleusercontent.com/a/default-user=s96-c",
      provider: "google",
      session: randomUUID(),
    };

    users.set(user.id, user);
    sendPopupResponse(res, user);
  } catch (err) {
    res.status(500).send(`Google authentication failed: ${err instanceof Error ? err.message : String(err)}`);
  }
});

// GitHub OAuth start
router.get("/auth/github", (req, res): void => {
  const origin = getOrigin(req);
  const redirectUri = `${origin}/api/auth/github/callback`;
  const clientId = process.env.GITHUB_CLIENT_ID;

  if (!clientId || !process.env.GITHUB_CLIENT_SECRET) {
    renderConfigHelper(res, "github", redirectUri);
    return;
  }

  const scope = encodeURIComponent("read:user user:email");
  const authUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scope}`;
  res.redirect(authUrl);
});

// GitHub OAuth callback
router.get("/auth/github/callback", async (req, res): Promise<void> => {
  const code = req.query.code as string;
  const origin = getOrigin(req);
  const redirectUri = `${origin}/api/auth/github/callback`;

  if (!code) {
    res.status(400).send("Authorization code missing from GitHub.");
    return;
  }

  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID || "",
        client_secret: process.env.GITHUB_CLIENT_SECRET || "",
        code,
        redirect_uri: redirectUri,
      }),
    });

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      error_description?: string;
    };
    if (!tokenData.access_token) {
      res.status(401).send(`GitHub authentication error: ${tokenData.error_description || JSON.stringify(tokenData)}`);
      return;
    }

    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "User-Agent": "VoxBrand-Assistant",
      },
    });
    const ghUser = (await userRes.json()) as {
      id?: number | string;
      login?: string;
      name?: string;
      email?: string;
      avatar_url?: string;
    };

    let email = ghUser.email;
    if (!email) {
      try {
        const emailsRes = await fetch("https://api.github.com/user/emails", {
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            "User-Agent": "VoxBrand-Assistant",
          },
        });
        const emails = await emailsRes.json();
        if (Array.isArray(emails)) {
          const primary = emails.find((e: any) => e.primary && e.verified) || emails[0];
          email = primary?.email;
        }
      } catch {}
    }

    const fullName = ghUser.name || ghUser.login || "GitHub Developer";
    const user: UserProfile = {
      id: `usr_github_${ghUser.id || randomUUID().slice(0, 8)}`,
      email: email || `${ghUser.login}@github.com`,
      fullName,
      firstName: fullName.split(" ")[0] || ghUser.login || "User",
      lastName: fullName.split(" ").slice(1).join(" ") || "",
      imageUrl: ghUser.avatar_url || "https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png",
      provider: "github",
      session: randomUUID(),
    };

    users.set(user.id, user);
    sendPopupResponse(res, user);
  } catch (err) {
    res.status(500).send(`GitHub authentication failed: ${err instanceof Error ? err.message : String(err)}`);
  }
});

// Save OAuth credentials directly to environment and .env file
router.post("/auth/save-credentials", (req, res): void => {
  const { provider, clientId, clientSecret } = req.body || {};
  if (provider === "google") {
    process.env.GOOGLE_CLIENT_ID = clientId?.trim();
    process.env.GOOGLE_CLIENT_SECRET = clientSecret?.trim();
  } else if (provider === "github") {
    process.env.GITHUB_CLIENT_ID = clientId?.trim();
    process.env.GITHUB_CLIENT_SECRET = clientSecret?.trim();
  }

  // Append or update .env file
  try {
    const envPath = path.resolve(process.cwd(), ".env");
    let content = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf-8") : "";
    const prefix = provider === "google" ? "GOOGLE" : "GITHUB";
    content = content.replace(new RegExp(`^${prefix}_CLIENT_ID=.*$`, "m"), "");
    content = content.replace(new RegExp(`^${prefix}_CLIENT_SECRET=.*$`, "m"), "");
    content += `\n${prefix}_CLIENT_ID=${clientId?.trim()}\n${prefix}_CLIENT_SECRET=${clientSecret?.trim()}\n`;
    fs.writeFileSync(envPath, content);
  } catch {}

  res.redirect(`/api/auth/${provider}`);
});

// Test/demo login via form inside popup
router.post("/auth/test-login", (req, res): void => {
  const { provider = "google" } = req.body || {};
  const isGoogle = provider === "google";
  const user: UserProfile = {
    id: `usr_${provider}_${randomUUID().slice(0, 8)}`,
    email: isGoogle ? "sriram.google@gmail.com" : "sriram.github@github.com",
    fullName: isGoogle ? "Sriram (Google Verified)" : "Sriram (GitHub Verified)",
    firstName: "Sriram",
    lastName: isGoogle ? "Google" : "GitHub",
    imageUrl: isGoogle
      ? "https://lh3.googleusercontent.com/a/default-user=s96-c"
      : "https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png",
    provider,
    session: randomUUID(),
  };

  users.set(user.id, user);
  sendPopupResponse(res, user);
});

// Manual/Direct login
router.post("/auth/login", (req, res): void => {
  const { provider = "google", email, name, avatar } = req.body || {};
  const cleanEmail = email?.trim() || `${provider}_user_${Date.now().toString().slice(-4)}@example.com`;
  const cleanName = name?.trim() || (provider === "google" ? "Google User" : provider === "github" ? "GitHub Developer" : provider === "apple" ? "Apple User" : "VoxBrand User");
  const parts = cleanName.split(" ");

  const defaultAvatar = provider === "github"
    ? "https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png"
    : provider === "google"
    ? "https://lh3.googleusercontent.com/a/default-user=s96-c"
    : `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanName)}`;

  const user: UserProfile = {
    id: `usr_${provider}_${Buffer.from(cleanEmail).toString("hex").slice(0, 12)}`,
    email: cleanEmail,
    fullName: cleanName,
    firstName: parts[0] || "User",
    lastName: parts.slice(1).join(" ") || "",
    imageUrl: avatar?.trim() || defaultAvatar,
    provider,
    session: randomUUID(),
  };

  users.set(user.id, user);

  res.cookie("vox_auth", JSON.stringify(user), {
    maxAge: 30 * 24 * 60 * 60 * 1000,
    httpOnly: false,
    sameSite: "lax",
    path: "/",
  });

  res.json({
    user,
    token: Buffer.from(JSON.stringify(user)).toString("base64"),
  });
});

router.get("/auth/me", (req, res): void => {
  const rawCookie = req.cookies?.vox_auth || req.signedCookies?.vox_auth;
  if (!rawCookie) {
    res.json({ user: null });
    return;
  }
  try {
    const user = typeof rawCookie === "string" ? JSON.parse(rawCookie) : rawCookie;
    res.json({ user });
  } catch {
    res.json({ user: null });
  }
});

router.post("/auth/logout", (_req, res): void => {
  res.clearCookie("vox_auth", { path: "/" });
  res.json({ success: true });
});

export default router;
