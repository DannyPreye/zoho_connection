import mongoose, { Document, Schema } from 'mongoose';
import bcrypt from 'bcryptjs';

export interface IUser extends Document
{
    email: string;
    passwordHash: string;
    name?: string;
    organizationId?: string;
    role?: string;
    comparePassword(password: string): Promise<boolean>;
}

const UserSchema = new Schema<IUser>({
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    name: { type: String },
    organizationId: { type: String, index: true },
    role: { type: String, default: 'user' }
}, { timestamps: true });

UserSchema.methods.comparePassword = function (password: string)
{
    return bcrypt.compare(password, this.passwordHash);
};

const User = mongoose.model<IUser>('User', UserSchema);
export default User;
