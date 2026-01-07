import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import User from '../models/User';

const router = express.Router();

router.get('/me', requireAuth, async (req: Request, res: Response) =>
{
    const userId = (req.session as any).userId;
    const user = await User.findById(userId).select('-passwordHash').exec();
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
});

router.put('/me', requireAuth, async (req: Request, res: Response) =>
{
    const userId = (req.session as any).userId;
    const { name } = req.body;
    const user = await User.findById(userId).exec();
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (name) user.name = name;
    await user.save();
    res.json({ success: true, user: { id: user._id, email: user.email, name: user.name } });
});

export default router;
