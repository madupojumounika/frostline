import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ResourceCenter } from '../models/ResourceCenter.js';
import { ROLES } from '../config/constants.js';
import { registerNotificationEmitter } from '../services/cloud/notificationService.js';
import { registerCoordinationSocket } from '../services/coordinationService.js';

export function initializeSockets(io) {
  registerNotificationEmitter((room, event, payload) => {
    io.to(room).emit(event, payload);
  });
  registerCoordinationSocket(io);

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      socket.user = null;
      return next();
    }

    try {
      const decoded = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(decoded.sub).select('-passwordHash');
      if (!user || !user.isActive) {
        return next(new Error('Unauthorized socket user'));
      }
      socket.user = user;
      next();
    } catch {
      return next(new Error('Invalid socket authentication token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join('public:resources');

    if (socket.user) {
      const userId = socket.user._id.toString();
      socket.join(`user:${userId}`);
      socket.join(`role:${socket.user.role}`);

      socket.on('center:subscribe', async (centerId) => {
        if (!centerId) return;
        if (socket.user.role === ROLES.ADMIN) {
          socket.join(`center:${centerId}`);
          return;
        }
        if (socket.user.role === ROLES.PROVIDER) {
          const center = await ResourceCenter.findOne({
            _id: centerId,
            ownerId: socket.user._id,
          }).select('_id');
          if (center) {
            socket.join(`center:${centerId}`);
          }
        }
      });
    }
  });
}
