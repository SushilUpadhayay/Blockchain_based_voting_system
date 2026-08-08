const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const { errorHandler } = require('./middleware/errorHandler');

// import routes
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const adminRoutes = require('./routes/adminRoutes');
const electionRoutes = require('./routes/electionRoutes');
const voterRegistrationRoutes = require('./routes/voterRegistrationRoutes');

const app = express();

// CORS
// Restrict to the Vite dev server origin in development.
// In production, set FRONTEND_ORIGIN env var to your deployed frontend URL.
const allowedOrigins = [
  process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
];

app.use(
  cors({
    origin: (origin, callback) => {
      // In production, NEVER allow requests with no origin.
      // In development only, allow tools like Postman/curl (no origin header).
      const isDev = process.env.NODE_ENV !== 'production';
      if (isDev && !origin) {
        return callback(null, true);
      }
      if (origin && allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      callback(new Error(`CORS policy does not allow origin: ${origin || '(no origin)'}`));
    },
    credentials: true,
  })
);

// Body Parsers 
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static Files
//
// /uploads/candidates/* — PUBLIC.
//   Candidate profile photos are displayed in <img> tags for all voters
//   on the ballot and results pages. Browsers cannot send Authorization headers
//   via <img src>, so these must be public. Only non-sensitive image files
//   are stored here (JPG/PNG, 5 MB limit enforced by multer).
//
// /uploads/rosters/* — PRIVATE (JWT required).
//   Raw Excel voter roster files contain personal voter data and must never
//   be publicly accessible. They are only processed server-side by admins.
//   In production, consider moving rosters to a private S3 bucket instead.
app.use('/uploads/candidates', express.static('uploads/candidates'));

app.use('/uploads/rosters', (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Not authorized: no token provided.' });
    }
    const token = authHeader.split(' ')[1];
    const secret = process.env.JWT_SECRET;
    if (!secret) return res.status(500).json({ message: 'Server configuration error.' });
    jwt.verify(token, secret);
    next();
  } catch {
    return res.status(401).json({ message: 'Not authorized: invalid or expired token.' });
  }
}, express.static('uploads/rosters'));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/elections', electionRoutes);
app.use('/api/register', voterRegistrationRoutes);

// Error Handler
app.use(errorHandler);

module.exports = app;
