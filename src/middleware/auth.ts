import { Request, Response, NextFunction } from 'express';

export function requireAuth(req: Request, res: Response, next: NextFunction)
{
    const sess = (req as any).session;
    if (!sess || !sess.userId) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    next();
}
