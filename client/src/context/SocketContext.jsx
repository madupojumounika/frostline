import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const SocketContext = createContext({ socket: null, connected: false });
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export function SocketProvider({ children }) {
  const { token, user } = useAuth();
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const s = io(SOCKET_URL, {
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    s.on('request:new', (payload) => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['volunteer-dashboard'] });
      if (user?.role === 'admin') {
        addToast({
          title: `New Request ${payload.referenceCode}`,
          message: `${payload.urgency.toUpperCase()} priority in ${payload.city}`,
          variant: payload.urgency === 'critical' ? 'urgent' : 'info',
        });
      }
    });

    s.on('request:escalated', (payload) => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      if (user?.role === 'admin') {
        addToast({
          title: `Escalated: ${payload.referenceCode}`,
          message: 'Critical request exceeded SLA and requires immediate coordination.',
          variant: 'urgent',
        });
      }
    });

    s.on('request:updated', () => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['volunteer-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['center-requests'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    });

    s.on('assignment:new', () => {
      queryClient.invalidateQueries({ queryKey: ['volunteer-dashboard'] });
      addToast({
        title: 'New Dispatch Assignment',
        message: 'You have a new winter emergency assignment awaiting response.',
        variant: 'urgent',
      });
    });

    s.on('resource:updated', () => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['public-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    });

    s.on('notification:new', ({ notification }) => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      if (notification?.title) {
        addToast({
          title: notification.title,
          message: notification.message,
          variant: notification.type === 'escalation' ? 'urgent' : 'info',
        });
      }
    });

    setSocket(s);

    return () => {
      s.disconnect();
      setConnected(false);
    };
  }, [token, user?.role, queryClient, addToast]);

  return (
    <SocketContext.Provider value={{ socket, connected }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
