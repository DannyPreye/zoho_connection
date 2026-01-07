import express, { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User';
import Organization from '../models/Organization';

const router = express.Router();

// Register
router.post('/register', async (req: Request, res: Response) =>
{
    const { name, email, password, organizationName } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'email and password required' });

    try {
        const existing = await User.findOne({ email }).exec();
        if (existing) return res.status(400).json({ error: 'User already exists' });

        const passwordHash = await bcrypt.hash(password, 10);
        const user = new User({ email, passwordHash, name });

        const newUser = await user.save();

        if (organizationName) {
            const slug = organizationName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
            const org = new Organization({ name: organizationName, slug, owner: newUser._id.toString() });
            await org.save();
            user.organizationId = org._id.toString();
            org.owner = user._id.toString();
            await org.save();
        }

        await user.save();

        (req.session as any).userId = user._id.toString();
        (req.session as any).organizationId = user.organizationId;

        res.json({ success: true, user: { id: user._id, email: user.email, name: user.name } });
    } catch (err: any) {
        // eslint-disable-next-line no-console
        console.error('Register error:', err.message || err);
        res.status(500).json({ error: 'Registration failed' });
    }
});

// Login
router.post('/login', async (req: Request, res: Response) =>
{
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'email and password required' });

    try {
        const user = await User.findOne({ email }).exec();
        if (!user) return res.status(400).json({ error: 'Invalid credentials' });

        const ok = await user.comparePassword(password);
        if (!ok) return res.status(400).json({ error: 'Invalid credentials' });

        (req.session as any).userId = user._id.toString();
        (req.session as any).organizationId = user.organizationId;

        res.json({ success: true, user: { id: user._id, email: user.email, name: user.name } });
    } catch (err: any) {
        // eslint-disable-next-line no-console
        console.error('Login error:', err.message || err);
        res.status(500).json({ error: 'Login failed' });
    }
});

// Logout
router.post('/logout', (req: Request, res: Response) =>
{
    req.session?.destroy((err) =>
    {
        if (err) return res.status(500).json({ error: 'Logout failed' });
        res.json({ success: true });
    });
});

export default router;
