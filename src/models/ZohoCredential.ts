import mongoose, { Document, Schema } from 'mongoose';

export interface IZohoCredential extends Document
{
    userId?: string;
    organizationId: string;
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
    accountId: string;
    emailAddress: string;
}

const ZohoCredentialSchema = new Schema<IZohoCredential>({
    userId: { type: String },
    organizationId: { type: String, required: true, unique: true },
    accessToken: { type: String, required: true },
    refreshToken: { type: String, required: true },
    expiresAt: { type: Number, required: true },
    accountId: { type: String, required: true },
    emailAddress: { type: String, required: true }
}, { timestamps: true });

const ZohoCredential = mongoose.model<IZohoCredential>('ZohoCredential', ZohoCredentialSchema);

export default ZohoCredential;
