import express, { Request, Response } from 'express';
import axios from 'axios';
import crypto from 'crypto';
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

// Step 4: Send email
router.post('/zoho/send-email', async (req: Request, res: Response) =>
{
    const { organizationId, to, subject, body, cc, bcc } = req.body;

    try {
        const credentials = await getZohoCredentials(organizationId);
        if (!credentials) {
            return res.status(400).json({ error: 'Zoho account not connected' });
        }

        let accessToken = credentials.accessToken;
        if (Date.now() >= credentials.expiresAt - 60000) {
            const newTokens = await refreshZohoToken(credentials.refreshToken);
            accessToken = newTokens.accessToken;
            await updateZohoTokens(organizationId, newTokens);
        }

        const emailData: any = {
            fromAddress: credentials.emailAddress,
            toAddress: to,
            subject,
            content: body,
            mailFormat: 'html'
        };
        if (cc) emailData.ccAddress = cc;
        if (bcc) emailData.bccAddress = bcc;

        const response = await axios.post(
            `${ZOHO_CONFIG.apiUrl}/accounts/${credentials.accountId}/messages`,
            emailData,
            {
                headers: {
                    Authorization: `Zoho-oauthtoken ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            }
        );


        console.log('Email sent, response:', response.data);

        res.json({ success: true, messageId: response.data.data.messageId });
    } catch (error: any) {
        // eslint-disable-next-line no-console
        console.error('Send email error:', error.response?.data || error.message);
        res.status(500).json({ error: 'Failed to send email', details: error.response?.data?.message });
    }
});

export default router;
