// Google Account OAuth 2.0 (Web Redirect + Device Code) & YouTube Music / YouTube Data API v3 client

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_DEVICE_CODE_URL = 'https://oauth2.googleapis.com/device/code';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

const SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/youtube.readonly'
].join(' ');

export function sanitizeGooglePublicState(googleAuth = {}) {
  return {
    clientId: googleAuth.clientId || '',
    hasClientSecret: Boolean(googleAuth.clientSecret),
    connected: Boolean(googleAuth.refreshToken || googleAuth.accessToken),
    email: googleAuth.email || '',
    name: googleAuth.name || '',
    picture: googleAuth.picture || ''
  };
}

export function buildGoogleOAuthUrl(googleAuth, redirectUri, state) {
  if (!googleAuth?.clientId) {
    throw new Error('יש להזין Google Client ID לפני ההתחברות');
  }
  const params = new URLSearchParams({
    client_id: googleAuth.clientId.trim(),
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    state
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

async function fetchGoogleUserInfo(accessToken) {
  const resp = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!resp.ok) return { email: '', name: '', picture: '' };
  const j = await resp.json();
  return {
    email: j.email || '',
    name: j.name || j.email || '',
    picture: j.picture || ''
  };
}

export async function exchangeGoogleAuthCode(googleAuth, code, redirectUri) {
  const body = new URLSearchParams({
    code,
    client_id: (googleAuth.clientId || '').trim(),
    client_secret: (googleAuth.clientSecret || '').trim(),
    redirect_uri: redirectUri,
    grant_type: 'authorization_code'
  });

  const resp = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error_description || data.error || `Google OAuth HTTP ${resp.status}`);
  }

  const profile = await fetchGoogleUserInfo(data.access_token);
  return {
    ...googleAuth,
    accessToken: data.access_token,
    refreshToken: data.refresh_token || googleAuth.refreshToken || '',
    expiresAt: Date.now() + (Number(data.expires_in) || 3500) * 1000,
    email: profile.email,
    name: profile.name,
    picture: profile.picture
  };
}

export async function startGoogleDeviceFlow(googleAuth) {
  if (!googleAuth?.clientId) {
    throw new Error('יש להזין Google Client ID (מסוג TV / Limited Input או Desktop)');
  }
  const body = new URLSearchParams({
    client_id: googleAuth.clientId.trim(),
    scope: 'https://www.googleapis.com/auth/youtube.readonly email profile'
  });
  const resp = await fetch(GOOGLE_DEVICE_CODE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(
      data.error_description ||
        data.error ||
        `Google Device Auth HTTP ${resp.status} (ודא שה-Client ID תומך ב-TV/Limited Input)`
    );
  }
  return {
    deviceCode: data.device_code,
    userCode: data.user_code,
    verificationUrl: data.verification_url || 'https://www.google.com/device',
    expiresIn: data.expires_in || 1800,
    interval: data.interval || 5
  };
}

export async function pollGoogleDeviceFlow(googleAuth, deviceCode) {
  const body = new URLSearchParams({
    client_id: (googleAuth.clientId || '').trim(),
    client_secret: (googleAuth.clientSecret || '').trim(),
    device_code: deviceCode,
    grant_type: 'urn:ietf:params:oauth:grant-type:device_code'
  });
  const resp = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (data.error === 'authorization_pending' || data.error === 'slow_down') {
      return { status: 'pending' };
    }
    throw new Error(data.error_description || data.error || `Device poll HTTP ${resp.status}`);
  }
  const profile = await fetchGoogleUserInfo(data.access_token);
  return {
    status: 'connected',
    googleAuth: {
      ...googleAuth,
      accessToken: data.access_token,
      refreshToken: data.refresh_token || googleAuth.refreshToken || '',
      expiresAt: Date.now() + (Number(data.expires_in) || 3500) * 1000,
      email: profile.email,
      name: profile.name,
      picture: profile.picture
    }
  };
}

export async function getValidGoogleAccessToken(googleAuth, onRefreshed) {
  if (!googleAuth) return null;
  if (googleAuth.accessToken && googleAuth.expiresAt && Date.now() < googleAuth.expiresAt - 60_000) {
    return googleAuth.accessToken;
  }
  if (!googleAuth.refreshToken || !googleAuth.clientId || !googleAuth.clientSecret) {
    return googleAuth.accessToken || null;
  }

  const body = new URLSearchParams({
    client_id: googleAuth.clientId.trim(),
    client_secret: googleAuth.clientSecret.trim(),
    refresh_token: googleAuth.refreshToken,
    grant_type: 'refresh_token'
  });

  const resp = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.access_token) {
    return null;
  }

  const updated = {
    ...googleAuth,
    accessToken: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3500) * 1000
  };
  onRefreshed?.(updated);
  return updated.accessToken;
}

export async function searchYouTubeWithGoogleAuth(googleAuth, query, onRefreshed) {
  const token = await getValidGoogleAccessToken(googleAuth, onRefreshed);
  if (!token) return null;

  const params = new URLSearchParams({
    part: 'snippet',
    q: query,
    type: 'video,playlist',
    maxResults: '10'
  });

  const resp = await fetch(`${YT_API_BASE}/search?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err?.error?.message || `YouTube API HTTP ${resp.status}`);
  }
  const data = await resp.json();
  return (data.items || [])
    .map((item) => {
      const videoId = item.id?.videoId || '';
      const playlistId = item.id?.playlistId || '';
      const isPlaylist = Boolean(playlistId && !videoId);
      const uri = isPlaylist
        ? `https://music.youtube.com/playlist?list=${playlistId}`
        : `https://music.youtube.com/watch?v=${videoId}`;
      return {
        id: videoId || playlistId || item.etag,
        title: item.snippet?.title || query,
        subtitle: `${item.snippet?.channelTitle || 'YouTube Music'} · ${
          isPlaylist ? 'פלייליסט' : 'שיר'
        }`,
        mediaType: isPlaylist ? 'playlist' : 'track',
        uri,
        videoId,
        playlistId,
        image:
          item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || ''
      };
    })
    .filter((r) => Boolean(r.videoId || r.playlistId));
}

export async function fetchUserYouTubePlaylists(googleAuth, onRefreshed) {
  const token = await getValidGoogleAccessToken(googleAuth, onRefreshed);
  if (!token) return [];

  const params = new URLSearchParams({
    part: 'snippet,contentDetails',
    mine: 'true',
    maxResults: '20'
  });
  const resp = await fetch(`${YT_API_BASE}/playlists?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!resp.ok) return [];
  const data = await resp.json();
  return (data.items || []).map((p) => ({
    id: `ytpl-${p.id}`,
    label: p.snippet?.title || 'Playlist',
    query: `https://music.youtube.com/playlist?list=${p.id}`,
    mediaType: 'playlist',
    radio: false,
    itemCount: p.contentDetails?.itemCount || 0,
    image: p.snippet?.thumbnails?.default?.url || ''
  }));
}
