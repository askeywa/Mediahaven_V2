import { Router, Request, Response } from 'express';
import config from '../config/environment';

const router = Router();

/**
 * @route   GET /
 * @desc    Welcome page
 * @access  Public
 */
router.get('/', (_req: Request, res: Response) => {
  const welcomePage = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Media Haven - Welcome</title>
      <style>
        * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          padding: 20px;
        }
        .container {
          text-align: center;
          max-width: 800px;
          background: rgba(255, 255, 255, 0.1);
          backdrop-filter: blur(10px);
          padding: 60px 40px;
          border-radius: 20px;
          box-shadow: 0 8px 32px 0 rgba(31, 38, 135, 0.37);
          border: 1px solid rgba(255, 255, 255, 0.18);
        }
        h1 {
          font-size: 3.5rem;
          margin-bottom: 20px;
          font-weight: 700;
          text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.2);
        }
        .subtitle {
          font-size: 1.3rem;
          margin-bottom: 40px;
          opacity: 0.9;
        }
        .status {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          background: rgba(16, 185, 129, 0.2);
          padding: 12px 24px;
          border-radius: 50px;
          margin-bottom: 40px;
          font-weight: 600;
        }
        .status-dot {
          width: 12px;
          height: 12px;
          background: #10b981;
          border-radius: 50%;
          animation: pulse 2s ease-in-out infinite;
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
        .info-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 20px;
          margin-top: 40px;
        }
        .info-card {
          background: rgba(255, 255, 255, 0.1);
          padding: 20px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.2);
        }
        .info-label {
          font-size: 0.9rem;
          opacity: 0.8;
          margin-bottom: 8px;
        }
        .info-value {
          font-size: 1.4rem;
          font-weight: 700;
        }
        .links {
          margin-top: 40px;
          display: flex;
          gap: 20px;
          justify-content: center;
          flex-wrap: wrap;
        }
        .link-btn {
          background: rgba(255, 255, 255, 0.2);
          color: white;
          text-decoration: none;
          padding: 12px 30px;
          border-radius: 50px;
          font-weight: 600;
          transition: all 0.3s ease;
          border: 2px solid rgba(255, 255, 255, 0.3);
        }
        .link-btn:hover {
          background: rgba(255, 255, 255, 0.3);
          transform: translateY(-2px);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
        }
        .emoji {
          font-size: 4rem;
          margin-bottom: 20px;
        }
        @media (max-width: 768px) {
          h1 { font-size: 2.5rem; }
          .subtitle { font-size: 1.1rem; }
          .container { padding: 40px 20px; }
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="emoji">🎬</div>
        <h1>Media Haven</h1>
        <p class="subtitle">Your Personal Media Streaming Kingdom</p>
        
        <div class="status">
          <span class="status-dot"></span>
          <span>Server is Running</span>
        </div>

        <div class="info-grid">
          <div class="info-card">
            <div class="info-label">Environment</div>
            <div class="info-value">${config.nodeEnv}</div>
          </div>
          <div class="info-card">
            <div class="info-label">API Version</div>
            <div class="info-value">${config.apiVersion}</div>
          </div>
          <div class="info-card">
            <div class="info-label">Port</div>
            <div class="info-value">${config.port}</div>
          </div>
          <div class="info-card">
            <div class="info-label">Domain</div>
            <div class="info-value">${config.domain.name}</div>
          </div>
        </div>

        <div class="links">
          <a href="/api/${config.apiVersion}/health" class="link-btn">Health Check</a>
          <a href="/api/${config.apiVersion}/health/ping" class="link-btn">Ping Test</a>
        </div>
      </div>
    </body>
    </html>
  `;

  res.status(200).send(welcomePage);
});

export default router;

