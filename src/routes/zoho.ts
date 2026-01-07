import express, { Request, Response } from 'express';
import axios from 'axios';
import crypto from 'crypto';
import FormData from 'form-data';
import multer from 'multer';
import dotenv from 'dotenv';
dotenv.config();
import
{
    saveZohoCredentials,
    getZohoCredentials,
    updateZohoTokens,
    ZohoCredentials
} from '../storage';

// Helpers: encode and verify state to avoid server-side session reliance
function encodeState(obj: object)
{
    const payload = Buffer.from(JSON.stringify(obj)).toString('base64url');
    const sig = crypto.createHmac('sha256', process.env.STATE_SECRET || 'state-secret').update(payload).digest('base64url');
    return `${payload}.${sig}`;
}

function decodeAndVerifyState(stateParam: string)
{
    if (!stateParam) throw new Error('Missing state');
    const parts = stateParam.split('.');
    if (parts.length !== 2) throw new Error('Invalid state format');
    const [ payload, sig ] = parts;
    const expected = crypto.createHmac('sha256', process.env.STATE_SECRET || 'state-secret').update(payload).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expected);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        throw new Error('Invalid state signature');
    }
    const json = Buffer.from(payload, 'base64url').toString();
    return JSON.parse(json) as any;
}

const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024, // 10 MB per file
        files: 10
    }
});



const ZOHO_CONFIG = {
    clientId: process.env.ZOHO_CLIENT_ID || '',
    clientSecret: process.env.ZOHO_CLIENT_SECRET || '',
    redirectUri: process.env.ZOHO_REDIRECT_URI || 'http://localhost:3000/api/zoho/callback',
    scopes: process.env.ZOHO_SCOPES || 'ZohoMail.messages.CREATE,ZohoMail.accounts.READ',
    accountsUrl: process.env.ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.com',
    apiUrl: process.env.ZOHO_API_URL || 'https://mail.zoho.com/api'
};

// Step 1: Initiate OAuth Flow
router.get('/zoho/connect', (req: Request, res: Response) =>
{
    const { userId, organizationId } = req.query as Record<string, string>;



    const stateObj = { userId, organizationId, iat: Date.now() };
    const stateParam = encodeState(stateObj);

    const authUrl = `${ZOHO_CONFIG.accountsUrl}/oauth/v2/auth?` +
        `response_type=code&` +
        `client_id=${ZOHO_CONFIG.clientId}&` +
        `scope=${encodeURIComponent(ZOHO_CONFIG.scopes)}&` +
        `redirect_uri=${encodeURIComponent(ZOHO_CONFIG.redirectUri)}&` +
        `state=${encodeURIComponent(stateParam)}&` +
        `access_type=offline&prompt=consent`;

    res.json({
        url: authUrl
    });
});

// Step 2: Callback
router.get('/zoho/callback', async (req: Request, res: Response) =>
{
    const { code } = req.query as Record<string, string>;
    const stateParam = req.query.state as string;

    console.log('Callback received with code:', code);

    let stateData: any;
    try {
        stateData = decodeAndVerifyState(stateParam);
    } catch (err: any) {
        console.error('Invalid state:', err.message || err);
        return res.status(400).json({ error: 'Invalid state parameter' });
    }

    // Optional: expire states older than 5 minutes
    if (stateData.iat && (Date.now() - stateData.iat) > 5 * 60 * 1000) {
        return res.status(400).json({ error: 'State parameter expired' });
    }

    const { userId, organizationId } = stateData;

    try {
        const tokenResponse = await axios.post(
            `${ZOHO_CONFIG.accountsUrl}/oauth/v2/token`,
            null,
            {
                params: {
                    code,
                    client_id: ZOHO_CONFIG.clientId,
                    client_secret: ZOHO_CONFIG.clientSecret,
                    redirect_uri: ZOHO_CONFIG.redirectUri,
                    grant_type: 'authorization_code'
                }
            }
        );

        const { access_token, refresh_token, expires_in } = tokenResponse.data;

        const accountInfo = await getZohoAccountInfo(access_token);

        const credentials: ZohoCredentials = {
            userId,
            organizationId,
            accessToken: access_token,
            refreshToken: refresh_token,
            expiresAt: Date.now() + (expires_in * 1000),
            accountId: accountInfo.accountId,
            emailAddress: accountInfo.emailAddress
        };

        await saveZohoCredentials(credentials);
        res.redirect('/settings?zoho=connected');
    } catch (error: any) {
        // eslint-disable-next-line no-console
        console.error('Zoho OAuth error:', error.response?.data || error.message);
        res.status(500).json({ error: 'Failed to connect Zoho account' });
    }
});

async function getZohoAccountInfo(accessToken: string)
{
    const response = await axios.get(
        `${ZOHO_CONFIG.apiUrl}/accounts`,
        {
            headers: { Authorization: `Zoho-oauthtoken ${accessToken}` }
        }
    );

    const account = response.data.data[ 0 ];

    console.log("Zoho account info:", JSON.stringify(response.data));
    return {
        accountId: account.accountId,
        emailAddress: account.primaryEmailAddress
    };
}

async function refreshZohoToken(refreshToken: string)
{
    try {
        const response = await axios.post(
            `${ZOHO_CONFIG.accountsUrl}/oauth/v2/token`,
            null,
            {
                params: {
                    refresh_token: refreshToken,
                    client_id: ZOHO_CONFIG.clientId,
                    client_secret: ZOHO_CONFIG.clientSecret,
                    grant_type: 'refresh_token'
                }
            }
        );

        return {
            accessToken: response.data.access_token,
            expiresAt: Date.now() + (response.data.expires_in * 1000)
        };
    } catch (error) {
        throw new Error('Failed to refresh Zoho token');
    }
}

async function getValidZohoAuth(organizationId: string)
{
    const credentials = await getZohoCredentials(organizationId);
    if (!credentials) {
        throw new Error('Zoho account not connected');
    }

    let accessToken = credentials.accessToken;
    if (Date.now() >= credentials.expiresAt - 60000) {
        const newTokens = await refreshZohoToken(credentials.refreshToken);
        accessToken = newTokens.accessToken;
        await updateZohoTokens(organizationId, newTokens);
    }

    return { credentials, accessToken };
}

// Step 4a: List folders for the authenticated account
router.get('/zoho/folders', async (req: Request, res: Response) =>
{
    const { organizationId } = req.query as Record<string, string>;

    if (!organizationId) {
        return res.status(400).json({ error: 'organizationId is required' });
    }

    try {
        const { credentials, accessToken } = await getValidZohoAuth(organizationId);

        const response = await axios.get(
            `${ZOHO_CONFIG.apiUrl}/accounts/${credentials.accountId}/folders`,
            {
                headers: { Authorization: `Zoho-oauthtoken ${accessToken}` }
            }
        );

        res.json({ success: true, data: response.data });
    } catch (error: any) {
        // eslint-disable-next-line no-console
        console.error('Fetch folders error:', error.response?.data || error.message);
        res.status(500).json({ error: 'Failed to fetch folders', details: error.response?.data?.message || error.message });
    }
});

// Step 4: Send email (supports attachments)
router.post('/zoho/send-email', upload.array('attachments'), async (req: Request, res: Response) =>
{
    const { organizationId, to, subject, body, cc, bcc } = req.body;
    const files = (req.files as Express.Multer.File[]) || [];

    const normalizeList = (value: string | string[] | undefined) =>
    {
        if (!value) return undefined;
        return Array.isArray(value) ? value.filter(Boolean).join(',') : value;
    };

    const toAddress = normalizeList(to);
    if (!toAddress) {
        return res.status(400).json({ error: 'Recipient (to) is required' });
    }

    const ccAddress = normalizeList(cc);
    const bccAddress = normalizeList(bcc);

    try {
        const { credentials, accessToken } = await getValidZohoAuth(organizationId);

        const emailData: Record<string, string> = {
            fromAddress: credentials.emailAddress,
            toAddress,
            subject: subject || '',
            content: body || '',
            mailFormat: 'html'
        };
        if (ccAddress) emailData.ccAddress = ccAddress;
        if (bccAddress) emailData.bccAddress = bccAddress;

        const formData = new FormData();
        for (const [ key, value ] of Object.entries(emailData)) {
            formData.append(key, value);
        }

        if (files.length) {
            for (const file of files) {
                formData.append('attachments', file.buffer, {
                    filename: file.originalname,
                    contentType: file.mimetype
                });
            }
        }

        const response = await axios.post(
            `${ZOHO_CONFIG.apiUrl}/accounts/${credentials.accountId}/messages`,
            formData,
            {
                headers: {
                    Authorization: `Zoho-oauthtoken ${accessToken}`,
                    ...formData.getHeaders()
                },
                maxContentLength: Infinity,
                maxBodyLength: Infinity
            }
        );

        console.log('Email sent, response:', response.data);

        res.json({ success: true, messageId: response.data.data.messageId });
    } catch (error: any) {
        // eslint-disable-next-line no-console
        console.error('Send email error:', error.response?.data || error.message);
        res.status(500).json({ error: 'Failed to send email', details: error.response?.data?.message || error.message });
    }
});

// Step 5: Fetch mails from a folder
router.get('/zoho/messages', async (req: Request, res: Response) =>
{
    const { organizationId, folderId, limit, start } = req.query as Record<string, string>;

    if (!organizationId) {
        return res.status(400).json({ error: 'organizationId is required' });
    }
    if (!folderId) {
        return res.status(400).json({ error: 'folderId is required (Zoho folder numeric id)' });
    }

    const parsedLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);
    const parsedStart = Math.max(Number(start) || 0, 0);

    try {
        const { credentials, accessToken } = await getValidZohoAuth(organizationId);

        const response = await axios.get(
            `${ZOHO_CONFIG.apiUrl}/accounts/${credentials.accountId}/folders/${folderId}/messages`,
            {
                params: { limit: parsedLimit, start: parsedStart },
                headers: { Authorization: `Zoho-oauthtoken ${accessToken}` }
            }
        );

        res.json({ success: true, data: response.data });
    } catch (error: any) {
        // eslint-disable-next-line no-console
        console.error('Fetch messages error:', error.response?.data || error.message);
        res.status(500).json({ error: 'Failed to fetch messages', details: error.response?.data?.message || error.message });
    }
});

// Step 6: Fetch conversations in a folder
router.get('/zoho/conversations', async (req: Request, res: Response) =>
{
    const { organizationId, folderId, limit, start } = req.query as Record<string, string>;

    if (!organizationId) {
        return res.status(400).json({ error: 'organizationId is required' });
    }
    if (!folderId) {
        return res.status(400).json({ error: 'folderId is required (Zoho folder numeric id)' });
    }

    const parsedLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);
    const parsedStart = Math.max(Number(start) || 0, 0);

    try {
        const { credentials, accessToken } = await getValidZohoAuth(organizationId);

        const response = await axios.get(
            `${ZOHO_CONFIG.apiUrl}/accounts/${credentials.accountId}/folders/${folderId}/conversations`,
            {
                params: { limit: parsedLimit, start: parsedStart },
                headers: { Authorization: `Zoho-oauthtoken ${accessToken}` }
            }
        );

        res.json({ success: true, data: response.data });
    } catch (error: any) {
        // eslint-disable-next-line no-console
        console.error('Fetch conversations error:', error.response?.data || error.message);
        res.status(500).json({ error: 'Failed to fetch conversations', details: error.response?.data?.message || error.message });
    }
});

// Step 7: Fetch all messages within a conversation (thread)
router.get('/zoho/conversations/:conversationId/messages', async (req: Request, res: Response) =>
{
    const { organizationId, limit, start } = req.query as Record<string, string>;
    const { conversationId } = req.params as Record<string, string>;

    if (!organizationId) {
        return res.status(400).json({ error: 'organizationId is required' });
    }
    if (!conversationId) {
        return res.status(400).json({ error: 'conversationId is required' });
    }

    const parsedLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const parsedStart = Math.max(Number(start) || 0, 0);

    try {
        const { credentials, accessToken } = await getValidZohoAuth(organizationId);

        const response = await axios.get(
            `${ZOHO_CONFIG.apiUrl}/accounts/${credentials.accountId}/conversations/${conversationId}/messages`,
            {
                params: { limit: parsedLimit, start: parsedStart },
                headers: { Authorization: `Zoho-oauthtoken ${accessToken}` }
            }
        );

        res.json({ success: true, data: response.data });
    } catch (error: any) {
        // eslint-disable-next-line no-console
        console.error('Fetch conversation messages error:', error.response?.data || error.message);
        res.status(500).json({ error: 'Failed to fetch conversation messages', details: error.response?.data?.message || error.message });
    }
});

export default router;
