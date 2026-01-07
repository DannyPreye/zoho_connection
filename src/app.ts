import express from 'express';
import session from 'express-session';
import dotenv from 'dotenv';
import cors from 'cors';
import zohoRouter from './routes/zoho';
import authRouter from './routes/auth';
import usersRouter from './routes/users';
import orgRouter from './routes/organizations';
import swaggerUi from 'swagger-ui-express';
import swaggerSpec from './swagger';
import mongoose from 'mongoose';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CORS setup - allow origins from env (comma-separated) and allow credentials for cookies
const rawOrigins = process.env.CORS_ORIGIN || 'http://localhost:3000';
const allowedOrigins = rawOrigins.split(',').map(s => s.trim()).filter(Boolean);

app.use(cors({
    origin: (origin: any, callback: any) =>
    {
        // allow requests with no origin (e.g., curl, server-to-server)
        if (!origin) return callback(null, true);
        if (allowedOrigins.indexOf(origin) !== -1) return callback(null, true);
        return callback(new Error('CORS policy: Origin not allowed'), false);
    },
    credentials: true
}));

// Session (cookies) - allow cross-site cookies in production if using HTTPS/secure
if (process.env.NODE_ENV === 'production') {
    // when behind a proxy (e.g., Heroku, nginx), trust first proxy
    app.set('trust proxy', 1);
}

app.use(
    session({
        secret: process.env.SESSION_SECRET || 'change-me',
        resave: false,
        saveUninitialized: true,
        cookie: {
            secure: process.env.NODE_ENV === 'production',
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax'
        }
    })
);

app.use('/api', zohoRouter);
app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/organizations', orgRouter);

// Swagger UI
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/api/docs.json', (req, res) => res.json(swaggerSpec));

// Connect to MongoDB
const MONGO_URI = process.env.MONGO_URI;
if (MONGO_URI) {
    mongoose.connect(MONGO_URI)
        .then(() => console.log('Connected to MongoDB'))
        .catch((err) => console.error('MongoDB connection error:', err));
} else {
    console.warn('MONGO_URI not set; running without MongoDB connection');
}

app.get('/', (req, res) =>
{
    res.send('Zoho integration server is running. Use /api/zoho/connect to start.');
});

app.listen(PORT, () =>
{
    // eslint-disable-next-line no-console
    console.log(`Server listening on http://localhost:${PORT}`);
});
