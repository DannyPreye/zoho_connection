import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import Organization from '../models/Organization';

const router = express.Router();

// Create organization
router.post('/', requireAuth, async (req: Request, res: Response) =>
{
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'name required' });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const owner = (req.session as any).userId;
    try {
        const existing = await Organization.findOne({ slug }).exec();
        if (existing) return res.status(400).json({ error: 'Organization already exists' });
        const org = new Organization({ name, slug, owner });
        await org.save();
        res.json({ success: true, organization: org });
    } catch (err: any) {
        // eslint-disable-next-line no-console
        console.error('Create org error:', err.message || err);
        res.status(500).json({ error: 'Failed to create organization' });
    }
});

// List organizations
router.get('/', requireAuth, async (req: Request, res: Response) =>
{
    const orgs = await Organization.find().exec();
    res.json({ organizations: orgs });
});

// Get organization
router.get('/:id', requireAuth, async (req: Request, res: Response) =>
{
    const org = await Organization.findById(req.params.id).exec();
    if (!org) return res.status(404).json({ error: 'Organization not found' });
    res.json({ organization: org });
});

export default router;
