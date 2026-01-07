import mongoose, { Document, Schema } from 'mongoose';

export interface IOrganization extends Document
{
    name: string;
    slug: string;
    owner: string;
}

const OrgSchema = new Schema<IOrganization>({
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    owner: { type: String, required: true }
}, { timestamps: true });

const Organization = mongoose.model<IOrganization>('Organization', OrgSchema);
export default Organization;
