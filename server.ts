import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: '*' }
  });

  // Simple API for health checking
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // Basic admin login endpoint
  app.use(express.json());
  app.post('/api/admin/login', (req, res) => {
    const { password } = req.body;
    const adminPassword = process.env.MASTER_ADMIN_PASSWORD || 'ABIR666';
    if (password === adminPassword) {
      // Very simple token for demonstration purposes
      res.json({ success: true, token: 'abir-master-admin-token-777' });
    } else {
      res.status(401).json({ success: false, error: 'Invalid password' });
    }
  });

  // Socket.io Logic
  io.on('connection', (socket) => {
    console.log('Socket connected:', socket.id);

    socket.on('join-room', (roomId, userId) => {
      socket.join(roomId);
      console.log(`${userId} joined room ${roomId}`);
      // Notify others
      socket.to(roomId).emit('user-connected', userId);

      socket.on('disconnect', () => {
        socket.to(roomId).emit('user-disconnected', userId);
        console.log(`${userId} disconnected from room ${roomId}`);
      });
    });

    socket.on('signal', (data) => {
      // Send signal to specific user
      io.to(data.to).emit('signal', {
        signal: data.signal,
        from: socket.id,
        userId: data.senderId
      });
    });
    
    socket.on('chat-message', (roomId, message) => {
      io.to(roomId).emit('chat-message', message);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Serve static files in production
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
