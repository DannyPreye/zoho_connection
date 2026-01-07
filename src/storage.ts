import ZohoCredential, { IZohoCredential } from './models/ZohoCredential';

export type ZohoCredentials = {
    userId?: string;
    organizationId: string;
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
    accountId: string;
    emailAddress: string;
};

export async function saveZohoCredentials(data: ZohoCredentials): Promise<void>
{
    const existing = await ZohoCredential.findOne({ organizationId: data.organizationId }).exec();
    if (existing) {
        existing.userId = data.userId;
        existing.accessToken = data.accessToken;
        existing.refreshToken = data.refreshToken;
        existing.expiresAt = data.expiresAt;
        existing.accountId = data.accountId;
        existing.emailAddress = data.emailAddress;
        await existing.save();
        return;
    }

    const doc = new ZohoCredential(data as IZohoCredential);
    await doc.save();
}

export async function getZohoCredentials(organizationId: string): Promise<ZohoCredentials | null>
{
    const doc = await ZohoCredential.findOne({ organizationId }).exec();
    if (!doc) return null;
    return {
        userId: doc.userId,
        organizationId: doc.organizationId,
        accessToken: doc.accessToken,
        refreshToken: doc.refreshToken,
        expiresAt: doc.expiresAt,
        accountId: doc.accountId,
        emailAddress: doc.emailAddress
    };
}

export async function updateZohoTokens(
    organizationId: string,
    tokens: { accessToken: string; expiresAt: number; }
): Promise<void>
{
    const doc = await ZohoCredential.findOne({ organizationId }).exec();
    if (!doc) throw new Error('Credentials not found');
    doc.accessToken = tokens.accessToken;
    doc.expiresAt = tokens.expiresAt;
    await doc.save();
}
